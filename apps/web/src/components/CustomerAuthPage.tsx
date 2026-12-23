import React, { useState, useEffect } from 'react';
import {
  Heart, Mail, User, Phone, ArrowRight, Sparkles, Lock, KeyRound,
  Camera, UserPlus, Link2, Download, QrCode, ChevronLeft, AlertCircle, ExternalLink
} from 'lucide-react';
import { PasswordInput } from './PasswordInput';

interface CustomerAuthPageProps {
  onLoginSuccess: (token: string, user: any) => void;
  showToast: (msg: string, type?: 'success' | 'error') => void;
  initialMode?: 'signin' | 'register';
  initialEventCode?: string;
  onSwitchToStudio?: () => void;
}

export const CustomerAuthPage: React.FC<CustomerAuthPageProps> = ({
  onLoginSuccess,
  showToast,
  initialMode = 'signin',
  initialEventCode = '',
  onSwitchToStudio
}) => {
  const [panel, setPanel] = useState<'customer' | 'events' | 'uploader' | 'admin'>('customer');
  const [mode, setMode] = useState<'signin' | 'register'>(initialMode);

  // Customer Sign In / Crew / Admin credentials
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Customer Registration fields
  const [fullName, setFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Events Log In (Direct Event Code) fields
  const [eventCode, setEventCode] = useState(initialEventCode);
  const [eventPassword, setEventPassword] = useState('');

  // Forgot Password State
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotStep, setForgotStep] = useState<'email' | 'reset'>('email');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotPreviewUrl, setForgotPreviewUrl] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setPanel(initialEventCode ? 'events' : 'customer');
    setForgotMode(false);
    setErrorMsg(null);
  }, [initialMode]);

  useEffect(() => {
    if (initialEventCode) {
      setEventCode(initialEventCode);
      setPanel('events');
    }
  }, [initialEventCode]);

  const handleCustomerSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
          expectedRole: 'customer'
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Authentication failed');
      onLoginSuccess(data.token, data.user);
    } catch (err: any) {
      setErrorMsg(err.message);
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCustomerRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (regPassword.length < 6) {
      setErrorMsg('Password must be at least 6 characters');
      showToast('Password must be at least 6 characters', 'error');
      return;
    }
    if (regPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match');
      showToast('Passwords do not match', 'error');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/v1/auth/register-customer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: fullName.trim(),
          email: regEmail.trim(),
          mobile: mobile.trim(),
          password: regPassword
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Customer registration failed');
      onLoginSuccess(data.token, data.user);
      showToast(`Welcome, ${data.user.name}! Link your event gallery below.`);
    } catch (err: any) {
      setErrorMsg(err.message);
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleEventDirectLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      let code = eventCode.trim().toUpperCase();
      if (/^\d{6}$/.test(code)) code = `PX-${code}`;
      const res = await fetch('/api/v1/customer/event-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventCode: code, password: eventPassword })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid event code or password');

      onLoginSuccess(data.token, data.user || {
        id: `cust_${data.event.id}`,
        name: data.event.title,
        role: 'customer',
        isDirectEventSession: true,
        event: data.event
      });
    } catch (err: any) {
      setErrorMsg(err.message);
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleRolePortalSignIn = async (e: React.FormEvent, targetRole: 'uploader' | 'admin') => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
          expectedRole: targetRole
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Authentication failed');
      onLoginSuccess(data.token, data.user);
    } catch (err: any) {
      setErrorMsg(err.message);
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSendResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    const targetRole = panel === 'uploader' ? 'uploader' : panel === 'admin' ? 'admin' : 'customer';
    try {
      const res = await fetch('/api/v1/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail.trim(), expectedRole: targetRole })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to dispatch reset code');
      setForgotStep('reset');
      setForgotPreviewUrl(data.previewUrl || null);
      showToast(`Reset code sent to ${forgotEmail.trim()}`);
    } catch (err: any) {
      setErrorMsg(err.message);
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    const targetRole = panel === 'uploader' ? 'uploader' : panel === 'admin' ? 'admin' : 'customer';
    try {
      const res = await fetch('/api/v1/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: forgotEmail.trim(),
          otp: forgotOtp.trim(),
          newPassword: forgotNewPassword,
          expectedRole: targetRole
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reset password');
      showToast('Password updated! Please sign in.');
      setEmail(forgotEmail.trim());
      setPassword('');
      setForgotMode(false);
      setForgotStep('email');
      setForgotOtp('');
      setForgotNewPassword('');
    } catch (err: any) {
      setErrorMsg(err.message);
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 sm:py-12 animate-in fade-in duration-300">
      {/* Top Breadcrumb */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="text-purple-400 font-bold uppercase tracking-wider">PixLix Customer Portal</span>
          <span>•</span>
          <span>
            {panel === 'events'
              ? 'Events Log In'
              : panel === 'uploader'
                ? 'Camera Crew Log In'
                : panel === 'admin'
                  ? 'Admin Portal'
                  : mode === 'signin'
                    ? 'Customer Sign In'
                    : 'Customer Registration'}
          </span>
        </div>
        {onSwitchToStudio && (
          <button
            type="button"
            onClick={onSwitchToStudio}
            className="text-xs text-cyan-400 hover:text-cyan-300 font-semibold flex items-center gap-1.5"
          >
            <Camera className="w-3.5 h-3.5" /> Studio Account Login / Register →
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Side: Customer Value Proposition */}
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-950/80 border border-purple-800/80 text-purple-300 text-xs font-semibold">
              <Heart className="w-3.5 h-3.5 text-rose-400" /> Dedicated Customer Account Portal
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-white leading-tight">
              {mode === 'signin'
                ? 'Sign In & Access Your Event Photos'
                : 'Create Your Personal Customer Account'}
            </h1>
            <p className="text-slate-300 text-sm leading-relaxed">
              Customer accounts are separate from Studio accounts. Sign in or register first, then link your private event photo galleries with your Event Code.
            </p>
          </div>

          <div className="p-6 rounded-3xl bg-slate-900/60 border border-slate-800/80 space-y-4">
            <h3 className="text-xs uppercase tracking-wider font-bold text-slate-400">How Customer Access Works</h3>

            <div className="space-y-3.5 text-xs text-slate-300">
              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-lg bg-purple-500/15 border border-purple-500/30 text-purple-400 flex items-center justify-center shrink-0 mt-0.5 font-bold">
                  1
                </div>
                <div>
                  <div className="font-bold text-white">Sign In or Register Customer Account</div>
                  <div className="text-slate-400 text-[11px] mt-0.5">Use your personal email & password to create your family vault.</div>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 flex items-center justify-center shrink-0 mt-0.5">
                  <Link2 className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="font-bold text-white">Link Photo Galleries to Your Account</div>
                  <div className="text-slate-400 text-[11px] mt-0.5">Connect one or multiple wedding/event codes right inside your dashboard.</div>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                  <Download className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="font-bold text-white">Free Master Downloads & QR Sharing</div>
                  <div className="text-slate-400 text-[11px] mt-0.5">Download lossless originals anytime and create QR invites for guests.</div>
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-purple-950/20 border border-purple-800/30 text-xs text-slate-400 flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <QrCode className="w-4 h-4 text-purple-400 shrink-0" />
              Separate from Studio & Photographer accounts
            </span>
          </div>
        </div>

        {/* Right Side: Dedicated Customer Form Card */}
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5">
          {/* Customer Sign In / Registration / Events Log In Tabs */}
          {panel === 'customer' || panel === 'events' ? (
            <div className="grid grid-cols-3 p-1.5 rounded-2xl bg-slate-950 border border-slate-800 text-xs font-semibold gap-1">
              <button
                type="button"
                onClick={() => { setPanel('customer'); setMode('signin'); setForgotMode(false); setErrorMsg(null); }}
                className={`py-2.5 px-1.5 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                  panel === 'customer' && mode === 'signin'
                    ? 'bg-cyan-500 text-slate-950 font-bold shadow-md shadow-cyan-500/20'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">Sign In</span>
              </button>
              <button
                type="button"
                onClick={() => { setPanel('customer'); setMode('register'); setForgotMode(false); setErrorMsg(null); }}
                className={`py-2.5 px-1.5 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                  panel === 'customer' && mode === 'register'
                    ? 'bg-purple-600 text-white font-bold shadow-md shadow-purple-500/20'
                    : 'text-purple-300 hover:text-white'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">Register</span>
              </button>
              <button
                type="button"
                onClick={() => { setPanel('events'); setForgotMode(false); setErrorMsg(null); }}
                className={`py-2.5 px-1.5 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                  panel === 'events'
                    ? 'bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white font-bold shadow-md shadow-fuchsia-500/20'
                    : 'text-fuchsia-300 hover:text-white'
                }`}
              >
                <Camera className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">Event Log In</span>
              </button>
            </div>
          ) : (
            <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between">
              <span className={`text-xs font-bold flex items-center gap-2 ${
                panel === 'admin' ? 'text-rose-400' : 'text-blue-400'
              }`}>
                {panel === 'admin' ? <><Lock className="w-3.5 h-3.5" /> Admin Security Login</> : <><Camera className="w-3.5 h-3.5" /> Camera Crew Login</>}
              </span>
              <button
                type="button"
                onClick={() => { setPanel('customer'); setForgotMode(false); setErrorMsg(null); }}
                className="text-xs text-cyan-400 hover:text-cyan-300 font-semibold flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Customer Sign In
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-300 flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {forgotMode ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => { setForgotMode(false); setForgotStep('email'); setErrorMsg(null); }}
                className="text-xs text-slate-400 hover:text-white flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Back to Sign In
              </button>

              <div>
                <h3 className="text-lg font-extrabold text-white">Reset Customer Account Password</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {forgotStep === 'email'
                    ? 'Enter your customer email to receive a 6-digit verification code.'
                    : `Enter the 6-digit OTP sent to ${forgotEmail}.`}
                </p>
              </div>

              {forgotStep === 'email' ? (
                <form onSubmit={handleSendResetOtp} className="space-y-4">
                  <div>
                    <label className="text-xs text-slate-300 font-medium">Account Email</label>
                    <input
                      type="email"
                      value={forgotEmail}
                      onChange={e => setForgotEmail(e.target.value)}
                      placeholder="customer@example.com"
                      className="w-full mt-1.5 px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 rounded-xl bg-cyan-500 text-slate-950 font-black text-sm hover:brightness-110 flex items-center justify-center gap-2"
                  >
                    {loading ? 'Sending...' : 'Send 6-Digit Reset Code'} <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <form onSubmit={handleResetPassword} className="space-y-4">
                  {forgotPreviewUrl && (
                    <div className="p-2.5 rounded-xl bg-cyan-950/40 border border-cyan-500/30 text-xs text-cyan-300 flex items-center justify-between">
                      <span>Test Mailbox:</span>
                      <a href={forgotPreviewUrl} target="_blank" rel="noreferrer" className="underline font-bold flex items-center gap-1 text-cyan-400">
                        View OTP Email <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}
                  <div>
                    <label className="text-xs text-slate-300 font-medium">6-Digit OTP</label>
                    <input
                      type="text"
                      maxLength={6}
                      value={forgotOtp}
                      onChange={e => setForgotOtp(e.target.value.replace(/\D/g, ''))}
                      placeholder="123456"
                      className="w-full mt-1.5 text-center py-2.5 bg-slate-950 border border-cyan-500/50 rounded-xl text-base font-mono tracking-[8px] font-bold text-cyan-400"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-300 font-medium">New Password</label>
                    <PasswordInput
                      value={forgotNewPassword}
                      onChange={e => setForgotNewPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="mt-1.5"
                      inputClassName="w-full py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 rounded-xl bg-cyan-500 text-slate-950 font-black text-sm hover:brightness-110 flex items-center justify-center gap-2"
                  >
                    {loading ? 'Updating...' : 'Reset Password'} <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}
            </div>
          ) : panel === 'customer' && mode === 'signin' ? (
            <form onSubmit={handleCustomerSignIn} className="space-y-4">
              <div>
                <h2 className="text-xl font-extrabold text-white">Customer Sign In</h2>
                <p className="text-xs text-slate-400 mt-0.5">Sign in with your Customer account, then link your photo gallery.</p>
              </div>

              <div>
                <label className="text-xs text-slate-300 font-medium">Customer Email</label>
                <div className="relative mt-1.5">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    value={email}
                    onChange={e => { setEmail(e.target.value); setErrorMsg(null); }}
                    placeholder="you@example.com"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                    required
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center">
                  <label className="text-xs text-slate-300 font-medium">Password</label>
                  <button
                    type="button"
                    onClick={() => { setForgotMode(true); setForgotStep('email'); setForgotEmail(email); setErrorMsg(null); }}
                    className="text-[11px] text-cyan-400 hover:underline font-semibold"
                  >
                    Forgot password?
                  </button>
                </div>
                <PasswordInput
                  value={password}
                  onChange={e => { setPassword(e.target.value); setErrorMsg(null); }}
                  placeholder="••••••••••••"
                  className="mt-1.5"
                  inputClassName="w-full py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-black hover:brightness-110 shadow-lg shadow-cyan-500/20 text-sm flex items-center justify-center gap-2 transition-all"
              >
                {loading ? 'Signing In...' : 'Sign In to Customer Account'} <ArrowRight className="w-4 h-4" />
              </button>

              <p className="text-center text-xs text-slate-400 pt-1">
                New customer?{' '}
                <button
                  type="button"
                  onClick={() => { setMode('register'); setErrorMsg(null); }}
                  className="text-purple-400 font-bold hover:underline"
                >
                  Create a Customer Account →
                </button>
              </p>
            </form>
          ) : panel === 'customer' && mode === 'register' ? (
            <form onSubmit={handleCustomerRegister} className="space-y-4">
              <div>
                <h2 className="text-xl font-extrabold text-white">Customer Registration</h2>
                <p className="text-xs text-slate-400 mt-0.5">Create your Customer account first — you can link event photos right after signing in.</p>
              </div>

              <div>
                <label className="text-xs text-slate-300 font-medium">Full Name *</label>
                <div className="relative mt-1">
                  <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={e => { setFullName(e.target.value); setErrorMsg(null); }}
                    placeholder="e.g. Aarav & Meera"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-purple-500"
                    required
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-300 font-medium">Customer Email *</label>
                  <div className="relative mt-1">
                    <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      type="email"
                      value={regEmail}
                      onChange={e => { setRegEmail(e.target.value); setErrorMsg(null); }}
                      placeholder="you@example.com"
                      className="w-full pl-10 pr-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-purple-500"
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs text-slate-300 font-medium">Mobile Number</label>
                  <div className="relative mt-1">
                    <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      type="tel"
                      value={mobile}
                      onChange={e => setMobile(e.target.value)}
                      placeholder="+91 9876543210"
                      className="w-full pl-10 pr-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-purple-500"
                    />
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-300 font-medium">Password *</label>
                  <PasswordInput
                    value={regPassword}
                    onChange={e => { setRegPassword(e.target.value); setErrorMsg(null); }}
                    placeholder="Min 6 characters"
                    className="mt-1"
                    inputClassName="w-full py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-purple-500"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-300 font-medium">Confirm Password *</label>
                  <PasswordInput
                    value={confirmPassword}
                    onChange={e => { setConfirmPassword(e.target.value); setErrorMsg(null); }}
                    placeholder="Repeat password"
                    className="mt-1"
                    inputClassName="w-full py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-purple-500"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-black hover:brightness-110 shadow-lg shadow-purple-500/20 text-sm flex items-center justify-center gap-2 transition-all"
              >
                {loading ? 'Creating Account...' : 'Create Customer Account'} <ArrowRight className="w-4 h-4" />
              </button>

              <p className="text-center text-xs text-slate-400 pt-1">
                Already have a Customer account?{' '}
                <button
                  type="button"
                  onClick={() => { setMode('signin'); setErrorMsg(null); }}
                  className="text-cyan-400 font-bold hover:underline"
                >
                  Sign In here →
                </button>
              </p>
            </form>
          ) : panel === 'events' ? (
            <form onSubmit={handleEventDirectLogin} className="space-y-4">
              <div>
                <h2 className="text-xl font-extrabold text-white">Events Log In</h2>
                <p className="text-xs text-slate-400 mt-0.5">Open an event gallery directly with its Public Event Code & Master Password.</p>
              </div>
              <div>
                <label className="text-xs text-slate-300 font-medium">Public Event Code</label>
                <input
                  type="text"
                  value={eventCode}
                  onChange={e => { setEventCode(e.target.value); setErrorMsg(null); }}
                  placeholder="e.g. PX-123456"
                  className="w-full mt-1.5 px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white uppercase font-mono tracking-wider focus:outline-none focus:border-purple-500"
                  required
                />
              </div>
              <div>
                <label className="text-xs text-slate-300 font-medium">Master Event Password</label>
                <PasswordInput
                  value={eventPassword}
                  onChange={e => { setEventPassword(e.target.value); setErrorMsg(null); }}
                  placeholder="••••••••••••"
                  className="mt-1.5"
                  inputClassName="w-full py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-purple-500"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 rounded-2xl bg-purple-600 text-white font-black hover:brightness-110 shadow-lg shadow-purple-500/20 text-sm flex items-center justify-center gap-2"
              >
                {loading ? 'Opening Gallery...' : 'Access Event Gallery'} <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={e => handleRolePortalSignIn(e, panel === 'admin' ? 'admin' : 'uploader')} className="space-y-4">
              <div>
                <h2 className="text-xl font-extrabold text-white">
                  {panel === 'admin' ? 'Admin Security Login' : 'Camera Crew Login'}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {panel === 'admin'
                    ? 'Platform administrator access'
                    : 'Field cameraman & upload crew portal'}
                </p>
              </div>
              <div>
                <label className="text-xs text-slate-300 font-medium">Account Email</label>
                <div className="relative mt-1.5">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    value={email}
                    onChange={e => { setEmail(e.target.value); setErrorMsg(null); }}
                    placeholder={panel === 'admin' ? 'admin@domain.com' : 'crew@yourstudio.com'}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                    required
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between items-center">
                  <label className="text-xs text-slate-300 font-medium">Password</label>
                  <button
                    type="button"
                    onClick={() => { setForgotMode(true); setForgotStep('email'); setForgotEmail(email); setErrorMsg(null); }}
                    className="text-[11px] text-cyan-400 hover:underline font-semibold"
                  >
                    Forgot password?
                  </button>
                </div>
                <PasswordInput
                  value={password}
                  onChange={e => { setPassword(e.target.value); setErrorMsg(null); }}
                  placeholder="••••••••••••"
                  className="mt-1.5"
                  inputClassName="w-full py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className={`w-full py-3.5 rounded-2xl text-white font-black hover:brightness-110 shadow-lg text-sm flex items-center justify-center gap-2 ${
                  panel === 'admin'
                    ? 'bg-gradient-to-r from-rose-600 to-red-600 shadow-rose-500/20'
                    : 'bg-gradient-to-r from-blue-600 to-cyan-600 shadow-blue-500/20'
                }`}
              >
                {loading ? 'Signing In...' : panel === 'admin' ? 'Sign In as Admin' : 'Sign In as Camera Crew'}{' '}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* Bottom Horizontal Inline Bar: Admin | Events Log In | Camera Crew Log In */}
          <div className="pt-4 border-t border-slate-800/80 flex items-center justify-center gap-2 sm:gap-4 flex-nowrap overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => { setPanel('admin'); setForgotMode(false); setErrorMsg(null); setPassword(''); }}
              className={`inline-flex items-center gap-1 text-[11px] sm:text-xs whitespace-nowrap shrink-0 transition-colors ${
                panel === 'admin' ? 'text-rose-400 font-bold' : 'text-slate-400 hover:text-rose-400 font-medium'
              }`}
            >
              <Lock className="w-3 h-3" />
              <span>Admin</span>
            </button>
            <span className="text-slate-700 text-xs select-none">|</span>
            <button
              type="button"
              onClick={() => { setPanel('events'); setForgotMode(false); setErrorMsg(null); setEventPassword(''); }}
              className={`inline-flex items-center gap-1 text-[11px] sm:text-xs whitespace-nowrap shrink-0 transition-colors ${
                panel === 'events' ? 'text-purple-400 font-bold' : 'text-slate-400 hover:text-purple-300 font-medium'
              }`}
            >
              <KeyRound className="w-3 h-3" />
              <span>Events Log In</span>
            </button>
            <span className="text-slate-700 text-xs select-none">|</span>
            <button
              type="button"
              onClick={() => { setPanel('uploader'); setForgotMode(false); setErrorMsg(null); setPassword(''); }}
              className={`inline-flex items-center gap-1 text-[11px] sm:text-xs whitespace-nowrap shrink-0 transition-colors ${
                panel === 'uploader' ? 'text-blue-400 font-bold' : 'text-slate-400 hover:text-blue-400 font-medium'
              }`}
            >
              <Camera className="w-3 h-3" />
              <span>Camera Crew Log In</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
