import React, { useState } from 'react';
import { Lock, Mail, KeyRound, ArrowRight, Heart, Camera, AlertCircle } from 'lucide-react';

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

  // Sign In State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [eventCode, setEventCode] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMsg(null);

    try {
      if (role === 'customer') {
        // Customer event login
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
        // Cameraman or Admin login
        const res = await fetch('/api/v1/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim(), password })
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
                {role === 'customer' ? 'Customer Event Access' : role === 'uploader' ? 'Cameraman Crew Login' : 'Admin Security Access'}
              </h3>
              <p className="text-xs text-slate-400">
                {role === 'customer'
                  ? 'Access your private wedding or event gallery'
                  : 'Secure role-based account authentication'}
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
          {/* Role Selection (Customer & Crew only) */}
          <div>
            {role === 'admin' ? (
              <div className="p-3 rounded-2xl bg-rose-950/40 border border-rose-800/60 text-xs text-rose-300 flex items-center justify-between">
                <span className="font-bold flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-rose-400" /> Platform Admin Portal
                </span>
                <button
                  type="button"
                  onClick={() => { setRole('customer'); setPassword(''); }}
                  className="text-[11px] text-slate-400 hover:text-white underline"
                >
                  ← Back to Customer Login
                </button>
              </div>
            ) : (
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-2">Select Your Portal</label>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-950 border border-slate-800 text-xs">
                  <button
                    type="button"
                    onClick={() => { setRole('customer'); setPassword(''); }}
                    className={`py-2.5 rounded-xl font-semibold transition-all flex items-center justify-center gap-2 ${role === 'customer'
                        ? 'bg-purple-600 text-white shadow-md shadow-purple-500/20 font-bold'
                        : 'text-slate-400 hover:text-white'
                      }`}
                  >
                    <Heart className="w-3.5 h-3.5 text-rose-400" /> Customer / Family
                  </button>
                  <button
                    type="button"
                    onClick={() => { setRole('uploader'); setPassword(''); }}
                    className={`py-2.5 rounded-xl font-semibold transition-all flex items-center justify-center gap-2 ${role === 'uploader'
                        ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20 font-bold'
                        : 'text-slate-400 hover:text-white'
                      }`}
                  >
                    <Camera className="w-3.5 h-3.5 text-blue-400" /> Crew / Cameraman
                  </button>
                </div>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2.5 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <div className="font-medium">{errorMsg}</div>
            </div>
          )}

          <form onSubmit={handleSignIn} className="space-y-4">
            {role === 'customer' ? (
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
            ) : (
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
            )}

            <div>
              <div className="flex justify-between items-center">
                <label className="text-xs text-slate-300 font-medium">
                  {role === 'customer' ? 'Master Event Password' : 'Password'}
                </label>
                {role === 'customer' && (
                  <span className="text-[10px] text-slate-400 font-mono">
                    Default: <span className="text-cyan-400 font-bold">happywedding123</span>
                  </span>
                )}
              </div>
              <div className="relative mt-1.5">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                <input
                  type="password"
                  placeholder="••••••••••••"
                  value={password}
                  onChange={e => { setPassword(e.target.value); setErrorMsg(null); }}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                  required
                />
              </div>
            </div>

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
              {isLoading ? 'Verifying Credentials...' : 'Sign In to Workspace'} <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Bottom Link: Admin Login at the very bottom */}
          <div className="pt-3 border-t border-slate-800/80 text-center">
            <button
              type="button"
              onClick={() => { setRole('admin'); setPassword(''); }}
              className={`inline-flex items-center gap-1.5 text-xs transition-colors font-medium ${role === 'admin'
                  ? 'text-rose-400 font-bold'
                  : 'text-slate-500 hover:text-rose-400'
                }`}
            >
              <Lock className="w-3.5 h-3.5" />
              {role === 'admin' ? '• System Admin Active' : 'Admin Login →'}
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
