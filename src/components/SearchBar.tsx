import React, { useState } from 'react';
import { BedDouble, Calendar, MapPin, Search, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { addDays } from '../lib/engine';
import { t } from '../lib/i18n';

export const CITIES_LIST = ['Dar es Salaam', 'Zanzibar', 'Arusha', 'Moshi', 'Masaki', 'Nungwi', 'Stone Town'];

export function guestsLabel(adults: number, childrenCount: number, rooms: number) {
  return `${adults} adult${adults > 1 ? 's' : ''} · ${childrenCount} child${childrenCount === 1 ? '' : 'ren'} · ${rooms} room${
    rooms > 1 ? 's' : ''
  }`;
}

export function SearchBar({ compact = false }: { compact?: boolean }) {
  const { S, q, setQ, today, go, toast, setGuestModalOpen } = useApp();
  const [destOpen, setDestOpen] = useState(false);
  const lang = S.me.lang;

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!q.checkIn || !q.checkOut || q.checkOut <= q.checkIn) {
      toast('Check-out must be after check-in');
      return;
    }
    setDestOpen(false);
    go('search');
  };

  return (
    <div className="space-y-3">
      <form
        onSubmit={onSubmit}
        className={`relative bg-[#000000] p-1 rounded-[10px] ${
          compact ? 'shadow-xs' : 'shadow-[0_12px_32px_rgba(0,0,0,0.14)]'
        }`}
      >
        <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr_1fr_1.15fr_auto] gap-1 items-stretch">
          <div className="relative bg-white rounded-[6px] flex items-center gap-2.5 px-3 min-h-[52px]">
            <BedDouble className="w-5 h-5 text-[#5A6472] shrink-0" />
            <input
              aria-label={t(lang, 'destination')}
              value={q.dest}
              onFocus={() => setDestOpen(true)}
              onChange={(e) => {
                setQ((prev) => ({ ...prev, dest: e.target.value }));
                setDestOpen(true);
              }}
              placeholder="Where are you going?"
              autoComplete="off"
              className="w-full h-full bg-transparent text-[#000000] text-sm font-medium focus:outline-none"
            />
            {q.dest && (
              <button
                type="button"
                onClick={() => setQ((prev) => ({ ...prev, dest: '' }))}
                className="text-xs font-semibold text-[#5A6472] hover:text-[#000000] cursor-pointer shrink-0"
              >
                Clear
              </button>
            )}
          </div>

          <label className="bg-white rounded-[6px] flex items-center gap-2.5 px-3 min-h-[52px] cursor-pointer">
            <Calendar className="w-5 h-5 text-[#5A6472] shrink-0" />
            <div className="flex flex-col flex-1 min-w-0">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5A6472]">
                {t(lang, 'checkIn')}
              </span>
              <input
                type="date"
                value={q.checkIn}
                min={today}
                onChange={(e) => {
                  const val = e.target.value;
                  setQ((prev) => ({
                    ...prev,
                    checkIn: val,
                    checkOut: prev.checkOut <= val ? addDays(val, 1) : prev.checkOut,
                  }));
                }}
                className="w-full bg-transparent text-[#000000] text-sm font-medium tabular-nums focus:outline-none"
              />
            </div>
          </label>

          <label className="bg-white rounded-[6px] flex items-center gap-2.5 px-3 min-h-[52px] cursor-pointer">
            <Calendar className="w-5 h-5 text-[#5A6472] shrink-0" />
            <div className="flex flex-col flex-1 min-w-0">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5A6472]">
                {t(lang, 'checkOut')}
              </span>
              <input
                type="date"
                value={q.checkOut}
                min={addDays(q.checkIn, 1)}
                onChange={(e) => setQ((prev) => ({ ...prev, checkOut: e.target.value }))}
                className="w-full bg-transparent text-[#000000] text-sm font-medium tabular-nums focus:outline-none"
              />
            </div>
          </label>

          <button
            type="button"
            onClick={() => {
              setDestOpen(false);
              setGuestModalOpen(true);
            }}
            className="bg-white rounded-[6px] flex items-center gap-2.5 px-3 min-h-[52px] text-left hover:bg-[#EFEAE1]/50 cursor-pointer"
          >
            <Users className="w-5 h-5 text-[#5A6472] shrink-0" />
            <span className="text-sm font-medium text-[#000000] truncate">
              {guestsLabel(q.adults, q.children.length, q.rooms)}
            </span>
          </button>

          <button
            type="submit"
            className="min-h-[52px] px-7 rounded-[6px] bg-[#369BED] hover:bg-[#228BE6] text-[#000000] font-semibold text-base inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Search className="w-4 h-4" />
            {t(lang, 'search')}
          </button>
        </div>

        {destOpen && (
          <div className="mt-1 bg-white rounded-[8px] border border-black/15 p-3 shadow-lg">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-[#5A6472]">Popular destinations in Tanzania</span>
              <button
                type="button"
                onClick={() => setDestOpen(false)}
                className="text-xs font-semibold text-[#000000] hover:text-[#369BED] hover:underline cursor-pointer"
              >
                Done
              </button>
            </div>
            <div className="flex flex-row items-center gap-2 overflow-x-auto pb-1">
              {Array.from(
                new Set(
                  S.properties
                    .filter((p) => p.status === 'open')
                    .flatMap((p) => [p.city, p.area])
                    .map((s) => s.trim())
                    .filter(Boolean)
                )
              )
                .sort((a, b) => a.localeCompare(b))
                .map((c) => {
                  const active = q.dest.toLowerCase() === c.toLowerCase();
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setQ((prev) => ({ ...prev, dest: c }));
                        setDestOpen(false);
                      }}
                      className={`px-3.5 py-2 rounded-[8px] border text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        active
                          ? 'border-[#000000] bg-[#369BED] text-[#000000]'
                          : 'border-black/15 bg-[#EFEAE1]/60 text-[#000000] hover:bg-[#E6F3FD]'
                      }`}
                    >
                      <MapPin className={`w-3.5 h-3.5 ${active ? 'text-[#000000]' : 'text-[#369BED]'}`} />
                      {c}
                    </button>
                  );
                })}
            </div>
          </div>
        )}
      </form>

      {!compact && (
        <div className="flex flex-wrap items-center gap-6 px-1">
          <label className="inline-flex items-center gap-2 text-sm font-medium text-[#000000] cursor-pointer">
            <input
              type="checkbox"
              checked={q.entire}
              onChange={(e) => setQ((prev) => ({ ...prev, entire: e.target.checked }))}
              className="w-4 h-4 accent-[#369BED]"
            />
            {t(lang, 'entirePlace')}
          </label>
          <label className="inline-flex items-center gap-2 text-sm font-medium text-[#000000] cursor-pointer">
            <input
              type="checkbox"
              checked={q.work}
              onChange={(e) => setQ((prev) => ({ ...prev, work: e.target.checked }))}
              className="w-4 h-4 accent-[#369BED]"
            />
            {t(lang, 'workTrip')}
          </label>
        </div>
      )}
    </div>
  );
}
