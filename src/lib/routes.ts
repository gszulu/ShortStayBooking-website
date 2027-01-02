export const CANONICAL_ORIGIN = 'https://masakicomfortbooking.com';

export const HOMEPAGE_TITLE =
  'Serviced Apartments & Short Stays in Dar es Salaam | ShortStay.com';

export const HOMEPAGE_DESCRIPTION =
  'Book serviced apartments, villas and short stays in Dar es Salaam and across Tanzania. Transparent USD and TZS pricing with direct booking requests.';

export interface RouteState {
  name: string;
  param: string;
}

const ADMIN_SUBROUTES: Record<string, string> = {
  reservations: 'admin-reservations',
  bookings: 'admin-reservations',
  calendar: 'admin-calendar',
  rates: 'admin-calendar',
  properties: 'admin-properties',
  listings: 'admin-properties',
  complaints: 'admin-complaints',
  refunds: 'admin-refunds',
  payouts: 'admin-payouts',
  users: 'admin-users',
  audit: 'admin-audit',
  inbox: 'admin-inbox',
  messages: 'admin-inbox',
  reviews: 'admin-reviews',
  content: 'admin-content',
  settings: 'admin-settings',
};

const HOST_SUBROUTES: Record<string, string> = {
  reservations: 'host-reservations',
  calendar: 'host-calendar',
  listings: 'host-listings',
  inbox: 'host-inbox',
  reviews: 'host-reviews',
  payouts: 'host-payouts',
  insights: 'host-insights',
  onboarding: 'host-onboarding',
  activation: 'host-activation',
};

const STATIC_PATHS: Record<string, string> = {
  home: '/',
  search: '/search',
  help: '/help',
  signin: '/signin',
  auth: '/signin',
  register: '/register',
  checkout: '/checkout',
  pay: '/pay',
  trips: '/trips',
  wishlist: '/wishlist',
  messages: '/messages',
  profile: '/profile',
  'list-your-property': '/list-your-property',
  'host-activation': '/host-activation',
  'host-onboarding': '/host-onboarding',
  host: '/host',
  admin: '/admin',
};

const STATIC_ROUTE_NAMES: Record<string, string> = {
  '/': 'home',
  '/search': 'search',
  '/help': 'help',
  '/signin': 'signin',
  '/register': 'register',
  '/checkout': 'checkout',
  '/pay': 'pay',
  '/trips': 'trips',
  '/wishlist': 'wishlist',
  '/messages': 'messages',
  '/profile': 'profile',
  '/list-your-property': 'list-your-property',
  '/host-activation': 'host-activation',
  '/host-onboarding': 'host-onboarding',
  '/host': 'host',
  '/admin': 'admin',
};

const LEGACY_PREFIXES: Array<{ prefix: string; name: string }> = [
  { prefix: 'stay-', name: 'stay' },
  { prefix: 'trip-', name: 'trip' },
  { prefix: 'booked-', name: 'booked' },
  { prefix: 'destinations-', name: 'destinations' },
];

export function cityToSlug(city: string): string {
  return city
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function slugToCityLabel(slug: string, knownCities: string[] = []): string {
  const normalized = cityToSlug(decodeSafe(slug));
  const match = knownCities.find((c) => cityToSlug(c) === normalized);
  if (match) return match;
  return normalized
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function decodeSafe(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function routeToPath(target: string): string {
  const clean = target.trim().replace(/^#/, '').replace(/^\/+/, '');
  if (!clean || clean === 'home') return '/';

  if (STATIC_PATHS[clean]) {
    return STATIC_PATHS[clean];
  }

  if (clean.startsWith('stay-')) {
    return `/stays/${encodeURIComponent(clean.slice('stay-'.length))}`;
  }
  if (clean.startsWith('stays/')) {
    return `/stays/${encodeURIComponent(decodeSafe(clean.slice('stays/'.length)))}`;
  }

  if (clean.startsWith('destinations-')) {
    const slug = cityToSlug(clean.slice('destinations-'.length));
    return slug ? `/destinations/${slug}` : '/search';
  }
  if (clean.startsWith('destinations/')) {
    const slug = cityToSlug(decodeSafe(clean.slice('destinations/'.length)));
    return slug ? `/destinations/${slug}` : '/search';
  }

  if (clean.startsWith('trip-')) {
    return `/trip/${encodeURIComponent(clean.slice('trip-'.length))}`;
  }
  if (clean.startsWith('trip/')) {
    return `/trip/${encodeURIComponent(decodeSafe(clean.slice('trip/'.length)))}`;
  }

  if (clean.startsWith('booked-')) {
    return `/booked/${encodeURIComponent(clean.slice('booked-'.length))}`;
  }
  if (clean.startsWith('booked/')) {
    return `/booked/${encodeURIComponent(decodeSafe(clean.slice('booked/'.length)))}`;
  }

  if (clean.startsWith('host-')) {
    const sub = clean.slice('host-'.length);
    return `/host/${sub}`;
  }
  if (clean.startsWith('host/')) {
    return `/${clean}`;
  }

  if (clean.startsWith('admin-')) {
    const sub = clean.slice('admin-'.length);
    return `/admin/${sub}`;
  }
  if (clean.startsWith('admin/')) {
    return `/${clean}`;
  }

  if (clean.startsWith('search?')) {
    return `/${clean}`;
  }

  return '/';
}

export function pathToRoute(pathname: string): RouteState {
  const normalized = (pathname || '/').replace(/\/+$/, '') || '/';

  if (STATIC_ROUTE_NAMES[normalized]) {
    return { name: STATIC_ROUTE_NAMES[normalized], param: '' };
  }

  if (normalized.startsWith('/stays/')) {
    const slug = decodeSafe(normalized.slice('/stays/'.length));
    if (slug && !slug.includes('/')) {
      return { name: 'stay', param: slug };
    }
    return { name: 'not-found', param: normalized };
  }

  if (normalized.startsWith('/destinations/')) {
    const slug = cityToSlug(decodeSafe(normalized.slice('/destinations/'.length)));
    if (slug && !normalized.slice('/destinations/'.length).includes('/')) {
      return { name: 'destinations', param: slug };
    }
    return { name: 'not-found', param: normalized };
  }

  if (normalized.startsWith('/trip/')) {
    const ref = decodeSafe(normalized.slice('/trip/'.length));
    if (ref && !ref.includes('/')) {
      return { name: 'trip', param: ref };
    }
    return { name: 'not-found', param: normalized };
  }

  if (normalized.startsWith('/booked/')) {
    const ref = decodeSafe(normalized.slice('/booked/'.length));
    if (ref && !ref.includes('/')) {
      return { name: 'booked', param: ref };
    }
    return { name: 'not-found', param: normalized };
  }

  if (normalized.startsWith('/host/')) {
    const sub = normalized.slice('/host/'.length).split('/')[0];
    if (HOST_SUBROUTES[sub] && !normalized.slice('/host/'.length).includes('/')) {
      return { name: HOST_SUBROUTES[sub], param: '' };
    }
    return { name: 'not-found', param: normalized };
  }

  if (normalized.startsWith('/admin/')) {
    const sub = normalized.slice('/admin/'.length).split('/')[0];
    if (ADMIN_SUBROUTES[sub] && !normalized.slice('/admin/'.length).includes('/')) {
      return { name: ADMIN_SUBROUTES[sub], param: '' };
    }
    return { name: 'admin', param: '' };
  }

  return { name: 'not-found', param: normalized };
}

export function legacyHashToPath(hash: string): string | null {
  if (!hash || hash === '#') return null;
  const raw = decodeSafe(hash.replace(/^#/, '')).trim();
  if (!raw) return null;

  if (raw === 'home') return '/';
  if (raw === 'destinations') return '/search';
  if (STATIC_PATHS[raw]) return STATIC_PATHS[raw];

  for (const { prefix, name } of LEGACY_PREFIXES) {
    if (raw.startsWith(prefix)) {
      const param = raw.slice(prefix.length);
      if (name === 'stay') return `/stays/${encodeURIComponent(param)}`;
      if (name === 'trip') return `/trip/${encodeURIComponent(param)}`;
      if (name === 'booked') return `/booked/${encodeURIComponent(param)}`;
      if (name === 'destinations') {
        const slug = cityToSlug(param);
        return slug ? `/destinations/${slug}` : '/search';
      }
    }
  }

  if (raw.startsWith('host-')) {
    const sub = raw.slice('host-'.length);
    return HOST_SUBROUTES[sub] ? `/host/${sub}` : '/host';
  }

  if (raw.startsWith('admin-')) {
    const sub = raw.slice('admin-'.length);
    return ADMIN_SUBROUTES[sub] ? `/admin/${sub}` : '/admin';
  }

  return null;
}

export function isNoIndexRoute(routeName: string): boolean {
  if (routeName.startsWith('admin') || routeName.startsWith('host')) {
    return true;
  }
  return [
    'profile',
    'trips',
    'trip',
    'messages',
    'wishlist',
    'checkout',
    'pay',
    'booked',
    'signin',
    'register',
    'auth',
    'list-your-property',
    'not-found',
  ].includes(routeName);
}
