import React, { useRef, useState } from 'react';
import {
  Building2,
  Check,
  ChevronLeft,
  Home as HomeIcon,
  Hotel,
  Lightbulb,
  Plus,
  ShieldCheck,
  Star,
  Tent,
  Trash2,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { audit, earnings, isNameUnique } from '../lib/engine';
import { describeBeds } from '../lib/beds';
import { uploadListingPhoto } from '../lib/listingPhotos';
import {
  createPartnerApplication,
  deleteOnboardingDraftFromFirestore,
  saveOnboardingDraftToFirestore,
  updateUserPrivateKyc,
} from '../lib/firestoreSync';
import type { OnboardingDraft } from '../types/shortstay';
import { ModalSheet, SceneArtwork, fmtTZS, fmtUSD2 } from '../components/ui';
import { PinMap } from '../components/GoogleMaps';

const STAGES = [
  'Basic information',
  'Property setup',
  'Photos',
  'Pricing and calendar',
  'Legal information',
  'Review and complete',
];

const AMEN: Record<string, string[]> = {
  General: ['Air conditioning', 'Heating', 'Free WiFi', 'Electric vehicle charging station'],
  'Cooking and cleaning': ['Kitchen', 'Kitchenette', 'Washing machine'],
  Entertainment: ['Flat-screen TV', 'Swimming pool', 'Private hot tub', 'Minibar', 'Sauna'],
  'Outside and view': ['Balcony', 'Garden view', 'Terrace', 'View'],
};

const LANGS = ['Swahili', 'English', 'French', 'Arabic', 'Italian', 'German', 'Spanish', 'Russian', 'Chinese', 'Hindi', 'Portuguese'];
const ADDR: [string, string, string, number, number][] = [
  ['7 Bandari Lane, Masaki', 'Dar es Salaam', '14111', -6.75393, 39.27648],
  ['Haile Selassie Road, Masaki', 'Dar es Salaam', '14111', -6.7462, 39.2801],
  ['Toure Drive, Oyster Bay', 'Dar es Salaam', '14111', -6.7745, 39.2905],
  ['Mikocheni B, Kinondoni', 'Dar es Salaam', '14112', -6.7613, 39.2489],
  ['Nyuki Road, Tegeta', 'Dar es Salaam', '14128', -6.6512, 39.2069],
  ['Kendwa, Nungwi', 'Zanzibar', '73107', -5.7516, 39.2934],
];
const TIMES = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}:00`);
const MARKET: Record<string, [number, number, number]> = {
  Masaki: [38, 62, 120],
  'Oyster Bay': [42, 70, 140],
  default: [25, 45, 95],
};

const MAX_PHOTOS = 12;

const BED_TYPES = [
  ['king', 'king beds'],
  ['queen', 'queen beds'],
  ['double', 'double beds'],
  ['single', 'single beds'],
] as const;

export const createBlankDraft = (): OnboardingDraft => ({
  i: 0,
  category: '',
  multi: 'one',
  street: '',
  apt: '',
  city: 'Dar es Salaam',
  postcode: '',
  lat: -6.7545,
  lng: 39.2765,
  bedrooms: [{ king: 0, queen: 0, double: 1, single: 0 }],
  living: 0,
  guests: 2,
  excludeInfants: true,
  bathrooms: 1,
  children: 'yes',
  cots: 'no',
  size: '',
  amen: [],
  breakfast: 'no',
  parking: 'free',
  langs: ['Swahili', 'English'],
  ci: ['15:00', '18:00'],
  co: ['08:00', '11:00'],
  smoking: false,
  parties: false,
  pets: 'no',
  name: '',
  topics: [],
  about: '',
  hood: '',
  hostTxt: '',
  photos: [],
  instant: 'request',
  price: 45,
  launch: true,
  cancel: 5,
  group: true,
  single: 10,
  childPricing: true,
  nonref: true,
  nonrefPct: 10,
  weekly: true,
  weeklyPct: 15,
  start: 'asap',
  startDate: '',
  long: 'yes',
  maxNights: 90,
  payout: 'mm',
  payNo: '',
  owner: '',
  legal: {},
  owners: [{ first: '', last: '', dob: '' }],
  saved: null,
});

function stageOf(n: number) {
  if (n <= 3) return 0;
  if (n <= 11) return 1;
  if (n === 12) return 2;
  if (n <= 20) return 3;
  if (n === 21) return 4;
  return 5;
}

export function HostActivationPage() {
  const { S, firebaseUser, authReady, updateState, go, toast, setAuthIntent, syncProfilePatch } = useApp();
  const [agreed, setAgreed] = useState(true);
  const [activating, setActivating] = useState(false);

  if (!authReady) {
    return (
      <div className="max-w-[720px] mx-auto px-4 py-16 text-center text-sm text-[#475569]">
        Checking account session…
      </div>
    );
  }

  if (!firebaseUser || !S.me.signedIn) {
    return (
      <div className="max-w-[540px] mx-auto px-4 py-12">
        <div className="bg-white border border-[#E2E8F0] rounded-[16px] p-8 text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-[#EFF6FF] text-[#003B95] grid place-items-center mx-auto">
            <Building2 className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#0F172A]">Sign in to list your property</h1>
          <p className="text-sm text-[#475569]">
            To list a property on ShortStay.com, sign in first to activate your Partner &amp; Hosting Account.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setAuthIntent('list-property');
                go('signin');
              }}
              className="min-h-[44px] px-6 rounded-[8px] bg-[#006CE4] hover:bg-[#0057B8] text-white font-semibold text-sm cursor-pointer"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthIntent('list-property');
                go('register');
              }}
              className="min-h-[44px] px-6 rounded-[8px] border border-[#006CE4] text-[#006CE4] font-semibold text-sm cursor-pointer"
            >
              Create account
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentUser = S.users.find((u) => u.id === S.me.userId);
  const displayName = currentUser?.name || firebaseUser.displayName || 'Partner';
  const email = currentUser?.email || firebaseUser.email || '';

  const activateAndContinue = async () => {
    if (!agreed) {
      toast('Please accept the ShortStay Partner Terms to activate hosting.');
      return;
    }
    setActivating(true);
    try {
      updateState((draft) => {
        draft.me.hostActivated = true;
        if (!draft.draft) draft.draft = createBlankDraft();
        const uIdx = draft.users.findIndex((u) => u.id === firebaseUser.uid);
        if (uIdx >= 0 && draft.users[uIdx].role === 'guest') {
          draft.users[uIdx].role = 'host';
        }
      });
      syncProfilePatch({ hostActivated: true });
      toast('Hosting account activated');
      go('host-onboarding');
    } finally {
      setActivating(false);
    }
  };

  return (
    <div className="max-w-[1040px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <div className="bg-white border border-[#E2E8F0] rounded-[16px] p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-5">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[#EFF6FF] text-[#003B95] text-xs font-semibold">
              <Building2 className="w-3.5 h-3.5" />
              Partner Account Activation
            </span>
            <h1 className="font-display text-3xl font-bold text-[#0F172A]">
              Activate your Hosting Account
            </h1>
            <p className="text-sm text-[#475569]">
              Signed in as <b className="text-[#0F172A]">{displayName}</b> {email ? `(${email})` : ''}
            </p>
          </div>
          {S.me.hostActivated && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#DCFCE7] text-[#15803D] text-xs font-semibold">
              <Check className="w-4 h-4" />
              Host account active
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            [
              Wallet,
              `${S.config.commissionPct}% partner commission`,
              'Payouts are coordinated manually after verified stays, minus the agreed commission.',
            ],
            [
              Users,
              'Listing review & management tools',
              'Submit properties for review, then manage availability, seasonal rates, and guest messages in one dashboard.',
            ],
            [
              ShieldCheck,
              'Verification & house rules',
              'Guest contact details, clear house rules, and dispute review through ShortStay Support.',
            ],
          ].map(([Icon, title, desc]) => (
            <div key={title as string} className="p-4 rounded-[12px] bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
              {React.createElement(Icon as React.FC<{ className?: string }>, { className: 'w-5 h-5 text-[#003B95]' })}
              <div className="font-semibold text-sm text-[#0F172A]">{title as string}</div>
              <p className="text-xs text-[#475569] leading-relaxed">{desc as string}</p>
            </div>
          ))}
        </div>

        {!S.me.hostActivated ? (
          <div className="space-y-4 pt-2">
            <label className="flex items-start gap-2.5 text-sm text-[#0F172A] cursor-pointer">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[#003B95]"
              />
              <span>
                I confirm I am authorized to list the property and accept the ShortStay.com Partner Agreement and house-rule standards.
              </span>
            </label>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={activating}
                onClick={() => void activateAndContinue()}
                className="min-h-[46px] px-6 rounded-[8px] bg-[#003B95] hover:bg-[#00296B] disabled:opacity-60 text-white font-semibold text-sm cursor-pointer"
              >
                {activating ? 'Activating…' : 'Activate Hosting Account & Register Property'}
              </button>
              <a
                href="#home"
                className="min-h-[46px] px-5 rounded-[8px] border border-[#CBD5E1] text-sm font-semibold text-[#0F172A] inline-flex items-center hover:bg-[#F8FAFC]"
              >
                Back to stays
              </a>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                updateState((draft) => {
                  if (!draft.draft) draft.draft = createBlankDraft();
                });
                go('host-onboarding');
              }}
              className="min-h-[46px] px-6 rounded-[8px] bg-[#006CE4] hover:bg-[#0057B8] text-white font-semibold text-sm cursor-pointer"
            >
              {S.draft ? 'Continue property registration' : 'Register a new property'}
            </button>
            <a
              href="#host"
              className="min-h-[46px] px-5 rounded-[8px] border border-[#CBD5E1] text-sm font-semibold text-[#0F172A] inline-flex items-center hover:bg-[#F8FAFC]"
            >
              Open Host dashboard
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

export function ListPropertyLandingPage() {
  return <HostActivationPage />;
}

export function HostOnboardingPage() {
  const { S, today, updateState, go, toast, firebaseUser, authReady, setAuthIntent } = useApp();
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [submittedModal, setSubmittedModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const pinSvgRef = useRef<SVGSVGElement | null>(null);

  if (!authReady) {
    return (
      <div className="max-w-[720px] mx-auto px-4 py-16 text-center text-sm text-[#475569]">
        Loading property registration…
      </div>
    );
  }

  if (!firebaseUser || !S.me.signedIn) {
    return (
      <div className="max-w-[540px] mx-auto px-4 py-12">
        <div className="bg-white border border-[#E2E8F0] rounded-[16px] p-8 text-center space-y-4">
          <Building2 className="w-10 h-10 text-[#003B95] mx-auto" />
          <h2 className="font-display text-2xl font-bold text-[#0F172A]">Sign in required</h2>
          <p className="text-sm text-[#475569]">
            You must sign in and activate your hosting account before registering a property.
          </p>
          <button
            type="button"
            onClick={() => {
              setAuthIntent('list-property');
              go('signin');
            }}
            className="min-h-[44px] px-6 rounded-[8px] bg-[#006CE4] text-white font-semibold text-sm cursor-pointer"
          >
            Sign in to continue
          </button>
        </div>
      </div>
    );
  }

  if (!S.me.hostActivated) {
    return <HostActivationPage />;
  }

  const d = S.draft || createBlankDraft();
  const patchDraft = (mutator: (draft: OnboardingDraft) => void) => {
    const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    updateState((app) => {
      if (!app.draft) app.draft = createBlankDraft();
      mutator(app.draft);
      app.draft.saved = time;
    });
  };

  const st = stageOf(d.i);
  const nameIsUnique = d.name.trim().length >= 3 ? isNameUnique(S, d.name) : true;
  const hasContactLeak = [d.about, d.hood, d.hostTxt].some((x) => /(\+?\d[\d\s]{8,}|\S+@\S+\.\S+)/.test(x));

  const screenMeta = [
    {
      t: 'What type of property are you listing?',
      s: 'Each choice opens its own setup path.',
      valid: !!d.category,
    },
    { t: 'How many apartments are you listing?', s: 'Pick one, then continue.', valid: true },
    {
      t: 'You’re listing:',
      s: 'The type you confirm decides which setup questions come next.',
      valid: true,
    },
    {
      t: 'Where is your property?',
      s: 'Start typing the street address, pick a suggestion, then check the pin sits on the building.',
      valid: d.street.length > 5 && /^\d{5}$/.test(d.postcode) && d.postcode !== '0255',
    },
    { t: 'Where can people sleep?', s: 'Room by room, then the maximum number of guests.', valid: d.guests > 0 },
    { t: 'Bathrooms, families and size', s: '', valid: d.bathrooms > 0 },
    { t: 'What can guests use at your place?', s: 'Tick each amenity your property offers.', valid: true },
    { t: 'Services at your property', s: '', valid: true },
    {
      t: 'What languages do you or your staff speak?',
      s: 'The first language is shown to guests first.',
      valid: d.langs.length > 0,
    },
    { t: 'House rules', s: 'Edit them any time after registration.', valid: true },
    {
      t: 'What’s the name of your place?',
      s: 'This becomes your listing’s headline, visible to everyone.',
      valid: d.name.trim().length >= 3 && nameIsUnique,
    },
    {
      t: 'Host profile',
      s: 'Tell guests about your property, yourself and your neighbourhood. Shown on your property page.',
      valid: !hasContactLeak,
    },
    {
      t: 'What does your place look like?',
      s: 'Add at least 5 photos to continue; 10 are needed before the listing goes live. More photos, more bookings.',
      valid: d.photos.filter((x) => x.src && !x.err).length >= 5 && !d.photos.some((x) => x.uploading),
    },
    {
      t: 'How can guests book your place?',
      s: 'Safeguards: house rules every guest accepts, optional damage deposit, and misconduct reports.',
      valid: true,
    },
    {
      t: 'Price per night',
      s: 'You can always change it later. Weekend and seasonal prices come after registration.',
      valid: d.price >= 5,
    },
    { t: 'Get guests’ attention with a launch deal', s: '', valid: true },
    {
      t: 'How many days before arrival can guests cancel for free?',
      s: 'Free-cancellation rates are the most booked. Nothing is locked in.',
      valid: true,
    },
    {
      t: 'Price per group size and for children',
      s: 'The suggested values come from similar properties. Change them any time.',
      valid: true,
    },
    {
      t: 'Non-refundable and weekly rates',
      s: 'Optional extra rate plans alongside your standard rate.',
      valid: true,
    },
    {
      t: 'Availability',
      s: 'Your calendar opens for 18 months. Block dates any time after registration.',
      valid: d.start === 'asap' || !!d.startDate,
    },
    {
      t: 'How do you want to be paid?',
      s: 'Payouts are settled manually after verified stays, minus the commission.',
      valid: d.payNo.trim().length >= 6,
    },
    {
      t: 'Partner verification',
      s: 'To meet legal and regulatory requirements, we collect and verify some information about you and your property.',
      valid:
        !!d.owner &&
        (d.owner === 'individual'
          ? Boolean(d.legal.name && d.legal.dob && d.legal.idno)
          : Boolean(d.legal.company && d.legal.brela && d.legal.tin && d.owners.every((o) => o.first && o.last && o.dob))),
    },
    {
      t: 'Review and complete',
      s: 'Your listing goes to our moderation team. Most are reviewed within one working day.',
      valid: true,
    },
  ][d.i];

  const uploadedPhotos = d.photos.filter((x) => x.src && !x.err);

  const handleFiles = (files: FileList | null) => {
    if (!files || !firebaseUser) return;
    const uid = firebaseUser.uid;
    const room = Math.max(0, MAX_PHOTOS - d.photos.filter((x) => !x.err).length);
    const picked = Array.from(files);
    if (picked.length > room) toast(`You can add up to ${MAX_PHOTOS} photos.`);
    picked.slice(0, room).forEach((f) => {
      const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      const fail = (reason: string) =>
        patchDraft((draft) => {
          const target = draft.photos.find((x) => x.id === id);
          if (target) {
            target.uploading = false;
            target.err = `${f.name}: ${reason}`;
          }
        });
      const invalid = !/image\/(jpeg|png)/.test(f.type)
        ? 'JPG or PNG only'
        : f.size > 47 * 1024 * 1024
          ? 'larger than 47 MB'
          : '';
      patchDraft((draft) => {
        draft.photos.push(
          invalid ? { id, err: `${f.name}: ${invalid}` } : { id, uploading: true, tag: 'Living room' }
        );
      });
      if (invalid) return;

      const img = new Image();
      const url = URL.createObjectURL(f);
      img.onload = () => {
        const c = document.createElement('canvas');
        const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(
          (blob) => {
            if (!blob) {
              fail('couldn’t read file — remove it and try again');
              return;
            }
            uploadListingPhoto(uid, id, blob)
              .then((src) =>
                patchDraft((draft) => {
                  const target = draft.photos.find((x) => x.id === id);
                  if (target) {
                    target.uploading = false;
                    target.src = src;
                  }
                })
              )
              .catch((err) => {
                console.error('Photo upload failed:', err);
                fail('upload failed — remove it and try again');
              });
          },
          'image/jpeg',
          0.82
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        fail('couldn’t read file — remove it and try again');
      };
      img.src = url;
    });
  };

  const handleContinue = async () => {
    if (submitting) return;
    if (d.i === 22) {
      if (!agreeTerms) {
        toast('Please confirm the partner terms');
        return;
      }
      const hostName = (d.owner === 'business' ? d.legal.company : d.legal.name) || 'Host';
      const newAppId = `APP-${Date.now()}`;
      const safePhotos = d.photos
        .map((x) => x.src || '')
        .filter((u) => /^https?:\/\//i.test(u) || (u.startsWith('/') && !u.startsWith('//')))
        .slice(0, MAX_PHOTOS);
      const submittedDocs = [
        d.legal.brela ? { label: 'BRELA / Business Registration', reference: d.legal.brela } : null,
        d.legal.tin ? { label: 'TIN Certificate', reference: d.legal.tin } : null,
        d.legal.name ? { label: 'Owner Legal Name', reference: d.legal.name } : null,
        d.payNo ? { label: `Payout Account (${d.payout || 'Mobile Money'})`, reference: d.payNo } : null,
      ].filter((x): x is { label: string; reference: string } => Boolean(x));

      const newApp = {
        id: newAppId,
        kind: 'listing' as const,
        status: 'pending' as const,
        submitted: today,
        hostName,
        hostType: d.owner || 'individual',
        hostEmail: firebaseUser?.email || '',
        hostPhone: d.payNo || '',
        applicantUid: firebaseUser?.uid || S.me.userId,
        photoUrls: safePhotos,
        documents: submittedDocs,
        data: {
          ...JSON.parse(JSON.stringify(d)),
          photos: safePhotos.length,
          type:
            d.category === 'Hotel, B&Bs and more'
              ? 'Hotel'
              : d.category === 'Alternative places'
                ? 'Lodge'
                : d.category === 'Homes'
                  ? 'Homes'
                  : 'Apartment',
          area: (d.street.split(',')[1] || d.street).trim(),
          bedrooms: d.bedrooms.length,
          bedTypes: describeBeds(d.bedrooms, d.living),
          guests: d.guests,
          applicantUid: firebaseUser?.uid || S.me.userId,
        },
      };
      setSubmitting(true);
      try {
        // Save first: the draft is only cleared once the application has really been received.
        await createPartnerApplication(newApp, firebaseUser.uid);
      } catch (err) {
        console.error('Application sync failed:', err);
        toast('We could not submit your listing. Nothing was lost — please try again.');
        return;
      } finally {
        setSubmitting(false);
      }
      updateState((app) => {
        app.applications.unshift(newApp);
        audit(app, `host:${hostName}`, 'Submitted listing for approval', d.name);
        app.draft = null;
      });
      if (firebaseUser) {
        void deleteOnboardingDraftFromFirestore(firebaseUser.uid).catch(() => {});
        if (d.owner) {
          void updateUserPrivateKyc(firebaseUser.uid, {
            kycType: d.owner,
            brela: d.legal.brela,
            tin: d.legal.tin,
          }).catch(() => {});
        }
      }
      setSubmittedModal(true);
      return;
    }

    const nextStep = d.i + 1 === 1 && d.category !== 'Apartment' ? 2 : d.i + 1;
    patchDraft((draft) => {
      draft.i = nextStep;
    });
    if (firebaseUser) {
      void saveOnboardingDraftToFirestore(firebaseUser.uid, { ...d, i: nextStep }).catch(() => {});
    }
    window.scrollTo(0, 0);
  };

  const areaMatch = (d.street.match(/Masaki|Oyster Bay/i) || ['default'])[0];
  const mkt =
    MARKET[Object.keys(MARKET).find((k) => k.toLowerCase() === areaMatch.toLowerCase()) || 'default'];
  const liveEarn = earnings(d.price || 0, S.config.commissionPct);

  return (
    <div className="max-w-[1040px] mx-auto px-4 sm:px-6 py-8 pb-28">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs">
        <span className="font-bold uppercase tracking-wider text-[#475569]">
          List your property · step {st + 1} of 6
        </span>
        <span className="text-[#475569]">
          {d.saved ? `Saved ${d.saved}` : 'Auto-saves per field'} ·{' '}
          <a
            href="#host"
            onClick={() => {
              if (firebaseUser) {
                void saveOnboardingDraftToFirestore(firebaseUser.uid, d).catch(() => {});
              }
            }}
            className="text-[#D90429] font-semibold"
          >
            Save and exit
          </a>
        </span>
      </div>

      <div className="flex flex-wrap gap-3 text-xs font-semibold mb-2">
        {STAGES.map((label, idx) => (
          <span
            key={label}
            className={`inline-flex items-center gap-1 pb-1 border-b-2 ${
              idx < st
                ? 'text-[#15803D] border-transparent'
                : idx === st
                  ? 'text-[#0F172A] border-[#D90429]'
                  : 'text-[#94A3B8] border-transparent'
            }`}
          >
            {idx < st && <Check className="w-3.5 h-3.5" />}
            {label}
          </span>
        ))}
      </div>

      <div className="h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden mb-7">
        <div className="h-full bg-[#D90429] transition-all" style={{ width: `${(d.i / 22) * 100}%` }} />
      </div>

      <div className="space-y-4">
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F172A]">{screenMeta.t}</h1>
        {screenMeta.s && <p className="text-[#475569]">{screenMeta.s}</p>}

        {/* Screen 0: Category */}
        {d.i === 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
            {[
              ['Apartment', Building2, 'Furnished, self-catering unit; guests rent the whole place.', true],
              ['Homes', HomeIcon, 'Holiday homes, villas and apartments.', false],
              ['Hotel, B&Bs and more', Hotel, 'Hotels, B&Bs, guest houses, hostels and aparthotels.', false],
              ['Alternative places', Tent, 'Boats, campsites, luxury tents and other unique stays.', false],
            ].map(([name, Icon, desc, quick]) => (
              <button
                key={name as string}
                type="button"
                onClick={() => patchDraft((draft) => (draft.category = name as string))}
                className={`relative p-5 rounded-[22px] border-2 text-left space-y-2.5 cursor-pointer transition-colors ${
                  d.category === name ? 'border-[#D90429] bg-[#FDE8EB]' : 'border-[#E2E8F0] bg-white'
                }`}
              >
                {quick && (
                  <span className="absolute -top-3 left-4 px-2.5 py-0.5 rounded-full bg-[#FDE8EB] text-[#D90429] text-[11px] font-bold inline-flex items-center gap-1">
                    <Check className="w-3 h-3" />
                    Quick start
                  </span>
                )}
                {React.createElement(Icon as React.FC<{ className?: string }>, { className: 'w-9 h-9 text-[#D90429]' })}
                <div className="font-display text-lg font-semibold">{name as string}</div>
                <p className="text-xs text-[#475569]">{desc as string}</p>
              </button>
            ))}
          </div>
        )}

        {/* Screen 1: Single vs Multiple */}
        {d.i === 1 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              ['one', 'One apartment', 'A single unit with its own listing — e.g. one serviced apartment.'],
              ['multi', 'Multiple apartments', 'Several units managed under one account — e.g. Masaki Comfort units.'],
            ].map(([val, title, desc]) => (
              <button
                key={val}
                type="button"
                onClick={() => patchDraft((draft) => (draft.multi = val as 'one' | 'multi'))}
                className={`p-5 rounded-[22px] border-2 text-left space-y-2 cursor-pointer ${
                  d.multi === val ? 'border-[#D90429] bg-[#FDE8EB]' : 'border-[#E2E8F0] bg-white'
                }`}
              >
                <div className="font-display text-lg font-semibold">{title}</div>
                <p className="text-sm text-[#475569]">{desc}</p>
              </button>
            ))}
          </div>
        )}

        {/* Screen 2: Confirm */}
        {d.i === 2 && (
          <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-8 text-center space-y-4">
            <Building2 className="w-12 h-12 text-[#D90429] mx-auto" />
            <h2 className="font-display text-2xl font-bold">
              {d.multi === 'one' ? 'One' : 'Multiple'} {(d.category || 'apartment').toLowerCase()}
              {d.multi === 'one' ? '' : 's'} where guests can book the entire place
            </h2>
            <p className="text-sm text-[#475569]">Does this sound like your property?</p>
            <button
              type="button"
              onClick={() => patchDraft((draft) => (draft.i = 0))}
              className="min-h-[40px] px-5 rounded-full border border-[#E2E8F0] text-sm font-semibold cursor-pointer"
            >
              No, I need to make a change
            </button>
          </div>
        )}

        {/* Screen 3: Address + Draggable Pin */}
        {d.i === 3 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            <div className="space-y-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-bold uppercase text-[#475569]">Find your address *</span>
                <input
                  list="onb-addrs"
                  value={d.street}
                  onChange={(e) => {
                    const val = e.target.value;
                    const found = ADDR.find((a) => a[0] === val);
                    patchDraft((draft) => {
                      draft.street = val;
                      if (found) {
                        draft.city = found[1];
                        draft.postcode = found[2];
                        draft.lat = found[3];
                        draft.lng = found[4];
                      }
                    });
                  }}
                  placeholder="e.g. 7 Bandari Lane, Masaki"
                  className="min-h-[46px] px-3 rounded-[12px] border border-[#E2E8F0] bg-white"
                />
                <datalist id="onb-addrs">
                  {ADDR.map((a) => (
                    <option key={a[0]} value={a[0]} />
                  ))}
                </datalist>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-bold uppercase text-[#475569]">Apartment or floor number</span>
                <input
                  value={d.apt}
                  onChange={(e) => patchDraft((draft) => (draft.apt = e.target.value))}
                  className="min-h-[46px] px-3 rounded-[12px] border border-[#E2E8F0] bg-white"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-bold uppercase text-[#475569]">Country</span>
                  <input value="Tanzania" disabled className="min-h-[46px] px-3 rounded-[12px] border border-[#E2E8F0] bg-[#F1F5F9]" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-bold uppercase text-[#475569]">City *</span>
                  <select
                    value={d.city}
                    onChange={(e) => patchDraft((draft) => (draft.city = e.target.value))}
                    className="min-h-[46px] px-3 rounded-[12px] border border-[#E2E8F0] bg-white"
                  >
                    {['Dar es Salaam', 'Zanzibar', 'Arusha', 'Moshi', 'Dodoma', 'Mwanza'].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-bold uppercase text-[#475569]">Postcode *</span>
                <input
                  value={d.postcode}
                  maxLength={5}
                  placeholder="5 digits, e.g. 14111"
                  onChange={(e) => patchDraft((draft) => (draft.postcode = e.target.value))}
                  className="min-h-[46px] px-3 rounded-[12px] border border-[#E2E8F0] bg-white tabular-nums"
                />
              </label>

              {d.postcode === '0255' && (
                <p className="text-xs font-semibold text-[#D90429]">
                  0255 is the dialling code, not a postcode. Masaki is 14111.
                </p>
              )}
              {d.postcode && d.postcode !== '0255' && !/^\d{5}$/.test(d.postcode) && (
                <p className="text-xs font-semibold text-[#D90429]">Tanzanian postcodes have 5 digits.</p>
              )}
              {d.street && !/\d|road|rd|street|st|lane|ln|drive|avenue|plot|block/i.test(d.street) && (
                <p className="text-xs font-semibold text-[#D90429]">
                  This looks like a property name. Enter the street address guests and drivers will use.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <div className="rounded-[20px] border border-[#E2E8F0] h-[300px] overflow-hidden bg-[#E8F1E4]">
                <PinMap
                  lat={d.lat}
                  lng={d.lng}
                  title="Your property"
                  onMove={(lat, lng) =>
                    patchDraft((draft) => {
                      draft.lat = lat;
                      draft.lng = lng;
                    })
                  }
                  fallback={
                    <svg
                      ref={pinSvgRef}
                      viewBox="0 0 400 300"
                      className="w-full h-full cursor-crosshair"
                      onClick={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const x = ((e.clientX - rect.left) / rect.width - 0.5) * 0.03;
                        const y = -((e.clientY - rect.top) / rect.height - 0.5) * 0.025;
                        patchDraft((draft) => {
                          draft.lng = Number(((draft._cx ?? draft.lng) + x).toFixed(5));
                          draft.lat = Number(((draft._cy ?? draft.lat) + y).toFixed(5));
                        });
                      }}
                    >
                      <rect width="400" height="300" fill="#E8F1E4" />
                      <rect x="320" y="0" width="80" height="300" fill="#BFE0EE" />
                      <line x1="0" y1="90" x2="320" y2="110" stroke="#fff" strokeWidth="6" />
                      <line x1="0" y1="210" x2="320" y2="190" stroke="#fff" strokeWidth="6" />
                      <line x1="140" y1="0" x2="110" y2="300" stroke="#fff" strokeWidth="5" />
                      <text x="330" y="24" fontSize="11" fill="#3b6b85">
                        Indian Ocean
                      </text>
                      <g transform="translate(200,150)">
                        <path d="M0 0c-10-14-16-22-16-30a16 16 0 0 1 32 0c0 8-6 16-16 30Z" fill="#D90429" />
                        <circle cx="0" cy="-30" r="6" fill="#fff" />
                      </g>
                    </svg>
                  }
                />
              </div>
              <p className="text-xs text-[#475569] tabular-nums">
                Click the map or drag the pin to your property. {d.lat.toFixed(5)}, {d.lng.toFixed(5)}
              </p>
            </div>
          </div>
        )}

        {/* Screen 4: Sleeping arrangements */}
        {d.i === 4 && (
          <div className="space-y-3">
            {d.bedrooms.map((b, idx) => (
              <div
                key={idx}
                className="bg-white border border-[#E2E8F0] rounded-[18px] p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <b>Bedroom {idx + 1}</b>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                  {BED_TYPES.map(([key, label]) => (
                    <label key={key} className="inline-flex items-center gap-2">
                      {label}
                      <input
                        type="number"
                        min={0}
                        max={6}
                        value={b[key] ?? 0}
                        onChange={(e) =>
                          patchDraft((draft) => (draft.bedrooms[idx][key] = Number(e.target.value)))
                        }
                        className="w-16 h-9 px-2 rounded-[10px] border border-[#E2E8F0]"
                      />
                    </label>
                  ))}
                  {idx > 0 && (
                    <button
                      type="button"
                      onClick={() => patchDraft((draft) => draft.bedrooms.splice(idx, 1))}
                      className="p-2 rounded-full border border-[#E2E8F0] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => patchDraft((draft) => draft.bedrooms.push({ king: 0, queen: 0, double: 1, single: 0 }))}
              className="min-h-[38px] px-4 rounded-full bg-[#FDE8EB] text-[#D90429] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add bedroom
            </button>
            <div className="bg-white border border-[#E2E8F0] rounded-[18px] p-4 flex items-center justify-between">
              <b>Living room sofa beds</b>
              <input
                type="number"
                min={0}
                max={4}
                value={d.living}
                onChange={(e) => patchDraft((draft) => (draft.living = Number(e.target.value)))}
                className="w-20 h-9 px-2.5 rounded-[10px] border border-[#E2E8F0]"
              />
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-[18px] p-4 flex items-center justify-between">
              <b>How many guests can stay? *</b>
              <input
                type="number"
                min={1}
                max={30}
                value={d.guests}
                onChange={(e) => patchDraft((draft) => (draft.guests = Number(e.target.value)))}
                className="w-20 h-9 px-2.5 rounded-[10px] border border-[#E2E8F0]"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={d.excludeInfants}
                onChange={(e) => patchDraft((draft) => (draft.excludeInfants = e.target.checked))}
                className="w-4 h-4"
              />
              Don&apos;t count infants (0–2) in the guest total
            </label>
          </div>
        )}

        {/* Screen 5: Bathrooms, children, size */}
        {d.i === 5 && (
          <div className="space-y-4">
            <div className="bg-white border border-[#E2E8F0] rounded-[18px] p-4 flex items-center justify-between">
              <b>How many bathrooms are there? *</b>
              <input
                type="number"
                min={1}
                max={10}
                value={d.bathrooms}
                onChange={(e) => patchDraft((draft) => (draft.bathrooms = Number(e.target.value)))}
                className="w-20 h-9 px-2.5 rounded-[10px] border border-[#E2E8F0]"
              />
            </div>
            <div className="space-y-2">
              <b className="text-sm">Do you allow children? *</b>
              <div className="grid grid-cols-2 gap-2">
                {(['yes', 'no'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => patchDraft((draft) => (draft.children = v))}
                    className={`p-3 rounded-[14px] border-2 font-semibold capitalize cursor-pointer ${
                      d.children === v ? 'border-[#D90429] bg-[#FDE8EB]' : 'border-[#E2E8F0] bg-white'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <b className="text-sm">Do you offer cots? *</b>
              <div className="grid grid-cols-2 gap-2">
                {(['yes', 'no'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => patchDraft((draft) => (draft.cots = v))}
                    className={`p-3 rounded-[14px] border-2 font-semibold capitalize cursor-pointer ${
                      d.cots === v ? 'border-[#D90429] bg-[#FDE8EB]' : 'border-[#E2E8F0] bg-white'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex flex-col gap-1 max-w-xs">
              <span className="text-xs font-bold uppercase text-[#475569]">Apartment size (optional)</span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  value={d.size}
                  placeholder="85"
                  onChange={(e) => patchDraft((draft) => (draft.size = e.target.value))}
                  className="min-h-[44px] px-3 rounded-[12px] border border-[#E2E8F0] bg-white flex-1"
                />
                <b>m²</b>
              </div>
            </label>
          </div>
        )}

        {/* Screen 6: Amenities */}
        {d.i === 6 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Object.entries(AMEN).map(([group, list]) => (
              <div key={group} className="bg-white border border-[#E2E8F0] rounded-[20px] p-4 space-y-2">
                <div className="text-xs font-bold uppercase text-[#475569]">{group}</div>
                {list.map((a) => (
                  <label key={a} className="flex items-center gap-2.5 text-sm min-h-[34px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={d.amen.includes(a)}
                      onChange={(e) =>
                        patchDraft((draft) => {
                          draft.amen = e.target.checked
                            ? [...draft.amen, a]
                            : draft.amen.filter((x) => x !== a);
                        })
                      }
                      className="w-4 h-4"
                    />
                    <span>{a}</span>
                  </label>
                ))}
              </div>
            ))}
          </div>
        )}

        {/* Screen 7: Breakfast & Parking */}
        {d.i === 7 && (
          <div className="space-y-4">
            <div className="space-y-2">
              <b className="text-sm">Do you serve guests breakfast?</b>
              <div className="grid grid-cols-2 gap-2">
                {(['yes', 'no'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => patchDraft((draft) => (draft.breakfast = v))}
                    className={`p-3 rounded-[14px] border-2 font-semibold capitalize cursor-pointer ${
                      d.breakfast === v ? 'border-[#D90429] bg-[#FDE8EB]' : 'border-[#E2E8F0] bg-white'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <b className="text-sm">Is parking available to guests?</b>
              <div className="grid grid-cols-3 gap-2">
                {[
                  ['free', 'Yes, free'],
                  ['paid', 'Yes, paid'],
                  ['no', 'No'],
                ].map(([v, label]) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => patchDraft((draft) => (draft.parking = v as 'free' | 'paid' | 'no'))}
                    className={`p-3 rounded-[14px] border-2 font-semibold cursor-pointer ${
                      d.parking === v ? 'border-[#D90429] bg-[#FDE8EB]' : 'border-[#E2E8F0] bg-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Screen 8: Languages */}
        {d.i === 8 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-[#E2E8F0] rounded-[20px] p-4 space-y-2">
              <div className="text-xs font-bold uppercase text-[#475569]">Your languages, in order</div>
              {d.langs.map((l, idx) => (
                <div key={l} className="flex items-center justify-between text-sm">
                  <span>
                    {idx + 1}. <b>{l}</b>{' '}
                    {idx === 0 && <span className="text-xs font-bold text-[#15803D]">· First language</span>}
                  </span>
                  <div className="flex gap-1">
                    {idx > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          patchDraft((draft) => {
                            [draft.langs[idx - 1], draft.langs[idx]] = [draft.langs[idx], draft.langs[idx - 1]];
                          })
                        }
                        className="px-2.5 py-1 rounded-full border border-[#E2E8F0] text-xs cursor-pointer"
                      >
                        ↑
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        patchDraft((draft) => {
                          draft.langs = draft.langs.filter((x) => x !== l);
                        })
                      }
                      className="p-1.5 rounded-full border border-[#E2E8F0] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-[20px] p-4 space-y-2">
              <div className="text-xs font-bold uppercase text-[#475569]">Add languages</div>
              <div className="flex flex-wrap gap-2">
                {LANGS.filter((l) => !d.langs.includes(l)).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => patchDraft((draft) => draft.langs.push(l))}
                    className="min-h-[36px] px-3 rounded-full bg-[#F1F5F9] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {l}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Screen 9: House rules */}
        {d.i === 9 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-[#E2E8F0] rounded-[20px] p-4 space-y-3">
              <b>Check in</b>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={d.ci[0]}
                  onChange={(e) => patchDraft((draft) => (draft.ci[0] = e.target.value))}
                  className="min-h-[42px] px-2.5 rounded-[10px] border border-[#E2E8F0] bg-white"
                >
                  {TIMES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
                <select
                  value={d.ci[1]}
                  onChange={(e) => patchDraft((draft) => (draft.ci[1] = e.target.value))}
                  className="min-h-[42px] px-2.5 rounded-[10px] border border-[#E2E8F0] bg-white"
                >
                  {TIMES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </div>
              <b>Check out</b>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={d.co[0]}
                  onChange={(e) => patchDraft((draft) => (draft.co[0] = e.target.value))}
                  className="min-h-[42px] px-2.5 rounded-[10px] border border-[#E2E8F0] bg-white"
                >
                  {TIMES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
                <select
                  value={d.co[1]}
                  onChange={(e) => patchDraft((draft) => (draft.co[1] = e.target.value))}
                  className="min-h-[42px] px-2.5 rounded-[10px] border border-[#E2E8F0] bg-white"
                >
                  {TIMES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-[20px] p-4 space-y-3">
              <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={d.smoking}
                  onChange={(e) => patchDraft((draft) => (draft.smoking = e.target.checked))}
                  className="w-4 h-4"
                />
                Smoking allowed
              </label>
              <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={d.parties}
                  onChange={(e) => patchDraft((draft) => (draft.parties = e.target.checked))}
                  className="w-4 h-4"
                />
                Parties / events allowed
              </label>
              <b className="block text-sm pt-1">Do you allow pets?</b>
              <div className="grid grid-cols-3 gap-2">
                {[
                  ['yes', 'Yes'],
                  ['request', 'Upon request'],
                  ['no', 'No'],
                ].map(([v, l]) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => patchDraft((draft) => (draft.pets = v as 'yes' | 'request' | 'no'))}
                    className={`p-2.5 rounded-[12px] border-2 text-xs font-semibold cursor-pointer ${
                      d.pets === v ? 'border-[#D90429] bg-[#FDE8EB]' : 'border-[#E2E8F0] bg-white'
                    }`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Screen 10: Property name */}
        {d.i === 10 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            <div className="space-y-2">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-bold uppercase text-[#475569]">Property name *</span>
                <input
                  value={d.name}
                  maxLength={60}
                  placeholder="e.g. Masaki Comfort VI"
                  onChange={(e) => patchDraft((draft) => (draft.name = e.target.value))}
                  className="min-h-[46px] px-3 rounded-[12px] border border-[#E2E8F0] bg-white"
                />
              </label>
              {d.name.trim().length >= 3 && (
                <p className={`text-xs font-semibold ${nameIsUnique ? 'text-[#15803D]' : 'text-[#D90429]'}`}>
                  {nameIsUnique
                    ? `“${d.name}” is available`
                    : 'That name is already taken on ShortStay. Add the area or a number.'}
                </p>
              )}
              <p className="text-xs text-[#475569]">
                Must be unique on ShortStay (case and spaces ignored). Property number MZ-
                {(d.city || 'DAR').slice(0, 3).toUpperCase()}-000xxx is issued on approval and never changes.
              </p>
            </div>
            <div className="p-4 rounded-[18px] bg-[#F1F5F9] space-y-1 text-sm">
              <b className="inline-flex items-center gap-1.5">
                <Lightbulb className="w-4 h-4" />
                What should I consider when choosing a name?
              </b>
              <p className="text-xs text-[#475569]">
                Keep it short and catchy. Avoid abbreviations. Don&apos;t include your address — it&apos;s shown
                separately.
              </p>
            </div>
          </div>
        )}

        {/* Screen 11: Host profile */}
        {d.i === 11 && (
          <div className="space-y-4">
            {[
              ['about', 'The property', 'What makes the place unique: décor, amenities, special features.'],
              ['hood', 'The neighbourhood', 'Landmarks, restaurants, beaches, museums.'],
              ['hostTxt', 'The host', 'A short welcome. No phone numbers or emails.'],
            ].map(([k, label, ph]) => (
              <label key={k} className="flex flex-col gap-1">
                <span className="text-xs font-bold uppercase text-[#475569]">{label}</span>
                <textarea
                  value={d[k as 'about' | 'hood' | 'hostTxt']}
                  maxLength={2000}
                  placeholder={ph}
                  onChange={(e) =>
                    patchDraft((draft) => {
                      draft[k as 'about' | 'hood' | 'hostTxt'] = e.target.value;
                    })
                  }
                  className="min-h-[90px] p-3 rounded-[12px] border border-[#E2E8F0] bg-white"
                />
                <span className="text-xs text-[#475569] tabular-nums">
                  {d[k as 'about' | 'hood' | 'hostTxt'].length}/2,000
                </span>
              </label>
            ))}
            {hasContactLeak && (
              <p className="text-xs font-semibold text-[#D90429]">
                Remove phone numbers and emails — guests contact you through ShortStay.
              </p>
            )}
          </div>
        )}

        {/* Screen 12: Photos */}
        {d.i === 12 && (
          <div className="space-y-4">
            <label className="block border-2 border-dashed border-[#D90429] rounded-[24px] p-7 text-center cursor-pointer bg-white">
              <Upload className="w-6 h-6 mx-auto text-[#D90429] mb-2" />
              <div className="font-semibold">Drag and drop or click to upload photos</div>
              <div className="text-xs text-[#475569] mt-1">JPG/JPEG or PNG · max 47 MB each</div>
              <input
                type="file"
                accept="image/jpeg,image/png"
                multiple
                onChange={(e) => {
                  handleFiles(e.target.files);
                  e.target.value = '';
                }}
                className="sr-only"
              />
            </label>

            <p className="text-xs text-[#64748B]">
              Upload at least 5 clear photos of your property (10+ recommended). Up to {MAX_PHOTOS} photos, JPG or PNG.
            </p>

            <div className="flex justify-between text-sm">
              <b>{uploadedPhotos.length} photo(s) added · 5 needed to continue</b>
              <span className={uploadedPhotos.length >= 10 ? 'text-[#15803D] font-semibold' : 'text-[#475569]'}>
                {uploadedPhotos.length >= 10 ? 'Ready to go live' : `${Math.max(0, 10 - uploadedPhotos.length)} more to go live`}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {d.photos.map((ph, idx) => (
                <div
                  key={idx}
                  className={`bg-white border rounded-[14px] p-2 space-y-2 ${
                    ph.err ? 'border-[#D90429]' : 'border-[#E2E8F0]'
                  }`}
                >
                  <div className="aspect-[4/3] rounded-[10px] overflow-hidden relative bg-[#F1F5F9]">
                    {ph.err ? (
                      <div className="p-2 text-xs text-[#D90429] grid place-items-center h-full text-center">
                        {ph.err}
                      </div>
                    ) : ph.uploading ? (
                      <div className="p-2 text-xs text-[#475569] grid place-items-center h-full text-center">
                        Uploading…
                      </div>
                    ) : ph.src ? (
                      <img src={ph.src} alt={ph.tag || 'Property'} className="w-full h-full object-cover" />
                    ) : (
                      <SceneArtwork vibe={ph.vibe || 'city'} palette={ph.pal || 0} variant={idx} />
                    )}
                    {idx === 0 && !ph.err && (
                      <span className="absolute left-2 top-2 px-2 py-0.5 rounded-full bg-[#020618] text-white text-[10px] font-bold">
                        Main photo
                      </span>
                    )}
                  </div>
                  {!ph.err && (
                    <select
                      value={ph.tag || 'Living room'}
                      onChange={(e) =>
                        patchDraft((draft) => {
                          draft.photos[idx].tag = e.target.value;
                        })
                      }
                      className="w-full h-8 px-2 rounded-[8px] border border-[#E2E8F0] text-xs"
                    >
                      {['Living room', 'Bedroom', 'Bathroom', 'Kitchen', 'Exterior', 'View', 'Dining area'].map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  )}
                  <div className="flex gap-1">
                    {idx > 0 && !ph.err && (
                      <button
                        type="button"
                        onClick={() =>
                          patchDraft((draft) => {
                            const [picked] = draft.photos.splice(idx, 1);
                            draft.photos.unshift(picked);
                          })
                        }
                        title="Make main photo"
                        className="flex-1 h-8 rounded-[8px] border border-[#E2E8F0] grid place-items-center cursor-pointer"
                      >
                        <Star className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => patchDraft((draft) => draft.photos.splice(idx, 1))}
                      className="flex-1 h-8 rounded-[8px] border border-[#E2E8F0] grid place-items-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Screen 13: Booking mode */}
        {d.i === 13 && (
          <div className="max-w-xl">
            <button
              type="button"
              onClick={() => patchDraft((draft) => (draft.instant = 'request'))}
              className="w-full p-5 rounded-[20px] border-2 text-left space-y-2 cursor-pointer border-[#D90429] bg-[#FDE8EB]"
            >
              <span className="text-xs font-bold text-[#15803D]">Standard booking flow</span>
              <div className="font-display text-lg font-semibold">All guests submit a booking request</div>
              <p className="text-sm text-[#475569]">
                New bookings stay pending until payment is received and verified manually before confirmation.
              </p>
            </button>
          </div>
        )}

        {/* Screen 14: Price per night + live 8% earnings */}
        {d.i === 14 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-5 space-y-4">
              <div className="text-xs font-bold uppercase text-[#475569]">
                Price range for similar stays {areaMatch === 'default' ? `in ${d.city}` : `in ${areaMatch}`}
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  ['Low', mkt[0]],
                  ['Median', mkt[1]],
                  ['High', mkt[2]],
                ].map(([label, val]) => (
                  <div key={label as string} className="p-2.5 rounded-[12px] bg-[#F1F5F9]">
                    <div className="text-[11px] font-bold uppercase text-[#475569]">{label as string}</div>
                    <b className="tabular-nums">{fmtUSD2(val as number)}</b>
                    <div className="text-xs text-[#15803D] font-semibold tabular-nums">
                      ~{fmtTZS((val as number) * S.config.fx)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-5 space-y-4">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-bold uppercase text-[#475569]">Price guests pay (US$) *</span>
                <input
                  type="number"
                  min={5}
                  step={0.5}
                  value={d.price}
                  onChange={(e) => patchDraft((draft) => (draft.price = Number(e.target.value)))}
                  className="min-h-[46px] px-3 rounded-[12px] border border-[#E2E8F0] tabular-nums"
                />
              </label>

              <div className="space-y-2 text-sm pt-2 border-t border-[#F1F5F9]">
                <div className="flex justify-between">
                  <span>{S.config.commissionPct}% ShortStay commission</span>
                  <span className="tabular-nums">
                    − {fmtUSD2(liveEarn.commission)}{' '}
                    <span className="text-xs text-[#15803D]">~{fmtTZS(liveEarn.commission * S.config.fx)}</span>
                  </span>
                </div>
                <div className="flex justify-between items-end pt-2 border-t border-[#F1F5F9]">
                  <span className="text-[#475569]">Your earnings</span>
                  <div className="text-right">
                    <div className="font-display text-2xl font-bold tabular-nums">{fmtUSD2(liveEarn.earnings)}</div>
                    <div className="text-xs font-semibold text-[#15803D] tabular-nums">
                      ~{fmtTZS(liveEarn.earnings * S.config.fx)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Screen 15: Launch deal */}
        {d.i === 15 && (
          <div className="space-y-4 max-w-xl">
            <label className="flex items-center gap-3 text-sm font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={d.launch}
                onChange={(e) => patchDraft((draft) => (draft.launch = e.target.checked))}
                className="w-5 h-5"
              />
              <span>Give 20% off your first 3 bookings or 90 days, whichever comes first</span>
            </label>
            {d.launch && (
              <div className="bg-white border border-[#E2E8F0] rounded-[18px] p-4 flex items-center gap-3">
                <span className="line-through text-[#94A3B8] tabular-nums">{fmtUSD2(d.price)}</span>
                <b className="font-display text-2xl tabular-nums">{fmtUSD2(d.price * 0.8)}</b>
                <span className="text-sm text-[#475569]">per night</span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#FDE8EB] text-[#D90429] text-xs font-bold">20% off</span>
              </div>
            )}
          </div>
        )}

        {/* Screen 16: Cancellation window */}
        {d.i === 16 && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[1, 5, 14, 30].map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => patchDraft((draft) => (draft.cancel = days))}
                  className={`p-3.5 rounded-[14px] border-2 font-semibold cursor-pointer ${
                    d.cancel === days ? 'border-[#D90429] bg-[#FDE8EB]' : 'border-[#E2E8F0] bg-white'
                  }`}
                >
                  {days} day{days > 1 ? 's' : ''}
                </button>
              ))}
            </div>
            <div className="p-4 rounded-[16px] bg-[#F1F5F9] text-sm flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#15803D] shrink-0" />
              <span>
                <b>Accidental-booking protection is on:</b> cancellation fees are waived for any guest who cancels within
                24 hours of booking.
              </span>
            </div>
          </div>
        )}

        {/* Screen 17: Group size & child pricing */}
        {d.i === 17 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-[#E2E8F0] rounded-[20px] p-5 space-y-3">
              <label className="flex items-center gap-2 font-semibold text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={d.group}
                  onChange={(e) => patchDraft((draft) => (draft.group = e.target.checked))}
                  className="w-4 h-4"
                />
                Rate by occupancy
              </label>
              {d.group && (
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span>{d.guests} guests (base)</span>
                    <b className="tabular-nums">{fmtUSD2(d.price)}</b>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>1 guest discount %</span>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={d.single}
                      onChange={(e) => patchDraft((draft) => (draft.single = Number(e.target.value)))}
                      className="w-20 h-9 px-2 rounded-[8px] border border-[#E2E8F0]"
                    />
                    <b className="tabular-nums">{fmtUSD2(d.price * (1 - d.single / 100))}</b>
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-[20px] p-5 space-y-3">
              <label className="flex items-center gap-2 font-semibold text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={d.childPricing}
                  onChange={(e) => patchDraft((draft) => (draft.childPricing = e.target.checked))}
                  className="w-4 h-4"
                />
                Child pricing
              </label>
              {d.childPricing && (
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <span>Infants (0–2)</span>
                    <b>Free</b>
                  </div>
                  <div className="flex justify-between">
                    <span>Children 3–17</span>
                    <b>Free</b>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Screen 18: Non-refundable & weekly rates */}
        {d.i === 18 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-[#E2E8F0] rounded-[20px] p-5 space-y-3">
              <label className="flex items-center gap-2 font-semibold text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={d.nonref}
                  onChange={(e) => patchDraft((draft) => (draft.nonref = e.target.checked))}
                  className="w-4 h-4"
                />
                Set up a non-refundable rate plan
              </label>
              {d.nonref && (
                <div className="space-y-2 text-sm">
                  <label className="flex items-center justify-between">
                    <span>Discount (%)</span>
                    <input
                      type="number"
                      min={5}
                      max={50}
                      value={d.nonrefPct}
                      onChange={(e) => patchDraft((draft) => (draft.nonrefPct = Number(e.target.value)))}
                      className="w-20 h-9 px-2 rounded-[8px] border border-[#E2E8F0]"
                    />
                  </label>
                  <div className="p-3 rounded-[12px] bg-[#FDE8EB] flex justify-between font-semibold">
                    <span>Non-refundable price</span>
                    <span className="tabular-nums">{fmtUSD2(d.price * (1 - d.nonrefPct / 100))}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-[20px] p-5 space-y-3">
              <label className="flex items-center gap-2 font-semibold text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={d.weekly}
                  onChange={(e) => patchDraft((draft) => (draft.weekly = e.target.checked))}
                  className="w-4 h-4"
                />
                Set up a weekly rate (7+ nights)
              </label>
              {d.weekly && (
                <label className="flex items-center justify-between text-sm">
                  <span>Discount (%)</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={d.weeklyPct}
                    onChange={(e) => patchDraft((draft) => (draft.weeklyPct = Number(e.target.value)))}
                    className="w-20 h-9 px-2 rounded-[8px] border border-[#E2E8F0]"
                  />
                </label>
              )}
            </div>
          </div>
        )}

        {/* Screen 19: Availability */}
        {d.i === 19 && (
          <div className="space-y-4 max-w-xl">
            <b className="text-sm block">1. When is the first date guests can check in?</b>
            <div className="grid grid-cols-2 gap-2">
              {[
                ['asap', 'As soon as possible'],
                ['date', 'On a specific date'],
              ].map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => patchDraft((draft) => (draft.start = v as 'asap' | 'date'))}
                  className={`p-3 rounded-[14px] border-2 text-sm font-semibold cursor-pointer ${
                    d.start === v ? 'border-[#D90429] bg-[#FDE8EB]' : 'border-[#E2E8F0] bg-white'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
            {d.start === 'date' && (
              <input
                type="date"
                min={today}
                value={d.startDate}
                onChange={(e) => patchDraft((draft) => (draft.startDate = e.target.value))}
                className="min-h-[44px] px-3 rounded-[12px] border border-[#E2E8F0] bg-white"
              />
            )}

            <b className="text-sm block pt-2">2. Accept stays over 30 nights?</b>
            <div className="grid grid-cols-2 gap-2">
              {(['yes', 'no'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => patchDraft((draft) => (draft.long = v))}
                  className={`p-3 rounded-[14px] border-2 text-sm font-semibold capitalize cursor-pointer ${
                    d.long === v ? 'border-[#D90429] bg-[#FDE8EB]' : 'border-[#E2E8F0] bg-white'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
            {d.long === 'yes' && (
              <div className="grid grid-cols-4 gap-2">
                {[45, 60, 75, 90].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => patchDraft((draft) => (draft.maxNights = m))}
                    className={`p-2.5 rounded-[12px] border-2 text-sm font-semibold cursor-pointer ${
                      d.maxNights === m ? 'border-[#D90429] bg-[#FDE8EB]' : 'border-[#E2E8F0] bg-white'
                    }`}
                  >
                    {m} nights
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Screen 20: Payouts */}
        {d.i === 20 && (
          <div className="space-y-4 max-w-xl">
            <div className="grid grid-cols-2 gap-2">
              {[
                ['mm', 'Mobile money (manual transfer)'],
                ['bank', 'Bank transfer'],
              ].map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => patchDraft((draft) => (draft.payout = v as 'mm' | 'bank'))}
                  className={`p-3 rounded-[14px] border-2 text-xs font-semibold cursor-pointer ${
                    d.payout === v ? 'border-[#D90429] bg-[#FDE8EB]' : 'border-[#E2E8F0] bg-white'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-bold uppercase text-[#475569]">
                {d.payout === 'bank' ? 'Bank and account number' : 'Mobile money number'} *
              </span>
              <input
                value={d.payNo}
                placeholder={d.payout === 'bank' ? 'Bank name and account number' : '+255 7XX XXX XXX'}
                onChange={(e) => patchDraft((draft) => (draft.payNo = e.target.value))}
                className="min-h-[46px] px-3 rounded-[12px] border border-[#E2E8F0] bg-white"
              />
            </label>
            <div className="p-4 rounded-[16px] bg-[#F1F5F9] text-sm flex items-center gap-2">
              <Wallet className="w-5 h-5 shrink-0" />
              <span>
                Commission is <b>{S.config.commissionPct}%</b>, deducted automatically.
              </span>
            </div>
          </div>
        )}

        {/* Screen 21: Legal verification */}
        {d.i === 21 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                ['individual', 'I am an individual running a business'],
                ['business', 'I represent a business entity'],
              ].map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => patchDraft((draft) => (draft.owner = v as 'individual' | 'business'))}
                  className={`p-4 rounded-[16px] border-2 font-semibold text-sm cursor-pointer ${
                    d.owner === v ? 'border-[#D90429] bg-[#FDE8EB]' : 'border-[#E2E8F0] bg-white'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>

            {d.owner === 'individual' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-bold uppercase text-[#475569]">Full legal name *</span>
                  <input
                    value={d.legal.name || ''}
                    onChange={(e) => patchDraft((draft) => (draft.legal.name = e.target.value))}
                    className="min-h-[44px] px-3 rounded-[12px] border border-[#E2E8F0] bg-white"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-bold uppercase text-[#475569]">Date of birth *</span>
                  <input
                    type="date"
                    value={d.legal.dob || ''}
                    onChange={(e) => patchDraft((draft) => (draft.legal.dob = e.target.value))}
                    className="min-h-[44px] px-3 rounded-[12px] border border-[#E2E8F0] bg-white"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-bold uppercase text-[#475569]">ID type</span>
                  <select
                    value={d.legal.idtype || 'NIDA'}
                    onChange={(e) => patchDraft((draft) => (draft.legal.idtype = e.target.value))}
                    className="min-h-[44px] px-3 rounded-[12px] border border-[#E2E8F0] bg-white"
                  >
                    <option>NIDA</option>
                    <option>Passport</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-bold uppercase text-[#475569]">ID number *</span>
                  <input
                    value={d.legal.idno || ''}
                    onChange={(e) => patchDraft((draft) => (draft.legal.idno = e.target.value))}
                    className="min-h-[44px] px-3 rounded-[12px] border border-[#E2E8F0] bg-white"
                  />
                </label>
              </div>
            )}

            {d.owner === 'business' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-bold uppercase text-[#475569]">Full legal name of business *</span>
                    <input
                      value={d.legal.company || ''}
                      placeholder="Registered company name"
                      onChange={(e) => patchDraft((draft) => (draft.legal.company = e.target.value))}
                      className="min-h-[44px] px-3 rounded-[12px] border border-[#E2E8F0] bg-white"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-bold uppercase text-[#475569]">BRELA registration no. *</span>
                    <input
                      value={d.legal.brela || ''}
                      placeholder="Registration number"
                      onChange={(e) => patchDraft((draft) => (draft.legal.brela = e.target.value))}
                      className="min-h-[44px] px-3 rounded-[12px] border border-[#E2E8F0] bg-white"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-bold uppercase text-[#475569]">TIN *</span>
                    <input
                      value={d.legal.tin || ''}
                      placeholder="Taxpayer ID number"
                      onChange={(e) => patchDraft((draft) => (draft.legal.tin = e.target.value))}
                      className="min-h-[44px] px-3 rounded-[12px] border border-[#E2E8F0] bg-white"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-bold uppercase text-[#475569]">Trading as (optional)</span>
                    <input
                      value={d.legal.trading || ''}
                      placeholder="Trading name"
                      onChange={(e) => patchDraft((draft) => (draft.legal.trading = e.target.value))}
                      className="min-h-[44px] px-3 rounded-[12px] border border-[#E2E8F0] bg-white"
                    />
                  </label>
                </div>

                <b className="block text-sm pt-2">Every owner holding 25% or more *</b>
                {d.owners.map((o, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      placeholder="First name"
                      value={o.first}
                      onChange={(e) => patchDraft((draft) => (draft.owners[idx].first = e.target.value))}
                      className="min-h-[42px] px-3 rounded-[10px] border border-[#E2E8F0] bg-white"
                    />
                    <input
                      placeholder="Last name"
                      value={o.last}
                      onChange={(e) => patchDraft((draft) => (draft.owners[idx].last = e.target.value))}
                      className="min-h-[42px] px-3 rounded-[10px] border border-[#E2E8F0] bg-white"
                    />
                    <input
                      type="date"
                      value={o.dob}
                      onChange={(e) => patchDraft((draft) => (draft.owners[idx].dob = e.target.value))}
                      className="min-h-[42px] px-3 rounded-[10px] border border-[#E2E8F0] bg-white"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => patchDraft((draft) => draft.owners.push({ first: '', last: '', dob: '' }))}
                  className="min-h-[36px] px-4 rounded-full bg-[#FDE8EB] text-[#D90429] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add another
                </button>
              </div>
            )}
          </div>
        )}

        {/* Screen 22: Review & submit */}
        {d.i === 22 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                ['Property', `${d.name} · ${d.category} · ${d.multi === 'one' ? 'one unit' : 'multiple units'}`],
                ['Address', `${d.street}, ${d.city} ${d.postcode} · ${d.lat.toFixed(5)}, ${d.lng.toFixed(5)}`],
                ['Sleeps', `${d.guests} guests · ${d.bedrooms.length} bedroom(s) · ${d.bathrooms} bathroom(s)`],
                ['Beds', describeBeds(d.bedrooms, d.living).join(' · ')],
                ['Amenities', d.amen.join(', ') || 'None ticked'],
                ['Photos', `${uploadedPhotos.length} uploaded`],
                ['Price', `${fmtUSD2(d.price)} / night · you earn ${fmtUSD2(liveEarn.earnings)}`],
                ['Payout', `${d.payout} · ${d.payNo}`],
                ['Legal', d.owner === 'business' ? `${d.legal.company} · BRELA ${d.legal.brela}` : d.legal.name || ''],
              ].map(([k, v]) => (
                <div key={k} className="bg-white border border-[#E2E8F0] rounded-[16px] p-4">
                  <div className="text-[11px] font-bold uppercase text-[#475569]">{k}</div>
                  <div className="text-sm mt-0.5">{v}</div>
                </div>
              ))}
            </div>
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={agreeTerms}
                onChange={(e) => setAgreeTerms(e.target.checked)}
                className="w-4 h-4"
              />
              <span>
                I confirm this is a legitimate business and accept the ShortStay partner terms (commission{' '}
                {S.config.commissionPct}%).
              </span>
            </label>
          </div>
        )}
      </div>

      <div className="fixed bottom-16 sm:bottom-0 inset-x-0 z-20 bg-[#FAFAFA]/95 backdrop-blur border-t border-[#E2E8F0] px-4 py-3">
        <div className="max-w-[1040px] mx-auto flex items-center gap-3">
          {d.i > 0 && (
            <button
              type="button"
              onClick={() => {
                const prevStep = Math.max(0, d.i - 1);
                patchDraft((draft) => {
                  draft.i = prevStep;
                });
                if (firebaseUser) {
                  void saveOnboardingDraftToFirestore(firebaseUser.uid, { ...d, i: prevStep }).catch(() => {});
                }
              }}
              className="min-h-[44px] px-5 rounded-full border border-[#E2E8F0] bg-white font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              Back
            </button>
          )}
          <button
            type="button"
            disabled={!screenMeta.valid || submitting}
            onClick={() => void handleContinue()}
            className="flex-1 min-h-[44px] rounded-full bg-[#D90429] hover:bg-[#B00321] disabled:opacity-45 text-white font-semibold cursor-pointer"
          >
            {submitting ? 'Submitting…' : d.i === 22 ? 'Submit for approval' : 'Continue'}
          </button>
        </div>
      </div>

      <ModalSheet
        open={submittedModal}
        onClose={() => {
          setSubmittedModal(false);
          go('host');
        }}
        title="Submitted for approval"
      >
        <div className="text-center space-y-4">
          <p className="text-sm text-[#475569]">
            Thanks — your listing is with our review team. We check the address, photos and verification, then approve
            your listing before it opens for bookings.
          </p>
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSubmittedModal(false);
                go('host');
              }}
              className="min-h-[42px] px-5 rounded-full border border-[#E2E8F0] text-sm font-semibold cursor-pointer"
            >
              Host dashboard
            </button>
          </div>
        </div>
      </ModalSheet>
    </div>
  );
}
