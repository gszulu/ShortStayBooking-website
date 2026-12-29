import React, { useEffect, useState } from 'react';
import { ArrowRight, Building2, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isSuperAdminEmail } from '../lib/firebase';

export function AuthPage({ initialMode = 'signin' }: { initialMode?: 'signin' | 'register' }) {
  const { authIntent, setAuthIntent, go, toast, signInWithGoogle, signInWithEmail, registerWithEmail } = useApp();
  const [mode, setMode] = useState<'signin' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setAuthError(null);
  }, [initialMode]);

  const finishRedirect = (displayName: string, signedInEmail: string | undefined, isListingFlow: boolean) => {
    setAuthIntent(null);
    if (isSuperAdminEmail(signedInEmail)) {
      toast(`Welcome, ${displayName}`);
      go('admin');
      return;
    }
    if (isListingFlow) {
      toast(`Welcome, ${displayName}. Activate your hosting account to continue.`);
      go('host-activation');
    } else {
      toast(`Signed in as ${displayName}`);
      go('home');
    }
  };

  const mapFirebaseAuthError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : 'Authentication failed';
    if (msg.includes('popup-closed-by-user')) {
      return 'Google sign-in window was closed before completing.';
    }
    if (msg.includes('popup-blocked')) {
      return 'Popup was blocked by the browser. Please allow popups and try again.';
    }
    if (msg.includes('operation-not-allowed')) {
      return 'Email/password login is not enabled for this project. Please use Continue with Google above.';
    }
    if (msg.includes('invalid-credential') || msg.includes('wrong-password') || msg.includes('user-not-found')) {
      return 'Invalid email or password. Or sign in with Google above.';
    }
    if (msg.includes('email-already-in-use')) {
      return 'An account with this email already exists. Switch to Sign in.';
    }
    if (msg.includes('weak-password')) {
      return 'Password must be at least 6 characters.';
    }
    return 'Could not complete sign-in. Please use Continue with Google or check your details.';
  };

  const handleGoogleAuth = async () => {
    setBusy(true);
    setAuthError(null);
    const isListingFlow = authIntent === 'list-property';
    try {
      const profile = await signInWithGoogle({
        displayName: mode === 'register' && name.trim() ? name.trim() : undefined,
        phone: mode === 'register' && phone.trim() ? phone.trim() : undefined,
      });
      finishRedirect(profile.displayName, profile.email, isListingFlow);
    } catch (err: unknown) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim();
    if (!cleanName || !cleanEmail || password.length < 6) {
      setAuthError('Enter your full name, valid email, and a password of at least 6 characters.');
      return;
    }

    setBusy(true);
    setAuthError(null);
    const isListingFlow = authIntent === 'list-property';
    try {
      const profile = await registerWithEmail(cleanName, cleanEmail, password, cleanPhone);
      finishRedirect(profile.displayName, profile.email || cleanEmail, isListingFlow);
    } catch (err: unknown) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setAuthError('Enter your email and password.');
      return;
    }

    setBusy(true);
    setAuthError(null);
    const isListingFlow = authIntent === 'list-property';
    try {
      const profile = await signInWithEmail(cleanEmail, password);
      finishRedirect(profile.displayName, profile.email || cleanEmail, isListingFlow);
    } catch (err: unknown) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-[460px] mx-auto px-4 py-10 sm:py-14">
      <div className="bg-white border border-[#DBD6CE] rounded-[12px] p-6 sm:p-8 shadow-xs space-y-5">
        {authIntent === 'list-property' && (
          <div className="p-3.5 rounded-[8px] bg-[#E6F3FD] border border-[#369BED]/40 flex items-start gap-2.5 text-sm text-[#000000]">
            <Building2 className="w-4 h-4 text-[#369BED] shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">List your property on ShortStay.com</div>
              <div className="text-xs text-[#000000]/75 mt-0.5">
                Sign in or create an account first, then you will proceed to the Host Account Activation page.
              </div>
            </div>
          </div>
        )}

        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-[#000000]">
            {mode === 'register' ? 'Create an account' : 'Sign in'}
          </h1>
          <p className="text-sm text-[#5A6472]">
            {mode === 'register'
              ? 'One ShortStay.com account lets you manage trips and activate hosting.'
              : 'Access your trips, saved stays, or activate your hosting account.'}
          </p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={handleGoogleAuth}
          className="w-full min-h-[46px] px-4 rounded-[8px] border border-[#DBD6CE] bg-white hover:bg-[#EFEAE1] disabled:opacity-60 text-[#000000] font-semibold text-sm inline-flex items-center justify-center gap-2.5 cursor-pointer transition-colors"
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
          <span>
            {busy
              ? 'Signing in…'
              : authIntent === 'list-property'
                ? 'Continue with Google to Host Activation'
                : 'Continue with Google'}
          </span>
        </button>

        {authError && (
          <div role="alert" className="p-3 rounded-[8px] bg-[#FCECEF] text-[#C41E3A] text-xs font-semibold">
            {authError}
          </div>
        )}

        <div className="relative flex items-center py-0.5">
          <div className="flex-grow border-t border-[#DBD6CE]" />
          <span className="shrink mx-3 text-[11px] font-semibold uppercase tracking-wider text-[#5A6472]">
            or use email
          </span>
          <div className="flex-grow border-t border-[#DBD6CE]" />
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-[8px] bg-[#EFEAE1]">
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`min-h-[40px] rounded-[6px] text-sm font-semibold cursor-pointer transition-colors ${
              mode === 'register' ? 'bg-white text-[#000000] shadow-xs' : 'text-[#5A6472] hover:text-[#000000]'
            }`}
          >
            Create account
          </button>
          <button
            type="button"
            onClick={() => setMode('signin')}
            className={`min-h-[40px] rounded-[6px] text-sm font-semibold cursor-pointer transition-colors ${
              mode === 'signin' ? 'bg-white text-[#000000] shadow-xs' : 'text-[#5A6472] hover:text-[#000000]'
            }`}
          >
            Sign in
          </button>
        </div>

        {mode === 'register' ? (
          <form onSubmit={handleRegister} className="space-y-3.5">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-[#000000]">Full name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Amina Juma"
                className="min-h-[44px] px-3 rounded-[8px] border border-[#DBD6CE] text-sm focus:outline-none focus:ring-2 focus:ring-[#369BED]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-[#000000]">Email address</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="min-h-[44px] px-3 rounded-[8px] border border-[#DBD6CE] text-sm focus:outline-none focus:ring-2 focus:ring-[#369BED]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-[#000000]">Phone number</span>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+255 712 345 678"
                className="min-h-[44px] px-3 rounded-[8px] border border-[#DBD6CE] text-sm focus:outline-none focus:ring-2 focus:ring-[#369BED]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-[#000000]">Password</span>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="min-h-[44px] px-3 rounded-[8px] border border-[#DBD6CE] text-sm focus:outline-none focus:ring-2 focus:ring-[#369BED]"
              />
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[46px] rounded-[8px] bg-[#369BED] hover:bg-[#228BE6] disabled:opacity-60 text-[#000000] font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{authIntent === 'list-property' ? 'Create account & continue' : 'Create account'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleSignIn} className="space-y-3.5">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-[#000000]">Email address</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="amina@example.co.tz"
                className="min-h-[44px] px-3 rounded-[8px] border border-[#DBD6CE] text-sm focus:outline-none focus:ring-2 focus:ring-[#369BED]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-[#000000]">Password</span>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="min-h-[44px] px-3 rounded-[8px] border border-[#DBD6CE] text-sm focus:outline-none focus:ring-2 focus:ring-[#369BED]"
              />
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[46px] rounded-[8px] bg-[#369BED] hover:bg-[#228BE6] disabled:opacity-60 text-[#000000] font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{authIntent === 'list-property' ? 'Sign in & continue' : 'Sign in'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        <div className="pt-3 border-t border-[#DBD6CE]">
          <p className="text-xs text-[#5A6472] flex items-center gap-1.5 justify-center">
            <ShieldCheck className="w-3.5 h-3.5 text-[#15803D]" />
            <span>Protected by Firebase Authentication &amp; ShortStay security</span>
          </p>
        </div>
      </div>
    </div>
  );
}
