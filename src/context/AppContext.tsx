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
import { auth, googleProvider } from '../lib/firebase';
import {
  ensureUserProfileDocs,
  fetchAdminApplications,
  fetchAllAvailability,
  fetchAllPropertiesAdmin,
  fetchAllReviewsAdmin,
  fetchMyProperties,
  fetchOnboardingDraftFromFirestore,
  fetchPublicProperties,
  fetchPublishedReviews,
  subscribeAllBookingsAdmin,
  subscribeAllMessagesAdmin,
  subscribeUserBookings,
  updateUserPublicFields,
  type FirestoreMessage,
  type UserProfileBundle,
} from '../lib/firestoreSync';
import { seed } from '../lib/seed';
import type { AppState, CheckoutState, Lang, SearchQuery } from '../types/shortstay';
import { createBlankDraft } from '../pages/OnboardingPages';

const STORAGE_KEY = 'shortstay-demo-v2';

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
  adminMessages: FirestoreMessage[];
  adminLoading: boolean;
  refreshAdminData: () => Promise<void>;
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
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed && parsed.seededFor === today) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  const s = seed(today);
  s.seededFor = today;
  return s;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [today] = useState(() => E.localToday());
  const [S, setS] = useState<AppState>(() => loadInitialState(today));
  const [route, setRoute] = useState<RouteState>(() => parseLocation());
  const [q, setQ] = useState<SearchQuery>(() => ({
    dest: 'Dar es Salaam',
    checkIn: E.addDays(today, 7),
    checkOut: E.addDays(today, 10),
    adults: 2,
    children: [],
    rooms: 1,
    entire: false,
    work: false,
  }));
  const [co, setCo] = useState<CheckoutState | null>(null);
  const [hostProperty, setHostProperty] = useState('masaki-comfort-ii');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [guestModalOpen, setGuestModalOpen] = useState(false);
  const [currencyModalOpen, setCurrencyModalOpen] = useState(false);
  const [authIntent, setAuthIntent] = useState<AuthIntent>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState(false);
  const [adminMessages, setAdminMessages] = useState<FirestoreMessage[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  const persist = (next: AppState) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  };

  const updateState = useCallback((updater: (draft: AppState) => void) => {
    setS((prev) => {
      const copy = structuredClone(prev);
      E.releaseExpiredHolds(copy);
      updater(copy);
      persist(copy);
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
          persist(copy);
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
        if (
          remoteProps.length > 0 ||
          remoteReviews.length > 0 ||
          Object.keys(remoteAvail).length > 0
        ) {
          updateState((draft) => {
            for (const rp of remoteProps) {
              const idx = draft.properties.findIndex((x) => x.id === rp.id);
              if (idx >= 0) {
                draft.properties[idx] = { ...draft.properties[idx], ...rp };
              } else {
                draft.properties.push(rp);
              }
            }
            for (const rr of remoteReviews) {
              const rIdx = draft.reviews.findIndex((x) => x.ref === rr.ref);
              if (rIdx >= 0) {
                draft.reviews[rIdx] = { ...draft.reviews[rIdx], ...rr };
              } else {
                draft.reviews.push(rr);
              }
            }
            draft.availability = { ...draft.availability, ...remoteAvail };
          });
        }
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
      const [allProps, allReviews, allAvail, allApps] = await Promise.all([
        fetchAllPropertiesAdmin(),
        fetchAllReviewsAdmin(today),
        fetchAllAvailability(),
        fetchAdminApplications(today),
      ]);
      updateState((draft) => {
        for (const rp of allProps) {
          const idx = draft.properties.findIndex((x) => x.id === rp.id);
          if (idx >= 0) {
            draft.properties[idx] = { ...draft.properties[idx], ...rp };
          } else {
            draft.properties.push(rp);
          }
        }
        for (const rr of allReviews) {
          const rIdx = draft.reviews.findIndex((x) => x.ref === rr.ref);
          if (rIdx >= 0) {
            draft.reviews[rIdx] = { ...draft.reviews[rIdx], ...rr };
          } else {
            draft.reviews.push(rr);
          }
        }
        draft.availability = { ...draft.availability, ...allAvail };
        for (const app of allApps) {
          const aIdx = draft.applications.findIndex((x) => x.id === app.id);
          if (aIdx >= 0) {
            draft.applications[aIdx] = { ...draft.applications[aIdx], ...app };
          } else {
            draft.applications.unshift(app);
          }
        }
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
    let active = true;

    const authUnsub = onAuthStateChanged(auth, async (fbUser) => {
      if (bookingsUnsub) {
        bookingsUnsub();
        bookingsUnsub = null;
      }
      if (adminBookingsUnsub) {
        adminBookingsUnsub();
        adminBookingsUnsub = null;
      }
      if (adminMessagesUnsub) {
        adminMessagesUnsub();
        adminMessagesUnsub = null;
      }
      setFirebaseUser(fbUser);
      setAuthReady(true);

      if (!fbUser) {
        setIsFirebaseAdmin(false);
        setAdminMessages([]);
        updateState((draft) => {
          draft.me.signedIn = false;
          draft.me.hostActivated = false;
        });
        return;
      }

      try {
        const profile = await ensureUserProfileDocs(fbUser);
        if (!active) return;
        setIsFirebaseAdmin(profile.isAdmin);

        const [myProps, savedDraft, adminApps, adminProps, adminReviews] = await Promise.all([
          fetchMyProperties(fbUser.uid),
          fetchOnboardingDraftFromFirestore(fbUser.uid),
          profile.isAdmin ? fetchAdminApplications(today) : Promise.resolve([]),
          profile.isAdmin ? fetchAllPropertiesAdmin() : Promise.resolve([]),
          profile.isAdmin ? fetchAllReviewsAdmin(today) : Promise.resolve([]),
        ]);
        if (!active) return;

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
          };
          if (existingIdx >= 0) {
            draft.users[existingIdx] = { ...draft.users[existingIdx], ...userRec };
          } else {
            draft.users.push(userRec);
          }

          for (const mp of [...myProps, ...adminProps]) {
            const pIdx = draft.properties.findIndex((x) => x.id === mp.id);
            if (pIdx >= 0) {
              draft.properties[pIdx] = { ...draft.properties[pIdx], ...mp };
            } else {
              draft.properties.push(mp);
            }
          }

          for (const rr of adminReviews) {
            const rIdx = draft.reviews.findIndex((x) => x.ref === rr.ref);
            if (rIdx >= 0) {
              draft.reviews[rIdx] = { ...draft.reviews[rIdx], ...rr };
            } else {
              draft.reviews.push(rr);
            }
          }

          if (savedDraft) {
            if (!draft.draft) draft.draft = createBlankDraft();
            draft.draft.i = savedDraft.stepIndex;
            if (savedDraft.category) draft.draft.category = savedDraft.category;
            if (savedDraft.city) draft.draft.city = savedDraft.city;
            if (savedDraft.propertyName) draft.draft.name = savedDraft.propertyName;
            if (savedDraft.priceUSD !== undefined) draft.draft.price = savedDraft.priceUSD;
          }

          for (const app of adminApps) {
            const aIdx = draft.applications.findIndex((x) => x.id === app.id);
            if (aIdx >= 0) {
              draft.applications[aIdx] = { ...draft.applications[aIdx], ...app };
            } else {
              draft.applications.unshift(app);
            }
          }
        });

        bookingsUnsub = subscribeUserBookings(fbUser.uid, (remoteBookings) => {
          if (!active) return;
          updateState((draft) => {
            for (const rb of remoteBookings) {
              const idx = draft.bookings.findIndex((b) => b.ref === rb.ref);
              if (idx >= 0) {
                draft.bookings[idx] = { ...draft.bookings[idx], ...rb };
              } else {
                draft.bookings.unshift(rb);
              }
            }
          });
        });

        if (profile.isAdmin) {
          adminBookingsUnsub = subscribeAllBookingsAdmin((allBookings) => {
            if (!active) return;
            updateState((draft) => {
              for (const rb of allBookings) {
                const idx = draft.bookings.findIndex((b) => b.ref === rb.ref);
                if (idx >= 0) {
                  draft.bookings[idx] = { ...draft.bookings[idx], ...rb };
                } else {
                  draft.bookings.unshift(rb);
                }
              }
            });
          });
          adminMessagesUnsub = subscribeAllMessagesAdmin(today, (msgs) => {
            if (!active) return;
            setAdminMessages(msgs);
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
      if (bookingsUnsub) bookingsUnsub();
      if (adminBookingsUnsub) adminBookingsUnsub();
      if (adminMessagesUnsub) adminMessagesUnsub();
    };
  }, [today, updateState]);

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
        phone: profile.phone || '+255 700 000 000',
        role: profile.role,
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

  const signOutUser = async () => {
    if (auth.currentUser) {
      await signOut(auth);
    }
    setIsFirebaseAdmin(false);
    setAdminMessages([]);
    updateState((d) => {
      d.me.signedIn = false;
      d.me.hostActivated = false;
      d.me.userId = '';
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
    setS(fresh);
    setCo(null);
    setAuthIntent(null);
    persist(fresh);
    toast('Demo data reset');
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
        adminMessages,
        adminLoading,
        refreshAdminData,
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
