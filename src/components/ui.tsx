import React, { useEffect, useState } from 'react';
import { Check, Heart, MapPin, Search, Star, X } from 'lucide-react';
import { reviewScore, toTZS, toUSD } from '../lib/engine';
import { CURRENCIES, formatCurrencyValue } from '../lib/currencies';
import { isSafeImageUrl } from '../lib/firestoreSync';
import type { AppState, Currency, Property, QuoteResult, Vibe } from '../types/shortstay';
import { useApp } from '../context/AppContext';

const PALETTES: [string, string, string][] = [
  ['#FDE2C8', '#F59E7A', '#2C3E66'],
  ['#D7E8F7', '#8EB6E0', '#1E3A5F'],
  ['#E7F0DC', '#A8C98E', '#35522B'],
  ['#FFE9D1', '#F4B183', '#5B3A29'],
  ['#BEE9F2', '#4FB3C9', '#0E5D6E'],
  ['#F6E1C3', '#D9A36B', '#6B3E1F'],
  ['#CDEFF0', '#69C6C2', '#14555B'],
  ['#F8DDB0', '#E3A25B', '#6A4423'],
  ['#DCE6F5', '#9BB2D6', '#2F3F63'],
];

export function SceneArtwork({
  vibe,
  palette = 0,
  variant = 0,
  className = '',
}: {
  vibe: Vibe;
  palette?: number;
  variant?: number;
  className?: string;
}) {
  const [sky, mid, deep] = PALETTES[palette % PALETTES.length];
  const sunX = 60 + ((palette * 37 + variant * 53) % 280);
  const gradId = `scene-g-${vibe}-${palette}-${variant}`;

  if (variant % 5 === 3) {
    return (
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" className={`w-full h-full ${className}`} aria-hidden="true">
        <rect width="400" height="300" fill={sky} />
        <rect y="210" width="400" height="90" fill={mid} opacity="0.55" />
        <rect x="40" y="40" width="150" height="120" rx="6" fill="#fff" opacity="0.85" />
        <rect x="48" y="48" width="134" height="104" fill={mid} opacity="0.5" />
        <rect x="220" y="150" width="150" height="70" rx="14" fill={deep} />
        <rect x="230" y="128" width="130" height="40" rx="12" fill={deep} opacity="0.8" />
        <rect x="60" y="200" width="120" height="14" rx="7" fill={deep} opacity="0.7" />
        <circle cx="330" cy="70" r="22" fill="#fff" opacity="0.7" />
        <path d="M330 92v40" stroke={deep} strokeWidth="3" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" className={`w-full h-full ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={sky} />
          <stop offset="100%" stopColor="#ffffff" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill={`url(#${gradId})`} />
      <circle cx={sunX} cy="70" r="28" fill="#fff" opacity="0.85" />
      {vibe === 'beach' && (
        <>
          <rect y="170" width="400" height="60" fill={mid} />
          <path d="M0 178c40-8 80 8 120 0s80-8 120 0 80 8 160 0" stroke="#fff" strokeWidth="3" fill="none" opacity="0.7" />
          <path d="M0 225c80-20 200-25 400-5v80H0Z" fill="#F3DFB6" />
          <path d="M300 230c2-40 8-70 30-95" stroke={deep} strokeWidth="6" fill="none" />
          <path
            d="M330 135c-30-5-45 8-50 18M330 135c-5-25 10-35 25-35M330 135c25-8 40 5 42 15M330 135c18 12 22 28 18 40"
            stroke={deep}
            strokeWidth="5"
            fill="none"
            strokeLinecap="round"
          />
        </>
      )}
      {vibe === 'safari' && (
        <>
          <path d="M0 190 120 90l70 60 60-40 150 80v110H0Z" fill={mid} opacity="0.8" />
          <path d="M90 110 120 90l25 22" fill="#fff" opacity="0.85" />
          <path d="M0 220c100-25 250-25 400-5v85H0Z" fill={deep} opacity="0.85" />
          <path d="M280 220v-30M250 190c20-12 40-12 60 0" stroke={deep} strokeWidth="6" fill="none" />
        </>
      )}
      {vibe === 'culture' && (
        <>
          <rect x="40" y="110" width="90" height="140" fill={mid} />
          <rect x="140" y="80" width="110" height="170" fill={deep} opacity="0.85" />
          <path d="M175 250v-55a20 20 0 0 1 40 0v55" fill={sky} />
          <rect x="260" y="130" width="100" height="120" fill={mid} opacity="0.9" />
          <rect y="250" width="400" height="50" fill={deep} />
        </>
      )}
      {vibe === 'city' && (
        <>
          <rect x="30" y="100" width="70" height="150" fill={mid} />
          <rect x="110" y="60" width="80" height="190" fill={deep} opacity="0.9" />
          <rect x="200" y="120" width="60" height="130" fill={mid} opacity="0.9" />
          <rect x="270" y="80" width="90" height="170" fill={deep} opacity="0.75" />
          {[0, 1, 2, 3, 4, 5].map((k) => (
            <rect
              key={k}
              x={122 + (k % 2) * 30}
              y={80 + Math.floor(k / 2) * 40}
              width="18"
              height="22"
              fill="#FFE8A3"
              opacity="0.85"
            />
          ))}
          <rect y="250" width="400" height="50" fill={deep} />
        </>
      )}
    </svg>
  );
}

/** Shows the listing photo at `index`, or the illustration if it is missing or fails to load. */
export function PropertyPhoto({
  p,
  index = 0,
  alt,
}: {
  p: Pick<Property, 'name' | 'vibe' | 'palette' | 'imageUrls'>;
  index?: number;
  alt?: string;
}) {
  // Remember which address failed, so a different photo in the same slot still gets tried.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const url = p.imageUrls?.[index];
  if (url && url !== failedUrl && isSafeImageUrl(url)) {
    return (
      <img
        src={url}
        alt={alt ?? p.name}
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(url)}
        className="w-full h-full object-cover"
      />
    );
  }
  return <SceneArtwork vibe={p.vibe} palette={p.palette} variant={index} />;
}

export const fmtTZS = (n: number) => 'TZS ' + Math.round(n).toLocaleString('en-US');
export const fmtUSD = (n: number) =>
  'US$' +
  (Math.round(n * 100) / 100).toLocaleString('en-US', {
    minimumFractionDigits: n % 1 ? 2 : 0,
    maximumFractionDigits: 2,
  });
export const fmtUSD2 = (n: number) =>
  'US$' +
  (Math.round(n * 100) / 100).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export const fmtDate = (s?: string | null, o: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  s ? new Date(`${s}T12:00:00`).toLocaleDateString('en-GB', o) : '';

export const scoreWord = (n: number) =>
  n >= 9 ? 'Superb' : n >= 8.5 ? 'Excellent' : n >= 8 ? 'Very good' : n >= 7 ? 'Good' : 'Review score';

export function MoneyDisplay({
  amount,
  cur,
  S,
  per = '',
  strike = 0,
  align = 'right',
}: {
  amount: number;
  cur: Currency;
  S: AppState;
  per?: string;
  strike?: number;
  align?: 'left' | 'right';
}) {
  const fx = S.config.fx;
  const usdVal = toUSD(amount, cur, fx);
  const tzsVal = toTZS(amount, cur, fx);
  const displayCur = S.me.currency || 'USD';
  const wasStr =
    strike > 0 ? formatCurrencyValue(toUSD(strike, cur, fx), displayCur, fx) : null;
  const mainStr = formatCurrencyValue(usdVal, displayCur, fx);

  return (
    <div className={align === 'right' ? 'text-right' : 'text-left'}>
      <div className={`flex items-baseline gap-1.5 ${align === 'right' ? 'justify-end' : 'justify-start'} flex-wrap`}>
        {wasStr && <span className="text-xs text-[#5A6472] line-through tabular-nums">{wasStr}</span>}
        <span className="font-display text-[22px] leading-tight font-bold text-[#000000] tabular-nums whitespace-nowrap">
          {mainStr}
        </span>
        {per && <span className="text-xs text-[#5A6472]">{per}</span>}
      </div>
      <div
        className={`text-xs font-semibold tabular-nums whitespace-nowrap ${
          displayCur === 'TZS' ? 'text-[#5A6472]' : 'text-[#15803D]'
        }`}
      >
        ~ {displayCur === 'TZS' ? fmtUSD(Math.round(usdVal)) : fmtTZS(tzsVal)}
      </div>
    </div>
  );
}

export function ListingCard({
  p,
  S,
  best,
}: {
  p: Property;
  S: AppState;
  best?: QuoteResult | null;
}) {
  const { updateState, toast, syncProfilePatch } = useApp();
  const rs = reviewScore(p, S);
  const saved = S.wishlist.includes(p.id);
  const deal = best?.steps.find((s) => s.label === 'Launch deal');
  const displayCur = S.me.currency || 'USD';
  const fx = S.config.fx;

  const toggleSave = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const nextWishlist = saved
      ? S.wishlist.filter((id) => id !== p.id)
      : [...S.wishlist, p.id].slice(0, 50);
    updateState((draft) => {
      draft.wishlist = nextWishlist;
    });
    syncProfilePatch({ wishlist: nextWishlist });
    toast(saved ? 'Removed from saved' : 'Saved to your list');
  };

  return (
    <article className="group bg-white border border-[#DBD6CE] rounded-[12px] overflow-hidden shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-150 flex flex-col">
      <div className="relative">
        <a href={`#stay-${p.id}`} className="block relative aspect-[4/3] overflow-hidden bg-[#EFEAE1]">
          <PropertyPhoto p={p} />
        </a>
        <button
          type="button"
          onClick={toggleSave}
          aria-label={saved ? 'Remove from saved' : 'Save'}
          className={`absolute right-3 top-3 w-9 h-9 rounded-full bg-white/95 grid place-items-center shadow-xs cursor-pointer transition-colors ${
            saved ? 'text-[#369BED]' : 'text-[#000000] hover:text-[#369BED]'
          }`}
        >
          <Heart className="w-4 h-4" fill={saved ? '#369BED' : 'none'} />
        </button>
      </div>

      <a href={`#stay-${p.id}`} className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs text-[#5A6472] flex items-center gap-1.5">
                <span>{p.type}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center text-[#369BED]" aria-label={`${p.quality} star quality`}>
                  {Array.from({ length: p.quality }).map((_, i) => (
                    <Star key={i} className="w-3 h-3 fill-[#369BED]" />
                  ))}
                </span>
              </div>
              <h3 className="font-display text-lg font-semibold text-[#000000] leading-snug mt-0.5">{p.name}</h3>
              <p className="text-xs text-[#5A6472] flex items-center gap-1 mt-0.5">
                <MapPin className="w-3.5 h-3.5 text-[#369BED] shrink-0" />
                <span>
                  {p.area}, {p.city}
                </span>
              </p>
            </div>
            {rs.n > 0 ? (
              <span className="inline-flex items-center justify-center min-w-[34px] h-8 px-1.5 rounded-t-[8px] rounded-br-[8px] rounded-bl-[2px] bg-[#000000] text-[#EFEAE1] font-display font-bold text-xs tabular-nums shrink-0">
                {rs.avg.toFixed(1)}
              </span>
            ) : (
              <span className="text-xs font-semibold text-[#5A6472]">New</span>
            )}
          </div>

          <div className="text-xs text-[#5A6472]">
            {rs.n > 0 ? `${scoreWord(rs.avg)} · ${rs.n} reviews` : 'No reviews yet'}
          </div>
        </div>

        <div className="pt-2 border-t border-[#EFEAE1] flex items-end justify-end">
          {best ? (
            <div className="text-right">
              <MoneyDisplay amount={best.avgNight} cur={best.currency} S={S} per="/ night" strike={deal ? best.baseNight : 0} />
              <div className="text-xs text-[#5A6472] tabular-nums mt-0.5">
                {best.nights} night{best.nights > 1 ? 's' : ''} · {formatCurrencyValue(best.subtotalUSD, displayCur, fx)} total
              </div>
            </div>
          ) : (
            <div className="text-xs font-semibold text-[#B91C1C]">Not available for your dates</div>
          )}
        </div>
      </a>
    </article>
  );
}

export function ModalSheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#000000]/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="bg-white w-full sm:max-w-[560px] max-h-[90vh] overflow-y-auto rounded-t-[24px] sm:rounded-[24px] p-6 shadow-xl"
      >
        <div className="flex items-center justify-between gap-4 mb-4">
          <h3 className="font-display text-xl font-semibold text-[#000000]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-10 h-10 rounded-full border border-[#DBD6CE] grid place-items-center text-[#000000] hover:bg-[#EFEAE1] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function StepperControl({
  value,
  min = 0,
  max = 16,
  onChange,
}: {
  value: number;
  min?: number;
  max?: number;
  onChange: (next: number) => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label="Fewer"
        className="w-10 h-10 rounded-full border border-[#DBD6CE] bg-white text-[#000000] text-lg font-semibold disabled:opacity-40 cursor-pointer hover:bg-[#EFEAE1]"
      >
        −
      </button>
      <span className="min-w-[24px] text-center font-semibold tabular-nums">{value}</span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label="More"
        className="w-10 h-10 rounded-full border border-[#DBD6CE] bg-white text-[#000000] text-lg font-semibold disabled:opacity-40 cursor-pointer hover:bg-[#EFEAE1]"
      >
        +
      </button>
    </div>
  );
}

export function GuestModal() {
  const { q, setQ, guestModalOpen, setGuestModalOpen } = useApp();

  return (
    <ModalSheet open={guestModalOpen} onClose={() => setGuestModalOpen(false)} title="Guests and rooms">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-semibold text-[#000000]">Adults</div>
            <div className="text-xs text-[#5A6472]">18 or older</div>
          </div>
          <StepperControl value={q.adults} min={1} max={16} onChange={(adults) => setQ((prev) => ({ ...prev, adults }))} />
        </div>

        <div className="flex items-center justify-between">
          <div>
            <div className="font-semibold text-[#000000]">Children</div>
            <div className="text-xs text-[#5A6472]">0–17, ages set prices</div>
          </div>
          <StepperControl
            value={q.children.length}
            min={0}
            max={8}
            onChange={(count) =>
              setQ((prev) => {
                const next = [...prev.children];
                while (next.length < count) next.push(8);
                next.length = count;
                return { ...prev, children: next };
              })
            }
          />
        </div>

        {q.children.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            {q.children.map((age, idx) => (
              <label key={idx} className="flex flex-col gap-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#5A6472]">Child {idx + 1} age</span>
                <select
                  value={age}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setQ((prev) => {
                      const next = [...prev.children];
                      next[idx] = val;
                      return { ...prev, children: next };
                    });
                  }}
                  className="h-11 px-3 rounded-[12px] border border-[#DBD6CE] bg-white text-sm"
                >
                  {Array.from({ length: 18 }, (_, n) => (
                    <option key={n} value={n}>
                      {n} yrs
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between">
          <div className="font-semibold text-[#000000]">Rooms</div>
          <StepperControl value={q.rooms} min={1} max={6} onChange={(rooms) => setQ((prev) => ({ ...prev, rooms }))} />
        </div>

        <button
          type="button"
          onClick={() => setGuestModalOpen(false)}
          className="w-full min-h-[44px] rounded-[8px] bg-[#369BED] hover:bg-[#228BE6] text-[#000000] font-semibold cursor-pointer"
        >
          Done
        </button>
      </div>
    </ModalSheet>
  );
}

export function CurrencyModal() {
  const { S, updateState, currencyModalOpen, setCurrencyModalOpen, toast, syncProfilePatch } = useApp();
  const [query, setQuery] = useState('');

  const filtered = CURRENCIES.filter(
    (c) =>
      c.code.toLowerCase().includes(query.trim().toLowerCase()) ||
      c.name.toLowerCase().includes(query.trim().toLowerCase())
  );

  const selectCurrency = (code: string) => {
    updateState((d) => {
      d.me.currency = code;
    });
    syncProfilePatch({ currency: code });
    setCurrencyModalOpen(false);
    toast(`Currency set to ${code}`);
  };

  return (
    <ModalSheet open={currencyModalOpen} onClose={() => setCurrencyModalOpen(false)} title="Select your currency">
      <div className="space-y-4">
        <p className="text-xs text-[#5A6472]">
          Prices default to USD and convert automatically across all stays. Final mobile-money payments settle in TZS.
        </p>

        <div className="relative">
          <Search className="w-4 h-4 text-[#5A6472] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search currency (USD, TZS, EUR, GBP, KES...)"
            className="w-full min-h-[42px] pl-9 pr-3 rounded-[10px] border border-[#DBD6CE] text-sm focus:outline-none focus:ring-2 focus:ring-[#369BED]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[340px] overflow-y-auto pr-1">
          {filtered.map((c) => {
            const active = S.me.currency === c.code;
            return (
              <button
                key={c.code}
                type="button"
                onClick={() => selectCurrency(c.code)}
                className={`flex items-center justify-between gap-2 p-3 rounded-[10px] border text-left cursor-pointer transition-colors ${
                  active ? 'border-[#000000] bg-[#E6F3FD]' : 'border-[#DBD6CE] bg-white hover:bg-[#EFEAE1]'
                }`}
              >
                <div>
                  <div className="font-semibold text-sm text-[#000000] flex items-center gap-1.5">
                    <span>{c.name}</span>
                  </div>
                  <div className="text-xs text-[#5A6472] tabular-nums">
                    {c.code} · US$100 = {formatCurrencyValue(100, c.code, S.config.fx)}
                  </div>
                </div>
                {active && <Check className="w-4 h-4 text-[#369BED] shrink-0" />}
              </button>
            );
          })}
          {filtered.length === 0 && (
            <div className="col-span-full py-6 text-center text-sm text-[#5A6472]">
              No matching currency found.
            </div>
          )}
        </div>
      </div>
    </ModalSheet>
  );
}

