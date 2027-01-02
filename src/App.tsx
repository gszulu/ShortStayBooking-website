import React from 'react';
import {
  Building2,
  Calendar,
  ChevronDown,
  Heart,
  LogOut,
  MessageSquare,
  Search,
  ShieldCheck,
  Sun,
  User,
  BookOpen,
} from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CurrencyModal, GuestModal } from './components/ui';
import { AuthPage, EmailLinkPage } from './pages/AuthPage';
import { HelpPage, HomePage, PropertyPage, SearchPage } from './pages/PublicPages';
import { BookedPage, CheckoutPage, PayPage } from './pages/CheckoutPages';
import {
  GuestMessagesPage,
  ProfilePage,
  TripDetailPage,
  TripsPage,
  WishlistPage,
} from './pages/AccountPages';
import {
  HostCalendarPage,
  HostInboxPage,
  HostInsightsPage,
  HostListingsPage,
  HostPayoutsPage,
  HostReservationsPage,
  HostReviewsPage,
  HostTodayPage,
} from './pages/HostPages';
import { HostActivationPage, HostOnboardingPage, ListPropertyLandingPage } from './pages/OnboardingPages';
import { AdminExtranetPage } from './pages/AdminPages';
import { cityToSlug, routeToPath } from './lib/routes';

function Header() {
  const {
    S,
    zone,
    hostProperty,
    setHostProperty,
    toast,
    go,
    setAuthIntent,
    setCurrencyModalOpen,
    signOutUser,
    firebaseUser,
    isSuperAdminSignedIn,
  } = useApp();
  const me = S.me;
  const mineP = S.properties.filter((p) => Boolean(me.userId) && p.hostId === me.userId);
  const currentUser = S.users.find((u) => u.id === me.userId) || S.users[0];

  const handleListPropertyClick = () => {
    if (!me.signedIn || !firebaseUser) {
      setAuthIntent('list-property');
      go('signin');
      return;
    }
    if (!me.hostActivated) {
      go('host-activation');
      return;
    }
    go('host');
  };

  if (zone === 'admin') {
    return null;
  }

  if (zone === 'host') {
    return (
      <header className="sticky top-0 z-30 bg-[#FAFAFA]/90 backdrop-blur border-b border-[#E2E8F0]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <a href="/" className="font-display text-xl font-bold whitespace-nowrap shrink-0 text-[#003B95]">
              ShortStay.com
            </a>
            <a href="/" className="hidden sm:inline text-xs font-semibold text-[#475569] hover:text-[#0F172A]">
              Guest site
            </a>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <select
              aria-label="Switch property"
              value={hostProperty}
              onChange={(e) => setHostProperty(e.target.value)}
              className="min-h-[38px] max-w-[190px] px-3 rounded-[10px] border border-[#E2E8F0] bg-white text-sm font-medium"
            >
              {mineP.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <a
              href="/host/inbox"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-[#0F172A] hover:underline whitespace-nowrap"
            >
              <MessageSquare className="w-4 h-4" />
              Inbox
            </a>
            <a
              href="/profile"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-[#0F172A] hover:underline whitespace-nowrap"
            >
              <User className="w-4 h-4" />
              Account
            </a>
            {isSuperAdminSignedIn && (
              <button
                type="button"
                onClick={() => go('admin')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#0B1F3A] text-white text-xs sm:text-sm font-semibold hover:bg-[#142F56] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                Super Admin
              </button>
            )}
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-30 bg-[#EFEAE1]/95 backdrop-blur-md text-[#000000] border-b border-black/15">
      <div className="max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <a href="/" className="font-display text-xl sm:text-2xl font-bold text-[#000000] whitespace-nowrap shrink-0">
          ShortStay<span className="text-[#369BED]">.com</span>
        </a>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setCurrencyModalOpen(true)}
            aria-label="Currency converter"
            className="min-h-[38px] px-3 rounded-[6px] text-sm font-semibold text-[#000000]/80 hover:text-[#000000] hover:bg-black/5 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <span className="tabular-nums">{me.currency || 'USD'}</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-80" />
          </button>

          {!me.signedIn || !firebaseUser ? (
            <>
              <button
                type="button"
                onClick={handleListPropertyClick}
                className="hidden sm:inline-flex min-h-[38px] px-3 rounded-[6px] text-sm font-semibold text-[#000000]/80 hover:text-[#000000] hover:bg-black/5 items-center cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                List your property
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthIntent(null);
                  go('register');
                }}
                className="min-h-[38px] px-3.5 rounded-[4px] border border-[#000000] bg-transparent text-[#000000] hover:bg-[#000000] hover:text-[#EFEAE1] text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                Register
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthIntent(null);
                  go('signin');
                }}
                className="min-h-[38px] px-3.5 rounded-[4px] bg-[#369BED] text-[#000000] hover:bg-[#228BE6] text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                Sign in
              </button>
            </>
          ) : (
            <>
              {!me.hostActivated ? (
                <button
                  type="button"
                  onClick={handleListPropertyClick}
                  className="min-h-[38px] px-3.5 rounded-[4px] bg-[#369BED] hover:bg-[#228BE6] text-[#000000] text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  Activate your Hosting Account
                </button>
              ) : (
                <a
                  href="/host"
                  className="min-h-[38px] px-3.5 rounded-[4px] bg-[#369BED] hover:bg-[#228BE6] text-[#000000] text-xs sm:text-sm font-semibold inline-flex items-center whitespace-nowrap shrink-0 transition-colors"
                >
                  Host dashboard
                </a>
              )}
              {isSuperAdminSignedIn && (
                <button
                  type="button"
                  onClick={() => go('admin')}
                  className="min-h-[38px] px-3 rounded-[4px] bg-[#0B1F3A] hover:bg-[#142F56] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span className="hidden xs:inline sm:inline">Super Admin</span>
                </button>
              )}
              <a
                href="/trips"
                className="min-h-[38px] px-3 rounded-[4px] border border-black/15 bg-white text-[#000000] hover:bg-[#E6F3FD] text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <User className="w-4 h-4" />
                <span className="hidden sm:inline">{currentUser.name.split(' ')[0]}</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  void signOutUser().then(() => {
                    toast('Signed out');
                    go('home');
                  });
                }}
                aria-label="Sign out"
                className="hidden sm:inline-flex min-h-[38px] px-2.5 rounded-[4px] text-[#5A6472] hover:text-[#000000] hover:bg-black/5 items-center cursor-pointer shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

function MobileTabBar() {
  const { zone, route } = useApp();

  if (zone === 'admin') {
    return null;
  }

  const items: Array<{ href: string; label: string; Icon: React.ComponentType<{ className?: string }> }> =
    zone === 'host'
      ? [
          { href: 'host', label: 'Today', Icon: Sun },
          { href: 'host-reservations', label: 'Bookings', Icon: BookOpen },
          { href: 'host-calendar', label: 'Calendar', Icon: Calendar },
          { href: 'host-inbox', label: 'Inbox', Icon: MessageSquare },
          { href: 'host-listings', label: 'Listings', Icon: Building2 },
        ]
      : [
          { href: 'home', label: 'Search', Icon: Search },
          { href: 'wishlist', label: 'Saved', Icon: Heart },
          { href: 'trips', label: 'Trips', Icon: BookOpen },
          { href: 'messages', label: 'Inbox', Icon: MessageSquare },
          { href: 'profile', label: 'Profile', Icon: User },
        ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-[#EFEAE1] border-t border-black/15 flex items-center py-1.5"
    >
      {items.map(({ href, label, Icon }) => {
        const active = route.name === href;
        return (
          <a
            key={href}
            href={routeToPath(href)}
            className={`flex-1 flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold ${
              active ? 'text-[#000000]' : 'text-[#5A6472]'
            }`}
          >
            <Icon className={`w-4 h-4 ${active ? 'text-[#369BED]' : ''}`} />
            <span>{label}</span>
          </a>
        );
      })}
    </nav>
  );
}

function Footer() {
  const { S, go, setAuthIntent, firebaseUser } = useApp();
  const activeDestinations = Array.from(
    new Set(
      S.properties
        .filter((p) => p.status === 'open')
        .map((p) => p.city.trim())
        .filter(Boolean)
    )
  ).sort((a, b) => a.localeCompare(b));

  return (
    <footer className="bg-[#000000] text-[#EFEAE1] border-t border-[#EFEAE1]/20 mt-12 pt-10 pb-24 sm:pb-10">
      <div className="max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="space-y-2">
            <h4 className="font-display font-bold text-[#EFEAE1]">
              ShortStay<span className="text-[#369BED]">.com</span>
            </h4>
            <p className="text-xs leading-relaxed text-[#EFEAE1]/70">
              Book apartments, villas and lodges across Tanzania.
            </p>
          </div>
          {activeDestinations.length > 0 && (
            <div className="space-y-1.5 text-sm">
              <h4 className="font-display font-semibold text-[#EFEAE1]/60 mb-2">Destinations</h4>
              {activeDestinations.map((city) => (
                <a
                  key={city}
                  href={`/destinations/${cityToSlug(city)}`}
                  className="block hover:text-[#369BED] transition-colors"
                >
                  {city}
                </a>
              ))}
            </div>
          )}
          <div className="space-y-1.5 text-sm">
            <h4 className="font-display font-semibold text-[#EFEAE1]/60 mb-2">Hosts &amp; Partners</h4>
            <button
              type="button"
              onClick={() => {
                if (!S.me.signedIn || !firebaseUser) {
                  setAuthIntent('list-property');
                  go('signin');
                } else if (!S.me.hostActivated) {
                  go('host-activation');
                } else {
                  go('host-onboarding');
                }
              }}
              className="block hover:text-[#369BED] cursor-pointer text-left transition-colors"
            >
              {S.me.signedIn && firebaseUser && !S.me.hostActivated
                ? 'Activate your Hosting Account'
                : 'List your property'}
            </button>
            {S.me.signedIn && firebaseUser && S.me.hostActivated && (
              <a href="/host" className="block hover:text-[#369BED] transition-colors">
                Host extranet
              </a>
            )}
          </div>
          <div className="space-y-1.5 text-sm">
            <h4 className="font-display font-semibold text-[#EFEAE1]/60 mb-2">Support</h4>
            <a href="/help" className="block hover:text-[#369BED] transition-colors">
              Help centre
            </a>
            <a href="/help" className="block hover:text-[#369BED] transition-colors">
              Cancellation options
            </a>
            <a href="/profile" className="block hover:text-[#369BED] transition-colors">
              Account &amp; preferences
            </a>
          </div>
        </div>

        <div className="border-t border-[#EFEAE1]/20 mt-8 pt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-[#EFEAE1]/60">
          <span>© 2026 ShortStay.com · Book apartments, villas and lodges across Tanzania.</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => go('admin')}
              className="hover:text-[#369BED] font-semibold cursor-pointer"
            >
              Admin sign in
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}

function RouterView() {
  const { route } = useApp();
  switch (route.name) {
    case 'home':
      return <HomePage />;
    case 'register':
      return <AuthPage initialMode="register" />;
    case 'signin':
    case 'auth':
      return <AuthPage initialMode="signin" />;
    case 'search':
      return <SearchPage />;
    case 'destinations':
      return <SearchPage cityParam={route.param} />;
    case 'stay':
      return <PropertyPage key={route.param} id={route.param} />;
    case 'help':
      return <HelpPage />;
    case 'checkout':
      return <CheckoutPage />;
    case 'pay':
      return <PayPage />;
    case 'booked':
      return <BookedPage key={route.param} bookingRef={route.param} />;
    case 'trips':
      return <TripsPage />;
    case 'trip':
      return <TripDetailPage key={route.param} bookingRef={route.param} />;
    case 'wishlist':
      return <WishlistPage />;
    case 'messages':
      return <GuestMessagesPage />;
    case 'profile':
      return <ProfilePage />;
    case 'host-activation':
      return <HostActivationPage />;
    case 'list-your-property':
      return <ListPropertyLandingPage />;
    case 'host-onboarding':
      return <HostOnboardingPage />;
    case 'host':
      return <HostTodayPage />;
    case 'host-reservations':
      return <HostReservationsPage />;
    case 'host-calendar':
      return <HostCalendarPage />;
    case 'host-listings':
      return <HostListingsPage />;
    case 'host-inbox':
      return <HostInboxPage />;
    case 'host-reviews':
      return <HostReviewsPage />;
    case 'host-payouts':
      return <HostPayoutsPage />;
    case 'host-insights':
      return <HostInsightsPage />;
    case 'admin':
    case 'admin-reservations':
    case 'admin-bookings':
    case 'admin-calendar':
    case 'admin-properties':
    case 'admin-complaints':
    case 'admin-refunds':
    case 'admin-payouts':
    case 'admin-users':
    case 'admin-inbox':
    case 'admin-reviews':
    case 'admin-content':
    case 'admin-settings':
    case 'admin-audit':
      return <AdminExtranetPage curRoute={route.name} />;
    case 'not-found':
    default:
      return (
        <div className="max-w-[720px] mx-auto px-4 py-16">
          <div className="bg-white border border-[#DBD6CE] rounded-[24px] p-10 text-center space-y-4">
            <h1 className="font-display text-3xl font-bold text-[#000000]">Page not found</h1>
            <p className="text-sm text-[#5A6472]">
              The page you requested does not exist or may have moved.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <a
                href="/"
                className="min-h-[42px] px-5 rounded-[6px] bg-[#369BED] hover:bg-[#228BE6] text-[#000000] font-semibold text-sm inline-flex items-center"
              >
                Back to home
              </a>
              <a
                href="/search"
                className="min-h-[42px] px-5 rounded-[6px] border border-[#000000] text-[#000000] hover:bg-[#000000] hover:text-[#EFEAE1] font-semibold text-sm inline-flex items-center"
              >
                Browse stays
              </a>
            </div>
          </div>
        </div>
      );
  }
}

function AppShell() {
  const { S, zone, toastMsg, emailLinkOpened } = useApp();
  const meRec = S.me.signedIn ? S.users.find((u) => u.id === S.me.userId) : undefined;
  return (
    <div className={`min-h-screen flex flex-col bg-[#EFEAE1] text-[#000000] ${zone === 'admin' ? '' : 'pb-16 sm:pb-0'}`}>
      <Header />
      {meRec?.suspended && (
        <div
          role="alert"
          className="bg-[#991B1B] text-white px-4 py-3 text-center text-sm font-semibold"
        >
          Your account is suspended{meRec.suspendedReason ? `: ${meRec.suspendedReason}` : ''}. You cannot create bookings, listings, messages, reviews, complaints, or refund requests until reinstated.
        </div>
      )}
      <main className="flex-1">
        {emailLinkOpened ? <EmailLinkPage /> : <RouterView />}
      </main>
      {zone === 'guest' && <Footer />}
      <MobileTabBar />
      <GuestModal />
      <CurrencyModal />
      {toastMsg && (
        <div
          role="status"
          className="fixed left-1/2 -translate-x-1/2 bottom-20 sm:bottom-8 z-50 bg-[#000000] text-[#EFEAE1] px-5 py-3 rounded-[10px] text-sm font-semibold shadow-lg max-w-[92vw]"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
