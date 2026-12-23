import React, { useState, useEffect, useRef } from 'react';
import {
  Camera, Lock, QrCode, Download, ShieldCheck,
  UploadCloud, ArrowRight, Eye, CheckCircle2, AlertCircle,
  Layers, CreditCard, RefreshCw, LogOut, Users, Sparkles, Heart, KeyRound, Building2,
  Menu, X, Home as HomeIcon, ChevronRight, Edit3, Trash2, Image as ImageIcon,
  Folder, FolderPlus, ArrowLeft, CheckSquare, Square, Maximize2, FolderOpen,
  Film, Play, Copy, Link2, UserMinus, StopCircle, User, PlusSquare, Search, ScanBarcode,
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
import { uploadMediaQueue, UploadProgressState, formatDuration, formatFileSize, isVideoFilename } from '../utils/mediaUpload';
import { downloadMediaFile } from '../utils/mediaDownload';
import { LazyLoadSentinel } from '../components/SkeletonLoaders';
import {
  clusterFacesByPerson,
  extractSingleFaceDescriptors,
  indexEventFacesBatch,
  loadFaceModels,
  PersonCluster
} from '../utils/faceMatcher';
import { PeopleClustersBar } from '../components/PeopleClustersBar';

export function GuestPortal({ initialToken = '', showToast, token: authToken, currentUser, onOpenEventGallery, onOpenEventCode, onOpenSocialTarget }: any) {
  const [tokenInput, setTokenInput] = useState(initialToken);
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
  const [visibleGuestCount, setVisibleGuestCount] = useState(120);

  // Face Recognition ("Find My Photos") Tiered Pricing State
  const [activeGuestToken, setActiveGuestToken] = useState<string>('');
  const [faceMatchToken, setFaceMatchToken] = useState<string | null>(null);
  const [matchedMediaIds, setMatchedMediaIds] = useState<string[]>([]);
  const [matchDistances, setMatchDistances] = useState<Record<string, number>>({});
  const [faceFilterTab, setFaceFilterTab] = useState<'all' | 'mine' | 'others'>('all');
  const [guestFaceClusters, setGuestFaceClusters] = useState<PersonCluster[]>([]);
  const [selectedGuestClusterId, setSelectedGuestClusterId] = useState<string | null>(null);
  const [guestFaceTotalPhotos, setGuestFaceTotalPhotos] = useState<number>(0);
  const [guestFaceIndexedCount, setGuestFaceIndexedCount] = useState<number>(0);
  const [indexingGuestPeople, setIndexingGuestPeople] = useState<boolean>(false);
  const [guestPeopleProgress, setGuestPeopleProgress] = useState<{ done: number; total: number } | null>(null);
  const [showFaceModal, setShowFaceModal] = useState(false);
  const [faceScanTab, setFaceScanTab] = useState<'camera' | 'upload'>('camera');
  const [faceScanStage, setFaceScanStage] = useState<'idle' | 'models' | 'selfie' | 'indexing' | 'matching' | 'done'>('idle');
  const [faceScanProgress, setFaceScanProgress] = useState<{ done: number; total: number } | null>(null);
  const [faceScanError, setFaceScanError] = useState('');
  const [selfiePreviewUrl, setSelfiePreviewUrl] = useState<string | null>(null);
  const [faceCameraOpen, setFaceCameraOpen] = useState(false);
  const faceVideoRef = useRef<HTMLVideoElement | null>(null);
  const faceStreamRef = useRef<MediaStream | null>(null);
  const faceFileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCameraScanner = () => {
    if (qrStreamRef.current) {
      qrStreamRef.current.getTracks().forEach(t => t.stop());
      qrStreamRef.current = null;
    }
    setScannerOpen(false);
  };

  const stopFaceCamera = () => {
    if (faceStreamRef.current) {
      faceStreamRef.current.getTracks().forEach(t => t.stop());
      faceStreamRef.current = null;
    }
    setFaceCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      if (qrStreamRef.current) {
        qrStreamRef.current.getTracks().forEach(t => t.stop());
        qrStreamRef.current = null;
      }
      if (faceStreamRef.current) {
        faceStreamRef.current.getTracks().forEach(t => t.stop());
        faceStreamRef.current = null;
      }
    };
  }, []);

  const normalizeEventCode = (rawCode: string) => {
    const clean = rawCode.trim();
    if (/^\d{6}$/.test(clean)) return `PX-${clean}`;
    if (/^px\d{6}$/i.test(clean)) return `PX-${clean.slice(2)}`;
    if (/^px-\d{6}$/i.test(clean)) return clean.toUpperCase();
    return clean;
  };

  const parseScannedOrTypedCode = (rawInput: string) => {
    const raw = rawInput.trim();
    if (!raw) return { kind: 'empty' as const, value: '' };

    try {
      if (raw.startsWith('http://') || raw.startsWith('https://') || raw.includes('?')) {
        const u = new URL(raw.startsWith('http') ? raw : `${window.location.origin}${raw.startsWith('/') ? '' : '/'}${raw}`);
        const g = u.searchParams.get('guest');
        if (g) return { kind: 'guest' as const, value: g.trim() };
        const ev = u.searchParams.get('event');
        if (ev) return { kind: 'event' as const, value: normalizeEventCode(ev) };
        const prof = u.searchParams.get('profile');
        const post = u.searchParams.get('post');
        if (prof || post) {
          return {
            kind: 'social' as const,
            profileKey: prof ? prof.trim() : undefined,
            postId: post ? post.trim() : undefined
          };
        }
        if (u.pathname.startsWith('/guest/')) {
          const tok = decodeURIComponent(u.pathname.replace('/guest/', '').split('/')[0] || '');
          if (tok) return { kind: 'guest' as const, value: tok.trim() };
        }
        if (u.pathname.startsWith('/event/') || u.pathname.startsWith('/events/')) {
          const evSlug = decodeURIComponent(u.pathname.replace(/^\/events?\//, '').split('/')[0] || '');
          if (evSlug) return { kind: 'event' as const, value: normalizeEventCode(evSlug) };
        }
        if (u.pathname.startsWith('/profile/')) {
          const pk = decodeURIComponent(u.pathname.replace('/profile/', '').split('/')[0] || '');
          if (pk) return { kind: 'social' as const, profileKey: pk.trim() };
        }
      }
    } catch { }

    if (raw.startsWith('/guest/')) {
      return { kind: 'guest' as const, value: decodeURIComponent(raw.replace('/guest/', '').split('/')[0] || '').trim() };
    }
    if (raw.startsWith('/event/') || raw.startsWith('/events/')) {
      return { kind: 'event' as const, value: normalizeEventCode(decodeURIComponent(raw.replace(/^\/events?\//, '').split('/')[0] || '')) };
    }
    if (raw.startsWith('/profile/')) {
      return { kind: 'social' as const, profileKey: decodeURIComponent(raw.replace('/profile/', '').split('/')[0] || '').trim() };
    }
    if (/^pxg_/i.test(raw)) {
      return { kind: 'guest' as const, value: raw };
    }
    if (/^(px-?\d{6}|\d{6}|evt_[a-z0-9_-]+)$/i.test(raw)) {
      return { kind: 'event' as const, value: normalizeEventCode(raw) };
    }
    if ((raw.startsWith('@') && raw.length > 1) || /^(usr_|name_)[a-z0-9_-]+$/i.test(raw) || /^post_[a-z0-9_-]+$/i.test(raw)) {
      return {
        kind: 'social' as const,
        postId: /^post_/i.test(raw) ? raw : undefined,
        profileKey: /^post_/i.test(raw) ? undefined : raw
      };
    }
    return { kind: 'guest' as const, value: raw };
  };

  const resolveSocialUserProfile = async (queryValue: string) => {
    const clean = queryValue.trim();
    const res = await fetch(`/api/v1/social/profiles?q=${encodeURIComponent(clean)}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const list = await res.json();
    if (!Array.isArray(list) || list.length === 0) return null;
    const cleanLower = clean.toLowerCase();
    const withAtLower = cleanLower.startsWith('@') ? cleanLower : `@${cleanLower}`;
    return (
      list.find((p: any) => String(p.profileKey || '').toLowerCase() === cleanLower) ||
      list.find((p: any) => String(p.username || '').toLowerCase() === withAtLower) ||
      null
    );
  };

  const handleValidateToken = async (rawToken: string) => {
    const parsed = parseScannedOrTypedCode(rawToken);
    if (parsed.kind === 'empty') return;

    if (parsed.kind === 'social') {
      if (parsed.postId && !parsed.profileKey) {
        stopCameraScanner();
        showToast('Opening post on Pixligram...');
        onOpenSocialTarget?.({ postId: parsed.postId });
        return;
      }

      if (parsed.profileKey) {
        setVerifyingAccess(true);
        try {
          const matchedProfile = await resolveSocialUserProfile(parsed.profileKey);
          if (!matchedProfile) {
            showToast(`No Pixligram user found for "${parsed.profileKey}".`, 'error');
            return;
          }
          stopCameraScanner();
          showToast(`Opening ${matchedProfile.displayName} (${matchedProfile.username}) on Pixligram...`);
          onOpenSocialTarget?.({ profileKey: matchedProfile.profileKey, postId: parsed.postId });
        } catch {
          showToast('Could not verify User ID right now. Please try again.', 'error');
        } finally {
          setVerifyingAccess(false);
        }
        return;
      }
      return;
    }

    if (parsed.kind === 'event') {
      setVerifyingAccess(true);
      try {
        if (currentUser?.role === 'customer' && authToken) {
          const myEvRes = await fetch('/api/v1/customer/my-events', {
            headers: { Authorization: `Bearer ${authToken}` },
            cache: 'no-store'
          });
          if (myEvRes.ok) {
            const myEvents = await myEvRes.json();
            if (Array.isArray(myEvents)) {
              const linked = myEvents.find(
                (ev: any) =>
                  String(ev.publicCode || '').toUpperCase() === parsed.value.toUpperCase() ||
                  String(ev.id || '') === parsed.value
              );
              if (linked) {
                stopCameraScanner();
                showToast(`Opening "${linked.title}"...`);
                onOpenEventGallery?.(authToken, linked);
                return;
              }
            }
          }
        }

        const lookupRes = await fetch(`/api/v1/events/lookup/${encodeURIComponent(parsed.value)}`, { cache: 'no-store' });
        const lookupData = await lookupRes.json();
        if (!lookupRes.ok) {
          throw new Error(lookupData.error || `Event "${parsed.value}" not found.`);
        }
        stopCameraScanner();
        showToast(`Event ${lookupData.publicCode} detected — opening Event Gallery...`);
        onOpenEventCode?.(lookupData.publicCode);
      } catch (err: any) {
        showToast(err.message || 'Event not found', 'error');
      } finally {
        setVerifyingAccess(false);
      }
      return;
    }

    const clean = parsed.value;
    let showedCachedGuest = false;
    try {
      const cachedGuest = sessionStorage.getItem(`pixlix_guest_gallery_${clean}`);
      if (cachedGuest) {
        const parsedGuest = JSON.parse(cachedGuest);
        if (parsedGuest?.event && Array.isArray(parsedGuest?.items)) {
          stopCameraScanner();
          setGuestData(parsedGuest);
          setActiveGuestToken(clean);
          showedCachedGuest = true;
        }
      }
    } catch { }
    if (!showedCachedGuest) setVerifyingAccess(true);
    try {
      const res = await fetch(`/api/v1/guest/access/${encodeURIComponent(clean)}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 404 && /^[a-z0-9._-]{3,32}$/i.test(clean)) {
          const matchedProfile = await resolveSocialUserProfile(`@${clean}`);
          if (matchedProfile) {
            stopCameraScanner();
            showToast(`Opening ${matchedProfile.displayName} (${matchedProfile.username}) on Pixligram...`);
            onOpenSocialTarget?.({ profileKey: matchedProfile.profileKey });
            return;
          }
        }
        throw new Error(data.error);
      }
      stopCameraScanner();
      setGuestData(data);
      setActiveGuestToken(clean);
      setSelectedGuestClusterId(null);
      try { sessionStorage.setItem(`pixlix_guest_gallery_${clean}`, JSON.stringify(data)); } catch { }
      setSelectionMode(false);
      setSelectedMediaIds([]);
      setShowBatchPaymentItems(null);
      void loadGuestFaceClusters(clean);
      try {
        const faceCache = sessionStorage.getItem(`pixlix_guest_face_${clean}`);
        if (faceCache) {
          const parsedFace = JSON.parse(faceCache);
          if (parsedFace?.faceMatchToken && Array.isArray(parsedFace?.matchedMediaIds)) {
            setFaceMatchToken(parsedFace.faceMatchToken);
            setMatchedMediaIds(parsedFace.matchedMediaIds);
            setMatchDistances(parsedFace.matchDistances && typeof parsedFace.matchDistances === 'object' ? parsedFace.matchDistances : {});
            setSelfiePreviewUrl(parsedFace.selfiePreviewUrl || null);
            setFaceFilterTab('mine');
          } else {
            setFaceMatchToken(null);
            setMatchedMediaIds([]);
            setMatchDistances({});
            setFaceFilterTab('all');
          }
        } else {
          setFaceMatchToken(null);
          setMatchedMediaIds([]);
          setFaceFilterTab('all');
        }
      } catch {
        setFaceMatchToken(null);
        setMatchedMediaIds([]);
        setFaceFilterTab('all');
      }
      try {
        const cacheKey = `pixlix_guest_purchases_${clean}`;
        const cached = sessionStorage.getItem(cacheKey);
        if (cached) {
          const parsedCache = JSON.parse(cached);
          setPurchasedPhotos(Array.isArray(parsedCache?.ids) ? parsedCache.ids : []);
          setPurchasedDownloadUrls(parsedCache?.urls && typeof parsedCache.urls === 'object' ? parsedCache.urls : {});
        } else {
          setPurchasedPhotos([]);
          setPurchasedDownloadUrls({});
        }
      } catch {
        setPurchasedPhotos([]);
        setPurchasedDownloadUrls({});
      }
      if (!showedCachedGuest) showToast('Guest invitation verified! Welcome to the gallery.');
    } catch (err: any) {
      if (!showedCachedGuest) showToast(err.message || 'Invalid guest code, user ID, or QR', 'error');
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

  const decodeCodeFromCanvas = async (canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, attemptBoth = false): Promise<string | null> => {
    const NativeBarcodeDetector = (window as any).BarcodeDetector;
    if (typeof NativeBarcodeDetector === 'function') {
      try {
        const detector = new NativeBarcodeDetector({
          formats: ['qr_code', 'code_128', 'code_39', 'code_93', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'itf', 'codabar', 'data_matrix']
        });
        const detected = await detector.detect(canvas);
        if (Array.isArray(detected) && detected[0]?.rawValue) {
          return String(detected[0].rawValue).trim();
        }
      } catch { }
    }
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
      inversionAttempts: attemptBoth ? 'attemptBoth' : 'dontInvert'
    });
    return decoded?.data ? String(decoded.data).trim() : null;
  };

  useEffect(() => {
    if (!scannerOpen) return;
    const videoEl = qrVideoRef.current;
    const stream = qrStreamRef.current;
    if (!videoEl || !stream) return;

    videoEl.srcObject = stream;
    videoEl.play().catch(() => { });

    let scanningFrame = false;
    const interval = setInterval(async () => {
      if (scanningFrame) return;
      const v = qrVideoRef.current;
      const canvas = qrCanvasRef.current;
      if (!v || !canvas || v.readyState < 2 || v.videoWidth === 0) return;

      scanningFrame = true;
      try {
        canvas.width = v.videoWidth;
        canvas.height = v.videoHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        const codeValue = await decodeCodeFromCanvas(canvas, ctx, false);
        if (codeValue) {
          stopCameraScanner();
          setTokenInput(codeValue);
          handleValidateToken(codeValue);
        }
      } finally {
        scanningFrame = false;
      }
    }, 180);

    return () => clearInterval(interval);
  }, [scannerOpen]);

  const handleUploadQrImage = (file: File | null) => {
    if (!file) return;
    setScannerError('');
    const img = new Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = async () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');
        ctx.drawImage(img, 0, 0);
        const codeValue = await decodeCodeFromCanvas(canvas, ctx, true);
        if (!codeValue) {
          setScannerError('No valid Barcode or QR code detected in that image. Try cropping closer or enter the ID manually.');
          showToast('Could not detect a Barcode or QR code in image', 'error');
        } else {
          setTokenInput(codeValue);
          handleValidateToken(codeValue);
        }
      } catch (e: any) {
        setScannerError(e?.message || 'Failed to read Barcode / QR image');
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

  const triggerSingleDownload = async (url: string, filename: string, approxSize?: number, onProgress?: (pct: number) => void) => {
    if (!url) return false;
    try {
      await downloadMediaFile(url, filename, { expectedSize: approxSize, onProgress });
      return true;
    } catch (err: any) {
      showToast(err?.message || 'Failed to download original file.', 'error');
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
        const ok = await triggerSingleDownload(entry.url, entry.name, entry.size, pct => {
          setDownloadProgressText(`Downloading ${i + 1} / ${entries.length} (${pct}%)...`);
        });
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

    const mergedPurchasedIds = Array.from(new Set([...purchasedPhotos, ...newlyUnlockedIds]));
    setPurchasedDownloadUrls(nextUrlMap);
    if (newlyUnlockedIds.length > 0) {
      setPurchasedPhotos(mergedPurchasedIds);
    }
    try {
      const storageToken = String(tokenInput || guestData?.share?.token || initialToken || '').trim();
      if (storageToken) {
        sessionStorage.setItem(
          `pixlix_guest_purchases_${storageToken}`,
          JSON.stringify({ ids: mergedPurchasedIds, urls: nextUrlMap })
        );
      }
    } catch { }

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

  const effectiveGuestToken = activeGuestToken || tokenInput.trim();
  const samePersonPrice = Number(guestData?.pricing?.samePersonPrice ?? 3);
  const otherPersonPrice = Number(guestData?.pricing?.otherPersonPrice ?? 50);
  const matchedMediaSet = new Set(matchedMediaIds);
  const hasFaceVerification = Boolean(faceMatchToken);

  const enrichedGuestItems = (guestData?.items || []).map((item: any) => {
    const isMyPhoto = hasFaceVerification && matchedMediaSet.has(item.id);
    return {
      ...item,
      isMyPhoto,
      downloadPrice: isMyPhoto ? samePersonPrice : otherPersonPrice
    };
  });

  const guestFolderNames = Array.from(
    new Set(enrichedGuestItems.map((i: any) => i.folder_name || 'All').filter((f: string) => f && f !== 'All'))
  ) as string[];
  const guestFolderOptions = ['all', ...guestFolderNames];
  const guestTypeOptions: ('all' | 'photo' | 'video')[] = [
    ...(guestData?.permissions?.canViewPhotos && guestData?.permissions?.canViewVideos ? (['all'] as const) : []),
    ...(guestData?.permissions?.canViewPhotos ? (['photo'] as const) : []),
    ...(guestData?.permissions?.canViewVideos ? (['video'] as const) : [])
  ];

  const myPhotosCount = enrichedGuestItems.filter((i: any) => i.isMyPhoto).length;
  const otherPhotosCount = enrichedGuestItems.length - myPhotosCount;
  const activeClusterMediaSet =
    selectedGuestClusterId && selectedGuestClusterId !== '__ME__'
      ? new Set(guestFaceClusters.find(c => c.clusterId === selectedGuestClusterId)?.mediaIds || [])
      : null;

  const filteredItems = enrichedGuestItems
    .filter((item: any) => {
      if (selectedGuestClusterId === '__ME__') {
        if (!item.isMyPhoto) return false;
      } else if (activeClusterMediaSet) {
        if (!activeClusterMediaSet.has(item.id)) return false;
      } else if (hasFaceVerification) {
        if (faceFilterTab === 'mine' && !item.isMyPhoto) return false;
        if (faceFilterTab === 'others' && item.isMyPhoto) return false;
      }
      const matchesSearch = item.name.toLowerCase().includes(guestSearch.toLowerCase());
      if (!matchesSearch) return false;
      const matchesFolder = guestCategory === 'all' || (item.folder_name || 'All') === guestCategory;
      if (!matchesFolder) return false;
      if (guestMediaType !== 'all' && item.type !== guestMediaType) return false;
      return true;
    })
    .sort((a: any, b: any) => {
      if (hasFaceVerification && (faceFilterTab === 'mine' || selectedGuestClusterId === '__ME__')) {
        return (matchDistances[a.id] ?? 9) - (matchDistances[b.id] ?? 9);
      }
      return 0;
    });

  async function loadGuestFaceClusters(guestTok: string) {
    if (!guestTok) return;
    try {
      const res = await fetch(`/api/v1/guest/access/${encodeURIComponent(guestTok)}/face-index`, {
        cache: 'no-store'
      });
      if (!res.ok) return;
      const data = await res.json();
      setGuestFaceTotalPhotos(Number(data.totalPhotos || 0));
      setGuestFaceIndexedCount(Number(data.indexedCount || 0));
      const entries = (data.items || [])
        .filter((it: any) => it.hasFaceIndex && Array.isArray(it.descriptors) && it.descriptors.length > 0)
        .map((it: any) => ({ mediaId: it.id, descriptors: it.descriptors, boxes: it.boxes }));
      setGuestFaceClusters(entries.length > 0 ? clusterFacesByPerson(entries) : []);
    } catch { }
  }

  const handleGuestGroupAllFaces = async () => {
    if (!effectiveGuestToken || indexingGuestPeople) return;
    setIndexingGuestPeople(true);
    setGuestPeopleProgress(null);
    try {
      const idxRes = await fetch(`/api/v1/guest/access/${encodeURIComponent(effectiveGuestToken)}/face-index`, {
        cache: 'no-store'
      });
      const idxData = await idxRes.json();
      if (!idxRes.ok) throw new Error(idxData.error || 'Failed to read event face index');
      const pendingIds = (idxData.items || []).filter((it: any) => !it.hasFaceIndex).map((it: any) => it.id);
      if (pendingIds.length > 0) {
        const itemById = new Map<string, any>();
        for (const gi of guestData?.items || []) itemById.set(gi.id, gi);
        const extracted = await indexEventFacesBatch(
          pendingIds,
          id => {
            const gi = itemById.get(id);
            return {
              thumbUrl: gi?.thumbnailUrl || gi?.directThumbnailUrl,
              previewUrl: gi?.previewUrl || gi?.directPreviewUrl
            };
          },
          (done, total) => setGuestPeopleProgress({ done, total })
        );
        if (extracted.length > 0) {
          await fetch(`/api/v1/guest/access/${encodeURIComponent(effectiveGuestToken)}/face-index`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: extracted })
          });
        }
      }
      await loadGuestFaceClusters(effectiveGuestToken);
      showToast('People face groups ready! Tap any circle or verify your face for ₹3/pic.');
    } catch (err: any) {
      showToast(err?.message || 'Face scan failed', 'error');
    } finally {
      setIndexingGuestPeople(false);
      setGuestPeopleProgress(null);
    }
  };

  useEffect(() => {
    if (!faceCameraOpen) return;
    const videoEl = faceVideoRef.current;
    const stream = faceStreamRef.current;
    if (!videoEl || !stream) return;
    videoEl.srcObject = stream;
    videoEl.play().catch(() => { });
  }, [faceCameraOpen]);

  const startFaceCamera = async () => {
    setFaceScanError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setFaceScanError('Camera is unavailable in this browser. Switch to "Upload Selfie" instead.');
      return;
    }
    try {
      stopFaceCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'user' }, width: { ideal: 720 }, height: { ideal: 720 } },
        audio: false
      });
      faceStreamRef.current = stream;
      setFaceCameraOpen(true);
    } catch (err: any) {
      setFaceScanError(err?.message || 'Camera access denied. Use "Upload Selfie" to upload a clear face photo.');
    }
  };

  const runFaceMatchWorkflow = async (source: HTMLCanvasElement | string, previewDataUrl?: string) => {
    if (!effectiveGuestToken) {
      setFaceScanError('Active guest pass not found.');
      return;
    }
    setFaceScanError('');
    setFaceScanProgress(null);
    if (previewDataUrl) setSelfiePreviewUrl(previewDataUrl);

    try {
      setFaceScanStage('models');
      await loadFaceModels();

      setFaceScanStage('selfie');
      const selfieDescriptors = await extractSingleFaceDescriptors(source);
      if (!selfieDescriptors.length) {
        throw new Error('Could not detect a clear face in your selfie. Try better lighting or a front-facing photo.');
      }

      const idxRes = await fetch(`/api/v1/guest/access/${encodeURIComponent(effectiveGuestToken)}/face-index`, {
        cache: 'no-store'
      });
      const idxData = await idxRes.json();
      if (!idxRes.ok) throw new Error(idxData.error || 'Failed to read event face index');

      const pendingIds = (idxData.items || []).filter((it: any) => !it.hasFaceIndex).map((it: any) => it.id);
      const itemById = new Map<string, any>();
      for (const gi of guestData?.items || []) {
        itemById.set(gi.id, gi);
      }

      let newDescriptors: Array<{ mediaId: string; descriptors: number[][]; boxes?: any[] }> = [];
      if (pendingIds.length > 0) {
        setFaceScanStage('indexing');
        newDescriptors = await indexEventFacesBatch(
          pendingIds,
          id => {
            const gi = itemById.get(id);
            return {
              thumbUrl: gi?.thumbnailUrl || gi?.directThumbnailUrl,
              previewUrl: gi?.previewUrl || gi?.directPreviewUrl
            };
          },
          (done, total) => setFaceScanProgress({ done, total })
        );
      }

      setFaceScanStage('matching');
      const matchRes = await fetch(`/api/v1/guest/access/${encodeURIComponent(effectiveGuestToken)}/face-match`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          selfieDescriptors,
          newDescriptors
        })
      });
      const matchData = await matchRes.json();
      if (!matchRes.ok) throw new Error(matchData.error || 'Face matching failed');

      const matchedIds: string[] = Array.isArray(matchData.matchedMediaIds) ? matchData.matchedMediaIds : [];
      const distancesMap: Record<string, number> =
        matchData.matchDistances && typeof matchData.matchDistances === 'object' ? matchData.matchDistances : {};
      setFaceMatchToken(matchData.faceMatchToken || null);
      setMatchedMediaIds(matchedIds);
      setMatchDistances(distancesMap);
      setFaceScanStage('done');
      setFaceFilterTab('mine');
      setSelectedGuestClusterId(matchedIds.length > 0 ? '__ME__' : null);
      void loadGuestFaceClusters(effectiveGuestToken);

      try {
        sessionStorage.setItem(
          `pixlix_guest_face_${effectiveGuestToken}`,
          JSON.stringify({
            faceMatchToken: matchData.faceMatchToken,
            matchedMediaIds: matchedIds,
            matchDistances: distancesMap,
            selfiePreviewUrl: previewDataUrl || selfiePreviewUrl || null
          })
        );
      } catch { }

      stopFaceCamera();
      setShowFaceModal(false);
      if (matchedIds.length > 0) {
        try { confetti({ particleCount: 45, spread: 60, origin: { y: 0.7 } }); } catch { }
        showToast(`Found ${matchedIds.length} photo(s) with you at ₹${samePersonPrice}/pic!`);
      } else {
        showToast(`No matching photos found yet — other people's photos remain ₹${otherPersonPrice}/pic.`, 'error');
      }
    } catch (err: any) {
      setFaceScanError(err?.message || 'Face scan failed');
      setFaceScanStage('idle');
    }
  };

  const handleCaptureSelfieSnapshot = async () => {
    const video = faceVideoRef.current;
    if (!video || video.readyState < 2) {
      setFaceScanError('Camera is still warming up. Wait a moment and tap Capture.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    stopFaceCamera();
    await runFaceMatchWorkflow(canvas, dataUrl);
  };

  const handleUploadSelfieFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    try {
      await runFaceMatchWorkflow(objectUrl, objectUrl);
    } finally {
      // Keep preview valid while in session via state? Convert small thumbnail or keep objectUrl until reload
    }
  };

  const handleSelectMyPhotos = () => {
    const myUnpaidIds = enrichedGuestItems
      .filter((i: any) => i.isMyPhoto && !purchasedDownloadUrls[i.id])
      .map((i: any) => i.id);
    if (myUnpaidIds.length === 0) {
      const myAllIds = enrichedGuestItems.filter((i: any) => i.isMyPhoto).map((i: any) => i.id);
      if (myAllIds.length === 0) {
        showToast('No matched photos yet — tap Find My Photos first!');
        return;
      }
      setSelectionMode(true);
      setSelectedMediaIds(myAllIds);
      return;
    }
    setSelectionMode(true);
    setSelectedMediaIds(myUnpaidIds);
  };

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
    const itemsToProcess = enrichedGuestItems.filter((m: any) => selectedSet.has(m.id));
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
    const isLoggedInUser = Boolean(currentUser);
    const detectedPreview = parseScannedOrTypedCode(tokenInput);
    const submitLabel = verifyingAccess
      ? 'Verifying...'
      : !isLoggedInUser
        ? 'Open Guest Gallery →'
        : detectedPreview.kind === 'social'
          ? detectedPreview.postId && !detectedPreview.profileKey
            ? 'Open Pixligram Post →'
            : 'Open User Profile →'
          : detectedPreview.kind === 'event'
            ? 'Open Event Gallery →'
            : detectedPreview.kind === 'guest'
              ? 'Open Guest Gallery →'
              : 'Open →';

    return (
      <div className="max-w-lg mx-auto my-8 sm:my-12 px-4">
        <div className="p-6 sm:p-8 bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500/20 to-cyan-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
                <ScanBarcode className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-white">
                  {isLoggedInUser ? 'Barcode & QR Scanner' : 'Barcode & QR Access'}
                </h2>
                <p className="text-slate-400 text-xs mt-0.5">
                  {isLoggedInUser
                    ? 'Scan Barcode/QR or enter User ID, Event ID, or Guest Token'
                    : 'Scan a Barcode/QR code or enter your Guest Token'}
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
                  <Camera className="w-4 h-4" /> Scan Barcode / QR with Camera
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
                <span>Barcode / QR Image</span>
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
                  Point camera at QR code...
                </span>
              </div>
            )}

            {scannerError && (
              <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-800/60 text-[11px] text-rose-300">
                {scannerError}
              </div>
            )}
          </div>

          <form onSubmit={e => { e.preventDefault(); handleValidateToken(tokenInput); }} autoComplete="off" className="space-y-4">
            <div>
              <label className="text-xs text-slate-300 font-medium">
                {isLoggedInUser ? 'User ID, Event ID, or Guest Token' : 'Guest Token'}
              </label>
              <div className="relative mt-1.5">
                <input
                  type="text"
                  name="pixlix_guest_token"
                  autoComplete="off"
                  data-lpignore="true"
                  placeholder={isLoggedInUser ? 'Enter @username, Event ID, or QR link' : 'Enter guest token or QR link'}
                  value={tokenInput}
                  onChange={e => setTokenInput(e.target.value)}
                  className="w-full pl-4 pr-9 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white font-mono focus:outline-none focus:border-cyan-500"
                  required
                />
                {tokenInput && (
                  <button
                    type="button"
                    onClick={() => setTokenInput('')}
                    aria-label="Clear input"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
            <button
              type="submit"
              disabled={verifyingAccess}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-bold hover:brightness-110 disabled:opacity-60 flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/15"
            >
              {submitLabel}
            </button>
          </form>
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

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setFaceScanError('');
              if (faceScanStage === 'done') setFaceScanStage('idle');
              setShowFaceModal(true);
              void loadFaceModels().catch(() => { });
            }}
            className={`px-4 py-2.5 rounded-2xl text-xs font-extrabold inline-flex items-center gap-2 transition-all shadow-lg ${
              hasFaceVerification
                ? 'bg-emerald-500/15 border border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/25'
                : 'bg-gradient-to-r from-cyan-500 to-teal-500 text-slate-950 hover:brightness-110 shadow-cyan-500/20'
            }`}
          >
            {selfiePreviewUrl && hasFaceVerification ? (
              <img src={selfiePreviewUrl} alt="Me" className="w-5 h-5 rounded-full object-cover border border-emerald-400" />
            ) : (
              <ScanBarcode className="w-4 h-4" />
            )}
            <span>{hasFaceVerification ? `My Photos (${myPhotosCount}) • Rescan` : '✨ Find My Photos (Face AI)'}</span>
          </button>

          <div className="p-3 rounded-2xl bg-cyan-950/40 border border-cyan-800/40 text-xs text-cyan-300 text-right">
            <span className="text-[10px] text-slate-400 uppercase block font-semibold">
              {canDownload ? 'Smart Face Pricing' : 'View-Only Invite'}
            </span>
            <strong>
              {canDownload
                ? `₹${samePersonPrice} Your Photo • ₹${otherPersonPrice} Others`
                : 'Downloads Disabled'}
            </strong>
          </div>
          <button
            onClick={() => {
              setGuestData(null);
              setActiveGuestToken('');
              setFaceMatchToken(null);
              setMatchedMediaIds([]);
              setFaceFilterTab('all');
              setSelfiePreviewUrl(null);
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

      {/* 1.5 Google Photos-Style People Strip & Face AI Tier Bar */}
      {canDownload && (
        <div className="space-y-2.5">
          <PeopleClustersBar
            clusters={guestFaceClusters}
            totalPhotos={guestFaceTotalPhotos || (guestData?.items || []).filter((i: any) => i.type === 'photo').length}
            indexedCount={guestFaceIndexedCount}
            selectedClusterId={selectedGuestClusterId}
            onSelectCluster={cid => {
              setSelectedGuestClusterId(cid);
              if (cid === '__ME__') setFaceFilterTab('mine');
              else if (cid !== null) setFaceFilterTab('all');
            }}
            getMediaThumbUrl={mediaId => {
              const found = (guestData?.items || []).find((i: any) => i.id === mediaId);
              return found?.thumbnailUrl || found?.previewUrl || found?.directThumbnailUrl || null;
            }}
            indexing={indexingGuestPeople}
            progress={guestPeopleProgress}
            onRunIndex={handleGuestGroupAllFaces}
            matchedMediaIdSet={hasFaceVerification ? matchedMediaSet : undefined}
            mySelfiePreviewUrl={selfiePreviewUrl}
            onOpenFindMyFace={() => {
              setFaceScanError('');
              setFaceScanStage('idle');
              setShowFaceModal(true);
              void loadFaceModels().catch(() => { });
            }}
            samePersonPrice={samePersonPrice}
            otherPersonPrice={otherPersonPrice}
            isGuestPricingMode
          />

          {hasFaceVerification && (
            <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedGuestClusterId(null);
                    setFaceFilterTab('mine');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                    selectedGuestClusterId !== null && selectedGuestClusterId !== '__ME__'
                      ? 'bg-slate-950 text-emerald-300 border-emerald-800/50'
                      : faceFilterTab === 'mine' || selectedGuestClusterId === '__ME__'
                        ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-md shadow-emerald-500/20'
                        : 'bg-slate-950 text-emerald-300 border-emerald-800/50 hover:border-emerald-500/60'
                  }`}
                >
                  ✨ My Photos ({myPhotosCount}) • ₹{samePersonPrice}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedGuestClusterId(null);
                    setFaceFilterTab('others');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                    selectedGuestClusterId === null && faceFilterTab === 'others'
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-slate-950 text-amber-300 border-amber-800/50 hover:border-amber-500/60'
                  }`}
                >
                  Other People ({otherPhotosCount}) • ₹{otherPersonPrice}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedGuestClusterId(null);
                    setFaceFilterTab('all');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                    selectedGuestClusterId === null && faceFilterTab === 'all'
                      ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                      : 'bg-slate-950 text-slate-300 border-slate-800 hover:text-white'
                  }`}
                >
                  All ({enrichedGuestItems.length})
                </button>
              </div>
              {myPhotosCount > 0 && (
                <button
                  type="button"
                  onClick={handleSelectMyPhotos}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <CheckSquare className="w-3.5 h-3.5" /> Select My Photos ({myPhotosCount})
                </button>
              )}
            </div>
          )}
        </div>
      )}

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
        const selectedList = enrichedGuestItems.filter((m: any) => selectedSet.has(m.id));
        const unpaidList = selectedList.filter((m: any) => !purchasedDownloadUrls[m.id]);
        const totalDue = unpaidList.reduce((sum: number, m: any) => sum + Number(m.downloadPrice ?? otherPersonPrice), 0);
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
        <div className="p-12 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-3">
          <Camera className="w-10 h-10 text-slate-600 mx-auto" />
          <p className="text-sm font-bold text-white">
            {hasFaceVerification && faceFilterTab === 'mine'
              ? 'No photos matched your selfie'
              : 'No permitted media items found'}
          </p>
          <p className="text-xs text-slate-400">
            {hasFaceVerification && faceFilterTab === 'mine'
              ? 'Try scanning a clearer front-facing selfie, or switch tabs to browse other people\'s photos.'
              : 'Try selecting another category or check permissions with the event host.'}
          </p>
          {hasFaceVerification && faceFilterTab === 'mine' && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setFaceScanError('');
                  setFaceScanStage('idle');
                  setShowFaceModal(true);
                  void loadFaceModels().catch(() => { });
                }}
                className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold"
              >
                Rescan Face
              </button>
              <button
                type="button"
                onClick={() => setFaceFilterTab('all')}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-bold"
              >
                Show All Event Media
              </button>
            </div>
          )}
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
                  {hasFaceVerification && (
                    <span
                      className={`absolute bottom-11 left-2 z-20 px-2 py-0.5 rounded-md text-[10px] font-bold border backdrop-blur-sm ${
                        item.isMyPhoto
                          ? 'bg-emerald-950/90 text-emerald-300 border-emerald-500/50'
                          : 'bg-amber-950/85 text-amber-300 border-amber-500/40'
                      }`}
                    >
                      {item.isMyPhoto ? '✓ You' : `Other • ₹${item.downloadPrice}`}
                    </span>
                  )}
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
                      className={`px-2 py-0.5 rounded hover:brightness-110 font-bold text-[11px] ${
                        item.isMyPhoto
                          ? 'bg-emerald-400 text-slate-950'
                          : 'bg-amber-400 text-slate-950'
                      }`}
                    >
                      ₹{item.downloadPrice ?? otherPersonPrice}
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
          onDownloadError={(msg) => showToast(msg, 'error')}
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
          guestToken={effectiveGuestToken}
          faceMatchToken={faceMatchToken}
          onClose={() => {
            setShowPaymentModal(null);
            setShowBatchPaymentItems(null);
          }}
          onSuccess={handlePaymentSuccess}
        />
      )}

      {/* Google Photos-style Find My Photos Face AI Modal */}
      {showFaceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-in">
          <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden">
            <div className="p-5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Find My Photos (Face AI)</h3>
                  <p className="text-[11px] text-slate-400">
                    Your photos ₹{samePersonPrice}/pic • Other people ₹{otherPersonPrice}/pic
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopFaceCamera();
                  setShowFaceModal(false);
                }}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {faceScanError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{faceScanError}</span>
                </div>
              )}

              {faceScanStage !== 'idle' && faceScanStage !== 'done' ? (
                <div className="py-6 text-center space-y-3">
                  <RefreshCw className="w-9 h-9 text-cyan-400 animate-spin mx-auto" />
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-white">
                      {faceScanStage === 'models' && 'Loading Face Recognition AI...'}
                      {faceScanStage === 'selfie' && 'Reading your facial geometry...'}
                      {faceScanStage === 'indexing' &&
                        `Scanning event gallery (${faceScanProgress?.done || 0}/${faceScanProgress?.total || 0})...`}
                      {faceScanStage === 'matching' && 'Matching all solo & group photos...'}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Runs securely in your browser. Only numeric face vectors are matched.
                    </p>
                  </div>
                  {faceScanProgress && faceScanProgress.total > 0 && (
                    <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-300"
                        style={{ width: `${Math.round((faceScanProgress.done / faceScanProgress.total) * 100)}%` }}
                      />
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-950 border border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setFaceScanTab('camera');
                        setFaceScanError('');
                      }}
                      className={`py-2 rounded-lg text-xs font-bold transition-all ${
                        faceScanTab === 'camera'
                          ? 'bg-cyan-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Live Selfie Camera
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopFaceCamera();
                        setFaceScanTab('upload');
                        setFaceScanError('');
                      }}
                      className={`py-2 rounded-lg text-xs font-bold transition-all ${
                        faceScanTab === 'upload'
                          ? 'bg-cyan-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Upload 1 Photo
                    </button>
                  </div>

                  {faceScanTab === 'camera' ? (
                    <div className="space-y-3">
                      {!faceCameraOpen ? (
                        <div className="p-6 rounded-2xl bg-slate-950 border border-dashed border-slate-700 text-center space-y-3">
                          <Camera className="w-10 h-10 text-cyan-400 mx-auto" />
                          <p className="text-xs text-slate-300">
                            Look straight at your camera to instantly find every photo featuring you.
                          </p>
                          <button
                            type="button"
                            onClick={startFaceCamera}
                            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 text-slate-950 font-extrabold text-xs"
                          >
                            Start Camera
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="relative rounded-2xl overflow-hidden bg-black aspect-square max-h-72 mx-auto border border-cyan-500/40">
                            <video
                              ref={faceVideoRef}
                              autoPlay
                              playsInline
                              muted
                              className="w-full h-full object-cover scale-x-[-1]"
                            />
                            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                              <div className="w-44 h-56 rounded-full border-2 border-dashed border-cyan-400/80" />
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={handleCaptureSelfieSnapshot}
                              className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-extrabold text-xs"
                            >
                              Capture &amp; Find My Photos
                            </button>
                            <button
                              type="button"
                              onClick={stopFaceCamera}
                              className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold"
                            >
                              Stop
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-6 rounded-2xl bg-slate-950 border border-dashed border-slate-700 text-center space-y-3">
                      <UploadCloud className="w-10 h-10 text-cyan-400 mx-auto" />
                      <p className="text-xs text-slate-300">
                        Choose a clear solo selfie or portrait photo of yourself from your device.
                      </p>
                      <input
                        ref={faceFileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleUploadSelfieFile}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => faceFileInputRef.current?.click()}
                        className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-extrabold text-xs"
                      >
                        Choose Selfie Photo
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
