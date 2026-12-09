import React, { useState } from 'react';
import { Lock, Mail, KeyRound, ArrowRight, Heart, Camera, AlertCircle, ChevronLeft, ExternalLink, User, Phone, UserPlus } from 'lucide-react';
import { PasswordInput } from './PasswordInput';

interface AuthModalProps {
  onClose: () => void;
  onLoginSuccess: (token: string, user: any) => void;
  showToast: (msg: string, type?: 'success' | 'error') => void;
  initialRole?: 'customer' | 'uploader' | 'admin';
}

export const AuthModal: React.FC<AuthModalProps> = ({
  onClose,
  onLoginSuccess,
  showToast,
  initialRole = 'customer'
}) => {
  const [role, setRole] = useState<'customer' | 'uploader' | 'admin'>(initialRole);
  const [customerAuthTab, setCustomerAuthTab] = useState<'signin' | 'register'>('signin');
  const [customerLoginMethod, setCustomerLoginMethod] = useState<'event' | 'email'>('email');

  // Sign In / Register State
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [eventCode, setEventCode] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Forgot Password State (Crew / Admin)
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotStep, setForgotStep] = useState<'email' | 'reset'>('email');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotPreviewUrl, setForgotPreviewUrl] = useState<string | null>(null);

  const handleSendResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/v1/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail.trim(), expectedRole: role })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send reset code');
      setForgotStep('reset');
      setForgotPreviewUrl(data.previewUrl || null);
      showToast(`Reset OTP sent to ${forgotEmail.trim()}`);
    } catch (err: any) {
      setErrorMsg(err.message);
      showToast(err.message, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/v1/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: forgotEmail.trim(),
          otp: forgotOtp.trim(),
          newPassword: forgotNewPassword
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reset password');
      showToast('Password updated! You can sign in now.');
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
      setIsLoading(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMsg(null);

    try {
      if (role === 'customer' && customerAuthTab === 'register') {
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match');
        }
        const res = await fetch('/api/v1/auth/register-customer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: fullName.trim(),
            email: email.trim(),
            mobile: mobile.trim(),
            password
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Registration failed');

        onLoginSuccess(data.token, data.user);
        showToast(`Welcome to PixLix, ${data.user.name}! Now link your event gallery.`);
        onClose();
      } else if (role === 'customer' && customerLoginMethod === 'event') {
        // Customer event-code login
        const res = await fetch('/api/v1/customer/event-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ eventCode: eventCode.trim().toUpperCase(), password })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Invalid event credentials');

        onLoginSuccess(data.token, {
          id: data.event.id,
          name: data.event.title,
          role: 'customer',
          event: data.event
        });
        showToast(`Welcome! Logged in to ${data.event.title}`);
        onClose();
      } else {
        // Customer Email Account, Cameraman, or Admin login
        const res = await fetch('/api/v1/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim(), password, expectedRole: role })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Authentication failed');

        onLoginSuccess(data.token, data.user);
        showToast(`Welcome back, ${data.user.name}!`);
        onClose();
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Authentication failed');
      showToast(err.message, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200 overflow-y-auto">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col my-8">
        {/* Header */}
        <div className="p-6 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-400 flex items-center justify-center">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                {role === 'admin'
                  ? 'Admin Security Access'
                  : role === 'uploader'
                    ? 'Camera Crew Login'
                    : customerLoginMethod === 'event' && customerAuthTab === 'signin'
                      ? 'Events Login'
                      : 'Customer Account Access'}
              </h3>
              <p className="text-xs text-slate-400">
                {role === 'admin'
                  ? 'Platform administrator security portal'
                  : role === 'uploader'
                    ? 'Field photographer & media crew upload access'
                    : customerLoginMethod === 'event' && customerAuthTab === 'signin'
                      ? 'Direct event gallery access via Event Code'
                      : 'Sign in or register, then link your photo galleries'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center text-sm transition-colors"
          >
            ✕
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-5">
          {/* Active Portal Banner (when switched via bottom inline links) */}
          {role === 'admin' && (
            <div className="p-3 rounded-2xl bg-rose-950/40 border border-rose-800/60 text-xs text-rose-300 flex items-center justify-between">
              <span className="font-bold flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-rose-400" /> Platform Admin Portal
              </span>
              <button
                type="button"
                onClick={() => { setRole('customer'); setCustomerLoginMethod('email'); setErrorMsg(null); setPassword(''); }}
                className="text-[11px] text-slate-300 hover:text-white underline"
              >
                ← Customer Sign In
              </button>
            </div>
          )}
          {role === 'uploader' && (
            <div className="p-3 rounded-2xl bg-blue-950/40 border border-blue-800/60 text-xs text-blue-300 flex items-center justify-between">
              <span className="font-bold flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-blue-400" /> Camera Crew Portal
              </span>
              <button
                type="button"
                onClick={() => { setRole('customer'); setCustomerLoginMethod('email'); setErrorMsg(null); setPassword(''); }}
                className="text-[11px] text-slate-300 hover:text-white underline"
              >
                ← Customer Sign In
              </button>
            </div>
          )}
          {role === 'customer' && customerAuthTab === 'signin' && customerLoginMethod === 'event' && (
            <div className="p-3 rounded-2xl bg-purple-950/40 border border-purple-800/60 text-xs text-purple-300 flex items-center justify-between">
              <span className="font-bold flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-purple-400" /> Events Log In (Event Code)
              </span>
              <button
                type="button"
                onClick={() => { setCustomerLoginMethod('email'); setErrorMsg(null); setPassword(''); }}
                className="text-[11px] text-slate-300 hover:text-white underline"
              >
                ← Customer Sign In
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2.5 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <div className="font-medium">{errorMsg}</div>
            </div>
          )}

          {forgotMode && (role !== 'customer' || (customerAuthTab === 'signin' && customerLoginMethod === 'email')) ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => { setForgotMode(false); setForgotStep('email'); setErrorMsg(null); }}
                className="text-xs text-slate-400 hover:text-white flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" /> Back to Sign In
              </button>

              {forgotStep === 'email' ? (
                <form onSubmit={handleSendResetOtp} className="space-y-4">
                  <div>
                    <label className="text-xs text-slate-300 font-medium">Account Email</label>
                    <div className="relative mt-1.5">
                      <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="email"
                        placeholder="name@domain.com"
                        value={forgotEmail}
                        onChange={e => { setForgotEmail(e.target.value); setErrorMsg(null); }}
                        className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                        required
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full py-3 rounded-2xl bg-cyan-500 text-slate-950 font-black text-sm hover:brightness-110 flex items-center justify-center gap-2"
                  >
                    {isLoading ? 'Sending OTP...' : 'Send 6-Digit Reset Code'} <ArrowRight className="w-4 h-4" />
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
                      placeholder="123456"
                      value={forgotOtp}
                      onChange={e => setForgotOtp(e.target.value.replace(/\D/g, ''))}
                      className="w-full mt-1.5 text-center py-2.5 bg-slate-950 border border-cyan-500/50 rounded-xl text-base font-mono tracking-[8px] font-bold text-cyan-400"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-300 font-medium">New Password</label>
                    <PasswordInput
                      placeholder="Min 6 characters"
                      value={forgotNewPassword}
                      onChange={e => setForgotNewPassword(e.target.value)}
                      className="mt-1.5"
                      inputClassName="w-full py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full py-3 rounded-2xl bg-cyan-500 text-slate-950 font-black text-sm hover:brightness-110 flex items-center justify-center gap-2"
                  >
                    {isLoading ? 'Updating...' : 'Reset Password'} <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}
            </div>
          ) : (
            <form onSubmit={handleSignIn} className="space-y-4">
              {/* Customer Sign In / Registration Mode Toggle (shown in Customer Account flow) */}
              {role === 'customer' && !(customerAuthTab === 'signin' && customerLoginMethod === 'event') && (
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                  <button
                    type="button"
                    onClick={() => { setCustomerAuthTab('signin'); setCustomerLoginMethod('email'); setErrorMsg(null); }}
                    className={`py-2 rounded-lg font-bold transition-all flex items-center justify-center gap-1.5 ${customerAuthTab === 'signin'
                      ? 'bg-cyan-500 text-slate-950 shadow-sm'
                      : 'text-slate-400 hover:text-white'
                      }`}
                  >
                    <KeyRound className="w-3.5 h-3.5" /> Customer Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => { setCustomerAuthTab('register'); setErrorMsg(null); }}
                    className={`py-2 rounded-lg font-bold transition-all flex items-center justify-center gap-1.5 ${customerAuthTab === 'register'
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                      }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" /> Register
                  </button>
                </div>
              )}

              {role === 'customer' && customerAuthTab === 'register' ? (
                <>
                  <div>
                    <label className="text-xs text-slate-300 font-medium">Full Name *</label>
                    <div className="relative mt-1">
                      <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="text"
                        placeholder="e.g. Sameer & Ananya"
                        value={fullName}
                        onChange={e => { setFullName(e.target.value); setErrorMsg(null); }}
                        className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-purple-500"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-slate-300 font-medium">Email Address *</label>
                      <div className="relative mt-1">
                        <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                        <input
                          type="email"
                          placeholder="you@domain.com"
                          value={email}
                          onChange={e => { setEmail(e.target.value); setErrorMsg(null); }}
                          className="w-full pl-10 pr-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-purple-500"
                          required
                        />
                      </div>
                    </div>
                    <div>
                      <label className="text-xs text-slate-300 font-medium">Mobile (Optional)</label>
                      <div className="relative mt-1">
                        <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                        <input
                          type="tel"
                          placeholder="+91 98765 43210"
                          value={mobile}
                          onChange={e => setMobile(e.target.value)}
                          className="w-full pl-10 pr-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-purple-500"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-slate-300 font-medium">Password *</label>
                      <PasswordInput
                        placeholder="Min 6 characters"
                        value={password}
                        onChange={e => { setPassword(e.target.value); setErrorMsg(null); }}
                        className="mt-1"
                        inputClassName="w-full py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-purple-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-300 font-medium">Confirm Password *</label>
                      <PasswordInput
                        placeholder="Repeat password"
                        value={confirmPassword}
                        onChange={e => { setConfirmPassword(e.target.value); setErrorMsg(null); }}
                        className="mt-1"
                        inputClassName="w-full py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-purple-500"
                        required
                      />
                    </div>
                  </div>
                </>
              ) : role === 'customer' && customerLoginMethod === 'event' ? (
                <>
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="text-xs text-slate-300 font-medium">Public Event Code</label>
                      <button
                        type="button"
                        onClick={() => { setEventCode('PX-339930'); setPassword('happywedding123'); setErrorMsg(null); }}
                        className="text-[11px] text-cyan-400 hover:text-cyan-300 font-semibold underline"
                      >
                        Use Sample Code
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder="e.g. PX-339930 or PX-829104"
                      value={eventCode}
                      onChange={e => { setEventCode(e.target.value); setErrorMsg(null); }}
                      className="w-full mt-1.5 px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white uppercase font-mono tracking-wider focus:outline-none focus:border-purple-500"
                      required
                    />
                  </div>
                  <div>
                    <div className="flex justify-between items-center">
                      <label className="text-xs text-slate-300 font-medium">Master Event Password</label>
                      <span className="text-[10px] text-slate-400 font-mono">
                        Default: <span className="text-cyan-400 font-bold">happywedding123</span>
                      </span>
                    </div>
                    <PasswordInput
                      placeholder="••••••••••••"
                      value={password}
                      onChange={e => { setPassword(e.target.value); setErrorMsg(null); }}
                      className="mt-1.5"
                      inputClassName="w-full py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                      required
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="text-xs text-slate-300 font-medium">Account Email</label>
                    <div className="relative mt-1.5">
                      <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="email"
                        placeholder="name@domain.com"
                        value={email}
                        onChange={e => { setEmail(e.target.value); setErrorMsg(null); }}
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
                      placeholder="••••••••••••"
                      value={password}
                      onChange={e => { setPassword(e.target.value); setErrorMsg(null); }}
                      className="mt-1.5"
                      inputClassName="w-full py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                      required
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className={`w-full py-3.5 rounded-2xl font-black shadow-lg flex items-center justify-center gap-2 text-sm transition-all ${role === 'customer'
                  ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-purple-500/20 hover:brightness-110'
                  : role === 'uploader'
                    ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white shadow-blue-500/20 hover:brightness-110'
                    : 'bg-gradient-to-r from-rose-600 to-red-600 text-white shadow-rose-500/20 hover:brightness-110'
                  }`}
              >
                {isLoading
                  ? 'Please wait...'
                  : role === 'customer' && customerAuthTab === 'register'
                    ? 'Create Customer Account'
                    : 'Sign In to Workspace'}{' '}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* Bottom Horizontal Inline Bar: Admin | Events Log In | Camera Crew Log In */}
          <div className="pt-3 border-t border-slate-800/80 flex items-center justify-center gap-2 sm:gap-3 flex-nowrap overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => { setRole('admin'); setForgotMode(false); setErrorMsg(null); setPassword(''); }}
              className={`inline-flex items-center gap-1 text-[11px] sm:text-xs whitespace-nowrap shrink-0 transition-colors ${role === 'admin'
                ? 'text-rose-400 font-bold'
                : 'text-slate-400 hover:text-rose-400 font-medium'
                }`}
            >
              <Lock className="w-3 h-3" />
              <span>Admin</span>
            </button>
            <span className="text-slate-700 text-xs select-none">|</span>
            <button
              type="button"
              onClick={() => { setRole('customer'); setCustomerAuthTab('signin'); setCustomerLoginMethod('event'); setForgotMode(false); setErrorMsg(null); setPassword(''); }}
              className={`inline-flex items-center gap-1 text-[11px] sm:text-xs whitespace-nowrap shrink-0 transition-colors ${role === 'customer' && customerAuthTab === 'signin' && customerLoginMethod === 'event'
                ? 'text-purple-400 font-bold'
                : 'text-slate-400 hover:text-purple-300 font-medium'
                }`}
            >
              <KeyRound className="w-3 h-3" />
              <span>Events Log In</span>
            </button>
            <span className="text-slate-700 text-xs select-none">|</span>
            <button
              type="button"
              onClick={() => { setRole('uploader'); setForgotMode(false); setErrorMsg(null); setPassword(''); }}
              className={`inline-flex items-center gap-1 text-[11px] sm:text-xs whitespace-nowrap shrink-0 transition-colors ${role === 'uploader'
                ? 'text-blue-400 font-bold'
                : 'text-slate-400 hover:text-blue-400 font-medium'
                }`}
            >
              <Camera className="w-3 h-3" />
              <span>Camera Crew Log In</span>
            </button>
          </div>
        </div>

        <div className="p-4 bg-slate-950/80 border-t border-slate-800 text-center text-[10px] text-slate-500">
          🔒 TLS 1.3 End-to-End Encrypted Session • PixLix Multi-Tenant Cloud
        </div>
      </div>
    </div>
  );
};
