import React, { useState, useEffect, useRef } from 'react';
import {
  Camera, Lock, QrCode, Download, ShieldCheck,
  UploadCloud, ArrowRight, Eye, CheckCircle2, AlertCircle,
  Layers, CreditCard, RefreshCw, LogOut, Users, Sparkles, Heart, KeyRound, Building2,
  Menu, X, Home as HomeIcon, ChevronRight, Edit3, Trash2, Image as ImageIcon,
  Folder, FolderPlus, ArrowLeft, CheckSquare, Square, Maximize2, FolderOpen,
  Film, Play, Copy, Link2, UserMinus, StopCircle, User, PlusSquare, Search, ScanLine,
  Sun, Moon
} from 'lucide-react';
import confetti from 'canvas-confetti';
import jsQR from 'jsqr';
import { PaymentModal } from './components/PaymentModal';
import { ModernHome } from './components/ModernHome';
import { AuthModal } from './components/AuthModal';
import { StudioAuthPage } from './components/StudioAuthPage';
import { CustomerAuthPage } from './components/CustomerAuthPage';
import { MediaLightbox } from './components/MediaLightbox';
import { MediaFilterDropdown } from './components/MediaFilterDropdown';
import { SegmentedMediaSwitch } from './components/SegmentedMediaSwitch';
import { SocialFeedPage, PingIcon, VybeIcon, PixligramWordmark, PixligramEmblem } from './components/SocialFeedPage';
import { PasswordInput } from './components/PasswordInput';
import { uploadMediaQueue, UploadProgressState, formatDuration, formatFileSize, isVideoFilename } from './utils/mediaUpload';
import { HomeView } from './portals/HomeView';
import { PhotographerPortal } from './portals/PhotographerPortal';
import { UploaderPortal } from './portals/UploaderPortal';
import { CustomerPortal } from './portals/CustomerPortal';
import { GuestPortal } from './portals/GuestPortal';
import { AdminPortal } from './portals/AdminPortal';

function isJwtActive(tok: string | null): boolean {
  if (!tok || typeof tok !== 'string') return false;
  const parts = tok.split('.');
  if (parts.length !== 3) return false;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(atob(base64));
    if (typeof json?.exp === 'number' && json.exp * 1000 < Date.now()) {
      return false;
    }
    return Boolean(json?.id);
  } catch {
    return false;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'home' | 'feed' | 'admin' | 'photographer' | 'uploader' | 'customer' | 'guest'>('home');
  const [authToken, setAuthToken] = useState<string | null>(() => {
    const t = localStorage.getItem('pixnex_token');
    if (t && isJwtActive(t)) return t;
    if (t) {
      try {
        localStorage.removeItem('pixnex_token');
        localStorage.removeItem('pixnex_user');
      } catch { }
    }
    return null;
  });
  const [currentUser, setCurrentUser] = useState<any>(() => {
    const t = localStorage.getItem('pixnex_token');
    if (!t || !isJwtActive(t)) return null;
    try {
      return JSON.parse(localStorage.getItem('pixnex_user') || 'null');
    } catch {
      return null;
    }
  });
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [authModalRole, setAuthModalRole] = useState<'customer' | 'uploader' | 'admin'>('customer');
  const [studioPageMode, setStudioPageMode] = useState<'signin' | 'register'>('signin');
  const [customerPageMode, setCustomerPageMode] = useState<'signin' | 'register'>('signin');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [initialGuestToken, setInitialGuestToken] = useState<string>('');
  const [initialEventCode, setInitialEventCode] = useState<string>('');
  const [pendingOpenEvent, setPendingOpenEvent] = useState<any>(null);
  const [initialPostId, setInitialPostId] = useState<string>('');
  const [initialProfileKey, setInitialProfileKey] = useState<string>('');
  const [socialViewSignal, setSocialViewSignal] = useState<{ view: 'feed' | 'profile' | 'messages' | 'compose' | 'notifications' | 'search' | 'vybe' | 'settings' | 'qr'; nonce: number }>({ view: 'feed', nonce: 0 });
  const [isSocialProfileOpen, setIsSocialProfileOpen] = useState(false);
  const [isSocialChatOpen, setIsSocialChatOpen] = useState(false);
  const [activeSocialProfileMeta, setActiveSocialProfileMeta] = useState<{ profileKey?: string; username: string; displayName?: string; role?: string } | null>(null);
  const [activeSocialScope, setActiveSocialScope] = useState<string>('all');
  const [socialUnreadCount, setSocialUnreadCount] = useState(0);
  const [socialNotifUnreadCount, setSocialNotifUnreadCount] = useState(0);
  const [publicConfig, setPublicConfig] = useState<{ announcementBanner?: string; maintenanceMode?: boolean; maintenanceMessage?: string }>({});
  const [bannerDismissed, setBannerDismissed] = useState(false);

  useEffect(() => {
    fetch('/api/v1/system/public-config')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (data) setPublicConfig(data);
      })
      .catch(() => {});
  }, [activeTab]);
  const [appTheme, setAppTheme] = useState<'midnight' | 'light'>(() => {
    try {
      return localStorage.getItem('pixlix_theme_mode') === 'light' ? 'light' : 'midnight';
    } catch {
      return 'midnight';
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', appTheme);
    try {
      localStorage.setItem('pixlix_theme_mode', appTheme);
    } catch { }
  }, [appTheme]);

  const toggleAppTheme = (mode?: 'midnight' | 'light') => {
    setAppTheme(prev => (mode ? mode : prev === 'midnight' ? 'light' : 'midnight'));
  };

  // Support QR code deep links (/guest/pxg_... or ?guest=pxg_...), ?event=PX-XXXXXX, and ?tab=moments
  useEffect(() => {
    const path = window.location.pathname;
    const params = new URLSearchParams(window.location.search);
    const guestParam = params.get('guest');
    const eventParam = params.get('event');
    const tabParam = params.get('tab');
    const postParam = params.get('post');
    const profileParam = params.get('profile');

    if (postParam || profileParam || tabParam === 'moments' || tabParam === 'feed') {
      if (postParam) setInitialPostId(postParam);
      if (profileParam) setInitialProfileKey(profileParam);
      setActiveTab('feed');
    } else if (path.startsWith('/guest/')) {
      const tok = path.replace('/guest/', '').split('/')[0];
      if (tok) {
        setInitialGuestToken(tok);
        setActiveTab('guest');
      }
    } else if (guestParam) {
      setInitialGuestToken(guestParam);
      setActiveTab('guest');
    } else if (eventParam) {
      setInitialEventCode(eventParam);
      setActiveTab('customer');
    } else if (currentUser?.role === 'photographer') {
      setActiveTab('photographer');
    } else if (currentUser?.role === 'uploader') {
      setActiveTab('uploader');
    } else if (currentUser?.role === 'customer') {
      setActiveTab('customer');
    } else if (currentUser?.role === 'admin') {
      setActiveTab('admin');
    }
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeTab]);

  // Dedicated Studio Page Navigation (separate page, not in customer modal)
  const navigateToStudio = (mode: 'signin' | 'register' = 'signin') => {
    setStudioPageMode(mode);
    setActiveTab('photographer');
  };

  // Dedicated Customer Login & Registration Page Navigation
  const navigateToCustomer = (mode: 'signin' | 'register' = 'signin') => {
    setCustomerPageMode(mode);
    setActiveTab('customer');
  };

  // Pure Customer / Crew / Admin Sign In Modal
  const openSignIn = (role: 'customer' | 'uploader' | 'admin' = 'customer') => {
    setAuthModalRole(role);
    setShowAuthModal(true);
  };

  // Notification Toast state
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const handleLoginSuccess = (token: string, user: any) => {
    setAuthToken(token);
    setCurrentUser(user);
    localStorage.setItem('pixnex_token', token);
    localStorage.setItem('pixnex_user', JSON.stringify(user));
    showToast(`Welcome back, ${user.name}!`);
    if (user?.role === 'customer') {
      setActiveTab('customer');
    } else if (user?.role === 'photographer') {
      setActiveTab('photographer');
    } else if (user?.role === 'uploader') {
      setActiveTab('uploader');
    } else if (user?.role === 'admin') {
      setActiveTab('admin');
    }
  };

  const handleLogout = (stayOnCurrentTab: boolean | any = false) => {
    setAuthToken(null);
    setCurrentUser(null);
    setIsSocialProfileOpen(false);
    setActiveSocialProfileMeta(null);
    setInitialProfileKey('');
    localStorage.removeItem('pixnex_token');
    localStorage.removeItem('pixnex_user');
    showToast('Logged out successfully.');
    if (stayOnCurrentTab !== true) {
      setActiveTab('home');
    }
  };

  const isVybeFullscreen = activeTab === 'feed' && !isSocialProfileOpen && activeSocialScope === 'clips';
  const hideMobileHeader = activeTab === 'feed' && !isSocialProfileOpen && (activeSocialScope === 'notifications' || activeSocialScope === 'people' || isSocialChatOpen);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-cyan-500 selection:text-white relative">
      {/* Toast Alert Positioned Cleanly Below the Navigation Bar */}
      {toast && (
        <div className={`fixed top-20 right-6 z-50 px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-3 border ${toast.type === 'success'
          ? 'bg-slate-900/95 border-emerald-500/50 text-emerald-300 shadow-emerald-950/40'
          : 'bg-slate-900/95 border-rose-500/50 text-rose-300 shadow-rose-950/40'
          } backdrop-blur-xl transition-all animate-in slide-in-from-top-2 duration-300`}>
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${toast.type === 'success' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
            }`}>
            {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          </div>
          <div>
            <div className="text-xs font-bold text-white">System Notification</div>
            <div className="text-xs font-medium text-slate-300 mt-0.5">{toast.message}</div>
          </div>
        </div>
      )}

      {/* Primary Header Navigation (Hidden during Fullscreen Vybe Playback; hidden on mobile Notifications) */}
      {!isVybeFullscreen && (
        <header className={`border-b border-slate-800/90 bg-slate-950/95 backdrop-blur-md sticky top-0 z-40 shadow-sm ${hideMobileHeader ? 'hidden md:block' : ''}`}>
          <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
            {/* Brand Logo (Pixligram on Social Feed, PixLix + Contextual Badge elsewhere) */}
            <div
              className="flex items-center gap-2.5 cursor-pointer select-none min-w-0"
              onClick={() => {
                if (activeTab === 'feed') {
                  setSocialViewSignal(s => ({ view: 'feed', nonce: s.nonce + 1 }));
                } else {
                  setActiveTab('home');
                }
              }}
            >
              {activeTab === 'feed' && isSocialProfileOpen ? (
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSocialViewSignal(s => ({ view: 'feed', nonce: s.nonce + 1 }));
                    }}
                    className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 hover:text-white shrink-0"
                    title="Back to Feed"
                    aria-label="Back to Feed"
                  >
                    <ArrowLeft className="w-4 h-4 text-cyan-400" />
                  </button>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-base sm:text-lg font-extrabold text-white font-mono truncate">
                      {activeSocialProfileMeta?.username || 'Profile'}
                    </span>
                    {activeSocialProfileMeta?.role === 'photographer' && (
                      <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[9px] font-bold uppercase shrink-0">
                        Studio
                      </span>
                    )}
                  </div>
                </div>
              ) : activeTab === 'feed' ? (
                <>
                  <PixligramEmblem className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 drop-shadow-[0_0_12px_rgba(236,72,153,0.4)]" />
                  <div className="flex items-baseline gap-2 min-w-0">
                    <PixligramWordmark className="text-lg sm:text-2xl truncate" />
                    <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-fuchsia-300 font-semibold px-2 py-0.5 rounded-full bg-fuchsia-950/60 border border-fuchsia-700/40 shrink-0">
                      <Sparkles className="w-2.5 h-2.5" />
                      {activeSocialScope === 'clips'
                        ? 'Vybe'
                        : activeSocialScope === 'messages'
                          ? 'Ping'
                          : activeSocialScope === 'notifications'
                            ? 'Activity'
                            : activeSocialScope === 'people'
                              ? 'Search'
                              : 'Social'}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <PixligramEmblem className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 drop-shadow-[0_0_12px_rgba(236,72,153,0.4)]" />
                  <div className="flex items-center min-w-0">
                    <span className="text-xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white via-slate-100 to-cyan-400">
                      PixLix
                    </span>
                    {activeTab === 'customer' ? (
                      <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-purple-300 font-semibold ml-2 px-2.5 py-0.5 rounded-full bg-purple-950/70 border border-purple-700/50">
                        <ImageIcon className="w-2.5 h-2.5 text-purple-400" /> Event Gallery
                      </span>
                    ) : activeTab === 'photographer' ? (
                      <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-cyan-300 font-semibold ml-2 px-2.5 py-0.5 rounded-full bg-cyan-950/70 border border-cyan-700/50">
                        <Camera className="w-2.5 h-2.5" /> Studio Portal
                      </span>
                    ) : activeTab === 'guest' ? (
                      <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-emerald-300 font-semibold ml-2 px-2.5 py-0.5 rounded-full bg-emerald-950/70 border border-emerald-700/50">
                        <QrCode className="w-2.5 h-2.5" /> Guest QR
                      </span>
                    ) : activeTab === 'uploader' ? (
                      <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-blue-300 font-semibold ml-2 px-2.5 py-0.5 rounded-full bg-blue-950/70 border border-blue-700/50">
                        <UploadCloud className="w-2.5 h-2.5" /> Camera Crew
                      </span>
                    ) : activeTab === 'admin' ? (
                      <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-rose-300 font-semibold ml-2 px-2.5 py-0.5 rounded-full bg-rose-950/70 border border-rose-700/50">
                        <Lock className="w-2.5 h-2.5" /> Admin Console
                      </span>
                    ) : (
                      <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-emerald-400 font-mono ml-2 px-2 py-0.5 rounded-full bg-emerald-950/70 border border-emerald-800/60">
                        <Lock className="w-2.5 h-2.5" /> 256-bit Secure
                      </span>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Desktop Navigation Bar (Context-Adaptive per Need + Role) */}
            <nav className="hidden md:flex items-center gap-1 sm:gap-2">
              {activeTab === 'feed' ? (
                /* Pixligram Contextual Desktop Header (Create, Notifications & Ping live in Left Sidebar) */
                <>
                  <button
                    onClick={() => setActiveTab('home')}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800/60 transition-all"
                  >
                    Home
                  </button>
                  {currentUser?.role === 'photographer' ? (
                    <button
                      onClick={() => navigateToStudio('signin')}
                      className="px-3 py-1.5 rounded-xl bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 hover:bg-cyan-500/25 text-xs font-bold transition-all"
                    >
                      Studio
                    </button>
                  ) : currentUser?.role === 'customer' ? (
                    <button
                      onClick={() => setActiveTab('customer')}
                      className="px-3 py-1.5 rounded-xl bg-purple-600/25 border border-purple-500/40 text-purple-200 hover:bg-purple-600/40 text-xs font-bold transition-all"
                    >
                      My Event Gallery
                    </button>
                  ) : (
                    <button
                      onClick={() => setActiveTab('guest')}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-emerald-300 hover:bg-slate-800/60 transition-all inline-flex items-center gap-1"
                    >
                      <QrCode className="w-3.5 h-3.5" /> Guest QR
                    </button>
                  )}
                </>
              ) : (
                /* PixLix Portals Contextual Desktop Header */
                <>
                  <button
                    onClick={() => setActiveTab('home')}
                    className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all ${activeTab === 'home'
                      ? 'bg-slate-800 text-white font-semibold shadow-sm'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                      }`}
                  >
                    Home
                  </button>

                  <button
                    onClick={() => {
                      setSocialViewSignal(s => ({ view: 'feed', nonce: s.nonce + 1 }));
                      setActiveTab('feed');
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold text-slate-300 hover:text-white hover:bg-slate-800/50 transition-all inline-flex items-center gap-1.5"
                  >
                    <PixligramEmblem className="w-4 h-4 shrink-0" />
                    <span>Pixligram</span>
                  </button>

                  {!currentUser ? (
                    <>
                      <button
                        onClick={() => navigateToCustomer('signin')}
                        className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all ${activeTab === 'customer'
                          ? 'bg-cyan-500/20 text-cyan-300 font-semibold'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                          }`}
                      >
                        Find My Event
                      </button>

                      <button
                        onClick={() => setActiveTab('guest')}
                        className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all ${activeTab === 'guest'
                          ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                          }`}
                      >
                        Guest QR
                      </button>
                    </>
                  ) : currentUser.role === 'photographer' ? (
                    <button
                      onClick={() => navigateToStudio('signin')}
                      className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all ${activeTab === 'photographer'
                        ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800/50'
                        }`}
                    >
                      Studio Dashboard
                    </button>
                  ) : currentUser.role === 'uploader' ? (
                    <button
                      onClick={() => setActiveTab('uploader')}
                      className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all ${activeTab === 'uploader'
                        ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800/50'
                        }`}
                    >
                      Cameraman Uploads
                    </button>
                  ) : currentUser.role === 'admin' ? (
                    <>
                      <button
                        onClick={() => setActiveTab('admin')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all ${activeTab === 'admin'
                          ? 'bg-rose-600 text-white shadow-md shadow-rose-500/20'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800/50'
                          }`}
                      >
                        Admin Console
                      </button>
                      <button
                        onClick={() => navigateToStudio('signin')}
                        className="px-3 py-1.5 rounded-lg text-xs sm:text-sm text-slate-400 hover:text-white"
                      >
                        Studio View
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => setActiveTab('guest')}
                        className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all inline-flex items-center gap-1 ${activeTab === 'guest'
                          ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                          }`}
                      >
                        <QrCode className="w-3.5 h-3.5" /> Guest QR
                      </button>
                      <button
                        onClick={() => setActiveTab('customer')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all ${activeTab === 'customer'
                          ? 'bg-purple-600 text-white shadow-md shadow-purple-500/20'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800/50'
                          }`}
                      >
                        My Event Gallery
                      </button>
                    </>
                  )}
                </>
              )}

              {/* User Profile Badge & Auth Action (Hidden on Pixligram where More / Settings handles Logout) */}
              {currentUser ? (
                activeTab !== 'feed' && (
                  <div className="flex items-center gap-2 pl-2 border-l border-slate-800 ml-1">
                    <div className="hidden lg:flex flex-col text-right">
                      <span className="text-xs font-bold text-white leading-none">{currentUser.name}</span>
                      <span className="text-[10px] text-cyan-400 font-mono capitalize leading-tight">{currentUser.role}</span>
                    </div>
                    <button
                      onClick={handleLogout}
                      title={`Signed in as ${currentUser.name} (${currentUser.role}) — Click to sign out`}
                      className="px-2.5 py-1.5 rounded-xl text-xs text-slate-400 hover:text-rose-400 hover:bg-rose-950/30 transition-colors flex items-center gap-1.5 border border-slate-800 bg-slate-900"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span className="text-[11px] font-semibold">Logout</span>
                    </button>
                  </div>
                )
              ) : (
                <div className="flex items-center gap-2 pl-2 border-l border-slate-800 ml-1">
                  {activeTab !== 'photographer' && (
                    <button
                      onClick={() => navigateToStudio('signin')}
                      className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-cyan-500/40 text-cyan-300 hover:bg-cyan-950/40 text-xs font-bold transition-all shadow-sm"
                    >
                      <span className="text-sm">📸</span>
                      <span>Studio</span>
                    </button>
                  )}
                  {activeTab !== 'customer' && (
                    <button
                      onClick={() => navigateToCustomer('signin')}
                      className="px-3.5 py-1.5 rounded-xl bg-cyan-500 text-slate-950 font-bold hover:brightness-110 shadow-md shadow-cyan-500/20 text-xs sm:text-sm flex items-center gap-1.5 transition-all"
                    >
                      <KeyRound className="w-3.5 h-3.5" /> Log In
                    </button>
                  )}
                </div>
              )}
            </nav>

            {/* Mobile Right Controls (Instagram-style Pixligram Bar on Feed / Profile Bar on Profile + Menu) */}
            <div className="flex md:hidden items-center gap-1">
              {activeTab === 'feed' && isSocialProfileOpen ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('guest');
                      setMobileMenuOpen(false);
                    }}
                    title="QR / Barcode Scanner"
                    aria-label="QR / Barcode Scanner"
                    className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-emerald-300 hover:text-emerald-200 transition-colors"
                  >
                    <ScanLine className="w-4 h-4" />
                  </button>
                  {activeSocialProfileMeta && (
                    <button
                      type="button"
                      onClick={() => {
                        setSocialViewSignal(s => ({ view: 'qr', nonce: s.nonce + 1 }));
                        setMobileMenuOpen(false);
                      }}
                      title="Profile QR / Barcode"
                      aria-label="Profile QR Code"
                      className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-fuchsia-300 hover:text-cyan-300 transition-colors"
                    >
                      <QrCode className="w-4 h-4" />
                    </button>
                  )}
                </>
              ) : activeTab === 'feed' && (
                <>
                  {activeSocialScope !== 'messages' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSocialViewSignal(s => ({ view: 'compose', nonce: s.nonce + 1 }));
                        setMobileMenuOpen(false);
                      }}
                      title="Create Post, Moment or Vybe"
                      aria-label="Create Post, Moment or Vybe"
                      className="p-1.5 rounded-xl text-slate-200 hover:text-white hover:bg-slate-800/80 transition-all"
                    >
                      <PlusSquare className="w-5 h-5" />
                    </button>
                  )}

                  {activeSocialScope !== 'notifications' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSocialViewSignal(s => ({ view: 'notifications', nonce: s.nonce + 1 }));
                        setMobileMenuOpen(false);
                      }}
                      title="Notifications"
                      aria-label="Notifications"
                      className="relative p-1.5 rounded-xl text-rose-300 hover:text-white hover:bg-slate-800/80 transition-all"
                    >
                      <Heart className="w-5 h-5" />
                      {socialNotifUnreadCount > 0 && (
                        <span className="absolute top-0.5 right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center leading-none shadow">
                          {socialNotifUnreadCount > 9 ? '9+' : socialNotifUnreadCount}
                        </span>
                      )}
                    </button>
                  )}

                  {activeSocialScope !== 'messages' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSocialViewSignal(s => ({ view: 'messages', nonce: s.nonce + 1 }));
                        setMobileMenuOpen(false);
                      }}
                      title="Ping"
                      aria-label="Ping"
                      className="relative p-1.5 rounded-xl text-emerald-300 hover:text-white hover:bg-slate-800/80 transition-all"
                    >
                      <PingIcon className="w-5 h-5" />
                      {socialUnreadCount > 0 && (
                        <span className="absolute top-0.5 right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-emerald-400 text-slate-950 text-[9px] font-black flex items-center justify-center leading-none shadow">
                          {socialUnreadCount > 9 ? '9+' : socialUnreadCount}
                        </span>
                      )}
                    </button>
                  )}
                </>
              )}

              {activeTab !== 'feed' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('guest');
                      setMobileMenuOpen(false);
                    }}
                    title="Guest QR Scanner"
                    aria-label="Guest QR Scanner"
                    className={`px-2 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1 transition-all ${activeTab === 'guest'
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-sm'
                      : 'bg-slate-900/90 border-slate-800 text-emerald-400 hover:border-emerald-500/50'
                      }`}
                  >
                    <QrCode className="w-4 h-4" />
                    <span className="text-[11px]">Scan</span>
                  </button>

                  {!currentUser && (
                    <button
                      onClick={() => navigateToCustomer('signin')}
                      className="px-2.5 py-1.5 rounded-xl bg-cyan-500 text-slate-950 font-bold text-[11px] flex items-center gap-1 shadow-sm"
                    >
                      <KeyRound className="w-3.5 h-3.5" /> Log In
                    </button>
                  )}
                </>
              )}

              <button
                onClick={() => {
                  if (activeTab === 'feed') {
                    setMobileMenuOpen(false);
                    setSocialViewSignal(s => ({ view: 'settings', nonce: s.nonce + 1 }));
                  } else {
                    setMobileMenuOpen(!mobileMenuOpen);
                  }
                }}
                className="p-2 rounded-xl text-slate-200 hover:text-white hover:bg-slate-800/80 transition-all"
                aria-label={activeTab === 'feed' ? 'More & Settings' : 'Toggle Navigation Menu'}
                title={activeTab === 'feed' ? 'Settings & More' : 'Menu'}
              >
                {mobileMenuOpen && activeTab !== 'feed' ? <X className="w-5 h-5 text-cyan-400" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Mobile Slide-Out Drawer / Dropdown Sheet */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden bg-black/80 backdrop-blur-md flex flex-col justify-end animate-in fade-in duration-200">
          <div className="bg-slate-900 border-t border-slate-800 rounded-t-3xl p-6 space-y-4 max-h-[85vh] overflow-y-auto pb-safe shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${activeTab === 'feed' ? 'bg-gradient-to-tr from-amber-400 via-rose-500 to-fuchsia-600 text-white' : 'bg-cyan-500/20 text-cyan-400'}`}>
                  <Camera className="w-4 h-4" />
                </div>
                <span className="font-extrabold text-white text-base">
                  {activeTab === 'feed' ? 'Pixligram Menu' : 'PixLix Menu'}
                </span>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center text-sm"
              >
                ✕
              </button>
            </div>

            {/* Mode Selector: Midnight || Light */}
            <div className="flex items-center justify-between p-2.5 rounded-2xl bg-slate-950/70 border border-slate-800">
              <span className="text-xs font-bold text-slate-200 flex items-center gap-2 pl-1">
                {appTheme === 'light' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-cyan-400" />}
                Mode
              </span>
              <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-900 border border-slate-800">
                <button
                  type="button"
                  onClick={() => toggleAppTheme('midnight')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all ${appTheme === 'midnight'
                    ? 'bg-slate-800 text-cyan-300 shadow-sm'
                    : 'text-slate-400'
                    }`}
                >
                  <Moon className="w-3 h-3" /> Midnight
                </button>
                <button
                  type="button"
                  onClick={() => toggleAppTheme('light')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all ${appTheme === 'light'
                    ? 'bg-amber-400 text-slate-950 shadow-sm'
                    : 'text-slate-400'
                    }`}
                >
                  <Sun className="w-3 h-3" /> Light
                </button>
              </div>
            </div>

            {/* Navigation Links (Role-Based & Clean) */}
            <div className="space-y-1.5">
              <button
                onClick={() => { setActiveTab('feed'); setMobileMenuOpen(false); }}
                className={`w-full p-3 rounded-2xl flex items-center justify-between text-left text-sm font-bold transition-all ${activeTab === 'feed'
                  ? 'bg-gradient-to-r from-fuchsia-500/25 to-rose-500/25 border border-fuchsia-500/40 text-fuchsia-300'
                  : 'bg-slate-950/70 border border-slate-800 text-slate-200 hover:bg-slate-800/60'
                  }`}
              >
                <span className="flex items-center gap-3"><Sparkles className="w-4 h-4 text-fuchsia-400" /> Social Feed</span>
                <ChevronRight className="w-4 h-4 text-slate-500" />
              </button>

              <button
                onClick={() => {
                  setSocialViewSignal(s => ({ view: 'search', nonce: s.nonce + 1 }));
                  setActiveTab('feed');
                  setMobileMenuOpen(false);
                }}
                className="w-full p-3 rounded-2xl bg-slate-950/70 border border-slate-800 text-slate-200 hover:bg-slate-800/60 flex items-center justify-between text-left text-sm font-semibold transition-all"
              >
                <span className="flex items-center gap-3"><Search className="w-4 h-4 text-purple-400" /> Search Pixligram</span>
                <ChevronRight className="w-4 h-4 text-slate-500" />
              </button>

              {!currentUser ? (
                <>
                  <button
                    onClick={() => { setActiveTab('home'); setMobileMenuOpen(false); }}
                    className={`w-full p-3 rounded-2xl flex items-center justify-between text-left text-sm font-semibold transition-all ${activeTab === 'home' ? 'bg-slate-800 text-cyan-400' : 'text-slate-300 hover:bg-slate-800/60'
                      }`}
                  >
                    <span className="flex items-center gap-3"><HomeIcon className="w-4 h-4" /> Home</span>
                    <ChevronRight className="w-4 h-4 text-slate-500" />
                  </button>

                  <button
                    onClick={() => { navigateToCustomer('signin'); setMobileMenuOpen(false); }}
                    className={`w-full p-3 rounded-2xl flex items-center justify-between text-left text-sm font-semibold transition-all ${activeTab === 'customer' ? 'bg-cyan-950/60 text-cyan-300' : 'text-slate-300 hover:bg-slate-800/60'
                      }`}
                  >
                    <span className="flex items-center gap-3"><ImageIcon className="w-4 h-4 text-cyan-400" /> Find My Event</span>
                    <ChevronRight className="w-4 h-4 text-slate-500" />
                  </button>

                  <button
                    onClick={() => { setActiveTab('guest'); setMobileMenuOpen(false); }}
                    className={`w-full p-3 rounded-2xl flex items-center justify-between text-left text-sm font-semibold transition-all ${activeTab === 'guest' ? 'bg-emerald-950/60 text-emerald-300' : 'text-slate-300 hover:bg-slate-800/60'
                      }`}
                  >
                    <span className="flex items-center gap-3"><QrCode className="w-4 h-4 text-emerald-400" /> Guest Access</span>
                    <ChevronRight className="w-4 h-4 text-slate-500" />
                  </button>

                  <button
                    onClick={() => { navigateToStudio('signin'); setMobileMenuOpen(false); }}
                    className="w-full p-3 rounded-2xl bg-gradient-to-r from-cyan-500/20 to-blue-500/20 border border-cyan-500/40 text-cyan-300 flex items-center justify-between text-left text-sm font-bold"
                  >
                    <span className="flex items-center gap-3"><span className="text-base">📸</span> Studio</span>
                    <Sparkles className="w-4 h-4 text-cyan-400" />
                  </button>
                </>
              ) : currentUser.role === 'photographer' ? (
                <>
                  <button
                    onClick={() => { setActiveTab('home'); setMobileMenuOpen(false); }}
                    className="w-full p-3 rounded-2xl flex items-center justify-between text-left text-sm font-semibold text-slate-300 hover:bg-slate-800/60"
                  >
                    <span className="flex items-center gap-3"><HomeIcon className="w-4 h-4" /> Home</span>
                  </button>
                  <button
                    onClick={() => { navigateToStudio('signin'); setMobileMenuOpen(false); }}
                    className="w-full p-3 rounded-2xl bg-cyan-500 text-slate-950 font-bold flex items-center justify-between text-left text-sm shadow-md shadow-cyan-500/20"
                  >
                    <span className="flex items-center gap-3"><Camera className="w-4 h-4 text-slate-950" /> Studio Dashboard</span>
                  </button>
                </>
              ) : currentUser.role === 'uploader' ? (
                <button
                  onClick={() => { setActiveTab('uploader'); setMobileMenuOpen(false); }}
                  className="w-full p-3 rounded-2xl bg-blue-600 text-white font-bold flex items-center justify-between text-left text-sm shadow-md shadow-blue-500/20"
                >
                  <span className="flex items-center gap-3"><UploadCloud className="w-4 h-4" /> Cameraman Uploads</span>
                </button>
              ) : (
                <button
                  onClick={() => { setActiveTab('customer'); setMobileMenuOpen(false); }}
                  className="w-full p-3 rounded-2xl bg-purple-600 text-white font-bold flex items-center justify-between text-left text-sm shadow-md shadow-purple-500/20"
                >
                  <span className="flex items-center gap-3"><ImageIcon className="w-4 h-4" /> My Event Gallery</span>
                </button>
              )}
            </div>

            {/* Mobile Auth Button */}
            <div className="pt-2 border-t border-slate-800">
              {currentUser ? (
                <button
                  onClick={() => { handleLogout(); setMobileMenuOpen(false); }}
                  className="w-full py-3 rounded-2xl bg-rose-950/40 border border-rose-800/50 text-rose-300 font-bold flex items-center justify-center gap-2 text-sm"
                >
                  <LogOut className="w-4 h-4" /> Sign Out ({currentUser.name})
                </button>
              ) : (
                <button
                  onClick={() => { navigateToCustomer('signin'); setMobileMenuOpen(false); }}
                  className="w-full py-3 rounded-2xl bg-cyan-500 text-slate-950 font-black flex items-center justify-center gap-2 text-sm shadow-lg shadow-cyan-500/20"
                >
                  <KeyRound className="w-4 h-4" /> Customer Sign In / Register
                </button>
              )}
            </div>

            {/* Admin Link at the very bottom */}
            <div className="text-center pt-2">
              <button
                onClick={() => { openSignIn('admin'); setMobileMenuOpen(false); }}
                className="text-xs text-slate-500 hover:text-rose-400 flex items-center justify-center gap-1.5 mx-auto"
              >
                <Lock className="w-3 h-3" /> System Admin Login
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Body */}
      <main className={isVybeFullscreen ? 'flex-1 pb-14 md:pb-0' : 'flex-1 pb-24 md:pb-8'}>
        {!isVybeFullscreen && (publicConfig.maintenanceMode || (publicConfig.announcementBanner && !bannerDismissed)) && (
          <div className="max-w-7xl mx-auto px-4 pt-3 space-y-2">
            {publicConfig.maintenanceMode && currentUser?.role !== 'admin' && (
              <div className="p-3 rounded-2xl bg-amber-950/70 border border-amber-700/60 text-amber-200 text-xs flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{publicConfig.maintenanceMessage || 'Scheduled maintenance is in progress.'}</span>
              </div>
            )}
            {publicConfig.announcementBanner && !bannerDismissed && (
              <div className="px-4 py-2.5 rounded-2xl bg-cyan-950/60 border border-cyan-800/60 text-cyan-200 text-xs flex items-center justify-between gap-3">
                <span>{publicConfig.announcementBanner}</span>
                <button
                  onClick={() => setBannerDismissed(true)}
                  className="text-cyan-400 hover:text-white shrink-0 font-bold"
                  aria-label="Dismiss announcement"
                >
                  ✕
                </button>
              </div>
            )}
          </div>
        )}
        {activeTab === 'home' && (
          <ModernHome
            setActiveTab={setActiveTab}
            onOpenSocial={(view = 'feed') => {
              setSocialViewSignal(s => ({ view, nonce: s.nonce + 1 }));
              setActiveTab('feed');
            }}
            onRegisterStudio={() => navigateToStudio('register')}
            onCustomerAuth={(mode) => navigateToCustomer(mode)}
            onQuickLogin={(role) => {
              if (role === 'photographer') {
                navigateToStudio('signin');
              } else if (role === 'uploader') {
                openSignIn('uploader');
              } else if (role === 'admin') {
                openSignIn('admin');
              }
            }}
          />
        )}
        {activeTab === 'feed' && (
          <SocialFeedPage
            token={authToken}
            currentUser={currentUser}
            showToast={showToast}
            initialPostId={initialPostId}
            initialProfileKey={initialProfileKey}
            viewSignal={socialViewSignal}
            onProfileOpenChange={setIsSocialProfileOpen}
            onChatOpenChange={setIsSocialChatOpen}
            onProfileMetaChange={setActiveSocialProfileMeta}
            onScopeChange={setActiveSocialScope}
            onUnreadChange={setSocialUnreadCount}
            onNotifUnreadChange={setSocialNotifUnreadCount}
            onOpenScanner={() => setActiveTab('guest')}
            onNavigateTab={(tab) => setActiveTab(tab)}
            onOpenLogin={() => navigateToCustomer('signin')}
            onLogout={handleLogout}
            onOpenCustomerEvent={(evtObj) => {
              setPendingOpenEvent(evtObj);
              setActiveTab('customer');
            }}
            appTheme={appTheme}
            onToggleTheme={toggleAppTheme}
          />
        )}
        {activeTab === 'photographer' && (
          <PhotographerPortal
            token={authToken}
            user={currentUser}
            onLoginSuccess={handleLoginSuccess}
            showToast={showToast}
            initialMode={studioPageMode}
            onSwitchToCustomer={() => navigateToCustomer('signin')}
          />
        )}
        {activeTab === 'uploader' && (
          <UploaderPortal
            token={authToken}
            user={currentUser}
            onLoginSuccess={handleLoginSuccess}
            showToast={showToast}
          />
        )}
        {activeTab === 'customer' && (
          <CustomerPortal
            token={authToken}
            currentUser={currentUser}
            onLoginSuccess={handleLoginSuccess}
            onLogout={handleLogout}
            initialMode={customerPageMode}
            onSwitchToStudio={() => navigateToStudio('signin')}
            initialEventCode={initialEventCode}
            initialOpenEvent={pendingOpenEvent}
            onClearOpenEvent={() => setPendingOpenEvent(null)}
            showToast={showToast}
          />
        )}
        {activeTab === 'guest' && (
          <GuestPortal
            initialToken={initialGuestToken}
            showToast={showToast}
            token={authToken}
            currentUser={currentUser}
            onOpenEventGallery={(newToken: string, evtObj: any) => {
              if (currentUser?.role === 'customer' && currentUser?.email && authToken) {
                setPendingOpenEvent(evtObj);
                setInitialEventCode(evtObj.publicCode || '');
                setActiveTab('customer');
              } else {
                handleLoginSuccess(newToken, {
                  id: `cust_${evtObj.id}`,
                  name: evtObj.title,
                  role: 'customer',
                  event: evtObj
                });
                setActiveTab('customer');
              }
            }}
            onOpenSocialTarget={(target: { profileKey?: string; postId?: string }) => {
              if (target.postId) setInitialPostId(target.postId);
              if (target.profileKey) {
                setInitialProfileKey(target.profileKey);
                setSocialViewSignal(s => ({ view: 'profile', nonce: s.nonce + 1 }));
              }
              setActiveTab('feed');
            }}
          />
        )}
        {activeTab === 'admin' && (
          <AdminPortal
            token={authToken}
            user={currentUser}
            onLoginSuccess={handleLoginSuccess}
            showToast={showToast}
          />
        )}
      </main>

      {!isVybeFullscreen && (
        <footer className={`border-t border-slate-900 bg-slate-950 py-8 text-center text-xs text-slate-500 ${isSocialChatOpen ? 'hidden md:block' : ''}`}>
          <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></div>
              <span className="text-slate-400">PixLix Secure Cloud Platform</span>
              <span>•</span>
              <span className="text-emerald-400 font-mono text-[11px] flex items-center gap-1">
                <Lock className="w-3 h-3" /> 256-bit End-to-End Encryption
              </span>
            </div>
            <div className="flex items-center gap-4 text-slate-400 text-xs">
              <span>Private Storage Vault</span>
              <span>•</span>
              <span>Watermark Protection</span>
              <span>•</span>
              <span>Signed Token Entitlements</span>
              <span>•</span>
              <button
                onClick={() => openSignIn('admin')}
                className="text-slate-500 hover:text-rose-400 font-mono text-[11px] flex items-center gap-1 transition-colors cursor-pointer"
                title="Platform Administrator Login"
              >
                <Lock className="w-3 h-3" /> Admin Login
              </button>
            </div>
          </div>
        </footer>
      )}

      {/* Native Mobile Bottom Navigation Bar (iOS & Android) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 min-h-[58px] bg-slate-950/95 backdrop-blur-xl border-t border-slate-800/90 px-2 py-1.5 pb-safe flex items-center justify-around shadow-2xl">
        <button
          onClick={() => setActiveTab('home')}
          className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all ${activeTab === 'home' ? 'text-cyan-400 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
        >
          <HomeIcon className="w-5 h-5" />
          <span className="text-[10px] font-medium mt-0.5">Home</span>
        </button>

        <button
          onClick={() => {
            setSocialViewSignal(s => ({ view: 'feed', nonce: s.nonce + 1 }));
            setActiveTab('feed');
          }}
          className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all ${activeTab === 'feed' && !isSocialProfileOpen && (activeSocialScope === 'all' || activeSocialScope === 'following') ? 'text-fuchsia-400 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
        >
          <Sparkles className="w-5 h-5 text-fuchsia-400" />
          <span className="text-[10px] font-medium mt-0.5">Feed</span>
        </button>

        <button
          onClick={() => {
            setSocialViewSignal(s => ({ view: 'vybe', nonce: s.nonce + 1 }));
            setActiveTab('feed');
          }}
          className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all ${activeTab === 'feed' && !isSocialProfileOpen && activeSocialScope === 'clips' ? 'text-amber-400 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
        >
          <VybeIcon className="w-5 h-5" />
          <span className="text-[10px] font-medium mt-0.5">Vybe</span>
        </button>

        <button
          onClick={() => setActiveTab('customer')}
          className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all ${activeTab === 'customer' ? 'text-purple-400 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
        >
          <ImageIcon className="w-5 h-5 text-purple-400" />
          <span className="text-[10px] font-medium mt-0.5">Event</span>
        </button>

        <button
          onClick={() => {
            setSocialViewSignal(s => ({ view: 'profile', nonce: s.nonce + 1 }));
            setActiveTab('feed');
          }}
          className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all ${activeTab === 'feed' && isSocialProfileOpen ? 'text-cyan-400 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
        >
          <User className="w-5 h-5" />
          <span className="text-[10px] font-medium mt-0.5">Profile</span>
        </button>
      </nav>

      {/* Global Authentication Modal (Pure Customer & Crew, Studio is on separate page) */}
      {showAuthModal && (
        <AuthModal
          initialRole={authModalRole}
          onClose={() => setShowAuthModal(false)}
          onLoginSuccess={(token, user) => {
            handleLoginSuccess(token, user);
            if (user.role === 'customer') setActiveTab('customer');
            else if (user.role === 'uploader') setActiveTab('uploader');
            else if (user.role === 'admin') setActiveTab('admin');
          }}
          showToast={showToast}
        />
      )}
    </div>
  );
}
