import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import * as E from '../lib/engine';
import { auth, googleProvider, isSuperAdminEmail } from '../lib/firebase';
import {
  ensureUserProfileDocs,
  fetchAdminApplications,
  fetchAllAvailability,
  fetchAllPropertiesAdmin,
  fetchAllReviewsAdmin,
  fetchAllUsersAdmin,
  fetchMyApplications,
  fetchMyProperties,
  fetchOnboardingDraftFromFirestore,
  fetchPublicProperties,
  fetchPublishedReviews,
  subscribeAllBookingsAdmin,
  subscribeAllMessagesAdmin,
  subscribeAuditLogsAdmin,
  subscribeComplaintsAdmin,
  subscribeMyComplaints,
  subscribeMyRefunds,
  subscribePayoutsAdmin,
  subscribeRefundsAdmin,
  subscribeUserBookings,
  updateUserPublicFields,
  type FirestoreMessage,
  type UserProfileBundle,
} from '../lib/firestoreSync';
import { seed } from '../lib/seed';
import type {
  AppState,
  AuditLogEntry,
  CheckoutState,
  Complaint,
  HostPayoutRecord,
  Lang,
  RefundRequest,
  SearchQuery,
  UserRecord,
} from '../types/shortstay';
import { createBlankDraft } from '../pages/OnboardingPages';

const PREFS_KEY = 'shortstay-prefs-v1';
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

interface StoredPrefs {
  currency?: string;
  lang?: Lang;
  checkIn?: string;
  checkOut?: string;
  wishlist?: string[];
}

function purgeLegacyDemoStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k === 'shortstay-demo-v2' || k.startsWith('shortstay-demo'))) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) {
      localStorage.removeItem(k);
    }
  } catch {
    // ignore storage errors
  }
}

// Run immediately on module load, before any React state is initialized.
purgeLegacyDemoStorage();

function loadPrefs(today: string): StoredPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const obj = parsed as Record<string, unknown>;
    const prefs: StoredPrefs = {};
    if (typeof obj.currency === 'string' && obj.currency.trim().length >= 3 && obj.currency.trim().length <= 6) {
      prefs.currency = obj.currency.trim().toUpperCase();
    }
    if (obj.lang === 'en' || obj.lang === 'sw') {
      prefs.lang = obj.lang;
    }
    if (
      typeof obj.checkIn === 'string' &&
      typeof obj.checkOut === 'string' &&
      ISO_DATE_RE.test(obj.checkIn) &&
      ISO_DATE_RE.test(obj.checkOut) &&
      obj.checkIn >= today &&
      obj.checkOut > obj.checkIn
    ) {
      prefs.checkIn = obj.checkIn;
      prefs.checkOut = obj.checkOut;
    }
    if (Array.isArray(obj.wishlist)) {
      prefs.wishlist = obj.wishlist.filter((id): id is string => typeof id === 'string').slice(0, 50);
    }
    return prefs;
  } catch {
    return {};
  }
}

function savePrefs(prefs: StoredPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
}

export type Zone = 'guest' | 'host' | 'admin';
export type AuthIntent = 'list-property' | null;

export interface RouteState {
  name: string;
  param: string;
}

const PREFIXES = ['stay', 'trip', 'booked'];

export function parseHash(hash: string): RouteState {
  const h = decodeURIComponent(hash.replace(/^#/, '')) || 'home';
  for (const p of PREFIXES) {
    if (h.startsWith(`${p}-`)) return { name: p, param: h.slice(p.length + 1) };
  }
  return { name: h, param: '' };
}

export function parseLocation(): RouteState {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/admin') {
    const hashState = window.location.hash ? parseHash(window.location.hash) : null;
    if (hashState && hashState.name.startsWith('admin')) return hashState;
    return { name: 'admin', param: '' };
  }
  if (path.startsWith('/admin/')) {
    const sub = path.slice('/admin/'.length).split('/')[0];
    if (sub === 'reservations' || sub === 'bookings') return { name: 'admin-reservations', param: '' };
    if (sub === 'calendar' || sub === 'rates') return { name: 'admin-calendar', param: '' };
    if (sub === 'properties' || sub === 'listings') return { name: 'admin-properties', param: '' };
    if (sub === 'complaints') return { name: 'admin-complaints', param: '' };
    if (sub === 'refunds') return { name: 'admin-refunds', param: '' };
    if (sub === 'payouts') return { name: 'admin-payouts', param: '' };
    if (sub === 'users') return { name: 'admin-users', param: '' };
    if (sub === 'audit') return { name: 'admin-audit', param: '' };
    if (sub === 'inbox' || sub === 'messages') return { name: 'admin-inbox', param: '' };
    if (sub === 'reviews') return { name: 'admin-reviews', param: '' };
    return { name: 'admin', param: '' };
  }
  return parseHash(window.location.hash);
}

export function zoneOf(routeName: string): Zone {
  if (routeName.startsWith('host')) return 'host';
  if (routeName.startsWith('admin')) return 'admin';
  return 'guest';
}

interface GoogleSignInOptions {
  displayName?: string;
  phone?: string;
  activateHost?: boolean;
}

interface AppContextValue {
  S: AppState;
  today: string;
  route: RouteState;
  zone: Zone;
  q: SearchQuery;
  setQ: React.Dispatch<React.SetStateAction<SearchQuery>>;
  co: CheckoutState | null;
  setCo: React.Dispatch<React.SetStateAction<CheckoutState | null>>;
  hostProperty: string;
  setHostProperty: React.Dispatch<React.SetStateAction<string>>;
  toastMsg: string | null;
  toast: (msg: string) => void;
  updateState: (updater: (draft: AppState) => void) => void;
  go: (target: string) => void;
  resetDemo: () => void;
  guestModalOpen: boolean;
  setGuestModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  currencyModalOpen: boolean;
  setCurrencyModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  authIntent: AuthIntent;
  setAuthIntent: React.Dispatch<React.SetStateAction<AuthIntent>>;
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  isFirebaseAdmin: boolean;
  isSuperAdminSignedIn: boolean;
  adminMessages: FirestoreMessage[];
  adminComplaints: Complaint[];
  adminRefunds: RefundRequest[];
  adminPayouts: HostPayoutRecord[];
  adminAuditLogs: AuditLogEntry[];
  adminUsers: UserRecord[];
  myComplaints: Complaint[];
  myRefunds: RefundRequest[];
  adminLoading: boolean;
  refreshAdminData: () => Promise<void>;
  sendAdminVerificationEmail: () => Promise<void>;
  reloadFirebaseUser: () => Promise<boolean>;
  signInWithGoogle: (opts?: GoogleSignInOptions) => Promise<UserProfileBundle>;
  signInWithEmail: (email: string, password: string) => Promise<UserProfileBundle>;
  registerWithEmail: (
    name: string,
    email: string,
    password: string,
    phone?: string,
    activateHost?: boolean
  ) => Promise<UserProfileBundle>;
  signOutUser: () => Promise<void>;
  syncProfilePatch: (
    patch: Partial<{
      displayName: string;
      hostActivated: boolean;
      currency: string;
      lang: Lang;
      wishlist: string[];
    }>
  ) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function loadInitialState(today: string): AppState {
  purgeLegacyDemoStorage();
  const prefs = loadPrefs(today);
  const s = seed(today);
  s.seededFor = today;
  if (prefs.currency) s.me.currency = prefs.currency;
  if (prefs.lang) s.me.lang = prefs.lang;
  if (prefs.wishlist) s.wishlist = prefs.wishlist;
  return s;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [today] = useState(() => E.localToday());
  const [S, setS] = useState<AppState>(() => loadInitialState(today));
  const [route, setRoute] = useState<RouteState>(() => parseLocation());
  const [q, setQ] = useState<SearchQuery>(() => {
    const prefs = loadPrefs(today);
    return {
      dest: 'Dar es Salaam',
      checkIn: prefs.checkIn || E.addDays(today, 7),
      checkOut: prefs.checkOut || E.addDays(today, 10),
      adults: 2,
      children: [],
      rooms: 1,
      entire: false,
      work: false,
    };
  });
  const [co, setCo] = useState<CheckoutState | null>(null);
  const [hostProperty, setHostProperty] = useState('masaki-comfort-apartments');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [guestModalOpen, setGuestModalOpen] = useState(false);
  const [currencyModalOpen, setCurrencyModalOpen] = useState(false);
  const [authIntent, setAuthIntent] = useState<AuthIntent>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState(false);
  const [adminMessages, setAdminMessages] = useState<FirestoreMessage[]>([]);
  const [adminComplaints, setAdminComplaints] = useState<Complaint[]>([]);
  const [adminRefunds, setAdminRefunds] = useState<RefundRequest[]>([]);
  const [adminPayouts, setAdminPayouts] = useState<HostPayoutRecord[]>([]);
  const [adminAuditLogs, setAdminAuditLogs] = useState<AuditLogEntry[]>([]);
  const [adminUsers, setAdminUsers] = useState<UserRecord[]>([]);
  const [myComplaints, setMyComplaints] = useState<Complaint[]>([]);
  const [myRefunds, setMyRefunds] = useState<RefundRequest[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);
  const [tokenRefreshTick, setTokenRefreshTick] = useState(0);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  useEffect(() => {
    savePrefs({
      currency: S.me.currency,
      lang: S.me.lang,
      checkIn: q.checkIn,
      checkOut: q.checkOut,
      wishlist: S.wishlist.slice(0, 50),
    });
  }, [S.me.currency, S.me.lang, S.wishlist, q.checkIn, q.checkOut]);

  const updateState = useCallback((updater: (draft: AppState) => void) => {
    setS((prev) => {
      const copy = structuredClone(prev);
      E.releaseExpiredHolds(copy);
      updater(copy);
      return copy;
    });
  }, []);

  const toast = (msg: string) => {
    setToastMsg(msg);
  };

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 2800);
    return () => clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    const onNavChange = () => {
      setRoute(parseLocation());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onNavChange);
    window.addEventListener('popstate', onNavChange);
    return () => {
      window.removeEventListener('hashchange', onNavChange);
      window.removeEventListener('popstate', onNavChange);
    };
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      setS((prev) => {
        const copy = structuredClone(prev);
        const released = E.releaseExpiredHolds(copy);
        if (released > 0) {
          return copy;
        }
        return prev;
      });
    }, 15000);
    return () => clearInterval(id);
  }, []);

  // Load public listings, availability overrides, and published reviews from Firestore on boot
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [remoteProps, remoteReviews, remoteAvail] = await Promise.all([
          fetchPublicProperties(),
          fetchPublishedReviews(today),
          fetchAllAvailability(),
        ]);
        if (!active) return;
        updateState((draft) => {
          const propMap = new Map(draft.properties.map((p) => [p.id, p]));
          for (const rp of remoteProps) propMap.set(rp.id, rp);
          draft.properties = Array.from(propMap.values());

          const revMap = new Map(draft.reviews.map((r) => [r.ref, r]));
          for (const rr of remoteReviews) revMap.set(rr.ref, rr);
          draft.reviews = Array.from(revMap.values());

          draft.availability = { ...draft.availability, ...remoteAvail };
        });
      } catch (err) {
        if (active && err instanceof Error) {
          setFatalError(err);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [today, updateState]);

  const refreshAdminData = useCallback(async () => {
    if (!isFirebaseAdmin || !firebaseUser) return;
    setAdminLoading(true);
    try {
      const [allProps, allReviews, allAvail, allApps, allUsers] = await Promise.all([
        fetchAllPropertiesAdmin(),
        fetchAllReviewsAdmin(today),
        fetchAllAvailability(),
        fetchAdminApplications(today),
        fetchAllUsersAdmin(),
      ]);
      setAdminUsers(allUsers);
      updateState((draft) => {
        draft.properties = allProps;
        draft.reviews = allReviews;
        draft.availability = allAvail;
        draft.applications = allApps;
      });
    } catch (err) {
      if (err instanceof Error) setFatalError(err);
    } finally {
      setAdminLoading(false);
    }
  }, [isFirebaseAdmin, firebaseUser, today, updateState]);

  // Listen to Firebase Auth state and attach bounded Firestore sync
  useEffect(() => {
    let bookingsUnsub: (() => void) | null = null;
    let adminBookingsUnsub: (() => void) | null = null;
    let adminMessagesUnsub: (() => void) | null = null;
    let adminComplaintsUnsub: (() => void) | null = null;
    let adminRefundsUnsub: (() => void) | null = null;
    let adminPayoutsUnsub: (() => void) | null = null;
    let adminAuditUnsub: (() => void) | null = null;
    let myGuestComplaintsUnsub: (() => void) | null = null;
    let myHostComplaintsUnsub: (() => void) | null = null;
    let myRefundsUnsub: (() => void) | null = null;
    let active = true;

    const cleanupSubs = () => {
      if (bookingsUnsub) { bookingsUnsub(); bookingsUnsub = null; }
      if (adminBookingsUnsub) { adminBookingsUnsub(); adminBookingsUnsub = null; }
      if (adminMessagesUnsub) { adminMessagesUnsub(); adminMessagesUnsub = null; }
      if (adminComplaintsUnsub) { adminComplaintsUnsub(); adminComplaintsUnsub = null; }
      if (adminRefundsUnsub) { adminRefundsUnsub(); adminRefundsUnsub = null; }
      if (adminPayoutsUnsub) { adminPayoutsUnsub(); adminPayoutsUnsub = null; }
      if (adminAuditUnsub) { adminAuditUnsub(); adminAuditUnsub = null; }
      if (myGuestComplaintsUnsub) { myGuestComplaintsUnsub(); myGuestComplaintsUnsub = null; }
      if (myHostComplaintsUnsub) { myHostComplaintsUnsub(); myHostComplaintsUnsub = null; }
      if (myRefundsUnsub) { myRefundsUnsub(); myRefundsUnsub = null; }
    };

    const authUnsub = onAuthStateChanged(auth, async (fbUser) => {
      cleanupSubs();
      setFirebaseUser(fbUser);
      setAuthReady(true);

      if (!fbUser) {
        setIsFirebaseAdmin(false);
        setAdminMessages([]);
        setAdminComplaints([]);
        setAdminRefunds([]);
        setAdminPayouts([]);
        setAdminAuditLogs([]);
        setAdminUsers([]);
        setMyComplaints([]);
        setMyRefunds([]);
        updateState((draft) => {
          draft.me.signedIn = false;
          draft.me.hostActivated = false;
          draft.me.userId = '';
          draft.bookings = [];
          draft.applications = [];
          draft.users = [];
          draft.threads = [];
          draft.payouts = [];
          draft.audit = [];
        });
        return;
      }

      try {
        const profile = await ensureUserProfileDocs(fbUser);
        if (!active) return;
        setIsFirebaseAdmin(profile.isAdmin);

        const [myProps, savedDraft, myApps, adminApps, adminProps, adminReviews, fetchedUsers] =
          await Promise.all([
            fetchMyProperties(fbUser.uid),
            fetchOnboardingDraftFromFirestore(fbUser.uid),
            fetchMyApplications(fbUser.uid, today),
            profile.isAdmin ? fetchAdminApplications(today) : Promise.resolve([]),
            profile.isAdmin ? fetchAllPropertiesAdmin() : Promise.resolve([]),
            profile.isAdmin ? fetchAllReviewsAdmin(today) : Promise.resolve([]),
            profile.isAdmin ? fetchAllUsersAdmin() : Promise.resolve([]),
          ]);
        if (!active) return;
        if (profile.isAdmin) {
          setAdminUsers(fetchedUsers);
        } else {
          setAdminUsers([]);
        }

        updateState((draft) => {
          draft.me.signedIn = true;
          draft.me.userId = fbUser.uid;
          draft.me.hostActivated = profile.hostActivated;
          if (profile.currency) draft.me.currency = profile.currency;
          draft.me.lang = profile.lang;
          for (const id of profile.wishlist) {
            if (!draft.wishlist.includes(id)) draft.wishlist.push(id);
          }

          const existingIdx = draft.users.findIndex((u) => u.id === fbUser.uid);
          const userRec = {
            id: fbUser.uid,
            name: profile.displayName,
            email: profile.email,
            phone: profile.phone || '+255 700 000 000',
            role: profile.role,
            hostActivated: profile.hostActivated,
            suspended: profile.suspended,
            suspendedReason: profile.suspendedReason,
          };
          if (existingIdx >= 0) {
            draft.users[existingIdx] = { ...draft.users[existingIdx], ...userRec };
          } else {
            draft.users.push(userRec);
          }

          if (profile.isAdmin) {
            draft.properties = adminProps;
            draft.reviews = adminReviews;
            draft.applications = adminApps;
          } else {
            const propMap = new Map(draft.properties.map((p) => [p.id, p]));
            for (const mp of myProps) propMap.set(mp.id, mp);
            draft.properties = Array.from(propMap.values());
            draft.applications = myApps;
          }

          if (savedDraft) {
            if (!draft.draft) draft.draft = createBlankDraft();
            draft.draft.i = savedDraft.stepIndex;
            if (savedDraft.category) draft.draft.category = savedDraft.category;
            if (savedDraft.city) draft.draft.city = savedDraft.city;
            if (savedDraft.propertyName) draft.draft.name = savedDraft.propertyName;
            if (savedDraft.priceUSD !== undefined) draft.draft.price = savedDraft.priceUSD;
          }
        });

        if (!profile.isAdmin) {
          bookingsUnsub = subscribeUserBookings(fbUser.uid, (remoteBookings) => {
            if (!active) return;
            updateState((draft) => {
              draft.bookings = remoteBookings;
            });
          });
        }

        let guestCmpCache: Complaint[] = [];
        let hostCmpCache: Complaint[] = [];
        const mergeMyComplaints = () => {
          const map = new Map<string, Complaint>();
          for (const c of [...guestCmpCache, ...hostCmpCache]) map.set(c.id, c);
          setMyComplaints(Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs));
        };

        myGuestComplaintsUnsub = subscribeMyComplaints(fbUser.uid, 'guestUid', today, (items) => {
          if (!active) return;
          guestCmpCache = items;
          mergeMyComplaints();
        });
        if (profile.hostActivated) {
          myHostComplaintsUnsub = subscribeMyComplaints(fbUser.uid, 'hostUid', today, (items) => {
            if (!active) return;
            hostCmpCache = items;
            mergeMyComplaints();
          });
        }
        myRefundsUnsub = subscribeMyRefunds(fbUser.uid, (items) => {
          if (!active) return;
          setMyRefunds(items);
        });

        if (profile.isAdmin) {
          adminBookingsUnsub = subscribeAllBookingsAdmin((allBookings) => {
            if (!active) return;
            updateState((draft) => {
              draft.bookings = allBookings;
            });
          });
          adminMessagesUnsub = subscribeAllMessagesAdmin(today, (msgs) => {
            if (!active) return;
            setAdminMessages(msgs);
          });
          adminComplaintsUnsub = subscribeComplaintsAdmin(today, (items) => {
            if (!active) return;
            setAdminComplaints(items);
          });
          adminRefundsUnsub = subscribeRefundsAdmin((items) => {
            if (!active) return;
            setAdminRefunds(items);
          });
          adminPayoutsUnsub = subscribePayoutsAdmin((items) => {
            if (!active) return;
            setAdminPayouts(items);
          });
          adminAuditUnsub = subscribeAuditLogsAdmin((logs) => {
            if (!active) return;
            setAdminAuditLogs(logs);
          });
        }
      } catch (err) {
        if (active && err instanceof Error) {
          setFatalError(err);
        }
      }
    });

    return () => {
      active = false;
      authUnsub();
      cleanupSubs();
    };
  }, [today, updateState, tokenRefreshTick]);

  const applyProfileToState = (user: FirebaseUser, profile: UserProfileBundle, activateHost?: boolean) => {
    setFirebaseUser(user);
    setIsFirebaseAdmin(profile.isAdmin);
    updateState((draft) => {
      draft.me.signedIn = true;
      draft.me.userId = user.uid;
      if (profile.hostActivated || activateHost) {
        draft.me.hostActivated = true;
        if (!draft.draft) draft.draft = createBlankDraft();
      } else {
        draft.me.hostActivated = false;
      }
      if (profile.currency) draft.me.currency = profile.currency;
      draft.me.lang = profile.lang;
      for (const id of profile.wishlist) {
        if (!draft.wishlist.includes(id)) draft.wishlist.push(id);
      }
      const idx = draft.users.findIndex((u) => u.id === user.uid);
      const userRec = {
        id: user.uid,
        name: profile.displayName,
        email: profile.email,
        phone: profile.phone || '',
        role: profile.role,
        hostActivated: profile.hostActivated,
        suspended: profile.suspended,
        suspendedReason: profile.suspendedReason,
      };
      if (idx >= 0) draft.users[idx] = { ...draft.users[idx], ...userRec };
      else draft.users.push(userRec);
    });
  };

  const signInWithGoogle = async (opts?: GoogleSignInOptions): Promise<UserProfileBundle> => {
    const cred = await signInWithPopup(auth, googleProvider);
    const profile = await ensureUserProfileDocs(cred.user, {
      displayName: opts?.displayName,
      phone: opts?.phone,
      hostActivated: opts?.activateHost,
    });
    applyProfileToState(cred.user, profile, opts?.activateHost);
    return profile;
  };

  const signInWithEmail = async (email: string, password: string): Promise<UserProfileBundle> => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    const profile = await ensureUserProfileDocs(cred.user);
    applyProfileToState(cred.user, profile);
    return profile;
  };

  const registerWithEmail = async (
    name: string,
    email: string,
    password: string,
    phone?: string,
    activateHost?: boolean
  ): Promise<UserProfileBundle> => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (name.trim()) {
      await updateProfile(cred.user, { displayName: name.trim() });
    }
    const profile = await ensureUserProfileDocs(cred.user, {
      displayName: name.trim(),
      phone,
      hostActivated: activateHost,
    });
    applyProfileToState(cred.user, profile, activateHost);
    void sendEmailVerification(cred.user).then(() => toast('Check your email for a link to verify your account.'), (err) => console.error('Verification email failed', err));
    return profile;
  };

  const sendAdminVerificationEmail = async () => {
    if (!auth.currentUser) throw new Error('Not signed in');
    await sendEmailVerification(auth.currentUser);
  };

  const reloadFirebaseUser = async (): Promise<boolean> => {
    const user = auth.currentUser;
    if (!user) return false;
    await user.reload();
    await user.getIdToken(true);
    setFirebaseUser(auth.currentUser);
    const verifiedAdmin = Boolean(
      auth.currentUser && auth.currentUser.emailVerified && isSuperAdminEmail(auth.currentUser.email)
    );
    setIsFirebaseAdmin(verifiedAdmin);
    setTokenRefreshTick((n) => n + 1);
    return verifiedAdmin;
  };

  const signOutUser = async () => {
    if (auth.currentUser) {
      await signOut(auth);
    }
    setIsFirebaseAdmin(false);
    setAdminMessages([]);
    setAdminComplaints([]);
    setAdminRefunds([]);
    setAdminPayouts([]);
    setAdminAuditLogs([]);
    setAdminUsers([]);
    setMyComplaints([]);
    setMyRefunds([]);
    updateState((d) => {
      d.me.signedIn = false;
      d.me.hostActivated = false;
      d.me.userId = '';
      d.bookings = [];
      d.applications = [];
      d.users = [];
      d.threads = [];
      d.payouts = [];
      d.audit = [];
    });
  };

  const syncProfilePatch = (
    patch: Partial<{
      displayName: string;
      hostActivated: boolean;
      currency: string;
      lang: Lang;
      wishlist: string[];
    }>
  ) => {
    if (!firebaseUser) return;
    void updateUserPublicFields(firebaseUser.uid, patch).catch((err) => {
      if (err instanceof Error) setFatalError(err);
    });
  };

  const go = (target: string) => {
    const clean = target.replace(/^#/, '');
    if (clean === 'admin' || clean.startsWith('admin-')) {
      const sub = clean === 'admin' ? '' : `/${clean.slice('admin-'.length)}`;
      const nextPath = `/admin${sub}`;
      if (window.location.pathname !== nextPath || window.location.hash) {
        window.history.pushState(null, '', nextPath);
      }
      setRoute({ name: clean, param: '' });
      window.scrollTo(0, 0);
      return;
    }

    const nextHash = `#${clean}`;
    if (window.location.pathname.startsWith('/admin')) {
      window.history.pushState(null, '', `/${nextHash}`);
      setRoute(parseHash(nextHash));
      window.scrollTo(0, 0);
      return;
    }

    if (window.location.hash === nextHash) {
      setRoute(parseHash(nextHash));
    } else {
      window.location.hash = nextHash;
    }
  };

  const resetDemo = () => {
    const fresh = seed(today);
    fresh.seededFor = today;
    fresh.me.currency = S.me.currency;
    fresh.me.lang = S.me.lang;
    fresh.wishlist = S.wishlist;
    setS(fresh);
    setCo(null);
    setAuthIntent(null);
    go('home');
  };

  const zone = zoneOf(route.name);

  useEffect(() => {
    document.title =
      zone === 'admin'
        ? 'ShortStay Extranet · Partner & Admin Console'
        : `ShortStay.com · ${route.name === 'home' ? 'Find your next stay' : route.name.replace(/-/g, ' ')}`;
  }, [route.name, zone]);

  return (
    <AppContext.Provider
      value={{
        S,
        today,
        route,
        zone,
        q,
        setQ,
        co,
        setCo,
        hostProperty,
        setHostProperty,
        toastMsg,
        toast,
        updateState,
        go,
        resetDemo,
        guestModalOpen,
        setGuestModalOpen,
        currencyModalOpen,
        setCurrencyModalOpen,
        authIntent,
        setAuthIntent,
        firebaseUser,
        authReady,
        isFirebaseAdmin,
        isSuperAdminSignedIn: Boolean(firebaseUser && isSuperAdminEmail(firebaseUser.email)),
        adminMessages,
        adminComplaints,
        adminRefunds,
        adminPayouts,
        adminAuditLogs,
        adminUsers,
        myComplaints,
        myRefunds,
        adminLoading,
        refreshAdminData,
        sendAdminVerificationEmail,
        reloadFirebaseUser,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        signOutUser,
        syncProfilePatch,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
