import React, { useEffect, useState } from 'react';
import {
  Building2,
  Check,
  ChevronRight,
  Clock,
  Filter,
  Gift,
  Heart,
  HelpCircle,
  Home as HomeIcon,
  Hotel,
  Key,
  Lock,
  Map as MapIcon,
  MapPin,
  Mountain,
  PawPrint,
  Share2,
  ShieldCheck,
  Star,
  Sun,
  Tag,
  Tent,
  Theater,
  Users,
  Wallet,
  Waves,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { nightsBetween, quote, reviewScore, search } from '../lib/engine';
import { formatCurrencyValue } from '../lib/currencies';
import { t } from '../lib/i18n';
import { CANONICAL_ORIGIN, cityToSlug, slugToCityLabel } from '../lib/routes';
import type { PropertyType, Vibe } from '../types/shortstay';
import { SearchBar, guestsLabel } from '../components/SearchBar';
import { PinMap, PriceMap } from '../components/GoogleMaps';
import {
  ListingCard,
  ModalSheet,
  MoneyDisplay,
  PropertyPhoto,
  SceneArtwork,
  fmtDate,
  fmtUSD2,
  scoreWord,
} from '../components/ui';

const EXPLORE_CITIES: { name: string; vibe: Vibe; palette: number }[] = [
  { name: 'Dar es Salaam', vibe: 'city', palette: 1 },
  { name: 'Zanzibar', vibe: 'beach', palette: 4 },
  { name: 'Arusha', vibe: 'safari', palette: 7 },
  { name: 'Moshi', vibe: 'safari', palette: 8 },
  { name: 'Nungwi', vibe: 'beach', palette: 6 },
];

const VIBES_LIST: { id: Vibe; label: string; Icon: React.FC<{ className?: string }> }[] = [
  { id: 'beach', label: 'Beach', Icon: Waves },
  { id: 'safari', label: 'Safari', Icon: Mountain },
  { id: 'city', label: 'City', Icon: Building2 },
  { id: 'culture', label: 'Culture', Icon: Theater },
];

const PROPERTY_TYPES: { id: PropertyType; label: string; Icon: React.FC<{ className?: string }> }[] = [
  { id: 'Apartment', label: 'Apartments', Icon: Building2 },
  { id: 'Homes', label: 'Homes', Icon: HomeIcon },
  { id: 'Hotel', label: 'Hotels & B&Bs', Icon: Hotel },
  { id: 'Lodge', label: 'Lodges', Icon: Tent },
  { id: 'Villa', label: 'Villas', Icon: Sun },
];

export function HomePage() {
  const { S, q, setQ, today, go, setAuthIntent, publicCatalogStatus } = useApp();
  const lang = S.me.lang;

  const content = S.content || {
    offers: [],
    weekend: [],
    unique: [],
  };

  const openProps = S.properties.filter((p) => p.status === 'open');
  const bestFor = (id: string) => {
    const prop = openProps.find((p) => p.id === id);
    if (!prop) return null;
    return search(S, { ...q, dest: prop.name, member: S.me.signedIn, today })[0]?.best || null;
  };

  const lovedProps = [...openProps]
    .sort((a, b) => reviewScore(b, S).avg - reviewScore(a, S).avg)
    .slice(0, 4);

  const goCity = (dest: string) => {
    setQ((prev) => ({ ...prev, dest }));
    go('search');
  };

  return (
    <div>
      {/* Hero Band matching nedapay.xyz colors */}
      <section className="bg-[#EFEAE1] text-[#000000] pt-8 pb-20 sm:pt-12 sm:pb-24 border-b border-black/15">
        <div className="max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8">
          <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#000000] tracking-tight">
            {t(lang, 'heroTitle')}
          </h1>
          <p className="text-[#000000]/75 text-base sm:text-xl mt-2.5 max-w-[58ch]">
            {t(lang, 'heroSub')}
          </p>
        </div>
      </section>

      {/* Overlapping Horizontal Search Bar */}
      <div className="max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8 -mt-12 sm:-mt-10 relative z-20">
        <SearchBar />
      </div>

      <div className="max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section 1: Offers (hidden when none are configured) */}
        {content.offers.length > 0 && (
          <section className="pt-10 pb-6">
            <h2 className="font-display text-2xl font-bold text-[#000000]">{t(lang, 'offersTitle')}</h2>
            <p className="text-sm text-[#5A6472] mt-0.5 mb-4">{t(lang, 'offersSub')}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {content.offers.map((o) => (
                <div
                  key={o.title}
                  className="bg-white rounded-[12px] border border-[#DBD6CE] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs"
                >
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-[#000000] inline-flex items-center gap-1">
                      <Tag className="w-3.5 h-3.5 text-[#369BED]" />
                      <span>Limited deal</span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-[#000000]">{o.title}</h3>
                    <p className="text-sm text-[#5A6472]">{o.text}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => goCity(o.dest)}
                    className="min-h-[40px] px-4 rounded-[6px] bg-[#369BED] hover:bg-[#228BE6] text-[#000000] font-semibold text-sm whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {o.cta}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Section 2: Choose Destination (hidden when 0 listings) */}
        {(() => {
          const seen = new Set<string>();
          const cities: { name: string; vibe: Vibe; palette: number; count: number }[] = [];
          for (const c of EXPLORE_CITIES) {
            const count = openProps.filter(
              (p) => cityToSlug(p.city) === cityToSlug(c.name) || cityToSlug(p.area) === cityToSlug(c.name)
            ).length;
            if (count > 0) {
              seen.add(cityToSlug(c.name));
              cities.push({ ...c, count });
            }
          }
          for (const p of openProps) {
            const slug = cityToSlug(p.city);
            if (slug && !seen.has(slug)) {
              seen.add(slug);
              cities.push({
                name: p.city,
                vibe: p.vibe,
                palette: p.palette,
                count: openProps.filter((x) => cityToSlug(x.city) === slug).length,
              });
            }
          }
          if (cities.length === 0) return null;
          return (
            <section className="py-6">
              <h2 className="font-display text-2xl font-bold text-[#000000]">Choose destination</h2>
              <p className="text-sm text-[#5A6472] mt-0.5 mb-4">{t(lang, 'exploreSub')}</p>
              <div className="flex flex-row gap-4 overflow-x-auto pb-2 lg:grid lg:grid-cols-5 lg:overflow-visible">
                {cities.map((c) => (
                  <a
                    key={c.name}
                    href={`/destinations/${cityToSlug(c.name)}`}
                    className="group relative min-w-[200px] lg:min-w-0 aspect-[4/3] rounded-[12px] overflow-hidden text-left shadow-xs shrink-0 block"
                  >
                    <SceneArtwork vibe={c.vibe} palette={c.palette} variant={2} />
                    <div className="absolute inset-x-0 bottom-0 p-3.5 bg-gradient-to-t from-[#000000]/85 via-[#000000]/40 to-transparent text-white">
                      <h3 className="font-display text-lg font-bold text-white">{c.name}</h3>
                      <span className="text-xs text-white/90 tabular-nums">
                        {c.count} propert{c.count === 1 ? 'y' : 'ies'}
                      </span>
                    </div>
                  </a>
                ))}
              </div>
            </section>
          );
        })()}

        {/* Section 3: Browse by property type (hidden when 0 listings) */}
        {(() => {
          const activeTypes = PROPERTY_TYPES.map((item) => ({
            ...item,
            count: openProps.filter((p) => p.type === item.id).length,
          })).filter((item) => item.count > 0);
          if (activeTypes.length === 0) return null;
          return (
            <section className="py-6">
              <h2 className="font-display text-2xl font-bold text-[#000000] mb-4">{t(lang, 'browseType')}</h2>
              <div className="flex flex-row gap-4 overflow-x-auto pb-2 lg:grid lg:grid-cols-5 lg:overflow-visible">
                {activeTypes.map(({ id, label, Icon, count }) => (
                  <a
                    key={id}
                    href={`/search?type=${encodeURIComponent(id)}`}
                    className="min-w-[180px] lg:min-w-0 bg-white border border-[#DBD6CE] rounded-[12px] p-4 text-left hover:border-[#369BED] hover:shadow-sm transition-all flex items-center gap-3 shrink-0"
                  >
                    <span className="w-10 h-10 rounded-[8px] bg-[#E6F3FD] text-[#369BED] grid place-items-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </span>
                    <div>
                      <div className="font-display font-semibold text-sm text-[#000000]">{label}</div>
                      <div className="text-xs text-[#5A6472] tabular-nums">
                        {count} stay{count === 1 ? '' : 's'}
                      </div>
                    </div>
                  </a>
                ))}
              </div>
            </section>
          );
        })()}

        {/* Section 4: Homes guests love */}
        <section className="py-6">
          <h2 className="font-display text-2xl font-bold text-[#000000] mb-4">{t(lang, 'homesLoved')}</h2>
          {lovedProps.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {lovedProps.map((p) => (
                <ListingCard key={p.id} p={p} S={S} best={bestFor(p.id)} />
              ))}
            </div>
          ) : publicCatalogStatus === 'loaded' ? (
            <div className="bg-white rounded-[12px] border border-[#DBD6CE] p-6 text-sm text-[#5A6472]">
              No stays are currently open for booking. Approved listings will appear here once published.
            </div>
          ) : (
            <div className="bg-white rounded-[12px] border border-[#DBD6CE] p-6 text-sm text-[#5A6472]">
              Loading available stays…
            </div>
          )}
        </section>

        {/* Section 5: Simple Sign in / Rewards Banner */}
        <section className="py-6">
          <div className="rounded-[12px] border border-[#DBD6CE] bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
            <div className="space-y-1">
              <h2 className="font-display text-xl font-bold text-[#000000]">
                {S.me.signedIn ? t(lang, 'rewardsSignedIn') : 'Travel more, spend less'}
              </h2>
              <p className="text-sm text-[#5A6472] max-w-[60ch]">
                {S.me.signedIn
                  ? `Signed-in guests save ${S.config.memberPct}% at participating stays. It’s already applied to your prices.`
                  : `Sign in and save ${S.config.memberPct}% or more with ShortStay member prices across Tanzania.`}
              </p>
            </div>
            {S.me.signedIn ? (
              <a
                href="/trips"
                className="min-h-[40px] px-5 rounded-[6px] bg-[#369BED] hover:bg-[#228BE6] text-[#000000] font-semibold text-sm inline-flex items-center justify-center whitespace-nowrap shrink-0"
              >
                {t(lang, 'myTrips')}
              </a>
            ) : (
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setAuthIntent(null);
                    go('signin');
                  }}
                  className="min-h-[40px] px-5 rounded-[6px] bg-[#369BED] hover:bg-[#228BE6] text-[#000000] font-semibold text-sm cursor-pointer"
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthIntent(null);
                    go('register');
                  }}
                  className="min-h-[40px] px-5 rounded-[6px] border border-[#000000] text-[#000000] hover:bg-[#000000] hover:text-[#EFEAE1] font-semibold text-sm cursor-pointer"
                >
                  Register
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export function SearchPage({ cityParam }: { cityParam?: string } = {}) {
  const { S, q, setQ, today, go, publicCatalogStatus, isDestinationConfirmedMissing } = useApp();
  const [budget, setBudget] = useState(400);
  const [freeCancel, setFreeCancel] = useState(false);
  const [breakfast, setBreakfast] = useState(false);
  const [wifi, setWifi] = useState(false);
  const [parking, setParking] = useState(false);
  const [pool, setPool] = useState(false);
  const [types, setTypes] = useState<PropertyType[]>(() => {
    const params = new URLSearchParams(window.location.search);
    const typeFromUrl = params.get('type') as PropertyType | null;
    if (typeFromUrl && PROPERTY_TYPES.some((t) => t.id === typeFromUrl)) {
      return [typeFromUrl];
    }
    const pre = window.sessionStorage.getItem('ss-type-filter') as PropertyType | null;
    if (pre) {
      window.sessionStorage.removeItem('ss-type-filter');
      return [pre];
    }
    return [];
  });
  const [minScore, setMinScore] = useState(0);
  const [sort, setSort] = useState<'rec' | 'low' | 'score'>('rec');
  const [mapMode, setMapMode] = useState(false);
  const [mapPick, setMapPick] = useState<string | null>(null);
  const [refineOpen, setRefineOpen] = useState(false);

  const openProps = S.properties.filter((p) => p.status === 'open');
  const knownCities = Array.from(new Set(openProps.map((p) => p.city)));
  const resolvedCity = cityParam ? slugToCityLabel(cityParam, knownCities) : '';

  useEffect(() => {
    if (resolvedCity) {
      setQ((prev) => (prev.dest === resolvedCity ? prev : { ...prev, dest: resolvedCity }));
    }
  }, [resolvedCity, setQ]);

  const hasFac = (p: (typeof S.properties)[number], word: string) =>
    Object.values(p.facilities)
      .flat()
      .some((x) => x.toLowerCase().includes(word));

  let rows = search(S, { ...q, member: S.me.signedIn, today });
  if (q.entire) rows = rows.filter((r) => r.p.type !== 'Hotel');
  rows = rows.filter(
    (r) =>
      (!r.best || r.best.subtotalUSD / r.best.nights <= budget) &&
      (!freeCancel || r.p.ratePlans.some((x) => x.type === 'standard')) &&
      (!breakfast || r.p.ratePlans.some((x) => /breakfast/i.test(x.meals))) &&
      (!wifi || hasFac(r.p, 'wifi')) &&
      (!parking || hasFac(r.p, 'parking')) &&
      (!pool || hasFac(r.p, 'pool')) &&
      (!types.length || types.includes(r.p.type)) &&
      reviewScore(r.p, S).avg >= minScore
  );

  rows.sort((a, b) => {
    if (sort === 'low') return (a.best?.subtotalUSD ?? 1e9) - (b.best?.subtotalUSD ?? 1e9);
    if (sort === 'score') return reviewScore(b.p, S).avg - reviewScore(a.p, S).avg;
    const ra = reviewScore(a.p, S);
    const rb = reviewScore(b.p, S);
    return Number(b.available) - Number(a.available) || rb.avg * Math.log(2 + rb.n) - ra.avg * Math.log(2 + ra.n);
  });

  const nights = q.checkOut > q.checkIn ? nightsBetween(q.checkIn, q.checkOut).length : 0;

  const clearFilters = () => {
    setBudget(400);
    setFreeCancel(false);
    setBreakfast(false);
    setWifi(false);
    setParking(false);
    setPool(false);
    setTypes([]);
    setMinScore(0);
  };

  const filterBody = (
    <div className="space-y-5">
      <div>
        <div className="text-xs font-bold uppercase tracking-wider text-[#5A6472] mb-2">Your budget (per night)</div>
        <input
          type="range"
          min={30}
          max={400}
          step={10}
          value={budget}
          onChange={(e) => setBudget(Number(e.target.value))}
          aria-label="Budget per night"
          className="w-full accent-[#369BED]"
        />
        <div className="flex items-center justify-between text-sm mt-1">
          <span>
            Up to <b className="tabular-nums">{formatCurrencyValue(budget, S.me.currency, S.config.fx)}</b>
          </span>
          <span className="text-[#15803D] font-semibold tabular-nums">~ {formatCurrencyValue(budget, 'TZS', S.config.fx)}</span>
        </div>
      </div>

      <div>
        <div className="text-xs font-bold uppercase tracking-wider text-[#5A6472] mb-2">Popular filters</div>
        <div className="space-y-2">
          {[
            ['Free cancellation', freeCancel, setFreeCancel] as const,
            ['Breakfast included', breakfast, setBreakfast] as const,
            ['Free WiFi', wifi, setWifi] as const,
            ['Parking', parking, setParking] as const,
            ['Swimming pool', pool, setPool] as const,
          ].map(([label, checked, setter]) => (
            <label key={label} className="flex items-center gap-2.5 min-h-[34px] text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => setter(e.target.checked)}
                className="w-4 h-4 accent-[#369BED]"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </div>

      {(() => {
        const visibleTypes = PROPERTY_TYPES.filter(
          ({ id }) => types.includes(id) || openProps.some((p) => p.type === id)
        );
        if (visibleTypes.length === 0) return null;
        return (
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#5A6472] mb-2">Property type</div>
            <div className="space-y-2">
              {visibleTypes.map(({ id }) => (
                <label key={id} className="flex items-center gap-2.5 min-h-[34px] text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={types.includes(id)}
                    onChange={(e) =>
                      setTypes((prev) => (e.target.checked ? [...prev, id] : prev.filter((x) => x !== id)))
                    }
                    className="w-4 h-4 accent-[#369BED]"
                  />
                  <span>{id}</span>
                </label>
              ))}
            </div>
          </div>
        );
      })()}

      <div>
        <div className="text-xs font-bold uppercase tracking-wider text-[#5A6472] mb-2">Review score</div>
        <div className="flex flex-wrap gap-2">
          {[
            [0, 'Any'],
            [8, '8+ Very good'],
            [9, '9+ Superb'],
          ].map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setMinScore(Number(val))}
              className={`min-h-[36px] px-3 rounded-full text-xs font-semibold cursor-pointer ${
                minScore === val ? 'bg-[#369BED] text-[#000000]' : 'bg-[#EFEAE1] text-[#000000]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  // Map coordinate helpers
  const pts = rows.map((r) => r.p);
  const W = 800;
  const H = 500;
  const lats = pts.map((p) => p.lat);
  const lngs = pts.map((p) => p.lng);
  let [x0, x1, y0, y1] = pts.length
    ? [Math.min(...lngs), Math.max(...lngs), Math.min(...lats), Math.max(...lats)]
    : [29.3, 40.5, -11.8, -1];
  const padX = Math.max(0.15, (x1 - x0) * 0.25);
  const padY = Math.max(0.15, (y1 - y0) * 0.25);
  x0 -= padX;
  x1 += padX;
  y0 -= padY;
  y1 += padY;
  const scale = Math.min(W / (x1 - x0), H / (y1 - y0));
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const mapX = (lng: number) => W / 2 + (lng - cx) * scale;
  const mapY = (lat: number) => H / 2 - (lat - cy) * scale;
  const pinLabel = (best: (typeof rows)[number]['best']) =>
    best ? formatCurrencyValue(best.subtotalUSD / best.nights, S.me.currency, S.config.fx) : 'Full';
  const picked = rows.find((r) => r.p.id === mapPick);
  const pickedScore = picked ? reviewScore(picked.p, S) : null;

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <SearchBar compact />

      <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-6 mt-6 items-start">
        <aside className="hidden lg:block sticky top-20 bg-white border border-[#DBD6CE] rounded-[24px] p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-lg font-semibold">Filter by</h3>
            <button type="button" onClick={clearFilters} className="text-sm font-semibold text-[#1B6EB5] hover:text-[#000000] cursor-pointer">
              Clear
            </button>
          </div>
          {filterBody}
        </aside>

        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              {resolvedCity ? (
                <h1 className="font-display text-2xl font-bold text-[#000000]">
                  {resolvedCity}: {rows.length} propert{rows.length === 1 ? 'y' : 'ies'} found
                </h1>
              ) : (
                <h1 className="font-display text-2xl font-bold text-[#000000]">
                  {q.dest || 'Tanzania'}: {rows.length} propert{rows.length === 1 ? 'y' : 'ies'} found
                </h1>
              )}
              <p className="text-sm text-[#5A6472]">
                {fmtDate(q.checkIn)} – {fmtDate(q.checkOut)} · {nights} night{nights === 1 ? '' : 's'} ·{' '}
                {guestsLabel(q.adults, q.children.length, q.rooms)}
                {q.work ? ' · Work trip' : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setRefineOpen(true)}
                className="lg:hidden min-h-[40px] px-4 rounded-full border border-[#DBD6CE] bg-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Filter className="w-4 h-4" />
                Refine search
              </button>
              <label className="inline-flex items-center gap-2 text-sm">
                <span className="text-[#5A6472]">Sort</span>
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as 'rec' | 'low' | 'score')}
                  className="min-h-[40px] px-3 rounded-full border border-[#DBD6CE] bg-white text-sm font-semibold"
                >
                  <option value="rec">Recommended</option>
                  <option value="low">Price (lowest first)</option>
                  <option value="score">Review score</option>
                </select>
              </label>
              <button
                type="button"
                onClick={() => setMapMode((m) => !m)}
                className={`min-h-[40px] px-4 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  mapMode ? 'bg-[#000000] text-[#EFEAE1]' : 'bg-[#E6F3FD] text-[#000000]'
                }`}
              >
                <MapIcon className="w-4 h-4" />
                {mapMode ? 'Show list' : 'Show on map'}
              </button>
            </div>
          </div>

          <p className="text-xs text-[#5A6472] flex items-center gap-1.5">
            <HelpCircle className="w-3.5 h-3.5 shrink-0" />
            <span>
              “Recommended” ranks by availability for your dates, then review score weighted by review count. No paid
              boosts in the pilot; any future boost carries an “Ad” label.
            </span>
          </p>

          {mapMode ? (
            <div className="space-y-2">
              <div className="relative rounded-[24px] border border-[#DBD6CE] overflow-hidden bg-[#CFE8F3] h-[460px] lg:h-[600px]">
                <PriceMap
                  pins={rows.map((r) => ({
                    id: r.p.id,
                    lat: r.p.lat,
                    lng: r.p.lng,
                    label: pinLabel(r.best),
                    title: r.p.name,
                    available: !!r.best,
                  }))}
                  selectedId={mapPick}
                  onSelect={setMapPick}
                  fallback={
                      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full" role="img" aria-label="Map of search results">
                        <rect width={W} height={H} fill="#CFE8F3" />
                        <polygon
                          points={[
                            [30.5, -1],
                            [33.9, -1],
                            [37.6, -3],
                            [39.2, -4.7],
                            [38.8, -6],
                            [39.3, -6.8],
                            [39.5, -8],
                            [39.4, -9.3],
                            [40.4, -10.4],
                            [37.5, -11.6],
                            [35, -11.5],
                            [34.6, -9.6],
                            [33, -9.4],
                            [32.9, -8.9],
                            [31, -8.6],
                            [30.5, -7.8],
                            [29.6, -6],
                            [29.4, -4.4],
                            [30.7, -3.4],
                            [30.5, -2.4],
                          ]
                            .map(([x, y]) => `${mapX(x).toFixed(1)},${mapY(y).toFixed(1)}`)
                            .join(' ')}
                          fill="#F3EFE4"
                          stroke="#94A3B8"
                        />
                        <polygon
                          points={[
                            [39.2, -5.72],
                            [39.38, -5.85],
                            [39.55, -6.3],
                            [39.5, -6.45],
                            [39.3, -6.3],
                            [39.18, -6.05],
                          ]
                            .map(([x, y]) => `${mapX(x).toFixed(1)},${mapY(y).toFixed(1)}`)
                            .join(' ')}
                          fill="#F3EFE4"
                          stroke="#94A3B8"
                        />
                        {rows.map((r) => {
                          const x = mapX(r.p.lng);
                          const y = mapY(r.p.lat);
                          const label = r.best
                            ? formatCurrencyValue(r.best.subtotalUSD / r.best.nights, S.me.currency, S.config.fx)
                            : 'Full';
                          const bw = label.length * 8 + 20;
                          return (
                            <g
                              key={r.p.id}
                              onClick={() => go(`stay-${r.p.id}`)}
                              className="cursor-pointer"
                              role="link"
                              tabIndex={0}
                            >
                              <rect
                                x={x - bw / 2}
                                y={y - 34}
                                width={bw}
                                height={26}
                                rx={13}
                                fill={r.best ? '#000000' : '#94A3B8'}
                              />
                              <path d={`M${x - 5} ${y - 9}l5 7 5-7`} fill={r.best ? '#000000' : '#94A3B8'} />
                              <text
                                x={x}
                                y={y - 16}
                                fill="#fff"
                                textAnchor="middle"
                                fontFamily="Outfit"
                                fontWeight="700"
                                fontSize="13"
                              >
                                {label}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                  }
                />
                {picked && pickedScore && (
                  <div className="absolute left-3 right-3 bottom-8 sm:right-auto sm:w-[340px] bg-white rounded-[16px] shadow-lg p-3 flex gap-3">
                    <a
                      href={`/stays/${encodeURIComponent(picked.p.id)}`}
                      className="block relative w-24 h-24 shrink-0 rounded-[12px] overflow-hidden bg-[#EFEAE1]"
                    >
                      <PropertyPhoto
                        src={picked.p.imageUrls?.[0]}
                        alt={picked.p.name}
                        vibe={picked.p.vibe}
                        palette={picked.p.palette}
                        variant={0}
                      />
                    </a>
                    <div className="min-w-0 flex-1 space-y-1 pr-6">
                      <a href={`/stays/${encodeURIComponent(picked.p.id)}`} className="block font-display font-semibold leading-tight hover:underline">
                        {picked.p.name}
                      </a>
                      <div className="text-xs text-[#5A6472]">
                        {picked.p.area}, {picked.p.city}
                      </div>
                      <div className="text-xs font-semibold">
                        {pickedScore.n ? `${pickedScore.avg.toFixed(1)} · ${pickedScore.n} reviews` : 'New'}
                      </div>
                      <div className="text-sm font-bold">
                        {picked.best ? `${pinLabel(picked.best)} / night` : 'Sold out for your dates'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMapPick(null)}
                      aria-label="Close"
                      className="absolute right-1 top-1 p-2 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : rows.length > 0 ? (
            <div className="space-y-4">
              {rows.map(({ p, best }) => {
                const rs = reviewScore(p, S);
                const deal = best?.steps.find((s) => s.label === 'Launch deal' || s.label === 'Member price');
                const plan = best?.plan;
                return (
                  <article
                    key={p.id}
                    className="bg-white border border-[#DBD6CE] rounded-[24px] p-3.5 grid grid-cols-1 md:grid-cols-[240px_minmax(0,1fr)_auto] gap-4 items-stretch shadow-xs"
                  >
                    <a
                      href={`/stays/${encodeURIComponent(p.id)}`}
                      className="block relative aspect-[4/3] rounded-[16px] overflow-hidden bg-[#EFEAE1]"
                    >
                      <PropertyPhoto
                        src={p.imageUrls?.[0]}
                        alt={p.name}
                        vibe={p.vibe}
                        palette={p.palette}
                        variant={0}
                      />
                      <span className="absolute left-3 top-3 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#000000] text-[#EFEAE1]">
                        {p.type}
                      </span>
                    </a>

                    <div className="flex flex-col justify-between py-1 space-y-2">
                      <div>
                        <a href={`/stays/${encodeURIComponent(p.id)}`} className="inline-flex items-center gap-2 hover:underline">
                          <h3 className="font-display text-xl font-semibold text-[#000000]">{p.name}</h3>
                          <span className="inline-flex text-[#369BED]">
                            {Array.from({ length: p.quality }).map((_, i) => (
                              <Star key={i} className="w-3.5 h-3.5 fill-[#369BED]" />
                            ))}
                          </span>
                        </a>
                        <div className="text-sm text-[#5A6472] flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <MapPin className="w-3.5 h-3.5 text-[#369BED]" />
                          <span className="font-medium text-[#000000]">
                            {p.area}, {p.city}
                          </span>
                          <span>·</span>
                          <span className="tabular-nums">{p.number}</span>
                        </div>
                      </div>

                      {best && (
                        <div className="text-sm">
                          <div className="font-semibold text-[#000000]">{best.room.name}</div>
                          <div className="text-xs text-[#5A6472]">{best.room.beds.join(' · ')}</div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-[#15803D]">
                        {plan?.type === 'standard' && (
                          <span className="inline-flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" />
                            Free cancellation
                          </span>
                        )}
                        {plan && /breakfast/i.test(plan.meals) && (
                          <span className="inline-flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" />
                            Breakfast included
                          </span>
                        )}
                        {p.highlights.slice(0, 1).map((h) => (
                          <span key={h} className="text-[#5A6472]">
                            · {h}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex md:flex-col justify-between items-end text-right gap-3 min-w-[180px] py-1">
                      <div className="flex items-center gap-2">
                        <div className="text-xs">
                          <div className="font-bold text-[#000000]">{rs.n ? scoreWord(rs.avg) : 'New'}</div>
                          <div className="text-[#5A6472]">{rs.n} reviews</div>
                        </div>
                        {rs.n > 0 && (
                          <span className="inline-flex items-center justify-center min-w-[38px] h-8 px-2 rounded-t-[10px] rounded-br-[10px] rounded-bl-[2px] bg-[#000000] text-[#EFEAE1] font-display font-bold text-sm tabular-nums">
                            {rs.avg.toFixed(1)}
                          </span>
                        )}
                      </div>

                      {best ? (
                        <div className="space-y-1">
                          {deal && (
                            <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#E6F3FD] text-[#000000] text-xs font-bold">
                              {deal.label} −{deal.pct}%
                            </span>
                          )}
                          <div className="text-xs text-[#5A6472]">
                            {best.nights} nights, {best.adults + best.children.length} guests
                          </div>
                          <MoneyDisplay
                            amount={best.subtotal}
                            cur={best.currency}
                            S={S}
                            strike={deal ? best.wasTotal : 0}
                          />
                          <div className="text-xs text-[#5A6472]">+ city tax {fmtUSD2(best.cityTaxUSD)}</div>
                          <a
                            href={`/stays/${encodeURIComponent(p.id)}`}
                            className="mt-2 min-h-[38px] px-4 rounded-full bg-[#369BED] hover:bg-[#228BE6] text-[#000000] text-sm font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            See availability
                            <ChevronRight className="w-4 h-4" />
                          </a>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="text-xs font-semibold text-[#B91C1C]">Sold out or closed for your dates</div>
                          <a
                            href={`/stays/${encodeURIComponent(p.id)}`}
                            className="min-h-[36px] px-4 rounded-full border border-[#DBD6CE] text-sm font-semibold inline-flex items-center"
                          >
                            View
                          </a>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : cityParam && !isDestinationConfirmedMissing(cityParam) ? (
            <div className="bg-white border border-[#DBD6CE] rounded-[24px] p-12 text-center space-y-3">
              <h3 className="font-display text-xl font-semibold">Loading stays…</h3>
              <p className="text-sm text-[#5A6472]">Checking available properties in {resolvedCity || 'this destination'}.</p>
            </div>
          ) : publicCatalogStatus !== 'loaded' && budget === 400 && !freeCancel && !breakfast && !wifi && !parking && !pool && !types.length && !minScore ? (
            <div className="bg-white border border-[#DBD6CE] rounded-[24px] p-12 text-center space-y-3">
              <h3 className="font-display text-xl font-semibold">Loading stays…</h3>
              <p className="text-sm text-[#5A6472]">Checking available properties right now.</p>
            </div>
          ) : (
            <div className="bg-white border border-[#DBD6CE] rounded-[24px] p-12 text-center space-y-3">
              <h3 className="font-display text-xl font-semibold">No stays match</h3>
              <p className="text-sm text-[#5A6472]">Try other dates, fewer filters, or a nearby destination.</p>
              <button
                type="button"
                onClick={clearFilters}
                className="min-h-[42px] px-5 rounded-full bg-[#369BED] hover:bg-[#228BE6] text-[#000000] font-semibold text-sm cursor-pointer"
              >
                Clear filters
              </button>
            </div>
          )}
        </section>
      </div>

      <ModalSheet open={refineOpen} onClose={() => setRefineOpen(false)} title="Refine search">
        {filterBody}
        <button
          type="button"
          onClick={() => setRefineOpen(false)}
          className="mt-5 w-full min-h-[44px] rounded-full bg-[#369BED] hover:bg-[#228BE6] text-[#000000] font-semibold cursor-pointer"
        >
          Show {rows.length} results
        </button>
      </ModalSheet>
    </div>
  );
}

function PinMapBox({ lat, lng, title }: { lat: number; lng: number; title: string }) {
  return (
    <div className="h-[320px] rounded-[20px] border border-[#DBD6CE] overflow-hidden bg-[#E6F3FD]">
      <PinMap
        lat={lat}
        lng={lng}
        title={title}
        fallback={
          <div className="h-full flex items-center justify-center text-sm text-[#5A6472]">Map unavailable right now</div>
        }
      />
    </div>
  );
}

export function PropertyPage({ id }: { id: string }) {
  const {
    S,
    q,
    setQ,
    today,
    setCo,
    go,
    updateState,
    toast,
    setGuestModalOpen,
    isPropertyConfirmedMissing,
  } = useApp();
  const p = S.properties.find((x) => x.id === id);

  const [selectedRoom, setSelectedRoom] = useState<string>(() => p?.rooms[0]?.id || '');
  const [selectedPlan, setSelectedPlan] = useState<string>(() => p?.ratePlans[0]?.id || '');
  const [galleryOpen, setGalleryOpen] = useState(false);

  if (!p) {
    if (isPropertyConfirmedMissing(id)) {
      return (
        <div className="max-w-[1280px] mx-auto px-4 py-12">
          <div className="bg-white border border-[#DBD6CE] rounded-[24px] p-12 text-center space-y-3">
            <h1 className="font-display text-2xl font-bold">Listing not found</h1>
            <a href="/search" className="inline-block px-5 py-2.5 rounded-full bg-[#369BED] hover:bg-[#228BE6] text-[#000000] font-semibold">
              Back to search
            </a>
          </div>
        </div>
      );
    }

    return (
      <div className="max-w-[1280px] mx-auto px-4 py-12">
        <div className="bg-white border border-[#DBD6CE] rounded-[24px] p-12 text-center space-y-3">
          <h1 className="font-display text-2xl font-bold">Loading listing details…</h1>
          <p className="text-sm text-[#5A6472]">
            Please wait a moment while we load the latest availability and details.
          </p>
          <a href="/search" className="inline-block px-5 py-2.5 rounded-full border border-[#DBD6CE] text-[#000000] font-semibold text-sm">
            Browse stays
          </a>
        </div>
      </div>
    );
  }

  const rs = reviewScore(p, S);
  const reviews = S.reviews.filter((r) => r.propertyId === p.id);
  const saved = S.wishlist.includes(p.id);

  const rows = p.rooms.flatMap((r) =>
    p.ratePlans.map((pl) => ({
      r,
      pl,
      qt: quote(S, {
        propertyId: p.id,
        roomTypeId: r.id,
        ratePlanId: pl.id,
        checkIn: q.checkIn,
        checkOut: q.checkOut,
        adults: Math.min(q.adults, r.maxAdults),
        children: q.children,
        rooms: 1,
        member: S.me.signedIn,
        now: today,
      }),
    }))
  );

  const cur = rows.find((x) => x.r.id === selectedRoom && x.pl.id === selectedPlan) || rows[0];
  const cats = reviews.length
    ? Object.keys(reviews[0].cats).map((k) => [
        k,
        reviews.reduce((s, r) => s + r.cats[k], 0) / reviews.length,
      ] as const)
    : [];

  const freeTxt = (qt: NonNullable<typeof cur>['qt']) =>
    qt.plan.type === 'nonref'
      ? 'Non-refundable · full price on any cancellation'
      : `Free cancellation until ${fmtDate(qt.freeUntil)}`;

  const startCheckout = () => {
    if (!cur || !cur.qt.ok) return;
    setCo({
      propertyId: p.id,
      roomTypeId: cur.r.id,
      ratePlanId: cur.pl.id,
      checkIn: q.checkIn,
      checkOut: q.checkOut,
      adults: q.adults,
      children: [...q.children],
      rooms: 1,
      pass: 'night',
      step: 0,
      guest: {},
      extras: {},
    });
    go('checkout');
  };

  const toggleSave = () => {
    updateState((d) => {
      const idx = d.wishlist.indexOf(p.id);
      if (idx >= 0) d.wishlist.splice(idx, 1);
      else d.wishlist.push(p.id);
    });
    toast(saved ? 'Removed from saved' : 'Saved to your list');
  };

  const copyShare = async () => {
    const shareUrl = `${CANONICAL_ORIGIN}/stays/${encodeURIComponent(p.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast('Link copied — share it on WhatsApp');
    } catch {
      toast(shareUrl);
    }
  };

  const scrollToSection = (secId: string) => {
    document.getElementById(secId)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24 lg:pb-12">
      <SearchBar compact />

      <section id="overview" className="pt-6 pb-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="px-2.5 py-0.5 rounded-full bg-[#000000] text-[#EFEAE1]">{p.type}</span>
              <span className="inline-flex text-[#369BED]">
                {Array.from({ length: p.quality }).map((_, i) => (
                  <Star key={i} className="w-3.5 h-3.5 fill-[#369BED]" />
                ))}
              </span>
              <span className="text-[#5A6472]">Quality rating {p.quality} of 5</span>
              <span className={p.status === 'open' ? 'text-[#15803D]' : 'text-[#5A6472]'}>
                · {p.status === 'open' ? 'Open · Bookable' : p.status}
              </span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#000000]">{p.name}</h1>
            <div className="text-sm text-[#5A6472] flex flex-wrap items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#369BED]" />
              <span className="text-[#000000]">{p.address}</span>
              <span>·</span>
              <span className="tabular-nums">Property no. {p.number}</span>
              <span>·</span>
              <button
                type="button"
                onClick={() => scrollToSection('reviews')}
                className="text-[#1B6EB5] hover:text-[#000000] font-semibold cursor-pointer hover:underline"
              >
                Show coordinates
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-2 mr-1">
              <div className="text-right text-xs">
                <div className="font-bold text-[#000000]">{rs.n ? scoreWord(rs.avg) : 'New'}</div>
                <div className="text-[#5A6472]">{rs.n} reviews</div>
              </div>
              {rs.n > 0 && (
                <span className="inline-flex items-center justify-center min-w-[40px] h-9 px-2 rounded-t-[10px] rounded-br-[10px] rounded-bl-[2px] bg-[#000000] text-[#EFEAE1] font-display font-bold tabular-nums">
                  {rs.avg.toFixed(1)}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={toggleSave}
              className="min-h-[40px] px-4 rounded-full border border-[#DBD6CE] bg-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#EFEAE1]"
            >
              <Heart className="w-4 h-4" fill={saved ? '#369BED' : 'none'} color={saved ? '#369BED' : 'currentColor'} />
              {saved ? 'Saved' : 'Save'}
            </button>
            <button
              type="button"
              onClick={copyShare}
              className="min-h-[40px] px-4 rounded-full border border-[#DBD6CE] bg-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#EFEAE1]"
            >
              <Share2 className="w-4 h-4" />
              Share
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 lg:grid-rows-2 gap-2 mt-4 h-[280px] sm:h-[380px] lg:h-[440px]">
          <div className="col-span-2 lg:row-span-2 relative rounded-[16px] overflow-hidden bg-[#EFEAE1]">
            <PropertyPhoto
              src={p.imageUrls?.[0]}
              alt={`${p.name} – photo 1`}
              vibe={p.vibe}
              palette={p.palette}
              variant={0}
            />
          </div>
          {[1, 2, 3].map((v) => (
            <div key={v} className="hidden lg:block relative rounded-[16px] overflow-hidden bg-[#EFEAE1]">
              <PropertyPhoto
                src={p.imageUrls?.[v]}
                alt={`${p.name} – photo ${v + 1}`}
                vibe={p.vibe}
                palette={p.palette}
                variant={v}
              />
            </div>
          ))}
          <button
            type="button"
            onClick={() => setGalleryOpen(true)}
            className="col-span-2 lg:col-span-1 relative rounded-[16px] overflow-hidden bg-[#EFEAE1] cursor-pointer group"
          >
            <PropertyPhoto
              src={p.imageUrls?.[4]}
              alt={`${p.name} – photo 5`}
              vibe={p.vibe}
              palette={p.palette}
              variant={4}
            />
            <span className="absolute inset-0 bg-[#000000]/45 group-hover:bg-[#000000]/55 transition-colors grid place-items-center text-white font-display font-bold text-base">
              + all photos
            </span>
          </button>
        </div>
      </section>

      <nav
        aria-label="Property sections"
        className="sticky top-16 z-20 bg-[#EFEAE1]/95 backdrop-blur border-b border-black/15 flex items-center gap-2 overflow-x-auto"
      >
        {[
          ['overview', 'Overview'],
          ['rooms', 'Rooms & prices'],
          ['facilities', 'Facilities'],
          ['rules', 'House rules'],
          ['reviews', 'Reviews'],
        ].map(([secId, label]) => (
          <button
            key={secId}
            type="button"
            onClick={() => scrollToSection(secId)}
            className="py-3.5 px-3 text-sm font-semibold text-[#5A6472] hover:text-[#000000] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {label}
          </button>
        ))}
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-8 mt-6 items-start">
        <div className="space-y-8">
          <div className="flex flex-wrap gap-3 text-sm font-medium text-[#15803D]">
            {p.highlights.map((h) => (
              <span key={h} className="inline-flex items-center gap-1.5">
                <Check className="w-4 h-4" />
                {h}
              </span>
            ))}
          </div>

          <div className="space-y-2">
            <h2 className="font-display text-2xl font-bold text-[#000000]">About this property</h2>
            <p className="text-[#000000] leading-relaxed">{p.about}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-[#DBD6CE] rounded-[20px] p-4 space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[#5A6472]">The neighbourhood</div>
              <p className="text-sm text-[#000000]">{p.neighbourhood}</p>
            </div>
            <div className="bg-white border border-[#DBD6CE] rounded-[20px] p-4 space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[#5A6472]">The host</div>
              <p className="text-sm text-[#000000]">{p.host}</p>
              <p className="text-xs text-[#5A6472]">
                Open since {p.openSince} · Built {p.built} · Host {p.hostOnSite ? 'lives on site' : 'lives off site'} ·
                Speaks {p.languages.join(', ')}
              </p>
            </div>
          </div>

          <section id="rooms" className="space-y-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#000000]">Availability</h2>
              <p className="text-sm text-[#5A6472]">
                Prices for {fmtDate(q.checkIn)} – {fmtDate(q.checkOut)}, {guestsLabel(q.adults, q.children.length, q.rooms)}.
                Taxes and charges included except city tax.
              </p>
            </div>

            <div className="bg-white border border-[#DBD6CE] rounded-[24px] overflow-x-auto shadow-xs">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[#DBD6CE] text-left text-[11px] font-bold uppercase tracking-wider text-[#5A6472]">
                    <th className="p-3.5">Unit type</th>
                    <th className="p-3.5">Sleeps</th>
                    <th className="p-3.5 text-right">Price for {cur?.qt.nights || 1} nights</th>
                    <th className="p-3.5">Your choices</th>
                    <th className="p-3.5">Select</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ r, pl, qt }) => {
                    const isOn = cur?.r.id === r.id && cur?.pl.id === pl.id;
                    return (
                      <tr
                        key={`${r.id}-${pl.id}`}
                        className={`border-b border-[#DBD6CE] last:border-b-0 ${isOn ? 'bg-[#E6F3FD]/60' : ''}`}
                      >
                        <td className="p-3.5 align-top">
                          <div className="font-semibold text-[#000000]">{r.name}</div>
                          <div className="text-xs text-[#5A6472] tabular-nums">
                            {r.unitNo} · {r.size} m² · {r.bathrooms}
                          </div>
                          <div className="text-xs text-[#000000] mt-1">{r.beds.join(' · ')}</div>
                          <div className="text-xs text-[#5A6472] mt-0.5">{r.amenities.join(' · ')}</div>
                        </td>
                        <td className="p-3.5 align-top whitespace-nowrap">
                          <div className="inline-flex items-center gap-1 font-medium">
                            <Users className="w-4 h-4" />
                            {r.maxGuests}
                          </div>
                          <div className="text-xs text-[#5A6472]">{r.maxAdults} adults max</div>
                        </td>
                        <td className="p-3.5 align-top text-right">
                          {qt.ok ? (
                            <div className="space-y-1">
                              <MoneyDisplay
                                amount={qt.subtotal}
                                cur={qt.currency}
                                S={S}
                                strike={qt.steps.length ? qt.wasTotal : 0}
                              />
                              {qt.steps.length > 0 && (
                                <div className="flex flex-wrap justify-end gap-1">
                                  {qt.steps.map((s) => (
                                    <span
                                      key={s.label}
                                      className="px-2 py-0.5 rounded-full bg-[#E6F3FD] text-[#000000] text-[11px] font-bold"
                                    >
                                      {s.label} −{s.pct}%
                                    </span>
                                  ))}
                                </div>
                              )}
                              <div className="text-xs text-[#5A6472]">+ {fmtUSD2(qt.cityTaxUSD)} city tax</div>
                            </div>
                          ) : (
                            <span className="text-xs font-semibold text-[#B91C1C]">
                              {qt.reason === 'unavailable'
                                ? `Sold out ${fmtDate(qt.unavailableDate)}`
                                : qt.reason === 'dates'
                                  ? 'Choose dates'
                                  : 'Not bookable'}
                            </span>
                          )}
                        </td>
                        <td className="p-3.5 align-top text-xs space-y-1">
                          <div className={`inline-flex items-center gap-1 font-medium ${pl.type === 'nonref' ? 'text-[#000000]' : 'text-[#15803D]'}`}>
                            {pl.type === 'nonref' ? <Lock className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
                            <span>{qt.ok ? freeTxt(qt) : pl.name}</span>
                          </div>
                          <div>{pl.meals}</div>
                          <div className="text-[#5A6472]">Payment confirmed manually after request</div>
                        </td>
                        <td className="p-3.5 align-top">
                          {qt.ok && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedRoom(r.id);
                                setSelectedPlan(pl.id);
                              }}
                              className={`min-h-[36px] px-4 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap ${
                                isOn
                                  ? 'bg-[#369BED] text-[#000000]'
                                  : 'border border-[#DBD6CE] bg-white text-[#000000] hover:bg-[#EFEAE1]'
                              }`}
                            >
                              {isOn ? 'Selected' : 'Select'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section id="facilities" className="space-y-3">
            <h2 className="font-display text-2xl font-bold text-[#000000]">Facilities</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {Object.entries(p.facilities).map(([cat, list]) => (
                <div key={cat}>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#5A6472] mb-2">{cat}</div>
                  <ul className="space-y-1.5">
                    {list.map((item) => (
                      <li key={item} className="text-sm flex items-center gap-2 text-[#000000]">
                        <Check className="w-4 h-4 text-[#15803D] shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          <section id="rules" className="space-y-3">
            <h2 className="font-display text-2xl font-bold text-[#000000]">House rules</h2>
            <div className="bg-white border border-[#DBD6CE] rounded-[24px] overflow-hidden">
              <table className="w-full text-sm">
                <tbody>
                  <tr className="border-b border-[#DBD6CE]">
                    <td className="p-3.5 font-semibold w-44">
                      <span className="inline-flex items-center gap-2">
                        <Clock className="w-4 h-4" />
                        Check-in
                      </span>
                    </td>
                    <td className="p-3.5">
                      From {p.checkIn[0]} to {p.checkIn[1]}
                    </td>
                  </tr>
                  <tr className="border-b border-[#DBD6CE]">
                    <td className="p-3.5 font-semibold">
                      <span className="inline-flex items-center gap-2">
                        <Clock className="w-4 h-4" />
                        Check-out
                      </span>
                    </td>
                    <td className="p-3.5">
                      From {p.checkOut[0]} to {p.checkOut[1]}
                    </td>
                  </tr>
                  <tr className="border-b border-[#DBD6CE]">
                    <td className="p-3.5 font-semibold">
                      <span className="inline-flex items-center gap-2">
                        <Users className="w-4 h-4" />
                        Children
                      </span>
                    </td>
                    <td className="p-3.5">
                      {p.childPolicy
                        .map(
                          (b) =>
                            `${b.from}–${b.to} yrs: ${
                              b.type === 'free'
                                ? 'free'
                                : b.type === 'pct'
                                  ? `${b.value}% of the adult price per night`
                                  : `${fmtUSD2(b.value || 0)} per night`
                            }`
                        )
                        .join('; ')}
                    </td>
                  </tr>
                  <tr className="border-b border-[#DBD6CE]">
                    <td className="p-3.5 font-semibold">
                      <span className="inline-flex items-center gap-2">
                        <PawPrint className="w-4 h-4" />
                        Pets
                      </span>
                    </td>
                    <td className="p-3.5">{p.pets ? 'Allowed on request' : 'Not allowed'}</td>
                  </tr>
                  <tr className="border-b border-[#DBD6CE]">
                    <td className="p-3.5 font-semibold">
                      <span className="inline-flex items-center gap-2">
                        <X className="w-4 h-4" />
                        Smoking / parties
                      </span>
                    </td>
                    <td className="p-3.5">
                      {p.smoking ? 'Smoking allowed' : 'No smoking'} · {p.parties ? 'Parties allowed' : 'No parties or events'}
                    </td>
                  </tr>
                  <tr className="border-b border-[#DBD6CE]">
                    <td className="p-3.5 font-semibold">
                      <span className="inline-flex items-center gap-2">
                        <Wallet className="w-4 h-4" />
                        Payment
                      </span>
                    </td>
                    <td className="p-3.5">
                      Payment is arranged and confirmed manually after your booking request is reviewed.
                    </td>
                  </tr>
                  <tr>
                    <td className="p-3.5 font-semibold">
                      <span className="inline-flex items-center gap-2">
                        <Key className="w-4 h-4" />
                        Key collection
                      </span>
                    </td>
                    <td className="p-3.5 text-[#5A6472]">Shown after booking</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section id="reviews" className="space-y-4">
            <h2 className="font-display text-2xl font-bold text-[#000000]">Guest reviews</h2>
            <div className="flex items-center gap-3">
              {rs.n > 0 ? (
                <>
                  <span className="inline-flex items-center justify-center min-w-[44px] h-10 px-2.5 rounded-t-[10px] rounded-br-[10px] rounded-bl-[2px] bg-[#000000] text-[#EFEAE1] font-display font-bold text-lg tabular-nums">
                    {rs.avg.toFixed(1)}
                  </span>
                  <span className="font-semibold text-[#000000]">{scoreWord(rs.avg)}</span>
                  <span className="text-sm text-[#5A6472]">· {rs.n} verified reviews</span>
                </>
              ) : (
                <span className="text-sm text-[#5A6472]">No reviews yet — only guests who stayed can review.</span>
              )}
            </div>

            {cats.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5">
                {cats.map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[130px_1fr_36px] gap-3 items-center text-sm">
                    <span>{k}</span>
                    <div className="h-1.5 bg-[#EFEAE1] rounded-full overflow-hidden">
                      <div className="h-full bg-[#369BED] rounded-full" style={{ width: `${v * 10}%` }} />
                    </div>
                    <b className="text-right tabular-nums">{v.toFixed(1)}</b>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {reviews.map((r) => (
                <div key={r.ref} className="bg-white border border-[#DBD6CE] rounded-[20px] p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{r.guest}</span>
                    <span className="inline-flex items-center justify-center min-w-[36px] h-7 px-2 rounded-t-[8px] rounded-br-[8px] rounded-bl-[2px] bg-[#000000] text-[#EFEAE1] font-display font-bold text-xs tabular-nums">
                      {r.score.toFixed(1)}
                    </span>
                  </div>
                  <p className="text-sm flex items-start gap-1.5">
                    <Check className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                    <span>{r.liked}</span>
                  </p>
                  {r.disliked && (
                    <p className="text-sm text-[#5A6472] flex items-start gap-1.5">
                      <X className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{r.disliked}</span>
                    </p>
                  )}
                  {r.reply && (
                    <p className="text-xs text-[#000000] bg-[#EFEAE1] rounded-[12px] p-2.5">
                      <b>Host reply:</b> {r.reply}
                    </p>
                  )}
                  <div className="text-xs text-[#5A6472]">{fmtDate(r.date)} · verified stay</div>
                </div>
              ))}
            </div>

            <div className="bg-white border border-[#DBD6CE] rounded-[20px] p-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A6472]">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[#369BED]">
                  {'★'.repeat(p.quality)} Quality rating
                </span>
                <span>Set by ShortStay from facilities, services and size — never by the host.</span>
              </div>
              <span className="tabular-nums">
                {p.lat.toFixed(5)}, {p.lng.toFixed(5)}
              </span>
            </div>

            <div className="space-y-2">
              <h3 className="font-display text-xl font-semibold">Where you’ll be</h3>
              <p className="text-sm text-[#5A6472] flex flex-wrap items-center gap-x-2">
                <span>
                  {p.area}, {p.city}
                </span>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-[#1B6EB5] hover:underline"
                >
                  Open in Google Maps
                </a>
              </p>
              <PinMapBox lat={p.lat} lng={p.lng} title={p.name} />
            </div>
          </section>
        </div>

        <aside className="hidden lg:block sticky top-24 bg-white border-2 border-[#DBD6CE] rounded-[24px] p-6 space-y-4 shadow-xs">
          {cur?.qt.ok ? (
            <MoneyDisplay
              amount={cur.qt.avgNight}
              cur={cur.qt.currency}
              S={S}
              per="/ night"
              strike={cur.qt.steps.length ? cur.qt.baseNight : 0}
              align="left"
            />
          ) : (
            <div className="text-sm font-semibold text-[#B91C1C]">Not available for these dates</div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#5A6472]">Check-in</span>
              <input
                type="date"
                value={q.checkIn}
                min={today}
                onChange={(e) => setQ((prev) => ({ ...prev, checkIn: e.target.value }))}
                className="min-h-[42px] px-2.5 rounded-[12px] border border-[#DBD6CE] text-sm tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#5A6472]">Check-out</span>
              <input
                type="date"
                value={q.checkOut}
                min={q.checkIn}
                onChange={(e) => setQ((prev) => ({ ...prev, checkOut: e.target.value }))}
                className="min-h-[42px] px-2.5 rounded-[12px] border border-[#DBD6CE] text-sm tabular-nums"
              />
            </label>
          </div>

          <div className="flex items-center justify-between text-sm">
            <span>{guestsLabel(q.adults, q.children.length, q.rooms)}</span>
            <button type="button" onClick={() => setGuestModalOpen(true)} className="text-[#1B6EB5] hover:text-[#000000] font-semibold cursor-pointer">
              Change
            </button>
          </div>

          {cur && (
            <div className="text-sm">
              <b>{cur.r.name}</b> · {cur.pl.name}
            </div>
          )}

          {cur?.qt.ok && (
            <div className="space-y-1 text-sm pt-2 border-t border-[#EFEAE1]">
              <div className="flex justify-between tabular-nums">
                <span>{cur.qt.nights} nights</span>
                <b>{formatCurrencyValue(cur.qt.subtotalUSD, S.me.currency, S.config.fx)}</b>
              </div>
              <div className="flex justify-between text-xs text-[#5A6472] tabular-nums">
                <span>City tax (not included)</span>
                <span>{fmtUSD2(cur.qt.cityTaxUSD)}</span>
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={!cur?.qt.ok}
            onClick={startCheckout}
            className="w-full min-h-[46px] rounded-full bg-[#369BED] hover:bg-[#228BE6] disabled:opacity-45 text-[#000000] font-semibold cursor-pointer transition-colors"
          >
            {t(S.me.lang, 'reserve')}
          </button>

          <div className="text-xs text-[#5A6472] flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            <span>{t(S.me.lang, 'noChargeYet')}</span>
          </div>

          {cur?.qt.ok && (
            <div className={`text-xs ${cur.pl.type === 'nonref' ? 'text-[#5A6472]' : 'text-[#15803D] font-medium'}`}>
              {freeTxt(cur.qt)}
            </div>
          )}
        </aside>
      </div>

      {/* Mobile sticky reserve bar */}
      <div className="lg:hidden fixed bottom-16 sm:bottom-0 inset-x-0 z-30 bg-white border-t border-[#DBD6CE] px-4 py-2.5 flex items-center justify-between gap-3">
        {cur?.qt.ok ? (
          <div>
            <MoneyDisplay amount={cur.qt.subtotal} cur={cur.qt.currency} S={S} align="left" />
            <div className="text-xs text-[#5A6472]">{cur.qt.nights} nights</div>
          </div>
        ) : (
          <span className="text-sm font-semibold text-[#B91C1C]">Not available</span>
        )}
        <button
          type="button"
          disabled={!cur?.qt.ok}
          onClick={startCheckout}
          className="min-h-[44px] px-6 rounded-full bg-[#369BED] hover:bg-[#228BE6] text-[#000000] font-semibold text-sm disabled:opacity-45 cursor-pointer"
        >
          Reserve
        </button>
      </div>

      <ModalSheet open={galleryOpen} onClose={() => setGalleryOpen(false)} title={`${p.name} · photos`}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {p.imageUrls && p.imageUrls.length > 0
            ? p.imageUrls.map((url, idx) => (
                <figure key={`${url}-${idx}`} className="space-y-1">
                  <div className="aspect-[4/3] rounded-[14px] overflow-hidden bg-[#EFEAE1]">
                    <PropertyPhoto
                      src={url}
                      alt={`${p.name} – photo ${idx + 1}`}
                      vibe={p.vibe}
                      palette={p.palette}
                      variant={idx}
                    />
                  </div>
                  <figcaption className="text-xs text-[#5A6472]">Photo {idx + 1}</figcaption>
                </figure>
              ))
            : ['Living room', 'Exterior', 'Bedroom', 'Interior', 'View', 'Kitchen'].map((tag, idx) => (
                <figure key={tag} className="space-y-1">
                  <div className="aspect-[4/3] rounded-[14px] overflow-hidden bg-[#EFEAE1]">
                    <SceneArtwork vibe={p.vibe} palette={p.palette} variant={idx} />
                  </div>
                  <figcaption className="text-xs text-[#5A6472]">{tag}</figcaption>
                </figure>
              ))}
        </div>
      </ModalSheet>
    </div>
  );
}

export function HelpPage() {
  const { S } = useApp();
  const faqs = [
    [
      'How do bookings and payments work?',
      'Submitting a reservation creates a pending booking request. Payment is not collected automatically on this site — our team confirms your payment manually after reviewing your request.',
    ],
    [
      'When is my booking confirmed?',
      'A booking stays marked as pending until payment is received and verified by our team, after which you receive confirmation details and check-in instructions.',
    ],
    [
      'Cancellation',
      'Each rate shows its own terms. You can cancel a pending or confirmed booking from your Trips page. Any refund for a paid booking is handled through a refund request reviewed by our team.',
    ],
    [
      'City tax',
      `Dar es Salaam and Zanzibar charge city tax of US$${S.config.cityTaxUSD} per person per night. It is shown separately and paid at the property.`,
    ],
    [
      'Commission for hosts',
      `ShortStay charges hosts a ${S.config.commissionPct}% commission on paid bookings. Host payouts are sent manually by bank transfer or mobile money after payment verification.`,
    ],
    [
      'Reviews',
      'Only guests with a completed stay can review. Hosts can reply publicly and report unfair reviews.',
    ],
  ];

  return (
    <div className="max-w-[820px] mx-auto px-4 sm:px-6 py-10 space-y-4">
      <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#000000] mb-6">Help and policies</h1>
      {faqs.map(([q, a]) => (
        <details key={q} className="bg-white border border-[#DBD6CE] rounded-[20px] p-5">
          <summary className="font-display text-lg font-semibold cursor-pointer text-[#000000]">{q}</summary>
          <p className="text-sm text-[#5A6472] mt-2 leading-relaxed">{a}</p>
        </details>
      ))}
    </div>
  );
}
