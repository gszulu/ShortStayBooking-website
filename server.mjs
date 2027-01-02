import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(__dirname, 'dist');
const port = Number(process.env.PORT) || 8080;

const CANONICAL_ORIGIN = 'https://masakicomfortbooking.com';
const HOMEPAGE_TITLE =
  'Serviced Apartments & Short Stays in Dar es Salaam | ShortStay.com';
const HOMEPAGE_DESCRIPTION =
  'Book serviced apartments, villas and short stays in Dar es Salaam and across Tanzania. Transparent USD and TZS pricing with direct booking requests.';

const CACHE_TTL_MS = 60_000;
const FETCH_TIMEOUT_MS = 4_500;

const HOST_SUBROUTES = new Set([
  'reservations',
  'calendar',
  'listings',
  'inbox',
  'reviews',
  'payouts',
  'insights',
  'onboarding',
  'activation',
]);

const ADMIN_SUBROUTES = new Set([
  'reservations',
  'bookings',
  'calendar',
  'rates',
  'properties',
  'listings',
  'complaints',
  'refunds',
  'payouts',
  'users',
  'audit',
  'inbox',
  'messages',
  'reviews',
  'content',
  'settings',
]);

const NOINDEX_STATIC_PATHS = new Set([
  '/profile',
  '/trips',
  '/messages',
  '/wishlist',
  '/checkout',
  '/pay',
  '/signin',
  '/register',
  '/list-your-property',
  '/host-activation',
  '/host-onboarding',
  '/host',
  '/admin',
]);

const HELP_FAQS = [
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
    'Dar es Salaam and Zanzibar charge city tax per person per night. It is shown separately and paid at the property.',
  ],
  [
    'Commission for hosts',
    'ShortStay charges hosts a commission on paid bookings. Host payouts are sent manually by bank transfer or mobile money after payment verification.',
  ],
  [
    'Reviews',
    'Only guests with a completed stay can review. Hosts can reply publicly and report unfair reviews.',
  ],
];

function loadFirebaseConfig() {
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw);
    return {
      projectId: String(parsed.projectId || ''),
      databaseId: String(parsed.firestoreDatabaseId || '(default)'),
    };
  } catch {
    return { projectId: '', databaseId: '(default)' };
  }
}

const fbConfig = loadFirebaseConfig();

function readIndexTemplate() {
  try {
    return fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  } catch {
    return '<!doctype html><html lang="en"><head><meta charset="UTF-8" /><title>ShortStay.com</title></head><body><div id="root"></div></body></html>';
  }
}

const indexTemplate = readIndexTemplate();

function escHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeJsonLd(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function isSafeImageUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 500) return false;
  return trimmed.startsWith('https://') || (trimmed.startsWith('/') && !trimmed.startsWith('//'));
}

function toAbsoluteUrl(url) {
  if (!isSafeImageUrl(url)) return '';
  return url.startsWith('/') ? `${CANONICAL_ORIGIN}${url}` : url;
}

function cityToSlug(city) {
  return String(city ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function decodeSafe(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function unwrapFirestoreValue(field) {
  if (!field || typeof field !== 'object') return undefined;
  if ('stringValue' in field) return field.stringValue;
  if ('integerValue' in field) return Number(field.integerValue);
  if ('doubleValue' in field) return Number(field.doubleValue);
  if ('booleanValue' in field) return Boolean(field.booleanValue);
  if ('nullValue' in field) return null;
  if ('arrayValue' in field) {
    const vals = field.arrayValue?.values;
    return Array.isArray(vals) ? vals.map(unwrapFirestoreValue) : [];
  }
  if ('mapValue' in field) {
    const fields = field.mapValue?.fields || {};
    const out = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = unwrapFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function unwrapFirestoreDoc(doc) {
  const fields = doc?.fields || {};
  const data = {};
  for (const [k, v] of Object.entries(fields)) {
    data[k] = unwrapFirestoreValue(v);
  }
  return data;
}

function toPublicProperty(data) {
  const status = String(data.status || '');
  const approvalStatus = data.approvalStatus ? String(data.approvalStatus) : '';
  if (status !== 'open') return null;
  if (approvalStatus && approvalStatus !== 'approved') return null;

  const id = String(data.id || '').trim();
  const name = String(data.name || '').trim();
  if (!id || !name) return null;

  const city = String(data.city || 'Dar es Salaam').trim();
  const area = String(data.area || city).trim();
  const region = String(data.region || city).trim();
  const address = String(data.address || `${area}, ${city}`).trim();
  const type = String(data.type || 'Apartment').trim();
  const currency = data.currency === 'TZS' ? 'TZS' : 'USD';
  const basePriceUSD = Number(data.basePriceUSD);
  const cleaningFeeUSD = Number(data.cleaningFeeUSD);
  const maxGuests = Number(data.maxGuests);
  const bedrooms = typeof data.bedrooms === 'number' ? data.bedrooms : undefined;
  const bathrooms = typeof data.bathrooms === 'number' ? data.bathrooms : undefined;
  const quality = Number(data.quality);
  const about = typeof data.about === 'string' ? data.about.trim() : '';
  const amenities = Array.isArray(data.amenities)
    ? data.amenities
        .filter((x) => typeof x === 'string' && x.trim())
        .map((x) => x.trim())
        .slice(0, 30)
    : [];
  const imageUrls = Array.isArray(data.imageUrls)
    ? data.imageUrls
        .filter((x) => typeof x === 'string' && isSafeImageUrl(x))
        .map((x) => x.trim())
        .slice(0, 12)
    : [];

  const number = typeof data.number === 'string' && data.number.trim() ? data.number.trim().slice(0, 32) : '';
  const vibe = ['beach', 'safari', 'city', 'culture'].includes(String(data.vibe))
    ? String(data.vibe)
    : 'city';
  const bedTypes = Array.isArray(data.bedTypes)
    ? data.bedTypes
        .filter((x) => typeof x === 'string' && x.trim())
        .map((x) => x.trim().slice(0, 120))
        .slice(0, 50)
    : [];

  return {
    id,
    name,
    number,
    type,
    city,
    region,
    area,
    address,
    vibe,
    currency,
    basePrice: Number.isFinite(basePriceUSD) && basePriceUSD > 0 ? basePriceUSD : 0,
    cleaningFee: Number.isFinite(cleaningFeeUSD) && cleaningFeeUSD >= 0 ? cleaningFeeUSD : 0,
    maxGuests: Number.isFinite(maxGuests) && maxGuests > 0 ? Math.round(maxGuests) : undefined,
    bedrooms: Number.isFinite(bedrooms) && bedrooms >= 0 ? Math.round(bedrooms) : undefined,
    bathrooms: Number.isFinite(bathrooms) && bathrooms > 0 ? Math.round(bathrooms) : undefined,
    bedTypes,
    quality: Number.isFinite(quality) && quality > 0 ? Math.round(quality) : undefined,
    about,
    amenities,
    imageUrls,
  };
}

let catalogCache = { expiresAt: 0, loaded: false, properties: [], reviewStats: new Map() };

async function runFirestoreQuery(baseUrl, collectionId, fieldPath, value, limitCount) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(`${baseUrl}:runQuery`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
          where: {
            fieldFilter: {
              field: { fieldPath },
              op: 'EQUAL',
              value,
            },
          },
          limit: limitCount,
        },
      }),
    });
    if (!res.ok) return null;
    const rows = await res.json();
    if (!Array.isArray(rows)) return null;
    return rows.map((r) => r?.document).filter(Boolean);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function getPublicCatalog() {
  const now = Date.now();
  if (now < catalogCache.expiresAt) {
    return catalogCache;
  }
  if (!fbConfig.projectId) {
    return catalogCache;
  }

  const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fbConfig.projectId
  )}/databases/${encodeURIComponent(fbConfig.databaseId)}/documents`;

  const [propDocs, reviewDocs] = await Promise.all([
    runFirestoreQuery(base, 'properties', 'status', { stringValue: 'open' }, 100),
    runFirestoreQuery(base, 'reviews', 'published', { booleanValue: true }, 200),
  ]);

  const properties = [];
  let loaded = false;
  if (Array.isArray(propDocs)) {
    loaded = true;
    for (const d of propDocs) {
      const pub = toPublicProperty(unwrapFirestoreDoc(d));
      if (pub) properties.push(pub);
    }
  } else if (catalogCache.loaded) {
    // Keep last known good public catalog briefly if upstream blipped
    catalogCache.expiresAt = now + 10_000;
    return catalogCache;
  }

  const reviewStats = new Map();
  if (Array.isArray(reviewDocs)) {
    for (const d of reviewDocs) {
      const r = unwrapFirestoreDoc(d);
      if (r.published !== true) continue;
      const propertyId = String(r.propertyId || '').trim();
      const score = Number(r.score);
      if (!propertyId || !Number.isFinite(score) || score <= 0) continue;
      const prev = reviewStats.get(propertyId) || { sum: 0, count: 0 };
      prev.sum += score;
      prev.count += 1;
      reviewStats.set(propertyId, prev);
    }
  }

  catalogCache = {
    expiresAt: now + (loaded ? CACHE_TTL_MS : 5_000),
    loaded,
    properties,
    reviewStats,
  };
  return catalogCache;
}

function formatPrice(p) {
  if (!p.basePrice) return '';
  if (p.currency === 'TZS') {
    return `TZS ${Math.round(p.basePrice).toLocaleString('en-US')}`;
  }
  return `US$${Math.round(p.basePrice).toLocaleString('en-US')}`;
}

function activeCitiesFrom(properties) {
  const map = new Map();
  for (const p of properties) {
    const slug = cityToSlug(p.city);
    if (!slug) continue;
    const prev = map.get(slug);
    if (prev) {
      prev.count += 1;
    } else {
      map.set(slug, { name: p.city, slug, count: 1 });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}

function activeTypesFrom(properties) {
  const map = new Map();
  for (const p of properties) {
    const t = p.type;
    if (!t) continue;
    map.set(t, (map.get(t) || 0) + 1);
  }
  return Array.from(map.entries()).map(([type, count]) => ({ type, count }));
}

function buildHeadTags({ title, description, canonicalPath, robots, ogImage, jsonLd, bootstrapData }) {
  const canonicalUrl = `${CANONICAL_ORIGIN}${canonicalPath}`;
  const lines = [
    `<title>${escHtml(title)}</title>`,
    `<meta name="description" content="${escHtml(description)}" />`,
    `<meta name="robots" content="${escHtml(robots)}" />`,
    `<link rel="canonical" href="${escHtml(canonicalUrl)}" />`,
    `<meta property="og:title" content="${escHtml(title)}" />`,
    `<meta property="og:description" content="${escHtml(description)}" />`,
    `<meta property="og:url" content="${escHtml(canonicalUrl)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escHtml(title)}" />`,
    `<meta name="twitter:description" content="${escHtml(description)}" />`,
  ];
  const absImg = ogImage ? toAbsoluteUrl(ogImage) : '';
  if (absImg) {
    lines.push(`<meta property="og:image" content="${escHtml(absImg)}" />`);
    lines.push(`<meta name="twitter:image" content="${escHtml(absImg)}" />`);
  }
  if (jsonLd) {
    lines.push(`<script type="application/ld+json">${safeJsonLd(jsonLd)}</script>`);
  }
  if (bootstrapData) {
    lines.push(`<script id="__SHORTSTAY_DATA__" type="application/json">${safeJsonLd(bootstrapData)}</script>`);
  }
  return lines.join('\n    ');
}

function renderHtmlPage({
  title,
  description,
  canonicalPath,
  robots = 'index, follow',
  ogImage = '',
  jsonLd = null,
  bootstrapData = null,
  bodyHtml = '',
}) {
  let html = indexTemplate;
  // Strip default static SEO tags so each response has one exact set
  html = html.replace(/<title>[\s\S]*?<\/title>/i, '');
  html = html.replace(/<meta\s+name="(?:description|robots|twitter:[^"]+)"[^>]*\/?>/gi, '');
  html = html.replace(/<meta\s+property="og:[^"]+"[^>]*\/?>/gi, '');
  html = html.replace(/<link\s+rel="canonical"[^>]*\/?>/gi, '');

  const headBlock = buildHeadTags({ title, description, canonicalPath, robots, ogImage, jsonLd, bootstrapData });
  html = html.replace('</head>', `    ${headBlock}\n  </head>`);
  html = html.replace('<div id="root"></div>', `<div id="root">${bodyHtml}</div>`);
  return html;
}

function renderPropertyCardHtml(p) {
  const priceStr = formatPrice(p);
  const href = `/stays/${encodeURIComponent(p.id)}`;
  const img = p.imageUrls[0]
    ? `<img src="${escHtml(p.imageUrls[0])}" alt="${escHtml(p.name)}" class="w-full h-48 object-cover rounded-[12px]" />`
    : '';
  const summary = p.about ? `<p class="text-sm text-[#5A6472]">${escHtml(p.about.slice(0, 180))}</p>` : '';
  return `<article class="bg-white border border-[#DBD6CE] rounded-[12px] p-4 space-y-2">
    <a href="${escHtml(href)}" class="block space-y-2">
      ${img}
      <h3 class="font-display text-lg font-bold text-[#000000]">${escHtml(p.name)}</h3>
      <p class="text-xs text-[#5A6472]">${escHtml(p.type)} · ${escHtml(p.area)}, ${escHtml(p.city)}</p>
      ${summary}
      ${priceStr ? `<p class="text-sm font-bold text-[#000000]">${escHtml(priceStr)} / night</p>` : ''}
    </a>
  </article>`;
}

function renderShellHeader() {
  return `<header class="bg-[#EFEAE1] border-b border-black/15">
    <div class="max-w-[1140px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
      <a href="/" class="font-display text-xl font-bold text-[#000000]">ShortStay<span class="text-[#369BED]">.com</span></a>
      <nav class="flex items-center gap-4 text-sm font-semibold">
        <a href="/search" class="text-[#000000]">Search</a>
        <a href="/help" class="text-[#000000]">Help</a>
      </nav>
    </div>
  </header>`;
}

function renderHomeBody(properties) {
  const cities = activeCitiesFrom(properties);
  const types = activeTypesFrom(properties);
  const citiesHtml = cities.length
    ? `<section class="py-6">
        <h2 class="font-display text-2xl font-bold text-[#000000] mb-3">Choose destination</h2>
        <div class="flex flex-wrap gap-3">
          ${cities
            .map(
              (c) =>
                `<a href="/destinations/${escHtml(c.slug)}" class="bg-white border border-[#DBD6CE] rounded-[12px] px-4 py-3 text-sm font-semibold text-[#000000]">${escHtml(
                  c.name
                )} (${c.count})</a>`
            )
            .join('\n          ')}
        </div>
      </section>`
    : '';

  const typesHtml = types.length
    ? `<section class="py-6">
        <h2 class="font-display text-2xl font-bold text-[#000000] mb-3">Browse by property type</h2>
        <div class="flex flex-wrap gap-3">
          ${types
            .map(
              (t) =>
                `<a href="/search?type=${encodeURIComponent(t.type)}" class="bg-white border border-[#DBD6CE] rounded-[12px] px-4 py-3 text-sm font-semibold text-[#000000]">${escHtml(
                  t.type
                )} (${t.count})</a>`
            )
            .join('\n          ')}
        </div>
      </section>`
    : '';

  const listingsHtml = properties.length
    ? `<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        ${properties.slice(0, 12).map(renderPropertyCardHtml).join('\n        ')}
      </div>`
    : `<p class="text-sm text-[#5A6472]">No stays are currently open for booking.</p>`;

  return `${renderShellHeader()}
  <main class="max-w-[1140px] mx-auto px-4 sm:px-6 py-10 space-y-6">
    <section>
      <h1 class="font-display text-3xl sm:text-5xl font-bold text-[#000000]">Find your next stay in Tanzania</h1>
      <p class="text-base sm:text-xl text-[#000000]/75 mt-2">Serviced apartments, villas and short stays in Dar es Salaam and across Tanzania.</p>
    </section>
    ${citiesHtml}
    ${typesHtml}
    <section class="py-6">
      <h2 class="font-display text-2xl font-bold text-[#000000] mb-4">Available stays</h2>
      ${listingsHtml}
    </section>
  </main>`;
}

function buildVacationRentalJsonLd(p, reviewStat) {
  const url = `${CANONICAL_ORIGIN}/stays/${encodeURIComponent(p.id)}`;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'VacationRental',
    identifier: p.id,
    name: p.name,
    url,
    address: {
      '@type': 'PostalAddress',
      streetAddress: p.address,
      addressLocality: p.city,
      addressRegion: p.region,
      addressCountry: 'TZ',
    },
  };
  if (p.about) ld.description = p.about;
  const imgs = p.imageUrls.map(toAbsoluteUrl).filter(Boolean);
  if (imgs.length > 0) ld.image = imgs;

  const place = { '@type': 'Accommodation' };
  let hasPlaceDetails = false;
  if (p.maxGuests) {
    place.occupancy = { '@type': 'QuantitativeValue', value: p.maxGuests };
    hasPlaceDetails = true;
  }
  if (p.bedrooms !== undefined) {
    place.numberOfBedrooms = p.bedrooms;
    hasPlaceDetails = true;
  }
  if (p.bathrooms !== undefined) {
    place.numberOfBathroomsTotal = p.bathrooms;
    hasPlaceDetails = true;
  }
  if (p.amenities.length > 0) {
    place.amenityFeature = p.amenities.map((name) => ({
      '@type': 'LocationFeatureSpecification',
      name,
      value: true,
    }));
    hasPlaceDetails = true;
  }
  if (hasPlaceDetails) {
    ld.containsPlace = place;
  }

  if (p.basePrice > 0) {
    ld.offers = {
      '@type': 'Offer',
      url,
      price: p.basePrice,
      priceCurrency: p.currency,
      availability: 'https://schema.org/InStock',
    };
  }

  // Only include aggregateRating if real published Firestore reviews exist
  if (reviewStat && reviewStat.count > 0) {
    ld.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number((reviewStat.sum / reviewStat.count).toFixed(1)),
      reviewCount: reviewStat.count,
      bestRating: 10,
      worstRating: 1,
    };
  }

  return ld;
}

function renderPropertyBody(p) {
  const priceStr = formatPrice(p);
  const photosHtml = p.imageUrls
    .map(
      (url, i) =>
        `<img src="${escHtml(url)}" alt="${escHtml(p.name)} — photo ${i + 1}" class="w-full h-64 object-cover rounded-[12px]" />`
    )
    .join('\n      ');
  const amenitiesHtml = p.amenities.length
    ? `<section class="space-y-2">
        <h2 class="font-display text-2xl font-bold text-[#000000]">Amenities</h2>
        <ul class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-[#000000]">
          ${p.amenities.map((a) => `<li>${escHtml(a)}</li>`).join('\n          ')}
        </ul>
      </section>`
    : '';
  const specs = [
    p.maxGuests ? `Sleeps up to ${p.maxGuests}` : '',
    p.bedrooms !== undefined ? `${p.bedrooms} bedroom${p.bedrooms === 1 ? '' : 's'}` : '',
    p.bathrooms ? `${p.bathrooms} bathroom${p.bathrooms === 1 ? '' : 's'}` : '',
  ].filter(Boolean);

  return `${renderShellHeader()}
  <main class="max-w-[1140px] mx-auto px-4 sm:px-6 py-8 space-y-6">
    <div>
      <p class="text-xs font-semibold text-[#5A6472]">${escHtml(p.type)} · ${escHtml(p.area)}, ${escHtml(p.city)}</p>
      <h1 class="font-display text-3xl sm:text-4xl font-bold text-[#000000] mt-1">${escHtml(p.name)}</h1>
      <p class="text-sm text-[#5A6472] mt-1">${escHtml(p.address)}</p>
      ${priceStr ? `<p class="text-lg font-bold text-[#000000] mt-2">From ${escHtml(priceStr)} / night</p>` : ''}
      ${specs.length ? `<p class="text-sm text-[#5A6472] mt-1">${escHtml(specs.join(' · '))}</p>` : ''}
    </div>
    ${photosHtml ? `<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">${photosHtml}</div>` : ''}
    ${p.about ? `<section class="space-y-2"><h2 class="font-display text-2xl font-bold text-[#000000]">About this property</h2><p class="text-base text-[#000000] leading-relaxed">${escHtml(p.about)}</p></section>` : ''}
    ${amenitiesHtml}
    <p><a href="/destinations/${escHtml(cityToSlug(p.city))}" class="text-sm font-semibold text-[#1B6EB5]">More stays in ${escHtml(p.city)}</a></p>
  </main>`;
}

function renderListBody(heading, subtitle, properties) {
  return `${renderShellHeader()}
  <main class="max-w-[1140px] mx-auto px-4 sm:px-6 py-8 space-y-6">
    <div>
      <h1 class="font-display text-3xl font-bold text-[#000000]">${escHtml(heading)}</h1>
      <p class="text-sm text-[#5A6472] mt-1">${escHtml(subtitle)}</p>
    </div>
    ${
      properties.length
        ? `<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">${properties
            .map(renderPropertyCardHtml)
            .join('\n      ')}</div>`
        : `<p class="text-sm text-[#5A6472]">No stays match your search right now.</p>`
    }
  </main>`;
}

function renderHelpBody() {
  return `${renderShellHeader()}
  <main class="max-w-[820px] mx-auto px-4 sm:px-6 py-10 space-y-4">
    <h1 class="font-display text-3xl sm:text-4xl font-bold text-[#000000]">Help and policies</h1>
    ${HELP_FAQS.map(
      ([q, a]) => `<section class="bg-white border border-[#DBD6CE] rounded-[16px] p-5 space-y-1">
        <h2 class="font-display text-lg font-bold text-[#000000]">${escHtml(q)}</h2>
        <p class="text-sm text-[#5A6472]">${escHtml(a)}</p>
      </section>`
    ).join('\n    ')}
  </main>`;
}

function renderNotFoundBody() {
  return `${renderShellHeader()}
  <main class="max-w-[720px] mx-auto px-4 py-16 text-center space-y-4">
    <h1 class="font-display text-3xl font-bold text-[#000000]">Page not found</h1>
    <p class="text-sm text-[#5A6472]">The page you requested does not exist or may have moved.</p>
    <p><a href="/" class="text-sm font-semibold text-[#1B6EB5]">Back to ShortStay.com</a></p>
  </main>`;
}

function isNoIndexPath(pathname) {
  if (NOINDEX_STATIC_PATHS.has(pathname)) return true;
  if (pathname.startsWith('/trip/')) {
    const rest = pathname.slice('/trip/'.length);
    return Boolean(rest && !rest.includes('/'));
  }
  if (pathname.startsWith('/booked/')) {
    const rest = pathname.slice('/booked/'.length);
    return Boolean(rest && !rest.includes('/'));
  }
  if (pathname.startsWith('/host/')) {
    const sub = pathname.slice('/host/'.length);
    return HOST_SUBROUTES.has(sub);
  }
  if (pathname.startsWith('/admin/')) {
    const sub = pathname.slice('/admin/'.length);
    return ADMIN_SUBROUTES.has(sub);
  }
  return false;
}

function sendHtml(res, statusCode, html, noindex = false) {
  res.status(statusCode);
  res.set({
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  if (noindex) {
    res.set('X-Robots-Tag', 'noindex, nofollow');
  }
  res.send(html);
}

const app = express();

app.get('/robots.txt', (_req, res) => {
  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /profile',
    'Disallow: /trips',
    'Disallow: /trip/',
    'Disallow: /messages',
    'Disallow: /wishlist',
    'Disallow: /checkout',
    'Disallow: /pay',
    'Disallow: /booked/',
    'Disallow: /host',
    'Disallow: /signin',
    'Disallow: /register',
    'Disallow: /list-your-property',
    `Sitemap: ${CANONICAL_ORIGIN}/sitemap.xml`,
    '',
  ].join('\n');
  res
    .status(200)
    .set({
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    })
    .send(body);
});

app.get('/sitemap.xml', async (_req, res) => {
  const { properties } = await getPublicCatalog();
  const cities = activeCitiesFrom(properties);
  const urls = [
    `${CANONICAL_ORIGIN}/`,
    `${CANONICAL_ORIGIN}/help`,
    ...cities.map((c) => `${CANONICAL_ORIGIN}/destinations/${encodeURIComponent(c.slug)}`),
    ...properties.map((p) => `${CANONICAL_ORIGIN}/stays/${encodeURIComponent(p.id)}`),
  ];

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map((loc) => `  <url><loc>${escXml(loc)}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n');

  res
    .status(200)
    .set({
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    })
    .send(xml);
});

app.get('/index.html', (_req, res) => {
  res.redirect(301, '/');
});

app.use(express.static(dist, { index: false }));

// A missing build file must be a real 404, not the home page.
app.use('/assets', (_req, res) => res.status(404).type('text/plain').send('Not found'));

app.get('*', async (req, res) => {
  const rawPath = req.path || '/';
  const pathname = rawPath.replace(/\/+$/, '') || '/';

  // Private / authenticated / checkout / admin routes: noindex, zero private data in HTML
  if (isNoIndexPath(pathname)) {
    const html = renderHtmlPage({
      title: pathname.startsWith('/admin')
        ? 'ShortStay Extranet · Partner & Admin Console'
        : 'ShortStay.com',
      description: 'ShortStay.com account and booking page.',
      canonicalPath: pathname,
      robots: 'noindex, nofollow',
      bodyHtml: '',
    });
    return sendHtml(res, 200, html, true);
  }

  const { loaded, properties, reviewStats } = await getPublicCatalog();

  if (pathname === '/') {
    const firstImg = properties.find((p) => p.imageUrls[0])?.imageUrls[0] || '';
    const html = renderHtmlPage({
      title: HOMEPAGE_TITLE,
      description: HOMEPAGE_DESCRIPTION,
      canonicalPath: '/',
      ogImage: firstImg,
      bootstrapData: {
        path: '/',
        status: loaded ? 'ok' : 'unavailable',
        notFound: false,
        properties,
      },
      bodyHtml: renderHomeBody(properties),
    });
    return sendHtml(res, 200, html, false);
  }

  if (pathname === '/help') {
    const html = renderHtmlPage({
      title: 'Help & Policies | ShortStay.com',
      description:
        'How bookings, cancellations, city tax, host commissions, and reviews work on ShortStay.com.',
      canonicalPath: '/help',
      bootstrapData: {
        path: '/help',
        status: loaded ? 'ok' : 'unavailable',
        notFound: false,
        properties,
      },
      bodyHtml: renderHelpBody(),
    });
    return sendHtml(res, 200, html, false);
  }

  if (pathname === '/search') {
    const destQuery = typeof req.query.dest === 'string' ? req.query.dest.trim().toLowerCase() : '';
    const typeQuery = typeof req.query.type === 'string' ? req.query.type.trim() : '';
    const filtered = properties.filter((p) => {
      if (destQuery) {
        const hay = `${p.name} ${p.city} ${p.area} ${p.region}`.toLowerCase();
        if (!hay.includes(destQuery)) return false;
      }
      if (typeQuery && p.type.toLowerCase() !== typeQuery.toLowerCase()) return false;
      return true;
    });
    const heading = destQuery
      ? `Stays in ${req.query.dest}`
      : typeQuery
        ? `${typeQuery} stays in Tanzania`
        : 'Search stays in Tanzania';
    const html = renderHtmlPage({
      title: `${heading} | ShortStay.com`,
      description: `Browse ${filtered.length} available stay${filtered.length === 1 ? '' : 's'} on ShortStay.com.`,
      canonicalPath: '/search',
      ogImage: filtered.find((p) => p.imageUrls[0])?.imageUrls[0] || '',
      bootstrapData: {
        path: '/search',
        status: loaded ? 'ok' : 'unavailable',
        notFound: false,
        properties,
      },
      bodyHtml: renderListBody(
        heading,
        `${filtered.length} published propert${filtered.length === 1 ? 'y' : 'ies'}`,
        filtered
      ),
    });
    return sendHtml(res, 200, html, false);
  }

  if (pathname.startsWith('/destinations/')) {
    const rawSlug = pathname.slice('/destinations/'.length);
    if (!rawSlug || rawSlug.includes('/')) {
      const html = renderHtmlPage({
        title: 'Page Not Found | ShortStay.com',
        description: 'The requested page could not be found on ShortStay.com.',
        canonicalPath: pathname,
        robots: 'noindex, nofollow',
        bootstrapData: {
          path: pathname,
          status: 'not-found',
          notFound: true,
          properties: [],
        },
        bodyHtml: renderNotFoundBody(),
      });
      return sendHtml(res, 404, html, true);
    }
    const slug = cityToSlug(decodeSafe(rawSlug));
    const matches = properties.filter(
      (p) => cityToSlug(p.city) === slug || cityToSlug(p.area) === slug
    );
    if (matches.length === 0) {
      if (!loaded) {
        const html = renderHtmlPage({
          title: 'Stays | ShortStay.com',
          description: 'Loading stays for this destination.',
          canonicalPath: `/destinations/${encodeURIComponent(slug)}`,
          robots: 'index, follow',
          bootstrapData: {
            path: pathname,
            status: 'unavailable',
            notFound: false,
            properties: [],
          },
          bodyHtml: renderListBody(
            'Loading destination',
            'Please try again in a moment.',
            []
          ),
        });
        res.set('Retry-After', '30');
        return sendHtml(res, 503, html, false);
      }
      const html = renderHtmlPage({
        title: 'Destination Not Found | ShortStay.com',
        description: 'No published stays were found for this destination.',
        canonicalPath: `/destinations/${encodeURIComponent(slug)}`,
        robots: 'noindex, nofollow',
        bootstrapData: {
          path: pathname,
          status: 'not-found',
          notFound: true,
          properties: [],
        },
        bodyHtml: renderNotFoundBody(),
      });
      return sendHtml(res, 404, html, true);
    }
    const cityName = matches[0].city;
    const html = renderHtmlPage({
      title: `Stays & Serviced Apartments in ${cityName} | ShortStay.com`,
      description: `Browse ${matches.length} available apartment${matches.length === 1 ? '' : 's'}, villa${matches.length === 1 ? '' : 's'} and short stays in ${cityName}. Compare nightly prices in USD and TZS.`,
      canonicalPath: `/destinations/${encodeURIComponent(cityToSlug(cityName))}`,
      ogImage: matches.find((p) => p.imageUrls[0])?.imageUrls[0] || '',
      bootstrapData: {
        path: pathname,
        status: 'ok',
        notFound: false,
        city: cityName,
        properties: matches,
      },
      bodyHtml: renderListBody(
        `Stays in ${cityName}`,
        `${matches.length} available propert${matches.length === 1 ? 'y' : 'ies'} in ${cityName}.`,
        matches
      ),
    });
    return sendHtml(res, 200, html, false);
  }

  if (pathname.startsWith('/stays/')) {
    const rawSlug = pathname.slice('/stays/'.length);
    if (!rawSlug || rawSlug.includes('/')) {
      const html = renderHtmlPage({
        title: 'Page Not Found | ShortStay.com',
        description: 'The requested page could not be found on ShortStay.com.',
        canonicalPath: pathname,
        robots: 'noindex, nofollow',
        bootstrapData: {
          path: pathname,
          status: 'not-found',
          notFound: true,
          properties: [],
        },
        bodyHtml: renderNotFoundBody(),
      });
      return sendHtml(res, 404, html, true);
    }
    const slug = decodeSafe(rawSlug);
    const prop = properties.find((p) => p.id === slug);
    if (!prop) {
      if (!loaded) {
        const html = renderHtmlPage({
          title: 'ShortStay.com',
          description: 'Listing details are temporarily unavailable.',
          canonicalPath: `/stays/${encodeURIComponent(slug)}`,
          robots: 'index, follow',
          bootstrapData: {
            path: pathname,
            status: 'unavailable',
            notFound: false,
            properties: [],
          },
          bodyHtml: renderListBody(
            'Loading listing',
            'Listing details are temporarily unavailable. Please try again in a moment.',
            []
          ),
        });
        res.set('Retry-After', '30');
        return sendHtml(res, 503, html, false);
      }
      const html = renderHtmlPage({
        title: 'Listing Not Found | ShortStay.com',
        description: 'This listing could not be found or is no longer available.',
        canonicalPath: `/stays/${encodeURIComponent(slug)}`,
        robots: 'noindex, nofollow',
        bootstrapData: {
          path: pathname,
          status: 'not-found',
          notFound: true,
          properties: [],
        },
        bodyHtml: renderNotFoundBody(),
      });
      return sendHtml(res, 404, html, true);
    }
    const description = (prop.about || `${prop.type} in ${prop.area}, ${prop.city}.`)
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160);
    const jsonLd = buildVacationRentalJsonLd(prop, reviewStats.get(prop.id));
    const html = renderHtmlPage({
      title: `${prop.name} — ${prop.area}, ${prop.city} | ShortStay.com`,
      description,
      canonicalPath: `/stays/${encodeURIComponent(prop.id)}`,
      ogImage: prop.imageUrls[0] || '',
      jsonLd,
      bootstrapData: {
        path: pathname,
        status: 'ok',
        notFound: false,
        properties: [prop],
      },
      bodyHtml: renderPropertyBody(prop),
    });
    return sendHtml(res, 200, html, false);
  }

  // Unknown URL -> HTTP 404
  const html = renderHtmlPage({
    title: 'Page Not Found | ShortStay.com',
    description: 'The requested page could not be found on ShortStay.com.',
    canonicalPath: pathname,
    robots: 'noindex, nofollow',
    bootstrapData: {
      path: pathname,
      status: 'not-found',
      notFound: true,
      properties: [],
    },
    bodyHtml: renderNotFoundBody(),
  });
  return sendHtml(res, 404, html, true);
});

app.listen(port, '0.0.0.0', () => console.log(`Listening on ${port}`));
