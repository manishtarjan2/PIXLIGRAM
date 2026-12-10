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
import { PasswordInput } from '../components/PasswordInput';
import { uploadMediaQueue, UploadProgressState, formatDuration, formatFileSize, isVideoFilename } from '../utils/mediaUpload';
import { LazyLoadSentinel } from '../components/SkeletonLoaders';

export function GuestPortal({ initialToken = '', showToast, token: authToken, currentUser, onOpenEventGallery, onOpenSocialTarget }: any) {
  const [accessMode, setAccessMode] = useState<'guest' | 'event'>('guest');
  const [tokenInput, setTokenInput] = useState(initialToken);
  const [eventCodeInput, setEventCodeInput] = useState('');
  const [eventPasswordInput, setEventPasswordInput] = useState('');
  const [verifyingAccess, setVerifyingAccess] = useState(false);

  // Live Camera & Image QR Scanner State
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerError, setScannerError] = useState('');
  const qrVideoRef = useRef<HTMLVideoElement | null>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const qrStreamRef = useRef<MediaStream | null>(null);

  const [guestData, setGuestData] = useState<any>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<any>(null);
  const [purchasedPhotos, setPurchasedPhotos] = useState<string[]>([]);
  const [purchasedDownloadUrls, setPurchasedDownloadUrls] = useState<Record<string, string>>({});
  const [guestCategory, setGuestCategory] = useState<string>('all');
  const [guestMediaType, setGuestMediaType] = useState<'all' | 'photo' | 'video'>('all');
  const [guestSearch, setGuestSearch] = useState<string>('');
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedMediaIds, setSelectedMediaIds] = useState<string[]>([]);
  const [downloadingBatch, setDownloadingBatch] = useState(false);
  const [downloadProgressText, setDownloadProgressText] = useState('');
  const [showPaymentModal, setShowPaymentModal] = useState<any>(null);
  const [showBatchPaymentItems, setShowBatchPaymentItems] = useState<any[] | null>(null);
  const [visibleGuestCount, setVisibleGuestCount] = useState(36);

  const stopCameraScanner = () => {
    if (qrStreamRef.current) {
      qrStreamRef.current.getTracks().forEach(t => t.stop());
      qrStreamRef.current = null;
    }
    setScannerOpen(false);
  };

  useEffect(() => {
    return () => {
      if (qrStreamRef.current) {
        qrStreamRef.current.getTracks().forEach(t => t.stop());
        qrStreamRef.current = null;
      }
    };
  }, []);

  const parseScannedOrTypedCode = (rawInput: string) => {
    const raw = rawInput.trim();
    if (!raw) return { kind: 'empty' as const, value: '' };

    try {
      if (raw.startsWith('http://') || raw.startsWith('https://') || raw.includes('?')) {
        const u = new URL(raw.startsWith('http') ? raw : `${window.location.origin}${raw.startsWith('/') ? '' : '/'}${raw}`);
        const g = u.searchParams.get('guest');
        if (g) return { kind: 'guest' as const, value: g.trim() };
        const ev = u.searchParams.get('event');
        if (ev) return { kind: 'event' as const, value: ev.trim().toUpperCase() };
        const prof = u.searchParams.get('profile');
        const post = u.searchParams.get('post');
        if (prof || post) return { kind: 'social' as const, profileKey: prof || undefined, postId: post || undefined };
        if (u.pathname.startsWith('/guest/')) {
          const tok = u.pathname.replace('/guest/', '').split('/')[0];
          if (tok) return { kind: 'guest' as const, value: tok.trim() };
        }
      }
    } catch { }

    if (raw.startsWith('/guest/')) {
      return { kind: 'guest' as const, value: raw.replace('/guest/', '').split('/')[0].trim() };
    }
    if (/^pxg_/i.test(raw)) {
      return { kind: 'guest' as const, value: raw };
    }
    if (/^(px-?\d{6}|\d{6}|evt_)/i.test(raw)) {
      const normalized = /^\d{6}$/.test(raw) ? `PX-${raw}` : /^px\d{6}$/i.test(raw) ? `PX-${raw.slice(2)}` : raw.toUpperCase();
      return { kind: 'event' as const, value: normalized };
    }
    if (raw.startsWith('@') || /^post_/i.test(raw)) {
      return {
        kind: 'social' as const,
        postId: /^post_/i.test(raw) ? raw : undefined,
        profileKey: raw.startsWith('@') ? undefined : raw
      };
    }
    return { kind: 'guest' as const, value: raw };
  };

  const handleValidateToken = async (rawToken: string) => {
    const parsed = parseScannedOrTypedCode(rawToken);
    if (parsed.kind === 'empty') return;

    if (parsed.kind === 'social') {
      stopCameraScanner();
      showToast('Opening Pixligram...');
      onOpenSocialTarget?.({ profileKey: parsed.profileKey, postId: parsed.postId });
      return;
    }

    if (parsed.kind === 'event') {
      stopCameraScanner();
      setAccessMode('event');
      setEventCodeInput(parsed.value);
      showToast(`Event ID ${parsed.value} detected — enter Event Password to unlock`);
      return;
    }

    const clean = parsed.value;
    setVerifyingAccess(true);
    try {
      const res = await fetch(`/api/v1/guest/access/${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      stopCameraScanner();
      setGuestData(data);
      setSelectionMode(false);
      setSelectedMediaIds([]);
      setPurchasedPhotos([]);
      setPurchasedDownloadUrls({});
      setShowBatchPaymentItems(null);
      showToast('Guest invitation verified! Welcome to the gallery.');
    } catch (err: any) {
      showToast(err.message || 'Invalid guest code or QR', 'error');
    } finally {
      setVerifyingAccess(false);
    }
  };

  const handleEventAccessSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseScannedOrTypedCode(eventCodeInput);
    const codeToTry = (parsed.kind === 'event' ? parsed.value : eventCodeInput.trim()).toUpperCase();
    if (!codeToTry || !eventPasswordInput) {
      showToast('Enter both Event Code / ID and Master Event Password', 'error');
      return;
    }

    setVerifyingAccess(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      // If signed in as Customer with email account, link event to account cleanly too
      if (currentUser?.role === 'customer' && currentUser?.email && authToken) {
        const linkRes = await fetch('/api/v1/customer/link-event', {
          method: 'POST',
          headers,
          body: JSON.stringify({ eventCode: codeToTry, password: eventPasswordInput })
        });
        const linkData = await linkRes.json();
        if (!linkRes.ok) throw new Error(linkData.error || 'Could not verify Event ID');
        stopCameraScanner();
        showToast(`Event "${linkData.event.title}" unlocked!`);
        onOpenEventGallery?.(authToken, linkData.event);
        return;
      }

      const res = await fetch('/api/v1/customer/event-login', {
        method: 'POST',
        headers,
        body: JSON.stringify({ eventCode: codeToTry, password: eventPasswordInput })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid Event ID or password');

      stopCameraScanner();
      showToast(`Unlocked "${data.event.title}"!`);
      onOpenEventGallery?.(data.token, data.event);
    } catch (err: any) {
      showToast(err.message || 'Event verification failed', 'error');
    } finally {
      setVerifyingAccess(false);
    }
  };

  const startCameraScanner = async () => {
    setScannerError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setScannerError('Camera access is not available in this browser context. Use "Upload QR Image" or enter the ID below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false
      });
      qrStreamRef.current = stream;
      setScannerOpen(true);
    } catch (err: any) {
      setScannerError(err?.message || 'Camera permission denied. Allow camera access or upload a QR image.');
    }
  };

  useEffect(() => {
    if (!scannerOpen) return;
    const videoEl = qrVideoRef.current;
    const stream = qrStreamRef.current;
    if (!videoEl || !stream) return;

    videoEl.srcObject = stream;
    videoEl.play().catch(() => { });

    const interval = setInterval(() => {
      const v = qrVideoRef.current;
      const canvas = qrCanvasRef.current;
      if (!v || !canvas || v.readyState < 2 || v.videoWidth === 0) return;

      canvas.width = v.videoWidth;
      canvas.height = v.videoHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: 'dontInvert' });
      if (decoded?.data) {
        stopCameraScanner();
        setTokenInput(decoded.data);
        handleValidateToken(decoded.data);
      }
    }, 180);

    return () => clearInterval(interval);
  }, [scannerOpen]);

  const handleUploadQrImage = (file: File | null) => {
    if (!file) return;
    setScannerError('');
    const img = new Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: 'attemptBoth' });
        if (!decoded?.data) {
          setScannerError('No valid QR code detected in that image. Try cropping closer or enter the ID manually.');
          showToast('Could not detect a QR code in image', 'error');
        } else {
          setTokenInput(decoded.data);
          handleValidateToken(decoded.data);
        }
      } catch (e: any) {
        setScannerError(e?.message || 'Failed to read QR image');
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      setScannerError('Could not load selected image');
    };
    img.src = objUrl;
  };

  useEffect(() => {
    if (initialToken) {
      setTokenInput(initialToken);
      handleValidateToken(initialToken);
    }
  }, [initialToken]);

  const triggerDirectLinkDownload = (url: string, filename: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const triggerSingleDownload = async (url: string, filename: string, approxSize?: number) => {
    if (!url) return false;
    try {
      // Stream very large videos straight through the browser's download manager
      if (approxSize && approxSize > 35 * 1024 * 1024) {
        triggerDirectLinkDownload(url, filename);
        return true;
      }
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      triggerDirectLinkDownload(blobUrl, filename);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
      return true;
    } catch {
      return false;
    }
  };

  const downloadMediaEntries = async (entries: Array<{ url: string; name: string; size?: number }>) => {
    if (entries.length === 0 || downloadingBatch) return;
    setDownloadingBatch(true);
    let successCount = 0;
    let failCount = 0;
    try {
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        setDownloadProgressText(`Downloading ${i + 1} / ${entries.length}...`);
        const ok = await triggerSingleDownload(entry.url, entry.name, entry.size);
        if (ok) {
          successCount++;
        } else {
          failCount++;
        }
        if (i < entries.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 240));
        }
      }
      if (successCount > 0 && failCount === 0) {
        showToast(`Downloaded ${successCount} original file(s)!`);
      } else if (successCount > 0) {
        showToast(`Downloaded ${successCount} file(s); ${failCount} failed.`, 'error');
      } else {
        showToast('Failed to download selected files. Please try again.', 'error');
      }
    } finally {
      setDownloadingBatch(false);
      setDownloadProgressText('');
    }
  };

  const handlePaymentSuccess = async (
    downloadUrl: string,
    downloads?: Array<{ mediaId: string; originalFilename?: string; downloadUrl: string }>
  ) => {
    confetti({ particleCount: 150, spread: 80, origin: { y: 0.6 } });

    const nextUrlMap: Record<string, string> = { ...purchasedDownloadUrls };
    const newlyUnlockedIds: string[] = [];

    if (Array.isArray(downloads) && downloads.length > 0) {
      for (const d of downloads) {
        if (d.mediaId && d.downloadUrl) {
          nextUrlMap[d.mediaId] = d.downloadUrl;
          newlyUnlockedIds.push(d.mediaId);
        }
      }
    } else if (showPaymentModal && downloadUrl) {
      nextUrlMap[showPaymentModal.id] = downloadUrl;
      newlyUnlockedIds.push(showPaymentModal.id);
    }

    setPurchasedDownloadUrls(nextUrlMap);
    if (newlyUnlockedIds.length > 0) {
      setPurchasedPhotos(prev => Array.from(new Set([...prev, ...newlyUnlockedIds])));
    }

    const wasBatch = Boolean(showBatchPaymentItems && showBatchPaymentItems.length > 0);
    const selectedIdsSnapshot = [...selectedMediaIds];
    const singleModalSnapshot = showPaymentModal;

    setShowBatchPaymentItems(null);
    setShowPaymentModal(null);

    if (wasBatch) {
      showToast('Payment verified! Downloading selected photos & videos...');
      const allItemsById = new Map<string, any>((guestData?.items || []).map((it: any) => [it.id, it]));
      const downloadTargets = selectedIdsSnapshot
        .map(id => {
          const item = allItemsById.get(id);
          const url = nextUrlMap[id];
          return item && url ? { url, name: item.name || `PixLix_${id}`, size: item.size } : null;
        })
        .filter(Boolean) as Array<{ url: string; name: string; size?: number }>;
      await downloadMediaEntries(downloadTargets);
    } else if (singleModalSnapshot && downloadUrl) {
      showToast('Payment verified! Downloading full-resolution original...');
      const ok = await triggerSingleDownload(
        downloadUrl,
        singleModalSnapshot.name || `PixLix_${singleModalSnapshot.id}`,
        singleModalSnapshot.size
      );
      if (!ok) {
        showToast('Could not start download automatically. Tap Download Original to retry.', 'error');
      }
    }
  };

  const guestFolderNames = Array.from(
    new Set((guestData?.items || []).map((i: any) => i.folder_name || 'All').filter((f: string) => f && f !== 'All'))
  ) as string[];
  const guestFolderOptions = ['all', ...guestFolderNames];
  const guestTypeOptions: ('all' | 'photo' | 'video')[] = [
    ...(guestData?.permissions?.canViewPhotos && guestData?.permissions?.canViewVideos ? (['all'] as const) : []),
    ...(guestData?.permissions?.canViewPhotos ? (['photo'] as const) : []),
    ...(guestData?.permissions?.canViewVideos ? (['video'] as const) : [])
  ];

  const filteredItems = (guestData?.items || []).filter((item: any) => {
    const matchesSearch = item.name.toLowerCase().includes(guestSearch.toLowerCase());
    if (!matchesSearch) return false;
    const matchesFolder = guestCategory === 'all' || (item.folder_name || 'All') === guestCategory;
    if (!matchesFolder) return false;
    if (guestMediaType !== 'all' && item.type !== guestMediaType) return false;
    return true;
  });

  const toggleMediaSelection = (mediaId: string) => {
    setSelectedMediaIds(prev =>
      prev.includes(mediaId) ? prev.filter(id => id !== mediaId) : [...prev, mediaId]
    );
  };

  const allFilteredSelected =
    filteredItems.length > 0 && filteredItems.every((m: any) => selectedMediaIds.includes(m.id));

  const handleToggleSelectAll = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredItems.map((m: any) => m.id));
      setSelectedMediaIds(prev => prev.filter(id => !filteredSet.has(id)));
    } else {
      const merged = new Set(selectedMediaIds);
      for (const m of filteredItems) merged.add(m.id);
      setSelectedMediaIds(Array.from(merged));
    }
  };

  const handleGuestBatchDownload = async () => {
    if (!guestData?.permissions?.canDownload || selectedMediaIds.length === 0 || downloadingBatch) return;
    const selectedSet = new Set(selectedMediaIds);
    const itemsToProcess = (guestData.items || []).filter((m: any) => selectedSet.has(m.id));
    if (itemsToProcess.length === 0) return;

    const unpaidItems = itemsToProcess.filter((m: any) => !purchasedDownloadUrls[m.id]);
    if (unpaidItems.length > 0) {
      setShowBatchPaymentItems(unpaidItems);
      setShowPaymentModal(unpaidItems[0]);
      return;
    }

    const entries = itemsToProcess.map((item: any) => ({
      url: purchasedDownloadUrls[item.id],
      name: item.name || `PixLix_${item.id}`,
      size: item.size
    }));
    await downloadMediaEntries(entries);
  };

  if (!guestData) {
    return (
      <div className="max-w-lg mx-auto my-8 sm:my-12 px-4">
        <div className="p-6 sm:p-8 bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500/20 to-cyan-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
                <QrCode className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-white">QR, ID & Event Access</h2>
                <p className="text-slate-400 text-xs mt-0.5">
                  Scan a QR code or enter a Guest Token / Event ID
                </p>
              </div>
            </div>
          </div>

          {/* Live QR Scanner Controls (Camera + Upload QR Image) */}
          <div className="p-4 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {!scannerOpen ? (
                <button
                  type="button"
                  onClick={startCameraScanner}
                  className="flex-1 py-2.5 px-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-extrabold text-xs inline-flex items-center justify-center gap-2 hover:brightness-110 shadow-md shadow-emerald-500/20"
                >
                  <Camera className="w-4 h-4" /> Scan QR with Camera
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCameraScanner}
                  className="flex-1 py-2.5 px-3.5 rounded-xl bg-rose-600 text-white font-bold text-xs inline-flex items-center justify-center gap-2 hover:bg-rose-500"
                >
                  <StopCircle className="w-4 h-4" /> Stop Camera
                </button>
              )}

              <label className="py-2.5 px-3.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-cyan-500/50 text-slate-200 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
                <UploadCloud className="w-4 h-4 text-cyan-400" />
                <span>QR Image</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={e => {
                    handleUploadQrImage(e.target.files?.[0] || null);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            </div>

            {scannerOpen && (
              <div className="relative rounded-2xl overflow-hidden bg-black aspect-square max-h-64 mx-auto border border-emerald-500/40">
                <video ref={qrVideoRef} muted playsInline className="w-full h-full object-cover" />
                <canvas ref={qrCanvasRef} className="hidden" />
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="w-44 h-44 border-2 border-emerald-400 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.45)] animate-pulse" />
                </div>
                <span className="absolute bottom-2 inset-x-0 text-center text-[10px] font-mono text-emerald-300 bg-black/60 py-1">
                  Point camera at PixLix / Pixligram QR code...
                </span>
              </div>
            )}

            {scannerError && (
              <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-800/60 text-[11px] text-rose-300">
                {scannerError}
              </div>
            )}
          </div>

          {/* Dual Access Mode Tabs: Guest ID / Invite vs Event ID & Password */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-950 border border-slate-800">
            <button
              type="button"
              onClick={() => setAccessMode('guest')}
              className={`py-2 rounded-xl text-xs font-bold transition-all ${accessMode === 'guest'
                ? 'bg-cyan-500 text-slate-950 shadow'
                : 'text-slate-400 hover:text-white'
                }`}
            >
              Guest ID / Token
            </button>
            <button
              type="button"
              onClick={() => setAccessMode('event')}
              className={`py-2 rounded-xl text-xs font-bold transition-all ${accessMode === 'event'
                ? 'bg-purple-600 text-white shadow'
                : 'text-slate-400 hover:text-white'
                }`}
            >
              Event ID + Password
            </button>
          </div>

          {accessMode === 'guest' ? (
            <form onSubmit={e => { e.preventDefault(); handleValidateToken(tokenInput); }} autoComplete="off" className="space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs text-slate-300 font-medium">Guest ID, Invite Link or Token</label>
                  <button
                    type="button"
                    onClick={() => setTokenInput('pxg_wedding_guest_sample')}
                    className="text-[11px] text-cyan-400 hover:underline font-semibold"
                  >
                    Use Sample Guest ID
                  </button>
                </div>
                <input
                  type="text"
                  name="pixlix_guest_token"
                  autoComplete="off"
                  data-lpignore="true"
                  placeholder="e.g. pxg_wedding_guest_sample or QR URL"
                  value={tokenInput}
                  onChange={e => setTokenInput(e.target.value)}
                  className="w-full mt-1 px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white font-mono focus:outline-none focus:border-cyan-500"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={verifyingAccess}
                className="w-full py-3 rounded-xl bg-cyan-500 text-slate-950 font-bold hover:brightness-110 disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {verifyingAccess ? 'Verifying...' : 'Open Guest Gallery →'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleEventAccessSubmit} autoComplete="off" className="space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs text-slate-300 font-medium">Event ID / Public Code</label>
                  <button
                    type="button"
                    onClick={() => {
                      setEventCodeInput('PX-829104');
                      setEventPasswordInput('happywedding123');
                    }}
                    className="text-[11px] text-purple-400 hover:underline font-semibold"
                  >
                    Use Sample Event
                  </button>
                </div>
                <input
                  type="text"
                  name="pixlix_event_id_access"
                  autoComplete="off"
                  data-lpignore="true"
                  placeholder="e.g. PX-829104 or 829104"
                  value={eventCodeInput}
                  onChange={e => setEventCodeInput(e.target.value)}
                  className="w-full mt-1 px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white uppercase font-mono tracking-wider focus:outline-none focus:border-purple-500"
                  required
                />
              </div>
              <div>
                <label className="text-xs text-slate-300 font-medium">Master Event Password</label>
                <PasswordInput
                  name="pixlix_event_access_pass"
                  autoComplete="new-password"
                  data-lpignore="true"
                  placeholder="Enter master event password"
                  value={eventPasswordInput}
                  onChange={e => setEventPasswordInput(e.target.value)}
                  className="mt-1"
                  inputClassName="w-full py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-purple-500"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={verifyingAccess}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 text-white font-bold hover:brightness-110 disabled:opacity-60 flex items-center justify-center gap-2 shadow-lg shadow-purple-500/20"
              >
                {verifyingAccess ? 'Unlocking Event...' : 'Enter Full Event Gallery →'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const canDownload = Boolean(guestData.permissions?.canDownload);

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
      {/* 1. Guest Event Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-6 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-emerald-950 border border-emerald-800 text-emerald-300 uppercase tracking-wider">
              Verified Guest Invitation
            </span>
            {guestData.event.remainingDays !== undefined && (
              <span className={`px-2.5 py-0.5 rounded text-[11px] font-mono font-bold border ${
                guestData.event.remainingDays === 0
                  ? 'bg-rose-950 border-rose-800 text-rose-300'
                  : guestData.event.remainingDays <= 3
                    ? 'bg-amber-950 border-amber-800 text-amber-300'
                    : 'bg-cyan-950 border-cyan-800 text-cyan-300'
              }`}>
                ⏳ Valid {guestData.event.remainingDays} {guestData.event.remainingDays === 1 ? 'day' : 'days'} left
                {guestData.event.expiresAt ? ` • Until ${new Date(guestData.event.expiresAt).toLocaleDateString()}` : ''}
              </span>
            )}
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white mt-1.5">{guestData.event.title}</h2>
          <p className="text-xs text-slate-400 mt-0.5">📍 {guestData.event.venue} • 📅 {guestData.event.eventDate}</p>
        </div>

        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-cyan-950/40 border border-cyan-800/40 text-xs text-cyan-300 text-right">
            <span className="text-[10px] text-slate-400 uppercase block font-semibold">
              {canDownload ? 'Pay-per-Download' : 'View-Only Invite'}
            </span>
            <strong>{canDownload ? '₹3 per original file' : 'Downloads Disabled'}</strong>
          </div>
          <button
            onClick={() => {
              setGuestData(null);
              setSelectedMediaIds([]);
              setSelectionMode(false);
              setPurchasedPhotos([]);
              setPurchasedDownloadUrls({});
              setShowBatchPaymentItems(null);
            }}
            className="px-3 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs hover:bg-slate-700"
          >
            Exit Gallery
          </button>
        </div>
      </div>

      {/* 2. Filter and Search Bar for Guest */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4 p-3 sm:p-4 rounded-2xl bg-slate-900 border border-slate-800">
        <div className="flex flex-nowrap items-center gap-1.5 sm:gap-2.5 w-full sm:w-auto">
          <MediaFilterDropdown
            selectedFolder={guestCategory}
            onSelectFolder={setGuestCategory}
            folders={guestFolderOptions}
            items={guestData?.items || []}
          />
          {(() => {
            const folderScoped = (guestData?.items || []).filter((i: any) => guestCategory === 'all' || (i.folder_name || 'All') === guestCategory);
            return (
              <SegmentedMediaSwitch
                value={guestMediaType}
                onChange={setGuestMediaType}
                options={guestTypeOptions.length > 0 ? guestTypeOptions : (['all'] as const)}
                counts={{
                  all: folderScoped.length,
                  photo: folderScoped.filter((i: any) => i.type === 'photo').length,
                  video: folderScoped.filter((i: any) => i.type === 'video').length
                }}
              />
            );
          })()}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <input
            type="text"
            placeholder="Filter photos & videos..."
            value={guestSearch}
            onChange={e => setGuestSearch(e.target.value)}
            className="flex-1 sm:w-64 px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
          />

          {canDownload && filteredItems.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (selectionMode || selectedMediaIds.length > 0) {
                  setSelectionMode(false);
                  setSelectedMediaIds([]);
                } else {
                  setSelectionMode(true);
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors flex items-center gap-1.5 shrink-0 ${selectionMode || selectedMediaIds.length > 0
                ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-300'
                : 'bg-slate-950 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
                }`}
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>{selectionMode || selectedMediaIds.length > 0 ? 'Done' : 'Select'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Multi-Select Batch Download Bar for Guest */}
      {canDownload && (selectionMode || selectedMediaIds.length > 0) && filteredItems.length > 0 && (() => {
        const selectedSet = new Set(selectedMediaIds);
        const selectedList = (guestData?.items || []).filter((m: any) => selectedSet.has(m.id));
        const unpaidList = selectedList.filter((m: any) => !purchasedDownloadUrls[m.id]);
        const totalDue = unpaidList.reduce((sum: number, m: any) => sum + Number(m.downloadPrice || 3), 0);
        return (
          <div className="sticky top-20 z-30 p-3 sm:p-3.5 rounded-2xl bg-cyan-950/95 backdrop-blur-md border border-cyan-700 shadow-2xl flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-cyan-200 text-xs font-bold">
              <CheckSquare className="w-4 h-4 text-cyan-300 shrink-0" />
              <span>
                {selectedMediaIds.length > 0
                  ? `${selectedMediaIds.length} item(s) selected`
                  : 'Tap photos or videos to select'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleSelectAll}
                className="px-3 py-1.5 rounded-xl bg-slate-900 border border-cyan-800 text-cyan-200 hover:text-white text-xs font-semibold"
              >
                {allFilteredSelected ? 'Deselect All' : `Select All (${filteredItems.length})`}
              </button>

              {selectedMediaIds.length > 0 && (
                <button
                  type="button"
                  disabled={downloadingBatch}
                  onClick={handleGuestBatchDownload}
                  className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:brightness-110 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-lg shadow-cyan-500/20"
                >
                  <Download className={`w-3.5 h-3.5 ${downloadingBatch ? 'animate-bounce' : ''}`} />
                  <span>
                    {downloadingBatch
                      ? downloadProgressText || 'Downloading...'
                      : unpaidList.length > 0
                        ? `Pay ₹${totalDue} & Download (${selectedMediaIds.length})`
                        : `Download Selected (${selectedMediaIds.length})`}
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={downloadingBatch}
                onClick={() => {
                  setSelectedMediaIds([]);
                  setSelectionMode(false);
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold"
              >
                Cancel
              </button>
            </div>
          </div>
        );
      })()}

      {/* 3. Guest Media Grid */}
      {filteredItems.length === 0 ? (
        <div className="p-12 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-2">
          <Camera className="w-10 h-10 text-slate-600 mx-auto" />
          <p className="text-sm font-bold text-white">No permitted media items found</p>
          <p className="text-xs text-slate-400">Try selecting another category or check permissions with the event host.</p>
        </div>
      ) : (
        <>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
          {filteredItems.slice(0, visibleGuestCount).map((item: any) => {
            const isPurchased = purchasedPhotos.includes(item.id) || Boolean(purchasedDownloadUrls[item.id]);
            const isSelected = selectedMediaIds.includes(item.id);
            const isVid = item.type === 'video';
            return (
              <div
                key={item.id}
                onClick={() => {
                  if (canDownload && (selectionMode || selectedMediaIds.length > 0)) {
                    toggleMediaSelection(item.id);
                  } else {
                    setSelectedPhoto(item);
                  }
                }}
                className={`group cursor-pointer rounded-2xl overflow-hidden bg-slate-900 border transition-all shadow-md relative ${isSelected
                  ? 'border-cyan-400 ring-2 ring-cyan-400/50'
                  : 'border-slate-800 hover:border-cyan-500/60'
                  }`}
              >
                {canDownload && (
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      toggleMediaSelection(item.id);
                    }}
                    title={isSelected ? 'Deselect' : 'Select for download'}
                    aria-label={isSelected ? 'Deselect media' : 'Select media for download'}
                    className={`absolute top-2 right-2 z-30 p-1.5 rounded-lg backdrop-blur-md border transition-all ${isSelected
                      ? 'bg-cyan-500 text-slate-950 border-cyan-300 opacity-100 shadow-lg'
                      : selectionMode || selectedMediaIds.length > 0
                        ? 'bg-black/70 text-white border-white/30 opacity-100'
                        : 'bg-black/65 text-white/90 border-white/25 opacity-90 sm:opacity-0 sm:group-hover:opacity-100'
                      }`}
                  >
                    {isSelected ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                  </button>
                )}
                <div className="relative aspect-[4/3] bg-slate-950 overflow-hidden">
                  {item.thumbnailUrl || item.previewUrl ? (
                    <img
                      src={item.thumbnailUrl || item.previewUrl}
                      alt={item.name}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover object-[50%_20%] group-hover:scale-105 transition-transform duration-300"
                      onError={(e) => {
                        const target = e.currentTarget;
                        if (target.src.includes('/storage/thumbnails/')) {
                          target.src = target.src.replace('/storage/thumbnails/', '/api/v1/storage/thumbnails/');
                        } else if (item.previewUrl && target.src !== item.previewUrl) {
                          target.src = item.previewUrl;
                        }
                      }}
                    />
                  ) : isVid && item.streamUrl ? (
                    <video
                      src={`${item.streamUrl}#t=0.5`}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-600">
                      <Camera className="w-8 h-8" />
                    </div>
                  )}

                  {isVid && (
                    <>
                      <span className="absolute top-2 left-2 z-20 px-2 py-0.5 rounded-md bg-black/80 text-cyan-300 text-[10px] font-mono font-bold flex items-center gap-1 border border-cyan-500/40">
                        <Film className="w-3 h-3" /> {item.duration > 0 ? formatDuration(item.duration) : 'VIDEO'}
                      </span>
                      <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
                        <div className="w-11 h-11 rounded-full bg-black/70 border border-white/25 flex items-center justify-center text-white group-hover:scale-110 transition-transform">
                          <Play className="w-5 h-5 fill-white ml-0.5" />
                        </div>
                      </div>
                    </>
                  )}
                </div>

                <div className="absolute inset-x-0 bottom-0 z-20 p-2.5 sm:p-3 bg-gradient-to-t from-black/95 via-black/70 to-transparent flex items-center justify-between text-xs gap-1">
                  <span className="text-white truncate max-w-[130px] font-medium">{item.name}</span>
                  {!canDownload ? (
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-semibold text-[10px]">
                      View
                    </span>
                  ) : isPurchased ? (
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        const dlUrl = purchasedDownloadUrls[item.id];
                        if (dlUrl) {
                          triggerSingleDownload(dlUrl, item.name || `PixLix_${item.id}`, item.size);
                        } else {
                          setSelectedPhoto(item);
                        }
                      }}
                      className="px-2 py-0.5 rounded bg-emerald-500 hover:brightness-110 text-slate-950 font-bold text-[10px] inline-flex items-center gap-1"
                    >
                      <Download className="w-3 h-3" /> Download
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        setShowBatchPaymentItems(null);
                        setShowPaymentModal(item);
                      }}
                      className="px-2 py-0.5 rounded bg-cyan-500 hover:brightness-110 text-slate-950 font-bold text-[11px]"
                    >
                      ₹{item.downloadPrice || 3}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <LazyLoadSentinel
          hasMore={filteredItems.length > visibleGuestCount}
          onLoadMore={() => setVisibleGuestCount(c => c + 36)}
          label={`Load more guest photos (${filteredItems.length - visibleGuestCount} remaining)`}
        />
        </>
      )}

      {/* 4. Watermarked Preview / Video Stream & ₹3 Checkout Modal */}
      {selectedPhoto && (
        <MediaLightbox
          items={filteredItems}
          currentItem={selectedPhoto}
          onClose={() => setSelectedPhoto(null)}
          onSelectItem={setSelectedPhoto}
          streamUrlFor={(m) => m.streamUrl || ''}
          previewUrlFor={(m) => m.previewUrl || m.thumbnailUrl || ''}
          downloadUrlFor={(m) => purchasedDownloadUrls[m.id] || null}
          downloadLabel="Download Original"
          canDownload={canDownload}
          purchasedIds={purchasedPhotos}
          subtitle="Guest Preview"
          onPaidUnlock={(m) => {
            setShowBatchPaymentItems(null);
            setShowPaymentModal(m);
          }}
        />
      )}

      {/* Real-world Instant UPI Payment Modal */}
      {showPaymentModal && (
        <PaymentModal
          photo={showPaymentModal}
          items={showBatchPaymentItems || undefined}
          eventTitle={guestData.event.title}
          onClose={() => {
            setShowPaymentModal(null);
            setShowBatchPaymentItems(null);
          }}
          onSuccess={handlePaymentSuccess}
        />
      )}
    </div>
  );
}
