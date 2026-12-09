import React from 'react';
import {
  Camera, QrCode, CheckCircle2, ArrowRight, Sparkles, Lock,
  CreditCard, Heart, Building2, BadgeCheck, Film, Bookmark, AtSign, ScanLine
} from 'lucide-react';
import { PingIcon, VybeIcon, PixligramWordmark, PixligramEmblem } from './SocialFeedPage';

interface ModernHomeProps {
  setActiveTab: (tab: any) => void;
  onOpenSocial?: (view?: 'feed' | 'vybe' | 'compose' | 'search') => void;
  onQuickLogin: (role: string) => void;
  onRegisterStudio?: () => void;
  onCustomerAuth?: (mode: 'signin' | 'register') => void;
}

export const ModernHome: React.FC<ModernHomeProps> = ({
  setActiveTab,
  onOpenSocial,
  onQuickLogin,
  onRegisterStudio,
  onCustomerAuth
}) => {
  const openSocial = (view: 'feed' | 'vybe' | 'compose' | 'search' = 'feed') => {
    if (onOpenSocial) {
      onOpenSocial(view);
    } else {
      setActiveTab('feed');
    }
  };

  return (
    <div className="space-y-16 sm:space-y-20 pb-20">
      {/* 1. HERO SECTION */}
      <section className="relative overflow-hidden pt-10 sm:pt-14 pb-16 sm:pb-20 px-4">
        {/* Ambient Gradient Glows */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[680px] h-[380px] bg-gradient-to-tr from-fuchsia-600/20 via-cyan-600/20 to-indigo-600/20 blur-[130px] rounded-full pointer-events-none"></div>

        <div className="max-w-5xl mx-auto text-center space-y-7 relative z-10">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-slate-900/90 border border-fuchsia-500/40 text-slate-200 text-xs font-semibold shadow-lg shadow-fuchsia-500/10">
            <PixligramEmblem className="w-5 h-5 shrink-0" />
            <span className="font-black inline-flex items-center gap-1.5">
              <span className="bg-clip-text text-transparent bg-gradient-to-r from-white to-cyan-400">PixLix</span>
              <span className="text-slate-500">×</span>
              <PixligramWordmark className="text-xs" />
            </span>
            <span className="text-slate-500">•</span>
            <span className="text-cyan-300">Event Media Vaults & Social Moments</span>
          </div>

          <h1 className="text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-black tracking-tight text-white leading-[1.12] sm:leading-[1.08]">
            Every Event. <br />
            <span className="bg-clip-text text-transparent bg-gradient-to-r from-amber-300 via-rose-400 to-cyan-400">
              Every Precious Memory.
            </span>
          </h1>

          <p className="text-slate-300 text-sm sm:text-lg md:text-xl leading-relaxed max-w-3xl mx-auto font-light">
            PixLix unites private studio vaults with <strong className="text-fuchsia-300 font-bold">PIXLIGRAM</strong> — share
            24h Moments &amp; Vybe reels, chat via Ping, scan Event QR codes, and unlock full-resolution wedding &amp; event photos for just{' '}
            <strong className="text-cyan-400 font-bold">₹3 per photo</strong>.
          </p>

          {/* Action CTAs */}
          <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 sm:gap-3.5 pt-2 w-full">
            <button
              onClick={() => openSocial('feed')}
              className="w-full sm:w-auto px-6 sm:px-7 py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 via-rose-500 to-fuchsia-600 text-white font-black hover:brightness-110 shadow-xl shadow-rose-500/25 transition-all flex items-center justify-center gap-2.5 text-sm sm:text-base"
            >
              <PixligramEmblem className="w-5 h-5 shrink-0" />
              Open Pixligram <ArrowRight className="w-4 h-4" />
            </button>

            <button
              onClick={() => openSocial('vybe')}
              className="w-full sm:w-auto px-5 sm:px-6 py-3.5 rounded-2xl bg-slate-900/90 border border-amber-500/40 text-amber-300 font-bold hover:bg-slate-800 transition-all flex items-center justify-center gap-2 text-sm sm:text-base"
            >
              <VybeIcon className="w-4 h-4 text-amber-400" /> Watch Vybe
            </button>

            {onRegisterStudio && (
              <button
                onClick={onRegisterStudio}
                className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-black hover:brightness-110 shadow-xl shadow-cyan-500/25 transition-all flex items-center justify-center gap-2 text-sm sm:text-base"
              >
                <Building2 className="w-4 h-4" /> Register Studio
              </button>
            )}

            <button
              onClick={() => (onCustomerAuth ? onCustomerAuth('signin') : setActiveTab('customer'))}
              className="w-full sm:w-auto px-5 sm:px-6 py-3.5 rounded-2xl bg-slate-900/90 border border-purple-500/40 text-purple-200 font-bold hover:bg-slate-800 transition-all flex items-center justify-center gap-2 text-sm"
            >
              <Heart className="w-4 h-4 text-rose-400" /> Event Gallery
            </button>

            <button
              onClick={() => setActiveTab('guest')}
              className="w-full sm:w-auto px-5 py-3.5 rounded-2xl bg-slate-900/70 border border-emerald-500/35 text-emerald-300 font-semibold hover:bg-slate-800/80 transition-all flex items-center justify-center gap-2 text-sm"
            >
              <QrCode className="w-4 h-4" /> QR &amp; Event ID Access
            </button>
          </div>

          {/* Platform Stats */}
          <div className="pt-8 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 max-w-4xl mx-auto border-t border-slate-900/80">
            <div className="p-4 rounded-2xl bg-slate-900/45 border border-slate-800/70 text-center">
              <div className="text-2xl sm:text-3xl font-black bg-clip-text text-transparent bg-gradient-to-r from-amber-300 to-fuchsia-400">
                24h
              </div>
              <span className="text-xs text-slate-400 mt-0.5 block">Moments, Filters &amp; Vybe</span>
            </div>
            <div className="p-4 rounded-2xl bg-slate-900/45 border border-slate-800/70 text-center">
              <div className="text-2xl sm:text-3xl font-black text-cyan-400">₹3</div>
              <span className="text-xs text-slate-400 mt-0.5 block">Micro-Pay HD Downloads</span>
            </div>
            <div className="p-4 rounded-2xl bg-slate-900/45 border border-slate-800/70 text-center">
              <div className="text-2xl sm:text-3xl font-black text-emerald-400">QR + ID</div>
              <span className="text-xs text-slate-400 mt-0.5 block">Camera Scan &amp; Event Code</span>
            </div>
            <div className="p-4 rounded-2xl bg-slate-900/45 border border-slate-800/70 text-center">
              <div className="text-2xl sm:text-3xl font-black text-indigo-400">256-bit</div>
              <span className="text-xs text-slate-400 mt-0.5 block">AES Signed Vaults</span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. PIXLIGRAM SOCIAL SPOTLIGHT */}
      <section className="max-w-6xl mx-auto px-4">
        <div className="p-6 sm:p-10 rounded-3xl bg-gradient-to-br from-slate-900 via-fuchsia-950/20 to-slate-900 border border-fuchsia-500/30 shadow-2xl relative overflow-hidden">
          <div className="absolute -top-24 -right-24 w-80 h-80 bg-fuchsia-500/15 rounded-full blur-3xl pointer-events-none"></div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center relative z-10">
            {/* Corrected Full Brand Card */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-2xl bg-white p-5 sm:p-6 shadow-xl border border-white/20">
                <img
                  src="/pixligram-logo.jpg"
                  alt="PIXLIGRAM — Connect • Share • Download"
                  className="w-full h-auto max-h-56 object-contain mx-auto"
                />
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  onClick={() => openSocial('feed')}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-rose-500 to-fuchsia-600 text-white font-bold text-xs hover:brightness-110 transition-all flex items-center justify-center gap-1.5 shadow-lg shadow-rose-500/20"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Explore Feed
                </button>
                <button
                  onClick={() => openSocial('compose')}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-slate-950 border border-cyan-500/40 text-cyan-300 font-bold text-xs hover:bg-slate-800 transition-all flex items-center justify-center gap-1.5"
                >
                  <Camera className="w-3.5 h-3.5" /> Post / Story
                </button>
              </div>
            </div>

            {/* Feature Grid */}
            <div className="lg:col-span-7 space-y-5">
              <div className="space-y-2">
                <span className="text-[11px] font-mono uppercase tracking-widest text-fuchsia-400 font-bold">
                  Social Event Community
                </span>
                <h2 className="text-2xl sm:text-3xl font-black text-white">
                  Connect, Share &amp; Relive Highlights on PIXLIGRAM
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Built right beside your private PixLix vaults — post wedding highlights, design expressive 24h Stories,
                  binge vertical Vybe reels, and chat with creators via Ping.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800/90 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-cyan-300">
                    <Sparkles className="w-4 h-4 text-cyan-400" /> Moments Story Studio
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Add 24h Stories with custom fonts, colors, live visual filters, @mentions, location &amp; music vibe stickers.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800/90 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                    <Film className="w-4 h-4 text-amber-400" /> Fullscreen Vybe Reels
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Tap any video in the feed to jump straight into snap-scrolling 9:16 Vybe reels with instant playback.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800/90 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                    <PingIcon className="w-4 h-4 text-emerald-400" /> Ping &amp; Emoji Studio
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Direct message friends or share posts privately with custom Ping emojis, double-tap likes &amp; live alerts.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800/90 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-fuchsia-300">
                    <Bookmark className="w-4 h-4 text-fuchsia-400" /> Save, Repost &amp; Unique @Handles
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Claim your unique @username, share scannable profile QR cards, bookmark favorites &amp; repost to your profile.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. THE THREE WORKFLOW PILLARS */}
      <section className="max-w-6xl mx-auto px-4">
        <div className="text-center max-w-2xl mx-auto mb-12 space-y-3">
          <span className="text-xs font-mono uppercase text-cyan-400 font-bold tracking-widest">Architectural Pillars</span>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-white">Engineered For Perfection at Every Step</h2>
          <p className="text-slate-400 text-sm">Clean separation between photographer studio, host privacy, and guest sharing.</p>
        </div>

        <div className="grid md:grid-cols-3 gap-7">
          {/* Card 1 */}
          <div className="p-7 rounded-3xl bg-slate-900/55 border border-slate-800 hover:border-cyan-500/40 transition-all flex flex-col justify-between space-y-6 shadow-xl">
            <div className="space-y-3.5">
              <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
                <Camera className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-white">For Photographers &amp; Studios</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Host client events in private vaults, assign field cameramen by verified <strong className="text-cyan-300">@username</strong>, and publish custom QR + Event Code portals in seconds.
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
                Studio Sign In →
              </button>
            </div>
          </div>

          {/* Card 2 */}
          <div className="p-7 rounded-3xl bg-slate-900/55 border border-slate-800 hover:border-purple-500/40 transition-all flex flex-col justify-between space-y-6 shadow-xl">
            <div className="space-y-3.5">
              <div className="w-12 h-12 rounded-2xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
                <Heart className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-white">For Couples &amp; Event Hosts</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Unlock your gallery with your Event ID or email account. Download full-resolution originals free, share highlights on Pixligram, and generate guest QR passes.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => (onCustomerAuth ? onCustomerAuth('register') : setActiveTab('customer'))}
                className="px-4 py-2 rounded-xl bg-purple-600 text-white font-bold text-xs hover:brightness-110 transition-all"
              >
                Register Account
              </button>
              <button
                onClick={() => (onCustomerAuth ? onCustomerAuth('signin') : setActiveTab('customer'))}
                className="text-xs font-bold text-purple-400 hover:text-purple-300 flex items-center gap-1.5"
              >
                Event Sign In →
              </button>
            </div>
          </div>

          {/* Card 3 */}
          <div className="p-7 rounded-3xl bg-slate-900/55 border border-slate-800 hover:border-emerald-500/40 transition-all flex flex-col justify-between space-y-6 shadow-xl">
            <div className="space-y-3.5">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                <ScanLine className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-white">For Wedding Guests &amp; Friends</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Scan table QR codes with the live camera scanner or enter an <strong className="text-emerald-300">Event ID + Password</strong>. Unlock HD photos for ₹3 via UPI instantly.
              </p>
            </div>
            <button
              onClick={() => setActiveTab('guest')}
              className="text-xs font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1.5"
            >
              Open Guest QR / Event Access →
            </button>
          </div>
        </div>
      </section>

      {/* 4. DEDICATED STUDIO REGISTRATION & PARTNERSHIP CALLOUT */}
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
                Eliminate cluttered Drive links, protect your RAW originals with automatic watermarks, assign camera crews by @username, and earn automated ₹3 guest download payouts.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs text-slate-300">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>Instant Studio Workspace &amp; Event QR Codes</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>Automated Watermark Protection on Previews</span>
                </div>
                <div className="flex items-center gap-2">
                  <AtSign className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>Verified @username Cameraman Assignment</span>
                </div>
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>Direct ₹3 UPI Revenue on Guest Downloads</span>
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

      {/* 5. SECURITY & ENCRYPTION SHOWCASE */}
      <section className="max-w-6xl mx-auto px-4">
        <div className="p-8 sm:p-12 rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950/70 border border-cyan-800/40 shadow-2xl flex flex-col lg:flex-row items-center justify-between gap-8">
          <div className="space-y-4 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950/80 border border-emerald-800/80 text-emerald-300 text-xs font-semibold">
              <Lock className="w-3.5 h-3.5" /> High-Entropy Token Isolation
            </div>
            <h3 className="text-2xl sm:text-3xl font-extrabold text-white">Your Master Credentials Never Leak to Guests</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              PixLix generates separate cryptographic guest tokens and Event ID passes for relatives while keeping master studio and full-resolution files strictly behind signed entitlements.
            </p>
            <div className="flex flex-wrap gap-4 pt-2 text-xs text-slate-400">
              <span className="flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-emerald-400" /> Signed Original URLs</span>
              <span className="flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-emerald-400" /> Watermarked Previews</span>
              <span className="flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-emerald-400" /> Verified @username Handles</span>
            </div>
          </div>

          <div className="w-full lg:w-auto p-6 rounded-2xl bg-slate-950/90 border border-slate-800/90 text-xs space-y-3 font-mono">
            <div className="flex justify-between items-center text-slate-400 pb-2 border-b border-slate-800">
              <span>SECURITY PROTOCOL</span>
              <span className="text-emerald-400 font-bold">ACTIVE</span>
            </div>
            <div className="space-y-1.5 text-slate-300">
              <div>TLS Transport: <span className="text-cyan-400">TLS 1.3 (AES-256-GCM)</span></div>
              <div>Password Hashing: <span className="text-cyan-400">Scrypt / Bcrypt</span></div>
              <div>Token Entropy: <span className="text-cyan-400">256-bit Signed JWT</span></div>
              <div>Storage Permission: <span className="text-cyan-400">Strict Signed-Only</span></div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
