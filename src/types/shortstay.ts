export type Currency = 'USD' | 'TZS';
export type Lang = 'en' | 'sw';
export type AdminRole = 'super' | 'operations' | 'finance' | 'trust' | 'support' | 'content';
export type PropertyStatus = 'open' | 'snoozed' | 'closed';
export type Vibe = 'beach' | 'safari' | 'city' | 'culture';
export type PropertyType = 'Apartment' | 'Homes' | 'Hotel' | 'Lodge' | 'Villa';
export type PassType = 'night' | 'week' | 'month';

export interface PlatformConfig {
  commissionPct: number;
  fx: number;
  cityTaxUSD: number;
  memberPct: number;
  holdMinutes: number;
}

export type ListingApprovalStatus = 'pending' | 'approved' | 'rejected' | 'changes_requested' | 'suspended';

export interface UserRecord {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  password?: string;
  role: 'guest' | 'host' | 'admin';
  kyc?: 'approved' | 'pending' | 'rejected';
  type?: 'individual' | 'business';
  brela?: string;
  tin?: string;
  suspended?: boolean;
  suspendedReason?: string;
  suspendedAtMs?: number;
  hostActivated?: boolean;
}

export interface ChildBand {
  from: number;
  to: number;
  type: 'free' | 'pct' | 'fixed';
  value?: number;
}

export interface RatePlan {
  id: string;
  name: string;
  type: 'standard' | 'nonref';
  freeCancelDays?: number;
  discount?: number;
  payNow: boolean;
  meals: string;
}

export interface RoomType {
  id: string;
  code: string;
  name: string;
  unitNo: string;
  count: number;
  base: number;
  maxGuests: number;
  maxAdults: number;
  maxChildren: number;
  maxInfants: number;
  size: number;
  beds: string[];
  bathrooms: string;
  amenities: string[];
}

export interface LaunchDeal {
  on: boolean;
  pct?: number;
  left?: number;
  until?: string;
}

export interface Property {
  id: string;
  name: string;
  number: string;
  type: PropertyType;
  city: string;
  region: string;
  area: string;
  address: string;
  lat: number;
  lng: number;
  quality: number;
  seedScore: number;
  seedCount: number;
  vibe: Vibe;
  palette: number;
  status: PropertyStatus;
  reopen?: string;
  currency: Currency;
  groupPricing: boolean;
  singlePct: number;
  weeklyPct: number;
  monthlyPct: number;
  memberPrices: boolean;
  maxNights: number;
  childPolicy: ChildBand[];
  instant: boolean;
  languages: string[];
  hostId: string;
  checkIn: [string, string];
  checkOut: [string, string];
  smoking: boolean;
  pets: boolean;
  parties: boolean;
  ratePlans: RatePlan[];
  freeWifi?: boolean;
  highlights: string[];
  facilities: Record<string, string[]>;
  about: string;
  neighbourhood: string;
  host: string;
  openSince: string;
  built: string;
  hostOnSite?: boolean;
  keyCollection: string;
  availableFrom?: string;
  launchDeal: LaunchDeal;
  payout?: { method: string; acct?: string };
  cleaningFeeUSD?: number;
  bedrooms?: number;
  bedTypes?: string[];
  bathrooms?: number;
  imageUrls?: string[];
  approvalStatus?: ListingApprovalStatus;
  reviewReason?: string;
  reviewedAtMs?: number;
  reviewedBy?: string;
  rooms: RoomType[];
}

export interface AvailabilityOverride {
  price?: number;
  rooms?: number;
  closed?: boolean;
  minStay?: number;
}

export interface Hold {
  id: string;
  propertyId: string;
  roomTypeId: string;
  ratePlanId: string;
  checkIn: string;
  checkOut: string;
  rooms: number;
  expiresAt: number;
  q: QuoteInput;
}

export interface BookingGuest {
  name: string;
  email?: string;
  phone?: string;
  country?: string;
}

export interface Booking {
  ref: string;
  propertyId: string;
  roomTypeId: string;
  ratePlanId: string;
  checkIn: string;
  checkOut: string;
  rooms: number;
  adults: number;
  children: number[];
  guest: BookingGuest;
  guestId?: string | null;
  payment: {
    method: string;
    amountTZS: number;
    escrow: 'unpaid' | 'held' | 'released' | 'refunded' | 'part-released';
  };
  totalTZS: number;
  commissionTZS: number;
  hostNetTZS: number;
  cityTaxUSD?: number;
  freeUntil: string | null;
  nonref: boolean;
  pass: PassType;
  status: 'pending' | 'confirmed' | 'checked_in' | 'completed' | 'cancelled' | 'no_show';
  bookedAt: number;
  requests?: string;
  cancelFeeTZS?: number;
  refundTZS?: number;
  refundedTZS?: number;
  paymentRef?: string;
  paymentDate?: string;
  claimSettledTZS?: number;
}

export interface Payout {
  id: string;
  ref: string;
  hostId: string;
  propertyId: string;
  grossTZS: number;
  commissionTZS: number;
  netTZS: number;
  method: string;
  at: number;
  by: string;
}

export interface Review {
  ref: string;
  propertyId: string;
  guest: string;
  score: number;
  cats: Record<string, number>;
  liked: string;
  disliked: string;
  date: string;
  reply: string;
  reported?: boolean;
}

export interface ThreadMessage {
  from: 'guest' | 'host' | 'platform' | 'request';
  kind?: string;
  text: string;
  status?: 'pending' | 'approved' | 'declined';
  at: string;
}

export interface MessageThread {
  id: string;
  ref: string;
  propertyId: string;
  guest: string;
  unread: number;
  messages: ThreadMessage[];
}

export interface PlatformNotice {
  at: string;
  text: string;
}

export type ApplicationStatus =
  | 'pending'
  | 'approved'
  | 'denied'
  | 'rejected'
  | 'changes_requested'
  | 'suspended'
  | 'reinstated';

export interface ApplicationDocument {
  label: string;
  url?: string;
  reference?: string;
}

export interface Application {
  id: string;
  kind: 'listing' | 'kyc' | 'claim' | 'rename' | 'review';
  status: ApplicationStatus;
  submitted: string;
  hostName: string;
  hostType: string;
  applicantUid?: string;
  hostEmail?: string;
  hostPhone?: string;
  reviewReason?: string;
  reviewedAtMs?: number;
  reviewedBy?: string;
  photoUrls?: string[];
  documents?: ApplicationDocument[];
  data: Record<string, any>;
  photosData?: { vibe: Vibe; pal: number }[];
}

export type ComplaintStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export type ComplaintPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface Complaint {
  id: string;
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
  status: ComplaintStatus;
  priority: ComplaintPriority;
  createdAtMs: number;
  updatedAtMs: number;
  createdAtDate: string;
}

export interface ComplaintMessage {
  id: string;
  complaintId: string;
  senderUid: string;
  senderRole: 'guest' | 'host' | 'admin';
  senderName: string;
  body: string;
  createdAtMs: number;
}

export interface ComplaintInternalNote {
  id: string;
  complaintId: string;
  authorUid: string;
  authorEmail: string;
  body: string;
  createdAtMs: number;
}

export type RefundStatus = 'requested' | 'approved_full' | 'approved_partial' | 'rejected' | 'refunded';

export interface RefundRequest {
  id: string;
  bookingRef: string;
  propertyId: string;
  propertyName: string;
  guestUid: string;
  guestName: string;
  hostUid: string;
  paidTZS: number;
  earlierRefundedTZS: number;
  requestedTZS: number;
  approvedTZS: number;
  status: RefundStatus;
  reason: string;
  adminReason?: string;
  paymentRef?: string;
  paymentDate?: string;
  decidedBy?: string;
  decidedAtMs?: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export type HostPayoutStatus = 'pending' | 'on_hold' | 'approved' | 'paid';

export interface HostPayoutRecord {
  id: string;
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
  updatedBy?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  targetType: 'listing' | 'application' | 'complaint' | 'refund' | 'payout' | 'user' | 'booking' | 'system';
  targetId: string;
  reason: string;
  createdAtMs: number;
}

export interface AuditEntry {
  at: number;
  actor: string;
  action: string;
  target: string;
}

export interface HomepageContent {
  offers: { title: string; text: string; cta: string; dest: string }[];
  weekend: string[];
  unique: string[];
}

export interface OnboardingDraft {
  i: number;
  category: string;
  multi: 'one' | 'multi';
  street: string;
  apt: string;
  city: string;
  postcode: string;
  lat: number;
  lng: number;
  bedrooms: { king?: number; queen?: number; double: number; single: number }[];
  living: number;
  guests: number;
  excludeInfants: boolean;
  bathrooms: number;
  children: 'yes' | 'no';
  cots: 'yes' | 'no';
  size: string;
  amen: string[];
  breakfast: 'yes' | 'no';
  parking: 'free' | 'paid' | 'no';
  langs: string[];
  ci: [string, string];
  co: [string, string];
  smoking: boolean;
  parties: boolean;
  pets: 'yes' | 'request' | 'no';
  name: string;
  topics: string[];
  about: string;
  hood: string;
  hostTxt: string;
  photos: { id?: string; uploading?: boolean; src?: string; vibe?: Vibe; pal?: number; tag?: string; err?: string }[];
  instant: 'instant' | 'request';
  price: number;
  launch: boolean;
  cancel: number;
  group: boolean;
  single: number;
  childPricing: boolean;
  nonref: boolean;
  nonrefPct: number;
  weekly: boolean;
  weeklyPct: number;
  start: 'asap' | 'date';
  startDate: string;
  long: 'yes' | 'no';
  maxNights: number;
  payout: 'ntzs' | 'mm' | 'bank';
  payNo: string;
  owner: '' | 'individual' | 'business';
  legal: Record<string, string>;
  owners: { first: string; last: string; dob: string }[];
  saved: string | null;
  _unique?: boolean;
  _cx?: number;
  _cy?: number;
}

export interface AppState {
  seededFor?: string;
  config: PlatformConfig;
  counters: Record<string, number>;
  users: UserRecord[];
  properties: Property[];
  availability: Record<string, AvailabilityOverride>;
  holds: Hold[];
  bookings: Booking[];
  payouts: Payout[];
  reviews: Review[];
  threads: MessageThread[];
  platformNotices: PlatformNotice[];
  applications: Application[];
  wishlist: string[];
  audit: AuditEntry[];
  content?: HomepageContent;
  draft?: OnboardingDraft | null;
  me: {
    signedIn: boolean;
    hostActivated: boolean;
    userId: string;
    currency: string;
    lang: Lang;
    adminRole: AdminRole;
  };
}

export interface SearchQuery {
  dest: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number[];
  rooms: number;
  entire: boolean;
  work: boolean;
}

export interface QuoteInput {
  propertyId: string;
  roomTypeId: string;
  ratePlanId?: string;
  checkIn: string;
  checkOut: string;
  adults?: number;
  children?: number[];
  rooms?: number;
  pass?: PassType;
  member?: boolean;
  now?: string;
  requests?: string;
}

export interface QuoteStep {
  label: string;
  pct: number;
}

export interface QuoteLine {
  date: string;
  base: number;
  price: number;
}

export interface QuoteResult {
  ok: boolean;
  reason?: string;
  unavailableDate?: string;
  property: Property;
  room: RoomType;
  plan: RatePlan;
  nights: number;
  lines: QuoteLine[];
  rooms: number;
  adults: number;
  children: number[];
  currency: Currency;
  steps: QuoteStep[];
  mult: number;
  wasTotal: number;
  subtotal: number;
  avgNight: number;
  baseNight: number;
  cityTaxUSD: number;
  subtotalTZS: number;
  subtotalUSD: number;
  commissionPct: number;
  commissionTZS: number;
  hostNetTZS: number;
  freeUntil: string | null;
  payNow: boolean;
}

export interface CheckoutState {
  propertyId: string;
  roomTypeId: string;
  ratePlanId: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number[];
  rooms: number;
  pass: PassType;
  step: 0 | 1 | 2;
  guest: {
    first?: string;
    last?: string;
    name?: string;
    email?: string;
    phone?: string;
    country?: string;
    for?: 'me' | 'other';
    arrival?: string;
    bed?: string;
    req?: string;
  };
  extras: { taxi?: boolean; car?: boolean };
  method?: string;
  mm?: string;
  holdId?: string;
  payState?: number;
  fail?: 'declined' | 'timeout' | 'taken' | null;
}
