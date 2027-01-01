import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  LogIn,
  MailCheck,
  Scissors,
  Store,
} from 'lucide-react';
import { authApi } from '../api/auth';
import { ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { LanguageCode, MeasurementUnit } from '../types/atelier';

type AuthMode = 'login' | 'register' | 'invite' | 'recovery';

export const AuthView: React.FC = () => {
  const { login, register, acceptInvitation, sessionNotice, clearSessionNotice } = useAuth();

  const [mode, setMode] = useState<AuthMode>('login');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [info, setInfo] = useState<string | null>(null);

  // Sign in
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Onboarding / Register shop
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [currency, setCurrency] = useState<'INR' | 'USD' | 'EUR' | 'GBP'>('INR');
  const [defaultUnit, setDefaultUnit] = useState<MeasurementUnit>('in');
  const [language, setLanguage] = useState<LanguageCode>('en');

  // Accept invite
  const [inviteToken, setInviteToken] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [invitePassword, setInvitePassword] = useState('');

  // Account recovery
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const invite = params.get('invite');
    if (invite) {
      setInviteToken(invite);
      setMode('invite');
    }
  }, []);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setFieldErrors({});
    setInfo(null);
    clearSessionNotice();
  };

  const handleApiFailure = (err: unknown) => {
    if (err instanceof ApiError) {
      setError(err.message);
      setFieldErrors(err.getFieldErrors());
    } else {
      setError('An unexpected error occurred. Please try again.');
      setFieldErrors({});
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setFieldErrors({});
    setInfo(null);
    clearSessionNotice();
    try {
      await login(loginEmail, loginPassword);
    } catch (err) {
      handleApiFailure(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setFieldErrors({});
    setInfo(null);
    clearSessionNotice();
    try {
      await register({
        shopName,
        ownerName,
        email: regEmail,
        phone: regPhone,
        password: regPassword,
        currency,
        defaultUnit,
        language,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
      });
    } catch (err) {
      handleApiFailure(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcceptInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setFieldErrors({});
    setInfo(null);
    clearSessionNotice();
    try {
      await acceptInvitation({
        token: inviteToken.trim(),
        password: invitePassword,
        fullName: inviteName.trim() || undefined,
      });
      if (window.location.search.includes('invite=')) {
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch (err) {
      handleApiFailure(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecoveryRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setFieldErrors({});
    setInfo(null);
    try {
      const res = await authApi.requestRecovery(recoveryEmail);
      setInfo(res.message);
      setResetStep('confirm');
    } catch (err) {
      handleApiFailure(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecoveryReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setFieldErrors({});
    setInfo(null);
    try {
      const res = await authApi.resetRecovery(resetToken.trim(), resetPassword);
      setInfo(res.message);
      setResetToken('');
      setResetPassword('');
      setMode('login');
    } catch (err) {
      handleApiFailure(err);
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl border border-outline-variant bg-surface-container-low text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary';

  return (
    <div className="min-h-screen bg-background text-on-surface flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-5 rounded-2xl overflow-hidden border border-outline-variant bg-surface-container-lowest shadow-sm">
        {/* Left Brand Panel */}
        <div className="md:col-span-2 bg-primary-container text-white p-7 sm:p-8 flex flex-col justify-between gap-8">
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
                <Scissors className="w-5 h-5" />
              </div>
              <div>
                <div className="text-lg font-semibold leading-tight">StitchEase</div>
                <div className="text-xs text-white/70">Bespoke Atelier Suite</div>
              </div>
            </div>

            <div className="space-y-2.5">
              <h1 className="text-2xl font-semibold leading-snug">
                Secure Workspace for Your Tailoring Business
              </h1>
              <p className="text-sm text-white/75 leading-relaxed">
                Every shop runs in its own isolated tenant workspace with role-based permissions,
                invited staff accounts, and a full operational audit trail.
              </p>
            </div>
          </div>

          <ul className="space-y-2 text-xs text-white/80">
            <li>• Tenant-isolated shop workspaces</li>
            <li>• Owner, Manager, Designer, Worker &amp; Cashier RBAC</li>
            <li>• Single-use staff invitations &amp; session revocation</li>
            <li>• Tracked security &amp; operational audit events</li>
          </ul>
        </div>

        {/* Right Form Panel */}
        <div className="md:col-span-3 p-6 sm:p-8 space-y-5">
          {/* Mode Tabs */}
          <div
            className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-surface-container-low rounded-xl border border-outline-variant"
            role="tablist"
            aria-label="Account access options"
          >
            {(
              [
                { id: 'login', label: 'Sign In', icon: LogIn },
                { id: 'register', label: 'New Shop', icon: Store },
                { id: 'invite', label: 'Accept Invite', icon: MailCheck },
                { id: 'recovery', label: 'Recover', icon: KeyRound },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={mode === id}
                onClick={() => switchMode(id)}
                className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  mode === id
                    ? 'bg-surface-container-lowest text-on-surface shadow-xs border border-outline-variant'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* Alerts */}
          {sessionNotice && !error && !info && (
            <div className="p-3 rounded-xl bg-secondary-container text-on-secondary-container text-xs font-medium flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{sessionNotice}</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-error-container text-on-error-container text-xs font-medium flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div className="p-3 rounded-xl bg-tertiary-fixed/50 text-on-tertiary-fixed text-xs font-medium flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{info}</span>
            </div>
          )}

          {/* Sign In Form */}
          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-on-surface">Sign in to your shop</h2>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Use your registered email and password.
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="owner@atelier.com"
                  className={inputClass}
                />
                {fieldErrors.email && (
                  <p className="text-[11px] text-error mt-1">{fieldErrors.email}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                  Password *
                </label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  className={inputClass}
                />
                {fieldErrors.password && (
                  <p className="text-[11px] text-error mt-1">{fieldErrors.password}</p>
                )}
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold disabled:opacity-60"
              >
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          )}

          {/* Shop Onboarding Form */}
          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <h2 className="text-lg font-semibold text-on-surface">Create your shop workspace</h2>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Sets up a new isolated tailoring business and assigns you as Shop Owner.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                    Shop / Boutique Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="Royal Thread Atelier"
                    className={inputClass}
                  />
                  {fieldErrors.shopName && (
                    <p className="text-[11px] text-error mt-1">{fieldErrors.shopName}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                    Owner Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Asha Kulkarni"
                    className={inputClass}
                  />
                  {fieldErrors.ownerName && (
                    <p className="text-[11px] text-error mt-1">{fieldErrors.ownerName}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                    Owner Email *
                  </label>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="asha@royalthread.com"
                    className={inputClass}
                  />
                  {fieldErrors.email && (
                    <p className="text-[11px] text-error mt-1">{fieldErrors.email}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                    Business Phone *
                  </label>
                  <input
                    type="tel"
                    required
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="+91 98200 11111"
                    className={inputClass}
                  />
                  {fieldErrors.phone && (
                    <p className="text-[11px] text-error mt-1">{fieldErrors.phone}</p>
                  )}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                  Password * (min 8 chars, letters &amp; numbers)
                </label>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Create a strong password"
                  className={inputClass}
                />
                {fieldErrors.password && (
                  <p className="text-[11px] text-error mt-1">{fieldErrors.password}</p>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                    Currency
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as typeof currency)}
                    className={inputClass}
                  >
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                    Unit
                  </label>
                  <select
                    value={defaultUnit}
                    onChange={(e) => setDefaultUnit(e.target.value as MeasurementUnit)}
                    className={inputClass}
                  >
                    <option value="in">Inches</option>
                    <option value="cm">cm</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                    Language
                  </label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                    className={inputClass}
                  >
                    <option value="en">EN</option>
                    <option value="hi">HI</option>
                    <option value="mr">MR</option>
                    <option value="es">ES</option>
                    <option value="fr">FR</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold disabled:opacity-60"
              >
                {submitting ? 'Creating workspace...' : 'Create Shop Workspace'}
              </button>
            </form>
          )}

          {/* Accept Invitation Form */}
          {mode === 'invite' && (
            <form onSubmit={handleAcceptInvite} className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-on-surface">Accept staff invitation</h2>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Paste your single-use invitation token to activate your account.
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                  Invitation Token *
                </label>
                <input
                  type="text"
                  required
                  value={inviteToken}
                  onChange={(e) => setInviteToken(e.target.value)}
                  placeholder="Paste invite token"
                  className={`${inputClass} font-mono`}
                />
                {fieldErrors.token && (
                  <p className="text-[11px] text-error mt-1">{fieldErrors.token}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                  Display Name (optional override)
                </label>
                <input
                  type="text"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="Leave blank to use invited name"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                  Set Password * (min 8 chars, letters &amp; numbers)
                </label>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={invitePassword}
                  onChange={(e) => setInvitePassword(e.target.value)}
                  placeholder="Choose your password"
                  className={inputClass}
                />
                {fieldErrors.password && (
                  <p className="text-[11px] text-error mt-1">{fieldErrors.password}</p>
                )}
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold disabled:opacity-60"
              >
                {submitting ? 'Activating account...' : 'Activate Account'}
              </button>
            </form>
          )}

          {/* Account Recovery */}
          {mode === 'recovery' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold text-on-surface">Recover account access</h2>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Request a reset token or complete a reset with an issued token.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setResetStep((prev) => (prev === 'request' ? 'confirm' : 'request'))
                  }
                  className="text-xs font-semibold text-primary hover:underline shrink-0"
                >
                  {resetStep === 'request' ? 'Have a token?' : 'Request token'}
                </button>
              </div>

              {resetStep === 'request' ? (
                <form onSubmit={handleRecoveryRequest} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                      Registered Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={recoveryEmail}
                      onChange={(e) => setRecoveryEmail(e.target.value)}
                      placeholder="owner@atelier.com"
                      className={inputClass}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold disabled:opacity-60"
                  >
                    {submitting ? 'Submitting...' : 'Request Reset Token'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRecoveryReset} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                      Reset Token *
                    </label>
                    <input
                      type="text"
                      required
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      placeholder="Paste reset token"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                      New Password * (min 8 chars, letters &amp; numbers)
                    </label>
                    <input
                      type="password"
                      required
                      value={resetPassword}
                      onChange={(e) => setResetPassword(e.target.value)}
                      placeholder="Enter new password"
                      className={inputClass}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold disabled:opacity-60"
                  >
                    {submitting ? 'Updating password...' : 'Reset Password'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
