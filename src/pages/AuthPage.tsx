import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Building2, Eye, EyeOff, MailCheck, ShieldCheck } from 'lucide-react';
import { MIN_PASSWORD_LENGTH, readEmailLinkRequest, useApp, type EmailLinkRequest } from '../context/AppContext';
import { isSuperAdminEmail } from '../lib/firebase';

export function mapAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : '';
  if (msg.includes('popup-closed-by-user')) return 'Google sign-in window was closed before completing.';
  if (msg.includes('popup-blocked')) return 'Popup was blocked by the browser. Please allow popups and try again.';
  if (msg.includes('unverified-email')) return 'This Google account has no verified email. Use the email link below.';
  if (msg.includes('admin-no-password')) {
    return 'This account cannot use a password. Use an email link or Continue with Google.';
  }
  if (msg.includes('email-not-confirmed')) {
    return 'This email address has not been confirmed yet. Choose “Forgot or never set a password?” to confirm it.';
  }
  if (msg.includes('invalid-credential') || msg.includes('wrong-password') || msg.includes('user-not-found')) {
    return 'Email or password is incorrect. If you have not set a password yet, choose “Forgot or never set a password?”.';
  }
  if (msg.includes('weak-password') || msg.includes('password-does-not-meet-requirements')) {
    return 'That password is too easy to guess. Choose a longer one.';
  }
  if (msg.includes('requires-recent-login') || msg.includes('user-token-expired')) {
    return 'This took too long to finish. Request a new link and try again.';
  }
  if (msg.includes('operation-not-allowed')) {
    return 'Email link sign-in is not switched on yet. Please use Continue with Google.';
  }
  if (msg.includes('invalid-action-code') || msg.includes('expired-action-code')) {
    return 'This sign-in link has expired or was already used. Request a new one.';
  }
  if (msg.includes('invalid-email')) return 'That email address does not match this sign-in link.';
  if (msg.includes('too-many-requests') || msg.includes('quota-exceeded')) {
    return 'Too many attempts. Please wait a few minutes and try again.';
  }
  if (msg.includes('user-disabled')) return 'This account has been disabled.';
  if (msg.includes('network-request-failed')) return 'No connection. Check your internet and try again.';
  return 'Could not complete sign-in. Please try again.';
}

const RESEND_SECONDS = 60;

function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
  minLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'current-password' | 'new-password';
  minLength?: number;
}) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <label className="flex flex-col gap-1">
        <span className="text-xs font-semibold text-[#000000]">{label}</span>
        <input
          type={shown ? 'text' : 'password'}
          required
          minLength={minLength}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-[44px] pl-3 pr-12 rounded-[8px] border border-[#DBD6CE] text-sm focus:outline-none focus:ring-2 focus:ring-[#369BED]"
        />
      </label>
      <button
        type="button"
        aria-label={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
        onClick={() => setShown((v) => !v)}
        className="absolute right-0 bottom-0 w-11 h-11 inline-flex items-center justify-center text-[#5A6472] cursor-pointer"
      >
        {shown ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}

export function EmailLinkSent({ request, onChangeEmail }: { request: EmailLinkRequest; onChangeEmail: () => void }) {
  const { sendEmailLink, toast } = useApp();
  const [wait, setWait] = useState(RESEND_SECONDS);
  const [error, setError] = useState<string | null>(null);

  // The form can be submitted while scrolled down; bring the message into view.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((n) => n - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  const resend = async () => {
    setError(null);
    setWait(RESEND_SECONDS);
    try {
      await sendEmailLink(request);
      toast('New sign-in link sent.');
    } catch (err) {
      setError(mapAuthError(err));
    }
  };

  return (
    <div role="status" className="space-y-4 text-center">
      <MailCheck className="w-10 h-10 mx-auto text-[#15803D]" />
      <h1 className="font-display text-2xl font-bold text-[#000000]">Check your email</h1>
      <p className="text-sm text-[#5A6472] leading-relaxed">
        We sent a sign-in link to <b className="text-[#000000] break-all">{request.email}</b>. Open it on this device to{' '}
        {request.setPassword ? 'confirm your email and choose your password' : 'finish signing in'}. You are not signed in
        until you do. If it is not there, check your spam folder.
      </p>
      {error && (
        <div role="alert" className="p-3 rounded-[8px] bg-[#FCECEF] text-[#C41E3A] text-xs font-semibold">
          {error}
        </div>
      )}
      <button
        type="button"
        disabled={wait > 0}
        onClick={() => void resend()}
        className="w-full min-h-[46px] rounded-[8px] border border-[#DBD6CE] bg-white hover:bg-[#EFEAE1] disabled:opacity-60 text-[#000000] font-semibold text-sm cursor-pointer"
      >
        {wait > 0 ? `Send again in ${wait}s` : 'Send a new link'}
      </button>
      <button
        type="button"
        onClick={onChangeEmail}
        className="min-h-[40px] text-sm font-semibold text-[#000000] underline cursor-pointer"
      >
        Use a different email
      </button>
    </div>
  );
}

function useFinishSignIn() {
  const { setAuthIntent, go, toast } = useApp();
  return (displayName: string, email: string | undefined, isListingFlow: boolean) => {
    setAuthIntent(null);
    if (isSuperAdminEmail(email)) {
      toast(`Welcome, ${displayName}`);
      go('admin');
    } else if (isListingFlow) {
      toast(`Welcome, ${displayName}. Activate your hosting account to continue.`);
      go('host-activation');
    } else {
      toast(`Signed in as ${displayName}`);
      go('home');
    }
  };
}

function ChoosePasswordForm({ email, onDone }: { email: string; onDone: () => void }) {
  const { setAccountPassword, toast } = useApp();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Use at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await setAccountPassword(password);
      onDone();
      toast('Password saved. You are signed in.');
    } catch (err) {
      setError(mapAuthError(err));
      setBusy(false);
    }
  };

  return (
    <>
      <h1 className="font-display text-2xl font-bold text-[#000000]">Choose your password</h1>
      <p className="text-sm text-[#5A6472]">
        Your email is confirmed. Next time you can sign in with <b className="text-[#000000] break-all">{email}</b> and
        this password.
      </p>
      {error && (
        <div role="alert" className="p-3 rounded-[8px] bg-[#FCECEF] text-[#C41E3A] text-xs font-semibold">
          {error}
        </div>
      )}
      <form onSubmit={(e) => void save(e)} className="space-y-3.5">
        {/* Lets password managers save the password against the right account. */}
        <input type="email" autoComplete="username" value={email} readOnly hidden />
        <PasswordField
          label={`New password (at least ${MIN_PASSWORD_LENGTH} characters)`}
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
        />
        <PasswordField label="Repeat password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
        <button
          type="submit"
          disabled={busy}
          className="w-full min-h-[46px] rounded-[8px] bg-[#369BED] hover:bg-[#228BE6] disabled:opacity-60 text-[#000000] font-semibold text-sm cursor-pointer"
        >
          {busy ? 'Saving…' : 'Save password'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onDone}
          className="w-full min-h-[40px] text-sm font-semibold text-[#000000] underline cursor-pointer"
        >
          Skip for now
        </button>
      </form>
    </>
  );
}

/** Shown when the site is opened from a sign-in link in an email. */
export function EmailLinkPage() {
  const { completeEmailLink, dismissEmailLink, go } = useApp();
  const finish = useFinishSignIn();
  const [request] = useState(readEmailLinkRequest);
  const [wantsPassword] = useState(() => new URLSearchParams(window.location.search).has('setPassword'));
  const [signedInAs, setSignedInAs] = useState<{ name: string; email: string } | null>(null);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(Boolean(request));
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const complete = async (address: string) => {
    setBusy(true);
    setError(null);
    try {
      const profile = await completeEmailLink(address);
      const signedIn = { name: profile.displayName, email: profile.email || address };
      if (wantsPassword && !isSuperAdminEmail(signedIn.email)) {
        // The link is used up; a refresh from here should open the site, not the spent link.
        window.history.replaceState(null, '', '/');
        setSignedInAs(signedIn);
        return;
      }
      dismissEmailLink();
      finish(signedIn.name, signedIn.email, Boolean(request?.listing));
    } catch (err) {
      setError(mapAuthError(err));
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!request || started.current) return;
    started.current = true;
    void complete(request.email);
  }, []);

  if (signedInAs) {
    return (
      <div className="max-w-[460px] mx-auto px-4 py-10 sm:py-14">
        <div className="bg-white border border-[#DBD6CE] rounded-[12px] p-6 sm:p-8 shadow-xs space-y-4">
          <ChoosePasswordForm
            email={signedInAs.email}
            onDone={() => {
              dismissEmailLink();
              finish(signedInAs.name, signedInAs.email, Boolean(request?.listing));
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[460px] mx-auto px-4 py-10 sm:py-14">
      <div className="bg-white border border-[#DBD6CE] rounded-[12px] p-6 sm:p-8 shadow-xs space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#000000]">
          {busy ? 'Signing you in…' : 'Confirm your email'}
        </h1>
        {error && (
          <div role="alert" className="p-3 rounded-[8px] bg-[#FCECEF] text-[#C41E3A] text-xs font-semibold">
            {error}
          </div>
        )}
        {!busy && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void complete(email);
            }}
            className="space-y-3.5"
          >
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-[#000000]">
                Enter the email address this link was sent to
              </span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="min-h-[44px] px-3 rounded-[8px] border border-[#DBD6CE] text-sm focus:outline-none focus:ring-2 focus:ring-[#369BED]"
              />
            </label>
            <button
              type="submit"
              className="w-full min-h-[46px] rounded-[8px] bg-[#369BED] hover:bg-[#228BE6] text-[#000000] font-semibold text-sm cursor-pointer"
            >
              Finish signing in
            </button>
            <button
              type="button"
              onClick={() => {
                dismissEmailLink();
                go('signin');
              }}
              className="w-full min-h-[40px] text-sm font-semibold text-[#000000] underline cursor-pointer"
            >
              Request a new link
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function AuthPage({ initialMode = 'signin' }: { initialMode?: 'signin' | 'register' }) {
  const { authIntent, signInWithGoogle, signInWithPassword, sendEmailLink } = useApp();
  const finishRedirect = useFinishSignIn();
  const [mode, setMode] = useState<'signin' | 'register'>(initialMode);
  const [method, setMethod] = useState<'link' | 'password'>('link');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [sent, setSent] = useState<EmailLinkRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setAuthError(null);
    setSent(null);
  }, [initialMode]);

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
      setAuthError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setAuthError(null);
    const isListingFlow = authIntent === 'list-property';
    try {
      const profile = await signInWithPassword(email, password);
      finishRedirect(profile.displayName, profile.email, isListingFlow);
    } catch (err: unknown) {
      setAuthError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const requestLink = async (setPasswordAfter: boolean) => {
    const request: EmailLinkRequest = {
      email: email.trim().toLowerCase(),
      listing: authIntent === 'list-property',
      setPassword: setPasswordAfter,
    };
    if (setPasswordAfter && isSuperAdminEmail(request.email)) {
      setAuthError(mapAuthError(new Error('auth/admin-no-password')));
      return;
    }
    if (mode === 'register') {
      request.name = name.trim();
      request.phone = phone.trim();
      if (!request.name) {
        setAuthError('Enter your full name.');
        return;
      }
    }
    setBusy(true);
    setAuthError(null);
    try {
      await sendEmailLink(request);
      setSent(request);
    } catch (err: unknown) {
      setAuthError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailLink = (e: React.FormEvent) => {
    e.preventDefault();
    void requestLink(method === 'password');
  };

  const handleForgotPassword = () => {
    if (!email.trim()) {
      setAuthError('Enter your email address first, then choose “Forgot or never set a password?”.');
      return;
    }
    void requestLink(true);
  };

  if (sent) {
    return (
      <div className="max-w-[460px] mx-auto px-4 py-10 sm:py-14">
        <div className="bg-white border border-[#DBD6CE] rounded-[12px] p-6 sm:p-8 shadow-xs">
          <EmailLinkSent request={sent} onChangeEmail={() => setSent(null)} />
        </div>
      </div>
    );
  }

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
              ? 'Please wait…'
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

        <fieldset className="grid grid-cols-2 gap-2">
          <legend className="text-xs font-semibold text-[#000000] mb-1.5">
            {mode === 'register' ? 'How do you want to sign in?' : 'Sign in with'}
          </legend>
          {(
            [
              ['link', 'Email link'],
              ['password', 'Password'],
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className={`min-h-[44px] px-3 rounded-[8px] border text-sm font-semibold text-[#000000] flex items-center gap-2 cursor-pointer ${
                method === value ? 'border-[#369BED] bg-[#E6F3FD]' : 'border-[#DBD6CE] bg-white'
              }`}
            >
              <input
                type="radio"
                name="sign-in-method"
                value={value}
                checked={method === value}
                onChange={() => {
                  setMethod(value);
                  setAuthError(null);
                }}
                className="accent-[#369BED]"
              />
              {label}
            </label>
          ))}
        </fieldset>

        {(method === 'link' || mode === 'register') && (
          <p className="text-xs text-[#5A6472]">
            {method === 'link'
              ? 'No password needed. We email you a one-time link each time you sign in.'
              : 'We email you a link to confirm your address. Open it to choose your password.'}
          </p>
        )}

        {mode === 'register' ? (
          <form onSubmit={handleEmailLink} className="space-y-3.5">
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

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[46px] rounded-[8px] bg-[#369BED] hover:bg-[#228BE6] disabled:opacity-60 text-[#000000] font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{method === 'password' ? 'Confirm email and set password' : 'Email me a link to create my account'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <form
            onSubmit={(e) => (method === 'password' ? void handlePasswordSignIn(e) : handleEmailLink(e))}
            className="space-y-3.5"
          >
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-[#000000]">Email address</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
                placeholder="amina@example.co.tz"
                className="min-h-[44px] px-3 rounded-[8px] border border-[#DBD6CE] text-sm focus:outline-none focus:ring-2 focus:ring-[#369BED]"
              />
            </label>
            {method === 'password' && (
              <PasswordField
                label="Password"
                value={password}
                onChange={setPassword}
                autoComplete="current-password"
              />
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[46px] rounded-[8px] bg-[#369BED] hover:bg-[#228BE6] disabled:opacity-60 text-[#000000] font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{method === 'password' ? 'Sign in' : 'Email me a sign-in link'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            {method === 'password' && (
              <button
                type="button"
                disabled={busy}
                onClick={handleForgotPassword}
                className="w-full min-h-[40px] text-sm font-semibold text-[#000000] underline cursor-pointer"
              >
                Forgot or never set a password?
              </button>
            )}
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
