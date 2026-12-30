import React, { useState } from 'react';
import {
  Building2,
  Check,
  Edit3,
  Eye,
  LayoutGrid,
  List,
  MapPin,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { addDays, audit, issuePropertyNumber, normName, unitNumber } from '../../lib/engine';
import { bedLines, cleanBedTypes } from '../../lib/beds';
import {
  appendAuditLog,
  isSafeImageUrl,
  publishMasakiComfortApartmentAdmin,
  savePropertyToFirestore,
  updateApplicationStatus,
  updatePropertyApprovalAdmin,
} from '../../lib/firestoreSync';
import { buildMasakiComfortApartments } from '../../lib/seed';
import type {
  Application,
  ApplicationStatus,
  ListingApprovalStatus,
  Property,
  PropertyStatus,
  PropertyType,
  Vibe,
} from '../../types/shortstay';
import { ModalSheet, SceneArtwork, fmtDate, fmtUSD2 } from '../ui';

const AMENITY_OPTIONS = [
  'Free WiFi',
  'Air conditioning',
  'Kitchen',
  'Swimming pool',
  'Washing machine',
  'Flat-screen TV',
  'Free parking',
  'Balcony',
  'Garden view',
  'Breakfast included',
  'Dedicated workspace',
  '24-hour security',
];

const CITIES = ['Dar es Salaam', 'Zanzibar', 'Arusha', 'Moshi', 'Dodoma', 'Mwanza'];

interface PropertyFormState {
  id: string | null;
  title: string;
  type: PropertyType;
  vibe: Vibe;
  city: string;
  area: string;
  address: string;
  description: string;
  basePriceUSD: number;
  cleaningFeeUSD: number;
  maxGuests: number;
  bedrooms: number;
  bathrooms: number;
  amenities: string[];
  imageUrls: string[];
  status: PropertyStatus;
}

function emptyPropertyForm(): PropertyFormState {
  return {
    id: null,
    title: '',
    type: 'Apartment',
    vibe: 'city',
    city: 'Dar es Salaam',
    area: 'Masaki',
    address: '',
    description: '',
    basePriceUSD: 85,
    cleaningFeeUSD: 15,
    maxGuests: 4,
    bedrooms: 2,
    bathrooms: 1,
    amenities: ['Free WiFi', 'Air conditioning'],
    imageUrls: [],
    status: 'open',
  };
}

function PropertyThumbnail({ prop }: { prop: Property }) {
  const [imgErr, setImgErr] = useState(false);
  const firstImg = prop.imageUrls && prop.imageUrls[0];
  if (firstImg && !imgErr && isSafeImageUrl(firstImg)) {
    return (
      <img
        src={firstImg}
        alt={prop.name}
        referrerPolicy="no-referrer"
        onError={() => setImgErr(true)}
        className="w-full h-full object-cover"
      />
    );
  }
  return <SceneArtwork vibe={prop.vibe} palette={prop.palette} variant={0} />;
}

export function AdminProperties() {
  const { S, today, updateState, toast, firebaseUser } = useApp();
  const [mainTab, setMainTab] = useState<'review' | 'listings'>('review');
  const [appFilter, setAppFilter] = useState<'all' | ApplicationStatus>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [filterQuery, setFilterQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<PropertyFormState>(() => emptyPropertyForm());
  const [newImageUrl, setNewImageUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [previewApp, setPreviewApp] = useState<Application | null>(null);
  const [decisionModal, setDecisionModal] = useState<{
    kind: 'application' | 'property';
    id: string;
    label: string;
    action: 'approved' | 'rejected' | 'changes_requested' | 'suspended' | 'reinstated';
    app?: Application;
    prop?: Property;
  } | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [publishingSeed, setPublishingSeed] = useState(false);

  const handlePublishMasaki = async () => {
    if (!firebaseUser) return;
    setPublishingSeed(true);
    try {
      const res = await publishMasakiComfortApartmentAdmin(firebaseUser.uid);
      if (res === 'created') {
        updateState((d) => {
          const exists = d.properties.some((p) => p.id === 'masaki-comfort-apartments');
          if (!exists) {
            d.properties.unshift(buildMasakiComfortApartments(firebaseUser.uid));
          } else {
            const target = d.properties.find((p) => p.id === 'masaki-comfort-apartments');
            if (target) target.hostId = firebaseUser.uid;
          }
          audit(d, actor, 'Published Masaki Comfort Apartments', 'masaki-comfort-apartments');
        });
        await appendAuditLog({
          actorUid: firebaseUser.uid,
          actorEmail: firebaseUser.email || '',
          action: 'Publish Masaki Comfort Apartments',
          targetType: 'listing',
          targetId: 'masaki-comfort-apartments',
          reason: 'Explicit Super Admin publish of primary listing (no rating or reviews).',
        });
        toast('Masaki Comfort Apartments published to Firestore.');
      } else {
        toast('Masaki Comfort Apartments already exists in Firestore (not overwritten).');
      }
    } finally {
      setPublishingSeed(false);
    }
  };

  const actor = `admin:${firebaseUser?.email || 'staff'}`;
  const pendingApps = S.applications.filter(
    (a) => a.status === 'pending' || a.status === 'changes_requested'
  );
  const filteredApps = S.applications.filter((a) => {
    const normalizedStatus = a.status === 'denied' ? 'rejected' : a.status;
    if (appFilter !== 'all' && normalizedStatus !== appFilter) return false;
    if (!filterQuery.trim()) return true;
    return normName(`${a.id} ${a.hostName} ${a.hostEmail || ''} ${String(a.data?.name || '')} ${String(a.data?.city || '')}`).includes(
      normName(filterQuery)
    );
  });

  const filteredProps = S.properties.filter((p) => {
    if (!filterQuery.trim()) return true;
    return normName(`${p.name} ${p.city} ${p.area} ${p.number}`).includes(normName(filterQuery));
  });

  const openAddModal = () => {
    setForm(emptyPropertyForm());
    setNewImageUrl('');
    setFormOpen(true);
  };

  const openEditModal = (p: Property) => {
    const existingAmen = Array.from(new Set(Object.values(p.facilities || {}).flat()));
    setForm({
      id: p.id,
      title: p.name,
      type: p.type,
      vibe: p.vibe,
      city: p.city,
      area: p.area,
      address: p.address,
      description: p.about,
      basePriceUSD: p.rooms[0]?.base || 60,
      cleaningFeeUSD: p.cleaningFeeUSD || 0,
      maxGuests: p.rooms[0]?.maxGuests || 2,
      bedrooms: p.bedrooms ?? 1,
      bathrooms: p.bathrooms ?? 1,
      amenities: existingAmen,
      imageUrls: p.imageUrls ? [...p.imageUrls] : [],
      status: p.status,
    });
    setNewImageUrl('');
    setFormOpen(true);
  };

  const handleToggleActive = async (p: Property) => {
    const nextStatus: PropertyStatus = p.status === 'open' ? 'closed' : 'open';
    const updatedProp: Property = { ...p, status: nextStatus };
    updateState((d) => {
      const target = d.properties.find((x) => x.id === p.id);
      if (target) target.status = nextStatus;
      audit(d, actor, `Set property ${nextStatus}`, p.name);
    });
    await savePropertyToFirestore(updatedProp, p.hostId || firebaseUser?.uid || '');
    toast(`${p.name} is now ${nextStatus === 'open' ? 'Active' : 'Inactive'}`);
  };

  const handleAddImageUrl = () => {
    const cleaned = newImageUrl.trim();
    if (!cleaned) return;
    if (!isSafeImageUrl(cleaned)) {
      toast('Enter a valid https:// or relative / image URL');
      return;
    }
    if (form.imageUrls.length >= 12) {
      toast('Maximum 12 image URLs per property');
      return;
    }
    setForm((prev) => ({ ...prev, imageUrls: [...prev.imageUrls, cleaned] }));
    setNewImageUrl('');
  };

  const handleSaveProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.title.trim().length < 3) {
      toast('Property title must be at least 3 characters.');
      return;
    }
    setSaving(true);
    try {
      let savedProp: Property | null = null;
      updateState((d) => {
        if (form.id) {
          const idx = d.properties.findIndex((x) => x.id === form.id);
          if (idx >= 0) {
            const cur = d.properties[idx];
            const next: Property = {
              ...cur,
              name: form.title.trim(),
              type: form.type,
              vibe: form.vibe,
              city: form.city,
              region: form.city,
              area: form.area.trim() || form.city,
              address: form.address.trim() || `${form.area || form.city}, ${form.city}`,
              about: form.description.trim(),
              status: form.status,
              cleaningFeeUSD: form.cleaningFeeUSD,
              bedrooms: form.bedrooms,
              bathrooms: form.bathrooms,
              imageUrls: form.imageUrls,
              facilities: { General: form.amenities.length ? form.amenities : ['Free WiFi'] },
              highlights: form.amenities.slice(0, 3),
              rooms: cur.rooms.map((r, rIdx) =>
                rIdx === 0
                  ? {
                      ...r,
                      base: form.basePriceUSD,
                      maxGuests: form.maxGuests,
                      maxAdults: form.maxGuests,
                      bathrooms: `${form.bathrooms} private bathroom(s)`,
                      beds: bedLines(cur.bedTypes, form.bedrooms),
                      amenities: form.amenities,
                    }
                  : r
              ),
            };
            d.properties[idx] = next;
            savedProp = next;
            audit(d, actor, 'Edited property listing', next.name);
          }
        } else {
          const cityCode =
            { 'Dar es Salaam': 'DAR', Zanzibar: 'ZNZ', Arusha: 'ARK', Moshi: 'MOS' }[form.city] ||
            form.city.slice(0, 3).toUpperCase();
          const number = issuePropertyNumber(d, cityCode);
          const id = `${normName(form.title).slice(0, 36) || 'stay'}-${Date.now().toString(36).slice(-4)}`;
          const created: Property = {
            id,
            name: form.title.trim(),
            number,
            type: form.type,
            city: form.city,
            region: form.city,
            area: form.area.trim() || form.city,
            address: form.address.trim() || `${form.area || form.city}, ${form.city}`,
            lat: -6.77,
            lng: 39.27,
            quality: 4,
            seedScore: 0,
            seedCount: 0,
            vibe: form.vibe,
            palette: d.properties.length % 9,
            status: form.status,
            currency: 'USD',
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
            hostId: firebaseUser?.uid || '',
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
            freeWifi: form.amenities.includes('Free WiFi'),
            highlights: form.amenities.slice(0, 3).concat(['ShortStay verified']),
            facilities: { General: form.amenities.length ? form.amenities : ['Free WiFi'] },
            about: form.description.trim() || `${form.title.trim()} in ${form.area || form.city}.`,
            neighbourhood: `${form.area || form.city}, ${form.city}`,
            host: 'ShortStay verified partner',
            openSince: '2026',
            built: '—',
            hostOnSite: false,
            keyCollection: 'Details sent after booking.',
            launchDeal: { on: false },
            approvalStatus: 'approved',
            cleaningFeeUSD: form.cleaningFeeUSD,
            bedrooms: form.bedrooms,
            bathrooms: form.bathrooms,
            imageUrls: form.imageUrls,
            rooms: [
              {
                id: `${id}-u1`,
                code: 'U1',
                name: form.type === 'Hotel' ? 'Standard Room' : `${form.bedrooms}-Bedroom ${form.type}`,
                unitNo: unitNumber(number, 0),
                count: 1,
                base: form.basePriceUSD,
                maxGuests: form.maxGuests,
                maxAdults: form.maxGuests,
                maxChildren: 2,
                maxInfants: 1,
                size: 65,
                beds: [`${Math.max(1, form.bedrooms)} bedroom(s)`],
                bathrooms: `${form.bathrooms} private bathroom(s)`,
                amenities: form.amenities,
              },
            ],
          };
          d.properties.unshift(created);
          savedProp = created;
          audit(d, actor, 'Created property listing', `${created.name} · ${number}`);
        }
      });

      if (savedProp) {
        await savePropertyToFirestore(savedProp, (savedProp as Property).hostId);
      }
      setFormOpen(false);
      toast(form.id ? 'Property updated in Firestore' : 'Property published to Firestore');
    } finally {
      setSaving(false);
    }
  };

  const approveApp = async (a: Application, note?: string) => {
    let createdProp: Property | null = null;
    updateState((draft) => {
      const target = draft.applications.find((x) => x.id === a.id);
      if (!target) return;
      target.status = 'approved';
      if (note) target.reviewReason = note;

      if (target.kind === 'listing') {
        const d = target.data;
        const c3 =
          ({ 'Dar es Salaam': 'DAR', Zanzibar: 'ZNZ', Arusha: 'ARK', Moshi: 'MOS' }[String(d.city)] ||
            String(d.city || 'TZA').slice(0, 3).toUpperCase());
        const number = issuePropertyNumber(draft, c3);
        const id = `${normName(d.name).slice(0, 40)}-${number.slice(-3)}`;
        const vibe: Vibe =
          d.city === 'Zanzibar' ? 'beach' : d.city === 'Arusha' || d.city === 'Moshi' ? 'safari' : 'city';

        const prop: Property = {
          id,
          name: d.name,
          number,
          type: (d.type || 'Apartment') as PropertyType,
          city: d.city || 'Dar es Salaam',
          region: d.city || 'Dar es Salaam',
          area: d.area || d.city || 'Masaki',
          address: [d.street, d.city, d.postcode].filter(Boolean).join(', ') || `${d.city}`,
          lat: d.lat ?? -6.77,
          lng: d.lng ?? 39.27,
          quality: 4,
          seedScore: 0,
          seedCount: 0,
          vibe,
          palette: draft.properties.length % 9,
          status: 'open',
          approvalStatus: 'approved',
          reviewReason: note || 'Approved by Super Admin',
          reviewedBy: firebaseUser?.email || '',
          currency: 'USD',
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
          hostId: target.applicantUid || d.applicantUid || firebaseUser?.uid || '',
          checkIn: ['14:00', '20:00'],
          checkOut: ['08:00', '11:00'],
          smoking: false,
          pets: false,
          parties: false,
          ratePlans: [
            { id: 'flex', name: 'Flexible – 5 days', type: 'standard', freeCancelDays: 5, payNow: false, meals: 'Room only' },
            { id: 'nr', name: 'Non-refundable', type: 'nonref', discount: 10, payNow: false, meals: 'Room only' },
          ],
          highlights: ['New on ShortStay'],
          facilities: { General: d.amen || ['Free WiFi'] },
          about: d.about || `${d.name} in ${d.city}.`,
          neighbourhood: d.area || d.city || '',
          host: target.hostName,
          openSince: fmtDate(today, { month: 'long', year: 'numeric' }),
          built: '—',
          hostOnSite: false,
          keyCollection: 'Details sent after booking.',
          launchDeal: { on: true, pct: 20, left: 3, until: addDays(today, 90) },
          bedrooms: Number(d.bedrooms) || 1,
          bedTypes: cleanBedTypes(d.bedTypes),
          bathrooms: Number(d.bathrooms) || 1,
          imageUrls: target.photoUrls && target.photoUrls.length ? target.photoUrls : [],
          rooms: [
            {
              id: `${id}-u1`,
              code: 'U1',
              name: `${d.bedrooms || 1}-Bedroom ${d.type || 'Apartment'}`,
              unitNo: unitNumber(number, 0),
              count: 1,
              base: Number(d.price) || 60,
              maxGuests: Number(d.guests) || 2,
              maxAdults: Number(d.guests) || 2,
              maxChildren: 2,
              maxInfants: 1,
              size: 55,
              beds: bedLines(cleanBedTypes(d.bedTypes), Number(d.bedrooms) || 1),
              bathrooms: `${d.bathrooms || 1} bathroom(s)`,
              amenities: ['Free WiFi'],
            },
          ],
        };
        draft.properties.unshift(prop);
        createdProp = prop;
      }
      audit(draft, actor, `Approved partner ${target.kind}`, a.data?.name || a.hostName);
    });
    await updateApplicationStatus(a.id, 'approved', note || 'Approved by Super Admin', firebaseUser?.email || '');
    if (createdProp) {
      await savePropertyToFirestore(createdProp, (createdProp as Property).hostId);
    }
    if (firebaseUser) {
      await appendAuditLog({
        actorUid: firebaseUser.uid,
        actorEmail: firebaseUser.email || '',
        action: `Approved application (${a.kind})`,
        targetType: 'application',
        targetId: a.id,
        reason: note || `Approved listing ${String(a.data?.name || a.hostName)}`,
      });
    }
    toast('Application approved and published');
  };

  const handleConfirmDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionModal || !firebaseUser) return;
    const requiresReason =
      decisionModal.action === 'rejected' ||
      decisionModal.action === 'changes_requested' ||
      decisionModal.action === 'suspended';
    if (requiresReason && !decisionReason.trim()) {
      toast('A reason is required for this action.');
      return;
    }
    setDecisionBusy(true);
    try {
      const reasonText =
        decisionReason.trim() || `Action: ${decisionModal.action.replace('_', ' ')}`;
      if (decisionModal.kind === 'application' && decisionModal.app) {
        if (decisionModal.action === 'approved') {
          await approveApp(decisionModal.app, reasonText);
        } else {
          updateState((d) => {
            const t = d.applications.find((x) => x.id === decisionModal.id);
            if (t) {
              t.status = decisionModal.action;
              t.reviewReason = reasonText;
            }
            audit(d, actor, `Application ${decisionModal.action}`, decisionModal.label);
          });
          await updateApplicationStatus(
            decisionModal.id,
            decisionModal.action,
            reasonText,
            firebaseUser.email || ''
          );
          await appendAuditLog({
            actorUid: firebaseUser.uid,
            actorEmail: firebaseUser.email || '',
            action: `Application ${decisionModal.action.replace('_', ' ')}`,
            targetType: 'application',
            targetId: decisionModal.id,
            reason: `${decisionModal.label} · ${reasonText}`,
          });
          toast(`Application marked ${decisionModal.action.replace('_', ' ')}`);
        }
      } else if (decisionModal.kind === 'property' && decisionModal.prop) {
        const nextApproval: ListingApprovalStatus =
          decisionModal.action === 'reinstated' ? 'approved' : decisionModal.action;
        const nextPropStatus: PropertyStatus = nextApproval === 'approved' ? 'open' : 'closed';
        updateState((d) => {
          const target = d.properties.find((x) => x.id === decisionModal.id);
          if (target) {
            target.approvalStatus = nextApproval;
            target.status = nextPropStatus;
            target.reviewReason = reasonText;
          }
          audit(d, actor, `Listing ${nextApproval}`, decisionModal.label);
        });
        await updatePropertyApprovalAdmin(
          decisionModal.id,
          nextApproval,
          reasonText,
          firebaseUser.email || ''
        );
        await appendAuditLog({
          actorUid: firebaseUser.uid,
          actorEmail: firebaseUser.email || '',
          action: `Listing ${decisionModal.action.replace('_', ' ')}`,
          targetType: 'listing',
          targetId: decisionModal.id,
          reason: `${decisionModal.label} · ${reasonText}`,
        });
        toast(`Listing ${decisionModal.action.replace('_', ' ')}`);
      }
      setDecisionModal(null);
      setDecisionReason('');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Decision failed');
    } finally {
      setDecisionBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
            Listing review &amp; properties
          </h1>
          <p className="text-sm text-[#475569] mt-0.5">
            Review new host applications before they appear in guest search, or manage live properties.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Filter by title, host, city, or ID…"
            className="min-h-[38px] px-3 rounded-[8px] border border-[#CBD5E1] bg-white text-sm w-56"
          />
          {mainTab === 'listings' && (
            <div className="inline-flex rounded-[8px] border border-[#CBD5E1] bg-white p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                className={`p-1.5 rounded-[6px] cursor-pointer ${
                  viewMode === 'grid' ? 'bg-[#003B95] text-white' : 'text-[#475569]'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="List view"
                className={`p-1.5 rounded-[6px] cursor-pointer ${
                  viewMode === 'list' ? 'bg-[#003B95] text-white' : 'text-[#475569]'
                }`}
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          )}
          <button
            type="button"
            disabled={publishingSeed}
            onClick={() => void handlePublishMasaki()}
            className="min-h-[38px] px-3.5 rounded-[8px] border border-[#003B95] bg-white hover:bg-[#EFF6FF] text-[#003B95] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Building2 className="w-4 h-4" />
            {publishingSeed ? 'Publishing…' : 'Publish Masaki Comfort'}
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="min-h-[38px] px-4 rounded-[8px] bg-[#003B95] hover:bg-[#00296B] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add property
          </button>
        </div>
      </div>

      {/* Main Switcher Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E2E8F0] pb-3">
        <button
          type="button"
          onClick={() => setMainTab('review')}
          className={`min-h-[38px] px-4 rounded-[8px] text-xs font-bold cursor-pointer inline-flex items-center gap-2 ${
            mainTab === 'review' ? 'bg-[#0B1F3A] text-white' : 'bg-white border border-[#CBD5E1] text-[#0F172A]'
          }`}
        >
          <span>Review Queue</span>
          <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-white/20 tabular-nums">
            {pendingApps.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMainTab('listings')}
          className={`min-h-[38px] px-4 rounded-[8px] text-xs font-bold cursor-pointer inline-flex items-center gap-2 ${
            mainTab === 'listings' ? 'bg-[#0B1F3A] text-white' : 'bg-white border border-[#CBD5E1] text-[#0F172A]'
          }`}
        >
          <span>All Listings</span>
          <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-white/20 tabular-nums">
            {S.properties.length}
          </span>
        </button>
      </div>

      {mainTab === 'review' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'All'],
                ['pending', 'Pending'],
                ['changes_requested', 'Changes requested'],
                ['rejected', 'Rejected'],
                ['suspended', 'Suspended'],
                ['approved', 'Approved'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setAppFilter(k)}
                className={`min-h-[32px] px-3 rounded-[6px] text-xs font-semibold cursor-pointer ${
                  appFilter === k
                    ? 'bg-[#003B95] text-white'
                    : 'bg-white border border-[#CBD5E1] text-[#475569]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {filteredApps.length === 0 ? (
            <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-10 text-center space-y-2">
              <Building2 className="w-7 h-7 text-[#94A3B8] mx-auto" />
              <div className="font-semibold text-sm text-[#0F172A]">No applications in this queue</div>
              <p className="text-xs text-[#475569]">
                New host submissions stay hidden from guest search until approved here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredApps.map((a) => {
                const st = a.status === 'denied' ? 'rejected' : a.status;
                return (
                  <div
                    key={a.id}
                    className="bg-white border border-[#E2E8F0] rounded-[12px] p-5 shadow-xs space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-[#003B95] tabular-nums">{a.id}</span>
                          <span className="px-2 py-0.5 rounded bg-[#F1F5F9] text-[10px] font-bold uppercase text-[#0F172A]">
                            {a.kind}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              st === 'approved' || st === 'reinstated'
                                ? 'bg-[#DCFCE7] text-[#15803D]'
                                : st === 'rejected' || st === 'suspended'
                                  ? 'bg-[#FCECEF] text-[#C41E3A]'
                                  : 'bg-[#FEF3C7] text-[#92400E]'
                            }`}
                          >
                            {st.replace('_', ' ')}
                          </span>
                        </div>
                        <h3 className="font-display text-lg font-bold text-[#0F172A]">
                          {String(a.data?.name || a.hostName)}
                        </h3>
                        <p className="text-xs text-[#475569]">
                          Host: <b>{a.hostName}</b> ({a.hostType})
                          {a.hostEmail ? ` · ${a.hostEmail}` : ''}
                          {a.hostPhone ? ` · ${a.hostPhone}` : ''} · {String(a.data?.city || 'Tanzania')} · Submitted {fmtDate(a.submitted)}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewApp(a)}
                          className="min-h-[32px] px-3 rounded-[6px] border border-[#CBD5E1] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Full details
                        </button>
                        {(st === 'pending' || st === 'changes_requested') && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setDecisionModal({
                                  kind: 'application',
                                  id: a.id,
                                  label: String(a.data?.name || a.hostName),
                                  action: 'approved',
                                  app: a,
                                })
                              }
                              className="min-h-[32px] px-3 rounded-[6px] bg-[#15803D] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDecisionReason('');
                                setDecisionModal({
                                  kind: 'application',
                                  id: a.id,
                                  label: String(a.data?.name || a.hostName),
                                  action: 'changes_requested',
                                  app: a,
                                });
                              }}
                              className="min-h-[32px] px-3 rounded-[6px] border border-[#D97706] text-[#92400E] text-xs font-semibold cursor-pointer"
                            >
                              Request changes
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDecisionReason('');
                                setDecisionModal({
                                  kind: 'application',
                                  id: a.id,
                                  label: String(a.data?.name || a.hostName),
                                  action: 'rejected',
                                  app: a,
                                });
                              }}
                              className="min-h-[32px] px-3 rounded-[6px] border border-[#C41E3A] text-[#C41E3A] text-xs font-semibold cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {(st === 'approved' || st === 'reinstated') && (
                          <button
                            type="button"
                            onClick={() => {
                              setDecisionReason('');
                              setDecisionModal({
                                kind: 'application',
                                id: a.id,
                                label: String(a.data?.name || a.hostName),
                                action: 'suspended',
                                app: a,
                              });
                            }}
                            className="min-h-[32px] px-3 rounded-[6px] border border-[#C41E3A] text-[#C41E3A] text-xs font-semibold cursor-pointer"
                          >
                            Suspend
                          </button>
                        )}
                        {(st === 'suspended' || st === 'rejected') && (
                          <button
                            type="button"
                            onClick={() => {
                              setDecisionReason('');
                              setDecisionModal({
                                kind: 'application',
                                id: a.id,
                                label: String(a.data?.name || a.hostName),
                                action: 'reinstated',
                                app: a,
                              });
                            }}
                            className="min-h-[32px] px-3 rounded-[6px] bg-[#003B95] text-white text-xs font-semibold cursor-pointer"
                          >
                            Reinstate
                          </button>
                        )}
                      </div>
                    </div>

                    {a.reviewReason && (
                      <div className="text-xs p-2.5 rounded-[8px] bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569]">
                        <b>Review reason:</b> {a.reviewReason}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Properties Grid or List */}
      {viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredProps.map((p) => {
            const isOpen = p.status === 'open';
            return (
              <article
                key={p.id}
                className="bg-white border border-[#E2E8F0] rounded-[12px] overflow-hidden shadow-xs flex flex-col"
              >
                <div className="relative aspect-[16/9] bg-[#F1F5F9]">
                  <PropertyThumbnail prop={p} />
                  <span
                    className={`absolute top-3 left-3 px-2.5 py-0.5 rounded-[6px] text-xs font-semibold ${
                      isOpen ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#F1F5F9] text-[#475569]'
                    }`}
                  >
                    {isOpen ? 'Active' : 'Inactive'}
                  </span>
                  <span className="absolute top-3 right-3 px-2 py-0.5 rounded-[6px] bg-white/95 text-[#0F172A] text-xs font-semibold tabular-nums">
                    {p.number}
                  </span>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-[#003B95]">{p.type}</div>
                    <h3 className="font-display text-lg font-bold text-[#0F172A] leading-snug">{p.name}</h3>
                    <p className="text-xs text-[#475569] flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {p.area}, {p.city}
                      </span>
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs text-[#475569] bg-[#F8FAFC] rounded-[8px] p-2.5 tabular-nums">
                    <div>
                      <div className="text-[10px] uppercase font-bold">Rate</div>
                      <div className="font-bold text-[#0F172A]">{fmtUSD2(p.rooms[0]?.base || 50)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase font-bold">Cleaning</div>
                      <div className="font-bold text-[#0F172A]">{fmtUSD2(p.cleaningFeeUSD || 0)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase font-bold">Capacity</div>
                      <div className="font-bold text-[#0F172A] flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        {p.rooms[0]?.maxGuests || 2}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F1F5F9]">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F172A] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isOpen}
                        onChange={() => void handleToggleActive(p)}
                        className="w-4 h-4 accent-[#15803D]"
                      />
                      <span>{isOpen ? 'Active listing' : 'Inactive'}</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      {p.approvalStatus === 'suspended' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setDecisionReason('');
                            setDecisionModal({
                              kind: 'property',
                              id: p.id,
                              label: p.name,
                              action: 'reinstated',
                              prop: p,
                            });
                          }}
                          className="min-h-[32px] px-2.5 rounded-[6px] bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                        >
                          Reinstate
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setDecisionReason('');
                            setDecisionModal({
                              kind: 'property',
                              id: p.id,
                              label: p.name,
                              action: 'suspended',
                              prop: p,
                            });
                          }}
                          className="min-h-[32px] px-2.5 rounded-[6px] border border-[#C41E3A] text-[#C41E3A] text-xs font-semibold cursor-pointer"
                        >
                          Suspend
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditModal(p)}
                        className="min-h-[32px] px-3 rounded-[6px] border border-[#CBD5E1] hover:bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-[12px] overflow-x-auto shadow-xs">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase text-[#475569]">
              <tr>
                <th className="py-3 px-4">Property</th>
                <th className="py-3 px-4">Location</th>
                <th className="py-3 px-4">Capacity</th>
                <th className="py-3 px-4 text-right">Nightly Rate</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {filteredProps.map((p) => {
                const isOpen = p.status === 'open';
                return (
                  <tr key={p.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0F172A]">{p.name}</div>
                      <div className="text-xs text-[#475569] tabular-nums">
                        {p.type} · {p.number}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-[#475569]">
                      {p.area}, {p.city}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#475569] tabular-nums">
                      {p.rooms[0]?.maxGuests || 2} guests · {p.bedrooms ?? 1} bd · {p.bathrooms ?? 1} ba
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-[#0F172A] tabular-nums">
                      {fmtUSD2(p.rooms[0]?.base || 50)}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(p)}
                        className={`px-2.5 py-1 rounded-[6px] text-xs font-semibold cursor-pointer ${
                          isOpen ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#F1F5F9] text-[#475569]'
                        }`}
                      >
                        {isOpen ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openEditModal(p)}
                        className="min-h-[32px] px-3 rounded-[6px] border border-[#CBD5E1] text-xs font-semibold cursor-pointer"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

        </>
      )}

      {/* Add / Edit Property Modal */}
      <ModalSheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={form.id ? `Edit property · ${form.title}` : 'Add new ShortStay property'}
      >
        <form onSubmit={handleSaveProperty} className="space-y-4 text-sm">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-[#0F172A]">Property title *</span>
            <input
              type="text"
              required
              minLength={3}
              maxLength={80}
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="e.g. Coral Reef Villa"
              className="min-h-[42px] px-3 rounded-[8px] border border-[#CBD5E1]"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-[#0F172A]">Property type</span>
              <select
                value={form.type}
                onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as PropertyType }))}
                className="min-h-[42px] px-3 rounded-[8px] border border-[#CBD5E1] bg-white"
              >
                {(['Apartment', 'Homes', 'Hotel', 'Lodge', 'Villa'] as PropertyType[]).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-[#0F172A]">Setting / Vibe</span>
              <select
                value={form.vibe}
                onChange={(e) => setForm((f) => ({ ...f, vibe: e.target.value as Vibe }))}
                className="min-h-[42px] px-3 rounded-[8px] border border-[#CBD5E1] bg-white"
              >
                <option value="city">City stay</option>
                <option value="beach">Beachfront</option>
                <option value="safari">Safari &amp; nature</option>
                <option value="culture">Culture &amp; heritage</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-[#0F172A]">City *</span>
              <select
                value={form.city}
                onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                className="min-h-[42px] px-3 rounded-[8px] border border-[#CBD5E1] bg-white"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-[#0F172A]">Area / Neighbourhood *</span>
              <input
                type="text"
                required
                maxLength={80}
                value={form.area}
                onChange={(e) => setForm((f) => ({ ...f, area: e.target.value }))}
                placeholder="e.g. Masaki"
                className="min-h-[42px] px-3 rounded-[8px] border border-[#CBD5E1]"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-[#0F172A]">Street address</span>
            <input
              type="text"
              maxLength={200}
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              placeholder="e.g. Plot 14 Haile Selassie Rd, Masaki"
              className="min-h-[42px] px-3 rounded-[8px] border border-[#CBD5E1]"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-[#0F172A]">Description</span>
            <textarea
              maxLength={2000}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Highlight views, layout, nearby landmarks, and guest experience…"
              className="min-h-[84px] p-3 rounded-[8px] border border-[#CBD5E1]"
            />
          </label>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-[#0F172A]">Rate (USD)</span>
              <input
                type="number"
                required
                min={1}
                max={100000}
                value={form.basePriceUSD}
                onChange={(e) => setForm((f) => ({ ...f, basePriceUSD: Number(e.target.value) }))}
                className="min-h-[40px] px-2.5 rounded-[8px] border border-[#CBD5E1] tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-[#0F172A]">Cleaning</span>
              <input
                type="number"
                min={0}
                max={10000}
                value={form.cleaningFeeUSD}
                onChange={(e) => setForm((f) => ({ ...f, cleaningFeeUSD: Number(e.target.value) }))}
                className="min-h-[40px] px-2.5 rounded-[8px] border border-[#CBD5E1] tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-[#0F172A]">Max guests</span>
              <input
                type="number"
                min={1}
                max={30}
                value={form.maxGuests}
                onChange={(e) => setForm((f) => ({ ...f, maxGuests: Number(e.target.value) }))}
                className="min-h-[40px] px-2.5 rounded-[8px] border border-[#CBD5E1] tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-[#0F172A]">Bedrooms</span>
              <input
                type="number"
                min={0}
                max={50}
                value={form.bedrooms}
                onChange={(e) => setForm((f) => ({ ...f, bedrooms: Number(e.target.value) }))}
                className="min-h-[40px] px-2.5 rounded-[8px] border border-[#CBD5E1] tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-[#0F172A]">Bathrooms</span>
              <input
                type="number"
                min={1}
                max={50}
                value={form.bathrooms}
                onChange={(e) => setForm((f) => ({ ...f, bathrooms: Number(e.target.value) }))}
                className="min-h-[40px] px-2.5 rounded-[8px] border border-[#CBD5E1] tabular-nums"
              />
            </label>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-semibold text-[#0F172A]">Amenities</span>
            <div className="grid grid-cols-2 gap-1.5">
              {AMENITY_OPTIONS.map((am) => (
                <label key={am} className="flex items-center gap-2 text-xs text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.amenities.includes(am)}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        amenities: e.target.checked
                          ? [...f.amenities, am]
                          : f.amenities.filter((x) => x !== am),
                      }))
                    }
                    className="w-4 h-4 accent-[#003B95]"
                  />
                  <span>{am}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-semibold text-[#0F172A]">Image URLs (HTTPS or relative /)</span>
            <div className="flex gap-2">
              <input
                type="url"
                value={newImageUrl}
                onChange={(e) => setNewImageUrl(e.target.value)}
                placeholder="https://example.com/photo.jpg"
                className="flex-1 min-h-[38px] px-3 rounded-[8px] border border-[#CBD5E1] text-xs"
              />
              <button
                type="button"
                onClick={handleAddImageUrl}
                className="min-h-[38px] px-3 rounded-[8px] border border-[#CBD5E1] bg-[#F8FAFC] text-xs font-semibold cursor-pointer"
              >
                Add URL
              </button>
            </div>
            {form.imageUrls.length > 0 && (
              <div className="space-y-1.5">
                {form.imageUrls.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-[6px] bg-[#F8FAFC] border border-[#E2E8F0] text-xs"
                  >
                    <span className="truncate text-[#475569]">{url}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((f) => ({ ...f, imageUrls: f.imageUrls.filter((_, i) => i !== idx) }))
                      }
                      aria-label="Remove image URL"
                      className="text-[#B91C1C] cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#E2E8F0]">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F172A] cursor-pointer">
              <input
                type="checkbox"
                checked={form.status === 'open'}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.checked ? 'open' : 'closed' }))}
                className="w-4 h-4 accent-[#15803D]"
              />
              <span>Publish immediately (Active)</span>
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="min-h-[40px] px-4 rounded-[8px] border border-[#CBD5E1] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] px-5 rounded-[8px] bg-[#003B95] hover:bg-[#00296B] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
              >
                {saving ? 'Saving…' : form.id ? 'Save changes' : 'Create property'}
              </button>
            </div>
          </div>
        </form>
      </ModalSheet>

      <ModalSheet open={!!previewApp} onClose={() => setPreviewApp(null)} title={String(previewApp?.data?.name || previewApp?.hostName || 'Application details')}>
        {previewApp && (
          <div className="space-y-4 text-sm">
            <p className="text-[#475569]">
              {String(previewApp.data?.type || previewApp.kind)} · {String(previewApp.data?.street || previewApp.data?.area || '—')}, {String(previewApp.data?.city || 'Tanzania')}
            </p>
            {previewApp.photoUrls && previewApp.photoUrls.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                {previewApp.photoUrls.filter((u) => isSafeImageUrl(u)).map((u, idx) => (
                  <img
                    key={idx}
                    src={u}
                    alt={`Listing photo ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="aspect-[4/3] w-full object-cover rounded-[8px] border border-[#E2E8F0]"
                  />
                ))}
              </div>
            )}
            <div className="border border-[#E2E8F0] rounded-[10px] divide-y divide-[#F1F5F9]">
              <div className="px-3.5 py-2 flex justify-between gap-2">
                <span className="text-[#475569]">Host</span>
                <span className="font-semibold text-right">{previewApp.hostName} ({previewApp.hostType})</span>
              </div>
              <div className="px-3.5 py-2 flex justify-between gap-2">
                <span className="text-[#475569]">Contact</span>
                <span className="font-semibold text-right text-xs">
                  {previewApp.hostEmail || '—'} {previewApp.hostPhone ? `· ${previewApp.hostPhone}` : ''}
                </span>
              </div>
              <div className="px-3.5 py-2 flex justify-between gap-2">
                <span className="text-[#475569]">Nightly price</span>
                <span className="font-semibold tabular-nums">{fmtUSD2(Number(previewApp.data?.price || 60))}</span>
              </div>
              <div className="px-3.5 py-2 flex justify-between gap-2">
                <span className="text-[#475569]">Capacity</span>
                <span className="font-semibold tabular-nums">
                  {String(previewApp.data?.guests || 2)} guests · {String(previewApp.data?.bedrooms || 1)} bd
                </span>
              </div>
              {cleanBedTypes(previewApp.data?.bedTypes).length > 0 && (
                <div className="px-3.5 py-2 flex justify-between gap-2">
                  <span className="text-[#475569]">Beds</span>
                  <span className="font-semibold text-right">
                    {cleanBedTypes(previewApp.data?.bedTypes).map((line) => (
                      <span key={line} className="block">{line}</span>
                    ))}
                  </span>
                </div>
              )}
            </div>
            {previewApp.documents && previewApp.documents.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-bold uppercase text-[#475569]">Submitted documents</div>
                <div className="border border-[#E2E8F0] rounded-[10px] divide-y divide-[#F1F5F9]">
                  {previewApp.documents.map((docItem, idx) => (
                    <div key={idx} className="px-3.5 py-2 flex justify-between gap-2 text-xs">
                      <span className="text-[#475569]">{docItem.label}</span>
                      <span className="font-semibold font-mono text-[#0F172A]">{docItem.reference}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {previewApp.reviewReason && (
              <div className="p-3 rounded-[8px] bg-[#FEF3C7] text-[#92400E] text-xs">
                <b>Review reason:</b> {previewApp.reviewReason}
              </div>
            )}
            <button
              type="button"
              onClick={() => setPreviewApp(null)}
              className="w-full min-h-[40px] rounded-[8px] border border-[#CBD5E1] text-xs font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        )}
      </ModalSheet>

      <ModalSheet
        open={Boolean(decisionModal)}
        onClose={() => setDecisionModal(null)}
        title={
          decisionModal
            ? `${decisionModal.action.replace('_', ' ')} · ${decisionModal.label}`
            : 'Review decision'
        }
      >
        {decisionModal && (
          <form onSubmit={(e) => void handleConfirmDecision(e)} className="space-y-3.5">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-bold uppercase text-[#475569]">
                {decisionModal.action === 'rejected' ||
                decisionModal.action === 'changes_requested' ||
                decisionModal.action === 'suspended'
                  ? 'Reason (required) *'
                  : 'Note (optional)'}
              </span>
              <textarea
                required={
                  decisionModal.action === 'rejected' ||
                  decisionModal.action === 'changes_requested' ||
                  decisionModal.action === 'suspended'
                }
                maxLength={1000}
                value={decisionReason}
                onChange={(e) => setDecisionReason(e.target.value)}
                placeholder="Explain your decision — shown to the host and logged in Audit Log…"
                className="min-h-[96px] p-3 rounded-[8px] border border-[#CBD5E1] text-sm"
              />
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDecisionModal(null)}
                className="flex-1 min-h-[40px] rounded-[8px] border border-[#CBD5E1] text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={decisionBusy}
                className="flex-1 min-h-[40px] rounded-[8px] bg-[#003B95] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {decisionBusy ? 'Saving…' : 'Confirm & log'}
              </button>
            </div>
          </form>
        )}
      </ModalSheet>
    </div>
  );
}
