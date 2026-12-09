import React, { useState, useEffect } from 'react';
import { Camera, Mail, Building2, User, Phone, MapPin, ArrowRight, Sparkles, CheckCircle2, ShieldCheck, CreditCard, Users, RefreshCw, ExternalLink, KeyRound, ChevronLeft } from 'lucide-react';
import confetti from 'canvas-confetti';
import { PasswordInput } from './PasswordInput';

interface StudioAuthPageProps {
  onLoginSuccess: (token: string, user: any) => void;
  showToast: (msg: string, type?: 'success' | 'error') => void;
  initialMode?: 'signin' | 'register';
  onSwitchToCustomer?: () => void;
}

export const StudioAuthPage: React.FC<StudioAuthPageProps> = ({
  onLoginSuccess,
  showToast,
  initialMode = 'signin',
  onSwitchToCustomer
}) => {
  const [mode, setMode] = useState<'signin' | 'register'>(initialMode);
  
  // Sign In State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  
  // Registration State
  const [studioName, setStudioName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [city, setCity] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // OTP Verification State
  const [showOtpStep, setShowOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [emailPreviewUrl, setEmailPreviewUrl] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [loading, setLoading] = useState(false);

  // Forgot Password State
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotStep, setForgotStep] = useState<'email' | 'reset'>('email');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [forgotPreviewUrl, setForgotPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setShowOtpStep(false);
    setForgotMode(false);
  }, [initialMode]);

  const handleSendResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) return;
    setLoading(true);
    try {
      const res = await fetch('/api/v1/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail.trim(), expectedRole: 'photographer' })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send reset code');
      setForgotStep('reset');
      setResendCooldown(60);
      setForgotPreviewUrl(data.previewUrl || null);
      showToast(`6-digit reset code sent to ${forgotEmail.trim()}!`);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (forgotOtp.trim().length !== 6) {
      showToast('Please enter the 6-digit reset code', 'error');
      return;
    }
    if (forgotNewPassword.length < 6) {
      showToast('Password must be at least 6 characters', 'error');
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      showToast('Passwords do not match', 'error');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/v1/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: forgotEmail.trim(),
          otp: forgotOtp.trim(),
          newPassword: forgotNewPassword,
          expectedRole: 'photographer'
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reset password');
      showToast('Password reset successfully! Please sign in with your new password.');
      setEmail(forgotEmail.trim());
      setPassword('');
      setForgotMode(false);
      setForgotStep('email');
      setForgotOtp('');
      setForgotNewPassword('');
      setForgotConfirmPassword('');
      setMode('signin');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // Resend cooldown timer
  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setTimeout(() => setResendCooldown(resendCooldown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCooldown]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password, expectedRole: 'photographer' })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Authentication failed');

      onLoginSuccess(data.token, data.user);
      showToast(`Welcome back, ${data.user.name}!`);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleInitiateRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studioName.trim() || !ownerName.trim() || !regEmail.trim() || !regPassword) {
      showToast('Please fill all mandatory fields', 'error');
      return;
    }
    if (regPassword.length < 6) {
      showToast('Password must be at least 6 characters', 'error');
      return;
    }
    if (regPassword !== confirmPassword) {
      showToast('Passwords do not match', 'error');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/v1/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: regEmail.trim(), purpose: 'Studio Registration' })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to dispatch verification code');

      setShowOtpStep(true);
      setResendCooldown(60);
      if (data.previewUrl) {
        setEmailPreviewUrl(data.previewUrl);
      }
      showToast(`Verification code sent to ${regEmail}!`);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAndRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpCode || otpCode.trim().length !== 6) {
      showToast('Please enter the 6-digit OTP code', 'error');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/v1/auth/register-photographer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studioName: studioName.trim(),
          name: ownerName.trim(),
          email: regEmail.trim().toLowerCase(),
          mobile: mobile.trim(),
          city: city.trim(),
          password: regPassword,
          otp: otpCode.trim()
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Registration failed');

      confetti({ particleCount: 90, spread: 80, origin: { y: 0.6 } });
      onLoginSuccess(data.token, data.user);
      showToast(`🎉 Studio registered & email verified! Welcome, ${data.user.name}`);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0) return;
    setLoading(true);
    try {
      const res = await fetch('/api/v1/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: regEmail.trim(), purpose: 'Studio Registration' })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to resend code');

      setResendCooldown(60);
      if (data.previewUrl) setEmailPreviewUrl(data.previewUrl);
      showToast('New verification code sent to your email!');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 sm:py-12 animate-in fade-in duration-300">
      {/* Top Breadcrumb/Back */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="text-cyan-400 font-bold uppercase tracking-wider">PixLix Studio Ecosystem</span>
          <span>•</span>
          <span>{mode === 'signin' ? 'Studio Sign In' : 'Studio Registration'}</span>
        </div>
        {onSwitchToCustomer && (
          <button
            type="button"
            onClick={onSwitchToCustomer}
            className="text-xs text-purple-400 hover:text-purple-300 font-semibold flex items-center gap-1.5"
          >
            <KeyRound className="w-3.5 h-3.5" /> Customer Account Login / Register →
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Side: Value Proposition & Security Checklist */}
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-950/80 border border-cyan-800/80 text-cyan-300 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" /> Dedicated Studio Portal
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-white leading-tight">
              {mode === 'signin' ? 'Manage Your Events & Guest Revenue' : 'Scale Your Studio with White-Glove Galleries'}
            </h1>
            <p className="text-slate-300 text-sm leading-relaxed">
              PixLix gives professional photography studios a high-security event media engine with instant guest photo monetisation.
            </p>
          </div>

          {/* Benefits List */}
          <div className="p-6 rounded-3xl bg-slate-900/60 border border-slate-800/80 space-y-4">
            <h3 className="text-xs uppercase tracking-wider font-bold text-slate-400">Everything Your Studio Needs</h3>
            
            <div className="space-y-3.5 text-xs text-slate-300">
              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 flex items-center justify-center shrink-0 mt-0.5">
                  <CreditCard className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="font-bold text-white">Automated ₹3 Guest Micro-Pay</div>
                  <div className="text-slate-400 text-[11px] mt-0.5">Guests unlock high-res photos via instant UPI with real-time payout tracking.</div>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-lg bg-purple-500/10 border border-purple-500/30 text-purple-400 flex items-center justify-center shrink-0 mt-0.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="font-bold text-white">Watermarked Previews & RAW Protection</div>
                  <div className="text-slate-400 text-[11px] mt-0.5">Previews are auto-watermarked and compressed in WebP. Master RAW originals stay locked.</div>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-lg bg-blue-500/10 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
                  <Users className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="font-bold text-white">Field Cameraman App</div>
                  <div className="text-slate-400 text-[11px] mt-0.5">Assign shooting crew with isolated upload-only access tokens.</div>
                </div>
              </div>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-cyan-950/20 border border-cyan-800/30 text-xs text-slate-400 flex items-center gap-3">
            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0"></div>
            <span>256-bit AES encryption active across all cloud photo storage.</span>
          </div>
        </div>

        {/* Right Side: Tabbed Form Container */}
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
          {/* Studio Page Tab Selector */}
          <div className="grid grid-cols-2 p-1.5 rounded-2xl bg-slate-950 border border-slate-800 text-xs font-semibold mb-6">
            <button
              type="button"
              onClick={() => { setMode('signin'); setShowOtpStep(false); }}
              className={`py-2.5 rounded-xl transition-all flex items-center justify-center gap-2 ${
                mode === 'signin'
                  ? 'bg-cyan-500 text-slate-950 font-bold shadow-md shadow-cyan-500/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Camera className="w-3.5 h-3.5" /> Studio Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setShowOtpStep(false); }}
              className={`py-2.5 rounded-xl transition-all flex items-center justify-center gap-2 ${
                mode === 'register'
                  ? 'bg-cyan-500 text-slate-950 font-bold shadow-md shadow-cyan-500/20'
                  : 'text-cyan-400 hover:text-cyan-300'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" /> Register New Studio
            </button>
          </div>

          {mode === 'signin' && forgotMode ? (
            /* STUDIO FORGOT PASSWORD & OTP RESET */
            <div className="space-y-5 animate-in fade-in duration-200">
              <button
                type="button"
                onClick={() => { setForgotMode(false); setForgotStep('email'); }}
                className="text-xs text-slate-400 hover:text-white flex items-center gap-1 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" /> Back to Studio Sign In
              </button>

              <div>
                <h3 className="text-lg font-extrabold text-white">Reset Studio Password</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {forgotStep === 'email'
                    ? 'Enter your registered studio email to receive a 6-digit verification code.'
                    : `Enter the 6-digit code sent to ${forgotEmail} and choose a new password.`}
                </p>
              </div>

              {forgotStep === 'email' ? (
                <form onSubmit={handleSendResetOtp} className="space-y-4">
                  <div>
                    <label className="text-xs text-slate-300 font-medium">Registered Studio Email</label>
                    <div className="relative mt-1.5">
                      <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="email"
                        value={forgotEmail}
                        onChange={e => setForgotEmail(e.target.value)}
                        placeholder="name@yourstudio.com"
                        className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                        required
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3.5 rounded-2xl bg-cyan-500 text-slate-950 font-black hover:brightness-110 shadow-lg shadow-cyan-500/20 text-sm flex items-center justify-center gap-2 transition-all"
                  >
                    {loading ? 'Sending Reset Code...' : 'Send 6-Digit Reset Code'} <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <form onSubmit={handleConfirmResetPassword} className="space-y-4">
                  {forgotPreviewUrl && (
                    <div className="p-3 rounded-2xl bg-cyan-950/40 border border-cyan-500/30 text-xs text-cyan-300 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Mail className="w-4 h-4 text-cyan-400" /> Inbuilt Test Mailbox
                      </span>
                      <a
                        href={forgotPreviewUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="underline font-bold flex items-center gap-1 text-cyan-400 hover:text-cyan-200"
                      >
                        View OTP Email <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}

                  <div>
                    <label className="text-xs text-slate-300 font-medium">6-Digit OTP Code</label>
                    <input
                      type="text"
                      maxLength={6}
                      placeholder="123456"
                      value={forgotOtp}
                      onChange={e => setForgotOtp(e.target.value.replace(/\D/g, ''))}
                      className="w-full mt-1.5 text-center py-2.5 bg-slate-950 border border-cyan-500/50 rounded-xl text-lg font-mono tracking-[8px] font-bold text-cyan-400 focus:outline-none focus:border-cyan-400"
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

                  <div>
                    <label className="text-xs text-slate-300 font-medium">Confirm New Password</label>
                    <PasswordInput
                      value={forgotConfirmPassword}
                      onChange={e => setForgotConfirmPassword(e.target.value)}
                      placeholder="Repeat new password"
                      className="mt-1.5"
                      inputClassName="w-full py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                      required
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3.5 rounded-2xl bg-cyan-500 text-slate-950 font-black hover:brightness-110 shadow-lg shadow-cyan-500/20 text-sm flex items-center justify-center gap-2 transition-all"
                  >
                    {loading ? 'Updating Password...' : 'Reset Password & Continue'} <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}
            </div>
          ) : mode === 'signin' ? (
            /* STUDIO SIGN IN */
            <div className="space-y-5">
              <form onSubmit={handleSignIn} className="space-y-4">
                <div>
                  <label className="text-xs text-slate-300 font-medium">Studio Account Email</label>
                  <div className="relative mt-1.5">
                    <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="name@yourstudio.com"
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
                      onClick={() => { setForgotMode(true); setForgotStep('email'); setForgotEmail(email); }}
                      className="text-[11px] text-cyan-400 cursor-pointer hover:underline font-semibold"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <PasswordInput
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="mt-1.5"
                    inputClassName="w-full py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 rounded-2xl bg-cyan-500 text-slate-950 font-black hover:brightness-110 shadow-lg shadow-cyan-500/20 text-sm flex items-center justify-center gap-2 transition-all"
                >
                  {loading ? 'Authenticating...' : 'Sign In to Studio Workspace'} <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div className="text-center pt-2">
                <p className="text-xs text-slate-400">
                  New to PixLix?{' '}
                  <button
                    type="button"
                    onClick={() => { setMode('register'); setShowOtpStep(false); }}
                    className="text-cyan-400 font-bold hover:underline"
                  >
                    Register your studio here →
                  </button>
                </p>
              </div>
            </div>
          ) : showOtpStep ? (
            /* OTP VERIFICATION STEP */
            <div className="space-y-6 animate-in fade-in duration-300">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowOtpStep(false)}
                  className="text-xs text-slate-400 hover:text-white flex items-center gap-1 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" /> Edit details
                </button>
              </div>

              <div className="text-center space-y-2">
                <div className="w-14 h-14 rounded-3xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-400 flex items-center justify-center mx-auto shadow-lg shadow-cyan-500/20">
                  <KeyRound className="w-7 h-7" />
                </div>
                <h3 className="text-xl font-extrabold text-white">Enter Email Verification Code</h3>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  We dispatched a 6-digit one-time code to <strong className="text-cyan-300">{regEmail}</strong> via SMTP.
                </p>
              </div>

              {emailPreviewUrl && (
                <div className="p-3 rounded-2xl bg-cyan-950/40 border border-cyan-500/30 text-xs text-cyan-300 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Mail className="w-4 h-4 text-cyan-400" /> Inbuilt SMTP Test Mailbox
                  </span>
                  <a
                    href={emailPreviewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="underline font-bold flex items-center gap-1 text-cyan-400 hover:text-cyan-200"
                  >
                    View Email Preview <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}

              <form onSubmit={handleVerifyAndRegister} className="space-y-5">
                <div>
                  <label className="text-xs text-slate-300 font-medium block text-center mb-2">
                    6-Digit Verification Code (OTP)
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    placeholder="••••••"
                    value={otpCode}
                    onChange={e => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    className="w-full text-center py-3.5 bg-slate-950 border border-cyan-500/60 rounded-2xl text-2xl font-mono tracking-[12px] font-black text-cyan-400 focus:outline-none focus:border-cyan-400 shadow-inner"
                    autoFocus
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || otpCode.length !== 6}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-black hover:brightness-110 shadow-lg shadow-cyan-500/25 flex items-center justify-center gap-2 text-sm transition-all disabled:opacity-50"
                >
                  {loading ? 'Verifying OTP & Creating Account...' : 'Verify Email & Launch Studio'} <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div className="text-center pt-2 flex items-center justify-center gap-4 text-xs">
                <span className="text-slate-400">Didn't receive the email?</span>
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={resendCooldown > 0 || loading}
                  className="text-cyan-400 font-bold hover:underline flex items-center gap-1 disabled:text-slate-500"
                >
                  <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                  {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : 'Resend Code'}
                </button>
              </div>
            </div>
          ) : (
            /* STUDIO REGISTRATION FORM */
            <form onSubmit={handleInitiateRegister} className="space-y-3.5">
              <div className="p-3 rounded-2xl bg-cyan-950/40 border border-cyan-800/40 text-[11px] text-cyan-300 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-cyan-400" /> Partner Studio Registration
                </div>
                <div className="text-slate-300 text-[11px] leading-relaxed">
                  Join as a verified studio partner. We verify all studios with a 6-digit email OTP via our secure SMTP delivery system.
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-300 font-medium">Studio / Business Name *</label>
                <div className="relative mt-1">
                  <Building2 className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    placeholder="e.g. Royal Heritage Wedding Studio"
                    value={studioName}
                    onChange={e => setStudioName(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-300 font-medium">Owner / Lead Photographer Name *</label>
                <div className="relative mt-1">
                  <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    placeholder="e.g. Rajesh Sharma"
                    value={ownerName}
                    onChange={e => setOwnerName(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-300 font-medium">Business Email (For OTP) *</label>
                  <div className="relative mt-1">
                    <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      type="email"
                      placeholder="contact@studio.in"
                      value={regEmail}
                      onChange={e => setRegEmail(e.target.value)}
                      className="w-full pl-10 pr-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-500"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-300 font-medium">Mobile / WhatsApp</label>
                  <div className="relative mt-1">
                    <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      type="tel"
                      placeholder="+91 98765 43210"
                      value={mobile}
                      onChange={e => setMobile(e.target.value)}
                      className="w-full pl-10 pr-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-300 font-medium">Operating City / Region</label>
                <div className="relative mt-1">
                  <MapPin className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    name="city"
                    autoComplete="address-level2"
                    placeholder="e.g. Delhi NCR, Jaipur, Udaipur, Mumbai"
                    value={city}
                    onChange={e => setCity(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-300 font-medium">Create Password *</label>
                  <PasswordInput
                    autoComplete="new-password"
                    placeholder="Min 6 chars"
                    value={regPassword}
                    onChange={e => setRegPassword(e.target.value)}
                    className="mt-1"
                    inputClassName="w-full py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-500"
                    required
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-300 font-medium">Confirm Password *</label>
                  <PasswordInput
                    autoComplete="new-password"
                    placeholder="Repeat password"
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    className="mt-1"
                    inputClassName="w-full py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-500"
                    required
                  />
                </div>
              </div>

              {/* Guarantees */}
              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Instant Event Vault</span>
                <span className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> ₹3 UPI Monetization</span>
                <span className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Cameraman Delegation</span>
                <span className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> 256-bit AES Vault</span>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 py-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-black hover:brightness-110 shadow-lg shadow-cyan-500/25 flex items-center justify-center gap-2 text-sm transition-all"
              >
                {loading ? 'Sending Verification Code...' : 'Verify Email & Create Studio'} <ArrowRight className="w-4 h-4" />
              </button>

              <div className="pt-1 text-center">
                <p className="text-xs text-slate-400">
                  Already registered?{' '}
                  <button
                    type="button"
                    onClick={() => { setMode('signin'); setShowOtpStep(false); }}
                    className="text-cyan-400 font-bold hover:underline"
                  >
                    Sign in to your studio workspace →
                  </button>
                </p>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
