import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  ClipboardList,
  LayoutDashboard,
  Lock,
  LogOut,
  MailCheck,
  Menu,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  Star,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isSuperAdminEmail } from '../lib/firebase';
import { AdminAuditLog } from '../components/admin/AdminAuditLog';
import { AdminCalendar } from '../components/admin/AdminCalendar';
import { AdminComplaints } from '../components/admin/AdminComplaints';
import { AdminInboxReviews } from '../components/admin/AdminInboxReviews';
import { AdminOverview } from '../components/admin/AdminOverview';
import { AdminPayouts } from '../components/admin/AdminPayouts';
import { AdminProperties } from '../components/admin/AdminProperties';
import { AdminRefunds } from '../components/admin/AdminRefunds';
import { AdminReservations } from '../components/admin/AdminReservations';
import { AdminUsers } from '../components/admin/AdminUsers';

type AdminNavItem = {
  route: string;
  label: string;
  shortLabel: string;
  Icon: React.ComponentType<{ className?: string }>;
  badgeCount?: number;
};

function mapAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : 'Sign-in failed';
  if (msg.includes('popup-closed-by-user')) return 'Google sign-in was cancelled.';
  if (msg.includes('popup-blocked')) return 'Popup blocked. Allow popups for this site and try again.';
  if (msg.includes('operation-not-allowed')) return 'Email/password sign-in is disabled. Use Continue with Google.';
  if (msg.includes('invalid-credential') || msg.includes('wrong-password') || msg.includes('user-not-found')) {
    return 'Invalid administrator email or password.';
  }
  return 'Unable to sign in. Check your credentials or use Google sign-in.';
}

function AdminLoginScreen() {
  const { go, toast, signInWithGoogle, signInWithEmail } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const profile = await signInWithGoogle();
      if (!isSuperAdminEmail(profile.email)) {
        setErrorMsg('Access restricted. This account is not authorized for Super Admin access.');
      } else {
        toast(`Signed in as ${profile.displayName}`);
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setErrorMsg('Enter your Super Admin email and password.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const profile = await signInWithEmail(cleanEmail, password);
      if (!isSuperAdminEmail(profile.email || cleanEmail)) {
        setErrorMsg('Access restricted. This account is not authorized for Super Admin access.');
      } else {
        toast(`Signed in as ${profile.displayName}`);
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#00224F] flex flex-col justify-between px-4 py-8">
      <div className="max-w-[1200px] w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5 text-white">
          <div className="w-8 h-8 rounded-[8px] bg-[#006CE4] flex items-center justify-center font-display font-bold text-sm">
            S
          </div>
          <div>
            <div className="font-display font-bold text-base leading-none">ShortStay Extranet</div>
            <div className="text-[11px] text-[#94A3B8] mt-0.5">admin.shortstay.com</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => go('home')}
          className="min-h-[38px] px-3.5 rounded-[8px] border border-white/20 text-xs font-semibold text-white hover:bg-white/10 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to ShortStay.com
        </button>
      </div>

      <div className="max-w-[440px] w-full mx-auto my-8 bg-white rounded-[14px] border border-[#E2E8F0] p-6 sm:p-8 shadow-xl space-y-5">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[#EFF6FF] text-[#003B95] text-xs font-semibold">
            <Lock className="w-3.5 h-3.5" />
            Protected Extranet Access
          </span>
          <h1 className="font-display text-2xl font-bold text-[#0F172A]">Super Admin Sign In</h1>
          <p className="text-sm text-[#475569]">
            Restricted exclusively to the verified authorized Super Admin account.
          </p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleGoogleLogin()}
          className="w-full min-h-[46px] px-4 rounded-[8px] border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] disabled:opacity-60 text-[#0F172A] font-semibold text-sm inline-flex items-center justify-center gap-2.5 cursor-pointer"
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
            />
          </svg>
          <span>{busy ? 'Authenticating…' : 'Continue with Google'}</span>
        </button>

        {errorMsg && (
          <div role="alert" className="p-3 rounded-[8px] bg-[#FDE8EB] text-[#D90429] text-xs font-semibold">
            {errorMsg}
          </div>
        )}

        <div className="relative flex items-center">
          <div className="flex-grow border-t border-[#E2E8F0]" />
          <span className="shrink mx-3 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            or admin email
          </span>
          <div className="flex-grow border-t border-[#E2E8F0]" />
        </div>

        <form onSubmit={(e) => void handleEmailLogin(e)} className="space-y-3.5">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-[#0F172A]">Admin email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@shortstay.com"
              className="min-h-[44px] px-3 rounded-[8px] border border-[#CBD5E1] text-sm focus:outline-none focus:ring-2 focus:ring-[#006CE4]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-[#0F172A]">Password</span>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="min-h-[44px] px-3 rounded-[8px] border border-[#CBD5E1] text-sm focus:outline-none focus:ring-2 focus:ring-[#006CE4]"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[46px] rounded-[8px] bg-[#003B95] hover:bg-[#00296B] disabled:opacity-60 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Sign in to Extranet</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <p className="text-xs text-[#64748B] flex items-center justify-center gap-1.5 pt-2 border-t border-[#E2E8F0]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#15803D]" />
          <span>Verified single-email access via Firebase Authentication</span>
        </p>
      </div>

      <div className="text-center text-xs text-[#94A3B8]">
        ShortStay.com Super Admin · Guests, hosts, and other accounts are blocked by Firestore security rules.
      </div>
    </div>
  );
}

function AdminVerifyEmailScreen({ email }: { email: string }) {
  const { sendAdminVerificationEmail, reloadFirebaseUser, signOutUser, go, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const handleSend = async () => {
    setBusy(true);
    setErrMsg(null);
    try {
      await sendAdminVerificationEmail();
      setSent(true);
      toast('Verification email sent — check your inbox.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not send verification email.');
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    setBusy(true);
    setErrMsg(null);
    try {
      const ok = await reloadFirebaseUser();
      if (ok) {
        toast('Email verified! Opening Super Admin.');
      } else {
        setErrMsg('Your email is still showing as unverified. Click the link in your inbox, then try again.');
      }
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not refresh verification status.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center px-4 py-12">
      <div className="max-w-[480px] w-full bg-white border border-[#E2E8F0] rounded-[14px] p-7 shadow-sm text-center space-y-5">
        <div className="w-12 h-12 rounded-full bg-[#FEF3C7] text-[#92400E] flex items-center justify-center mx-auto">
          <MailCheck className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <div className="text-xs font-bold uppercase tracking-wider text-[#92400E]">Verification Required</div>
          <h1 className="font-display text-2xl font-bold text-[#0F172A]">Verify your email address</h1>
          <p className="text-sm text-[#475569] leading-relaxed">
            You are signed in as <b className="text-[#0F172A]">{email}</b>, which is the authorized Super Admin account, but your email address has not been verified yet. Verify your email to unlock the Super Admin dashboard.
          </p>
        </div>

        {sent && (
          <div className="p-3 rounded-[8px] bg-[#DCFCE7] text-[#15803D] text-xs font-semibold">
            Verification email sent to {email}. Open the link in your inbox (check spam if needed), then click refresh below.
          </div>
        )}
        {errMsg && (
          <div role="alert" className="p-3 rounded-[8px] bg-[#FDE8EB] text-[#D90429] text-xs font-semibold">
            {errMsg}
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSend()}
            className="w-full min-h-[44px] px-4 rounded-[8px] bg-[#003B95] hover:bg-[#00296B] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            {busy ? 'Working…' : sent ? 'Resend verification email' : 'Send verification email'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRefresh()}
            className="w-full min-h-[44px] px-4 rounded-[8px] border border-[#003B95] text-[#003B95] hover:bg-[#EFF6FF] text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            I&apos;ve verified — refresh
          </button>
          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => go('home')}
              className="flex-1 min-h-[40px] px-4 rounded-[8px] border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] cursor-pointer"
            >
              Back to site
            </button>
            <button
              type="button"
              onClick={() => {
                void signOutUser().then(() => {
                  toast('Signed out');
                  go('home');
                });
              }}
              className="flex-1 min-h-[40px] px-4 rounded-[8px] border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] cursor-pointer"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function AdminAccessDenied({ email }: { email: string }) {
  const { go, signOutUser, toast } = useApp();
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center px-4 py-12">
      <div className="max-w-[480px] w-full bg-white border border-[#E2E8F0] rounded-[14px] p-7 shadow-sm text-center space-y-5">
        <div className="w-12 h-12 rounded-full bg-[#FDE8EB] text-[#D90429] flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <div className="text-xs font-bold uppercase tracking-wider text-[#D90429]">Access Denied · 403</div>
          <h1 className="font-display text-2xl font-bold text-[#0F172A]">Super Admin access required</h1>
          <p className="text-sm text-[#475569] leading-relaxed">
            You are signed in as <b className="text-[#0F172A]">{email || 'an unauthorized user'}</b>. Guests, hosts, and all other accounts are not permitted to access this panel. Sign in with the verified authorized Super Admin account to continue.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => go('home')}
            className="flex-1 min-h-[44px] px-4 rounded-[8px] bg-[#003B95] hover:bg-[#00296B] text-white text-sm font-semibold cursor-pointer"
          >
            Back to ShortStay.com
          </button>
          <button
            type="button"
            onClick={() => {
              void signOutUser().then(() => {
                toast('Signed out');
              });
            }}
            className="flex-1 min-h-[44px] px-4 rounded-[8px] border border-[#CBD5E1] hover:bg-[#F8FAFC] text-sm font-semibold text-[#0F172A] cursor-pointer"
          >
            Sign in with another account
          </button>
        </div>
      </div>
    </div>
  );
}

export function AdminExtranetPage({ curRoute }: { curRoute: string }) {
  const {
    S,
    authReady,
    firebaseUser,
    isFirebaseAdmin,
    adminLoading,
    adminMessages,
    adminComplaints,
    adminRefunds,
    refreshAdminData,
    signOutUser,
    setCurrencyModalOpen,
    go,
    toast,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center px-4">
        <div className="bg-white border border-[#E2E8F0] rounded-[12px] px-6 py-5 text-sm font-semibold text-[#475569] flex items-center gap-3 shadow-xs">
          <RefreshCw className="w-4 h-4 animate-spin text-[#003B95]" />
          <span>Verifying Super Admin credentials…</span>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <AdminLoginScreen />;
  }

  if (isSuperAdminEmail(firebaseUser.email) && !firebaseUser.emailVerified) {
    return <AdminVerifyEmailScreen email={firebaseUser.email || ''} />;
  }

  if (!isFirebaseAdmin) {
    return <AdminAccessDenied email={firebaseUser.email || firebaseUser.displayName || ''} />;
  }

  // Normalize active navigation key
  const activeNav =
    curRoute === 'admin-bookings'
      ? 'admin-reservations'
      : curRoute === 'admin-content' || curRoute === 'admin-settings'
        ? 'admin-properties'
        : curRoute;

  const pendingReservations = S.bookings.filter((b) => b.status === 'pending').length;
  const unreadCount = adminMessages.filter((m) => !m.readByAdmin).length;
  const unansweredReviews = S.reviews.filter((r) => !r.reply).length;
  const pendingPartnerApps = S.applications.filter(
    (a) => a.status === 'pending' || a.status === 'changes_requested'
  ).length;
  const openComplaintsCount = adminComplaints.filter(
    (c) => c.status === 'open' || c.status === 'in_progress'
  ).length;
  const pendingRefundsCount = adminRefunds.filter(
    (r) => r.status === 'requested' || r.status === 'approved_full' || r.status === 'approved_partial'
  ).length;

  const navItems: AdminNavItem[] = [
    { route: 'admin', label: 'Dashboard Overview', shortLabel: 'Home', Icon: LayoutDashboard },
    {
      route: 'admin-properties',
      label: 'Listing Review & Properties',
      shortLabel: 'Listings',
      Icon: Building2,
      badgeCount: pendingPartnerApps || undefined,
    },
    {
      route: 'admin-complaints',
      label: 'Complaints Desk',
      shortLabel: 'Disputes',
      Icon: AlertTriangle,
      badgeCount: openComplaintsCount || undefined,
    },
    {
      route: 'admin-refunds',
      label: 'Refunds',
      shortLabel: 'Refunds',
      Icon: RotateCcw,
      badgeCount: pendingRefundsCount || undefined,
    },
    {
      route: 'admin-payouts',
      label: 'Host Payouts',
      shortLabel: 'Payouts',
      Icon: Wallet,
    },
    {
      route: 'admin-reservations',
      label: 'Reservations',
      shortLabel: 'Bookings',
      Icon: ClipboardList,
      badgeCount: pendingReservations || undefined,
    },
    { route: 'admin-calendar', label: 'Rates & Availability', shortLabel: 'Calendar', Icon: CalendarDays },
    { route: 'admin-users', label: 'Users', shortLabel: 'Users', Icon: Users },
    {
      route: 'admin-inbox',
      label: 'Guest Inbox',
      shortLabel: 'Inbox',
      Icon: MessageSquare,
      badgeCount: unreadCount || undefined,
    },
    {
      route: 'admin-reviews',
      label: 'Guest Reviews',
      shortLabel: 'Reviews',
      Icon: Star,
      badgeCount: unansweredReviews || undefined,
    },
    { route: 'admin-audit', label: 'Audit Log', shortLabel: 'Audit', Icon: ScrollText },
  ];

  const navigateExtranet = (routeName: string) => {
    setMobileMenuOpen(false);
    go(routeName);
  };

  const renderModule = () => {
    switch (activeNav) {
      case 'admin-reservations':
        return <AdminReservations />;
      case 'admin-calendar':
        return <AdminCalendar />;
      case 'admin-properties':
        return <AdminProperties />;
      case 'admin-complaints':
        return <AdminComplaints />;
      case 'admin-refunds':
        return <AdminRefunds />;
      case 'admin-payouts':
        return <AdminPayouts />;
      case 'admin-users':
        return <AdminUsers />;
      case 'admin-audit':
        return <AdminAuditLog />;
      case 'admin-inbox':
        return <AdminInboxReviews initialTab="inbox" />;
      case 'admin-reviews':
        return <AdminInboxReviews initialTab="reviews" />;
      case 'admin':
      default:
        return <AdminOverview />;
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex">
      {/* Desktop Deep Navy Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#00224F] text-white sticky top-0 h-screen border-r border-white/10">
        <div className="px-5 py-5 border-b border-white/10 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[8px] bg-[#006CE4] flex items-center justify-center font-display font-bold text-sm shrink-0">
            S
          </div>
          <div className="min-w-0">
            <div className="font-display font-bold text-base leading-tight truncate">ShortStay Extranet</div>
            <div className="text-[11px] text-[#94A3B8] truncate">admin.shortstay.com</div>
          </div>
        </div>

        <nav aria-label="Extranet navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map(({ route, label, Icon, badgeCount }) => {
            const active = activeNav === route;
            return (
              <button
                key={route}
                type="button"
                onClick={() => navigateExtranet(route)}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-[8px] text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#006CE4] text-white font-semibold'
                    : 'text-[#CBD5E1] hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </span>
                {badgeCount !== undefined && badgeCount > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                      active ? 'bg-white text-[#003B95]' : 'bg-white/15 text-white'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="px-2 py-1.5 rounded-[8px] bg-white/5 space-y-0.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">Super Admin</div>
            <div className="text-xs font-semibold text-white truncate">
              {firebaseUser.displayName || firebaseUser.email}
            </div>
            <div className="text-[11px] text-[#CBD5E1] truncate">{firebaseUser.email}</div>
          </div>

          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => go('home')}
              className="w-full min-h-[36px] px-3 rounded-[8px] border border-white/15 hover:bg-white/10 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              View Guest Website
            </button>
            <button
              type="button"
              onClick={() => {
                void signOutUser().then(() => {
                  toast('Signed out of Extranet');
                  go('home');
                });
              }}
              className="w-full min-h-[36px] px-3 rounded-[8px] bg-white/10 hover:bg-white/20 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Slide-out Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-[#020618]/50" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[#00224F] text-white flex flex-col h-full shadow-2xl">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <div className="font-display font-bold text-base">ShortStay Extranet</div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="p-1.5 rounded-[6px] hover:bg-white/10 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map(({ route, label, Icon, badgeCount }) => {
                const active = activeNav === route;
                return (
                  <button
                    key={route}
                    type="button"
                    onClick={() => navigateExtranet(route)}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-[8px] text-sm font-medium cursor-pointer ${
                      active ? 'bg-[#006CE4] text-white font-semibold' : 'text-[#CBD5E1] hover:bg-white/10'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      <span>{label}</span>
                    </span>
                    {badgeCount !== undefined && badgeCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-white/15 text-xs font-bold tabular-nums">
                        {badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  go('home');
                }}
                className="w-full min-h-[38px] rounded-[8px] border border-white/20 text-xs font-semibold text-white cursor-pointer"
              >
                View Guest Website
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  void signOutUser().then(() => {
                    toast('Signed out');
                    go('home');
                  });
                }}
                className="w-full min-h-[38px] rounded-[8px] bg-white/10 text-xs font-semibold text-white cursor-pointer"
              >
                Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Extranet Content Column */}
      <div className="flex-1 min-w-0 flex flex-col pb-16 lg:pb-0">
        <header className="sticky top-0 z-20 bg-white border-b border-[#E2E8F0] h-14 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open Extranet navigation"
              className="lg:hidden p-2 -ml-1 rounded-[8px] hover:bg-[#F1F5F9] text-[#0F172A] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display font-bold text-sm sm:text-base text-[#003B95] truncate">
              {navItems.find((n) => n.route === activeNav)?.label || 'Extranet'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCurrencyModalOpen(true)}
              className="min-h-[34px] px-2.5 rounded-[6px] border border-[#CBD5E1] hover:bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] tabular-nums cursor-pointer"
            >
              {S.me.currency || 'USD'}
            </button>
            <button
              type="button"
              disabled={adminLoading}
              onClick={() => {
                void refreshAdminData().then(() => toast('Synced with Firestore'));
              }}
              className="min-h-[34px] px-3 rounded-[6px] border border-[#CBD5E1] hover:bg-[#F8FAFC] disabled:opacity-60 text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${adminLoading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{adminLoading ? 'Syncing…' : 'Sync Firestore'}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {adminLoading ? (
            <div className="mb-4 px-4 py-2.5 rounded-[8px] bg-[#EFF6FF] border border-[#BFDBFE] text-xs font-semibold text-[#003B95] inline-flex items-center gap-2">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Refreshing live Firestore collections…</span>
            </div>
          ) : null}
          {renderModule()}
        </main>
      </div>

      {/* Responsive Mobile Bottom Bar for Extranet */}
      <nav
        aria-label="Mobile Extranet navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E2E8F0] flex items-center py-1"
      >
        {navItems.slice(0, 5).map(({ route, shortLabel, Icon }) => {
          const active = activeNav === route;
          return (
            <button
              key={route}
              type="button"
              onClick={() => navigateExtranet(route)}
              className={`flex-1 flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold cursor-pointer ${
                active ? 'text-[#006CE4]' : 'text-[#475569]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
