import React from 'react';
import { Camera, QrCode, UploadCloud, ShieldCheck, CheckCircle2, ArrowRight, Sparkles, Lock, CreditCard, Users, Heart, Building2, BadgeCheck } from 'lucide-react';

interface ModernHomeProps {
  setActiveTab: (tab: any) => void;
  onQuickLogin: (role: string) => void;
  onRegisterStudio?: () => void;
}

export const ModernHome: React.FC<ModernHomeProps> = ({ setActiveTab, onQuickLogin, onRegisterStudio }) => {
  return (
    <div className="space-y-20 pb-20">
      {/* 1. HERO SECTION */}
      <section className="relative overflow-hidden pt-12 pb-20 px-4">
        {/* Ambient Gradient Glows */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[350px] bg-gradient-to-tr from-cyan-600/20 to-blue-600/20 blur-[130px] rounded-full pointer-events-none"></div>

        <div className="max-w-5xl mx-auto text-center space-y-8 relative z-10">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-cyan-950/80 border border-cyan-800/60 text-cyan-300 text-xs font-semibold shadow-inner shadow-cyan-500/10 animate-pulse">
            <Sparkles className="w-4 h-4 text-cyan-400" /> Next-Gen Event Media & Guest Monetization Engine
          </div>

          <h1 className="text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-black tracking-tight text-white leading-[1.15] sm:leading-[1.1]">
            Every Event. <br />
            <span className="bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 via-sky-300 to-indigo-400">
              Every Precious Memory.
            </span>
          </h1>

          <p className="text-slate-300 text-sm sm:text-lg md:text-xl leading-relaxed max-w-3xl mx-auto font-light">
            PixLix connects studios, event hosts, and guests into a unified private media ecosystem. 
            Host high-volume RAW galleries, give families full master control, and allow wedding guests to download moments for just <strong className="text-cyan-400 font-bold">₹3 per photo</strong>.
          </p>

          {/* Action CTAs (Responsive Stack on Mobile, Row on Laptops/Mac) */}
          <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 sm:gap-4 pt-2 sm:pt-4 w-full">
            {onRegisterStudio && (
              <button
                onClick={onRegisterStudio}
                className="w-full sm:w-auto px-6 sm:px-8 py-3.5 sm:py-4 rounded-2xl bg-gradient-to-r from-cyan-500 via-sky-400 to-blue-600 text-slate-950 font-black hover:brightness-110 shadow-xl shadow-cyan-500/30 transition-all flex items-center justify-center gap-2.5 text-sm sm:text-base"
              >
                <Building2 className="w-5 h-5" /> Register Your Studio <Sparkles className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={() => onQuickLogin('photographer')}
              className="w-full sm:w-auto px-6 sm:px-8 py-3.5 sm:py-4 rounded-2xl bg-slate-900/90 border border-cyan-500/40 text-cyan-300 font-bold hover:bg-slate-800 transition-all flex items-center justify-center gap-2.5 text-sm sm:text-base"
            >
              <Camera className="w-5 h-5 text-cyan-400" /> Studio Sign In <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => setActiveTab('customer')}
              className="w-full sm:w-auto px-6 sm:px-8 py-3.5 sm:py-4 rounded-2xl bg-slate-900/90 border border-slate-700/80 text-white font-bold hover:bg-slate-800 hover:border-slate-600 transition-all flex items-center justify-center gap-2.5 text-sm sm:text-base"
            >
              <Heart className="w-5 h-5 text-rose-400" /> Family & Client Access
            </button>
            <button
              onClick={() => setActiveTab('guest')}
              className="w-full sm:w-auto px-5 sm:px-6 py-3 sm:py-4 rounded-2xl bg-slate-900/60 border border-slate-800 text-slate-300 font-semibold hover:bg-slate-800/80 transition-all flex items-center justify-center gap-2 text-xs sm:text-sm"
            >
              <QrCode className="w-4 h-4" /> Guest QR Gallery
            </button>
          </div>

          {/* Social Proof Stats */}
          <div className="pt-10 grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-4xl mx-auto border-t border-slate-900/80">
            <div className="p-4 rounded-2xl bg-slate-900/40 border border-slate-800/60 text-center">
              <div className="text-2xl sm:text-3xl font-black text-white">50k+</div>
              <span className="text-xs text-slate-400 mt-0.5 block">Photos Processed</span>
            </div>
            <div className="p-4 rounded-2xl bg-slate-900/40 border border-slate-800/60 text-center">
              <div className="text-2xl sm:text-3xl font-black text-cyan-400">₹3</div>
              <span className="text-xs text-slate-400 mt-0.5 block">Micro-Pay Downloads</span>
            </div>
            <div className="p-4 rounded-2xl bg-slate-900/40 border border-slate-800/60 text-center">
              <div className="text-2xl sm:text-3xl font-black text-emerald-400">256-bit</div>
              <span className="text-xs text-slate-400 mt-0.5 block">AES Vault Security</span>
            </div>
            <div className="p-4 rounded-2xl bg-slate-900/40 border border-slate-800/60 text-center">
              <div className="text-2xl sm:text-3xl font-black text-indigo-400">99.9%</div>
              <span className="text-xs text-slate-400 mt-0.5 block">Uptime Reliability</span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. THE THREE WORKFLOW PILLARS (SRS 1.1) */}
      <section className="max-w-6xl mx-auto px-4">
        <div className="text-center max-w-2xl mx-auto mb-14 space-y-3">
          <span className="text-xs font-mono uppercase text-cyan-400 font-bold tracking-widest">Architectural Pillars</span>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-white">Engineered For Perfection at Every Step</h2>
          <p className="text-slate-400 text-sm">Separation of concerns between photographer studio, client privacy, and guest sharing.</p>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          {/* Card 1 */}
          <div className="p-8 rounded-3xl bg-slate-900/50 border border-slate-800 hover:border-cyan-500/40 transition-all flex flex-col justify-between space-y-6 shadow-xl">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
                <Camera className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-white">For Photographers & Studios</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Host client events in private multi-tenant storage. Assign field cameramen with restricted upload-only tokens. Deliver white-glove event portals to clients in seconds.
              </p>
            </div>
            <div className="flex items-center gap-3">
              {onRegisterStudio && (
                <button
                  onClick={onRegisterStudio}
                  className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs hover:brightness-110 transition-all"
                >
                  Register Studio
                </button>
              )}
              <button
                onClick={() => onQuickLogin('photographer')}
                className="text-xs font-bold text-cyan-400 hover:text-cyan-300 flex items-center gap-1.5"
              >
                Sign In →
              </button>
            </div>
          </div>

          {/* Card 2 */}
          <div className="p-8 rounded-3xl bg-slate-900/50 border border-slate-800 hover:border-purple-500/40 transition-all flex flex-col justify-between space-y-6 shadow-xl">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
                <Heart className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-white">For Couples & Event Hosts</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Log in using your private Event Code. Download full-resolution RAW master files completely free. Generate custom QR codes with granular permissions for extended relatives.
              </p>
            </div>
            <button
              onClick={() => setActiveTab('customer')}
              className="text-xs font-bold text-purple-400 hover:text-purple-300 flex items-center gap-1.5"
            >
              Enter Client Gallery →
            </button>
          </div>

          {/* Card 3 */}
          <div className="p-8 rounded-3xl bg-slate-900/50 border border-slate-800 hover:border-emerald-500/40 transition-all flex flex-col justify-between space-y-6 shadow-xl">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                <CreditCard className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-white">For Wedding Guests & Friends</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Scan the table QR code to explore watermarked ceremony moments. Pay ₹3 via UPI (GPay/PhonePe) to instantly unlock and save full-resolution photos directly to your phone.
              </p>
            </div>
            <button
              onClick={() => setActiveTab('guest')}
              className="text-xs font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1.5"
            >
              Explore Guest Experience →
            </button>
          </div>
        </div>
      </section>

      {/* 3. DEDICATED STUDIO REGISTRATION & PARTNERSHIP CALLOUT */}
      <section className="max-w-6xl mx-auto px-4">
        <div className="p-8 sm:p-12 rounded-3xl bg-gradient-to-br from-slate-900 via-cyan-950/40 to-slate-900 border border-cyan-800/40 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none"></div>

          <div className="flex flex-col lg:flex-row items-center justify-between gap-8 relative z-10">
            <div className="space-y-4 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-950/80 border border-cyan-800/80 text-cyan-300 text-xs font-semibold">
                <BadgeCheck className="w-4 h-4 text-cyan-400" /> PixLix Certified Studio Network
              </div>
              <h3 className="text-3xl sm:text-4xl font-extrabold text-white">
                Power Your Photography Business with PixLix
              </h3>
              <p className="text-slate-300 text-sm leading-relaxed">
                Whether you shoot 10 weddings a year or 500, PixLix eliminates manual Google Drive links, protects your RAW originals, and unlocks automated ₹3 guest photo sales with direct bank deposits.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs text-slate-300">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>Instant Studio Workspace & Custom Branding</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>Automated Watermark Protection on Previews</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>Dedicated Field Cameraman App Accounts</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>Direct ₹3 UPI Revenue on All Guest Downloads</span>
                </div>
              </div>
            </div>

            <div className="shrink-0 w-full lg:w-auto flex flex-col items-center gap-3">
              {onRegisterStudio && (
                <button
                  onClick={onRegisterStudio}
                  className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-cyan-500 text-slate-950 font-black hover:brightness-110 shadow-xl shadow-cyan-500/30 transition-all flex items-center justify-center gap-2.5 text-base"
                >
                  <Building2 className="w-5 h-5" /> Register Your Studio Now
                </button>
              )}
              <span className="text-xs text-slate-400 font-mono">100% Free Signup • Zero Setup Fee</span>
            </div>
          </div>
        </div>
      </section>

      {/* 4. SECURITY & ENCRYPTION SHOWCASE (SRS 9 & 10) */}
      <section className="max-w-6xl mx-auto px-4">
        <div className="p-8 sm:p-12 rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950/70 border border-cyan-800/40 shadow-2xl flex flex-col lg:flex-row items-center justify-between gap-8">
          <div className="space-y-4 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950/80 border border-emerald-800/80 text-emerald-300 text-xs font-semibold">
              <Lock className="w-3.5 h-3.5" /> High-Entropy Token Isolation (SRS 5.4)
            </div>
            <h3 className="text-2xl sm:text-3xl font-extrabold text-white">Your Master Credentials Never Leak to Guests</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              PixLix generates separate cryptographic guest tokens for relatives. Your master event credentials and full-resolution raw storage remain isolated behind signed access walls.
            </p>
            <div className="flex flex-wrap gap-4 pt-2 text-xs text-slate-400">
              <span className="flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-emerald-400" /> Private S3 Buckets</span>
              <span className="flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-emerald-400" /> Watermarked Previews</span>
              <span className="flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-emerald-400" /> Instant UPI Webhooks</span>
            </div>
          </div>

          <div className="w-full lg:w-auto p-6 rounded-2xl bg-slate-950/90 border border-slate-800/90 text-xs space-y-3 font-mono">
            <div className="flex justify-between items-center text-slate-400 pb-2 border-b border-slate-800">
              <span>SECURITY PROTOCOL</span>
              <span className="text-emerald-400 font-bold">ACTIVE</span>
            </div>
            <div className="space-y-1.5 text-slate-300">
              <div>TLS Transport: <span className="text-cyan-400">TLS 1.3 (AES-256-GCM)</span></div>
              <div>Password Hashing: <span className="text-cyan-400">Argon2id + Bcrypt</span></div>
              <div>Token Entropy: <span className="text-cyan-400">256-bit Random Hex</span></div>
              <div>Storage Permission: <span className="text-cyan-400">Strict Signed-Only</span></div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
