import React, { useState, useEffect } from 'react';
import { 
  Camera, Lock, QrCode, Download, ShieldCheck, 
  UploadCloud, ArrowRight, Eye, CheckCircle2, AlertCircle, 
  Layers, CreditCard, RefreshCw, LogOut, Users, Sparkles, Heart, KeyRound, Building2,
  Menu, X, Home as HomeIcon, ChevronRight, Edit3, Trash2, Image as ImageIcon,
  Folder, FolderPlus, ArrowLeft, CheckSquare, Square, Maximize2, FolderOpen
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { PaymentModal } from './components/PaymentModal';
import { ModernHome } from './components/ModernHome';
import { AuthModal } from './components/AuthModal';
import { StudioAuthPage } from './components/StudioAuthPage';

export default function App() {
  const [activeTab, setActiveTab] = useState<'home' | 'admin' | 'photographer' | 'uploader' | 'customer' | 'guest'>('home');
  const [authToken, setAuthToken] = useState<string | null>(localStorage.getItem('pixnex_token'));
  const [currentUser, setCurrentUser] = useState<any>(JSON.parse(localStorage.getItem('pixnex_user') || 'null'));
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [authModalRole, setAuthModalRole] = useState<'customer' | 'uploader' | 'admin'>('customer');
  const [studioPageMode, setStudioPageMode] = useState<'signin' | 'register'>('signin');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Dedicated Studio Page Navigation (separate page, not in customer modal)
  const navigateToStudio = (mode: 'signin' | 'register' = 'signin') => {
    setStudioPageMode(mode);
    setActiveTab('photographer');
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
    }
  };

  const handleLogout = () => {
    setAuthToken(null);
    setCurrentUser(null);
    localStorage.removeItem('pixnex_token');
    localStorage.removeItem('pixnex_user');
    showToast('Logged out successfully.');
    setActiveTab('home');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-cyan-500 selection:text-white relative">
      {/* Toast Alert Positioned Cleanly Below the Navigation Bar */}
      {toast && (
        <div className={`fixed top-20 right-6 z-50 px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-3 border ${
          toast.type === 'success' 
            ? 'bg-slate-900/95 border-emerald-500/50 text-emerald-300 shadow-emerald-950/40' 
            : 'bg-slate-900/95 border-rose-500/50 text-rose-300 shadow-rose-950/40'
        } backdrop-blur-xl transition-all animate-in slide-in-from-top-2 duration-300`}>
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
            toast.type === 'success' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
          }`}>
            {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          </div>
          <div>
            <div className="text-xs font-bold text-white">System Notification</div>
            <div className="text-xs font-medium text-slate-300 mt-0.5">{toast.message}</div>
          </div>
        </div>
      )}

      {/* Primary Header Navigation */}
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          {/* Brand Logo */}
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => setActiveTab('home')}>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <Camera className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="text-xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white via-slate-100 to-cyan-400">
                PixLix
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-emerald-400 font-mono ml-2 px-2 py-0.5 rounded-full bg-emerald-950/70 border border-emerald-800/60">
                <Lock className="w-2.5 h-2.5" /> 256-bit Secure
              </span>
            </div>
          </div>

          {/* Desktop Navigation Bar (Role-Based & Clean) */}
          <nav className="hidden md:flex items-center gap-1 sm:gap-2">
            {!currentUser ? (
              // Public Visitor Navigation
              <>
                <button
                  onClick={() => setActiveTab('home')}
                  className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all ${
                    activeTab === 'home'
                      ? 'bg-slate-800 text-white font-semibold shadow-sm'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                  }`}
                >
                  Home
                </button>

                <button
                  onClick={() => openSignIn('customer')}
                  className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all ${
                    activeTab === 'customer'
                      ? 'bg-cyan-500/20 text-cyan-300 font-semibold'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                  }`}
                >
                  Find My Event
                </button>

                <button
                  onClick={() => setActiveTab('guest')}
                  className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all ${
                    activeTab === 'guest'
                      ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                  }`}
                >
                  Guest Access
                </button>
              </>
            ) : currentUser.role === 'photographer' ? (
              // Studio / Photographer Portal (Clean: no cameraman/customer clutter)
              <>
                <button
                  onClick={() => setActiveTab('home')}
                  className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all ${
                    activeTab === 'home'
                      ? 'bg-slate-800 text-white font-semibold'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                  }`}
                >
                  Home
                </button>

                <button
                  onClick={() => navigateToStudio('signin')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                    activeTab === 'photographer'
                      ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/50'
                  }`}
                >
                  Studio Dashboard
                </button>
              </>
            ) : currentUser.role === 'uploader' ? (
              // Cameraman Portal
              <button
                onClick={() => setActiveTab('uploader')}
                className="px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold bg-blue-600 text-white shadow-md shadow-blue-500/20"
              >
                Cameraman Uploads
              </button>
            ) : currentUser.role === 'admin' ? (
              // Admin Portal
              <>
                <button
                  onClick={() => setActiveTab('admin')}
                  className="px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold bg-rose-600 text-white shadow-md shadow-rose-500/20"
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
              // Customer Portal
              <button
                onClick={() => setActiveTab('customer')}
                className="px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold bg-purple-600 text-white shadow-md shadow-purple-500/20"
              >
                My Event Gallery
              </button>
            )}

            {/* Prominent Log In / Sign In Button or User Profile Badge */}
            {currentUser ? (
              <div className="flex items-center gap-2 pl-2 border-l border-slate-800 ml-1">
                <div className="hidden lg:flex flex-col text-right">
                  <span className="text-xs font-bold text-white leading-none">{currentUser.name}</span>
                  <span className="text-[10px] text-cyan-400 font-mono capitalize leading-tight">{currentUser.role}</span>
                </div>
                <button 
                  onClick={handleLogout}
                  title={`Signed in as ${currentUser.name} (${currentUser.role}) — Click to sign out`}
                  className="px-2.5 py-1.5 rounded-xl text-xs text-slate-400 hover:text-rose-400 hover:bg-rose-950/30 transition-colors flex items-center gap-1.5 border border-slate-800 bg-slate-950"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="text-[11px] font-semibold">Logout</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 pl-2 border-l border-slate-800 ml-1">
                <button
                  onClick={() => navigateToStudio('register')}
                  className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-cyan-500/40 text-cyan-300 hover:bg-cyan-950/40 text-xs font-bold transition-all shadow-sm"
                >
                  <span className="text-sm">📸</span>
                  <span>Studio</span>
                </button>
                <button
                  onClick={() => openSignIn('customer')}
                  className="px-3.5 py-1.5 rounded-xl bg-cyan-500 text-slate-950 font-bold hover:brightness-110 shadow-md shadow-cyan-500/20 text-xs sm:text-sm flex items-center gap-1.5 transition-all"
                >
                  <KeyRound className="w-3.5 h-3.5" /> Log In
                </button>
              </div>
            )}
          </nav>

          {/* Mobile Right Controls (Phones, Tablets & Small Screens) */}
          <div className="flex md:hidden items-center gap-2">
            {currentUser ? (
              <button 
                onClick={handleLogout}
                className="px-2.5 py-1.5 rounded-xl text-xs bg-slate-900 border border-slate-800 text-slate-300 flex items-center gap-1"
              >
                <LogOut className="w-3.5 h-3.5 text-rose-400" />
                <span className="text-[11px] font-semibold">{currentUser.name.split(' ')[0]}</span>
              </button>
            ) : (
              <button
                onClick={() => openSignIn('customer')}
                className="px-3 py-1.5 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs flex items-center gap-1 shadow-sm"
              >
                <KeyRound className="w-3.5 h-3.5" /> Log In
              </button>
            )}

            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-xl bg-slate-800/90 border border-slate-700/80 text-slate-300 hover:text-white transition-all"
              aria-label="Toggle Navigation Menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5 text-cyan-400" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Slide-Out Drawer / Dropdown Sheet */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden bg-black/80 backdrop-blur-md flex flex-col justify-end animate-in fade-in duration-200">
          <div className="bg-slate-900 border-t border-slate-800 rounded-t-3xl p-6 space-y-4 max-h-[85vh] overflow-y-auto pb-safe shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center">
                  <Camera className="w-4 h-4" />
                </div>
                <span className="font-extrabold text-white text-base">PixLix Menu</span>
              </div>
              <button 
                onClick={() => setMobileMenuOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center text-sm"
              >
                ✕
              </button>
            </div>

            {/* Navigation Links (Role-Based & Clean) */}
            <div className="space-y-1.5">
              {!currentUser ? (
                <>
                  <button
                    onClick={() => { setActiveTab('home'); setMobileMenuOpen(false); }}
                    className={`w-full p-3 rounded-2xl flex items-center justify-between text-left text-sm font-semibold transition-all ${
                      activeTab === 'home' ? 'bg-slate-800 text-cyan-400' : 'text-slate-300 hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="flex items-center gap-3"><HomeIcon className="w-4 h-4" /> Home</span>
                    <ChevronRight className="w-4 h-4 text-slate-500" />
                  </button>

                  <button
                    onClick={() => { openSignIn('customer'); setMobileMenuOpen(false); }}
                    className={`w-full p-3 rounded-2xl flex items-center justify-between text-left text-sm font-semibold transition-all ${
                      activeTab === 'customer' ? 'bg-cyan-950/60 text-cyan-300' : 'text-slate-300 hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="flex items-center gap-3"><Heart className="w-4 h-4 text-cyan-400" /> Find My Event</span>
                    <ChevronRight className="w-4 h-4 text-slate-500" />
                  </button>

                  <button
                    onClick={() => { setActiveTab('guest'); setMobileMenuOpen(false); }}
                    className={`w-full p-3 rounded-2xl flex items-center justify-between text-left text-sm font-semibold transition-all ${
                      activeTab === 'guest' ? 'bg-emerald-950/60 text-emerald-300' : 'text-slate-300 hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="flex items-center gap-3"><QrCode className="w-4 h-4 text-emerald-400" /> Guest Access</span>
                    <ChevronRight className="w-4 h-4 text-slate-500" />
                  </button>

                  <button
                    onClick={() => { navigateToStudio('register'); setMobileMenuOpen(false); }}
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
                  <span className="flex items-center gap-3"><Heart className="w-4 h-4" /> My Event Gallery</span>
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
                  onClick={() => { openSignIn('customer'); setMobileMenuOpen(false); }}
                  className="w-full py-3 rounded-2xl bg-cyan-500 text-slate-950 font-black flex items-center justify-center gap-2 text-sm shadow-lg shadow-cyan-500/20"
                >
                  <KeyRound className="w-4 h-4" /> Sign In to Portal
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
      <main className="flex-1 pb-24 md:pb-8">
        {activeTab === 'home' && (
          <ModernHome 
            setActiveTab={setActiveTab} 
            onRegisterStudio={() => navigateToStudio('register')}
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
        {activeTab === 'photographer' && (
          <PhotographerPortal 
            token={authToken} 
            user={currentUser} 
            onLoginSuccess={handleLoginSuccess}
            showToast={showToast} 
            initialMode={studioPageMode}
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
            showToast={showToast} 
          />
        )}
        {activeTab === 'guest' && (
          <GuestPortal 
            showToast={showToast} 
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

      <footer className="border-t border-slate-900 bg-slate-950 py-8 text-center text-xs text-slate-500">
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

      {/* Native Mobile Bottom Navigation Bar (iOS & Android) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-slate-950/95 backdrop-blur-xl border-t border-slate-800/90 px-3 py-1.5 pb-safe flex items-center justify-around shadow-2xl">
        <button
          onClick={() => setActiveTab('home')}
          className={`flex flex-col items-center justify-center py-1 px-3 rounded-xl transition-all ${
            activeTab === 'home' ? 'text-cyan-400 font-bold' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <HomeIcon className="w-5 h-5" />
          <span className="text-[10px] font-medium mt-0.5">Home</span>
        </button>

        <button
          onClick={() => navigateToStudio('signin')}
          className={`flex flex-col items-center justify-center py-1 px-3 rounded-xl transition-all ${
            activeTab === 'photographer' ? 'text-cyan-400 font-bold' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Camera className="w-5 h-5" />
          <span className="text-[10px] font-medium mt-0.5">Studio</span>
        </button>

        <button
          onClick={() => setActiveTab('customer')}
          className={`flex flex-col items-center justify-center py-1 px-3 rounded-xl transition-all ${
            activeTab === 'customer' ? 'text-purple-400 font-bold' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Heart className="w-5 h-5 text-rose-400" />
          <span className="text-[10px] font-medium mt-0.5">Event</span>
        </button>

        <button
          onClick={() => setActiveTab('guest')}
          className={`flex flex-col items-center justify-center py-1 px-3 rounded-xl transition-all ${
            activeTab === 'guest' ? 'text-emerald-400 font-bold' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <QrCode className="w-5 h-5" />
          <span className="text-[10px] font-medium mt-0.5">Guest</span>
        </button>

        <button
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center justify-center py-1 px-3 rounded-xl text-slate-400 hover:text-slate-200 transition-all"
        >
          <Menu className="w-5 h-5" />
          <span className="text-[10px] font-medium mt-0.5">Menu</span>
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

// -------------------------------------------------------------
// 1. PUBLIC WEBSITE VIEW (SRS 4.1)
// -------------------------------------------------------------
function HomeView({ setActiveTab }: { setActiveTab: (tab: any) => void }) {
  return (
    <div className="max-w-6xl mx-auto px-4 py-12">
      <div className="text-center space-y-6 max-w-3xl mx-auto pt-6 pb-12">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-cyan-950/70 border border-cyan-800/50 text-cyan-400 text-xs font-semibold">
          <Sparkles className="w-4 h-4" /> Every Event. Every Memory.
        </div>
        <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-white">
          Event Media Platform with <br />
          <span className="bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 via-blue-500 to-indigo-400">
            Private Gallery & ₹3 Guest Downloads
          </span>
        </h1>
        <p className="text-slate-400 text-base sm:text-lg leading-relaxed">
          High-volume photo and video hosting for studios, master access for event families,
          and seamless instant photo downloads for guests via QR codes and UPI payments.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
          <button
            onClick={() => setActiveTab('photographer')}
            className="px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-bold hover:brightness-110 shadow-lg shadow-cyan-500/20 transition-all flex items-center gap-2"
          >
            Studio / Photographer Login <ArrowRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => setActiveTab('customer')}
            className="px-6 py-3 rounded-xl bg-slate-900 border border-slate-700 text-white font-medium hover:bg-slate-800 transition-all flex items-center gap-2"
          >
            Access My Event (Customer)
          </button>
          <button
            onClick={() => setActiveTab('guest')}
            className="px-6 py-3 rounded-xl bg-slate-900 border border-cyan-500/40 text-cyan-300 font-medium hover:bg-cyan-950/40 transition-all flex items-center gap-2"
          >
            <QrCode className="w-4 h-4" /> Enter Guest Code
          </button>
        </div>
      </div>

      {/* Feature Pillars (SRS 1.1) */}
      <div className="grid md:grid-cols-3 gap-6 pt-8 border-t border-slate-900">
        <div className="p-6 rounded-2xl bg-slate-900/40 border border-slate-800/80 space-y-3">
          <div className="w-10 h-10 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
            <UploadCloud className="w-5 h-5" />
          </div>
          <h3 className="text-lg font-semibold text-white">Studio Hosting & Uploaders</h3>
          <p className="text-sm text-slate-400 leading-relaxed">
            Photographers purchase event packages, assign field cameramen with restricted upload-only credentials, and track storage quotas.
          </p>
        </div>

        <div className="p-6 rounded-2xl bg-slate-900/40 border border-slate-800/80 space-y-3">
          <div className="w-10 h-10 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h3 className="text-lg font-semibold text-white">Private Customer Master Access</h3>
          <p className="text-sm text-slate-400 leading-relaxed">
            Customers log in using Event ID and password, generate scoped guest tokens & QR codes with expiry, without exposing master credentials.
          </p>
        </div>

        <div className="p-6 rounded-2xl bg-slate-900/40 border border-slate-800/80 space-y-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
            <CreditCard className="w-5 h-5" />
          </div>
          <h3 className="text-lg font-semibold text-white">₹3 Pay-per-Download for Guests</h3>
          <p className="text-sm text-slate-400 leading-relaxed">
            Relatives view watermarked previews and complete instant ₹3 checkouts via Razorpay/UPI to unlock time-limited original full-res downloads.
          </p>
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 2. PHOTOGRAPHER / STUDIO PORTAL (SRS 4.3, 5.2, 6.1)
// -------------------------------------------------------------
function PhotographerPortal({ token, user, onLoginSuccess, showToast, initialMode = 'signin' }: any) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [events, setEvents] = useState<any[]>([]);
  const [packages, setPackages] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<'events' | 'packages' | 'uploaders' | 'earnings'>('events');

  // Search & Filter
  const [eventSearch, setEventSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // New Event Form State
  const [showNewModal, setShowNewModal] = useState(false);
  const [title, setTitle] = useState('');
  const [eventDate, setEventDate] = useState('2026-12-20');
  const [venue, setVenue] = useState('The Leela Palace, Udaipur');
  const [customerName, setCustomerName] = useState('Sameer & Ananya');
  const [customerEmail, setCustomerEmail] = useState('sameer@example.com');
  const [selectedPkg, setSelectedPkg] = useState('pkg_standard');

  // Assign Cameraman Modal State
  const [assigningEvent, setAssigningEvent] = useState<any>(null);
  const [uploaderEmail, setUploaderEmail] = useState('cameraman@studio.com');

  // Customer Credentials Delivery Drawer/Modal (SRS 4.3)
  const [credentialModalEvent, setCredentialModalEvent] = useState<any>(null);

  // Studio Direct Photo Upload & Media Management State
  const [uploadingEvent, setUploadingEvent] = useState<any>(null);
  const [uploadFiles, setUploadFiles] = useState<FileList | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [eventMediaList, setEventMediaList] = useState<any[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);

  // Studio Edit Event State
  const [editingEvent, setEditingEvent] = useState<any>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editVenue, setEditVenue] = useState('');
  const [editPkg, setEditPkg] = useState('');
  const [editStatus, setEditStatus] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Dedicated Event Workspace State
  const [selectedEventWorkspace, setSelectedEventWorkspace] = useState<any>(null);
  const [workspaceFolder, setWorkspaceFolder] = useState<string>('All');
  const [customFolders, setCustomFolders] = useState<string[]>([
    'All', 'Highlights', 'Ceremony', 'Reception', 'Haldi & Mehendi', 'Pre-Wedding', 'Family'
  ]);
  const [newFolderNameInput, setNewFolderNameInput] = useState<string>('');
  const [showNewFolderModal, setShowNewFolderModal] = useState<boolean>(false);
  const [selectedMediaIds, setSelectedMediaIds] = useState<string[]>([]);
  const [lightboxMedia, setLightboxMedia] = useState<any>(null);
  const [workspaceEditOpen, setWorkspaceEditOpen] = useState<boolean>(false);
  const [workspaceUploadFolder, setWorkspaceUploadFolder] = useState<string>('All');
  const [isBatchOperating, setIsBatchOperating] = useState<boolean>(false);

  const isPhotographer = user?.role === 'photographer';

  const fetchEvents = async () => {
    try {
      const res = await fetch('/api/v1/photographer/events', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setEvents(data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchPackages = async () => {
    try {
      const res = await fetch('/api/v1/packages');
      if (res.ok) setPackages(await res.json());
    } catch (e) {}
  };

  const fetchStats = async () => {
    try {
      const res = await fetch('/api/v1/photographer/stats', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) setStats(await res.json());
    } catch (e) {}
  };

  useEffect(() => {
    if (isPhotographer && token) {
      fetchEvents();
      fetchPackages();
      fetchStats();
    }
  }, [token, isPhotographer]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed');
      onLoginSuccess(data.token, data.user);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/photographer/events', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          title,
          event_date: eventDate,
          venue,
          customer_name: customerName,
          customer_email: customerEmail,
          package_id: selectedPkg,
          customer_password: 'happywedding123'
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      
      showToast(`Event created! Code: ${data.publicCode}`);
      setShowNewModal(false);
      fetchEvents();
      fetchStats();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handlePublish = async (eventId: string) => {
    try {
      const res = await fetch(`/api/v1/photographer/events/${eventId}/publish`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Failed to publish event');
      showToast('Event published! Customer master login activated.');
      fetchEvents();
      fetchStats();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleAssignUploader = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`/api/v1/photographer/events/${assigningEvent.id}/assign-uploader`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ uploaderEmail })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      showToast(data.message);
      setAssigningEvent(null);
      fetchStats();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const fetchMediaForEvent = async (eventId: string) => {
    setLoadingMedia(true);
    try {
      const res = await fetch(`/api/v1/events/${eventId}/media`);
      if (res.ok) {
        const data = await res.json();
        setEventMediaList(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingMedia(false);
    }
  };

  const openUploadModal = (evt: any) => {
    setUploadingEvent(evt);
    setUploadFiles(null);
    fetchMediaForEvent(evt.id);
  };

  const handleStudioUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadingEvent || !uploadFiles || uploadFiles.length === 0) {
      showToast('Please select at least one photo or video to upload', 'error');
      return;
    }
    const formData = new FormData();
    for (let i = 0; i < uploadFiles.length; i++) {
      formData.append('files', uploadFiles[i]);
    }
    setIsUploading(true);
    try {
      const res = await fetch(`/api/v1/events/${uploadingEvent.id}/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      showToast(`Processed & uploaded ${data.uploadedCount} media files with fast compression!`);
      setUploadFiles(null);
      fetchMediaForEvent(uploadingEvent.id);
      fetchEvents();
      fetchStats();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteMedia = async (mediaId: string) => {
    if (!uploadingEvent) return;
    if (!window.confirm('Are you sure you want to delete this photo from the event?')) return;
    try {
      const res = await fetch(`/api/v1/photographer/events/${uploadingEvent.id}/media/${mediaId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete photo');
      showToast('Photo removed successfully');
      fetchMediaForEvent(uploadingEvent.id);
      fetchEvents();
      fetchStats();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const openEditModal = (evt: any) => {
    setEditingEvent(evt);
    setEditTitle(evt.title || '');
    setEditDate(evt.event_date || '');
    setEditVenue(evt.venue || '');
    setEditPkg(evt.package_id || 'pkg_standard');
    setEditStatus(evt.status || 'published');
    setEditPassword('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEvent) return;
    setIsSavingEdit(true);
    try {
      const payload: any = {
        title: editTitle,
        event_date: editDate,
        venue: editVenue,
        package_id: editPkg,
        status: editStatus
      };
      if (editPassword.trim()) {
        payload.customer_password = editPassword.trim();
      }
      const res = await fetch(`/api/v1/photographer/events/${editingEvent.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update event');
      showToast('Event details updated successfully!');
      setEditingEvent(null);
      fetchEvents();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const openEventWorkspace = (evt: any, openEditDirectly = false) => {
    setSelectedEventWorkspace(evt);
    setWorkspaceFolder('All');
    setWorkspaceUploadFolder('All');
    setSelectedMediaIds([]);
    setWorkspaceEditOpen(openEditDirectly);
    setEditTitle(evt.title || '');
    setEditDate(evt.event_date || '');
    setEditVenue(evt.venue || '');
    setEditPkg(evt.package_id || 'pkg_standard');
    setEditStatus(evt.status || 'published');
    setEditPassword('');
    fetchMediaForEvent(evt.id);
  };

  const handleSaveWorkspaceEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventWorkspace) return;
    setIsSavingEdit(true);
    try {
      const payload: any = {
        title: editTitle,
        event_date: editDate,
        venue: editVenue,
        package_id: editPkg,
        status: editStatus
      };
      if (editPassword.trim()) {
        payload.customer_password = editPassword.trim();
      }
      const res = await fetch(`/api/v1/photographer/events/${selectedEventWorkspace.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update event');
      showToast('Event details updated successfully!');
      setSelectedEventWorkspace(data.event || { ...selectedEventWorkspace, ...payload });
      fetchEvents();
      setWorkspaceEditOpen(false);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleBatchMove = async (targetFolder: string) => {
    if (!selectedEventWorkspace || selectedMediaIds.length === 0) return;
    setIsBatchOperating(true);
    try {
      const res = await fetch(`/api/v1/photographer/events/${selectedEventWorkspace.id}/media/batch-move`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          mediaIds: selectedMediaIds,
          folderName: targetFolder
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to move photos');
      showToast(`Moved ${selectedMediaIds.length} photos to folder "${targetFolder}"!`);
      setSelectedMediaIds([]);
      fetchMediaForEvent(selectedEventWorkspace.id);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setIsBatchOperating(false);
    }
  };

  const handleBatchDelete = async () => {
    if (!selectedEventWorkspace || selectedMediaIds.length === 0) return;
    if (!window.confirm(`Are you sure you want to permanently delete ${selectedMediaIds.length} selected photos?`)) return;
    setIsBatchOperating(true);
    try {
      const res = await fetch(`/api/v1/photographer/events/${selectedEventWorkspace.id}/media/batch-delete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          mediaIds: selectedMediaIds
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete photos');
      showToast(`Permanently deleted ${data.deletedCount} photos`);
      setSelectedMediaIds([]);
      fetchMediaForEvent(selectedEventWorkspace.id);
      fetchEvents();
      fetchStats();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setIsBatchOperating(false);
    }
  };

  const handleCreateCustomFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderNameInput.trim();
    if (!trimmed) return;
    if (!customFolders.includes(trimmed)) {
      setCustomFolders([...customFolders, trimmed]);
    }
    setWorkspaceFolder(trimmed);
    setWorkspaceUploadFolder(trimmed);
    setNewFolderNameInput('');
    setShowNewFolderModal(false);
    showToast(`Folder "${trimmed}" created!`);
  };

  const handleWorkspaceUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventWorkspace || !uploadFiles || uploadFiles.length === 0) {
      showToast('Please select photos or videos to upload', 'error');
      return;
    }
    const formData = new FormData();
    for (let i = 0; i < uploadFiles.length; i++) {
      formData.append('files', uploadFiles[i]);
    }
    formData.append('folder', workspaceUploadFolder || 'All');

    setIsUploading(true);
    try {
      const res = await fetch(`/api/v1/events/${selectedEventWorkspace.id}/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      showToast(`Uploaded & compressed ${data.uploadedCount} photos into folder "${workspaceUploadFolder}"!`);
      setUploadFiles(null);
      fetchMediaForEvent(selectedEventWorkspace.id);
      fetchEvents();
      fetchStats();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const filteredEvents = events.filter(evt => {
    const matchesSearch = evt.title.toLowerCase().includes(eventSearch.toLowerCase()) || 
                          evt.public_event_code.toLowerCase().includes(eventSearch.toLowerCase());
    if (!matchesSearch) return false;
    if (statusFilter === 'all') return true;
    return evt.status === statusFilter;
  });

  if (!isPhotographer) {
    return (
      <StudioAuthPage 
        initialMode={initialMode} 
        onLoginSuccess={onLoginSuccess} 
        showToast={showToast} 
      />
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
      {!selectedEventWorkspace ? (
        <>
          {/* 1. Studio Header Profile & KPIs (SRS 4.3) */}
          <div className="p-6 rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950 border border-cyan-800/40 shadow-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-cyan-950 text-cyan-300 border border-cyan-800 uppercase tracking-wider">
              Verified Studio
            </span>
            <span className="text-xs text-slate-400">ID: {user?.id}</span>
          </div>
          <h2 className="text-3xl font-extrabold text-white mt-1.5">Royal Heritage Studio Delhi</h2>
          <p className="text-sm text-slate-400 mt-0.5">High-end wedding & event media management • Studio Owner: {user?.name}</p>
        </div>

        <button
          onClick={() => setShowNewModal(true)}
          className="px-5 py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-bold hover:brightness-110 shadow-lg shadow-cyan-500/25 transition-all flex items-center gap-2"
        >
          + Create New Event
        </button>
      </div>

      {/* 2. Studio Metric Cards (SRS 4.3: event count, storage usage, package summaries, revenue) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <span className="text-xs text-slate-400 font-medium">Total Events</span>
          <div className="text-2xl font-black text-white">{stats?.totalEvents ?? events.length}</div>
          <span className="text-[11px] text-emerald-400 font-semibold">{stats?.publishedEvents ?? 1} Published & Live</span>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <span className="text-xs text-slate-400 font-medium">Storage Quota</span>
          <div className="text-2xl font-black text-cyan-400">{stats?.storageUsedGB ?? '0.02'} GB</div>
          <span className="text-[11px] text-slate-500">{stats?.totalMediaCount ?? 3} photos/videos stored</span>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <span className="text-xs text-slate-400 font-medium">Guest Photo Earnings</span>
          <div className="text-2xl font-black text-emerald-400">₹{stats?.earningsINR ?? 0}.00</div>
          <span className="text-[11px] text-slate-500">From ₹3 pay-per-downloads</span>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <span className="text-xs text-slate-400 font-medium">Assigned Uploaders</span>
          <div className="text-2xl font-black text-indigo-400">{stats?.uploaders?.length ?? 1}</div>
          <span className="text-[11px] text-slate-500">Field cameramen accounts</span>
        </div>
      </div>

      {/* 3. Sub-Navigation Tabs */}
      <div className="flex border-b border-slate-800 gap-3">
        <button
          onClick={() => setActiveSubTab('events')}
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${
            activeSubTab === 'events'
              ? 'border-cyan-500 text-cyan-400'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <Camera className="w-4 h-4" /> Events & Galleries ({events.length})
        </button>
        <button
          onClick={() => setActiveSubTab('packages')}
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${
            activeSubTab === 'packages'
              ? 'border-cyan-500 text-cyan-400'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <Layers className="w-4 h-4" /> Hosting Packages ({packages.length})
        </button>
        <button
          onClick={() => setActiveSubTab('uploaders')}
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${
            activeSubTab === 'uploaders'
              ? 'border-cyan-500 text-cyan-400'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <Users className="w-4 h-4" /> Cameramen Crew & Uploaders
        </button>
        <button
          onClick={() => setActiveSubTab('earnings')}
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${
            activeSubTab === 'earnings'
              ? 'border-cyan-500 text-cyan-400'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <CreditCard className="w-4 h-4" /> Revenue & Commercials
        </button>
      </div>

      {/* SUB-TAB 1: EVENTS LIST & ACTIONS */}
      {activeSubTab === 'events' && (
        <div className="space-y-6">
          {/* Search & Filters */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-2xl bg-slate-900 border border-slate-800">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-xs text-slate-400 font-medium">Status:</span>
              {['all', 'published', 'awaiting_payment', 'ready'].map(st => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize ${
                    statusFilter === st ? 'bg-cyan-500 text-slate-950' : 'bg-slate-950 text-slate-400 hover:text-white'
                  }`}
                >
                  {st.replace('_', ' ')}
                </button>
              ))}
            </div>

            <input
              type="text"
              placeholder="Search event code or couple name..."
              value={eventSearch}
              onChange={e => setEventSearch(e.target.value)}
              className="w-full sm:w-72 px-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          {/* Event Cards Grid */}
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredEvents.map(evt => (
              <div 
                key={evt.id} 
                onClick={() => openEventWorkspace(evt)}
                className="p-6 rounded-3xl bg-slate-900 border border-slate-800 hover:border-cyan-500/50 transition-all space-y-4 shadow-xl flex flex-col justify-between cursor-pointer group"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="px-3 py-1 rounded-lg bg-cyan-950 border border-cyan-800 text-cyan-300 font-mono text-xs font-bold">
                      {evt.public_event_code}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className={`px-2.5 py-0.5 rounded text-[11px] font-semibold capitalize ${
                        evt.status === 'published' ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' :
                        evt.status === 'awaiting_payment' ? 'bg-amber-950 text-amber-300 border border-amber-800' :
                        'bg-slate-800 text-slate-300'
                      }`}>
                        {evt.status.replace('_', ' ')}
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          openEventWorkspace(evt, true);
                        }}
                        className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                        title="Edit Event Details"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xl font-bold text-white tracking-tight group-hover:text-cyan-400 transition-colors flex items-center justify-between">
                      <span>{evt.title}</span>
                      <FolderOpen className="w-4 h-4 text-cyan-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">📍 {evt.venue || 'No venue'} • 📅 {evt.event_date}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                    <div>
                      <span className="text-slate-500 block text-[10px] uppercase font-bold">Package</span>
                      <span className="text-slate-300 font-semibold">{evt.package_name || 'Standard'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[10px] uppercase font-bold">Stored Media</span>
                      <span className="text-cyan-400 font-semibold">{evt.media_count} items</span>
                    </div>
                  </div>
                </div>

                {/* Event Action Toolbar (SRS 4.3) */}
                <div className="pt-3 border-t border-slate-800 space-y-2">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      openEventWorkspace(evt);
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:brightness-110 text-slate-950 font-bold text-xs transition-all flex items-center justify-center gap-1.5 shadow-md shadow-cyan-500/20"
                  >
                    <FolderOpen className="w-4 h-4" /> Open Event & Manage Photos
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openEventWorkspace(evt, false);
                      }}
                      className="py-2 px-3 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                    >
                      <UploadCloud className="w-3.5 h-3.5" /> Upload Photos
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openEventWorkspace(evt, true);
                      }}
                      className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-slate-400" /> Edit Details
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setAssigningEvent(evt);
                      }}
                      className="flex-1 py-1.5 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Users className="w-3.5 h-3.5" /> Assign Cameraman
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setCredentialModalEvent(evt);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 text-cyan-300 hover:bg-cyan-950/60 border border-cyan-800/40 text-xs font-semibold transition-colors"
                      title="Customer Delivery Credentials"
                    >
                      Credentials
                    </button>
                  </div>

                  {evt.status !== 'published' ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePublish(evt.id);
                      }}
                      className="w-full py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-bold text-xs hover:brightness-110 shadow-md shadow-cyan-500/20"
                    >
                      Deliver & Publish to Customer
                    </button>
                  ) : (
                    <div className="w-full py-2 rounded-xl bg-emerald-950/40 border border-emerald-800/50 text-emerald-300 text-xs font-semibold text-center flex items-center justify-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Active Master Customer Access
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: HOSTING PACKAGES */}
      {activeSubTab === 'packages' && (
        <div className="grid md:grid-cols-3 gap-6">
          {packages.map(pkg => (
            <div key={pkg.id} className="p-6 rounded-3xl bg-slate-900 border border-slate-800 flex flex-col justify-between space-y-6">
              <div>
                <span className="px-3 py-1 rounded-full bg-cyan-950 border border-cyan-800 text-cyan-300 text-xs font-bold uppercase tracking-wider">
                  Tier Package
                </span>
                <h3 className="text-2xl font-bold text-white mt-3">{pkg.name}</h3>
                <div className="text-3xl font-black text-cyan-400 mt-2">₹{pkg.price} <span className="text-xs text-slate-400 font-normal">/ event</span></div>

                <ul className="mt-6 space-y-3 text-xs text-slate-300">
                  <li className="flex items-center gap-2">✓ <strong>{pkg.storage_quota_gb} GB</strong> Cloud Storage Quota</li>
                  <li className="flex items-center gap-2">✓ Up to <strong>{pkg.file_limit}</strong> original photos & videos</li>
                  <li className="flex items-center gap-2">✓ <strong>{pkg.retention_days} Days</strong> Customer Gallery Retention</li>
                  <li className="flex items-center gap-2">✓ Automated ₹3 pay-per-download guest checkout</li>
                  <li className="flex items-center gap-2">✓ Field Cameraman sub-account access</li>
                </ul>
              </div>

              <button
                onClick={() => {
                  setSelectedPkg(pkg.id);
                  setShowNewModal(true);
                }}
                className="w-full py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-bold hover:brightness-110 text-xs shadow-md shadow-cyan-500/20"
              >
                Create Event With This Tier
              </button>
            </div>
          ))}
        </div>
      )}

      {/* SUB-TAB 3: CAMERAMEN CREW MANAGEMENT */}
      {activeSubTab === 'uploaders' && (
        <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-6">
          <div>
            <h3 className="text-xl font-bold text-white">Field Cameramen & Uploader Crew</h3>
            <p className="text-xs text-slate-400 mt-1">
              Invite cameramen with restricted upload-only credentials (SRS 4.4). They cannot view your billing, packaging, or customer master passwords.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {stats?.uploaders?.map((up: any) => (
              <div key={up.id} className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-white text-sm">{up.name}</h4>
                  <p className="text-xs text-slate-400 font-mono mt-0.5">{up.email}</p>
                  <span className="inline-block mt-2 px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-950 text-indigo-300 border border-indigo-800">
                    Assigned to {up.assignedCount || 1} Events
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-xs text-emerald-400 font-semibold block">Active Crew</span>
                  <span className="text-[11px] text-slate-500">Upload-Only Scoped</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUB-TAB 4: REVENUE & COMMERCIALS */}
      {activeSubTab === 'earnings' && (
        <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-6">
          <div>
            <h3 className="text-xl font-bold text-white">Download Revenue & Commercial Model</h3>
            <p className="text-xs text-slate-400 mt-1">
              Earnings generated when wedding guests and relatives purchase ₹3 full-resolution photo downloads.
            </p>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800">
              <span className="text-xs text-slate-400 font-medium">Gross Guest Purchases</span>
              <div className="text-2xl font-black text-emerald-400 mt-1">₹{stats?.earningsINR ?? 0}.00</div>
            </div>
            <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800">
              <span className="text-xs text-slate-400 font-medium">Per-Photo Download Fee</span>
              <div className="text-2xl font-black text-white mt-1">₹3.00</div>
            </div>
            <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800">
              <span className="text-xs text-slate-400 font-medium">Settlement Status</span>
              <div className="text-2xl font-black text-cyan-400 mt-1">Active UPI</div>
            </div>
          </div>
        </div>
      )}
      </>
      ) : (
        /* DEDICATED STUDIO EVENT WORKSPACE VIEW */
        <div className="space-y-6">
          {/* 1. Header with Breadcrumb, Event Details & Actions */}
          <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <button
                onClick={() => {
                  setSelectedEventWorkspace(null);
                  fetchEvents();
                  fetchStats();
                }}
                className="inline-flex items-center gap-2 text-xs font-bold text-cyan-400 hover:text-cyan-300 transition-colors py-1.5 px-3 rounded-xl bg-slate-950 border border-slate-800 w-fit"
              >
                <ArrowLeft className="w-4 h-4" /> Back to All Events Dashboard
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setWorkspaceEditOpen(!workspaceEditOpen)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                    workspaceEditOpen
                      ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700'
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5" /> {workspaceEditOpen ? 'Hide Edit Form' : 'Edit Event Details'}
                </button>
                <button
                  onClick={() => setCredentialModalEvent(selectedEventWorkspace)}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-800 text-cyan-300 hover:bg-cyan-950/60 border border-cyan-800/40 text-xs font-semibold flex items-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5" /> Customer Credentials
                </button>
                <button
                  onClick={() => setAssigningEvent(selectedEventWorkspace)}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-800 text-slate-200 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Users className="w-3.5 h-3.5" /> Cameraman Crew
                </button>
                {selectedEventWorkspace.status !== 'published' ? (
                  <button
                    onClick={async () => {
                      await handlePublish(selectedEventWorkspace.id);
                      setSelectedEventWorkspace({ ...selectedEventWorkspace, status: 'published' });
                    }}
                    className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-bold text-xs hover:brightness-110 shadow-md shadow-cyan-500/20"
                  >
                    Deliver & Publish
                  </button>
                ) : (
                  <div className="px-3 py-1.5 rounded-xl bg-emerald-950/40 border border-emerald-800/50 text-emerald-300 text-xs font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Active Master Customer Access
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-2 border-t border-slate-800/80">
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="px-2.5 py-0.5 rounded-lg bg-cyan-950 border border-cyan-800 text-cyan-300 font-mono text-xs font-bold">
                    {selectedEventWorkspace.public_event_code}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded text-[11px] font-semibold capitalize ${
                    selectedEventWorkspace.status === 'published' ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' :
                    selectedEventWorkspace.status === 'awaiting_payment' ? 'bg-amber-950 text-amber-300 border border-amber-800' :
                    'bg-slate-800 text-slate-300'
                  }`}>
                    {selectedEventWorkspace.status.replace('_', ' ')}
                  </span>
                </div>
                <h2 className="text-3xl font-extrabold text-white tracking-tight">{selectedEventWorkspace.title}</h2>
                <p className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-3">
                  <span>📍 {selectedEventWorkspace.venue || 'No venue set'}</span>
                  <span>•</span>
                  <span>📅 {selectedEventWorkspace.event_date}</span>
                  <span>•</span>
                  <span>📦 {selectedEventWorkspace.package_name || 'Standard Tier'}</span>
                </p>
              </div>

              <div className="flex items-center gap-4 bg-slate-950 p-4 rounded-2xl border border-slate-800">
                <div className="text-center px-3">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Stored Media</span>
                  <span className="text-xl font-black text-cyan-400">{eventMediaList.length}</span>
                  <span className="text-[10px] text-slate-500 block">photos/videos</span>
                </div>
                <div className="w-px h-8 bg-slate-800" />
                <div className="text-center px-3">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Total Storage</span>
                  <span className="text-xl font-black text-white">
                    {(eventMediaList.reduce((acc, m) => acc + (m.size || 0), 0) / (1024 * 1024)).toFixed(1)}
                  </span>
                  <span className="text-[10px] text-slate-500 block">MB used</span>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Collapsible Quick Edit Event Details Panel */}
          {workspaceEditOpen && (
            <div className="p-6 rounded-3xl bg-slate-900 border border-cyan-500/40 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-cyan-400" /> Edit Event & Customer Details
                </h3>
                <button onClick={() => setWorkspaceEditOpen(false)} className="text-slate-400 hover:text-white text-xs">✕ Close</button>
              </div>
              <form onSubmit={handleSaveWorkspaceEdit} className="space-y-4">
                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs text-slate-300 font-semibold">Event Title / Couple Name</label>
                    <input
                      type="text"
                      value={editTitle}
                      onChange={e => setEditTitle(e.target.value)}
                      className="w-full mt-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-300 font-semibold">Event Date</label>
                    <input
                      type="date"
                      value={editDate}
                      onChange={e => setEditDate(e.target.value)}
                      className="w-full mt-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-300 font-semibold">Venue / Location</label>
                    <input
                      type="text"
                      value={editVenue}
                      onChange={e => setEditVenue(e.target.value)}
                      className="w-full mt-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs text-slate-300 font-semibold">Hosting Tier</label>
                    <select
                      value={editPkg}
                      onChange={e => setEditPkg(e.target.value)}
                      className="w-full mt-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                    >
                      {packages.map(p => (
                        <option key={p.id} value={p.id}>{p.name} (₹{p.price})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-slate-300 font-semibold">Gallery Status</label>
                    <select
                      value={editStatus}
                      onChange={e => setEditStatus(e.target.value)}
                      className="w-full mt-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500 capitalize"
                    >
                      <option value="published">Published (Live to Customer)</option>
                      <option value="ready">Ready (Uploads Complete)</option>
                      <option value="awaiting_payment">Awaiting Payment</option>
                      <option value="suspended">Suspended</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-slate-300 font-semibold">Master Customer Password</label>
                    <input
                      type="text"
                      placeholder="Leave blank to keep unchanged"
                      value={editPassword}
                      onChange={e => setEditPassword(e.target.value)}
                      className="w-full mt-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setWorkspaceEditOpen(false)}
                    className="px-4 py-2 text-xs text-slate-400 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingEdit}
                    className="px-5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold hover:brightness-110 text-xs flex items-center gap-2 disabled:opacity-50"
                  >
                    {isSavingEdit ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    Save Event Changes
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* 3. Direct High-Speed Drag-and-Drop Photo Upload Area */}
          <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <UploadCloud className="w-5 h-5 text-cyan-400" /> Direct Photo & File Upload
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">High-speed Sharp compression generates optimized WebP previews and stores raw originals.</p>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400 font-medium">Upload into Folder:</span>
                <select
                  value={workspaceUploadFolder}
                  onChange={e => setWorkspaceUploadFolder(e.target.value)}
                  className="px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-cyan-300 font-semibold focus:outline-none focus:border-cyan-500"
                >
                  {customFolders.map(f => (
                    <option key={f} value={f}>{f === 'All' ? 'Main / General' : f}</option>
                  ))}
                </select>
              </div>
            </div>

            <form onSubmit={handleWorkspaceUploadSubmit} className="space-y-3">
              <div className="border-2 border-dashed border-slate-700 hover:border-cyan-500 rounded-2xl p-6 text-center bg-slate-950/60 transition-colors">
                <UploadCloud className="w-9 h-9 text-cyan-400 mx-auto mb-2 animate-pulse" />
                <h4 className="text-sm font-bold text-white">Drag & drop files or click to select</h4>
                <p className="text-xs text-slate-400 mt-1">Supports JPG, PNG, WebP, RAW images and MP4 videos</p>
                <input
                  type="file"
                  multiple
                  accept="image/*,video/*"
                  onChange={e => setUploadFiles(e.target.files)}
                  className="mt-3 text-xs text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-cyan-500 file:text-slate-950 hover:file:brightness-110 cursor-pointer"
                />
              </div>

              {uploadFiles && uploadFiles.length > 0 && (
                <div className="p-3 rounded-2xl bg-cyan-950/40 border border-cyan-800/60 flex items-center justify-between">
                  <span className="text-xs text-cyan-300 font-semibold">
                    📎 {uploadFiles.length} file(s) queued for folder: <strong>{workspaceUploadFolder}</strong>
                  </span>
                  <button
                    type="submit"
                    disabled={isUploading}
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-bold text-xs hover:brightness-110 disabled:opacity-50 transition-all flex items-center gap-2"
                  >
                    {isUploading ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Compressing & Storing...
                      </>
                    ) : (
                      <>
                        <UploadCloud className="w-3.5 h-3.5" /> Start Instant Upload
                      </>
                    )}
                  </button>
                </div>
              )}
            </form>
          </div>

          {/* 4. Folder & Album Filter Strip */}
          <div className="p-4 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Folder className="w-4 h-4 text-cyan-400" />
                <span className="text-xs font-bold text-white uppercase tracking-wider">Event Folders & Categories:</span>
              </div>
              <button
                onClick={() => setShowNewFolderModal(true)}
                className="px-3 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-800/40 text-xs font-semibold flex items-center gap-1.5 w-fit"
              >
                <FolderPlus className="w-3.5 h-3.5" /> + New Folder
              </button>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1">
              {customFolders.map(f => {
                const count = f === 'All' ? eventMediaList.length : eventMediaList.filter(m => (m.folder_name || 'All') === f).length;
                const isActive = workspaceFolder === f;
                return (
                  <button
                    key={f}
                    onClick={() => {
                      setWorkspaceFolder(f);
                      if (f !== 'All') setWorkspaceUploadFolder(f);
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-2 ${
                      isActive
                        ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                        : 'bg-slate-950 text-slate-300 hover:text-white border border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <Folder className={`w-3.5 h-3.5 ${isActive ? 'text-slate-950' : 'text-cyan-400'}`} />
                    <span>{f}</span>
                    <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                      isActive ? 'bg-slate-950 text-cyan-400' : 'bg-slate-800 text-slate-400'
                    }`}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5. Batch Action Toolbar (When 1+ photos are selected) */}
          {selectedMediaIds.length > 0 && (
            <div className="sticky top-4 z-30 p-3.5 rounded-2xl bg-cyan-950 border border-cyan-700 shadow-2xl flex flex-wrap items-center justify-between gap-3 animate-fade-in">
              <div className="flex items-center gap-2 text-cyan-200 text-xs font-bold">
                <CheckSquare className="w-4 h-4 text-cyan-300" />
                <span>{selectedMediaIds.length} photo(s) selected</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-cyan-300 font-medium">Move to:</span>
                <select
                  onChange={e => {
                    if (e.target.value) handleBatchMove(e.target.value);
                  }}
                  defaultValue=""
                  className="px-3 py-1 bg-slate-900 border border-cyan-800 rounded-xl text-xs text-white"
                >
                  <option value="" disabled>Choose Folder...</option>
                  {customFolders.filter(f => f !== 'All').map(f => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>

                <button
                  onClick={handleBatchDelete}
                  disabled={isBatchOperating}
                  className="px-3.5 py-1 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition-colors flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Selected
                </button>

                <button
                  onClick={() => setSelectedMediaIds([])}
                  className="px-3 py-1 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs"
                >
                  Deselect
                </button>
              </div>
            </div>
          )}

          {/* 6. Media Gallery Grid */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-cyan-400" />
                  Gallery: {workspaceFolder} ({eventMediaList.filter(m => workspaceFolder === 'All' || (m.folder_name || 'All') === workspaceFolder).length} items)
                </h3>
                {eventMediaList.filter(m => workspaceFolder === 'All' || (m.folder_name || 'All') === workspaceFolder).length > 0 && (
                  <button
                    onClick={() => {
                      const currentInView = eventMediaList.filter(m => workspaceFolder === 'All' || (m.folder_name || 'All') === workspaceFolder);
                      if (selectedMediaIds.length === currentInView.length && currentInView.length > 0) {
                        setSelectedMediaIds([]);
                      } else {
                        setSelectedMediaIds(currentInView.map(m => m.id));
                      }
                    }}
                    className="text-xs text-cyan-400 hover:text-cyan-300 font-semibold flex items-center gap-1"
                  >
                    <CheckSquare className="w-3.5 h-3.5" /> Select / Deselect All
                  </button>
                )}
              </div>
              {loadingMedia && <span className="text-xs text-cyan-400 flex items-center gap-1"><RefreshCw className="w-3 h-3 animate-spin" /> Refreshing photos...</span>}
            </div>

            {eventMediaList.filter(m => workspaceFolder === 'All' || (m.folder_name || 'All') === workspaceFolder).length === 0 && !loadingMedia ? (
              <div className="p-12 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-3">
                <Camera className="w-12 h-12 text-slate-600 mx-auto" />
                <h4 className="text-base font-bold text-white">No photos in "{workspaceFolder}"</h4>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Upload photos using the drag-and-drop box above, or move photos from other folders here!
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {eventMediaList
                  .filter(m => workspaceFolder === 'All' || (m.folder_name || 'All') === workspaceFolder)
                  .map(m => {
                    const isSelected = selectedMediaIds.includes(m.id);
                    return (
                      <div
                        key={m.id}
                        className={`group relative rounded-2xl overflow-hidden border transition-all bg-slate-950 flex flex-col justify-between ${
                          isSelected ? 'border-cyan-500 ring-2 ring-cyan-500/50' : 'border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        {/* Thumbnail & Badges */}
                        <div 
                          className="relative h-40 bg-slate-900 cursor-pointer overflow-hidden"
                          onClick={() => setLightboxMedia(m)}
                        >
                          {m.thumbnailUrl || m.thumbnail_key ? (
                            <img
                              src={m.thumbnailUrl || `/api/v1/storage/thumbnails/${m.thumbnail_key}`}
                              alt={m.original_filename}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              onError={(e) => {
                                const target = e.currentTarget;
                                if (target.src.includes('/storage/thumbnails/')) {
                                  target.src = target.src.replace('/storage/thumbnails/', '/api/v1/storage/thumbnails/');
                                } else if (m.previewUrl && target.src !== m.previewUrl) {
                                  target.src = m.previewUrl;
                                }
                              }}
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-600">
                              <Camera className="w-8 h-8" />
                            </div>
                          )}

                          {/* Selection checkbox */}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (selectedMediaIds.includes(m.id)) {
                                setSelectedMediaIds(selectedMediaIds.filter(item => item !== m.id));
                              } else {
                                setSelectedMediaIds([...selectedMediaIds, m.id]);
                              }
                            }}
                            className={`absolute top-2 left-2 p-1.5 rounded-lg backdrop-blur-md transition-all ${
                              isSelected ? 'bg-cyan-500 text-slate-950' : 'bg-black/60 text-slate-300 opacity-0 group-hover:opacity-100'
                            }`}
                          >
                            {isSelected ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                          </button>

                          {/* Folder Tag */}
                          <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-md text-[10px] font-semibold text-cyan-300 border border-slate-700">
                            {m.folder_name || 'All'}
                          </span>

                          {/* Zoom overlay hint */}
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <span className="px-2.5 py-1 rounded-lg bg-black/70 text-white text-[11px] font-semibold flex items-center gap-1">
                              <Maximize2 className="w-3.5 h-3.5" /> Preview
                            </span>
                          </div>
                        </div>

                        {/* Meta info & actions */}
                        <div className="p-2.5 text-xs space-y-1">
                          <p className="font-semibold text-white truncate text-[11px]" title={m.original_filename}>
                            {m.original_filename}
                          </p>
                          <div className="flex items-center justify-between text-[10px] text-slate-400">
                            <span>{(m.size / (1024 * 1024)).toFixed(2)} MB</span>
                            <div className="flex items-center gap-1.5">
                              <a
                                href={`/api/v1/customer/media/${m.id}/original`}
                                download={m.original_filename}
                                onClick={e => e.stopPropagation()}
                                className="p-1 rounded text-slate-400 hover:text-cyan-300"
                                title="Download Original"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </a>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteMedia(m.id);
                                }}
                                className="p-1 rounded text-slate-400 hover:text-red-400"
                                title="Delete Photo"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Assign Cameraman Modal */}
      {assigningEvent && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-white">Assign Field Cameraman</h3>
            <p className="text-xs text-slate-400">
              Assign an uploader to <strong>{assigningEvent.title}</strong> ({assigningEvent.public_event_code}).
            </p>

            <form onSubmit={handleAssignUploader} className="space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs text-slate-300 font-medium">Cameraman Account Email</label>
                  <button
                    type="button"
                    onClick={() => setUploaderEmail('cameraman@studio.com')}
                    className="text-[11px] text-cyan-400 hover:underline"
                  >
                    Use Default Demo Crew
                  </button>
                </div>
                <input
                  type="email"
                  value={uploaderEmail}
                  onChange={e => setUploaderEmail(e.target.value)}
                  placeholder="e.g. rahul@studio.com or cameraman@studio.com"
                  className="w-full mt-1.5 px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                  required
                />
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-300 font-semibold">
                  <span>🔑 Cameraman Login Credentials:</span>
                  <span className="px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 text-[10px] font-mono border border-cyan-800/50">Field Uploader</span>
                </div>
                <p className="text-slate-400">
                  • <strong>Portal:</strong> Click <strong>"Cameraman"</strong> at top navbar<br />
                  • <strong>Password:</strong> <code className="text-cyan-400 bg-slate-900 px-1.5 py-0.5 rounded font-mono">cam123</code> (auto-provisioned if new)<br />
                  • <strong>Permissions:</strong> Restricted strictly to uploading photos to this event (Rule BR-02). Cannot see prices, earnings, or other events.
                </p>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setAssigningEvent(null)}
                  className="px-4 py-2 text-sm text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-bold hover:brightness-110 text-sm shadow-lg shadow-cyan-500/20"
                >
                  Confirm & Assign Crew
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Credentials Deliver Modal (SRS 4.3) */}
      {credentialModalEvent && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">Customer Access Credentials</h3>
              <button onClick={() => setCredentialModalEvent(null)} className="text-slate-400 hover:text-white text-sm font-semibold">✕</button>
            </div>
            <p className="text-xs text-slate-400">
              Deliver these credentials to the customer for their private gallery master access.
            </p>

            <div className="space-y-3 p-4 rounded-2xl bg-slate-950 border border-slate-800 text-xs">
              <div>
                <span className="text-slate-500 block uppercase font-bold text-[10px]">Event Code</span>
                <span className="text-cyan-300 font-mono text-base font-bold">{credentialModalEvent.public_event_code}</span>
              </div>
              <div>
                <span className="text-slate-500 block uppercase font-bold text-[10px]">Master Password</span>
                <span className="text-white font-mono text-sm font-semibold">happywedding123</span>
              </div>
              <div>
                <span className="text-slate-500 block uppercase font-bold text-[10px]">Customer Login Link</span>
                <span className="text-slate-300 break-all underline">http://localhost:3000 (Customer Login tab)</span>
              </div>
            </div>

            <button
              onClick={() => {
                navigator.clipboard.writeText(`Your PIXNEX Gallery Access:\nEvent Code: ${credentialModalEvent.public_event_code}\nPassword: happywedding123\nLink: http://localhost:3000`);
                showToast('Credentials copied to clipboard for WhatsApp/SMS!');
                setCredentialModalEvent(null);
              }}
              className="w-full py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-bold hover:brightness-110 text-xs"
            >
              📋 Copy Credentials for WhatsApp / SMS
            </button>
          </div>
        </div>
      )}

      {/* Create Event Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-lg w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <h3 className="text-xl font-bold text-white">Create New Event Gallery</h3>
            <form onSubmit={handleCreateEvent} className="space-y-3">
              <div>
                <label className="text-xs text-slate-400">Event Title</label>
                <input
                  type="text"
                  placeholder="e.g., Sameer & Ananya Grand Wedding"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  className="w-full mt-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400">Date</label>
                  <input
                    type="date"
                    value={eventDate}
                    onChange={e => setEventDate(e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400">Hosting Package</label>
                  <select
                    value={selectedPkg}
                    onChange={e => setSelectedPkg(e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white"
                  >
                    {packages.map(p => (
                      <option key={p.id} value={p.id}>{p.name} (₹{p.price})</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400">Venue</label>
                <input
                  type="text"
                  value={venue}
                  onChange={e => setVenue(e.target.value)}
                  className="w-full mt-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400">Customer Name</label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={e => setCustomerName(e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400">Customer Email</label>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={e => setCustomerEmail(e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 text-sm text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold hover:brightness-110 text-sm"
                >
                  Confirm & Create Event
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Studio Direct Photo Upload & Gallery Modal */}
      {uploadingEvent && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="max-w-3xl w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-6 my-8">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <span className="px-2.5 py-0.5 rounded text-[10px] font-bold bg-cyan-950 text-cyan-300 border border-cyan-800 uppercase tracking-wider font-mono">
                  {uploadingEvent.public_event_code}
                </span>
                <h3 className="text-xl font-bold text-white mt-1">Upload & Manage Media: {uploadingEvent.title}</h3>
                <p className="text-xs text-slate-400">High-speed Sharp compression generates optimized WebP previews, watermarks, and raw backups.</p>
              </div>
              <button 
                onClick={() => setUploadingEvent(null)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
              >
                ✕
              </button>
            </div>

            {/* Upload Zone */}
            <form onSubmit={handleStudioUpload} className="space-y-4">
              <div className="border-2 border-dashed border-slate-700 hover:border-cyan-500 rounded-2xl p-6 text-center bg-slate-950/60 transition-colors">
                <UploadCloud className="w-10 h-10 text-cyan-400 mx-auto mb-2 animate-pulse" />
                <h4 className="text-sm font-bold text-white">Drag & drop or select photos and videos</h4>
                <p className="text-xs text-slate-400 mt-1">Supports JPG, PNG, WebP, RAW, MP4, MOV</p>
                <input
                  type="file"
                  multiple
                  accept="image/*,video/*"
                  onChange={e => setUploadFiles(e.target.files)}
                  className="mt-4 text-xs text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-cyan-500 file:text-slate-950 hover:file:brightness-110 cursor-pointer"
                />
              </div>

              {uploadFiles && uploadFiles.length > 0 && (
                <div className="p-3 rounded-xl bg-cyan-950/40 border border-cyan-800/60 flex items-center justify-between">
                  <span className="text-xs text-cyan-300 font-semibold">
                    📎 {uploadFiles.length} file(s) queued for fast parallel compression & upload
                  </span>
                  <button
                    type="submit"
                    disabled={isUploading}
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-bold text-xs hover:brightness-110 disabled:opacity-50 transition-all flex items-center gap-2"
                  >
                    {isUploading ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Compressing & Storing...
                      </>
                    ) : (
                      <>
                        <UploadCloud className="w-3.5 h-3.5" /> Start Instant Upload
                      </>
                    )}
                  </button>
                </div>
              )}
            </form>

            {/* Media Assets List */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-cyan-400" />
                  Stored Photos in Gallery ({eventMediaList.length})
                </h4>
                {loadingMedia && <span className="text-xs text-cyan-400 flex items-center gap-1"><RefreshCw className="w-3 h-3 animate-spin" /> Loading photos...</span>}
              </div>

              {eventMediaList.length === 0 && !loadingMedia ? (
                <div className="p-8 rounded-2xl bg-slate-950 border border-slate-800 text-center space-y-2">
                  <Camera className="w-8 h-8 text-slate-600 mx-auto" />
                  <p className="text-xs text-slate-400">No media uploaded to this event gallery yet. Upload photos above!</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-h-72 overflow-y-auto p-1">
                  {eventMediaList.map(m => (
                    <div key={m.id} className="group relative rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
                      {m.thumbnailUrl || m.thumbnail_key ? (
                        <img 
                          src={m.thumbnailUrl || `/api/v1/storage/thumbnails/${m.thumbnail_key}`} 
                          alt={m.original_filename} 
                          loading="lazy"
                          decoding="async"
                          className="w-full h-28 object-cover group-hover:scale-105 transition-transform" 
                          onError={(e) => {
                            const target = e.currentTarget;
                            if (target.src.includes('/storage/thumbnails/')) {
                              target.src = target.src.replace('/storage/thumbnails/', '/api/v1/storage/thumbnails/');
                            } else if (m.previewUrl && target.src !== m.previewUrl) {
                              target.src = m.previewUrl;
                            }
                          }}
                        />
                      ) : (
                        <div className="w-full h-28 bg-slate-800 flex items-center justify-center text-slate-500">
                          <Camera className="w-6 h-6" />
                        </div>
                      )}
                      <div className="p-2 text-[10px] space-y-0.5">
                        <p className="text-slate-200 font-medium truncate" title={m.original_filename}>{m.original_filename}</p>
                        <p className="text-slate-500">{(m.size / (1024 * 1024)).toFixed(2)} MB • {m.type}</p>
                      </div>
                      <button
                        onClick={() => handleDeleteMedia(m.id)}
                        className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-red-950/80 hover:bg-red-900 border border-red-700/60 text-red-300 opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Delete photo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setUploadingEvent(null)}
                className="px-5 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Studio Edit Event Details Modal */}
      {editingEvent && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="max-w-lg w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <span className="px-2.5 py-0.5 rounded text-[10px] font-bold bg-cyan-950 text-cyan-300 border border-cyan-800 uppercase tracking-wider font-mono">
                  {editingEvent.public_event_code}
                </span>
                <h3 className="text-lg font-bold text-white mt-1">Edit Event Gallery Details</h3>
              </div>
              <button 
                onClick={() => setEditingEvent(null)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label className="text-xs text-slate-300 font-semibold">Event Title / Couple Name</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={e => setEditTitle(e.target.value)}
                  className="w-full mt-1 px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-300 font-semibold">Event Date</label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={e => setEditDate(e.target.value)}
                    className="w-full mt-1 px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-300 font-semibold">Hosting Tier</label>
                  <select
                    value={editPkg}
                    onChange={e => setEditPkg(e.target.value)}
                    className="w-full mt-1 px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                  >
                    {packages.map(p => (
                      <option key={p.id} value={p.id}>{p.name} (₹{p.price})</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-300 font-semibold">Venue / Location</label>
                <input
                  type="text"
                  value={editVenue}
                  onChange={e => setEditVenue(e.target.value)}
                  className="w-full mt-1 px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-300 font-semibold">Gallery Status</label>
                  <select
                    value={editStatus}
                    onChange={e => setEditStatus(e.target.value)}
                    className="w-full mt-1 px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500 capitalize"
                  >
                    <option value="published">Published (Live to Customer)</option>
                    <option value="ready">Ready (Uploads Complete)</option>
                    <option value="awaiting_payment">Awaiting Payment</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-300 font-semibold">Master Customer Password</label>
                  <input
                    type="text"
                    placeholder="Leave empty to keep unchanged"
                    value={editPassword}
                    onChange={e => setEditPassword(e.target.value)}
                    className="w-full mt-1 px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-400">
                💡 Changing the status to <strong>Published</strong> allows the customer to log in with their Event Code and password.
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingEvent(null)}
                  className="px-4 py-2 text-xs text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="px-5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold hover:brightness-110 text-xs flex items-center gap-2 disabled:opacity-50"
                >
                  {isSavingEdit ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Saving Changes...
                    </>
                  ) : (
                    'Save Event Changes'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Folder Modal */}
      {showNewFolderModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-sm w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <FolderPlus className="w-5 h-5 text-cyan-400" /> Create New Album / Folder
            </h3>
            <p className="text-xs text-slate-400">Add a custom category to organize photos (e.g. Sangeet, Engagement, Ring Ceremony).</p>
            <form onSubmit={handleCreateCustomFolder} className="space-y-4">
              <div>
                <label className="text-xs text-slate-300 font-semibold">Folder Name</label>
                <input
                  type="text"
                  placeholder="e.g. Sangeet or Engagement"
                  value={newFolderNameInput}
                  onChange={e => setNewFolderNameInput(e.target.value)}
                  className="w-full mt-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                  autoFocus
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewFolderModal(false)}
                  className="px-4 py-2 text-xs text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs hover:brightness-110"
                >
                  Create Folder
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lightbox Fullscreen Preview Modal */}
      {lightboxMedia && (
        <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex items-center justify-center p-4">
          <div className="max-w-4xl w-full bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-white truncate max-w-md">{lightboxMedia.original_filename}</h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Folder: <span className="text-cyan-400 font-semibold">{lightboxMedia.folder_name || 'All'}</span> • {(lightboxMedia.size / (1024 * 1024)).toFixed(2)} MB • {lightboxMedia.type}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`/api/v1/customer/media/${lightboxMedia.id}/original`}
                  download={lightboxMedia.original_filename}
                  className="px-3 py-1.5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold flex items-center gap-1.5 hover:brightness-110"
                >
                  <Download className="w-3.5 h-3.5" /> Download Original
                </a>
                <button
                  onClick={() => setLightboxMedia(null)}
                  className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="p-4 flex-1 flex items-center justify-center bg-black/50 overflow-hidden">
              <img
                src={lightboxMedia.previewUrl || lightboxMedia.thumbnailUrl}
                alt={lightboxMedia.original_filename}
                className="max-h-[65vh] max-w-full object-contain rounded-xl shadow-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------
// 3. CAMERAMAN / UPLOADER PORTAL (SRS 4.4, 5.3)
// -------------------------------------------------------------
function UploaderPortal({ token, user, onLoginSuccess, showToast }: any) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [assignedEvents, setAssignedEvents] = useState<any[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [uploading, setUploading] = useState(false);
  const [filesToUpload, setFilesToUpload] = useState<FileList | null>(null);
  const [uploadHistory, setUploadHistory] = useState<any[]>([]);
  const [uploaderTab, setUploaderTab] = useState<'upload' | 'assigned' | 'history'>('upload');

  const isUploader = user?.role === 'uploader' || user?.role === 'photographer';

  const fetchAssigned = async () => {
    try {
      const res = await fetch('/api/v1/uploader/assigned-events', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setAssignedEvents(data);
        if (data.length > 0 && !selectedEventId) setSelectedEventId(data[0].id);
      }
    } catch (e) {}
  };

  const fetchHistory = async () => {
    try {
      const res = await fetch('/api/v1/uploader/history', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) setUploadHistory(await res.json());
    } catch (e) {}
  };

  useEffect(() => {
    if (token && isUploader) {
      fetchAssigned();
      fetchHistory();
    }
  }, [token, isUploader]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      onLoginSuccess(data.token, data.user);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId || !filesToUpload || filesToUpload.length === 0) {
      showToast('Please choose an event and select media files to upload', 'error');
      return;
    }

    const formData = new FormData();
    for (let i = 0; i < filesToUpload.length; i++) {
      formData.append('files', filesToUpload[i]);
    }

    setUploading(true);
    try {
      const res = await fetch(`/api/v1/events/${selectedEventId}/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      showToast(`Successfully processed & uploaded ${data.uploadedCount} photos/videos!`);
      setFilesToUpload(null);
      fetchAssigned();
      fetchHistory();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setUploading(false);
    }
  };

  if (!isUploader) {
    return (
      <div className="max-w-md mx-auto my-12 p-8 bg-slate-900 border border-slate-800 rounded-3xl shadow-xl space-y-4">
        <h2 className="text-2xl font-bold text-white mb-2">Cameraman / Uploader Login</h2>
        <p className="text-slate-400 text-sm">Restricted access portal for photographers and field uploaders (SRS 4.4).</p>

        <form onSubmit={handleLogin} className="space-y-4 pt-2">
          <div>
            <label className="text-xs text-slate-300 font-medium">Uploader Email</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="name@studio.com"
              className="w-full mt-1 px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
              required
            />
          </div>
          <div>
            <label className="text-xs text-slate-300 font-medium">Password</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full mt-1 px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
              required
            />
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-500 to-indigo-600 text-white font-bold hover:brightness-110 shadow-lg shadow-blue-500/20 text-sm"
          >
            Sign In to Upload Gallery →
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      {/* 1. Header Banner */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900 to-blue-950/60 border border-blue-800/40 shadow-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-blue-950 text-blue-300 border border-blue-800 uppercase tracking-wider">
              Field Cameraman Console
            </span>
            <span className="text-xs text-slate-400">Operator: {user?.name}</span>
          </div>
          <h2 className="text-3xl font-extrabold text-white mt-1.5">Direct Media Ingestion Station</h2>
          <p className="text-sm text-slate-400 mt-0.5">Upload raw photo and video batches directly to assigned events (SRS 4.4). Billing and customer master passwords are withheld.</p>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-4 py-2 rounded-2xl bg-slate-950 border border-slate-800 text-center">
            <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">Assigned Events</span>
            <span className="text-xl font-bold text-cyan-400">{assignedEvents.length}</span>
          </div>
          <div className="px-4 py-2 rounded-2xl bg-slate-950 border border-slate-800 text-center">
            <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">Uploaded By You</span>
            <span className="text-xl font-bold text-emerald-400">{uploadHistory.length}</span>
          </div>
        </div>
      </div>

      {/* 2. Sub Tabs */}
      <div className="flex border-b border-slate-800 gap-3">
        <button
          onClick={() => setUploaderTab('upload')}
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${
            uploaderTab === 'upload' ? 'border-cyan-500 text-cyan-400' : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <UploadCloud className="w-4 h-4" /> Bulk Upload Batch
        </button>
        <button
          onClick={() => setUploaderTab('assigned')}
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${
            uploaderTab === 'assigned' ? 'border-cyan-500 text-cyan-400' : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <Camera className="w-4 h-4" /> Assigned Events ({assignedEvents.length})
        </button>
        <button
          onClick={() => setUploaderTab('history')}
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${
            uploaderTab === 'history' ? 'border-cyan-500 text-cyan-400' : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <CheckCircle2 className="w-4 h-4" /> Uploaded History Log ({uploadHistory.length})
        </button>
      </div>

      {/* TAB 1: BULK UPLOAD CONSOLE */}
      {uploaderTab === 'upload' && (
        <div className="p-8 rounded-3xl bg-slate-900 border border-slate-800 space-y-6">
          <div>
            <label className="text-xs text-slate-300 font-semibold block mb-2">1. Select Target Assigned Event</label>
            <select
              value={selectedEventId}
              onChange={e => setSelectedEventId(e.target.value)}
              className="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-2xl text-sm text-white focus:outline-none focus:border-cyan-500"
            >
              {assignedEvents.map(evt => (
                <option key={evt.id} value={evt.id}>
                  {evt.public_event_code} — {evt.title} ({evt.media_count} media items)
                </option>
              ))}
            </select>
          </div>

          <div className="border-2 border-dashed border-slate-700 hover:border-cyan-500/60 rounded-3xl p-10 text-center transition-colors bg-slate-950/40">
            <UploadCloud className="w-14 h-14 text-cyan-400 mx-auto mb-3" />
            <h4 className="text-lg font-bold text-white">Drag & drop raw photos and videos here</h4>
            <p className="text-xs text-slate-400 mt-1 mb-6 max-w-md mx-auto">
              Original full-res captures are placed in private storage. Sharp asynchronously renders 400px webp thumbnails and 1200px watermarked previews (SRS 5.3).
            </p>
            <input
              type="file"
              multiple
              accept="image/*,video/*"
              onChange={e => setFilesToUpload(e.target.files)}
              className="hidden"
              id="cameramanFilePicker"
            />
            <label
              htmlFor="cameramanFilePicker"
              className="px-6 py-3 rounded-xl bg-slate-800 border border-slate-600 text-xs font-bold text-white cursor-pointer hover:bg-slate-700 transition-colors shadow-md inline-block"
            >
              Select Batch Files ({filesToUpload ? filesToUpload.length : 0} chosen)
            </label>
          </div>

          {filesToUpload && filesToUpload.length > 0 && (
            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Selected For Upload:</span>
              <div className="max-h-40 overflow-y-auto space-y-1 text-xs">
                {Array.from(filesToUpload).map((f, idx) => (
                  <div key={idx} className="flex justify-between text-slate-300 py-0.5">
                    <span className="truncate max-w-sm">{f.name}</span>
                    <span className="text-slate-500 font-mono">{(f.size / (1024 * 1024)).toFixed(2)} MB</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            onClick={handleUploadSubmit}
            disabled={uploading || !filesToUpload || filesToUpload.length === 0}
            className="w-full py-3.5 rounded-2xl bg-cyan-500 text-slate-950 font-black hover:brightness-110 shadow-lg shadow-cyan-500/25 disabled:opacity-50 transition-all flex items-center justify-center gap-2 text-sm"
          >
            {uploading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" /> Ingesting & Generating Watermarked Previews...
              </>
            ) : (
              'Start Batch Upload to Private Event S3'
            )}
          </button>
        </div>
      )}

      {/* TAB 2: ASSIGNED EVENTS */}
      {uploaderTab === 'assigned' && (
        <div className="grid md:grid-cols-2 gap-4">
          {assignedEvents.map(evt => (
            <div key={evt.id} className="p-5 rounded-3xl bg-slate-900 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="px-3 py-1 rounded-lg bg-cyan-950 border border-cyan-800 text-cyan-300 font-mono text-xs font-bold">
                  {evt.public_event_code}
                </span>
                <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-950 text-emerald-300 border border-emerald-800">
                  {evt.status}
                </span>
              </div>
              <h4 className="text-lg font-bold text-white">{evt.title}</h4>
              <p className="text-xs text-slate-400">📍 {evt.venue || 'Jaipur'} • 📅 {evt.event_date}</p>
              <div className="flex justify-between items-center pt-2 border-t border-slate-800 text-xs">
                <span className="text-slate-400">Studio: {evt.studio_name || 'Studio Owner'}</span>
                <span className="text-cyan-400 font-bold">{evt.media_count} items uploaded</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: UPLOAD HISTORY */}
      {uploaderTab === 'history' && (
        <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
          <h3 className="text-lg font-bold text-white">Your Upload Activity Log</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-950 text-slate-400 uppercase font-semibold">
                <tr>
                  <th className="p-3">File Name</th>
                  <th className="p-3">Event</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Size</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Upload Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {uploadHistory.length > 0 ? (
                  uploadHistory.map(h => (
                    <tr key={h.id} className="hover:bg-slate-950/40">
                      <td className="p-3 font-medium text-white">{h.original_filename}</td>
                      <td className="p-3 font-mono text-cyan-400">{h.public_event_code}</td>
                      <td className="p-3 uppercase text-[10px]">{h.type}</td>
                      <td className="p-3 font-mono">{(h.size / (1024 * 1024)).toFixed(2)} MB</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-800">
                          {h.processing_status}
                        </span>
                      </td>
                      <td className="p-3 text-slate-500">{new Date(h.created_at).toLocaleString()}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-500">No media uploaded yet during this session.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------
// 4. CUSTOMER PORTAL (SRS 4.5, 5.4, 6.2)
// -------------------------------------------------------------
function CustomerPortal({ token, currentUser, showToast }: any) {
  const [eventCode, setEventCode] = useState('');
  const [password, setPassword] = useState('');
  const [session, setSession] = useState<any>(() => {
    if (currentUser?.role === 'customer' && currentUser?.event && (token || localStorage.getItem('pixnex_token'))) {
      return { token: token || localStorage.getItem('pixnex_token'), event: currentUser.event };
    }
    return null;
  });
  const [media, setMedia] = useState<any[]>([]);
  const [shares, setShares] = useState<any[]>([]);
  const [activity, setActivity] = useState<any>(null);

  // Auto-sync session when user logs in via top nav modal
  useEffect(() => {
    if (currentUser?.role === 'customer' && currentUser?.event) {
      const activeTok = token || localStorage.getItem('pixnex_token');
      if (activeTok) {
        setSession({ token: activeTok, event: currentUser.event });
      }
    }
  }, [currentUser, token]);

  useEffect(() => {
    if (session?.event?.id && session?.token) {
      loadEventGallery(session.event.id);
      loadGuestShares(session.event.id, session.token);
      loadActivity(session.event.id, session.token);
    }
  }, [session?.event?.id, session?.token]);

  // Filter & Search state
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedPhotoModal, setSelectedPhotoModal] = useState<any>(null);

  // Generate Guest Share State (SRS 4.5)
  const [shareTitle, setShareTitle] = useState('Family & Relatives Guest Code');
  const [canViewPhotos, setCanViewPhotos] = useState(true);
  const [canViewVideos, setCanViewVideos] = useState(true);
  const [canDownload, setCanDownload] = useState(true);
  const [expiresInDays, setExpiresInDays] = useState(30);
  const [createdShare, setCreatedShare] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'gallery' | 'shares' | 'activity'>('gallery');

  const handleCustomerLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    try {
      let code = eventCode.trim().toUpperCase();
      if (/^\d{6}$/.test(code)) code = `PX-${code}`;
      const res = await fetch('/api/v1/customer/event-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventCode: code, password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setSession(data);
      showToast(`Welcome! Viewing "${data.event.title}"`);
      loadEventGallery(data.event.id);
      loadGuestShares(data.event.id, data.token);
      loadActivity(data.event.id, data.token);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const loadEventGallery = async (eventId: string) => {
    try {
      const res = await fetch(`/api/v1/events/${eventId}/media`);
      if (res.ok) setMedia(await res.json());
    } catch (e) {}
  };

  const loadGuestShares = async (eventId: string, token: string) => {
    try {
      const res = await fetch(`/api/v1/events/${eventId}/guest-shares`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) setShares(await res.json());
    } catch (e) {}
  };

  const loadActivity = async (eventId: string, token: string) => {
    try {
      const res = await fetch(`/api/v1/customer/events/${eventId}/activity`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) setActivity(await res.json());
    } catch (e) {}
  };

  const handleCreateGuestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`/api/v1/events/${session.event.id}/guest-shares`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`
        },
        body: JSON.stringify({
          title: shareTitle,
          canViewPhotos,
          canViewVideos,
          canDownload,
          expiresInDays
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      
      setCreatedShare(data);
      showToast('Guest share code & QR generated!');
      loadGuestShares(session.event.id, session.token);
      loadActivity(session.event.id, session.token);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleRevokeShare = async (shareId: string) => {
    try {
      const res = await fetch(`/api/v1/guest-shares/${shareId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${session.token}` }
      });
      if (!res.ok) throw new Error('Failed to revoke access');
      showToast('Guest code revoked immediately.');
      loadGuestShares(session.event.id, session.token);
      loadActivity(session.event.id, session.token);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  // Filter media based on search & category
  const filteredMedia = media.filter(item => {
    const matchesSearch = item.original_filename.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;
    if (selectedCategory === 'all') return true;
    if (selectedCategory === 'photos') return item.type === 'photo';
    if (selectedCategory === 'videos') return item.type === 'video';
    return item.original_filename.toLowerCase().includes(selectedCategory.toLowerCase());
  });

  if (!session) {
    return (
      <div className="max-w-md mx-auto my-12 p-8 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl space-y-4">
        <h2 className="text-2xl font-bold text-white mb-2">Customer Event Login</h2>
        <p className="text-slate-400 text-sm">Enter your private event code to access your family's event gallery.</p>

        <form onSubmit={handleCustomerLogin} className="space-y-4 pt-2">
          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs text-slate-300 font-medium">Public Event Code</label>
              <button
                type="button"
                onClick={() => { setEventCode('PX-829104'); setPassword('happywedding123'); }}
                className="text-[11px] text-cyan-400 hover:text-cyan-300 font-semibold underline"
              >
                Use Demo Code
              </button>
            </div>
            <input
              type="text"
              placeholder="e.g. PX-829104 (or just 829104)"
              value={eventCode}
              onChange={e => setEventCode(e.target.value)}
              className="w-full mt-1 px-4 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white uppercase font-mono"
              required
            />
          </div>
          <div>
            <label className="text-xs text-slate-300 font-medium">Master Event Password</label>
            <input
              type="password"
              placeholder="••••••••••••"
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="w-full mt-1 px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-purple-500"
              required
            />
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-purple-600 text-white font-bold hover:brightness-110 flex items-center justify-center gap-2 shadow-lg shadow-purple-500/20 text-sm"
          >
            Access Event Gallery →
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
      {/* 1. Header Hero Banner with Master Credentials & Quick Actions (SRS 4.5) */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950 border border-cyan-800/40 shadow-2xl flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-3">
            <span className="px-3 py-1 rounded-lg bg-cyan-500/20 text-cyan-300 font-mono text-xs font-bold border border-cyan-500/30">
              {session.event.publicCode}
            </span>
            <span className="px-2.5 py-0.5 rounded text-[11px] font-semibold bg-emerald-950 text-emerald-400 border border-emerald-800">
              Master Access Active
            </span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-white mt-2 tracking-tight">{session.event.title}</h2>
          <p className="text-sm text-slate-400 mt-1 flex items-center gap-2">
            <span>📍 {session.event.venue || 'Jaipur'}</span>
            <span>•</span>
            <span>📅 {session.event.eventDate}</span>
          </p>
        </div>

        {/* Master Stats */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="px-4 py-2.5 rounded-2xl bg-slate-950/80 border border-slate-800 text-center">
            <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">Total Media</span>
            <span className="text-xl font-bold text-cyan-400">{media.length}</span>
          </div>
          <div className="px-4 py-2.5 rounded-2xl bg-slate-950/80 border border-slate-800 text-center">
            <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">Active Invites</span>
            <span className="text-xl font-bold text-emerald-400">{activity?.activeShares ?? shares.length}</span>
          </div>
          <div className="px-4 py-2.5 rounded-2xl bg-slate-950/80 border border-slate-800 text-center">
            <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">Guest Downloads</span>
            <span className="text-xl font-bold text-amber-400">{activity?.totalDownloads || 0}</span>
          </div>
          <button 
            onClick={() => setSession(null)}
            className="px-3 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs hover:bg-slate-700"
          >
            Switch Event
          </button>
        </div>
      </div>

      {/* Navigation Sub-Tabs (SRS 4.5: Gallery, Guest Sharing, Download Activity) */}
      <div className="flex border-b border-slate-800 gap-2">
        <button
          onClick={() => setActiveTab('gallery')}
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'gallery'
              ? 'border-cyan-500 text-cyan-400'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <Camera className="w-4 h-4" /> Gallery & Categories ({media.length})
        </button>
        <button
          onClick={() => setActiveTab('shares')}
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'shares'
              ? 'border-cyan-500 text-cyan-400'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <QrCode className="w-4 h-4" /> Guest Sharing & QR Codes ({shares.length})
        </button>
        <button
          onClick={() => setActiveTab('activity')}
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'activity'
              ? 'border-cyan-500 text-cyan-400'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <CreditCard className="w-4 h-4" /> Guest Download Log ({activity?.totalDownloads || 0})
        </button>
      </div>

      {/* TAB 1: GALLERY & CATEGORY BROWSING (SRS 4.5) */}
      {activeTab === 'gallery' && (
        <div className="space-y-6">
          {/* Controls & Filter Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-2xl bg-slate-900 border border-slate-800">
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              {['all', 'Haldi', 'Mehndi', 'Sangeet', 'Wedding', 'Reception', 'photos', 'videos'].map(cat => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all ${
                    selectedCategory === cat
                      ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                      : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="w-full sm:w-64">
              <input
                type="text"
                placeholder="Search ceremony or photo..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          {/* Photo Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
            {filteredMedia.map(m => (
              <div 
                key={m.id} 
                className="group relative rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 hover:border-cyan-500/60 transition-all shadow-md cursor-pointer"
                onClick={() => setSelectedPhotoModal(m)}
              >
                <img
                  src={m.thumbnailUrl || m.previewUrl || (m.thumbnail_key ? `/api/v1/storage/thumbnails/${m.thumbnail_key}` : '')}
                  alt={m.original_filename}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-40 sm:h-52 object-cover group-hover:scale-105 transition-transform duration-300"
                  onError={(e) => {
                    const target = e.currentTarget;
                    if (target.src.includes('/storage/thumbnails/')) {
                      target.src = target.src.replace('/storage/thumbnails/', '/api/v1/storage/thumbnails/');
                    } else if (m.previewUrl && target.src !== m.previewUrl) {
                      target.src = m.previewUrl;
                    }
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-90 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-3">
                  <span className="text-white text-xs font-semibold truncate">{m.original_filename}</span>
                  <div className="flex items-center justify-between mt-1 text-[11px] text-slate-400">
                    <span className="capitalize">{m.type}</span>
                    <span className="text-cyan-400 font-semibold flex items-center gap-1">
                      <Eye className="w-3.5 h-3.5" /> Preview High-Res
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Customer Full-Resolution Lightbox Modal (Customer has free master downloads) */}
          {selectedPhotoModal && (
            <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
              <div className="max-w-3xl w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-bold text-white">{selectedPhotoModal.original_filename}</h3>
                    <p className="text-xs text-slate-400">Master Access: Customer can download originals freely without paying ₹3</p>
                  </div>
                  <button onClick={() => setSelectedPhotoModal(null)} className="text-slate-400 hover:text-white text-sm font-semibold">✕ Close</button>
                </div>

                <div className="rounded-xl overflow-hidden bg-black flex items-center justify-center max-h-[500px]">
                  <img
                    src={selectedPhotoModal.previewUrl}
                    alt={selectedPhotoModal.original_filename}
                    className="max-h-[500px] w-auto object-contain"
                  />
                </div>

                <div className="flex items-center justify-between p-4 bg-slate-950 rounded-xl border border-slate-800">
                  <span className="text-xs text-slate-400">Original Resolution: {selectedPhotoModal.width || 1920}x{selectedPhotoModal.height || 1280}</span>
                  <a
                    href={`/api/v1/customer/media/${selectedPhotoModal.id}/original`}
                    download
                    className="px-5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold hover:brightness-110 flex items-center gap-2 text-sm"
                  >
                    <Download className="w-4 h-4" /> Download Original (Free Master)
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: GUEST SHARING & ADVANCED PERMISSION CONTROL (SRS 4.5, 5.4, 6.2) */}
      {activeTab === 'shares' && (
        <div className="space-y-6">
          <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <QrCode className="w-5 h-5 text-cyan-400" /> Create New Guest Invitation
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Generate high-entropy guest links or QR codes. Set permissions and expiry without ever sharing your master event password.
              </p>
            </div>

            <form onSubmit={handleCreateGuestCode} className="space-y-4 pt-2">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate-300 font-medium">Invitation Title / Target Group</label>
                  <input
                    type="text"
                    value={shareTitle}
                    onChange={e => setShareTitle(e.target.value)}
                    placeholder="e.g. Groom's Extended Relatives"
                    className="w-full mt-1 px-4 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-300 font-medium">Link Expiration (Days)</label>
                  <select
                    value={expiresInDays}
                    onChange={e => setExpiresInDays(Number(e.target.value))}
                    className="w-full mt-1 px-4 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                  >
                    <option value={7}>7 Days</option>
                    <option value={30}>30 Days</option>
                    <option value={90}>90 Days</option>
                    <option value={365}>1 Year</option>
                  </select>
                </div>
              </div>

              {/* Granular Permission Toggles (SRS 4.5) */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 grid sm:grid-cols-3 gap-4 text-xs">
                <label className="flex items-center gap-2 cursor-pointer text-slate-300">
                  <input
                    type="checkbox"
                    checked={canViewPhotos}
                    onChange={e => setCanViewPhotos(e.target.checked)}
                    className="rounded border-slate-700 text-cyan-500 focus:ring-0"
                  />
                  <span>Allow Viewing Photos</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-slate-300">
                  <input
                    type="checkbox"
                    checked={canViewVideos}
                    onChange={e => setCanViewVideos(e.target.checked)}
                    className="rounded border-slate-700 text-cyan-500 focus:ring-0"
                  />
                  <span>Allow Streaming Videos</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-slate-300">
                  <input
                    type="checkbox"
                    checked={canDownload}
                    onChange={e => setCanDownload(e.target.checked)}
                    className="rounded border-slate-700 text-cyan-500 focus:ring-0"
                  />
                  <span>Allow ₹3 Downloads</span>
                </label>
              </div>

              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-bold hover:brightness-110 shadow-lg shadow-cyan-500/20 text-sm flex items-center gap-2"
              >
                + Generate Scannable QR & Guest Token
              </button>
            </form>

            {/* Generated QR Card */}
            {createdShare && (
              <div className="mt-4 p-5 rounded-2xl bg-cyan-950/40 border border-cyan-800/60 flex flex-col sm:flex-row items-center gap-5">
                <img src={createdShare.qrCodeDataUrl} alt="Guest QR" className="w-36 h-36 rounded-xl bg-white p-2 shadow-lg" />
                <div className="space-y-1.5 text-xs">
                  <span className="text-emerald-400 font-bold uppercase tracking-wider text-[11px]">Ready to Share</span>
                  <p className="font-mono text-cyan-200 text-sm font-bold break-all">{createdShare.token}</p>
                  <p className="text-slate-300">Guests can scan this QR code directly with any smartphone camera to open the gallery.</p>
                  <p className="text-slate-500">Security Rule BR-04: Master password is completely withheld.</p>
                </div>
              </div>
            )}
          </div>

          {/* Active Invitations List */}
          <div className="space-y-3">
            <h4 className="text-sm font-bold text-white uppercase tracking-wider">Active Guest Links & Codes ({shares.length})</h4>
            <div className="grid md:grid-cols-2 gap-4">
              {shares.map(sh => (
                <div key={sh.id} className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white text-sm">{sh.title}</span>
                    {sh.revoked_at ? (
                      <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-950 text-rose-400 border border-rose-800">
                        Revoked
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-950 text-emerald-400 border border-emerald-800">
                        Active
                      </span>
                    )}
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-950 font-mono text-xs text-cyan-400 break-all border border-slate-800">
                    {sh.token}
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                    <span>Permissions: Photos {sh.can_view_photos ? '✓' : '✗'} • DL {sh.can_download ? '✓' : '✗'}</span>
                    {!sh.revoked_at && (
                      <button
                        onClick={() => handleRevokeShare(sh.id)}
                        className="px-3 py-1 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-300 hover:bg-rose-900/60 font-semibold transition-colors"
                      >
                        Revoke Access
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: GUEST DOWNLOAD AUDIT & ACTIVITY (SRS 4.5, 5.6) */}
      {activeTab === 'activity' && (
        <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-amber-400" /> Relative Download History
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Audit log of guests who purchased ₹3 photo downloads from this gallery.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-950 text-slate-400 uppercase font-semibold">
                <tr>
                  <th className="p-3">Transaction ID</th>
                  <th className="p-3">Purchased Photo</th>
                  <th className="p-3">Amount</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {activity?.recentGuestDownloads && activity.recentGuestDownloads.length > 0 ? (
                  activity.recentGuestDownloads.map((tx: any) => (
                    <tr key={tx.id} className="hover:bg-slate-950/40">
                      <td className="p-3 font-mono text-cyan-400">{tx.id}</td>
                      <td className="p-3 font-medium text-white">{tx.original_filename}</td>
                      <td className="p-3 font-bold text-emerald-400">₹{tx.amount}.00</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded bg-emerald-950 border border-emerald-800 text-emerald-300 font-semibold">
                          Paid & Delivered
                        </span>
                      </td>
                      <td className="p-3 text-slate-400">{new Date(tx.created_at).toLocaleString()}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-slate-500">
                      No guest photo downloads recorded yet. When relatives purchase ₹3 downloads, they appear here.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------
// 5. GUEST GALLERY & ₹3 CHECKOUT (SRS 4.6, 5.5, 6.3)
// -------------------------------------------------------------
function GuestPortal({ showToast }: any) {
  const [tokenInput, setTokenInput] = useState('');
  const [guestData, setGuestData] = useState<any>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<any>(null);
  const [purchasing, setPurchasing] = useState(false);
  const [purchasedPhotos, setPurchasedPhotos] = useState<string[]>([]);
  const [guestCategory, setGuestCategory] = useState<string>('all');
  const [guestSearch, setGuestSearch] = useState<string>('');
  const [showPaymentModal, setShowPaymentModal] = useState<any>(null);

  const handleValidateToken = async (token: string) => {
    try {
      const res = await fetch(`/api/v1/guest/access/${token.trim()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setGuestData(data);
      showToast('Guest invitation verified! Welcome to the family gallery.');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handlePaymentSuccess = (downloadUrl: string) => {
    confetti({ particleCount: 150, spread: 80, origin: { y: 0.6 } });
    showToast(`Payment verified! Downloading full-resolution original...`);
    if (showPaymentModal) {
      setPurchasedPhotos(prev => [...prev, showPaymentModal.id]);
    }
    setShowPaymentModal(null);
    setSelectedPhoto(null);
    window.open(downloadUrl, '_blank');
  };

  const filteredItems = (guestData?.items || []).filter((item: any) => {
    const matchesSearch = item.name.toLowerCase().includes(guestSearch.toLowerCase());
    if (!matchesSearch) return false;
    if (guestCategory === 'all') return true;
    if (guestCategory === 'photos') return item.type === 'photo';
    if (guestCategory === 'videos') return item.type === 'video';
    return item.name.toLowerCase().includes(guestCategory.toLowerCase());
  });

  if (!guestData) {
    return (
      <div className="max-w-md mx-auto my-12 p-8 bg-slate-900 border border-slate-800 rounded-3xl shadow-xl space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400">
          <QrCode className="w-6 h-6" />
        </div>
        <h2 className="text-2xl font-bold text-white">Relative & Guest Access</h2>
        <p className="text-slate-400 text-sm">
          Enter the guest code or scan the QR code shared by the host to preview moments and download photos for ₹3 (SRS 4.6).
        </p>

        <form onSubmit={e => { e.preventDefault(); handleValidateToken(tokenInput); }} className="space-y-4 pt-2">
          <div>
            <label className="text-xs text-slate-300 font-medium">Guest Code / Token</label>
            <input
              type="text"
              placeholder="e.g. pxg_wedding_guest_sample"
              value={tokenInput}
              onChange={e => setTokenInput(e.target.value)}
              className="w-full mt-1 px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white font-mono"
              required
            />
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-cyan-500 text-slate-950 font-bold hover:brightness-110 flex items-center justify-center gap-2"
          >
            Enter Event Gallery →
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
      {/* 1. Guest Event Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-6 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl">
        <div>
          <span className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-emerald-950 border border-emerald-800 text-emerald-300 uppercase tracking-wider">
            Verified Guest Invitation
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white mt-1.5">{guestData.event.title}</h2>
          <p className="text-xs text-slate-400 mt-0.5">📍 {guestData.event.venue} • 📅 {guestData.event.eventDate}</p>
        </div>
        
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-cyan-950/40 border border-cyan-800/40 text-xs text-cyan-300 text-right">
            <span className="text-[10px] text-slate-400 uppercase block font-semibold">Pay-per-Download</span>
            <strong>₹3 per original photo</strong>
          </div>
          <button
            onClick={() => setGuestData(null)}
            className="px-3 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs hover:bg-slate-700"
          >
            Exit Gallery
          </button>
        </div>
      </div>

      {/* 2. Filter and Search Bar for Guest */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-2xl bg-slate-900 border border-slate-800">
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {['all', 'Haldi', 'Mehndi', 'Sangeet', 'Wedding', 'photos'].map(cat => (
            <button
              key={cat}
              onClick={() => setGuestCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all ${
                guestCategory === cat
                  ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                  : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <input
          type="text"
          placeholder="Filter photos..."
          value={guestSearch}
          onChange={e => setGuestSearch(e.target.value)}
          className="w-full sm:w-64 px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
        />
      </div>

      {/* 3. Guest Photo Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
        {filteredItems.map((item: any) => {
          const isPurchased = purchasedPhotos.includes(item.id);
          return (
            <div
              key={item.id}
              onClick={() => setSelectedPhoto(item)}
              className="group cursor-pointer rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 hover:border-cyan-500/60 transition-all shadow-md relative"
            >
              <img
                src={item.thumbnailUrl || (item.thumbnail_key ? `/api/v1/storage/thumbnails/${item.thumbnail_key}` : '')}
                alt={item.name}
                loading="lazy"
                decoding="async"
                className="w-full h-40 sm:h-52 object-cover group-hover:scale-105 transition-transform duration-300"
                onError={(e) => {
                  const target = e.currentTarget;
                  if (target.src.includes('/storage/thumbnails/')) {
                    target.src = target.src.replace('/storage/thumbnails/', '/api/v1/storage/thumbnails/');
                  } else if (item.previewUrl && target.src !== item.previewUrl) {
                    target.src = item.previewUrl;
                  }
                }}
              />
              <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/90 via-black/50 to-transparent flex items-center justify-between text-xs">
                <span className="text-white truncate max-w-[130px] font-medium">{item.name}</span>
                {isPurchased ? (
                  <span className="px-2 py-0.5 rounded bg-emerald-500 text-slate-950 font-bold text-[10px]">
                    Unlocked
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded bg-cyan-500 text-slate-950 font-bold text-[11px]">
                    ₹3
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* 4. Watermarked Preview & ₹3 Checkout Modal (SRS 4.6, 6.3) */}
      {selectedPhoto && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="max-w-2xl w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white">{selectedPhoto.name}</h3>
                <span className="text-xs text-slate-400">Preview with protective watermark (SRS 4.6)</span>
              </div>
              <button onClick={() => setSelectedPhoto(null)} className="text-slate-400 hover:text-white text-sm font-semibold">✕ Close</button>
            </div>

            {/* Watermarked Preview Image (SRS 4.6, BR-08) */}
            <div className="rounded-2xl overflow-hidden border border-slate-800 bg-black flex items-center justify-center max-h-[460px]">
              <img
                src={selectedPhoto.previewUrl}
                alt={selectedPhoto.name}
                className="max-h-[460px] w-auto object-contain"
              />
            </div>

            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-xs text-slate-400 block">High-Resolution Original RAW File</span>
                <span className="text-lg font-black text-white">Price: ₹{selectedPhoto.downloadPrice || 3.00}</span>
              </div>
              <button
                onClick={() => setShowPaymentModal(selectedPhoto)}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-slate-950 font-black hover:brightness-110 shadow-lg shadow-emerald-500/20 flex items-center gap-2 text-sm"
              >
                <CreditCard className="w-4 h-4" /> Pay ₹3 & Instant Download
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Real-world Instant UPI Payment Modal */}
      {showPaymentModal && (
        <PaymentModal
          photo={showPaymentModal}
          eventTitle={guestData.event.title}
          onClose={() => setShowPaymentModal(null)}
          onSuccess={handlePaymentSuccess}
        />
      )}
    </div>
  );
}

// -------------------------------------------------------------
// 6. ADMIN PORTAL (SRS 4.2, 5.8)
// -------------------------------------------------------------
function AdminPortal({ token, user, onLoginSuccess, showToast }: any) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [dashboard, setDashboard] = useState<any>(null);
  const [adminTab, setAdminTab] = useState<'overview' | 'events' | 'users' | 'packages' | 'transactions' | 'audit'>('overview');

  // Search & Filters
  const [userSearch, setUserSearch] = useState('');
  const [eventSearch, setEventSearch] = useState('');

  const isAdmin = user?.role === 'admin';

  const fetchDashboard = async () => {
    try {
      const res = await fetch('/api/v1/admin/dashboard', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) setDashboard(await res.json());
    } catch (e) {}
  };

  useEffect(() => {
    if (token && isAdmin) {
      fetchDashboard();
    }
  }, [token, isAdmin]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      onLoginSuccess(data.token, data.user);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleUpdateEventStatus = async (eventId: string, newStatus: string) => {
    try {
      const res = await fetch(`/api/v1/admin/events/${eventId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ status: newStatus })
      });
      if (!res.ok) throw new Error('Failed to update event status');
      showToast(`Event status updated to ${newStatus}`);
      fetchDashboard();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleToggleUserStatus = async (userId: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'active' ? 'suspended' : 'active';
    try {
      const res = await fetch(`/api/v1/admin/users/${userId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ status: nextStatus })
      });
      if (!res.ok) throw new Error('Failed to update user status');
      showToast(`User status set to ${nextStatus}`);
      fetchDashboard();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto my-12 p-8 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl space-y-4">
        <h2 className="text-2xl font-bold text-white mb-2">Platform Admin Sign-In</h2>
        <p className="text-slate-400 text-sm">Platform administration and financial analytics dashboard.</p>

        <form onSubmit={handleLogin} className="space-y-4 pt-2">
          <div>
            <label className="text-xs text-slate-300 font-medium">Admin Email</label>
            <input
              type="email"
              placeholder="admin@domain.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="w-full mt-1 px-4 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-rose-500"
              required
            />
          </div>
          <div>
            <label className="text-xs text-slate-300 font-medium">Password</label>
            <input
              type="password"
              placeholder="••••••••••••"
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="w-full mt-1 px-4 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-rose-500"
              required
            />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg bg-rose-600 text-white font-bold hover:brightness-110 shadow-lg shadow-rose-600/20 text-sm">
            Sign In as Operator
          </button>
        </form>
      </div>
    );
  }

  const filteredUsers = (dashboard?.users || []).filter((u: any) =>
    u.name?.toLowerCase().includes(userSearch.toLowerCase()) ||
    u.email?.toLowerCase().includes(userSearch.toLowerCase()) ||
    u.role?.toLowerCase().includes(userSearch.toLowerCase())
  );

  const filteredEvents = (dashboard?.events || []).filter((e: any) =>
    e.title?.toLowerCase().includes(eventSearch.toLowerCase()) ||
    e.public_event_code?.toLowerCase().includes(eventSearch.toLowerCase()) ||
    e.photographer_name?.toLowerCase().includes(eventSearch.toLowerCase())
  );

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
      {/* 1. Admin Header & Top Control Bar (SRS 4.2) */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900 to-rose-950/60 border border-rose-800/40 shadow-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-rose-950 text-rose-300 border border-rose-800 uppercase tracking-wider">
              Operator Root Control
            </span>
            <span className="text-xs text-slate-400">Admin: {user?.name}</span>
          </div>
          <h2 className="text-3xl font-extrabold text-white mt-1.5">Platform Administration Center</h2>
          <p className="text-sm text-slate-400 mt-0.5">Global user management, package pricing, storage monitoring, and financial reconciliation (SRS 4.2).</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchDashboard}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh Data
          </button>
        </div>
      </div>

      {/* 2. Platform KPI Overview Cards */}
      {dashboard && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 space-y-1">
            <span className="text-xs text-slate-400 font-medium">Total Registered Users</span>
            <div className="text-2xl font-black text-white">{dashboard.stats.users}</div>
            <span className="text-[11px] text-slate-500">Studios, Cameramen, Clients</span>
          </div>

          <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 space-y-1">
            <span className="text-xs text-slate-400 font-medium">Total Event Galleries</span>
            <div className="text-2xl font-black text-white">{dashboard.stats.events}</div>
            <span className="text-[11px] text-emerald-400 font-semibold">Active & Published</span>
          </div>

          <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 space-y-1">
            <span className="text-xs text-slate-400 font-medium">Private S3 Storage</span>
            <div className="text-2xl font-black text-cyan-400">{dashboard.stats.photosUploaded} items</div>
            <span className="text-[11px] text-slate-400 font-mono">{dashboard.stats.totalStorageGB} GB Consumed</span>
          </div>

          <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 space-y-1">
            <span className="text-xs text-slate-400 font-medium">₹3 Downloads Revenue</span>
            <div className="text-2xl font-black text-emerald-400">₹{dashboard.stats.downloadRevenueINR}</div>
            <span className="text-[11px] text-slate-500">{dashboard.stats.paidPhotoDownloads} paid guest downloads</span>
          </div>
        </div>
      )}

      {/* 3. Admin Module Navigation Tabs (SRS 4.2) */}
      <div className="flex border-b border-slate-800 gap-3 overflow-x-auto pb-1">
        {[
          { id: 'overview', label: 'Overview & Reports' },
          { id: 'events', label: `Events Management (${dashboard?.events?.length || 0})` },
          { id: 'users', label: `Users & Studios (${dashboard?.users?.length || 0})` },
          { id: 'packages', label: 'Packages & Pricing' },
          { id: 'transactions', label: `Transactions (${dashboard?.transactions?.length || 0})` },
          { id: 'audit', label: 'Security Audit Log' }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setAdminTab(tab.id as any)}
            className={`pb-3 px-4 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap transition-all ${
              adminTab === tab.id
                ? 'border-rose-500 text-rose-400'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW & REPORTS */}
      {adminTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid md:grid-cols-2 gap-6">
            {/* Storage Quota & Capacity Health (SRS 4.2) */}
            <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <UploadCloud className="w-5 h-5 text-cyan-400" /> Storage & Infrastructure Health
              </h3>
              <p className="text-xs text-slate-400">Private S3 bucket storage usage and CDN delivery status.</p>
              
              <div className="space-y-3 pt-2 text-xs">
                <div>
                  <div className="flex justify-between text-slate-300 font-medium mb-1">
                    <span>Cloud Storage Quota (100 GB Allocated)</span>
                    <span className="text-cyan-400 font-bold">{dashboard?.stats?.totalStorageGB || 0} GB</span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-950 overflow-hidden">
                    <div className="h-full bg-cyan-500 rounded-full" style={{ width: `${Math.min(100, Math.max(5, (dashboard?.stats?.totalStorageGB || 0) * 5))}%` }}></div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                    <span className="text-slate-500 block">Thumbnail CDN Cache</span>
                    <span className="text-emerald-400 font-bold">100% Operational</span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                    <span className="text-slate-500 block">Processing Queue</span>
                    <span className="text-white font-bold">0 Pending Jobs</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Revenue Split & Financial Overview */}
            <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-emerald-400" /> Platform Financial Reconciliation
              </h3>
              <p className="text-xs text-slate-400">Total gross income across event hosting packages and ₹3 photo downloads.</p>

              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Studio Hosting Package Fees:</span>
                  <span className="text-white font-bold">₹{dashboard?.stats?.packageRevenueINR || 0}.00</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Guest Pay-per-Download Gross (₹3 ea):</span>
                  <span className="text-emerald-400 font-bold">₹{dashboard?.stats?.downloadRevenueINR || 0}.00</span>
                </div>
                <div className="border-t border-slate-800 pt-2 flex justify-between text-sm">
                  <span className="text-slate-200 font-bold">Total Platform Gross:</span>
                  <span className="text-cyan-400 font-black">
                    ₹{(dashboard?.stats?.packageRevenueINR || 0) + (dashboard?.stats?.downloadRevenueINR || 0)}.00
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EVENTS MANAGEMENT (SRS 4.2) */}
      {adminTab === 'events' && (
        <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-white">Event Gallery Administration</h3>
              <p className="text-xs text-slate-400">Search, monitor, suspend, or reactivate any event on the platform.</p>
            </div>
            <input
              type="text"
              placeholder="Search by code, title, or studio..."
              value={eventSearch}
              onChange={e => setEventSearch(e.target.value)}
              className="px-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 w-full sm:w-72"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-950 text-slate-400 uppercase font-semibold">
                <tr>
                  <th className="p-3">Event Code</th>
                  <th className="p-3">Title & Venue</th>
                  <th className="p-3">Studio Owner</th>
                  <th className="p-3">Media</th>
                  <th className="p-3">Package</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Moderation Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {filteredEvents.map((evt: any) => (
                  <tr key={evt.id} className="hover:bg-slate-950/40">
                    <td className="p-3 font-mono font-bold text-cyan-400">{evt.public_event_code}</td>
                    <td className="p-3">
                      <span className="font-semibold text-white block">{evt.title}</span>
                      <span className="text-[11px] text-slate-500">{evt.venue || 'No venue'} • {evt.event_date}</span>
                    </td>
                    <td className="p-3 font-medium text-slate-200">{evt.photographer_name}</td>
                    <td className="p-3 font-semibold text-cyan-300">{evt.media_count} items</td>
                    <td className="p-3">{evt.package_name || 'Standard'}</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${
                        evt.status === 'published' ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' :
                        evt.status === 'suspended' ? 'bg-rose-950 text-rose-300 border border-rose-800' :
                        'bg-slate-800 text-slate-300'
                      }`}>
                        {evt.status}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      {evt.status === 'suspended' ? (
                        <button
                          onClick={() => handleUpdateEventStatus(evt.id, 'published')}
                          className="px-3 py-1 rounded-lg bg-emerald-950 border border-emerald-800 text-emerald-300 hover:bg-emerald-900 font-semibold"
                        >
                          Reactivate
                        </button>
                      ) : (
                        <button
                          onClick={() => handleUpdateEventStatus(evt.id, 'suspended')}
                          className="px-3 py-1 rounded-lg bg-rose-950 border border-rose-800 text-rose-300 hover:bg-rose-900 font-semibold"
                        >
                          Suspend
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: USER MANAGEMENT (SRS 4.2) */}
      {adminTab === 'users' && (
        <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-white">Global User & Account Management</h3>
              <p className="text-xs text-slate-400">View and control accounts across Photographers, Uploaders, and Customers.</p>
            </div>
            <input
              type="text"
              placeholder="Search user by name, email or role..."
              value={userSearch}
              onChange={e => setUserSearch(e.target.value)}
              className="px-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 w-full sm:w-72"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-950 text-slate-400 uppercase font-semibold">
                <tr>
                  <th className="p-3">User ID</th>
                  <th className="p-3">Name / Studio</th>
                  <th className="p-3">Email</th>
                  <th className="p-3">Role</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {filteredUsers.map((u: any) => (
                  <tr key={u.id} className="hover:bg-slate-950/40">
                    <td className="p-3 font-mono text-slate-400">{u.id}</td>
                    <td className="p-3 font-semibold text-white">
                      {u.name}
                      {u.studio_name && <span className="block text-[11px] text-cyan-400">{u.studio_name}</span>}
                    </td>
                    <td className="p-3 font-mono text-slate-300">{u.email}</td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded font-mono uppercase text-[10px] bg-slate-950 border border-slate-700 text-slate-300">
                        {u.role}
                      </span>
                    </td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${
                        u.status === 'active' ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' : 'bg-rose-950 text-rose-300 border border-rose-800'
                      }`}>
                        {u.status || 'active'}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      {u.role !== 'admin' && (
                        <button
                          onClick={() => handleToggleUserStatus(u.id, u.status || 'active')}
                          className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                            u.status === 'suspended'
                              ? 'bg-emerald-950 border border-emerald-800 text-emerald-300 hover:bg-emerald-900'
                              : 'bg-rose-950 border border-rose-800 text-rose-300 hover:bg-rose-900'
                          }`}
                        >
                          {u.status === 'suspended' ? 'Activate' : 'Suspend'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: PACKAGES & PRICING CONFIG (SRS 4.2) */}
      {adminTab === 'packages' && (
        <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
          <div>
            <h3 className="text-lg font-bold text-white">Package Catalogue & Tier Pricing</h3>
            <p className="text-xs text-slate-400">Configure hosting package prices, storage quotas, and retention limits (SRS 4.2).</p>
          </div>

          <div className="grid md:grid-cols-3 gap-6 pt-2">
            {dashboard?.packages?.map((pkg: any) => (
              <div key={pkg.id} className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-4">
                <span className="px-2.5 py-1 rounded bg-cyan-950 text-cyan-300 font-mono text-xs font-bold">
                  {pkg.id}
                </span>
                <h4 className="text-xl font-bold text-white">{pkg.name}</h4>
                <div className="text-3xl font-black text-emerald-400">₹{pkg.price}</div>
                <div className="text-xs text-slate-300 space-y-1.5 border-t border-slate-800 pt-3">
                  <p>Storage Quota: <strong>{pkg.storage_quota_gb} GB</strong></p>
                  <p>File Limit: <strong>{pkg.file_limit} files</strong></p>
                  <p>Retention: <strong>{pkg.retention_days} Days</strong></p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: TRANSACTIONS & RECONCILIATION */}
      {adminTab === 'transactions' && (
        <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
          <div>
            <h3 className="text-lg font-bold text-white">Payment Orders & Webhook Log</h3>
            <p className="text-xs text-slate-400">All package purchases and ₹3 photo downloads processed through Razorpay/UPI.</p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-950 text-slate-400 uppercase font-semibold">
                <tr>
                  <th className="p-3">Order ID</th>
                  <th className="p-3">Event</th>
                  <th className="p-3">Order Type</th>
                  <th className="p-3">Amount</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Gateway Reference</th>
                  <th className="p-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {dashboard?.transactions?.map((tx: any) => (
                  <tr key={tx.id} className="hover:bg-slate-950/40">
                    <td className="p-3 font-mono text-cyan-400 font-bold">{tx.id}</td>
                    <td className="p-3 font-medium text-white">{tx.event_title || tx.event_id}</td>
                    <td className="p-3 capitalize">{tx.order_type.replace('_', ' ')}</td>
                    <td className="p-3 font-bold text-emerald-400">₹{tx.amount}.00</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${
                        tx.status === 'paid' ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' : 'bg-amber-950 text-amber-300'
                      }`}>
                        {tx.status}
                      </span>
                    </td>
                    <td className="p-3 font-mono text-slate-400">{tx.gateway_reference || 'gateway_sim'}</td>
                    <td className="p-3 text-slate-500">{new Date(tx.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: SECURITY AUDIT LOG */}
      {adminTab === 'audit' && (
        <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
          <div>
            <h3 className="text-lg font-bold text-white">Immutable Security Audit Trail</h3>
            <p className="text-xs text-slate-400">Audit logs tracking payments, status modifications, and operator actions (SRS 5.8).</p>
          </div>

          <div className="space-y-2">
            {dashboard?.auditLogs?.map((log: any) => (
              <div key={log.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono text-cyan-400 font-bold mr-2">[{log.action}]</span>
                  <span className="text-slate-300">{log.reason || 'Operation performed'}</span>
                  <span className="text-slate-500 block text-[11px] mt-0.5">Target: {log.target_type} ({log.target_id}) • Actor: {log.actor_id}</span>
                </div>
                <span className="text-slate-500 font-mono text-[11px]">{new Date(log.timestamp).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
