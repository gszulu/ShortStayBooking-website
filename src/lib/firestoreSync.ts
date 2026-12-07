import type { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { BOOTSTRAP_ADMIN_EMAIL, OperationType, db, handleFirestoreError } from './firebase';
import type {
  Application,
  AvailabilityOverride,
  Booking,
  Currency,
  Lang,
  OnboardingDraft,
  Property,
  PropertyStatus,
  PropertyType,
  Review,
  Vibe,
} from '../types/shortstay';

export interface UserProfileBundle {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  role: 'guest' | 'host' | 'admin';
  hostActivated: boolean;
  currency: string;
  lang: Lang;
  wishlist: string[];
  isAdmin: boolean;
}

export interface FirestoreMessage {
  id: string;
  bookingRef: string;
  propertyId: string;
  propertyName: string;
  guestUid: string;
  guestName: string;
  hostUid: string;
  senderRole: 'guest' | 'host' | 'admin' | 'platform';
  senderName: string;
  body: string;
  readByAdmin: boolean;
  createdAtMs: number;
  createdAtDate: string;
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]+$/;

function sanitizeId(raw: string, fallback = 'item'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80);
  return cleaned && VALID_ID_RE.test(cleaned) ? cleaned : fallback;
}

function clamp(val: string | undefined | null, max: number, fallback = ''): string {
  const s = (val ?? '').trim();
  if (!s) return fallback;
  return s.slice(0, max);
}

export function isSafeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 500) return false;
  return trimmed.startsWith('https://') || trimmed.startsWith('/');
}

function toMillis(ts: unknown): number {
  if (ts && typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return Date.now();
}

function toIsoDate(ts: unknown, fallback: string): string {
  if (ts && typeof (ts as Timestamp).toDate === 'function') {
    return (ts as Timestamp).toDate().toISOString().slice(0, 10);
  }
  return fallback;
}

export async function checkIsAdminUser(
  user: FirebaseUser | null,
  pubRole?: string
): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (pubRole === 'admin') return true;
  if (user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) {
    return true;
  }
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function ensureUserProfileDocs(
  user: FirebaseUser,
  overrides?: {
    displayName?: string;
    phone?: string;
    hostActivated?: boolean;
    currency?: string;
    lang?: Lang;
  }
): Promise<UserProfileBundle> {
  const uid = user.uid;
  const pubPath = `users/${uid}`;
  const privPath = `users/${uid}/private/info`;
  const isBootstrapAdmin =
    Boolean(user.emailVerified) && user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;

  let pubData: Record<string, unknown> | null = null;
  let privData: Record<string, unknown> | null = null;

  try {
    const pubSnap = await getDoc(doc(db, 'users', uid));
    if (pubSnap.exists()) {
      pubData = pubSnap.data();
      // Backfill role on legacy docs or bootstrap admin
      const patch: Record<string, unknown> = {};
      if (!pubData.role) {
        patch.role = isBootstrapAdmin ? 'admin' : pubData.hostActivated ? 'host' : 'guest';
      } else if (isBootstrapAdmin && pubData.role !== 'admin') {
        patch.role = 'admin';
      }
      if (Object.keys(patch).length > 0) {
        await updateDoc(doc(db, 'users', uid), {
          ...patch,
          updatedAt: serverTimestamp(),
        });
        pubData = { ...pubData, ...patch };
      }
    } else {
      const initialName = clamp(
        overrides?.displayName || user.displayName || user.email?.split('@')[0],
        80,
        'ShortStay Guest'
      );
      const initialRole: 'guest' | 'host' | 'admin' = isBootstrapAdmin
        ? 'admin'
        : overrides?.hostActivated
          ? 'host'
          : 'guest';
      const initialPub = {
        uid,
        displayName: initialName,
        role: initialRole,
        hostActivated: Boolean(overrides?.hostActivated),
        currency: clamp(overrides?.currency, 6, 'USD'),
        lang: (overrides?.lang === 'sw' ? 'sw' : 'en') as Lang,
        wishlist: [] as string[],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'users', uid), initialPub);
      pubData = initialPub;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, pubPath);
  }

  // Ensure bootstrap admin entry exists in /admins/{uid}
  if (isBootstrapAdmin) {
    try {
      const adminSnap = await getDoc(doc(db, 'admins', uid));
      if (!adminSnap.exists()) {
        await setDoc(doc(db, 'admins', uid), {
          uid,
          adminRole: 'super',
          grantedAt: serverTimestamp(),
        });
      }
    } catch {
      // ignore if not permitted
    }
  }

  try {
    const privSnap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    if (privSnap.exists()) {
      privData = privSnap.data();
    } else {
      const cleanEmail = clamp(user.email, 160, '');
      const cleanPhone = clamp(overrides?.phone, 32, '');
      const initialPriv: Record<string, unknown> = {
        uid,
        email: cleanEmail,
        updatedAt: serverTimestamp(),
      };
      if (cleanPhone) initialPriv.phone = cleanPhone;
      await setDoc(doc(db, 'users', uid, 'private', 'info'), initialPriv);
      privData = initialPriv;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, privPath);
  }

  if (overrides) {
    const pubPatch: Record<string, unknown> = {};
    if (overrides.displayName && overrides.displayName.trim()) {
      pubPatch.displayName = clamp(overrides.displayName, 80, 'ShortStay Guest');
    }
    if (typeof overrides.hostActivated === 'boolean') {
      pubPatch.hostActivated = overrides.hostActivated;
    }
    if (overrides.currency) {
      pubPatch.currency = clamp(overrides.currency, 6, 'USD');
    }
    if (overrides.lang) {
      pubPatch.lang = overrides.lang === 'sw' ? 'sw' : 'en';
    }
    if (Object.keys(pubPatch).length > 0) {
      try {
        await updateDoc(doc(db, 'users', uid), {
          ...pubPatch,
          updatedAt: serverTimestamp(),
        });
        pubData = { ...(pubData || {}), ...pubPatch };
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, pubPath);
      }
    }

    if (overrides.phone && overrides.phone.trim()) {
      const cleanPhone = clamp(overrides.phone, 32);
      try {
        await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
          phone: cleanPhone,
          updatedAt: serverTimestamp(),
        });
        privData = { ...(privData || {}), phone: cleanPhone };
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, privPath);
      }
    }
  }

  const resolvedRole = (
    pubData?.role === 'admin' || pubData?.role === 'host' ? pubData.role : 'guest'
  ) as 'guest' | 'host' | 'admin';
  const isAdmin = await checkIsAdminUser(user, resolvedRole);

  return {
    uid,
    displayName: String(pubData?.displayName || user.displayName || 'Guest'),
    email: String(privData?.email || user.email || ''),
    phone: String(privData?.phone || ''),
    role: isAdmin ? 'admin' : resolvedRole,
    hostActivated: Boolean(pubData?.hostActivated),
    currency: String(pubData?.currency || 'USD'),
    lang: pubData?.lang === 'sw' ? 'sw' : 'en',
    wishlist: Array.isArray(pubData?.wishlist)
      ? (pubData.wishlist as string[]).slice(0, 50)
      : [],
    isAdmin,
  };
}

export async function updateUserPublicFields(
  uid: string,
  patch: Partial<{
    displayName: string;
    hostActivated: boolean;
    currency: string;
    lang: Lang;
    wishlist: string[];
  }>
): Promise<void> {
  const path = `users/${uid}`;
  const cleanPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.displayName !== undefined) {
    cleanPatch.displayName = clamp(patch.displayName, 80, 'ShortStay Guest');
  }
  if (patch.hostActivated !== undefined) {
    cleanPatch.hostActivated = Boolean(patch.hostActivated);
  }
  if (patch.currency !== undefined) {
    cleanPatch.currency = clamp(patch.currency, 6, 'USD');
  }
  if (patch.lang !== undefined) {
    cleanPatch.lang = patch.lang === 'sw' ? 'sw' : 'en';
  }
  if (patch.wishlist !== undefined) {
    cleanPatch.wishlist = patch.wishlist
      .filter((x) => typeof x === 'string' && x.length <= 80)
      .slice(0, 50);
  }
  try {
    await updateDoc(doc(db, 'users', uid), cleanPatch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserPrivateKyc(
  uid: string,
  patch: {
    phone?: string;
    kycType?: 'individual' | 'business';
    brela?: string;
    tin?: string;
  }
): Promise<void> {
  const path = `users/${uid}/private/info`;
  const cleanPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.phone) cleanPatch.phone = clamp(patch.phone, 32);
  if (patch.kycType) cleanPatch.kycType = patch.kycType;
  if (patch.brela) cleanPatch.brela = clamp(patch.brela, 40);
  if (patch.tin) cleanPatch.tin = clamp(patch.tin, 40);

  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'info'), cleanPatch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

function docToProperty(data: Record<string, unknown>): Property {
  const id = String(data.id || 'stay');
  const city = String(data.city || 'Dar es Salaam');
  const area = String(data.area || city);
  const type = (['Apartment', 'Homes', 'Hotel', 'Lodge', 'Villa'].includes(String(data.type))
    ? data.type
    : 'Apartment') as PropertyType;
  const vibe = (['beach', 'safari', 'city', 'culture'].includes(String(data.vibe))
    ? data.vibe
    : 'city') as Vibe;
  const status = (['open', 'snoozed', 'closed'].includes(String(data.status))
    ? data.status
    : 'open') as PropertyStatus;
  const base = Number(data.basePriceUSD) || 60;
  const maxGuests = Number(data.maxGuests) || 4;
  const bedrooms = typeof data.bedrooms === 'number' ? data.bedrooms : 1;
  const bathrooms = typeof data.bathrooms === 'number' ? data.bathrooms : 1;
  const cleaningFeeUSD = typeof data.cleaningFeeUSD === 'number' ? data.cleaningFeeUSD : 0;
  const quality = Number(data.quality) || 4;
  const number = String(data.number || 'MZ-DAR-000900');
  const amenities = Array.isArray(data.amenities)
    ? (data.amenities as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 30)
    : ['Free WiFi', 'Air conditioning'];
  const imageUrls = Array.isArray(data.imageUrls)
    ? (data.imageUrls as unknown[])
        .filter((x): x is string => typeof x === 'string' && isSafeImageUrl(x))
        .slice(0, 12)
    : [];

  return {
    id,
    name: String(data.name || 'ShortStay Property'),
    number,
    type,
    city,
    region: String(data.region || city),
    area,
    address: String(data.address || `${area}, ${city}`),
    lat: -6.77,
    lng: 39.27,
    quality,
    seedScore: 0,
    seedCount: 0,
    vibe,
    palette: id.length % 9,
    status,
    currency: (data.currency === 'TZS' ? 'TZS' : 'USD') as Currency,
    groupPricing: true,
    singlePct: 10,
    weeklyPct: 10,
    monthlyPct: 20,
    memberPrices: true,
    maxNights: 90,
    childPolicy: [
      { from: 0, to: 2, type: 'free' },
      { from: 3, to: 17, type: 'free' },
    ],
    instant: true,
    languages: ['Swahili', 'English'],
    hostId: String(data.hostUid || 'h-vsg'),
    checkIn: ['14:00', '20:00'],
    checkOut: ['08:00', '11:00'],
    smoking: false,
    pets: false,
    parties: false,
    ratePlans: [
      {
        id: 'flex',
        name: 'Flexible – 5 days',
        type: 'standard',
        freeCancelDays: 5,
        payNow: true,
        meals: 'Room only',
      },
      {
        id: 'nr',
        name: 'Non-refundable',
        type: 'nonref',
        discount: 10,
        payNow: true,
        meals: 'Room only',
      },
    ],
    freeWifi: amenities.includes('Free WiFi'),
    highlights: amenities.slice(0, 3).concat(['ShortStay verified']),
    facilities: { General: amenities.length ? amenities : ['Free WiFi'] },
    about: String(data.about || `${String(data.name)} in ${area}, ${city}.`),
    neighbourhood: `${area}, ${city}`,
    host: 'ShortStay verified host',
    openSince: '2026',
    built: '—',
    hostOnSite: false,
    keyCollection: 'Details sent after booking.',
    launchDeal: { on: false },
    cleaningFeeUSD,
    bedrooms,
    bathrooms,
    imageUrls,
    rooms: [
      {
        id: `${id}-u1`,
        code: 'U1',
        name: type === 'Hotel' ? 'Standard Room' : `${bedrooms}-Bedroom ${type}`,
        unitNo: `${number}-U01`,
        count: 2,
        base,
        maxGuests,
        maxAdults: maxGuests,
        maxChildren: 2,
        maxInfants: 1,
        size: 55,
        beds: [`${Math.max(1, bedrooms)} bedroom(s)`],
        bathrooms: `${bathrooms} private bathroom(s)`,
        amenities: amenities.slice(0, 8),
      },
    ],
  };
}

export async function fetchPublicProperties(): Promise<Property[]> {
  const path = 'properties';
  try {
    const q = query(collection(db, 'properties'), where('status', '==', 'open'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => docToProperty(d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchAllPropertiesAdmin(): Promise<Property[]> {
  const path = 'properties';
  try {
    const q = query(collection(db, 'properties'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => docToProperty(d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchMyProperties(uid: string): Promise<Property[]> {
  const path = 'properties';
  try {
    const q = query(collection(db, 'properties'), where('hostUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => docToProperty(d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

function buildPropertyPayload(prop: Property, hostUid: string): Record<string, unknown> {
  const id = sanitizeId(prop.id, `prop-${Date.now()}`);
  const basePriceUSD = Math.min(100000, Math.max(1, Number(prop.rooms[0]?.base) || 50));
  const maxGuests = Math.min(30, Math.max(1, Math.round(prop.rooms[0]?.maxGuests || 2)));
  const bedrooms = Math.min(50, Math.max(0, Math.round(prop.bedrooms ?? 1)));
  const bathrooms = Math.min(50, Math.max(1, Math.round(prop.bathrooms ?? 1)));
  const cleaningFeeUSD = Math.min(10000, Math.max(0, Number(prop.cleaningFeeUSD ?? 0)));
  const quality = Math.min(5, Math.max(1, Math.round(prop.quality || 4)));
  const rawAmen = Object.values(prop.facilities || {}).flat();
  const amenities = Array.from(new Set(rawAmen))
    .map((a) => clamp(a, 60))
    .filter(Boolean)
    .slice(0, 30);
  const imageUrls = (prop.imageUrls || [])
    .map((u) => u.trim())
    .filter((u) => isSafeImageUrl(u))
    .slice(0, 12);

  return {
    id,
    hostUid: sanitizeId(hostUid, 'h-vsg'),
    name: clamp(prop.name, 80, 'ShortStay Property').padEnd(3, ' '),
    number: clamp(prop.number, 32, 'MZ-DAR-000901'),
    type: (['Apartment', 'Homes', 'Hotel', 'Lodge', 'Villa'].includes(prop.type)
      ? prop.type
      : 'Apartment') as PropertyType,
    city: clamp(prop.city, 60, 'Dar es Salaam'),
    region: clamp(prop.region || prop.city, 60, 'Dar es Salaam'),
    area: clamp(prop.area || prop.city, 80, 'Masaki'),
    address: clamp(prop.address || prop.city, 200, 'Dar es Salaam'),
    status: (['open', 'snoozed', 'closed'].includes(prop.status) ? prop.status : 'open') as PropertyStatus,
    vibe: (['beach', 'safari', 'city', 'culture'].includes(prop.vibe) ? prop.vibe : 'city') as Vibe,
    basePriceUSD,
    cleaningFeeUSD,
    currency: prop.currency === 'TZS' ? 'TZS' : 'USD',
    about: clamp(prop.about, 2000, ''),
    maxGuests,
    bedrooms,
    bathrooms,
    amenities,
    imageUrls,
    quality,
  };
}

export async function savePropertyToFirestore(prop: Property, hostUid: string): Promise<void> {
  const id = sanitizeId(prop.id, `prop-${Date.now()}`);
  const path = `properties/${id}`;
  const basePayload = buildPropertyPayload(prop, hostUid);
  try {
    const existingSnap = await getDoc(doc(db, 'properties', id));
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      const { id: _i, hostUid: _h, ...mutableFields } = basePayload;
      void _i;
      void _h;
      await updateDoc(doc(db, 'properties', id), {
        ...mutableFields,
        id: existingData.id,
        hostUid: existingData.hostUid,
        createdAt: existingData.createdAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'properties', id), {
        ...basePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateHostPropertyStatus(
  propId: string,
  patch: Partial<{ status: PropertyStatus; basePriceUSD: number; about: string }>
): Promise<void> {
  const path = `properties/${propId}`;
  const cleanPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.status) cleanPatch.status = patch.status;
  if (patch.basePriceUSD !== undefined) {
    cleanPatch.basePriceUSD = Math.min(100000, Math.max(1, patch.basePriceUSD));
  }
  if (patch.about !== undefined) {
    cleanPatch.about = clamp(patch.about, 2000);
  }
  try {
    const snap = await getDoc(doc(db, 'properties', propId));
    if (!snap.exists()) return;
    await updateDoc(doc(db, 'properties', propId), cleanPatch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

function docToBooking(data: Record<string, unknown>): Booking {
  const validStatuses: Booking['status'][] = [
    'pending',
    'confirmed',
    'checked_in',
    'completed',
    'cancelled',
    'no_show',
  ];
  const statusStr = String(data.status || 'confirmed');
  return {
    ref: String(data.ref || ''),
    propertyId: String(data.propertyId || ''),
    roomTypeId: String(data.roomTypeId || ''),
    ratePlanId: String(data.ratePlanId || 'flex'),
    checkIn: String(data.checkIn || ''),
    checkOut: String(data.checkOut || ''),
    rooms: Number(data.rooms) || 1,
    adults: Number(data.adults) || 1,
    children: [],
    guest: {
      name: String(data.guestName || 'Guest'),
      email: data.guestEmail ? String(data.guestEmail) : undefined,
      phone: data.guestPhone ? String(data.guestPhone) : undefined,
    },
    guestId: String(data.guestUid || ''),
    payment: {
      method: String(data.paymentMethod || 'M-Pesa'),
      amountTZS: Number(data.totalTZS) || 0,
      escrow: (['held', 'released', 'refunded', 'part-released'].includes(String(data.escrow))
        ? data.escrow
        : 'held') as Booking['payment']['escrow'],
    },
    totalTZS: Number(data.totalTZS) || 0,
    commissionTZS: Number(data.commissionTZS) || 0,
    hostNetTZS: Number(data.hostNetTZS) || 0,
    freeUntil: null,
    nonref: String(data.ratePlanId) === 'nr',
    pass: 'night',
    status: (validStatuses.includes(statusStr as Booking['status'])
      ? statusStr
      : 'confirmed') as Booking['status'],
    bookedAt: toMillis(data.createdAt),
    requests: data.specialRequests ? String(data.specialRequests) : undefined,
  };
}

export function subscribeUserBookings(
  uid: string,
  onData: (bookings: Booking[]) => void
): Unsubscribe {
  const path = 'bookings';
  const q = query(collection(db, 'bookings'), where('guestUid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => docToBooking(d.data())));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeAllBookingsAdmin(
  onData: (bookings: Booking[]) => void
): Unsubscribe {
  const path = 'bookings';
  const q = query(collection(db, 'bookings'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => docToBooking(d.data())));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function createFirestoreBooking(
  booking: Booking,
  guestUid: string,
  hostUid: string,
  propertyName: string
): Promise<void> {
  const ref = sanitizeId(booking.ref, `SS-${Date.now()}`);
  const path = `bookings/${ref}`;
  const cleanGuestUid = guestUid ? sanitizeId(guestUid, 'guest') : 'guest';
  const payload: Record<string, unknown> = {
    ref,
    propertyId: sanitizeId(booking.propertyId, 'stay'),
    propertyName: clamp(propertyName, 120, 'ShortStay Property'),
    roomTypeId: clamp(booking.roomTypeId, 60, 'room-1'),
    ratePlanId: clamp(booking.ratePlanId, 40, 'flex'),
    guestUid: cleanGuestUid,
    hostUid: sanitizeId(hostUid, 'h-vsg'),
    guestName: clamp(booking.guest.name, 100, 'Guest'),
    checkIn: booking.checkIn.slice(0, 10),
    checkOut: booking.checkOut.slice(0, 10),
    rooms: Math.min(20, Math.max(1, Math.round(booking.rooms || 1))),
    adults: Math.min(30, Math.max(1, Math.round(booking.adults || 1))),
    totalTZS: Math.max(0, Math.round(booking.totalTZS || 0)),
    commissionTZS: Math.max(0, Math.round(booking.commissionTZS || 0)),
    hostNetTZS: Math.max(0, Math.round(booking.hostNetTZS || 0)),
    paymentMethod: clamp(booking.payment.method, 40, 'M-Pesa'),
    escrow: 'held',
    status: booking.status === 'pending' ? 'pending' : 'confirmed',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (booking.guest.email && booking.guest.email.trim()) {
    payload.guestEmail = clamp(booking.guest.email, 160);
  }
  if (booking.guest.phone && booking.guest.phone.trim()) {
    payload.guestPhone = clamp(booking.guest.phone, 32);
  }
  if (booking.requests && booking.requests.trim()) {
    payload.specialRequests = clamp(booking.requests, 500);
  }

  try {
    await setDoc(doc(db, 'bookings', ref), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateFirestoreBookingStatus(
  bookingRef: string,
  status: Booking['status'],
  escrow: Booking['payment']['escrow']
): Promise<void> {
  const ref = sanitizeId(bookingRef);
  const path = `bookings/${ref}`;
  try {
    const snap = await getDoc(doc(db, 'bookings', ref));
    if (!snap.exists()) return;
    await updateDoc(doc(db, 'bookings', ref), {
      status,
      escrow,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchAllAvailability(): Promise<Record<string, AvailabilityOverride>> {
  const path = 'availability';
  try {
    const q = query(collection(db, 'availability'), limit(300));
    const snap = await getDocs(q);
    const out: Record<string, AvailabilityOverride> = {};
    for (const d of snap.docs) {
      const data = d.data();
      const roomTypeId = String(data.roomTypeId || '');
      const date = String(data.date || '');
      if (!roomTypeId || !date) continue;
      const key = `${roomTypeId}|${date}`;
      const ov: AvailabilityOverride = {};
      if (data.blocked) ov.closed = true;
      if (typeof data.priceUSD === 'number') ov.price = data.priceUSD;
      if (typeof data.minStay === 'number') ov.minStay = data.minStay;
      out[key] = ov;
    }
    return out;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveAvailabilityBatch(
  entries: {
    propertyId: string;
    roomTypeId: string;
    date: string;
    blocked: boolean;
    priceUSD?: number;
    minStay?: number;
    updatedBy: string;
  }[]
): Promise<void> {
  if (entries.length === 0) return;
  const path = 'availability';
  try {
    const batch = writeBatch(db);
    for (const item of entries.slice(0, 60)) {
      const id = sanitizeId(`${item.roomTypeId}_${item.date}`, `av-${Date.now()}`);
      const payload: Record<string, unknown> = {
        id,
        propertyId: sanitizeId(item.propertyId, 'stay'),
        roomTypeId: sanitizeId(item.roomTypeId, 'u1'),
        date: item.date.slice(0, 10),
        blocked: Boolean(item.blocked),
        updatedBy: sanitizeId(item.updatedBy, 'admin'),
        updatedAt: serverTimestamp(),
      };
      if (typeof item.priceUSD === 'number' && !Number.isNaN(item.priceUSD)) {
        payload.priceUSD = Math.min(100000, Math.max(1, item.priceUSD));
      }
      if (typeof item.minStay === 'number' && !Number.isNaN(item.minStay)) {
        payload.minStay = Math.min(90, Math.max(1, Math.round(item.minStay)));
      }
      batch.set(doc(db, 'availability', id), payload);
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

function docToMessage(data: Record<string, unknown>, fallbackDate: string): FirestoreMessage {
  return {
    id: String(data.id || ''),
    bookingRef: String(data.bookingRef || ''),
    propertyId: String(data.propertyId || ''),
    propertyName: String(data.propertyName || 'ShortStay Property'),
    guestUid: String(data.guestUid || 'guest'),
    guestName: String(data.guestName || 'Guest'),
    hostUid: String(data.hostUid || 'h-vsg'),
    senderRole: (['guest', 'host', 'admin', 'platform'].includes(String(data.senderRole))
      ? data.senderRole
      : 'guest') as FirestoreMessage['senderRole'],
    senderName: String(data.senderName || 'Guest'),
    body: String(data.body || ''),
    readByAdmin: Boolean(data.readByAdmin),
    createdAtMs: toMillis(data.createdAt),
    createdAtDate: toIsoDate(data.createdAt, fallbackDate),
  };
}

export function subscribeAllMessagesAdmin(
  fallbackDate: string,
  onData: (msgs: FirestoreMessage[]) => void
): Unsubscribe {
  const path = 'messages';
  const q = query(collection(db, 'messages'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => docToMessage(d.data(), fallbackDate))
        .sort((a, b) => a.createdAtMs - b.createdAtMs);
      onData(list);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function sendMessageFirestore(input: {
  bookingRef: string;
  propertyId: string;
  propertyName: string;
  guestUid: string;
  guestName: string;
  hostUid: string;
  senderRole: 'guest' | 'host' | 'admin' | 'platform';
  senderName: string;
  body: string;
  readByAdmin: boolean;
}): Promise<void> {
  const id = sanitizeId(`msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const path = `messages/${id}`;
  const payload = {
    id,
    bookingRef: sanitizeId(input.bookingRef, 'SS-0000'),
    propertyId: sanitizeId(input.propertyId, 'stay'),
    propertyName: clamp(input.propertyName, 120, 'ShortStay Property'),
    guestUid: sanitizeId(input.guestUid, 'guest'),
    guestName: clamp(input.guestName, 100, 'Guest'),
    hostUid: sanitizeId(input.hostUid, 'h-vsg'),
    senderRole: input.senderRole,
    senderName: clamp(input.senderName, 100, 'Staff'),
    body: clamp(input.body, 1000, 'Message'),
    readByAdmin: Boolean(input.readByAdmin),
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'messages', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function markMessageReadByAdmin(messageId: string): Promise<void> {
  const id = sanitizeId(messageId);
  const path = `messages/${id}`;
  try {
    await updateDoc(doc(db, 'messages', id), { readByAdmin: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchPublishedReviews(fallbackDate: string): Promise<Review[]> {
  const path = 'reviews';
  try {
    const q = query(collection(db, 'reviews'), where('published', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ref: String(data.ref || d.id),
        propertyId: String(data.propertyId || ''),
        guest: String(data.guestName || 'Guest'),
        score: Number(data.score) || 9,
        cats: {},
        liked: String(data.liked || ''),
        disliked: String(data.disliked || ''),
        date: toIsoDate(data.createdAt, fallbackDate),
        reply: String(data.reply || ''),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchAllReviewsAdmin(fallbackDate: string): Promise<Review[]> {
  const path = 'reviews';
  try {
    const q = query(collection(db, 'reviews'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ref: String(data.ref || d.id),
        propertyId: String(data.propertyId || ''),
        guest: String(data.guestName || 'Guest'),
        score: Number(data.score) || 9,
        cats: {},
        liked: String(data.liked || ''),
        disliked: String(data.disliked || ''),
        date: toIsoDate(data.createdAt, fallbackDate),
        reply: String(data.reply || ''),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function postReviewReplyFirestore(reviewRef: string, reply: string): Promise<void> {
  const ref = sanitizeId(reviewRef);
  const path = `reviews/${ref}`;
  try {
    const snap = await getDoc(doc(db, 'reviews', ref));
    if (!snap.exists()) return;
    await updateDoc(doc(db, 'reviews', ref), {
      reply: clamp(reply, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function createFirestoreReview(
  review: Review,
  authorUid: string,
  hostUid: string
): Promise<void> {
  const ref = sanitizeId(review.ref);
  const bookingPath = `bookings/${ref}`;
  const reviewPath = `reviews/${ref}`;

  try {
    const bookingSnap = await getDoc(doc(db, 'bookings', ref));
    if (!bookingSnap.exists() || bookingSnap.data().guestUid !== authorUid) {
      return;
    }
  } catch {
    return;
  }

  const payload: Record<string, unknown> = {
    ref,
    propertyId: sanitizeId(review.propertyId),
    authorUid,
    hostUid: sanitizeId(hostUid, 'h-vsg'),
    guestName: clamp(review.guest, 80, 'Guest'),
    score: Math.min(10, Math.max(1, Number(review.score) || 9)),
    liked: clamp(review.liked, 1000, 'Great stay'),
    published: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (review.disliked && review.disliked.trim()) {
    payload.disliked = clamp(review.disliked, 1000);
  }

  try {
    await setDoc(doc(db, 'reviews', ref), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, reviewPath || bookingPath);
  }
}

export async function createPartnerApplication(
  appRecord: Application,
  applicantUid: string
): Promise<void> {
  const id = sanitizeId(appRecord.id, `APP-${Date.now()}`);
  const path = `applications/${id}`;
  const propName = clamp(String(appRecord.data?.name || ''), 80);
  const city = clamp(String(appRecord.data?.city || ''), 60);

  const payload: Record<string, unknown> = {
    id,
    applicantUid,
    kind: appRecord.kind,
    status: 'pending',
    hostName: clamp(appRecord.hostName, 100, 'Host'),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (propName) payload.propertyName = propName;
  if (city) payload.city = city;
  if (appRecord.data?.summary || appRecord.data?.about) {
    payload.summary = clamp(String(appRecord.data.summary || appRecord.data.about), 500);
  }

  try {
    await setDoc(doc(db, 'applications', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchAdminApplications(fallbackDate: string): Promise<Application[]> {
  const path = 'applications';
  try {
    const q = query(collection(db, 'applications'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        kind: (data.kind || 'listing') as Application['kind'],
        status: (data.status || 'pending') as Application['status'],
        submitted: toIsoDate(data.createdAt, fallbackDate),
        hostName: String(data.hostName || 'Host'),
        hostType: 'individual',
        data: {
          name: String(data.propertyName || 'Submitted Property'),
          city: String(data.city || 'Dar es Salaam'),
          area: String(data.city || 'Dar es Salaam'),
          type: 'Apartment',
          price: 60,
          guests: 2,
          bedrooms: 1,
          bathrooms: 1,
          photos: 10,
          about: String(data.summary || ''),
          applicantUid: String(data.applicantUid || ''),
        },
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function updateApplicationStatus(
  appId: string,
  status: 'approved' | 'denied'
): Promise<void> {
  const id = sanitizeId(appId);
  const path = `applications/${id}`;
  try {
    const snap = await getDoc(doc(db, 'applications', id));
    if (!snap.exists()) return;
    await updateDoc(doc(db, 'applications', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveOnboardingDraftToFirestore(
  uid: string,
  draft: OnboardingDraft
): Promise<void> {
  const path = `drafts/${uid}`;
  const cleanFields: Record<string, unknown> = {
    stepIndex: Math.min(22, Math.max(0, Math.round(draft.i || 0))),
    updatedAt: serverTimestamp(),
  };
  if (draft.category) cleanFields.category = clamp(draft.category, 60);
  if (draft.city) cleanFields.city = clamp(draft.city, 60);
  if (draft.name) cleanFields.propertyName = clamp(draft.name, 80);
  if (typeof draft.price === 'number' && !Number.isNaN(draft.price)) {
    cleanFields.priceUSD = Math.min(100000, Math.max(0, draft.price));
  }

  try {
    const snap = await getDoc(doc(db, 'drafts', uid));
    if (snap.exists()) {
      await updateDoc(doc(db, 'drafts', uid), cleanFields);
    } else {
      await setDoc(doc(db, 'drafts', uid), {
        uid,
        ...cleanFields,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchOnboardingDraftFromFirestore(uid: string): Promise<{
  stepIndex: number;
  category?: string;
  city?: string;
  propertyName?: string;
  priceUSD?: number;
} | null> {
  const path = `drafts/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'drafts', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      stepIndex: Number(data.stepIndex) || 0,
      category: data.category ? String(data.category) : undefined,
      city: data.city ? String(data.city) : undefined,
      propertyName: data.propertyName ? String(data.propertyName) : undefined,
      priceUSD: typeof data.priceUSD === 'number' ? data.priceUSD : undefined,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function deleteOnboardingDraftFromFirestore(uid: string): Promise<void> {
  const path = `drafts/${uid}`;
  try {
    await deleteDoc(doc(db, 'drafts', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
