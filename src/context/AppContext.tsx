import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  isSignInWithEmailLink,
  onAuthStateChanged,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  signInWithPopup,
  signOut,
  updatePassword,
  type User as FirebaseUser,
} from 'firebase/auth';
import * as E from '../lib/engine';
import { app, auth, googleProvider, isSuperAdminEmail } from '../lib/firebase';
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
import { readSsrBootstrap } from '../lib/ssrData';
import {
  CANONICAL_ORIGIN,
  HOMEPAGE_DESCRIPTION,
  HOMEPAGE_TITLE,
  cityToSlug,
  isNoIndexRoute,
  legacyHashToPath,
  pathToRoute,
  routeToPath,
  slugToCityLabel,
  type RouteState,
} from '../lib/routes';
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
const EMAIL_LINK_KEY = 'shortstay-email-link-v1';

export interface EmailLinkRequest {
  email: string;
  name?: string;
  phone?: string;
  listing?: boolean;
  /** The person chooses a password once the link has proved the address is theirs. */
  setPassword?: boolean;
}

export const MIN_PASSWORD_LENGTH = 8;

// Remembers who asked for the sign-in link, so opening it in the same browser needs no retyping.
export function readEmailLinkRequest(): EmailLinkRequest | null {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(EMAIL_LINK_KEY) || 'null');
    return parsed && typeof parsed.email === 'string' ? (parsed as EmailLinkRequest) : null;
  } catch {
    return null;
  }
}

// Customers have only been able to choose their own password, after confirming their email, since this moment.
const OWN_PASSWORDS_SINCE = Date.parse('2026-12-30T09:36:00Z');

// Accounts made before email links may still hold a password, possibly set by someone who never
// owned the address. Replace it with a random one nobody knows, which also ends their sessions.
// The super admin never signs in with a password, so theirs is always replaced.
async function retireOldPassword(user: FirebaseUser): Promise<void> {
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${app.options.apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: await user.getIdToken() }),
    }
  );
  const account = res.ok ? (await res.json()).users?.[0] : null;
  if (account && !account.passwordHash && !account.passwordUpdatedAt) return;
  if (!isSuperAdminEmail(user.email) && Number(account?.passwordUpdatedAt) >= OWN_PASSWORDS_SINCE) return;
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  await updatePassword(user, `Aa1!${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`);
}

function storeEmailLinkRequest(req: EmailLinkRequest | null): void {
  try {
    if (req) window.localStorage.setItem(EMAIL_LINK_KEY, JSON.stringify(req));
    else window.localStorage.removeItem(EMAIL_LINK_KEY);
  } catch {
    // Storage can be blocked; the person is then asked for their email when the link opens.
  }
}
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

export type { RouteState };

function redirectLegacyHashIfNeeded(): boolean {
  if (typeof window === 'undefined' || !window.location.hash) return false;
  if (isSignInWithEmailLink(auth, window.location.href)) return false;
  const target = legacyHashToPath(window.location.hash);
  if (!target) return false;
  window.history.replaceState(null, '', target);
  return true;
}

export function parseLocation(): RouteState {
  redirectLegacyHashIfNeeded();
  return pathToRoute(window.location.pathname);
}

function setMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonicalLink(href: string): void {
  let el = document.querySelector('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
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
  publicCatalogStatus: 'idle' | 'loading' | 'loaded' | 'error';
  isPropertyConfirmedMissing: (id: string) => boolean;
  isDestinationConfirmedMissing: (citySlug: string) => boolean;
  refreshAdminData: () => Promise<void>;
  signInWithGoogle: (opts?: GoogleSignInOptions) => Promise<UserProfileBundle>;
  signInWithPassword: (email: string, password: string) => Promise<UserProfileBundle>;
  setAccountPassword: (password: string) => Promise<void>;
  sendEmailLink: (req: EmailLinkRequest) => Promise<void>;
  emailLinkOpened: boolean;
  completeEmailLink: (email: string) => Promise<UserProfileBundle>;
  dismissEmailLink: () => void;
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
  const ssr = readSsrBootstrap();
  if (ssr.properties.length > 0) {
    s.properties = ssr.properties;
  }
  if (prefs.currency) s.me.currency = prefs.currency;
  if (prefs.lang) s.me.lang = prefs.lang;
  if (prefs.wishlist) s.wishlist = prefs.wishlist;
  return s;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [today] = useState(() => E.localToday());
  const [ssrBoot] = useState(() => readSsrBootstrap());
  const [S, setS] = useState<AppState>(() => loadInitialState(today));
  const [route, setRoute] = useState<RouteState>(() => parseLocation());
  const [publicCatalogStatus, setPublicCatalogStatus] = useState<'idle' | 'loading' | 'loaded' | 'error'>(
    'idle'
  );
  const [ssrNotFoundPath] = useState<string | null>(() => (ssrBoot.notFound ? ssrBoot.path || window.location.pathname : null));
  const [q, setQ] = useState<SearchQuery>(() => {
    const prefs = loadPrefs(today);
    const initRoute = parseLocation();
    const params = new URLSearchParams(window.location.search);
    const knownCities = ssrBoot.properties.map((p) => p.city);
    const initialDest =
      initRoute.name === 'destinations' && initRoute.param
        ? ssrBoot.city || slugToCityLabel(initRoute.param, knownCities)
        : params.get('dest') ?? 'Dar es Salaam';
    return {
      dest: initialDest,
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
  const [emailLinkOpened, setEmailLinkOpened] = useState(() => isSignInWithEmailLink(auth, window.location.href));
  const profileOverrides = useRef<Parameters<typeof ensureUserProfileDocs>[1]>(undefined);
  const profileLoads = useRef(new Map<string, Promise<UserProfileBundle>>());

  // The auth listener and the sign-in call both need the profile; share one load so a new
  // account's documents are only created once, with the details the person entered.
  const loadProfile = useCallback((user: FirebaseUser): Promise<UserProfileBundle> => {
    const running = profileLoads.current.get(user.uid);
    if (running) return running;
    const overrides = profileOverrides.current;
    profileOverrides.current = undefined;
    const load = ensureUserProfileDocs(user, overrides).finally(() => profileLoads.current.delete(user.uid));
    profileLoads.current.set(user.uid, load);
    return load;
  }, []);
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
    const syncRouteFromLocation = () => {
      redirectLegacyHashIfNeeded();
      const next = pathToRoute(window.location.pathname);
      setRoute(next);
      if (next.name === 'destinations' && next.param) {
        setQ((prev) => ({ ...prev, dest: slugToCityLabel(next.param) }));
      } else if (next.name === 'search') {
        const params = new URLSearchParams(window.location.search);
        const destParam = params.get('dest');
        if (destParam !== null) {
          setQ((prev) => ({ ...prev, dest: destParam }));
        }
      }
      window.scrollTo(0, 0);
    };

    const onDocumentClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== '_self') return;
      if (anchor.hasAttribute('download')) return;

      const rawHref = anchor.getAttribute('href') || '';
      if (!rawHref || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:') || rawHref.startsWith('javascript:')) {
        return;
      }

      if (rawHref.startsWith('#')) {
        const redirected = legacyHashToPath(rawHref);
        if (!redirected) return;
        e.preventDefault();
        window.history.pushState(null, '', redirected);
        syncRouteFromLocation();
        return;
      }

      let url: URL;
      try {
        url = new URL(anchor.href, window.location.origin);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (
        url.pathname === '/robots.txt' ||
        url.pathname === '/sitemap.xml' ||
        url.pathname.startsWith('/assets/')
      ) {
        return;
      }

      e.preventDefault();
      const nextFull = `${url.pathname}${url.search}`;
      const currentFull = `${window.location.pathname}${window.location.search}`;
      if (nextFull !== currentFull || window.location.hash) {
        window.history.pushState(null, '', nextFull);
      }
      syncRouteFromLocation();
    };

    window.addEventListener('hashchange', syncRouteFromLocation);
    window.addEventListener('popstate', syncRouteFromLocation);
    document.addEventListener('click', onDocumentClick);
    return () => {
      window.removeEventListener('hashchange', syncRouteFromLocation);
      window.removeEventListener('popstate', syncRouteFromLocation);
      document.removeEventListener('click', onDocumentClick);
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

  // Load public listings, availability overrides, and published reviews from Firestore on boot.
  // Never wipe SSR-hydrated listings or crash the page if Firestore fails, times out, or is blocked; retry quietly.
  useEffect(() => {
    let active = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    const retryDelays = [4000, 10000, 25000];

    const loadPublicData = async (attempt: number) => {
      if (!active) return;
      if (attempt === 0) {
        setPublicCatalogStatus((prev) => (prev === 'loaded' ? prev : 'loading'));
      }
      try {
        const [propsRes, reviewsRes, availRes] = await Promise.allSettled([
          fetchPublicProperties(),
          fetchPublishedReviews(today),
          fetchAllAvailability(),
        ]);
        if (!active) return;

        const remoteProps = propsRes.status === 'fulfilled' ? propsRes.value : null;
        const remoteReviews = reviewsRes.status === 'fulfilled' ? reviewsRes.value : null;
        const remoteAvail = availRes.status === 'fulfilled' ? availRes.value : null;

        if (remoteProps || remoteReviews || remoteAvail) {
          updateState((draft) => {
            if (remoteProps) {
              const propMap = new Map(draft.properties.map((p) => [p.id, p]));
              for (const rp of remoteProps) propMap.set(rp.id, rp);
              draft.properties = Array.from(propMap.values());
            }
            if (remoteReviews) {
              const revMap = new Map(draft.reviews.map((r) => [r.ref, r]));
              for (const rr of remoteReviews) revMap.set(rr.ref, rr);
              draft.reviews = Array.from(revMap.values());
            }
            if (remoteAvail) {
              draft.availability = { ...draft.availability, ...remoteAvail };
            }
          });
        }

        if (remoteProps) {
          setPublicCatalogStatus('loaded');
        } else {
          setPublicCatalogStatus('error');
          if (attempt < retryDelays.length) {
            retryTimer = setTimeout(() => {
              void loadPublicData(attempt + 1);
            }, retryDelays[attempt]);
          }
        }
      } catch {
        if (!active) return;
        setPublicCatalogStatus('error');
        if (attempt < retryDelays.length) {
          retryTimer = setTimeout(() => {
            void loadPublicData(attempt + 1);
          }, retryDelays[attempt]);
        }
      }
    };

    void loadPublicData(0);

    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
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

    const authUnsub = onAuthStateChanged(auth, async (sessionUser) => {
      cleanupSubs();
      // An address nobody has proved they own is never a signed-in account.
      const fbUser = sessionUser?.emailVerified ? sessionUser : null;
      if (sessionUser && !fbUser && auth.currentUser === sessionUser) {
        void signOut(auth);
      }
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
        const profile = await loadProfile(fbUser);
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
  }, [today, updateState, loadProfile]);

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
    profileOverrides.current = {
      displayName: opts?.displayName,
      phone: opts?.phone,
      hostActivated: opts?.activateHost,
    };
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (!cred.user.emailVerified) {
        await signOut(auth);
        throw new Error('auth/unverified-email');
      }
      const profile = await loadProfile(cred.user);
      applyProfileToState(cred.user, profile, opts?.activateHost);
      return profile;
    } finally {
      profileOverrides.current = undefined;
    }
  };

  const signInWithPassword = async (email: string, password: string): Promise<UserProfileBundle> => {
    const cleanEmail = email.trim().toLowerCase();
    if (isSuperAdminEmail(cleanEmail)) throw new Error('auth/admin-no-password');
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    if (!cred.user.emailVerified) {
      await signOut(auth);
      throw new Error('auth/email-not-confirmed');
    }
    const profile = await loadProfile(cred.user);
    applyProfileToState(cred.user, profile);
    return profile;
  };

  // Only reached right after an email link, so the address is always confirmed before a password exists.
  const setAccountPassword = async (password: string): Promise<void> => {
    const user = auth.currentUser;
    if (!user?.emailVerified) throw new Error('auth/requires-recent-login');
    if (isSuperAdminEmail(user.email)) throw new Error('auth/admin-no-password');
    await updatePassword(user, password);
  };

  const sendEmailLink = async (req: EmailLinkRequest): Promise<void> => {
    const email = req.email.trim().toLowerCase();
    await sendSignInLinkToEmail(auth, email, {
      // Kept in the link itself, so it also works when opened on another device.
      url: `${window.location.origin}/${req.setPassword ? '?setPassword=1' : ''}`,
      handleCodeInApp: true,
    });
    storeEmailLinkRequest({ ...req, email });
  };

  const dismissEmailLink = () => {
    // Drop the one-time code from the address bar and history entry.
    window.history.replaceState(null, '', '/');
    setEmailLinkOpened(false);
  };

  const completeEmailLink = async (email: string): Promise<UserProfileBundle> => {
    const cleanEmail = email.trim().toLowerCase();
    const link = window.location.href;
    await auth.authStateReady();
    // Close any other session first, so the details below can only reach the account being signed in.
    if (auth.currentUser && (!auth.currentUser.emailVerified || auth.currentUser.email !== cleanEmail)) {
      await signOut(auth);
    }
    const request = readEmailLinkRequest();
    profileOverrides.current =
      request?.email === cleanEmail ? { displayName: request.name, phone: request.phone } : undefined;
    try {
      const cred = await signInWithEmailLink(auth, cleanEmail, link);
      try {
        await retireOldPassword(cred.user);
      } catch (err) {
        await signOut(auth);
        throw err;
      }
      const profile = await loadProfile(cred.user);
      applyProfileToState(cred.user, profile);
      storeEmailLinkRequest(null);
      return profile;
    } finally {
      profileOverrides.current = undefined;
    }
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
    const nextPath = routeToPath(target);
    const currentFull = `${window.location.pathname}${window.location.search}`;
    if (currentFull !== nextPath || window.location.hash) {
      window.history.pushState(null, '', nextPath);
    }
    const url = new URL(nextPath, window.location.origin);
    const next = pathToRoute(url.pathname);
    setRoute(next);
    if (next.name === 'destinations' && next.param) {
      setQ((prev) => ({ ...prev, dest: slugToCityLabel(next.param) }));
    } else if (next.name === 'search') {
      const destParam = url.searchParams.get('dest');
      if (destParam !== null) {
        setQ((prev) => ({ ...prev, dest: destParam }));
      }
    }
    window.scrollTo(0, 0);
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

  const isPropertyConfirmedMissing = useCallback(
    (id: string) => {
      if (S.properties.some((p) => p.id === id)) return false;
      const expectedPath = `/stays/${encodeURIComponent(id)}`;
      if (ssrNotFoundPath && (ssrNotFoundPath === window.location.pathname || ssrNotFoundPath === expectedPath)) {
        return true;
      }
      return publicCatalogStatus === 'loaded';
    },
    [S.properties, ssrNotFoundPath, publicCatalogStatus]
  );

  const isDestinationConfirmedMissing = useCallback(
    (citySlug: string) => {
      const normalized = cityToSlug(citySlug);
      const hasMatch = S.properties.some(
        (p) => p.status === 'open' && (cityToSlug(p.city) === normalized || cityToSlug(p.area) === normalized)
      );
      if (hasMatch) return false;
      if (ssrNotFoundPath && ssrNotFoundPath === window.location.pathname) {
        return true;
      }
      return publicCatalogStatus === 'loaded';
    },
    [S.properties, ssrNotFoundPath, publicCatalogStatus]
  );

  useEffect(() => {
    const openProps = S.properties.filter((p) => p.status === 'open');
    const knownCities = Array.from(new Set(openProps.map((p) => p.city)));
    const noindex = isNoIndexRoute(route.name);

    let title = HOMEPAGE_TITLE;
    let description = HOMEPAGE_DESCRIPTION;
    let canonicalPath = '/';
    let ogImage = '';
    let effectiveNoindex = noindex;

    if (zone === 'admin') {
      title = 'ShortStay Extranet · Partner & Admin Console';
      description = 'ShortStay administration console.';
      canonicalPath = window.location.pathname || '/admin';
    } else if (route.name === 'home') {
      title = HOMEPAGE_TITLE;
      description = HOMEPAGE_DESCRIPTION;
      canonicalPath = '/';
      const firstImg = openProps.find((p) => p.imageUrls?.[0])?.imageUrls?.[0];
      if (firstImg) ogImage = firstImg;
    } else if (route.name === 'stay') {
      const p = S.properties.find((x) => x.id === route.param);
      if (p) {
        title = `${p.name} — ${p.area}, ${p.city} | ShortStay.com`;
        description = (p.about || `${p.type} in ${p.area}, ${p.city}.`).replace(/\s+/g, ' ').trim().slice(0, 160);
        canonicalPath = `/stays/${encodeURIComponent(p.id)}`;
        ogImage = p.imageUrls?.[0] || '';
      } else if (isPropertyConfirmedMissing(route.param)) {
        title = 'Listing Not Found | ShortStay.com';
        description = 'This listing could not be found on ShortStay.com.';
        canonicalPath = `/stays/${encodeURIComponent(route.param)}`;
        effectiveNoindex = true;
      } else {
        // Keep server-rendered metadata while loading or retrying
        return;
      }
    } else if (route.name === 'destinations') {
      const cityName = slugToCityLabel(route.param, knownCities);
      const slug = cityToSlug(cityName);
      title = `Stays & Serviced Apartments in ${cityName} | ShortStay.com`;
      description = `Browse available apartments, villas and short stays in ${cityName}. Compare nightly prices in USD and TZS.`;
      canonicalPath = `/destinations/${slug}`;
      const matchImg = openProps.find(
        (p) => cityToSlug(p.city) === slug && p.imageUrls?.[0]
      )?.imageUrls?.[0];
      if (matchImg) ogImage = matchImg;
      if (isDestinationConfirmedMissing(slug)) {
        effectiveNoindex = true;
      }
    } else if (route.name === 'search') {
      title = 'Search Stays in Tanzania | ShortStay.com';
      description = 'Search available serviced apartments, villas and short stays across Tanzania.';
      canonicalPath = '/search';
    } else if (route.name === 'help') {
      title = 'Help & Policies | ShortStay.com';
      description = 'How bookings, cancellations, city tax, host commissions, and reviews work on ShortStay.com.';
      canonicalPath = '/help';
    } else if (route.name === 'not-found') {
      title = 'Page Not Found | ShortStay.com';
      description = 'The requested page could not be found on ShortStay.com.';
      canonicalPath = window.location.pathname || '/';
    } else {
      const label = route.name.replace(/-/g, ' ');
      title = `ShortStay.com · ${label}`;
      canonicalPath = window.location.pathname || '/';
    }

    const canonicalUrl = `${CANONICAL_ORIGIN}${canonicalPath}`;
    document.title = title;
    setMetaTag('name', 'description', description);
    setMetaTag('name', 'robots', effectiveNoindex ? 'noindex, nofollow' : 'index, follow');
    setMetaTag('property', 'og:title', title);
    setMetaTag('property', 'og:description', description);
    setMetaTag('property', 'og:url', canonicalUrl);
    setMetaTag('name', 'twitter:title', title);
    setMetaTag('name', 'twitter:description', description);
    if (ogImage) {
      setMetaTag('property', 'og:image', ogImage);
      setMetaTag('name', 'twitter:image', ogImage);
    }
    setCanonicalLink(canonicalUrl);
  }, [route.name, route.param, zone, S.properties, isPropertyConfirmedMissing, isDestinationConfirmedMissing]);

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
        publicCatalogStatus,
        isPropertyConfirmedMissing,
        isDestinationConfirmedMissing,
        refreshAdminData,
        signInWithGoogle,
        signInWithPassword,
        setAccountPassword,
        sendEmailLink,
        emailLinkOpened,
        completeEmailLink,
        dismissEmailLink,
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
