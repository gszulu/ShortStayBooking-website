import React, { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Lock, Unlock } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { audit, night } from '../../lib/engine';
import { saveAvailabilityBatch } from '../../lib/firestoreSync';

function monthDays(yearMonth: string): string[] {
  const [y, m] = yearMonth.split('-').map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: count }, (_, idx) => `${yearMonth}-${String(idx + 1).padStart(2, '0')}`);
}

function shiftMonth(yearMonth: string, delta: number): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

function formatMonthTitle(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function datesInclusive(start: string, end: string): string[] {
  if (!start || !end) return [];
  const s = start <= end ? start : end;
  const e = start <= end ? end : start;
  const out: string[] = [];
  let cur = new Date(`${s}T00:00:00Z`);
  const endDt = new Date(`${e}T00:00:00Z`);
  let guard = 0;
  while (cur <= endDt && guard < 60) {
    out.push(cur.toISOString().slice(0, 10));
    cur = new Date(cur.getTime() + 86400000);
    guard += 1;
  }
  return out;
}

export function AdminCalendar() {
  const { S, today, updateState, toast, firebaseUser } = useApp();
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [filterPropertyId, setFilterPropertyId] = useState<string>('all');

  const firstUnit = S.properties[0];
  const [selectedUnitKey, setSelectedUnitKey] = useState<string>(() =>
    firstUnit && firstUnit.rooms[0] ? `${firstUnit.id}::${firstUnit.rooms[0].id}` : ''
  );
  const [rangeStart, setRangeStart] = useState<string>(today);
  const [rangeEnd, setRangeEnd] = useState<string>(today);
  const [overrideBlocked, setOverrideBlocked] = useState<boolean>(false);
  const [overridePrice, setOverridePrice] = useState<string>('');
  const [overrideMinStay, setOverrideMinStay] = useState<string>('1');
  const [saving, setSaving] = useState(false);

  const days = useMemo(() => monthDays(month), [month]);

  const rows = useMemo(() => {
    const props =
      filterPropertyId === 'all'
        ? S.properties
        : S.properties.filter((p) => p.id === filterPropertyId);
    return props.flatMap((p) =>
      p.rooms.map((r) => ({
        property: p,
        room: r,
        unitKey: `${p.id}::${r.id}`,
      }))
    );
  }, [S.properties, filterPropertyId]);

  const handleCellClick = (unitKey: string, date: string) => {
    if (selectedUnitKey !== unitKey || !rangeStart || (rangeStart && rangeEnd && rangeStart !== rangeEnd)) {
      setSelectedUnitKey(unitKey);
      setRangeStart(date);
      setRangeEnd(date);
      return;
    }
    if (date < rangeStart) {
      setRangeEnd(rangeStart);
      setRangeStart(date);
    } else {
      setRangeEnd(date);
    }
  };

  const selectedDates = useMemo(() => datesInclusive(rangeStart, rangeEnd), [rangeStart, rangeEnd]);

  const handleApplyOverrides = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUnitKey || selectedDates.length === 0) {
      toast('Select a property unit and date range first.');
      return;
    }
    const [propertyId, roomTypeId] = selectedUnitKey.split('::');
    const prop = S.properties.find((p) => p.id === propertyId);
    const room = prop?.rooms.find((r) => r.id === roomTypeId);
    if (!prop || !room) return;

    const parsedPrice = overridePrice.trim() ? Number(overridePrice) : undefined;
    if (parsedPrice !== undefined && (Number.isNaN(parsedPrice) || parsedPrice < 1 || parsedPrice > 100000)) {
      toast('Enter a valid nightly rate between $1 and $100,000.');
      return;
    }
    const parsedMinStay = overrideMinStay.trim() ? Number(overrideMinStay) : 1;
    if (Number.isNaN(parsedMinStay) || parsedMinStay < 1 || parsedMinStay > 90) {
      toast('Minimum stay must be between 1 and 90 nights.');
      return;
    }

    setSaving(true);
    try {
      const batchEntries = selectedDates.map((date) => ({
        propertyId: prop.id,
        roomTypeId: room.id,
        date,
        blocked: overrideBlocked,
        priceUSD: parsedPrice,
        minStay: Math.round(parsedMinStay),
        updatedBy: firebaseUser?.uid || 'admin',
      }));

      await saveAvailabilityBatch(batchEntries);

      updateState((d) => {
        for (const entry of batchEntries) {
          const key = `${entry.roomTypeId}|${entry.date}`;
          d.availability[key] = {
            closed: entry.blocked,
            ...(entry.priceUSD !== undefined ? { price: entry.priceUSD } : {}),
            minStay: entry.minStay,
          };
        }
        audit(
          d,
          `admin:${firebaseUser?.email || 'staff'}`,
          `Updated ${batchEntries.length} calendar days (${overrideBlocked ? 'Blocked' : 'Open'})`,
          `${prop.name} · ${rangeStart} → ${rangeEnd}`
        );
      });
      toast(`Saved ${batchEntries.length} date(s) to Firestore`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
            Rates &amp; availability calendar
          </h1>
          <p className="text-sm text-[#475569] mt-0.5">
            Click any start and end date across units to open/block dates, override nightly rates, or set minimum stays.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter property"
            value={filterPropertyId}
            onChange={(e) => setFilterPropertyId(e.target.value)}
            className="min-h-[38px] px-3 rounded-[8px] border border-[#CBD5E1] bg-white text-sm font-medium"
          >
            <option value="all">All properties ({S.properties.length})</option>
            {S.properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <div className="inline-flex items-center border border-[#CBD5E1] rounded-[8px] bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonth(m, -1))}
              aria-label="Previous month"
              className="min-h-[38px] px-3 hover:bg-[#F1F5F9] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 text-sm font-semibold text-[#0F172A] min-w-[140px] text-center">
              {formatMonthTitle(month)}
            </span>
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonth(m, 1))}
              aria-label="Next month"
              className="min-h-[38px] px-3 hover:bg-[#F1F5F9] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Bulk Range Override Controls */}
      <form
        onSubmit={handleApplyOverrides}
        className="bg-white border border-[#E2E8F0] rounded-[12px] p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
      >
        <label className="flex flex-col gap-1 lg:col-span-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">Property / Unit</span>
          <select
            value={selectedUnitKey}
            onChange={(e) => setSelectedUnitKey(e.target.value)}
            className="min-h-[40px] px-3 rounded-[8px] border border-[#CBD5E1] bg-white text-sm"
          >
            {S.properties.flatMap((p) =>
              p.rooms.map((r) => (
                <option key={`${p.id}::${r.id}`} value={`${p.id}::${r.id}`}>
                  {p.name} — {r.name} (${r.base}/nt)
                </option>
              ))
            )}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">Start date</span>
          <input
            type="date"
            value={rangeStart}
            onChange={(e) => setRangeStart(e.target.value)}
            className="min-h-[40px] px-2.5 rounded-[8px] border border-[#CBD5E1] text-sm tabular-nums"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">End date</span>
          <input
            type="date"
            value={rangeEnd}
            min={rangeStart}
            onChange={(e) => setRangeEnd(e.target.value)}
            className="min-h-[40px] px-2.5 rounded-[8px] border border-[#CBD5E1] text-sm tabular-nums"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">Rate (USD)</span>
            <input
              type="number"
              min={1}
              max={100000}
              placeholder="Base"
              value={overridePrice}
              onChange={(e) => setOverridePrice(e.target.value)}
              className="min-h-[40px] px-2.5 rounded-[8px] border border-[#CBD5E1] text-sm tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">Min stay</span>
            <input
              type="number"
              min={1}
              max={90}
              value={overrideMinStay}
              onChange={(e) => setOverrideMinStay(e.target.value)}
              className="min-h-[40px] px-2.5 rounded-[8px] border border-[#CBD5E1] text-sm tabular-nums"
            />
          </label>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-[8px] bg-[#F1F5F9]">
            <button
              type="button"
              onClick={() => setOverrideBlocked(false)}
              className={`min-h-[30px] rounded-[6px] text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                !overrideBlocked ? 'bg-white text-[#15803D] shadow-xs' : 'text-[#475569]'
              }`}
            >
              <Unlock className="w-3 h-3" />
              Open
            </button>
            <button
              type="button"
              onClick={() => setOverrideBlocked(true)}
              className={`min-h-[30px] rounded-[6px] text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                overrideBlocked ? 'bg-white text-[#B91C1C] shadow-xs' : 'text-[#475569]'
              }`}
            >
              <Lock className="w-3 h-3" />
              Blocked
            </button>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[40px] px-3 rounded-[8px] bg-[#003B95] hover:bg-[#00296B] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
          >
            {saving ? 'Saving…' : `Apply (${selectedDates.length}d)`}
          </button>
        </div>
      </form>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-[#475569]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-[3px] bg-white border border-[#CBD5E1]" />
          Open
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-[3px] bg-[#DBEAFE] border border-[#3B82F6]" />
          Booked
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-[3px] bg-[#FEE2E2] border border-[#EF4444]" />
          Blocked
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-[3px] ring-2 ring-[#003B95]" />
          Selected range
        </span>
      </div>

      {/* Multi-Property Monthly Grid */}
      <div className="bg-white border border-[#E2E8F0] rounded-[12px] shadow-xs overflow-x-auto">
        <table className="border-collapse text-xs w-full min-w-[980px]">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
              <th className="sticky left-0 z-10 bg-[#F8FAFC] text-left py-2.5 px-3 min-w-[200px] border-r border-[#E2E8F0] font-bold text-[#0F172A]">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarIcon className="w-3.5 h-3.5 text-[#003B95]" />
                  Property / Unit
                </span>
              </th>
              {days.map((d) => {
                const dayNum = d.slice(8, 10);
                const dow = new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', {
                  weekday: 'narrow',
                  timeZone: 'UTC',
                });
                const isToday = d === today;
                return (
                  <th
                    key={d}
                    className={`py-2 px-1 text-center font-semibold border-r border-[#F1F5F9] min-w-[44px] tabular-nums ${
                      isToday ? 'bg-[#EFF6FF] text-[#003B95]' : 'text-[#475569]'
                    }`}
                  >
                    <div className="text-[10px] opacity-75">{dow}</div>
                    <div>{dayNum}</div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {rows.map(({ property, room, unitKey }) => (
              <tr key={unitKey}>
                <td className="sticky left-0 z-10 bg-white py-2.5 px-3 border-r border-[#E2E8F0] align-middle">
                  <div className="font-semibold text-[#0F172A] truncate max-w-[185px]">{property.name}</div>
                  <div className="text-[11px] text-[#475569] tabular-nums">
                    {room.name} · Base ${room.base}
                  </div>
                </td>
                {days.map((date) => {
                  const info = night(S, room, date);
                  const ov = S.availability[`${room.id}|${date}`];
                  const isBooked = info.left < info.total && !info.closed;
                  const isSelected =
                    selectedUnitKey === unitKey && date >= rangeStart && date <= rangeEnd;
                  const hasRateOverride = ov?.price !== undefined;

                  return (
                    <td
                      key={date}
                      onClick={() => handleCellClick(unitKey, date)}
                      title={`${property.name} (${date}): $${info.price} · ${
                        info.closed ? 'Blocked' : isBooked ? `${info.total - info.left}/${info.total} booked` : 'Open'
                      }`}
                      className={`p-1 text-center border-r border-[#F1F5F9] cursor-pointer select-none transition-colors ${
                        info.closed
                          ? 'bg-[#FEE2E2] text-[#991B1B]'
                          : isBooked
                            ? 'bg-[#DBEAFE] text-[#1E3A8A]'
                            : 'bg-white hover:bg-[#F8FAFC] text-[#0F172A]'
                      } ${isSelected ? 'ring-2 ring-inset ring-[#003B95]' : ''}`}
                    >
                      <div className={`font-semibold tabular-nums ${hasRateOverride ? 'text-[#003B95]' : ''}`}>
                        ${Math.round(info.price)}
                      </div>
                      <div className="text-[9px] leading-tight font-medium">
                        {info.closed ? 'Blk' : isBooked ? 'Bkd' : info.minStay > 1 ? `${info.minStay}n` : '·'}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
