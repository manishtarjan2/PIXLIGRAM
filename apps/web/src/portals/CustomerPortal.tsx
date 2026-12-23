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
import { downloadMediaFile } from '../utils/mediaDownload';
import { EventCardsSkeleton, MediaGridSkeleton, LazyLoadSentinel } from '../components/SkeletonLoaders';
import { clusterFacesByPerson, indexEventFacesBatch, PersonCluster } from '../utils/faceMatcher';
import { PeopleClustersBar } from '../components/PeopleClustersBar';
import { DeleteConfirmModal, DeleteConfirmRequest } from '../components/DeleteConfirmModal';

export function CustomerPortal({ token, currentUser, onLoginSuccess, onLogout, initialMode = 'signin', onSwitchToStudio, initialEventCode = '', initialOpenEvent = null, onClearOpenEvent, actionSignal, onActiveEventChange, showToast }: any) {
  const activeAuthToken = token || (typeof window !== 'undefined' ? localStorage.getItem('pixnex_token') : null);
  const isCustomerAccount = Boolean(
    currentUser?.role === 'customer' &&
    activeAuthToken &&
    currentUser?.email &&
    !currentUser?.isDirectEventSession
  );
  const [eventCode, setEventCode] = useState(initialEventCode);
  const [password, setPassword] = useState('');
  const linkEventInputRef = useRef<HTMLInputElement | null>(null);
  const [session, setSession] = useState<any>(() => {
    if (currentUser?.role === 'customer' && currentUser?.event && (!currentUser?.email || currentUser?.isDirectEventSession) && activeAuthToken) {
      return { token: activeAuthToken, event: currentUser.event };
    }
    return null;
  });
  const custCacheId = isCustomerAccount && currentUser?.id ? String(currentUser.id) : '';
  const [linkedEvents, setLinkedEvents] = useState<any[]>(() => {
    try {
      if (!custCacheId) return [];
      const raw = sessionStorage.getItem(`pixlix_cust_events_${custCacheId}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [pendingInvites, setPendingInvites] = useState<any[]>(() => {
    try {
      if (!custCacheId) return [];
      const raw = sessionStorage.getItem(`pixlix_cust_invites_${custCacheId}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [respondingInviteId, setRespondingInviteId] = useState<string | null>(null);
  const [loadingLinkedEvents, setLoadingLinkedEvents] = useState(false);
  const [loadingGalleryMedia, setLoadingGalleryMedia] = useState(false);
  const [visibleGalleryCount, setVisibleGalleryCount] = useState(120);
  const [linkingEvent, setLinkingEvent] = useState(false);
  const [media, setMedia] = useState<any[]>([]);
  const [shares, setShares] = useState<any[]>([]);
  const [activity, setActivity] = useState<any>(null);

  const loadLinkedEvents = async (tok: string, forceFresh = false) => {
    if (linkedEvents.length === 0) setLoadingLinkedEvents(true);
    try {
      const qs = forceFresh ? `?fresh=1&_t=${Date.now()}` : '';
      const [evRes, invRes] = await Promise.all([
        fetch(`/api/v1/customer/my-events${qs}`, { headers: { Authorization: `Bearer ${tok}` }, cache: 'no-store' }),
        fetch(`/api/v1/customer/event-invites${qs}`, { headers: { Authorization: `Bearer ${tok}` }, cache: 'no-store' })
      ]);
      if (evRes.ok) {
        const rows = await evRes.json();
        const safeRows = Array.isArray(rows) ? rows : [];
        setLinkedEvents(safeRows);
        if (custCacheId) {
          try { sessionStorage.setItem(`pixlix_cust_events_${custCacheId}`, JSON.stringify(safeRows)); } catch { }
        }
      }
      if (invRes.ok) {
        const invRows = await invRes.json();
        const safeInv = Array.isArray(invRows) ? invRows : [];
        setPendingInvites(safeInv);
        if (custCacheId) {
          try { sessionStorage.setItem(`pixlix_cust_invites_${custCacheId}`, JSON.stringify(safeInv)); } catch { }
        }
      }
    } catch (e) { } finally {
      setLoadingLinkedEvents(false);
    }
  };

  const handleRespondEventInvite = async (eventId: string, action: 'accept' | 'decline') => {
    if (!activeAuthToken) return;
    setRespondingInviteId(eventId);
    try {
      const res = await fetch(`/api/v1/customer/event-invites/${encodeURIComponent(eventId)}/respond`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeAuthToken}`
        },
        body: JSON.stringify({ action })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update invite');
      showToast(action === 'accept' ? `Accepted & linked "${data.event?.title || 'Event Gallery'}"!` : 'Invitation declined.');
      await loadLinkedEvents(activeAuthToken);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setRespondingInviteId(null);
    }
  };

  // Pre-fill event code if coming from direct link /?event=PX-... or QR Scanner
  useEffect(() => {
    if (initialEventCode) {
      setEventCode(initialEventCode);
    }
  }, [initialEventCode]);

  useEffect(() => {
    if (initialOpenEvent && activeAuthToken) {
      setSession({ token: activeAuthToken, event: initialOpenEvent });
      onClearOpenEvent?.();
    }
  }, [initialOpenEvent, activeAuthToken]);

  // Auto-sync session or fetch linked galleries when customer logs in
  useEffect(() => {
    if (currentUser?.role === 'customer' && activeAuthToken) {
      if (currentUser?.email && !currentUser?.isDirectEventSession) {
        loadLinkedEvents(activeAuthToken);
        const refreshCustomerData = () => {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
          loadLinkedEvents(activeAuthToken);
        };
        const interval = setInterval(refreshCustomerData, 45000);
        window.addEventListener('focus', refreshCustomerData);
        return () => {
          clearInterval(interval);
          window.removeEventListener('focus', refreshCustomerData);
        };
      } else if (currentUser?.event) {
        setSession({ token: activeAuthToken, event: currentUser.event });
      }
    } else if (!currentUser) {
      setSession(null);
      setLinkedEvents([]);
    }
  }, [currentUser, activeAuthToken]);

  useEffect(() => {
    setSelectedMediaIds([]);
    setSelectionMode(false);
    setCustFaceClusters([]);
    setSelectedCustClusterId(null);
    setCustFaceIndexedCount(0);
    if (session?.event?.id && session?.token) {
      loadEventGallery(session.event.id);
      loadGuestShares(session.event.id, session.token);
      loadActivity(session.event.id, session.token);
      void loadCustomerFaceClusters(session.event.id, session.token);
    }
  }, [session?.event?.id, session?.token]);

  useEffect(() => {
    onActiveEventChange?.(session?.event || null);
  }, [session?.event?.id]);

  useEffect(() => {
    return () => {
      onActiveEventChange?.(null);
    };
  }, []);

  // Filter & Search state
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedMediaType, setSelectedMediaType] = useState<'all' | 'photo' | 'video'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedPhotoModal, setSelectedPhotoModal] = useState<any>(null);
  const [selectedMediaIds, setSelectedMediaIds] = useState<string[]>([]);
  const [selectionMode, setSelectionMode] = useState(false);
  const [downloadingBatch, setDownloadingBatch] = useState(false);
  const [downloadProgressText, setDownloadProgressText] = useState('');

  // Google Photos-style People Face Clustering
  const [custFaceClusters, setCustFaceClusters] = useState<PersonCluster[]>([]);
  const [selectedCustClusterId, setSelectedCustClusterId] = useState<string | null>(null);
  const [custFaceTotalPhotos, setCustFaceTotalPhotos] = useState<number>(0);
  const [custFaceIndexedCount, setCustFaceIndexedCount] = useState<number>(0);
  const [indexingCustFaces, setIndexingCustFaces] = useState<boolean>(false);
  const [custFaceProgress, setCustFaceProgress] = useState<{ done: number; total: number } | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmRequest | null>(null);

  // Generate Guest Share State (SRS 4.5)
  const [shareTitle, setShareTitle] = useState('Family & Relatives Guest Code');
  const [canViewPhotos, setCanViewPhotos] = useState(true);
  const [canViewVideos, setCanViewVideos] = useState(true);
  const [canDownload, setCanDownload] = useState(true);
  const [expiresInDays, setExpiresInDays] = useState(30);
  const [createdShare, setCreatedShare] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'gallery' | 'shares' | 'activity'>('gallery');

  useEffect(() => {
    if (!actionSignal || !actionSignal.nonce) return;
    if (actionSignal.action === 'galleries') {
      if (isCustomerAccount) {
        setSession(null);
      } else {
        onLogout?.();
      }
    } else if (actionSignal.action === 'link') {
      setSession(null);
      setTimeout(() => {
        linkEventInputRef.current?.focus();
        linkEventInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
    } else if (actionSignal.action === 'refresh') {
      if (activeAuthToken && isCustomerAccount) {
        loadLinkedEvents(activeAuthToken, true);
      }
      if (session?.event?.id && session?.token) {
        loadEventGallery(session.event.id, true);
        loadGuestShares(session.event.id, session.token);
        loadActivity(session.event.id, session.token);
      }
      showToast('Refreshed event data');
    } else if (
      (actionSignal.action === 'gallery' || actionSignal.action === 'shares' || actionSignal.action === 'activity') &&
      session?.event?.id
    ) {
      setActiveTab(actionSignal.action);
    }
  }, [actionSignal?.nonce]);

  const handleLinkEventToAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAuthToken) return;
    setLinkingEvent(true);
    try {
      let code = eventCode.trim().toUpperCase();
      if (/^\d{6}$/.test(code)) code = `PX-${code}`;
      const res = await fetch('/api/v1/customer/link-event', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeAuthToken}`
        },
        body: JSON.stringify({ eventCode: code, password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not link event gallery');

      setEventCode('');
      setPassword('');
      await loadLinkedEvents(activeAuthToken, true);
      showToast(`Photo gallery "${data.event.title}" linked to your account!`);
    } catch (err: any) {
      showToast(err.message || 'Failed to link gallery', 'error');
    } finally {
      setLinkingEvent(false);
    }
  };

  const handleUnlinkEvent = (evt: any) => {
    if (!activeAuthToken) return;
    setDeleteConfirm({
      title: `Unlink "${evt.title}"?`,
      description: `Remove "${evt.title}" (${evt.publicCode}) from your account? You can re-link it anytime using the event code and password.`,
      confirmButtonLabel: 'Unlink Gallery',
      onConfirm: async () => {
        try {
          const res = await fetch(`/api/v1/customer/link-event/${evt.id}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${activeAuthToken}` }
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Failed to unlink gallery');
          if (session?.event?.id === evt.id) setSession(null);
          await loadLinkedEvents(activeAuthToken, true);
          showToast('Gallery unlinked from your account.');
        } catch (err: any) {
          showToast(err.message, 'error');
        }
      }
    });
  };

  const openLinkedEvent = (evt: any) => {
    if (!activeAuthToken) {
      showToast('Please sign in again to view this gallery.', 'error');
      return;
    }
    setSelectedCategory('all');
    setSelectedMediaType('all');
    setSearchQuery('');
    setActiveTab('gallery');
    setSession({ token: activeAuthToken, event: evt });
  };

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
      if (onLoginSuccess) {
        onLoginSuccess(data.token, data.user || {
          id: `cust_${data.event.id}`,
          name: data.event.title,
          role: 'customer',
          isDirectEventSession: true,
          event: data.event
        });
      }
      showToast(`Welcome! Viewing "${data.event.title}"`);
      loadEventGallery(data.event.id);
      loadGuestShares(data.event.id, data.token);
      loadActivity(data.event.id, data.token);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const loadEventGallery = async (eventId: string, forceFresh = false) => {
    let hadCached = false;
    try {
      const raw = sessionStorage.getItem(`pixlix_evt_media_${eventId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMedia(parsed);
          hadCached = true;
        }
      }
    } catch { }
    if (!hadCached) setLoadingGalleryMedia(true);
    try {
      const qs = forceFresh ? `?fresh=1&_t=${Date.now()}` : `?_t=${Date.now()}`;
      const res = await fetch(`/api/v1/events/${encodeURIComponent(eventId)}/media${qs}`, { cache: 'no-store' });
      if (res.ok) {
        const rows = await res.json();
        const safe = Array.isArray(rows) ? rows : [];
        setMedia(safe);
        try { sessionStorage.setItem(`pixlix_evt_media_${eventId}`, JSON.stringify(safe)); } catch { }
      }
    } catch (e) { } finally {
      setLoadingGalleryMedia(false);
    }
  };

  const loadGuestShares = async (eventId: string, tok: string) => {
    try {
      const res = await fetch(`/api/v1/events/${encodeURIComponent(eventId)}/guest-shares?_t=${Date.now()}`, {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${tok}` }
      });
      if (res.ok) setShares(await res.json());
    } catch (e) { }
  };

  const loadActivity = async (eventId: string, tok: string) => {
    try {
      const res = await fetch(`/api/v1/customer/events/${encodeURIComponent(eventId)}/activity?_t=${Date.now()}`, {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${tok}` }
      });
      if (res.ok) setActivity(await res.json());
    } catch (e) { }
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
      const res = await fetch(`/api/v1/guest-shares/${shareId}/revoke`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${session.token}` }
      });
      if (!res.ok) throw new Error('Failed to revoke access');
      setCreatedShare((prev: any) => (prev?.id === shareId ? null : prev));
      setShares(prev => prev.map(s => (s.id === shareId ? { ...s, revoked_at: new Date().toISOString() } : s)));
      showToast('Guest code & QR revoked immediately.');
      loadGuestShares(session.event.id, session.token);
      loadActivity(session.event.id, session.token);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleActivateShare = async (shareId: string) => {
    try {
      const res = await fetch(`/api/v1/guest-shares/${shareId}/activate`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${session.token}` }
      });
      if (!res.ok) throw new Error('Failed to re-activate guest link');
      setShares(prev => prev.map(s => (s.id === shareId ? { ...s, revoked_at: null } : s)));
      showToast('Guest link is Active again!');
      loadGuestShares(session.event.id, session.token);
      loadActivity(session.event.id, session.token);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteShare = (shareId: string) => {
    setDeleteConfirm({
      title: 'Delete Guest Invite & QR',
      description: 'Permanently delete this guest invite link & QR code? Relatives using this link will lose access immediately.',
      confirmButtonLabel: 'Delete Link',
      onConfirm: async () => {
        try {
          const res = await fetch(`/api/v1/guest-shares/${shareId}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${session.token}` }
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || 'Failed to delete guest link');
          setCreatedShare((prev: any) => (prev?.id === shareId ? null : prev));
          setShares(prev => prev.filter(s => s.id !== shareId));
          showToast('Guest invite & QR deleted permanently.');
          loadGuestShares(session.event.id, session.token);
          loadActivity(session.event.id, session.token);
        } catch (err: any) {
          showToast(err.message, 'error');
        }
      }
    });
  };

  const loadCustomerFaceClusters = async (eventId: string, authTok: string) => {
    try {
      const res = await fetch(`/api/v1/events/${eventId}/face-index`, {
        headers: { Authorization: `Bearer ${authTok}` },
        cache: 'no-store'
      });
      if (!res.ok) return;
      const data = await res.json();
      setCustFaceTotalPhotos(Number(data.totalPhotos || 0));
      setCustFaceIndexedCount(Number(data.indexedCount || 0));
      const entries = (data.items || [])
        .filter((i: any) => i.hasFaceIndex && Array.isArray(i.descriptors) && i.descriptors.length > 0)
        .map((i: any) => ({ mediaId: i.mediaId, descriptors: i.descriptors, boxes: i.boxes }));
      setCustFaceClusters(entries.length > 0 ? clusterFacesByPerson(entries) : []);
    } catch { }
  };

  const handleRunCustomerFaceIndex = async () => {
    if (!session?.event?.id || !session?.token || indexingCustFaces) return;
    setIndexingCustFaces(true);
    setCustFaceProgress(null);
    try {
      const idxRes = await fetch(`/api/v1/events/${session.event.id}/face-index`, {
        headers: { Authorization: `Bearer ${session.token}` },
        cache: 'no-store'
      });
      const idxData = await idxRes.json();
      if (!idxRes.ok) throw new Error(idxData.error || 'Failed to read event face index');
      const pendingIds = (idxData.items || []).filter((it: any) => !it.hasFaceIndex).map((it: any) => it.mediaId);
      if (pendingIds.length > 0) {
        const byId = new Map<string, any>(media.map(m => [m.id, m]));
        const extracted = await indexEventFacesBatch(
          pendingIds,
          id => {
            const m = byId.get(id);
            return {
              thumbUrl: m?.thumbnailUrl || m?.directThumbnailUrl,
              previewUrl: m?.previewUrl || m?.directPreviewUrl
            };
          },
          (done, total) => setCustFaceProgress({ done, total })
        );
        if (extracted.length > 0) {
          await fetch(`/api/v1/events/${session.event.id}/face-index`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
            body: JSON.stringify({ items: extracted })
          });
        }
      }
      await loadCustomerFaceClusters(session.event.id, session.token);
      showToast('People face grouping ready!');
    } catch (err: any) {
      showToast(err?.message || 'Face indexing failed', 'error');
    } finally {
      setIndexingCustFaces(false);
      setCustFaceProgress(null);
    }
  };

  const folderNames = Array.from(new Set(media.map(m => m.folder_name || 'All').filter(f => f && f !== 'All')));
  const folderOptions = ['all', ...folderNames];
  const custClusterSet = selectedCustClusterId
    ? new Set(custFaceClusters.find(c => c.clusterId === selectedCustClusterId)?.mediaIds || [])
    : null;

  // Filter media based on selected folder, photo/video type, person cluster, and search
  const filteredMedia = media.filter(item => {
    if (custClusterSet && !custClusterSet.has(item.id)) return false;
    const matchesSearch = item.original_filename.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;
    const matchesFolder = selectedCategory === 'all' || (item.folder_name || 'All') === selectedCategory;
    if (!matchesFolder) return false;
    if (selectedMediaType !== 'all' && item.type !== selectedMediaType) return false;
    return true;
  });

  const toggleMediaSelection = (mediaId: string) => {
    setSelectedMediaIds(prev =>
      prev.includes(mediaId) ? prev.filter(id => id !== mediaId) : [...prev, mediaId]
    );
  };

  const allFilteredSelected =
    filteredMedia.length > 0 && filteredMedia.every(m => selectedMediaIds.includes(m.id));

  const handleToggleSelectAll = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredMedia.map(m => m.id));
      setSelectedMediaIds(prev => prev.filter(id => !filteredSet.has(id)));
    } else {
      const merged = new Set(selectedMediaIds);
      for (const m of filteredMedia) merged.add(m.id);
      setSelectedMediaIds(Array.from(merged));
    }
  };

  const handleBatchDownload = async () => {
    if (!session?.token || selectedMediaIds.length === 0 || downloadingBatch) return;
    const selectedSet = new Set(selectedMediaIds);
    const itemsToDownload = media.filter(m => selectedSet.has(m.id));
    if (itemsToDownload.length === 0) return;

    setDownloadingBatch(true);
    let successCount = 0;
    let failCount = 0;
    try {
      for (let i = 0; i < itemsToDownload.length; i++) {
        const item = itemsToDownload[i];
        setDownloadProgressText(`Downloading ${i + 1} / ${itemsToDownload.length}...`);
        try {
          const url = `/api/v1/customer/media/${encodeURIComponent(item.id)}/original?token=${encodeURIComponent(session.token)}`;
          await downloadMediaFile(url, item.original_filename || `PixLix_${item.id}`, {
            expectedSize: item.size,
            onProgress: (pct) => setDownloadProgressText(`Downloading ${i + 1} / ${itemsToDownload.length} (${pct}%)...`)
          });
          successCount++;
          if (i < itemsToDownload.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 220));
          }
        } catch (err: any) {
          failCount++;
          if (itemsToDownload.length === 1 && err?.message) {
            showToast(err.message, 'error');
          }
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

  if (!session) {
    if (isCustomerAccount) {
      return (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
          {/* Customer Account Header */}
          <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950/60 border border-cyan-800/40 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" /> Signed In as Customer
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight truncate">
                Welcome, {currentUser.name}
              </h2>
              <p className="text-xs sm:text-sm text-slate-400">
                {currentUser.email} • Link your wedding or event photo galleries below to browse, find your faces, and download anytime.
              </p>
            </div>
            <button
              type="button"
              onClick={() => loadLinkedEvents(activeAuthToken, true)}
              className="self-start sm:self-center px-4 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 text-slate-200 hover:text-white hover:border-cyan-500/50 text-xs font-bold flex items-center gap-2 shrink-0 transition-all"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingLinkedEvents ? 'animate-spin' : ''}`} />
              Refresh Galleries
            </button>
          </div>

          {/* Horizontal Compact Link Photo Gallery Bar */}
          <div className="p-4 sm:p-5 bg-slate-900/95 border border-slate-800 rounded-3xl shadow-xl space-y-3.5">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
                <Link2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-white">Link New Photo Gallery</h3>
                <p className="text-[11px] sm:text-xs text-slate-400">Enter your studio&apos;s Event Code and Master Password to connect another event</p>
              </div>
            </div>

            <form onSubmit={handleLinkEventToAccount} autoComplete="off" className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-4">
                <label className="text-xs text-slate-300 font-semibold block mb-1">Event Code</label>
                <input
                  ref={linkEventInputRef}
                  type="text"
                  name="pixlix_event_code"
                  autoComplete="off"
                  data-lpignore="true"
                  placeholder="e.g. PX-123456"
                  value={eventCode}
                  onChange={e => setEventCode(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white uppercase font-mono tracking-wider focus:outline-none focus:border-cyan-500"
                  required
                />
              </div>
              <div className="md:col-span-5">
                <label className="text-xs text-slate-300 font-semibold block mb-1">Master Event Password</label>
                <PasswordInput
                  name="pixlix_event_master_pin"
                  autoComplete="new-password"
                  data-lpignore="true"
                  placeholder="Enter event master password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  inputClassName="w-full py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
                  required
                />
              </div>
              <div className="md:col-span-3">
                <button
                  type="submit"
                  disabled={linkingEvent}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-bold hover:brightness-110 disabled:opacity-60 flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20 text-sm transition-all"
                >
                  <Link2 className="w-4 h-4 shrink-0" />
                  <span className="truncate">{linkingEvent ? 'Linking...' : 'Link Gallery'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Pending Studio @username Invitations */}
          {pendingInvites.length > 0 && (
            <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-br from-fuchsia-950/35 via-slate-900 to-cyan-950/35 border border-fuchsia-500/40 shadow-xl space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-fuchsia-400" />
                  Pending Studio Gallery Invitations ({pendingInvites.length})
                </h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pendingInvites.map((inv: any) => (
                  <div key={inv.id} className="p-3.5 rounded-2xl bg-slate-950/85 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{inv.title}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className="text-cyan-300 font-semibold">{inv.studioName}</span>
                        <span>•</span>
                        <span className="font-mono text-fuchsia-300">{inv.publicCode}</span>
                        <span>•</span>
                        <span>{inv.photo_count ?? 0} Photos, {inv.video_count ?? 0} Videos</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={respondingInviteId === inv.eventId}
                        onClick={() => handleRespondEventInvite(inv.eventId, 'accept')}
                        className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-fuchsia-500 text-white font-bold text-xs hover:brightness-110 disabled:opacity-50"
                      >
                        Accept &amp; Link
                      </button>
                      <button
                        type="button"
                        disabled={respondingInviteId === inv.eventId}
                        onClick={() => handleRespondEventInvite(inv.eventId, 'decline')}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold disabled:opacity-50"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Full-Width Linked Photo Galleries Grid */}
          <div className="space-y-4">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-lg sm:text-xl font-extrabold text-white flex items-center gap-2.5">
                <ImageIcon className="w-5 h-5 text-cyan-400" />
                Your Linked Photo Galleries ({linkedEvents.length})
              </h3>
            </div>

            {loadingLinkedEvents && linkedEvents.length === 0 ? (
              <EventCardsSkeleton count={3} />
            ) : linkedEvents.length === 0 ? (
              <div className="p-10 rounded-3xl bg-slate-900/60 border border-dashed border-slate-700 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-slate-800 flex items-center justify-center mx-auto text-slate-400">
                  <Camera className="w-6 h-6" />
                </div>
                <div className="text-white font-bold text-base">No photo galleries linked yet</div>
                <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
                  Use the <strong className="text-cyan-400">Link New Photo Gallery</strong> bar above to connect your studio&apos;s Event Code and Master Password to your account.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {linkedEvents.map((evt: any) => (
                  <div
                    key={evt.id}
                    className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden hover:border-cyan-500/50 transition-all shadow-xl flex flex-col group"
                  >
                    <div
                      onClick={() => openLinkedEvent(evt)}
                      className="relative aspect-[16/10] bg-slate-950 overflow-hidden cursor-pointer"
                    >
                      {evt.coverUrl ? (
                        <img
                          src={evt.coverUrl}
                          alt={evt.title}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover object-[50%_22%] group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950/30 text-slate-500">
                          <Camera className="w-9 h-9 text-slate-600" />
                          <span className="text-[11px] font-medium">Awaiting media upload</span>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/25 to-transparent" />
                      <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-slate-950/85 backdrop-blur-md border border-cyan-500/35 text-cyan-300 font-mono text-[11px] font-bold">
                        {evt.publicCode}
                      </div>
                      {evt.remainingDays !== undefined && (
                        <span className={`absolute top-3 right-3 px-2.5 py-1 rounded-lg backdrop-blur-md font-mono text-[10px] font-bold border whitespace-nowrap ${
                          evt.remainingDays === 0
                            ? 'bg-rose-950/85 text-rose-300 border-rose-700/70'
                            : evt.remainingDays <= 3
                              ? 'bg-amber-950/85 text-amber-300 border-amber-700/70'
                              : 'bg-emerald-950/85 text-emerald-300 border-emerald-700/70'
                        }`}>
                          {evt.remainingDays === 0 ? 'Expired' : `Valid ${evt.remainingDays}d`}
                        </span>
                      )}
                      <div className="absolute bottom-3 left-3.5 right-3.5">
                        <h4 className="text-base font-bold text-white truncate">{evt.title}</h4>
                        <p className="text-[11px] text-slate-300 truncate">
                          {evt.venue || 'Venue'} • {evt.eventDate || 'Event'}
                        </p>
                      </div>
                    </div>

                    <div className="p-4 flex flex-col gap-3 flex-1 justify-between">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 whitespace-nowrap font-semibold">
                            <ImageIcon className="w-3.5 h-3.5 text-cyan-400 shrink-0" /> {evt.photo_count ?? 0} Photos
                          </span>
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 whitespace-nowrap font-semibold">
                            <Film className="w-3.5 h-3.5 text-purple-400 shrink-0" /> {evt.video_count ?? 0} Videos
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openLinkedEvent(evt)}
                          className="flex-1 py-2.5 px-3 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs hover:brightness-110 flex items-center justify-center gap-1.5 shadow-md shadow-cyan-500/20"
                        >
                          Open Gallery <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUnlinkEvent(evt)}
                          title="Unlink gallery from account"
                          className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-400 hover:text-rose-400 hover:border-rose-500/40 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <DeleteConfirmModal request={deleteConfirm} onClose={() => setDeleteConfirm(null)} />
        </div>
      );
    }

    return (
      <CustomerAuthPage
        onLoginSuccess={onLoginSuccess}
        showToast={showToast}
        initialMode={initialMode}
        initialEventCode={initialEventCode}
        onSwitchToStudio={onSwitchToStudio}
      />
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
      {/* 1. Header Hero Banner with Master Credentials & Quick Actions (SRS 4.5) */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950 border border-cyan-800/40 shadow-2xl flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
        <div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {isCustomerAccount ? (
              <button
                type="button"
                onClick={() => setSession(null)}
                className="px-3 py-1 rounded-lg bg-slate-950/90 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-cyan-400" /> My Linked Galleries
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSession(null);
                  onLogout?.(true);
                }}
                className="px-3 py-1 rounded-lg bg-slate-950/90 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5 text-rose-400" /> Exit Event
              </button>
            )}
            <span className="px-3 py-1 rounded-lg bg-cyan-500/20 text-cyan-300 font-mono text-xs font-bold border border-cyan-500/30">
              {session.event.publicCode}
            </span>
            <span className="px-2.5 py-0.5 rounded text-[11px] font-semibold bg-emerald-950 text-emerald-400 border border-emerald-800">
              Master Access Active
            </span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-white mt-2 tracking-tight">{session.event.title}</h2>
          <p className="text-sm text-slate-400 mt-1 flex flex-wrap items-center gap-2">
            <span>📍 {session.event.venue || 'Jaipur'}</span>
            <span>•</span>
            <span>📅 {session.event.eventDate}</span>
            {session.event.remainingDays !== undefined && (
              <>
                <span>•</span>
                <span className={`px-2 py-0.5 rounded-md text-xs font-mono font-bold border ${
                  session.event.remainingDays === 0
                    ? 'bg-rose-950 text-rose-300 border-rose-800'
                    : session.event.remainingDays <= 3
                      ? 'bg-amber-950 text-amber-300 border-amber-800'
                      : 'bg-emerald-950/70 text-emerald-300 border-emerald-800/70'
                }`}>
                  ⏳ {session.event.remainingDays === 0 ? 'Gallery Expired' : `Valid ${session.event.remainingDays} ${session.event.remainingDays === 1 ? 'day' : 'days'} left`}
                  {session.event.expiresAt ? ` (until ${new Date(session.event.expiresAt).toLocaleDateString()})` : ''}
                </span>
              </>
            )}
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
        </div>
      </div>

      {/* Navigation Sub-Tabs (SRS 4.5: Gallery, Guest Sharing, Download Activity) */}
      <div className="flex border-b border-slate-800 gap-2 overflow-x-auto no-scrollbar">
        <button
          onClick={() => setActiveTab('gallery')}
          className={`pb-3 px-3 sm:px-4 text-xs sm:text-sm font-semibold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap shrink-0 ${activeTab === 'gallery'
            ? 'border-cyan-500 text-cyan-400'
            : 'border-transparent text-slate-400 hover:text-white'
            }`}
        >
          <Camera className="w-4 h-4" /> Gallery & Categories ({media.length})
        </button>
        <button
          onClick={() => setActiveTab('shares')}
          className={`pb-3 px-3 sm:px-4 text-xs sm:text-sm font-semibold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap shrink-0 ${activeTab === 'shares'
            ? 'border-cyan-500 text-cyan-400'
            : 'border-transparent text-slate-400 hover:text-white'
            }`}
        >
          <QrCode className="w-4 h-4" /> Guest Sharing & QR ({shares.length})
        </button>
        <button
          onClick={() => setActiveTab('activity')}
          className={`pb-3 px-3 sm:px-4 text-xs sm:text-sm font-semibold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap shrink-0 ${activeTab === 'activity'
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
          {/* Google Photos-style People Strip */}
          {media.some(m => m.type === 'photo') && (
            <PeopleClustersBar
              clusters={custFaceClusters}
              totalPhotos={custFaceTotalPhotos || media.filter(m => m.type === 'photo').length}
              indexedCount={custFaceIndexedCount}
              selectedClusterId={selectedCustClusterId}
              onSelectCluster={setSelectedCustClusterId}
              getMediaThumbUrl={id => {
                const found = media.find(m => m.id === id);
                return found?.thumbnailUrl || found?.previewUrl || found?.directThumbnailUrl || null;
              }}
              indexing={indexingCustFaces}
              progress={custFaceProgress}
              onRunIndex={handleRunCustomerFaceIndex}
            />
          )}

          {/* Controls & Filter Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4 p-3 sm:p-4 rounded-2xl bg-slate-900 border border-slate-800">
            <div className="flex flex-nowrap items-center gap-1.5 sm:gap-2.5 w-full sm:w-auto">
              <MediaFilterDropdown
                selectedFolder={selectedCategory}
                onSelectFolder={setSelectedCategory}
                folders={folderOptions}
                items={media}
              />
              {(() => {
                const folderScoped = media.filter(item => selectedCategory === 'all' || (item.folder_name || 'All') === selectedCategory);
                return (
                  <SegmentedMediaSwitch
                    value={selectedMediaType}
                    onChange={setSelectedMediaType}
                    counts={{
                      all: folderScoped.length,
                      photo: folderScoped.filter(i => i.type === 'photo').length,
                      video: folderScoped.filter(i => i.type === 'video').length
                    }}
                  />
                );
              })()}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <input
                type="text"
                placeholder="Search ceremony, photo, or video..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="flex-1 sm:w-56 px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
              />
              {filteredMedia.length > 0 && (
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
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all inline-flex items-center gap-1.5 shrink-0 ${selectionMode || selectedMediaIds.length > 0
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

          {/* Multi-Select Batch Download Bar */}
          {(selectionMode || selectedMediaIds.length > 0) && filteredMedia.length > 0 && (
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
                  {allFilteredSelected ? 'Deselect All' : `Select All (${filteredMedia.length})`}
                </button>

                {selectedMediaIds.length > 0 && (
                  <button
                    type="button"
                    disabled={downloadingBatch}
                    onClick={handleBatchDownload}
                    className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:brightness-110 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-lg shadow-cyan-500/20"
                  >
                    <Download className={`w-3.5 h-3.5 ${downloadingBatch ? 'animate-bounce' : ''}`} />
                    <span>
                      {downloadingBatch
                        ? downloadProgressText || 'Downloading...'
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
          )}

          {/* Photo & Video Grid */}
          {loadingGalleryMedia && media.length === 0 ? (
            <MediaGridSkeleton count={10} />
          ) : filteredMedia.length === 0 ? (
            <div className="p-12 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-2">
              <Camera className="w-10 h-10 text-slate-600 mx-auto" />
              <p className="text-sm font-bold text-white">No photos or videos found</p>
              <p className="text-xs text-slate-400">Your studio hasn't uploaded media to this category yet, or try clearing the filter.</p>
            </div>
          ) : (
            <>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
              {filteredMedia.slice(0, visibleGalleryCount).map(m => {
                const isVid = m.type === 'video';
                const isSelected = selectedMediaIds.includes(m.id);
                return (
                  <div
                    key={m.id}
                    className={`group relative rounded-2xl overflow-hidden bg-slate-900 border transition-all shadow-md cursor-pointer ${isSelected
                      ? 'border-cyan-400 ring-2 ring-cyan-400/50'
                      : 'border-slate-800 hover:border-cyan-500/60'
                      }`}
                    onClick={() => {
                      if (selectionMode || selectedMediaIds.length > 0) {
                        toggleMediaSelection(m.id);
                      } else {
                        setSelectedPhotoModal(m);
                      }
                    }}
                  >
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        toggleMediaSelection(m.id);
                      }}
                      title={isSelected ? 'Deselect' : 'Select for download'}
                      aria-label={isSelected ? 'Deselect photo' : 'Select photo for download'}
                      className={`absolute top-2 right-2 z-30 p-1.5 rounded-lg backdrop-blur-md border transition-all ${isSelected
                        ? 'bg-cyan-500 text-slate-950 border-cyan-300 opacity-100 shadow-lg'
                        : selectionMode || selectedMediaIds.length > 0
                          ? 'bg-black/70 text-white border-white/30 opacity-100'
                          : 'bg-black/65 text-white/90 border-white/25 opacity-90 sm:opacity-0 sm:group-hover:opacity-100'
                        }`}
                    >
                      {isSelected ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                    </button>
                    <div className="relative aspect-[4/3] bg-slate-950 overflow-hidden">
                      {m.thumbnailUrl || m.previewUrl || m.thumbnail_key ? (
                        <img
                          src={m.thumbnailUrl || m.previewUrl || `/api/v1/storage/thumbnails/${m.thumbnail_key}`}
                          alt={m.original_filename}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover object-[50%_20%] group-hover:scale-105 transition-transform duration-300"
                          onError={(e) => {
                            const target = e.currentTarget;
                            if (target.src.includes('/storage/thumbnails/')) {
                              target.src = target.src.replace('/storage/thumbnails/', '/api/v1/storage/thumbnails/');
                            } else if (m.previewUrl && target.src !== m.previewUrl) {
                              target.src = m.previewUrl;
                            }
                          }}
                        />
                      ) : isVid ? (
                        <video
                          src={`${m.streamUrl || `/api/v1/media/${m.id}/stream`}?token=${encodeURIComponent(session.token)}#t=0.5`}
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
                            <Film className="w-3 h-3" /> {m.duration > 0 ? formatDuration(m.duration) : 'VIDEO'}
                          </span>
                          <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
                            <div className="w-11 h-11 rounded-full bg-black/70 border border-white/25 flex items-center justify-center text-white group-hover:scale-110 transition-transform">
                              <Play className="w-5 h-5 fill-white ml-0.5" />
                            </div>
                          </div>
                        </>
                      )}
                    </div>

                    <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/95 via-black/70 to-transparent flex flex-col justify-end p-2.5 sm:p-3">
                      <span className="text-white text-xs font-semibold truncate">{m.original_filename}</span>
                      <div className="flex items-center justify-between mt-1 text-[11px] text-slate-300">
                        <span className="capitalize">{m.folder_name || m.type}</span>
                        <span className="text-cyan-400 font-semibold flex items-center gap-1">
                          {isVid ? <><Play className="w-3 h-3" /> Watch HD</> : <><Eye className="w-3.5 h-3.5" /> Preview</>}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <LazyLoadSentinel
              hasMore={filteredMedia.length > visibleGalleryCount}
              onLoadMore={() => setVisibleGalleryCount(c => c + 36)}
              label={`Load more gallery media (${filteredMedia.length - visibleGalleryCount} remaining)`}
            />
            </>
          )}

          {/* Customer Full-Resolution Lightbox & Video Player (Free Master Access) */}
          {selectedPhotoModal && (
            <MediaLightbox
              items={filteredMedia}
              currentItem={selectedPhotoModal}
              onClose={() => setSelectedPhotoModal(null)}
              onSelectItem={setSelectedPhotoModal}
              streamUrlFor={(m) => `${m.streamUrl || `/api/v1/media/${m.id}/stream`}?token=${encodeURIComponent(session.token)}`}
              previewUrlFor={(m) => m.previewUrl || m.thumbnailUrl || ''}
              downloadUrlFor={(m) => `/api/v1/customer/media/${m.id}/original?token=${encodeURIComponent(session.token)}`}
              downloadLabel="Download Original (Free Master)"
              onDownloadError={(msg) => showToast(msg, 'error')}
            />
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
                <div className="space-y-2 text-xs flex-1">
                  <span className="text-emerald-400 font-bold uppercase tracking-wider text-[11px]">Ready to Share</span>
                  <p className="font-mono text-cyan-200 text-sm font-bold break-all">{createdShare.token}</p>
                  <p className="text-slate-300">Guests can scan this QR code or open the invite link directly on any phone.</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const shareUrl = `${window.location.origin}/?guest=${createdShare.token}`;
                        navigator.clipboard.writeText(shareUrl);
                        showToast('Guest invite link copied!');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 font-bold text-[11px] flex items-center gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5" /> Copy Invite Link
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Active Invitations List */}
          <div className="space-y-3">
            <h4 className="text-sm font-bold text-white uppercase tracking-wider">Active Guest Links & Codes ({shares.length})</h4>
            <div className="grid md:grid-cols-2 gap-4">
              {shares.map(sh => {
                const shareLink = `${window.location.origin}/?guest=${sh.token}`;
                return (
                  <div key={sh.id} className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3 flex flex-col justify-between">
                    <div className="space-y-3">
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

                      <div className="flex items-center gap-3">
                        {sh.qrCodeDataUrl && !sh.revoked_at && (
                          <img src={sh.qrCodeDataUrl} alt="QR" className="w-16 h-16 rounded-lg bg-white p-1 shrink-0" />
                        )}
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="p-2 rounded-xl bg-slate-950 font-mono text-[11px] text-cyan-400 break-all border border-slate-800">
                            {sh.token}
                          </div>
                          {!sh.revoked_at && (
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(shareLink);
                                showToast('Guest link copied to clipboard!');
                              }}
                              className="text-[11px] text-cyan-300 hover:text-cyan-200 flex items-center gap-1 font-semibold"
                            >
                              <Link2 className="w-3 h-3" /> Copy Direct Guest Link
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 pt-2 border-t border-slate-800/80">
                      <span>Photos {sh.can_view_photos ? '✓' : '✗'} • Videos {sh.can_view_videos ? '✓' : '✗'} • DL {sh.can_download ? '✓' : '✗'}</span>
                      <div className="flex items-center gap-1.5">
                        {sh.revoked_at ? (
                          <button
                            type="button"
                            onClick={() => handleActivateShare(sh.id)}
                            className="px-3 py-1 rounded-lg bg-emerald-950/70 border border-emerald-700 text-emerald-300 hover:bg-emerald-900/70 font-semibold transition-colors"
                          >
                            Activate
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleRevokeShare(sh.id)}
                            className="px-3 py-1 rounded-lg bg-amber-950/60 border border-amber-700/80 text-amber-300 hover:bg-amber-900/60 font-semibold transition-colors"
                          >
                            Revoke
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteShare(sh.id)}
                          className="px-2.5 py-1 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-300 hover:bg-rose-900/70 font-semibold transition-colors inline-flex items-center gap-1"
                          title="Delete Guest Link Permanently"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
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
      <DeleteConfirmModal request={deleteConfirm} onClose={() => setDeleteConfirm(null)} />
    </div>
  );
}
