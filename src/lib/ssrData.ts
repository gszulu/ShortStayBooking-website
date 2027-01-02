import { bedLines, cleanBedTypes } from './beds';
import { isSafeImageUrl } from './firestoreSync';
import type { Currency, Property, PropertyType, Vibe } from '../types/shortstay';

export type SsrCatalogStatus = 'ok' | 'not-found' | 'unavailable';

export interface SsrBootstrap {
  path: string;
  status: SsrCatalogStatus;
  notFound: boolean;
  city?: string;
  properties: Property[];
  hasScript: boolean;
}

const VALID_TYPES = new Set<PropertyType>(['Apartment', 'Homes', 'Hotel', 'Lodge', 'Villa']);
const VALID_VIBES = new Set<Vibe>(['beach', 'safari', 'city', 'culture']);

function ssrRecordToProperty(raw: unknown): Property | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  const id = typeof data.id === 'string' ? data.id.trim() : '';
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  if (!id || !name) return null;

  const city = typeof data.city === 'string' && data.city.trim() ? data.city.trim() : 'Dar es Salaam';
  const area = typeof data.area === 'string' && data.area.trim() ? data.area.trim() : city;
  const region = typeof data.region === 'string' && data.region.trim() ? data.region.trim() : city;
  const address =
    typeof data.address === 'string' && data.address.trim() ? data.address.trim() : `${area}, ${city}`;
  const rawType = typeof data.type === 'string' ? data.type : 'Apartment';
  const type: PropertyType = VALID_TYPES.has(rawType as PropertyType)
    ? (rawType as PropertyType)
    : 'Apartment';
  const rawVibe = typeof data.vibe === 'string' ? data.vibe : 'city';
  const vibe: Vibe = VALID_VIBES.has(rawVibe as Vibe) ? (rawVibe as Vibe) : 'city';
  const currency: Currency = data.currency === 'TZS' ? 'TZS' : 'USD';
  const base = Number(data.basePrice) > 0 ? Number(data.basePrice) : 60;
  const cleaningFeeUSD = Number(data.cleaningFee) >= 0 ? Number(data.cleaningFee) : 0;
  const maxGuests = Number(data.maxGuests) > 0 ? Math.round(Number(data.maxGuests)) : 4;
  const bedrooms =
    typeof data.bedrooms === 'number' && Number.isFinite(data.bedrooms) && data.bedrooms >= 0
      ? Math.round(data.bedrooms)
      : 1;
  const bathrooms =
    typeof data.bathrooms === 'number' && Number.isFinite(data.bathrooms) && data.bathrooms > 0
      ? Math.round(data.bathrooms)
      : 1;
  const quality = Number(data.quality) > 0 ? Math.min(5, Math.max(1, Math.round(Number(data.quality)))) : 4;
  const number = typeof data.number === 'string' && data.number.trim() ? data.number.trim() : 'MZ-DAR-000900';
  const bedTypes = cleanBedTypes(data.bedTypes);
  const amenities = Array.isArray(data.amenities)
    ? data.amenities.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 30)
    : [];
  const imageUrls = Array.isArray(data.imageUrls)
    ? data.imageUrls.filter((x): x is string => typeof x === 'string' && isSafeImageUrl(x)).slice(0, 12)
    : [];
  const about = typeof data.about === 'string' && data.about.trim()
    ? data.about.trim()
    : `${name} in ${area}, ${city}.`;

  return {
    id,
    name,
    number,
    type,
    city,
    region,
    area,
    address,
    lat: -6.77,
    lng: 39.27,
    quality,
    seedScore: 0,
    seedCount: 0,
    vibe,
    palette: id.length % 9,
    status: 'open',
    currency,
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
    hostId: '',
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
    facilities: { General: amenities.length ? amenities : [] },
    about,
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
    approvalStatus: 'approved',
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

let cachedBootstrap: SsrBootstrap | null = null;

export function readSsrBootstrap(): SsrBootstrap {
  if (cachedBootstrap) return cachedBootstrap;

  const empty: SsrBootstrap = {
    path: '',
    status: 'unavailable',
    notFound: false,
    properties: [],
    hasScript: false,
  };

  if (typeof document === 'undefined') {
    cachedBootstrap = empty;
    return cachedBootstrap;
  }

  const el = document.getElementById('__SHORTSTAY_DATA__');
  if (!el || !el.textContent) {
    cachedBootstrap = empty;
    return cachedBootstrap;
  }

  try {
    const parsed = JSON.parse(el.textContent) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      cachedBootstrap = empty;
      return cachedBootstrap;
    }
    const rawProps = Array.isArray(parsed.properties) ? parsed.properties : [];
    const properties: Property[] = [];
    for (const item of rawProps) {
      const prop = ssrRecordToProperty(item);
      if (prop) properties.push(prop);
    }
    const rawStatus = parsed.status;
    const status: SsrCatalogStatus =
      rawStatus === 'ok' || rawStatus === 'not-found' || rawStatus === 'unavailable'
        ? rawStatus
        : properties.length > 0
          ? 'ok'
          : 'unavailable';

    cachedBootstrap = {
      path: typeof parsed.path === 'string' ? parsed.path : '',
      status,
      notFound: parsed.notFound === true,
      city: typeof parsed.city === 'string' ? parsed.city : undefined,
      properties,
      hasScript: true,
    };
    return cachedBootstrap;
  } catch {
    cachedBootstrap = empty;
    return cachedBootstrap;
  }
}
