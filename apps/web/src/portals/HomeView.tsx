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
import { PaymentModal } from '../components/PaymentModal';
import { ModernHome } from '../components/ModernHome';
import { AuthModal } from '../components/AuthModal';
import { StudioAuthPage } from '../components/StudioAuthPage';
import { CustomerAuthPage } from '../components/CustomerAuthPage';
import { MediaLightbox } from '../components/MediaLightbox';
import { MediaFilterDropdown } from '../components/MediaFilterDropdown';
import { SegmentedMediaSwitch } from '../components/SegmentedMediaSwitch';
import { SocialFeedPage, PingIcon, VybeIcon, PixligramWordmark, PixligramEmblem } from '../components/SocialFeedPage';
import { PasswordInput } from '../components/PasswordInput';
import { uploadMediaQueue, UploadProgressState, formatDuration, formatFileSize, isVideoFilename } from '../utils/mediaUpload';

export function HomeView({ setActiveTab }: { setActiveTab: (tab: any) => void }) {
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
