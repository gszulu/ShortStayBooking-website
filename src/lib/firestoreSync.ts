import type { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { bedLines, cleanBedTypes } from './beds';
import { OperationType, SUPER_ADMIN_EMAIL, db, handleFirestoreError, isSuperAdminEmail } from './firebase';
import { buildMasakiComfortApartments } from './seed';
import type {
  Application,
  ApplicationDocument,
  ApplicationStatus,
  AuditLogEntry,
  AvailabilityOverride,
  Booking,
  Complaint,
  ComplaintInternalNote,
  ComplaintMessage,
  ComplaintPriority,
  ComplaintStatus,
  Currency,
  HostPayoutRecord,
  HostPayoutStatus,
  Lang,
  ListingApprovalStatus,
  OnboardingDraft,
  Property,
  PropertyStatus,
  PropertyType,
  RefundRequest,
  RefundStatus,
  Review,
  UserRecord,
  Vibe,
} from '../types/shortstay';

export interface UserProfileBundle {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  role: 'guest' | 'host' | 'admin';
  hostActivated: boolean;
  suspended: boolean;
  suspendedReason?: string;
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

export function checkIsAdminUser(user: FirebaseUser | null): boolean {
  return Boolean(user && user.emailVerified && isSuperAdminEmail(user.email));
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
  const isSuperAdmin = checkIsAdminUser(user);

  let pubData: Record<string, unknown> | null = null;
  let privData: Record<string, unknown> | null = null;

  try {
    const pubSnap = await getDoc(doc(db, 'users', uid));
    if (pubSnap.exists()) {
      pubData = pubSnap.data();
      // Only update role if super admin verified email matches; never elevate anyone else.
      const patch: Record<string, unknown> = {};
      if (isSuperAdmin && pubData.role !== 'admin') {
        patch.role = 'admin';
      } else if (!pubData.role) {
        patch.role = isSuperAdmin ? 'admin' : pubData.hostActivated ? 'host' : 'guest';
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
      const initialRole: 'guest' | 'host' | 'admin' = isSuperAdmin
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

  // Strictly ignore any stored 'admin' role for non-super-admin accounts
  const storedRole = pubData?.role === 'host' ? 'host' : 'guest';

  return {
    uid,
    displayName: String(pubData?.displayName || user.displayName || 'Guest'),
    email: String(privData?.email || user.email || ''),
    phone: String(privData?.phone || ''),
    role: isSuperAdmin ? 'admin' : storedRole,
    hostActivated: Boolean(pubData?.hostActivated),
    suspended: Boolean(pubData?.suspended),
    suspendedReason: pubData?.suspendedReason ? String(pubData.suspendedReason) : undefined,
    currency: String(pubData?.currency || 'USD'),
    lang: pubData?.lang === 'sw' ? 'sw' : 'en',
    wishlist: Array.isArray(pubData?.wishlist)
      ? (pubData.wishlist as string[]).slice(0, 50)
      : [],
    isAdmin: isSuperAdmin,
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
  const bedTypes = cleanBedTypes(data.bedTypes);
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
    instant: false,
    languages: ['Swahili', 'English'],
    hostId: String(data.hostUid || ''),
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
        payNow: false,
        meals: 'Room only',
      },
      {
        id: 'nr',
        name: 'Non-refundable',
        type: 'nonref',
        discount: 10,
        payNow: false,
        meals: 'Room only',
      },
    ],
    freeWifi: amenities.includes('Free WiFi'),
    highlights: amenities.slice(0, 3),
    facilities: { General: amenities.length ? amenities : ['Free WiFi'] },
    about: String(data.about || `${String(data.name)} in ${area}, ${city}.`),
    neighbourhood: `${area}, ${city}`,
    host: 'Property host',
    openSince: '2026',
    built: '—',
    hostOnSite: false,
    keyCollection: 'Details sent after booking confirmation.',
    launchDeal: { on: false },
    cleaningFeeUSD,
    bedrooms,
    bedTypes,
    bathrooms,
    imageUrls,
    approvalStatus: (
      ['pending', 'approved', 'rejected', 'changes_requested', 'suspended'].includes(String(data.approvalStatus))
        ? String(data.approvalStatus)
        : status === 'open'
          ? 'approved'
          : 'pending'
    ) as ListingApprovalStatus,
    reviewReason: data.reviewReason ? String(data.reviewReason) : undefined,
    reviewedAtMs: data.reviewedAt ? toMillis(data.reviewedAt) : undefined,
    reviewedBy: data.reviewedBy ? String(data.reviewedBy) : undefined,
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
        beds: bedLines(bedTypes, bedrooms),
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
    // Keep legacy live listings (no approvalStatus field) visible as approved; hide explicitly unapproved ones
    return snap.docs
      .map((d) => docToProperty(d.data()))
      .filter((p) => !p.approvalStatus || p.approvalStatus === 'approved');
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

  const payload: Record<string, unknown> = {
    id,
    hostUid: sanitizeId(hostUid, 'host'),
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
    approvalStatus: prop.approvalStatus || 'approved',
  };
  const bedTypes = cleanBedTypes(prop.bedTypes);
  if (bedTypes.length > 0) payload.bedTypes = bedTypes;
  if (prop.reviewReason) {
    payload.reviewReason = clamp(prop.reviewReason, 1000);
  }
  return payload;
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

export async function publishMasakiComfortApartmentAdmin(adminUid: string): Promise<'created' | 'exists'> {
  const id = 'masaki-comfort-apartments';
  const path = `properties/${id}`;
  try {
    const existingSnap = await getDoc(doc(db, 'properties', id));
    if (existingSnap.exists()) {
      return 'exists';
    }
    const prop = buildMasakiComfortApartments(adminUid);
    const payload = buildPropertyPayload(prop, adminUid);
    await setDoc(doc(db, 'properties', id), {
      ...payload,
      approvalStatus: 'approved',
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return 'created';
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateHostPropertyStatus(
  propId: string,
  patch: Partial<{
    status: PropertyStatus;
    basePriceUSD: number;
    cleaningFeeUSD: number;
    about: string;
    maxGuests: number;
    bedrooms: number;
    bathrooms: number;
    amenities: string[];
    imageUrls: string[];
  }>
): Promise<void> {
  const path = `properties/${propId}`;
  const cleanPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  let requiresReview = false;
  if (patch.status) cleanPatch.status = patch.status;
  if (patch.basePriceUSD !== undefined) {
    cleanPatch.basePriceUSD = Math.min(100000, Math.max(1, patch.basePriceUSD));
  }
  if (patch.cleaningFeeUSD !== undefined) {
    cleanPatch.cleaningFeeUSD = Math.min(10000, Math.max(0, patch.cleaningFeeUSD));
  }
  if (patch.about !== undefined) {
    cleanPatch.about = clamp(patch.about, 2000);
    requiresReview = true;
  }
  if (patch.maxGuests !== undefined) {
    cleanPatch.maxGuests = Math.min(30, Math.max(1, Math.round(patch.maxGuests)));
    requiresReview = true;
  }
  if (patch.bedrooms !== undefined) {
    cleanPatch.bedrooms = Math.min(50, Math.max(0, Math.round(patch.bedrooms)));
    requiresReview = true;
  }
  if (patch.bathrooms !== undefined) {
    cleanPatch.bathrooms = Math.min(50, Math.max(1, Math.round(patch.bathrooms)));
    requiresReview = true;
  }
  if (patch.amenities !== undefined) {
    cleanPatch.amenities = patch.amenities.map((a) => clamp(a, 60)).filter(Boolean).slice(0, 30);
    requiresReview = true;
  }
  if (patch.imageUrls !== undefined) {
    cleanPatch.imageUrls = patch.imageUrls.map((u) => u.trim()).filter((u) => isSafeImageUrl(u)).slice(0, 12);
    requiresReview = true;
  }
  if (requiresReview) {
    cleanPatch.approvalStatus = 'pending';
    cleanPatch.status = 'closed';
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
  const statusStr = String(data.status || 'pending');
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
      method: String(data.paymentMethod || 'Manual payment'),
      amountTZS: Number(data.totalTZS) || 0,
      escrow: (['unpaid', 'held', 'released', 'refunded', 'part-released'].includes(String(data.escrow))
        ? data.escrow
        : 'unpaid') as Booking['payment']['escrow'],
    },
    totalTZS: Number(data.totalTZS) || 0,
    commissionTZS: Number(data.commissionTZS) || 0,
    hostNetTZS: Number(data.hostNetTZS) || 0,
    freeUntil: null,
    nonref: String(data.ratePlanId) === 'nr',
    pass: 'night',
    status: (validStatuses.includes(statusStr as Booking['status'])
      ? statusStr
      : 'pending') as Booking['status'],
    bookedAt: toMillis(data.createdAt),
    requests: data.specialRequests ? String(data.specialRequests) : undefined,
    refundedTZS: typeof data.refundedTZS === 'number' ? data.refundedTZS : 0,
    paymentRef: data.paymentRef ? String(data.paymentRef) : undefined,
    paymentDate: data.paymentDate ? String(data.paymentDate) : undefined,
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
    hostUid: sanitizeId(hostUid, 'host'),
    guestName: clamp(booking.guest.name, 100, 'Guest'),
    checkIn: booking.checkIn.slice(0, 10),
    checkOut: booking.checkOut.slice(0, 10),
    rooms: Math.min(20, Math.max(1, Math.round(booking.rooms || 1))),
    adults: Math.min(30, Math.max(1, Math.round(booking.adults || 1))),
    totalTZS: Math.max(0, Math.round(booking.totalTZS || 0)),
    commissionTZS: Math.max(0, Math.round(booking.commissionTZS || 0)),
    hostNetTZS: Math.max(0, Math.round(booking.hostNetTZS || 0)),
    paymentMethod: clamp(booking.payment.method, 40, 'Manual payment'),
    escrow: 'unpaid',
    status: 'pending',
    refundedTZS: 0,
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
  escrow?: Booking['payment']['escrow']
): Promise<void> {
  const ref = sanitizeId(bookingRef);
  const path = `bookings/${ref}`;
  try {
    const snap = await getDoc(doc(db, 'bookings', ref));
    if (!snap.exists()) return;
    const patch: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (escrow !== undefined) {
      patch.escrow = escrow;
    }
    await updateDoc(doc(db, 'bookings', ref), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function confirmBookingPaymentAdmin(
  bookingRef: string,
  paymentRef: string,
  paymentDate: string
): Promise<void> {
  const ref = sanitizeId(bookingRef);
  const path = `bookings/${ref}`;
  try {
    const snap = await getDoc(doc(db, 'bookings', ref));
    if (!snap.exists()) return;
    await updateDoc(doc(db, 'bookings', ref), {
      status: 'confirmed',
      escrow: 'held',
      paymentRef: clamp(paymentRef, 120),
      paymentDate: paymentDate.slice(0, 10),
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
    hostUid: String(data.hostUid || ''),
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
    hostUid: sanitizeId(input.hostUid, 'host'),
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
    hostUid: sanitizeId(hostUid, 'host'),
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
  const area = clamp(String(appRecord.data?.area || ''), 80);
  const street = clamp(String(appRecord.data?.street || ''), 200);
  const propType = clamp(String(appRecord.data?.type || ''), 40);
  const priceUSD = Number(appRecord.data?.price);
  const guests = Number(appRecord.data?.guests);
  const bedrooms = Number(appRecord.data?.bedrooms);
  const bathrooms = Number(appRecord.data?.bathrooms);
  const photoUrls = (appRecord.photoUrls || [])
    .filter((u) => typeof u === 'string' && isSafeImageUrl(u))
    .slice(0, 12);
  const documents = (appRecord.documents || [])
    .map((docItem) => {
      const detail =
        docItem.url && isSafeImageUrl(docItem.url)
          ? docItem.url
          : docItem.reference
            ? docItem.reference
            : '';
      return clamp(detail ? `${docItem.label}|${detail}` : docItem.label, 300);
    })
    .filter(Boolean)
    .slice(0, 10);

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
  if (area) payload.area = area;
  if (street) payload.street = street;
  if (propType) payload.propertyType = propType;
  if (!Number.isNaN(priceUSD) && priceUSD > 0) payload.priceUSD = Math.min(100000, priceUSD);
  if (!Number.isNaN(guests) && guests > 0) payload.maxGuests = Math.min(30, Math.round(guests));
  if (!Number.isNaN(bedrooms) && bedrooms >= 0) payload.bedrooms = Math.min(50, Math.round(bedrooms));
  if (!Number.isNaN(bathrooms) && bathrooms > 0) payload.bathrooms = Math.min(50, Math.round(bathrooms));
  if (appRecord.hostEmail) payload.hostEmail = clamp(appRecord.hostEmail, 160);
  if (appRecord.hostPhone) payload.hostPhone = clamp(appRecord.hostPhone, 32);
  const bedTypes = cleanBedTypes(appRecord.data?.bedTypes);
  if (bedTypes.length > 0) payload.bedTypes = bedTypes;
  if (photoUrls.length > 0) payload.photoUrls = photoUrls;
  if (documents.length > 0) payload.documents = documents;
  if (appRecord.data?.summary || appRecord.data?.about) {
    payload.summary = clamp(String(appRecord.data.summary || appRecord.data.about), 1000);
  }

  try {
    await setDoc(doc(db, 'applications', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

function docToApplication(idFallback: string, data: Record<string, unknown>, fallbackDate: string): Application {
  const rawDocs = Array.isArray(data.documents) ? (data.documents as unknown[]) : [];
  const documents: ApplicationDocument[] = rawDocs
    .filter((x): x is string => typeof x === 'string')
    .map((entry) => {
      const [label, second] = entry.split('|');
      const hasUrl = Boolean(second && isSafeImageUrl(second));
      return {
        label: label || 'Document',
        url: hasUrl ? second : undefined,
        reference: !hasUrl && second ? second : undefined,
      };
    });
  const photoUrls = Array.isArray(data.photoUrls)
    ? (data.photoUrls as unknown[]).filter((x): x is string => typeof x === 'string' && isSafeImageUrl(x)).slice(0, 12)
    : [];

  return {
    id: String(data.id || idFallback),
    kind: (data.kind || 'listing') as Application['kind'],
    status: (data.status || 'pending') as ApplicationStatus,
    submitted: toIsoDate(data.createdAt, fallbackDate),
    hostName: String(data.hostName || 'Host'),
    hostType: data.hostType ? String(data.hostType) : 'individual',
    applicantUid: data.applicantUid ? String(data.applicantUid) : undefined,
    hostEmail: data.hostEmail ? String(data.hostEmail) : undefined,
    hostPhone: data.hostPhone ? String(data.hostPhone) : undefined,
    reviewReason: data.reviewReason ? String(data.reviewReason) : undefined,
    reviewedAtMs: data.reviewedAt ? toMillis(data.reviewedAt) : undefined,
    reviewedBy: data.reviewedBy ? String(data.reviewedBy) : undefined,
    photoUrls,
    documents,
    data: {
      name: String(data.propertyName || 'Submitted Property'),
      city: String(data.city || 'Dar es Salaam'),
      area: String(data.area || data.city || 'Dar es Salaam'),
      street: String(data.street || ''),
      type: String(data.propertyType || 'Apartment'),
      price: typeof data.priceUSD === 'number' ? data.priceUSD : 60,
      guests: typeof data.maxGuests === 'number' ? data.maxGuests : 2,
      bedrooms: typeof data.bedrooms === 'number' ? data.bedrooms : 1,
      bedTypes: cleanBedTypes(data.bedTypes),
      bathrooms: typeof data.bathrooms === 'number' ? data.bathrooms : 1,
      photos: photoUrls.length,
      about: String(data.summary || ''),
      applicantUid: String(data.applicantUid || ''),
    },
  };
}

export async function fetchAdminApplications(fallbackDate: string): Promise<Application[]> {
  const path = 'applications';
  try {
    const q = query(collection(db, 'applications'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => docToApplication(d.id, d.data(), fallbackDate));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchMyApplications(uid: string, fallbackDate: string): Promise<Application[]> {
  const path = 'applications';
  try {
    const q = query(collection(db, 'applications'), where('applicantUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => docToApplication(d.id, d.data(), fallbackDate));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function updateApplicationStatus(
  appId: string,
  status: ApplicationStatus,
  reviewReason?: string,
  reviewerEmail?: string
): Promise<void> {
  const id = sanitizeId(appId);
  const path = `applications/${id}`;
  try {
    const snap = await getDoc(doc(db, 'applications', id));
    if (!snap.exists()) return;
    const patch: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
      reviewedAt: serverTimestamp(),
    };
    if (reviewReason !== undefined) {
      patch.reviewReason = clamp(reviewReason, 1000);
    }
    if (reviewerEmail) {
      patch.reviewedBy = clamp(reviewerEmail, 160);
    }
    await updateDoc(doc(db, 'applications', id), patch);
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

// =========================================================================
// SUPER ADMIN MODULES: Audit Log, Users, Property Approval, Complaints,
// Internal Notes, Refunds, Host Payouts
// =========================================================================

export async function appendAuditLog(input: {
  actorUid: string;
  actorEmail: string;
  action: string;
  targetType: AuditLogEntry['targetType'];
  targetId: string;
  reason: string;
}): Promise<void> {
  const id = sanitizeId(`LOG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const path = `auditLogs/${id}`;
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      id,
      actorUid: sanitizeId(input.actorUid, 'admin'),
      actorEmail: clamp(input.actorEmail, 160, SUPER_ADMIN_EMAIL),
      action: clamp(input.action, 120, 'Admin action'),
      targetType: input.targetType,
      targetId: clamp(input.targetId, 128, 'system'),
      reason: clamp(input.reason, 1000, '—'),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeAuditLogsAdmin(onData: (logs: AuditLogEntry[]) => void): Unsubscribe {
  const path = 'auditLogs';
  const q = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            actorUid: String(data.actorUid || ''),
            actorEmail: String(data.actorEmail || ''),
            action: String(data.action || ''),
            targetType: (data.targetType || 'system') as AuditLogEntry['targetType'],
            targetId: String(data.targetId || ''),
            reason: String(data.reason || ''),
            createdAtMs: toMillis(data.createdAt),
          };
        })
      );
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function fetchAllUsersAdmin(): Promise<UserRecord[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(150)));
    const results = await Promise.all(
      snap.docs.map(async (d) => {
        const data = d.data();
        let email = '';
        let phone = '';
        try {
          const privSnap = await getDoc(doc(db, 'users', d.id, 'private', 'info'));
          if (privSnap.exists()) {
            const p = privSnap.data();
            email = String(p.email || '');
            phone = String(p.phone || '');
          }
        } catch {
          // ignore if missing
        }
        return {
          id: String(data.uid || d.id),
          name: String(data.displayName || 'ShortStay User'),
          email: email || undefined,
          phone: phone || undefined,
          role: (data.role === 'admin' || data.role === 'host' ? data.role : 'guest') as UserRecord['role'],
          hostActivated: Boolean(data.hostActivated),
          suspended: Boolean(data.suspended),
          suspendedReason: data.suspendedReason ? String(data.suspendedReason) : undefined,
          suspendedAtMs: data.suspendedAt ? toMillis(data.suspendedAt) : undefined,
        } satisfies UserRecord;
      })
    );
    return results;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function updateUserSuspensionAdmin(
  uid: string,
  suspended: boolean,
  reason: string
): Promise<void> {
  const cleanUid = sanitizeId(uid);
  const path = `users/${cleanUid}`;
  try {
    const patch: Record<string, unknown> = {
      suspended,
      suspendedReason: suspended ? clamp(reason, 500, 'Suspended by Super Admin') : '',
      updatedAt: serverTimestamp(),
    };
    if (suspended) {
      patch.suspendedAt = serverTimestamp();
    }
    await updateDoc(doc(db, 'users', cleanUid), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updatePropertyApprovalAdmin(
  propId: string,
  approvalStatus: ListingApprovalStatus,
  reason: string,
  reviewerEmail: string
): Promise<void> {
  const id = sanitizeId(propId);
  const path = `properties/${id}`;
  const status: PropertyStatus = approvalStatus === 'approved' ? 'open' : 'closed';
  try {
    const snap = await getDoc(doc(db, 'properties', id));
    if (!snap.exists()) return;
    await updateDoc(doc(db, 'properties', id), {
      approvalStatus,
      status,
      reviewReason: clamp(reason, 1000),
      reviewedBy: clamp(reviewerEmail, 160, SUPER_ADMIN_EMAIL),
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

function docToComplaint(idFallback: string, data: Record<string, unknown>, fallbackDate: string): Complaint {
  return {
    id: String(data.id || idFallback),
    bookingRef: String(data.bookingRef || ''),
    propertyId: String(data.propertyId || ''),
    propertyName: String(data.propertyName || 'ShortStay Property'),
    guestUid: String(data.guestUid || ''),
    hostUid: String(data.hostUid || ''),
    reporterUid: String(data.reporterUid || ''),
    reporterRole: data.reporterRole === 'host' ? 'host' : 'guest',
    reporterName: String(data.reporterName || 'User'),
    subject: String(data.subject || ''),
    description: String(data.description || ''),
    status: (['open', 'in_progress', 'resolved', 'closed'].includes(String(data.status))
      ? String(data.status)
      : 'open') as ComplaintStatus,
    priority: (['low', 'medium', 'high', 'urgent'].includes(String(data.priority))
      ? String(data.priority)
      : 'medium') as ComplaintPriority,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
    createdAtDate: toIsoDate(data.createdAt, fallbackDate),
  };
}

export async function createComplaintFirestore(input: {
  bookingRef: string;
  propertyId: string;
  propertyName: string;
  guestUid: string;
  hostUid: string;
  reporterUid: string;
  reporterRole: 'guest' | 'host';
  reporterName: string;
  subject: string;
  description: string;
  priority?: ComplaintPriority;
}): Promise<string> {
  const id = sanitizeId(`CMP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const path = `complaints/${id}`;
  try {
    await setDoc(doc(db, 'complaints', id), {
      id,
      bookingRef: sanitizeId(input.bookingRef, 'BK-0000'),
      propertyId: sanitizeId(input.propertyId, 'stay'),
      propertyName: clamp(input.propertyName, 120, 'ShortStay Property'),
      guestUid: sanitizeId(input.guestUid, 'guest'),
      hostUid: sanitizeId(input.hostUid, 'host'),
      reporterUid: sanitizeId(input.reporterUid, 'guest'),
      reporterRole: input.reporterRole,
      reporterName: clamp(input.reporterName, 100, 'User'),
      subject: clamp(input.subject, 120, 'Booking complaint'),
      description: clamp(input.description, 2000, 'Issue reported'),
      status: 'open',
      priority: input.priority || 'medium',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeComplaintsAdmin(fallbackDate: string, onData: (items: Complaint[]) => void): Unsubscribe {
  const path = 'complaints';
  const q = query(collection(db, 'complaints'), orderBy('createdAt', 'desc'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => docToComplaint(d.id, d.data(), fallbackDate)));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeMyComplaints(
  uid: string,
  roleField: 'guestUid' | 'hostUid',
  fallbackDate: string,
  onData: (items: Complaint[]) => void
): Unsubscribe {
  const path = 'complaints';
  const q = query(collection(db, 'complaints'), where(roleField, '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs
          .map((d) => docToComplaint(d.id, d.data(), fallbackDate))
          .sort((a, b) => b.createdAtMs - a.createdAtMs)
      );
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function updateComplaintAdmin(
  complaintId: string,
  patch: Partial<{ status: ComplaintStatus; priority: ComplaintPriority }>
): Promise<void> {
  const id = sanitizeId(complaintId);
  const path = `complaints/${id}`;
  try {
    const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.status) cleanPatch.status = patch.status;
    if (patch.priority) cleanPatch.priority = patch.priority;
    await updateDoc(doc(db, 'complaints', id), cleanPatch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchComplaintMessages(complaintId: string): Promise<ComplaintMessage[]> {
  const id = sanitizeId(complaintId);
  const path = `complaints/${id}/messages`;
  try {
    const snap = await getDocs(
      query(collection(db, 'complaints', id, 'messages'), orderBy('createdAt', 'asc'), limit(100))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        complaintId: id,
        senderUid: String(data.senderUid || ''),
        senderRole: (['guest', 'host', 'admin'].includes(String(data.senderRole))
          ? data.senderRole
          : 'admin') as ComplaintMessage['senderRole'],
        senderName: String(data.senderName || 'Support'),
        body: String(data.body || ''),
        createdAtMs: toMillis(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function sendComplaintMessage(input: {
  complaintId: string;
  senderUid: string;
  senderRole: 'guest' | 'host' | 'admin';
  senderName: string;
  body: string;
}): Promise<void> {
  const cId = sanitizeId(input.complaintId);
  const mId = sanitizeId(`CM-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const path = `complaints/${cId}/messages/${mId}`;
  try {
    await setDoc(doc(db, 'complaints', cId, 'messages', mId), {
      id: mId,
      complaintId: cId,
      senderUid: sanitizeId(input.senderUid, 'user'),
      senderRole: input.senderRole,
      senderName: clamp(input.senderName, 100, 'Support'),
      body: clamp(input.body, 2000, 'Reply'),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchComplaintInternalNotes(complaintId: string): Promise<ComplaintInternalNote[]> {
  const id = sanitizeId(complaintId);
  const path = `complaints/${id}/internalNotes`;
  try {
    const snap = await getDocs(
      query(collection(db, 'complaints', id, 'internalNotes'), orderBy('createdAt', 'asc'), limit(100))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        complaintId: id,
        authorUid: String(data.authorUid || ''),
        authorEmail: String(data.authorEmail || ''),
        body: String(data.body || ''),
        createdAtMs: toMillis(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addComplaintInternalNote(input: {
  complaintId: string;
  authorUid: string;
  authorEmail: string;
  body: string;
}): Promise<void> {
  const cId = sanitizeId(input.complaintId);
  const nId = sanitizeId(`NOTE-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const path = `complaints/${cId}/internalNotes/${nId}`;
  try {
    await setDoc(doc(db, 'complaints', cId, 'internalNotes', nId), {
      id: nId,
      complaintId: cId,
      authorUid: sanitizeId(input.authorUid, 'admin'),
      authorEmail: clamp(input.authorEmail, 160, SUPER_ADMIN_EMAIL),
      body: clamp(input.body, 2000, 'Note'),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

function docToRefund(idFallback: string, data: Record<string, unknown>): RefundRequest {
  return {
    id: String(data.id || idFallback),
    bookingRef: String(data.bookingRef || ''),
    propertyId: String(data.propertyId || ''),
    propertyName: String(data.propertyName || 'ShortStay Property'),
    guestUid: String(data.guestUid || ''),
    guestName: String(data.guestName || 'Guest'),
    hostUid: String(data.hostUid || ''),
    paidTZS: Number(data.paidTZS) || 0,
    earlierRefundedTZS: Number(data.earlierRefundedTZS) || 0,
    requestedTZS: Number(data.requestedTZS) || 0,
    approvedTZS: Number(data.approvedTZS) || 0,
    status: (['requested', 'approved_full', 'approved_partial', 'rejected', 'refunded'].includes(String(data.status))
      ? String(data.status)
      : 'requested') as RefundStatus,
    reason: String(data.reason || ''),
    adminReason: data.adminReason ? String(data.adminReason) : undefined,
    paymentRef: data.paymentRef ? String(data.paymentRef) : undefined,
    paymentDate: data.paymentDate ? String(data.paymentDate) : undefined,
    decidedBy: data.decidedBy ? String(data.decidedBy) : undefined,
    decidedAtMs: data.decidedAt ? toMillis(data.decidedAt) : undefined,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export async function createRefundRequestFirestore(input: {
  bookingRef: string;
  propertyId: string;
  propertyName: string;
  guestUid: string;
  guestName: string;
  hostUid: string;
  paidTZS: number;
  earlierRefundedTZS: number;
  requestedTZS: number;
  reason: string;
}): Promise<string> {
  const maxAllowed = Math.max(0, Math.round(input.paidTZS) - Math.round(input.earlierRefundedTZS));
  const reqAmount = Math.min(maxAllowed, Math.max(1, Math.round(input.requestedTZS)));
  if (maxAllowed <= 0) {
    throw new Error('No refundable balance remains on this booking.');
  }
  const id = sanitizeId(`RFD-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const path = `refunds/${id}`;
  try {
    await setDoc(doc(db, 'refunds', id), {
      id,
      bookingRef: sanitizeId(input.bookingRef, 'BK-0000'),
      propertyId: sanitizeId(input.propertyId, 'stay'),
      propertyName: clamp(input.propertyName, 120, 'ShortStay Property'),
      guestUid: sanitizeId(input.guestUid, 'guest'),
      guestName: clamp(input.guestName, 100, 'Guest'),
      hostUid: sanitizeId(input.hostUid, 'host'),
      paidTZS: Math.max(0, Math.round(input.paidTZS)),
      earlierRefundedTZS: Math.max(0, Math.round(input.earlierRefundedTZS)),
      requestedTZS: reqAmount,
      approvedTZS: 0,
      status: 'requested',
      reason: clamp(input.reason, 1000, 'Refund requested'),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeRefundsAdmin(onData: (items: RefundRequest[]) => void): Unsubscribe {
  const path = 'refunds';
  const q = query(collection(db, 'refunds'), orderBy('createdAt', 'desc'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => docToRefund(d.id, d.data())));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeMyRefunds(uid: string, onData: (items: RefundRequest[]) => void): Unsubscribe {
  const path = 'refunds';
  const q = query(collection(db, 'refunds'), where('guestUid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs
          .map((d) => docToRefund(d.id, d.data()))
          .sort((a, b) => b.createdAtMs - a.createdAtMs)
      );
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function decideRefundRequestAdmin(input: {
  id: string;
  status: 'approved_full' | 'approved_partial' | 'rejected';
  approvedTZS: number;
  adminReason: string;
  decidedBy: string;
}): Promise<void> {
  const id = sanitizeId(input.id);
  const path = `refunds/${id}`;
  try {
    const refundSnap = await getDoc(doc(db, 'refunds', id));
    const refundData = refundSnap.exists() ? refundSnap.data() : null;
    const cleanApproved = input.status === 'rejected' ? 0 : Math.max(0, Math.round(input.approvedTZS));
    await updateDoc(doc(db, 'refunds', id), {
      status: input.status,
      approvedTZS: cleanApproved,
      adminReason: clamp(input.adminReason, 1000, 'Reviewed by Super Admin'),
      decidedBy: clamp(input.decidedBy, 160, SUPER_ADMIN_EMAIL),
      decidedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (refundData && input.status !== 'rejected' && cleanApproved > 0) {
      const bookingRef = sanitizeId(String(refundData.bookingRef || ''));
      if (bookingRef) {
        const bSnap = await getDoc(doc(db, 'bookings', bookingRef));
        if (bSnap.exists()) {
          const bData = bSnap.data();
          const total = Math.max(0, Number(bData.totalTZS) || 0);
          const earlier = Number(refundData.earlierRefundedTZS) || Number(bData.refundedTZS) || 0;
          const nextRefunded = Math.min(total, Math.max(0, earlier + cleanApproved));
          await updateDoc(doc(db, 'bookings', bookingRef), {
            refundedTZS: nextRefunded,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function markRefundPaidManuallyAdmin(input: {
  id: string;
  paymentRef: string;
  paymentDate: string;
  adminReason: string;
  decidedBy: string;
}): Promise<void> {
  const id = sanitizeId(input.id);
  const path = `refunds/${id}`;
  try {
    const refundSnap = await getDoc(doc(db, 'refunds', id));
    const refundData = refundSnap.exists() ? refundSnap.data() : null;
    await updateDoc(doc(db, 'refunds', id), {
      status: 'refunded',
      paymentRef: clamp(input.paymentRef, 120),
      paymentDate: input.paymentDate.slice(0, 10),
      adminReason: clamp(input.adminReason, 1000, 'Marked refunded manually'),
      decidedBy: clamp(input.decidedBy, 160, SUPER_ADMIN_EMAIL),
      decidedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (refundData) {
      const bookingRef = sanitizeId(String(refundData.bookingRef || ''));
      const approved = Math.max(0, Number(refundData.approvedTZS) || 0);
      if (bookingRef && approved > 0) {
        const bSnap = await getDoc(doc(db, 'bookings', bookingRef));
        if (bSnap.exists()) {
          const bData = bSnap.data();
          const total = Math.max(0, Number(bData.totalTZS) || 0);
          const baseEarlier = Math.max(0, Number(refundData.earlierRefundedTZS) || 0);
          const current = Math.max(0, Number(bData.refundedTZS) || 0);
          const nextRefunded = Math.min(total, Math.max(current, baseEarlier + approved));
          await updateDoc(doc(db, 'bookings', bookingRef), {
            refundedTZS: nextRefunded,
            escrow: nextRefunded >= total ? 'refunded' : 'part-released',
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

function docToPayoutRecord(idFallback: string, data: Record<string, unknown>): HostPayoutRecord {
  return {
    id: String(data.id || idFallback),
    bookingRef: String(data.bookingRef || ''),
    propertyId: String(data.propertyId || ''),
    propertyName: String(data.propertyName || 'ShortStay Property'),
    hostUid: String(data.hostUid || ''),
    grossTZS: Number(data.grossTZS) || 0,
    commissionPct: Number(data.commissionPct) || 8,
    commissionTZS: Number(data.commissionTZS) || 0,
    refundedTZS: Number(data.refundedTZS) || 0,
    netDueTZS: Number(data.netDueTZS) || 0,
    status: (['pending', 'on_hold', 'approved', 'paid'].includes(String(data.status))
      ? String(data.status)
      : 'pending') as HostPayoutStatus,
    holdReason: data.holdReason ? String(data.holdReason) : undefined,
    paymentRef: data.paymentRef ? String(data.paymentRef) : undefined,
    paymentDate: data.paymentDate ? String(data.paymentDate) : undefined,
    updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export function subscribePayoutsAdmin(onData: (items: HostPayoutRecord[]) => void): Unsubscribe {
  const path = 'payouts';
  const q = query(collection(db, 'payouts'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => docToPayoutRecord(d.id, d.data())));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function savePayoutRecordAdmin(input: {
  bookingRef: string;
  propertyId: string;
  propertyName: string;
  hostUid: string;
  grossTZS: number;
  commissionPct: number;
  commissionTZS: number;
  refundedTZS: number;
  netDueTZS: number;
  status: HostPayoutStatus;
  holdReason?: string;
  paymentRef?: string;
  paymentDate?: string;
  updatedBy: string;
}): Promise<void> {
  const id = sanitizeId(`PAY-${input.bookingRef}`, `PAY-${Date.now()}`);
  const path = `payouts/${id}`;
  try {
    const existingSnap = await getDoc(doc(db, 'payouts', id));
    const payload: Record<string, unknown> = {
      id,
      bookingRef: sanitizeId(input.bookingRef, 'BK-0000'),
      propertyId: sanitizeId(input.propertyId, 'stay'),
      propertyName: clamp(input.propertyName, 120, 'ShortStay Property'),
      hostUid: sanitizeId(input.hostUid, 'host'),
      grossTZS: Math.max(0, Math.round(input.grossTZS)),
      commissionPct: Math.min(100, Math.max(0, Number(input.commissionPct) || 0)),
      commissionTZS: Math.max(0, Math.round(input.commissionTZS)),
      refundedTZS: Math.max(0, Math.round(input.refundedTZS)),
      netDueTZS: Math.max(0, Math.round(input.netDueTZS)),
      status: input.status,
      updatedBy: clamp(input.updatedBy, 160, SUPER_ADMIN_EMAIL),
      updatedAt: serverTimestamp(),
    };
    if (input.holdReason) payload.holdReason = clamp(input.holdReason, 500);
    if (input.paymentRef) payload.paymentRef = clamp(input.paymentRef, 120);
    if (input.paymentDate) payload.paymentDate = input.paymentDate.slice(0, 10);

    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      await updateDoc(doc(db, 'payouts', id), {
        ...payload,
        createdAt: existingData.createdAt || serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'payouts', id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
