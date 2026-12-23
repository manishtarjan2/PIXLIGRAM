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
import { uploadMediaQueue, compressImageForUpload, UploadProgressState, formatDuration, formatFileSize, isVideoFilename } from '../utils/mediaUpload';
import { downloadMediaFile } from '../utils/mediaDownload';
import { EventCardsSkeleton, MediaGridSkeleton, LazyLoadSentinel } from '../components/SkeletonLoaders';
import { clusterFacesByPerson, extractAllFaceDescriptors, loadFaceModels, PersonCluster } from '../utils/faceMatcher';

export function PhotographerPortal({ token, user, onLoginSuccess, showToast, initialMode = 'signin', onSwitchToCustomer }: any) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const studioCacheKey = user?.id ? String(user.id) : '';
  const [events, setEvents] = useState<any[]>(() => {
    try {
      if (!studioCacheKey) return [];
      const raw = sessionStorage.getItem(`pixlix_studio_events_${studioCacheKey}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [packages, setPackages] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(() => {
    try {
      if (!studioCacheKey) return null;
      const raw = sessionStorage.getItem(`pixlix_studio_stats_${studioCacheKey}`);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<'events' | 'packages' | 'uploaders' | 'earnings'>('events');

  // Search & Filter
  const [eventSearch, setEventSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // New Event Form State
  const [showNewModal, setShowNewModal] = useState(false);
  const [title, setTitle] = useState('');
  const [eventDate, setEventDate] = useState('2026-12-20');
  const [eventType, setEventType] = useState('Wedding');
  const [venue, setVenue] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerUsername, setCustomerUsername] = useState('');
  const [newCustomerPassword, setNewCustomerPassword] = useState('');
  const [selectedPkg, setSelectedPkg] = useState('pkg_standard');

  // Assign User / Crew Modal State (Verify User ID before assigning)
  const [assigningEvent, setAssigningEvent] = useState<any>(null);
  const [uploaderEmail, setUploaderEmail] = useState('');
  const [verifiedAssignUsers, setVerifiedAssignUsers] = useState<any[]>([]);
  const [selectedAssignUserId, setSelectedAssignUserId] = useState<string>('');
  const [verifyingAssignUser, setVerifyingAssignUser] = useState(false);
  const [assignVerifyError, setAssignVerifyError] = useState('');
  const [assignedCrewList, setAssignedCrewList] = useState<any[]>([]);

  // Customer Credentials Delivery Drawer/Modal (SRS 4.3)
  const [credentialModalEvent, setCredentialModalEvent] = useState<any>(null);
  const [credResetPassword, setCredResetPassword] = useState('');
  const [isResettingCredPwd, setIsResettingCredPwd] = useState(false);

  // Studio Direct Photo & Video Upload & Media Management State
  const [uploadingEvent, setUploadingEvent] = useState<any>(null);
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgressState | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);
  const uploadAbortRef = useRef<AbortController | null>(null);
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
  const [editCustomerUsername, setEditCustomerUsername] = useState('');
  const [custVerifyResult, setCustVerifyResult] = useState<{ status: 'idle' | 'checking' | 'ok' | 'err'; message?: string }>({ status: 'idle' });
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editModalMedia, setEditModalMedia] = useState<any[]>([]);
  const [isUpdatingCover, setIsUpdatingCover] = useState(false);

  const verifyCustomerHandleInput = async (rawHandle: string) => {
    const q = rawHandle.trim();
    if (!q) {
      setCustVerifyResult({ status: 'idle' });
      return;
    }
    setCustVerifyResult({ status: 'checking', message: 'Checking @username, User ID, or Email...' });
    try {
      const res = await fetch(`/api/v1/users/verify?query=${encodeURIComponent(q)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store'
      });
      const data = await res.json();
      if (!res.ok || !data.user) throw new Error(data.error || 'User not found');
      setCustVerifyResult({
        status: 'ok',
        message: `Verified: ${data.user.name} (${data.user.username})`
      });
    } catch (err: any) {
      setCustVerifyResult({ status: 'err', message: err.message || 'Username not found' });
    }
  };

  // Dedicated Event Workspace State
  const [selectedEventWorkspace, setSelectedEventWorkspace] = useState<any>(null);
  const [workspaceFolder, setWorkspaceFolder] = useState<string>('All');
  const [faceClusters, setFaceClusters] = useState<PersonCluster[]>([]);
  const [selectedPersonClusterId, setSelectedPersonClusterId] = useState<string | null>(null);
  const [indexingFaces, setIndexingFaces] = useState<boolean>(false);
  const [faceIndexProgress, setFaceIndexProgress] = useState<{ done: number; total: number } | null>(null);
  const [indexedFacePhotoCount, setIndexedFacePhotoCount] = useState<number>(0);
  const [workspaceMediaFilter, setWorkspaceMediaFilter] = useState<'all' | 'photo' | 'video'>('all');
  const [workspaceMediaSearch, setWorkspaceMediaSearch] = useState<string>('');
  const [workspaceMediaSort, setWorkspaceMediaSort] = useState<'newest' | 'oldest' | 'name' | 'size'>('newest');
  const [workspaceGridDensity, setWorkspaceGridDensity] = useState<'compact' | 'standard' | 'large'>('standard');
  const [customFolders, setCustomFolders] = useState<string[]>(['All']);
  const [newFolderNameInput, setNewFolderNameInput] = useState<string>('');
  const [showNewFolderModal, setShowNewFolderModal] = useState<boolean>(false);
  const [selectedMediaIds, setSelectedMediaIds] = useState<string[]>([]);
  const [lightboxMedia, setLightboxMedia] = useState<any>(null);
  const [workspaceEditOpen, setWorkspaceEditOpen] = useState<boolean>(false);
  const [workspaceUploadFolder, setWorkspaceUploadFolder] = useState<string>('All');
  const [skipDuplicatesOnUpload, setSkipDuplicatesOnUpload] = useState<boolean>(true);
  const [compressVideosOnUpload, setCompressVideosOnUpload] = useState<boolean>(true);
  const [isBatchOperating, setIsBatchOperating] = useState<boolean>(false);
  const [visibleWorkspaceCount, setVisibleWorkspaceCount] = useState(120);

  const isPhotographer = user?.role === 'photographer';

  const fetchEvents = async () => {
    if (events.length === 0) setLoadingEvents(true);
    try {
      const res = await fetch(`/api/v1/photographer/events?_t=${Date.now()}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store'
      });
      if (res.ok) {
        const data = await res.json();
        setEvents(data);
        if (studioCacheKey && Array.isArray(data)) {
          try { sessionStorage.setItem(`pixlix_studio_events_${studioCacheKey}`, JSON.stringify(data)); } catch { }
        }
        if (Array.isArray(data)) {
          setSelectedEventWorkspace((prev: any) => (prev ? data.find((e: any) => e.id === prev.id) || prev : null));
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingEvents(false);
    }
  };

  const fetchPackages = async () => {
    try {
      const res = await fetch('/api/v1/packages', { cache: 'no-store' });
      if (res.ok) {
        const list = await res.json();
        setPackages(list);
        if (Array.isArray(list) && list.length > 0 && !list.some((p: any) => p.id === selectedPkg)) {
          setSelectedPkg(list[0].id);
        }
      }
    } catch (e) { }
  };

  const fetchStats = async () => {
    try {
      const res = await fetch(`/api/v1/photographer/stats?_t=${Date.now()}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store'
      });
      if (res.ok) {
        const data = await res.json();
        setStats(data);
        if (studioCacheKey) {
          try { sessionStorage.setItem(`pixlix_studio_stats_${studioCacheKey}`, JSON.stringify(data)); } catch { }
        }
      }
    } catch (e) { }
  };

  useEffect(() => {
    if (isPhotographer && token) {
      fetchEvents();
      fetchPackages();
      fetchStats();
    }
  }, [token, isPhotographer]);

  useEffect(() => {
    if (isPhotographer && (showNewModal || activeSubTab === 'packages')) {
      fetchPackages();
    }
  }, [isPhotographer, showNewModal, activeSubTab]);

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
      const custPwd = newCustomerPassword.trim();
      if (!custPwd || custPwd.length < 4) {
        showToast('Please enter an Event Master Password (minimum 4 characters)', 'error');
        return;
      }
      const res = await fetch('/api/v1/photographer/events', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          title,
          event_date: eventDate,
          type: eventType,
          venue,
          customer_name: customerName,
          customer_email: customerEmail,
          customer_username: customerUsername.trim() || undefined,
          package_id: selectedPkg,
          customer_password: custPwd
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      showToast(
        data.invitedUsername
          ? `Event created! Code: ${data.publicCode} • Link invite sent to ${data.invitedUsername}`
          : `Event created & published! Code: ${data.publicCode}`
      );
      setShowNewModal(false);
      setTitle('');
      setVenue('');
      setCustomerName('');
      setCustomerEmail('');
      setCustomerUsername('');
      setCustVerifyResult({ status: 'idle' });
      setNewCustomerPassword('');
      fetchEvents();
      fetchStats();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteEvent = async (evt: any) => {
    if (!window.confirm(`Permanently delete "${evt.title}" (${evt.public_event_code}) and all ${evt.media_count || 0} photos/videos? This cannot be undone.`)) return;
    try {
      const res = await fetch(`/api/v1/photographer/events/${evt.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete event');
      showToast('Event deleted successfully');
      if (selectedEventWorkspace?.id === evt.id) setSelectedEventWorkspace(null);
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

  const fetchAssignedCrew = async (eventId: string) => {
    try {
      const res = await fetch(`/api/v1/photographer/events/${eventId}/uploaders`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) setAssignedCrewList(await res.json());
    } catch { }
  };

  const openAssignModal = (evt: any) => {
    setAssigningEvent(evt);
    setUploaderEmail('');
    setVerifiedAssignUsers([]);
    setSelectedAssignUserId('');
    setAssignVerifyError('');
    fetchAssignedCrew(evt.id);
  };

  const handleVerifyUserToAssign = async (overrideQuery?: string) => {
    const q = (overrideQuery !== undefined ? overrideQuery : uploaderEmail).trim();
    if (!q) {
      setAssignVerifyError('Enter a User ID (usr_...), @username, or email first.');
      return;
    }
    setVerifyingAssignUser(true);
    setAssignVerifyError('');
    setVerifiedAssignUsers([]);
    setSelectedAssignUserId('');
    try {
      const res = await fetch(`/api/v1/users/verify?query=${encodeURIComponent(q)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'User not found');
      const list = Array.isArray(data.users) ? data.users : data.user ? [data.user] : [];
      setVerifiedAssignUsers(list);
      if (list.length > 0) setSelectedAssignUserId(list[0].id);
      showToast(`Verified ${list[0]?.name || 'User'}!`);
    } catch (err: any) {
      setAssignVerifyError(err.message || 'Verification failed');
    } finally {
      setVerifyingAssignUser(false);
    }
  };

  const handleAssignUploader = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAssignUserId && !uploaderEmail.trim()) {
      showToast('Verify a User ID first before assigning', 'error');
      return;
    }
    try {
      const res = await fetch(`/api/v1/photographer/events/${assigningEvent.id}/assign-uploader`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(
          selectedAssignUserId
            ? { userId: selectedAssignUserId }
            : { uploaderEmail: uploaderEmail.trim() }
        )
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      showToast(data.message);
      setUploaderEmail('');
      setVerifiedAssignUsers([]);
      setSelectedAssignUserId('');
      setAssignVerifyError('');
      fetchAssignedCrew(assigningEvent.id);
      fetchStats();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleUnassignUploader = async (uploaderId: string) => {
    if (!assigningEvent) return;
    try {
      const res = await fetch(`/api/v1/photographer/events/${assigningEvent.id}/assign-uploader/${uploaderId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Failed to remove crew member');
      showToast('Cameraman unassigned from event');
      fetchAssignedCrew(assigningEvent.id);
      fetchStats();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleResetCredentialPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!credentialModalEvent || !credResetPassword.trim()) return;
    setIsResettingCredPwd(true);
    try {
      const res = await fetch(`/api/v1/photographer/events/${credentialModalEvent.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ customer_password: credResetPassword.trim() })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update password');
      showToast('Customer password updated!');
      setCredentialModalEvent({ ...credentialModalEvent, ...data.event, _visiblePassword: credResetPassword.trim() });
      setCredResetPassword('');
      fetchEvents();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setIsResettingCredPwd(false);
    }
  };

  const fetchMediaForEvent = async (eventId: string) => {
    let hadCached = false;
    try {
      const raw = sessionStorage.getItem(`pixlix_evt_media_${eventId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setEventMediaList(parsed);
          hadCached = parsed.length > 0;
        }
      }
    } catch { }
    if (!hadCached) setLoadingMedia(true);
    try {
      const res = await fetch(`/api/v1/events/${encodeURIComponent(eventId)}/media?fresh=1&_t=${Date.now()}`, {
        cache: 'no-store',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setEventMediaList(data);
          try { sessionStorage.setItem(`pixlix_evt_media_${eventId}`, JSON.stringify(data)); } catch { }
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingMedia(false);
    }
  };

  const openUploadModal = (evt: any) => {
    setUploadingEvent(evt);
    setUploadFiles([]);
    fetchMediaForEvent(evt.id);
  };

  const handleSelectOrDropFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList);
    setUploadFiles(prev => [...prev, ...incoming]);
  };

  const removeQueuedFile = (idx: number) => {
    setUploadFiles(prev => prev.filter((_, i) => i !== idx));
  };

  const runQueueUpload = async (eventId: string, folder: string) => {
    if (uploadFiles.length === 0) {
      showToast('Please select or drop at least one photo or video', 'error');
      return;
    }
    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setIsUploading(true);
    setUploadProgress({
      percent: 0,
      loadedBytes: 0,
      totalBytes: uploadFiles.reduce((s, f) => s + f.size, 0),
      speedMBps: 0,
      currentFileLabel: uploadFiles[0].name,
      completedFiles: 0,
      totalFiles: uploadFiles.length,
      phase: 'preparing'
    });

    try {
      let lastLiveRefreshAt = 0;
      const result = await uploadMediaQueue({
        eventId,
        token,
        files: uploadFiles,
        folder,
        skipDuplicates: skipDuplicatesOnUpload,
        compressVideos: compressVideosOnUpload,
        onProgress: setUploadProgress,
        onBatchComplete: (done, total) => {
          const now = Date.now();
          if (done < total && now - lastLiveRefreshAt >= 4000) {
            lastLiveRefreshAt = now;
            fetchMediaForEvent(eventId);
          }
        },
        signal: controller.signal
      });
      const skipNote = result.skippedCount > 0 ? ` • Skipped ${result.skippedCount} duplicate(s)` : '';
      if (result.failedCount > 0) {
        const errHint = result.errors?.[0] ? ` (${result.errors[0]})` : '';
        showToast(`Uploaded ${result.uploadedCount} new file(s)${skipNote}; ${result.failedCount} failed${errHint} • All existing & new media kept`, 'error');
      } else if (result.uploadedCount === 0 && result.skippedCount > 0) {
        showToast(`Skipped ${result.skippedCount} duplicate file(s) already in "${folder}" — switch to "Upload Anyway (Keep Both)" to upload duplicates too.`);
      } else {
        showToast(`Uploaded ${result.uploadedCount} file(s) to "${folder}"${skipNote} — showing all old & new media!`);
      }
      setUploadFiles([]);
      setVisibleWorkspaceCount(c => Math.max(c, eventMediaList.length + (result.uploadedCount || 0) + 40));
      await Promise.all([
        fetchMediaForEvent(eventId),
        fetchEvents(),
        fetchStats()
      ]);
    } catch (err: any) {
      showToast(err.message || 'Upload failed', 'error');
    } finally {
      setIsUploading(false);
      setUploadProgress(null);
      uploadAbortRef.current = null;
    }
  };

  const handleStudioUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadingEvent) return;
    await runQueueUpload(uploadingEvent.id, 'All');
  };

  const handleDeleteMedia = async (mediaId: string, explicitEventId?: string) => {
    const targetEventId = explicitEventId || selectedEventWorkspace?.id || uploadingEvent?.id;
    if (!targetEventId) return;
    if (!window.confirm('Are you sure you want to delete this media item from the event?')) return;
    try {
      const res = await fetch(`/api/v1/photographer/events/${targetEventId}/media/${mediaId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete media');
      setEventMediaList(prev => prev.filter(m => m.id !== mediaId));
      setSelectedMediaIds(prev => prev.filter(id => id !== mediaId));
      showToast('Media removed successfully');
      if (lightboxMedia?.id === mediaId) setLightboxMedia(null);
      await Promise.all([
        fetchMediaForEvent(targetEventId),
        fetchEvents(),
        fetchStats()
      ]);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const loadEditEventPhotos = async (eventId: string) => {
    try {
      const res = await fetch(`/api/v1/events/${eventId}/media`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setEditModalMedia(Array.isArray(data) ? data.filter((m: any) => m.thumbnail_key) : []);
      }
    } catch { }
  };

  const handleSetEventCover = async (
    eventId: string,
    opts: { file?: File; mediaId?: string; reset?: boolean }
  ) => {
    setIsUpdatingCover(true);
    try {
      let res: Response;
      if (opts.file) {
        const compressed = await compressImageForUpload(opts.file, {
          maxEdge: 1024,
          targetMaxBytes: 600 * 1024,
          quality: 0.86
        });
        const form = new FormData();
        form.append('cover', compressed, compressed.name);
        res = await fetch(`/api/v1/photographer/events/${eventId}/cover`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: form
        });
      } else {
        res = await fetch(`/api/v1/photographer/events/${eventId}/cover`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ mediaId: opts.mediaId, reset: opts.reset })
        });
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update event thumbnail');
      const updatedEvt = data.event;
      if (updatedEvt) {
        setEvents(prev => prev.map(ev => (ev.id === eventId ? updatedEvt : ev)));
        setEditingEvent((prev: any) => (prev && prev.id === eventId ? updatedEvt : prev));
        setSelectedEventWorkspace((prev: any) => (prev && prev.id === eventId ? updatedEvt : prev));
      }
      showToast(opts.reset ? 'Event thumbnail reset to automatic!' : 'Event thumbnail updated!');
      fetchEvents();
    } catch (err: any) {
      showToast(err.message || 'Failed to update thumbnail', 'error');
    } finally {
      setIsUpdatingCover(false);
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
    setEditCustomerUsername(evt.invited_customer_username || '');
    setCustVerifyResult({ status: 'idle' });
    setEditModalMedia([]);
    loadEditEventPhotos(evt.id);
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
        status: editStatus,
        customer_username: editCustomerUsername.trim()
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
      showToast(
        editCustomerUsername.trim()
          ? 'Event updated & customer link invite synced!'
          : 'Event details updated successfully!'
      );
      setEditingEvent(null);
      fetchEvents();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const loadExistingFaceClusters = async (eventId: string) => {
    try {
      const res = await fetch(`/api/v1/events/${eventId}/face-index`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store'
      });
      if (!res.ok) return;
      const data = await res.json();
      setIndexedFacePhotoCount(Number(data.indexedCount || 0));
      const indexedEntries = (data.items || []).filter((i: any) => i.hasFaceIndex && Array.isArray(i.descriptors) && i.descriptors.length > 0);
      if (indexedEntries.length > 0) {
        setFaceClusters(clusterFacesByPerson(indexedEntries));
      } else {
        setFaceClusters([]);
      }
    } catch { }
  };

  const handleRunStudioFaceIndex = async () => {
    if (!selectedEventWorkspace || indexingFaces) return;
    const eventId = selectedEventWorkspace.id;
    setIndexingFaces(true);
    setFaceIndexProgress(null);
    try {
      const idxRes = await fetch(`/api/v1/events/${eventId}/face-index`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store'
      });
      const idxData = await idxRes.json();
      if (!idxRes.ok) throw new Error(idxData.error || 'Failed to read event face index');

      const pending = (idxData.items || []).filter((it: any) => !it.hasFaceIndex);
      const mediaById = new Map<string, any>();
      for (const m of eventMediaList) {
        mediaById.set(m.id, m);
      }

      if (pending.length > 0) {
        await loadFaceModels();
        const queue = pending.filter((it: any) => {
          const m = mediaById.get(it.mediaId);
          return Boolean(m?.thumbnailUrl || m?.previewUrl || m?.directThumbnailUrl);
        });
        const newEntries: Array<{ mediaId: string; descriptors: number[][] }> = [];
        let done = 0;
        setFaceIndexProgress({ done: 0, total: queue.length });

        const worker = async () => {
          while (queue.length > 0) {
            const next = queue.shift();
            if (!next) break;
            const m = mediaById.get(next.mediaId);
            const thumbUrl = m?.thumbnailUrl || m?.directThumbnailUrl || m?.previewUrl;
            const previewFallback = m?.previewUrl || m?.directPreviewUrl;
            try {
              let descriptors = await extractAllFaceDescriptors(thumbUrl);
              if (descriptors.length === 0 && previewFallback && previewFallback !== thumbUrl) {
                descriptors = await extractAllFaceDescriptors(previewFallback);
              }
              newEntries.push({ mediaId: next.mediaId, descriptors });
            } catch { }
            done += 1;
            setFaceIndexProgress({ done, total: pending.length });
          }
        };
        await Promise.all([worker(), worker(), worker(), worker()]);

        if (newEntries.length > 0) {
          await fetch(`/api/v1/events/${eventId}/face-index`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ items: newEntries })
          });
        }
      }

      await loadExistingFaceClusters(eventId);
      showToast('AI face indexing complete! Guests can now find their photos at ₹3/pic.');
    } catch (err: any) {
      showToast(err?.message || 'Face indexing failed', 'error');
    } finally {
      setIndexingFaces(false);
      setFaceIndexProgress(null);
    }
  };

  const openEventWorkspace = (evt: any, openEditDirectly = false) => {
    setSelectedEventWorkspace(evt);
    setVisibleWorkspaceCount(120);
    setWorkspaceFolder('All');
    setWorkspaceUploadFolder('All');
    setSelectedPersonClusterId(null);
    setFaceClusters([]);
    setIndexedFacePhotoCount(0);
    setSelectedMediaIds([]);
    setWorkspaceEditOpen(openEditDirectly);
    setEditTitle(evt.title || '');
    setEditDate(evt.event_date || '');
    setEditVenue(evt.venue || '');
    setEditPkg(evt.package_id || 'pkg_standard');
    setEditStatus(evt.status || 'published');
    setEditPassword('');
    setEditCustomerUsername(evt.invited_customer_username || '');
    setCustVerifyResult({ status: 'idle' });
    fetchMediaForEvent(evt.id);
    loadExistingFaceClusters(evt.id);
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
        status: editStatus,
        customer_username: editCustomerUsername.trim()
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
    const idsToDelete = new Set(selectedMediaIds);
    const targetEventId = selectedEventWorkspace.id;
    setIsBatchOperating(true);
    try {
      const res = await fetch(`/api/v1/photographer/events/${targetEventId}/media/batch-delete`, {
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
      setEventMediaList(prev => prev.filter(m => !idsToDelete.has(m.id)));
      setSelectedMediaIds([]);
      showToast(`Permanently deleted ${data.deletedCount} photos`);
      await Promise.all([
        fetchMediaForEvent(targetEventId),
        fetchEvents(),
        fetchStats()
      ]);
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
    if (!selectedEventWorkspace) return;
    await runQueueUpload(selectedEventWorkspace.id, workspaceUploadFolder || 'All');
  };

  const workspaceFolders = Array.from(
    new Set(['All', ...customFolders, ...eventMediaList.map(m => m.folder_name || 'All')])
  );

  const activePersonMediaSet = selectedPersonClusterId
    ? new Set(faceClusters.find(c => c.clusterId === selectedPersonClusterId)?.mediaIds || [])
    : null;

  const filteredWorkspaceMedia = eventMediaList
    .filter(m => {
      const folderOk = workspaceFolder === 'All' || (m.folder_name || 'All') === workspaceFolder;
      if (!folderOk) return false;
      if (activePersonMediaSet && !activePersonMediaSet.has(m.id)) return false;
      if (workspaceMediaFilter !== 'all' && m.type !== workspaceMediaFilter) return false;
      if (workspaceMediaSearch.trim()) {
        return (m.original_filename || '').toLowerCase().includes(workspaceMediaSearch.trim().toLowerCase());
      }
      return true;
    })
    .sort((a, b) => {
      if (workspaceMediaSort === 'name') {
        return (a.original_filename || '').localeCompare(b.original_filename || '');
      }
      if (workspaceMediaSort === 'size') {
        return (b.size || 0) - (a.size || 0);
      }
      const timeA = new Date(a.created_at || 0).getTime();
      const timeB = new Date(b.created_at || 0).getTime();
      return workspaceMediaSort === 'oldest' ? timeA - timeB : timeB - timeA;
    });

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
        onSwitchToCustomer={onSwitchToCustomer}
      />
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-2.5 py-3 sm:px-4 sm:py-8 space-y-4 sm:space-y-8">
      {!selectedEventWorkspace ? (
        <>
          {/* 1. Studio Header Profile & KPIs (SRS 4.3) */}
          <div className="p-4 sm:p-6 rounded-2xl sm:rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950 border border-cyan-800/40 shadow-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-3 sm:gap-6">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] sm:text-[11px] font-bold bg-cyan-950 text-cyan-300 border border-cyan-800 uppercase tracking-wider">
                  Verified Studio
                </span>
                <span className="text-[11px] sm:text-xs text-slate-400">ID: {user?.id}</span>
              </div>
              <h2 className="text-xl sm:text-3xl font-extrabold text-white mt-1">
                {stats?.studioName || user?.studioName || `${user?.name || 'My'} Studio`}
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-0.5 line-clamp-1 sm:line-clamp-none">
                {stats?.businessDetails || 'Wedding & event photography management'} • {user?.name}
              </p>
            </div>

            <button
              onClick={() => setShowNewModal(true)}
              className="w-full md:w-auto px-4 py-2.5 sm:px-5 sm:py-3 rounded-xl sm:rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-bold text-xs sm:text-sm hover:brightness-110 shadow-lg shadow-cyan-500/25 transition-all flex items-center justify-center gap-2"
            >
              + Create New Event
            </button>
          </div>

          {/* 2. Studio Metric Cards (SRS 4.3: event count, storage usage, package summaries, revenue) */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-4">
            <div className="p-3 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-0.5 sm:space-y-1">
              <span className="text-[11px] sm:text-xs text-slate-400 font-medium">Total Events</span>
              <div className="text-xl sm:text-2xl font-black text-white">{stats?.totalEvents ?? events.length}</div>
              <span className="text-[10px] sm:text-[11px] text-emerald-400 font-semibold">{stats?.publishedEvents ?? 0} Live</span>
            </div>

            <div className="p-3 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-0.5 sm:space-y-1">
              <span className="text-[11px] sm:text-xs text-slate-400 font-medium">Storage Used</span>
              <div className="text-xl sm:text-2xl font-black text-cyan-400">{stats?.storageUsedGB ?? '0.00'} GB</div>
              <span className="text-[10px] sm:text-[11px] text-slate-500">
                {stats?.photoCount ?? 0} pic • {stats?.videoCount ?? 0} vid
              </span>
            </div>

            <div className="p-3 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-0.5 sm:space-y-1">
              <span className="text-[11px] sm:text-xs text-slate-400 font-medium">Guest Earnings</span>
              <div className="text-xl sm:text-2xl font-black text-emerald-400">₹{stats?.earningsINR ?? 0}.00</div>
              <span className="text-[10px] sm:text-[11px] text-slate-500">₹3 pay-per-downloads</span>
            </div>

            <div className="p-3 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-0.5 sm:space-y-1">
              <span className="text-[11px] sm:text-xs text-slate-400 font-medium">Crew Uploaders</span>
              <div className="text-xl sm:text-2xl font-black text-indigo-400">{stats?.uploaders?.length ?? 1}</div>
              <span className="text-[10px] sm:text-[11px] text-slate-500">Field cameramen</span>
            </div>
          </div>

          {/* 3. Sub-Navigation Tabs (Clean Horizontal Swipe on Mobile) */}
          <div className="flex border-b border-slate-800 gap-2 overflow-x-auto no-scrollbar">
            <button
              onClick={() => setActiveSubTab('events')}
              className={`pb-3 px-3 sm:px-4 text-xs sm:text-sm font-semibold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap shrink-0 ${activeSubTab === 'events'
                ? 'border-cyan-500 text-cyan-400'
                : 'border-transparent text-slate-400 hover:text-white'
                }`}
            >
              <Camera className="w-4 h-4" /> Events & Galleries ({events.length})
            </button>
            <button
              onClick={() => setActiveSubTab('packages')}
              className={`pb-3 px-3 sm:px-4 text-xs sm:text-sm font-semibold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap shrink-0 ${activeSubTab === 'packages'
                ? 'border-cyan-500 text-cyan-400'
                : 'border-transparent text-slate-400 hover:text-white'
                }`}
            >
              <Layers className="w-4 h-4" /> Hosting Packages ({packages.length})
            </button>
            <button
              onClick={() => setActiveSubTab('uploaders')}
              className={`pb-3 px-3 sm:px-4 text-xs sm:text-sm font-semibold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap shrink-0 ${activeSubTab === 'uploaders'
                ? 'border-cyan-500 text-cyan-400'
                : 'border-transparent text-slate-400 hover:text-white'
                }`}
            >
              <Users className="w-4 h-4" /> Cameramen Crew ({stats?.uploaders?.length ?? 0})
            </button>
            <button
              onClick={() => setActiveSubTab('earnings')}
              className={`pb-3 px-3 sm:px-4 text-xs sm:text-sm font-semibold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap shrink-0 ${activeSubTab === 'earnings'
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
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4 p-4 rounded-2xl bg-slate-900 border border-slate-800">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
                  <span className="text-xs text-slate-400 font-medium mr-1">Status:</span>
                  {['all', 'published', 'awaiting_payment', 'ready'].map(st => (
                    <button
                      key={st}
                      onClick={() => setStatusFilter(st)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize whitespace-nowrap ${statusFilter === st ? 'bg-cyan-500 text-slate-950' : 'bg-slate-950 text-slate-400 hover:text-white'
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
              {loadingEvents && events.length === 0 ? (
                <EventCardsSkeleton count={3} />
              ) : (
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredEvents.map(evt => (
                    <div
                      key={evt.id}
                      onClick={() => openEventWorkspace(evt)}
                      className="p-4 rounded-2xl bg-slate-900 border border-slate-800 hover:border-cyan-500/50 transition-all space-y-3 shadow-lg flex flex-col justify-between cursor-pointer group"
                    >
                      <div className="space-y-2.5">
                        {/* Top Header Bar (Code, Status, Quick Edit & Delete) */}
                        <div className="flex justify-between items-center gap-2">
                          <span className="px-2.5 py-1 rounded-lg bg-cyan-950/60 border border-cyan-800/60 text-cyan-400 font-mono text-xs font-bold">
                            {evt.public_event_code}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className={`px-2.5 py-0.5 rounded-lg text-[11px] font-semibold capitalize ${evt.status === 'published' ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800' :
                              evt.status === 'awaiting_payment' ? 'bg-amber-950/80 text-amber-400 border border-amber-800' :
                                'bg-slate-800 text-slate-300 border border-slate-700'
                              }`}>
                              {evt.status.replace('_', ' ')}
                            </span>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openEventWorkspace(evt, true);
                              }}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                              title="Edit Event Details"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteEvent(evt);
                              }}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-950 text-slate-400 hover:text-rose-400 border border-transparent hover:border-rose-800/60 transition-colors"
                              title="Delete Event"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Passport-Size Cover Photo + Event Title & Details */}
                        <div className="flex items-center gap-3">
                          <div className="relative w-16 h-20 sm:w-[72px] sm:h-[88px] shrink-0 rounded-xl overflow-hidden bg-slate-950 border border-slate-700/80 shadow-md ring-1 ring-white/5 group/thumb">
                            {evt.coverUrl || evt.cover_thumbnail_key ? (
                              <img
                                src={evt.coverUrl || `/api/v1/storage/thumbnails/${evt.cover_thumbnail_key}`}
                                alt={evt.title}
                                loading="lazy"
                                className="w-full h-full object-cover object-[50%_20%] group-hover:scale-105 transition-transform duration-300"
                              />
                            ) : (
                              <div className="w-full h-full bg-gradient-to-br from-slate-900 via-cyan-950/30 to-slate-950 flex flex-col items-center justify-center text-slate-600 gap-1 p-2 text-center">
                                <Camera className="w-5 h-5 text-slate-700" />
                                <span className="text-[9px] leading-tight font-medium text-slate-500">No photo</span>
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); openEditModal(evt); }}
                              title="Edit Event Thumbnail"
                              className="absolute bottom-1 right-1 z-10 px-1.5 py-0.5 rounded-md bg-black/75 hover:bg-cyan-500 text-slate-200 hover:text-slate-950 border border-white/15 text-[9px] font-bold flex items-center gap-1 backdrop-blur-sm sm:opacity-0 sm:group-hover:opacity-100 transition-all shadow"
                            >
                              <Camera className="w-2.5 h-2.5" /> Edit
                            </button>
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <h3 className="text-base sm:text-lg font-bold text-white tracking-tight group-hover:text-cyan-400 transition-colors flex items-start justify-between gap-2">
                              <span className="leading-tight truncate">{evt.title}</span>
                              <FolderOpen className="w-3.5 h-3.5 shrink-0 mt-0.5 text-cyan-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                            </h3>
                            <p className="text-[11px] text-slate-400 flex items-center gap-1 truncate">
                              <span>📍</span>
                              <span className="truncate">{evt.venue || 'No venue'}</span>
                            </p>
                            <p className="text-[11px] text-slate-400 flex items-center gap-1">
                              <span>📅</span>
                              <span>{evt.event_date}</span>
                            </p>
                          </div>
                        </div>

                        <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-slate-500 block text-[9px] uppercase font-bold">
                                Package ({evt.package_storage_gb || 50} GB • {evt.retention_days || evt.package_retention_days || 180} days)
                              </span>
                              <span className="text-slate-300 font-semibold text-[11px] block truncate">{evt.package_name || 'Standard'}</span>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="text-slate-500 block text-[9px] uppercase font-bold">Media</span>
                              <span className="text-cyan-400 font-semibold text-[11px] whitespace-nowrap">
                                {evt.media_count} / {evt.package_file_limit || 2000} ({evt.video_count || 0} vid)
                              </span>
                            </div>
                          </div>

                          {(() => {
                            const usedBytes = Number(evt.storage_bytes || 0);
                            const quotaGB = Number(evt.package_storage_gb || 50);
                            const usedMB = usedBytes / (1024 * 1024);
                            const usedFormatted = usedMB >= 1024 ? `${(usedMB / 1024).toFixed(2)} GB` : `${usedMB.toFixed(1)} MB`;
                            const pct = Math.min(100, (usedBytes / (quotaGB * 1024 * 1024 * 1024)) * 100);
                            const pctLabel = pct > 0 && pct < 0.1 ? '<0.1' : pct.toFixed(1);
                            const retDays = Number(evt.retention_days ?? evt.package_retention_days ?? 180);
                            const remDays = evt.remaining_days !== undefined
                              ? Number(evt.remaining_days)
                              : Math.max(0, Math.ceil((((evt.created_at ? new Date(evt.created_at).getTime() : Date.now()) + retDays * 86400000) - Date.now()) / 86400000));
                            return (
                              <div className="pt-1.5 border-t border-slate-800/80 space-y-1">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="text-slate-400">
                                    Space: <strong className="text-slate-200">{usedFormatted}</strong> / {quotaGB} GB ({pctLabel}%)
                                  </span>
                                  <span className={`font-mono font-bold ${remDays === 0 ? 'text-rose-400' : remDays <= 3 ? 'text-amber-400' : 'text-emerald-400'}`}>
                                    {remDays === 0 ? 'Expired' : `${remDays} ${remDays === 1 ? 'day' : 'days'} left`}
                                  </span>
                                </div>
                                <div className="w-full h-1 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                                  <div
                                    className={`h-full rounded-full transition-all ${pct >= 90 ? 'bg-rose-500' : pct >= 75 ? 'bg-amber-500' : 'bg-gradient-to-r from-cyan-500 to-emerald-400'}`}
                                    style={{ width: `${usedBytes > 0 ? Math.max(2, pct) : 0}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      </div>

                      {/* Event Action Toolbar (SRS 4.3) */}
                      <div className="pt-2.5 border-t border-slate-800 space-y-1.5">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openEventWorkspace(evt);
                          }}
                          className="w-full py-1.5 px-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:brightness-110 text-slate-950 font-bold text-xs transition-all flex items-center justify-center gap-1.5 shadow-md shadow-cyan-500/20"
                        >
                          <FolderOpen className="w-3.5 h-3.5" /> Open Event & Manage Media
                        </button>

                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openEventWorkspace(evt, true);
                            }}
                            className="py-1.5 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-semibold transition-colors flex items-center justify-center gap-1.5"
                          >
                            <Edit3 className="w-3 h-3 text-slate-400" /> Edit Details
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setCredentialModalEvent(evt);
                            }}
                            className="py-1.5 px-2.5 rounded-xl bg-slate-800 text-cyan-300 hover:bg-cyan-950/60 border border-cyan-800/40 text-[11px] font-semibold transition-colors flex items-center justify-center gap-1.5"
                            title="Customer Delivery Credentials"
                          >
                            <KeyRound className="w-3 h-3" /> Credentials
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openAssignModal(evt);
                            }}
                            className="py-1.5 px-2 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white text-[11px] font-semibold transition-colors flex items-center justify-center gap-1 whitespace-nowrap"
                          >
                            <Users className="w-3 h-3 shrink-0" /> Assign Cameraman
                          </button>

                          {evt.status !== 'published' ? (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handlePublish(evt.id);
                              }}
                              className="py-1.5 px-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-bold text-[11px] hover:brightness-110 shadow-md shadow-cyan-500/20 whitespace-nowrap"
                            >
                              Deliver & Publish
                            </button>
                          ) : (
                            <div
                              className="py-1.5 px-2 rounded-xl bg-emerald-950/40 border border-emerald-800/50 text-emerald-300 text-[11px] font-semibold text-center flex items-center justify-center gap-1 whitespace-nowrap"
                              title="Active Master Customer Access"
                            >
                              <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" /> Active Access
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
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
        <div className="space-y-3 sm:space-y-5">
          {/* 1. Header with Breadcrumb, Event Details & Actions */}
          <div className="p-3 sm:p-5 rounded-2xl sm:rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl space-y-2.5 sm:space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4">
              <div className="flex items-center justify-between gap-2">
                <button
                  onClick={() => {
                    setSelectedEventWorkspace(null);
                    fetchEvents();
                    fetchStats();
                  }}
                  className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-cyan-400 hover:text-cyan-300 transition-colors py-1.5 px-2.5 sm:px-3 rounded-xl bg-slate-950 border border-slate-800 w-fit"
                >
                  <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span className="sm:hidden">Events</span>
                  <span className="hidden sm:inline">Back to All Events Dashboard</span>
                </button>

                {/* Mobile status / publish pill inline with back button */}
                <div className="sm:hidden">
                  {selectedEventWorkspace.status !== 'published' ? (
                    <button
                      onClick={async () => {
                        await handlePublish(selectedEventWorkspace.id);
                        setSelectedEventWorkspace({ ...selectedEventWorkspace, status: 'published' });
                      }}
                      className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-bold text-[11px]"
                    >
                      Publish Live
                    </button>
                  ) : (
                    <span className="px-2.5 py-1 rounded-xl bg-emerald-950/50 border border-emerald-800/60 text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" /> Live
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-4 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
                <button
                  onClick={() => setWorkspaceEditOpen(!workspaceEditOpen)}
                  className={`px-2 py-1.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1 ${workspaceEditOpen
                    ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                    : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700'
                    }`}
                >
                  <Edit3 className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span className="sm:hidden">{workspaceEditOpen ? 'Close' : 'Edit'}</span>
                  <span className="hidden sm:inline">{workspaceEditOpen ? 'Hide Edit' : 'Edit Event'}</span>
                </button>
                <button
                  onClick={() => setCredentialModalEvent(selectedEventWorkspace)}
                  className="px-2 py-1.5 sm:px-3 rounded-xl bg-slate-800 text-cyan-300 hover:bg-cyan-950/60 border border-cyan-800/40 text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1"
                >
                  <KeyRound className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span className="sm:hidden">Keys</span>
                  <span className="hidden sm:inline">Credentials</span>
                </button>
                <button
                  onClick={() => openAssignModal(selectedEventWorkspace)}
                  className="px-2 py-1.5 sm:px-3 rounded-xl bg-slate-800 text-slate-200 hover:bg-slate-700 text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1"
                >
                  <Users className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" /> <span>Crew</span>
                </button>
                <button
                  onClick={() => handleDeleteEvent(selectedEventWorkspace)}
                  className="px-2 py-1.5 sm:px-3 rounded-xl bg-slate-800 text-rose-400 hover:bg-rose-950/60 border border-rose-800/40 text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1"
                  title="Delete Event"
                >
                  <Trash2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span className="sm:hidden">Del</span>
                  <span className="hidden sm:inline">Delete</span>
                </button>
                {selectedEventWorkspace.status !== 'published' ? (
                  <button
                    onClick={async () => {
                      await handlePublish(selectedEventWorkspace.id);
                      setSelectedEventWorkspace({ ...selectedEventWorkspace, status: 'published' });
                    }}
                    className="hidden sm:flex px-4 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-bold text-xs hover:brightness-110 shadow-md shadow-cyan-500/20 items-center justify-center"
                  >
                    Deliver & Publish
                  </button>
                ) : (
                  <div className="hidden sm:flex px-3 py-1.5 rounded-xl bg-emerald-950/40 border border-emerald-800/50 text-emerald-300 text-xs font-semibold items-center justify-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> Active Customer Access
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-4 pt-2 sm:pt-3 border-t border-slate-800/80">
              <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                <label
                  title="Click to upload/change event thumbnail"
                  className="relative w-12 h-14 sm:w-16 sm:h-20 shrink-0 rounded-xl overflow-hidden bg-slate-950 border border-slate-700/80 shadow-md cursor-pointer group/wthumb"
                >
                  {selectedEventWorkspace.coverUrl || selectedEventWorkspace.cover_thumbnail_key || eventMediaList.find(m => m.thumbnail_key)?.thumbnail_key ? (
                    <img
                      src={
                        selectedEventWorkspace.coverUrl ||
                        `/api/v1/storage/thumbnails/${selectedEventWorkspace.cover_thumbnail_key || eventMediaList.find(m => m.thumbnail_key)?.thumbnail_key}`
                      }
                      alt={selectedEventWorkspace.title}
                      className="w-full h-full object-cover object-[50%_20%]"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-slate-900 via-cyan-950/30 to-slate-950 flex items-center justify-center text-slate-600">
                      <Camera className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                  )}
                  <span className="absolute inset-x-0 bottom-0 bg-black/75 text-[9px] font-bold text-cyan-300 py-0.5 text-center opacity-0 group-hover/wthumb:opacity-100 transition-opacity">
                    Edit Cover
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleSetEventCover(selectedEventWorkspace.id, { file });
                      e.target.value = '';
                    }}
                  />
                </label>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 mb-0.5 sm:mb-1">
                    <span className="px-2 py-0.5 rounded-md bg-cyan-950 border border-cyan-800 text-cyan-300 font-mono text-[10px] sm:text-xs font-bold">
                      {selectedEventWorkspace.public_event_code}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] sm:text-[11px] font-semibold capitalize ${selectedEventWorkspace.status === 'published' ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' :
                      selectedEventWorkspace.status === 'awaiting_payment' ? 'bg-amber-950 text-amber-300 border border-amber-800' :
                        'bg-slate-800 text-slate-300'
                      }`}>
                      {selectedEventWorkspace.status.replace('_', ' ')}
                    </span>
                  </div>
                  <h2 className="text-lg sm:text-3xl font-extrabold text-white tracking-tight truncate">{selectedEventWorkspace.title}</h2>
                  <div className="text-[11px] sm:text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                    <span>📍 {selectedEventWorkspace.venue || 'No venue'}</span>
                    <span>📅 {selectedEventWorkspace.event_date}</span>
                    <span className="hidden sm:inline">
                      📦 {selectedEventWorkspace.package_name || 'Standard Tier'} ({selectedEventWorkspace.package_storage_gb || 50} GB •{' '}
                      {selectedEventWorkspace.remaining_days !== undefined
                        ? `${selectedEventWorkspace.remaining_days} ${selectedEventWorkspace.remaining_days === 1 ? 'day' : 'days'} valid`
                        : `${selectedEventWorkspace.package_retention_days || 180} days plan`})
                    </span>
                  </div>
                </div>
              </div>

              <div className="w-full md:w-auto grid grid-cols-3 divide-x divide-slate-800 bg-slate-950 py-1.5 sm:py-3 px-2 sm:px-4 rounded-xl sm:rounded-2xl border border-slate-800 shrink-0">
                <div className="text-center px-1.5 sm:px-3">
                  <span className="text-[9px] sm:text-[10px] uppercase font-bold text-slate-500 block">Photos</span>
                  <span className="text-sm sm:text-lg font-black text-cyan-400">{eventMediaList.filter(m => m.type !== 'video').length}</span>
                </div>
                <div className="text-center px-1.5 sm:px-3">
                  <span className="text-[9px] sm:text-[10px] uppercase font-bold text-slate-500 block">Videos</span>
                  <span className="text-sm sm:text-lg font-black text-purple-400">{eventMediaList.filter(m => m.type === 'video').length}</span>
                </div>
                <div className="text-center px-1.5 sm:px-3">
                  <span className="text-[9px] sm:text-[10px] uppercase font-bold text-slate-500 block">Storage Used</span>
                  {(() => {
                    const usedBytes = eventMediaList.reduce((acc, m) => acc + (m.size || 0), 0);
                    const usedMB = usedBytes / (1024 * 1024);
                    const quotaGB = Number(selectedEventWorkspace.package_storage_gb || 50);
                    const pct = Math.min(100, (usedBytes / (quotaGB * 1024 * 1024 * 1024)) * 100);
                    return (
                      <>
                        <span className="text-sm sm:text-lg font-black text-white block leading-tight">
                          {usedMB >= 1024 ? (usedMB / 1024).toFixed(2) : usedMB.toFixed(1)}{' '}
                          <span className="text-[9px] sm:text-[10px] font-normal text-slate-400">
                            {usedMB >= 1024 ? 'GB' : 'MB'} / {quotaGB} GB
                          </span>
                        </span>
                        <span className={`text-[9px] font-mono font-bold ${pct >= 90 ? 'text-rose-400' : pct >= 75 ? 'text-amber-400' : 'text-emerald-400'}`}>
                          {pct > 0 && pct < 0.1 ? '<0.1' : pct.toFixed(1)}% full
                        </span>
                      </>
                    );
                  })()}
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

                {/* Customer Pixligram @username Invite & Auto-Link */}
                <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-fuchsia-500/30 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="text-xs text-slate-200 font-bold flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-fuchsia-400" />
                      Customer Pixligram @Username (Optional Link Invite)
                    </label>
                    {selectedEventWorkspace?.invite_status && (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${selectedEventWorkspace.invite_status === 'accepted'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : selectedEventWorkspace.invite_status === 'declined'
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        }`}>
                        {selectedEventWorkspace.invite_status === 'accepted' ? 'Accepted & Linked' : selectedEventWorkspace.invite_status === 'declined' ? 'Declined' : 'Pending Customer Accept'}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="e.g. @manish — customer accepts in Pixligram to auto-link"
                      value={editCustomerUsername}
                      onChange={e => { setEditCustomerUsername(e.target.value); setCustVerifyResult({ status: 'idle' }); }}
                      className="flex-1 px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white font-mono focus:outline-none focus:border-fuchsia-500"
                    />
                    <button
                      type="button"
                      onClick={() => verifyCustomerHandleInput(editCustomerUsername)}
                      className="px-3 py-2 rounded-xl bg-fuchsia-600/80 hover:bg-fuchsia-500 text-white text-xs font-bold shrink-0"
                    >
                      Verify @
                    </button>
                  </div>
                  {custVerifyResult.status !== 'idle' && (
                    <div className={`text-[11px] font-semibold ${custVerifyResult.status === 'ok' ? 'text-emerald-400' : custVerifyResult.status === 'err' ? 'text-rose-400' : 'text-slate-400'
                      }`}>
                      {custVerifyResult.message}
                    </div>
                  )}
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

          {/* 3. Streamlined Drag-and-Drop Photo & Video Upload Bar */}
          <form
            onSubmit={handleWorkspaceUploadSubmit}
            onDragOver={e => { e.preventDefault(); setIsDragActive(true); }}
            onDragLeave={e => { e.preventDefault(); setIsDragActive(false); }}
            onDrop={e => {
              e.preventDefault();
              setIsDragActive(false);
              handleSelectOrDropFiles(e.dataTransfer.files);
            }}
            className={`p-3 sm:p-4 rounded-2xl sm:rounded-3xl border transition-all shadow-xl space-y-2 sm:space-y-3 ${isDragActive
              ? 'bg-cyan-950/35 border-cyan-400 border-dashed scale-[1.005]'
              : 'bg-slate-900 border-slate-800'
              }`}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl flex items-center justify-center shrink-0 ${isDragActive ? 'bg-cyan-500 text-slate-950 animate-bounce' : 'bg-cyan-950/70 border border-cyan-800/50 text-cyan-400'}`}>
                  <UploadCloud className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-bold text-white">
                    {isDragActive ? 'Drop files to queue!' : 'Upload Photos & Videos'}
                  </h3>
                  <p className="hidden sm:block text-xs text-slate-400">
                    Drag & drop anywhere on this bar or pick files • JPG, PNG, RAW, MP4, MOV, MKV (up to 2GB)
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-[1fr_auto] sm:flex sm:flex-wrap items-center gap-2 shrink-0 w-full lg:w-auto">
                <div className="flex items-center justify-between sm:justify-start gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5">
                  <span className="text-[11px] text-slate-400 font-medium">Folder:</span>
                  <select
                    value={workspaceUploadFolder}
                    onChange={e => setWorkspaceUploadFolder(e.target.value)}
                    className="bg-transparent text-xs text-cyan-300 font-semibold focus:outline-none cursor-pointer max-w-[130px] sm:max-w-none truncate"
                  >
                    {workspaceFolders.map(f => (
                      <option key={f} value={f} className="bg-slate-950 text-white">{f === 'All' ? 'Main / General' : f}</option>
                    ))}
                  </select>
                </div>
                <label className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-bold text-xs hover:brightness-110 transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 shadow-md shadow-cyan-500/20 whitespace-nowrap">
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span className="sm:hidden">Upload</span>
                  <span className="hidden sm:inline">Select Photos / Videos</span>
                  <input
                    type="file"
                    multiple
                    accept="image/*,video/*,.mkv,.mov,.mp4,.webm,.m4v"
                    onChange={e => {
                      handleSelectOrDropFiles(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {uploadFiles.length > 0 && (
              <div className="p-4 rounded-2xl bg-slate-950 border border-cyan-800/50 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="text-xs text-cyan-300 font-semibold">
                    📎 {uploadFiles.length} file(s) queued ({formatFileSize(uploadFiles.reduce((s, f) => s + f.size, 0))}) → Folder: <strong>{workspaceUploadFolder}</strong>
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {!isUploading && (
                      <>
                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-[11px] text-slate-300 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={compressVideosOnUpload}
                            onChange={e => setCompressVideosOnUpload(e.target.checked)}
                            className="accent-cyan-400 rounded"
                          />
                          <span>Compress videos</span>
                        </label>
                        <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-900 border border-slate-800 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setSkipDuplicatesOnUpload(true)}
                            className={`px-2.5 py-1 rounded-lg font-bold transition-all ${skipDuplicatesOnUpload
                              ? 'bg-cyan-500 text-slate-950 shadow'
                              : 'text-slate-400 hover:text-white'
                              }`}
                            title="Skip files whose filename already exists in this folder (keeps all existing files)"
                          >
                            Skip Same Files
                          </button>
                          <button
                            type="button"
                            onClick={() => setSkipDuplicatesOnUpload(false)}
                            className={`px-2.5 py-1 rounded-lg font-bold transition-all ${!skipDuplicatesOnUpload
                              ? 'bg-emerald-500 text-slate-950 shadow'
                              : 'text-slate-400 hover:text-white'
                              }`}
                            title="Upload even if filename matches — keeps both old and new files in gallery"
                          >
                            Upload Anyway (Keep Both)
                          </button>
                        </div>
                      </>
                    )}
                    {!isUploading && (
                      <button
                        type="button"
                        onClick={() => setUploadFiles([])}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs"
                      >
                        Clear Queue
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={isUploading}
                      className="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-bold text-xs hover:brightness-110 disabled:opacity-50 transition-all flex items-center gap-2"
                    >
                      {isUploading ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Uploading...
                        </>
                      ) : (
                        <>
                          <UploadCloud className="w-3.5 h-3.5" /> Start Upload ({uploadFiles.length})
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <p className="text-[11px] text-slate-300">
                  {skipDuplicatesOnUpload
                    ? 'Skip Same Files active: existing files stay in your gallery & duplicates are skipped; new files append alongside old media.'
                    : 'Upload Anyway active: all selected files upload and both old & new photos remain visible together in your gallery.'}
                </p>

                {/* Queued File Preview Pills */}
                {!isUploading && (
                  <div className="max-h-36 overflow-y-auto grid sm:grid-cols-2 gap-1.5 pr-1">
                    {uploadFiles.map((f, idx) => {
                      const isVid = isVideoFilename(f.name, f.type);
                      return (
                        <div key={`${f.name}-${idx}`} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-[11px]">
                          <div className="flex items-center gap-2 min-w-0">
                            {isVid ? <Film className="w-3.5 h-3.5 text-cyan-400 shrink-0" /> : <ImageIcon className="w-3.5 h-3.5 text-purple-400 shrink-0" />}
                            <span className="text-slate-200 truncate">{f.name}</span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-slate-500 font-mono">{formatFileSize(f.size)}</span>
                            <button type="button" onClick={() => removeQueuedFile(idx)} className="text-slate-500 hover:text-rose-400">
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Real-Time Progress Bar */}
                {isUploading && uploadProgress && (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300 truncate max-w-md">
                        {uploadProgress.phase === 'compressing' ? 'Compressing video:' : uploadProgress.phase === 'preparing' ? 'Checking / preparing:' : uploadProgress.phase === 'processing' ? 'Finalizing on server:' : 'Uploading:'} <strong className="text-white">{uploadProgress.currentFileLabel}</strong>
                      </span>
                      <div className="flex items-center gap-3 shrink-0 font-mono text-[11px]">
                        <span className="text-cyan-400 font-bold">{uploadProgress.percent}%</span>
                        <span className="text-slate-400">{uploadProgress.speedMBps.toFixed(1)} MB/s</span>
                        <button
                          type="button"
                          onClick={() => uploadAbortRef.current?.abort()}
                          className="text-rose-400 hover:text-rose-300 flex items-center gap-1 font-sans font-semibold"
                        >
                          <StopCircle className="w-3.5 h-3.5" /> Cancel
                        </button>
                      </div>
                    </div>
                    <div className="w-full h-2.5 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all duration-200"
                        style={{ width: `${uploadProgress.percent}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span>
                        {uploadProgress.completedFiles} / {uploadProgress.totalFiles} files finished
                        {uploadProgress.skippedFiles ? ` (${uploadProgress.skippedFiles} skipped)` : ''}
                      </span>
                      <span>{formatFileSize(uploadProgress.loadedBytes)} / {formatFileSize(uploadProgress.totalBytes)}</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </form>

          {/* 4. Folder & Album Filter Strip (Horizontal Swipe on Mobile, Wrapped on Desktop) */}
          <div className="p-3 sm:p-4 rounded-2xl sm:rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-2 sm:space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Folder className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-cyan-400" />
                <span className="text-[11px] sm:text-xs font-bold text-white uppercase tracking-wider">Folders</span>
              </div>
              <button
                onClick={() => setShowNewFolderModal(true)}
                className="px-2.5 py-1 rounded-lg sm:rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-800/40 text-[11px] sm:text-xs font-semibold flex items-center gap-1"
              >
                <FolderPlus className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> New Folder
              </button>
            </div>

            <div className="flex sm:flex-wrap items-center gap-1.5 sm:gap-2 overflow-x-auto sm:overflow-visible no-scrollbar pb-0.5">
              {workspaceFolders.map(f => {
                const count = f === 'All' ? eventMediaList.length : eventMediaList.filter(m => (m.folder_name || 'All') === f).length;
                const isActive = workspaceFolder === f;
                return (
                  <div
                    key={f}
                    className={`rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 transition-all inline-flex items-center border ${isActive
                      ? 'bg-cyan-500 text-slate-950 border-cyan-500 shadow-md shadow-cyan-500/20'
                      : 'bg-slate-950 text-slate-300 hover:text-white border-slate-800 hover:border-slate-700'
                      }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setWorkspaceFolder(f);
                        if (f !== 'All') setWorkspaceUploadFolder(f);
                      }}
                      className="px-2.5 py-1.5 sm:px-3 sm:py-2 inline-flex items-center gap-1.5 sm:gap-2"
                    >
                      <Folder className={`w-3 h-3 sm:w-3.5 sm:h-3.5 ${isActive ? 'text-slate-950' : 'text-cyan-400'}`} />
                      <span>{f}</span>
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${isActive ? 'bg-slate-950 text-cyan-400' : 'bg-slate-800 text-slate-400'
                        }`}>
                        {count}
                      </span>
                    </button>
                    {f !== 'All' && count === 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCustomFolders(prev => prev.filter(cf => cf !== f));
                          if (workspaceFolder === f) setWorkspaceFolder('All');
                          if (workspaceUploadFolder === f) setWorkspaceUploadFolder('All');
                        }}
                        title={`Remove empty folder "${f}"`}
                        className={`pr-2 pl-0.5 py-1.5 rounded-r-lg transition-colors ${isActive ? 'text-slate-900 hover:text-black' : 'text-slate-500 hover:text-rose-400'}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Google Photos-style People Clusters (Face AI) */}
            <div className="pt-2.5 border-t border-slate-800/80 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-[11px] sm:text-xs font-bold text-white uppercase tracking-wider">
                    People (Face AI)
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {indexedFacePhotoCount}/{eventMediaList.filter(m => m.type === 'photo').length} photos indexed
                  </span>
                </div>
                <button
                  type="button"
                  disabled={indexingFaces}
                  onClick={handleRunStudioFaceIndex}
                  className="px-2.5 py-1 rounded-lg sm:rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-60 text-emerald-300 border border-emerald-500/40 text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3 h-3 ${indexingFaces ? 'animate-spin' : ''}`} />
                  {indexingFaces
                    ? `Scanning ${faceIndexProgress?.done || 0}/${faceIndexProgress?.total || 0}...`
                    : faceClusters.length > 0
                      ? 'Sync New Faces'
                      : 'Index Faces (People)'}
                </button>
              </div>

              {faceClusters.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                  <button
                    type="button"
                    onClick={() => setSelectedPersonClusterId(null)}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold shrink-0 border transition-all ${
                      !selectedPersonClusterId
                        ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                        : 'bg-slate-950 text-slate-300 border-slate-800 hover:text-white'
                    }`}
                  >
                    All People
                  </button>
                  {faceClusters.slice(0, 20).map(cluster => {
                    const coverItem = eventMediaList.find(m => m.id === cluster.coverMediaId);
                    const coverThumb = coverItem?.thumbnailUrl || coverItem?.previewUrl || '';
                    const active = selectedPersonClusterId === cluster.clusterId;
                    return (
                      <button
                        key={cluster.clusterId}
                        type="button"
                        onClick={() => setSelectedPersonClusterId(active ? null : cluster.clusterId)}
                        className={`px-2 py-1 rounded-xl text-[11px] font-bold shrink-0 border inline-flex items-center gap-1.5 transition-all ${
                          active
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-md shadow-emerald-500/20'
                            : 'bg-slate-950 text-slate-200 border-slate-800 hover:border-emerald-500/50'
                        }`}
                      >
                        {coverThumb ? (
                          <img src={coverThumb} alt={cluster.label} className="w-5 h-5 rounded-full object-cover object-[50%_20%]" />
                        ) : (
                          <User className="w-4 h-4" />
                        )}
                        <span>{cluster.label}</span>
                        <span className={`px-1 rounded text-[10px] ${active ? 'bg-slate-950 text-emerald-300' : 'bg-slate-800 text-slate-400'}`}>
                          {cluster.photoCount}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* 5. Batch Action Toolbar (When 1+ items are selected) */}
          {selectedMediaIds.length > 0 && (
            <div className="sticky top-20 z-30 p-3.5 rounded-2xl bg-cyan-950/95 backdrop-blur-md border border-cyan-700 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in">
              <div className="flex items-center justify-between gap-2 text-cyan-200 text-xs font-bold">
                <span className="flex items-center gap-2">
                  <CheckSquare className="w-4 h-4 text-cyan-300" />
                  {selectedMediaIds.length} item(s) selected
                </span>
                <button
                  onClick={() => setSelectedMediaIds([])}
                  className="sm:hidden px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 text-xs"
                >
                  Clear
                </button>
              </div>

              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
                <select
                  onChange={e => {
                    if (e.target.value) handleBatchMove(e.target.value);
                  }}
                  defaultValue=""
                  className="px-3 py-2 sm:py-1.5 bg-slate-900 border border-cyan-800 rounded-xl text-xs text-white"
                >
                  <option value="" disabled>Move to Folder...</option>
                  {workspaceFolders.filter(f => f !== 'All').map(f => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>

                <button
                  onClick={handleBatchDelete}
                  disabled={isBatchOperating}
                  className="px-3.5 py-2 sm:py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete ({selectedMediaIds.length})
                </button>

                <button
                  onClick={() => setSelectedMediaIds([])}
                  className="hidden sm:inline-flex px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs"
                >
                  Deselect
                </button>
              </div>
            </div>
          )}

          {/* 6. Media Gallery Toolbar & Grid */}
          <div className="space-y-3 sm:space-y-4">
            <div className="p-2.5 sm:p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col gap-2 sm:gap-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs sm:text-sm font-bold text-white flex items-center gap-1.5 sm:gap-2 min-w-0">
                  <ImageIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-cyan-400 shrink-0" />
                  <span className="truncate">{workspaceFolder === 'All' ? 'All Media' : workspaceFolder}</span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-cyan-400 text-[10px] sm:text-[11px] font-mono shrink-0">
                    {filteredWorkspaceMedia.length}
                  </span>
                </h3>
                <div className="flex items-center gap-1.5 shrink-0">
                  {loadingMedia && <RefreshCw className="w-3.5 h-3.5 text-cyan-400 animate-spin" />}
                  {filteredWorkspaceMedia.length > 0 && (
                    <button
                      onClick={() => {
                        if (selectedMediaIds.length === filteredWorkspaceMedia.length && filteredWorkspaceMedia.length > 0) {
                          setSelectedMediaIds([]);
                        } else {
                          setSelectedMediaIds(filteredWorkspaceMedia.map(m => m.id));
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg sm:rounded-xl bg-slate-950 border border-slate-800 hover:border-cyan-500/40 text-[11px] sm:text-xs text-cyan-400 hover:text-cyan-300 font-semibold flex items-center gap-1 transition-colors"
                    >
                      <CheckSquare className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                      {selectedMediaIds.length === filteredWorkspaceMedia.length ? 'Deselect' : 'Select All'}
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                <SegmentedMediaSwitch
                  value={workspaceMediaFilter}
                  onChange={setWorkspaceMediaFilter}
                  compact
                  counts={{
                    all: eventMediaList.filter(m => workspaceFolder === 'All' || (m.folder_name || 'All') === workspaceFolder).length,
                    photo: eventMediaList.filter(m => (workspaceFolder === 'All' || (m.folder_name || 'All') === workspaceFolder) && m.type === 'photo').length,
                    video: eventMediaList.filter(m => (workspaceFolder === 'All' || (m.folder_name || 'All') === workspaceFolder) && m.type === 'video').length
                  }}
                />

                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2">
                  <select
                    value={workspaceMediaSort}
                    onChange={e => setWorkspaceMediaSort(e.target.value as any)}
                    className="px-2 py-1.5 bg-slate-950 border border-slate-800 rounded-lg sm:rounded-xl text-[11px] sm:text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
                    title="Sort Media"
                  >
                    <option value="newest">Newest First</option>
                    <option value="oldest">Oldest First</option>
                    <option value="name">Name (A–Z)</option>
                    <option value="size">Largest</option>
                  </select>

                  <div className="flex items-center justify-around bg-slate-950 border border-slate-800 rounded-lg sm:rounded-xl p-0.5 text-[10px] sm:text-[11px]">
                    {([
                      { id: 'compact', label: '3x' },
                      { id: 'standard', label: '2x' },
                      { id: 'large', label: '1x' }
                    ] as const).map((opt, idx) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setWorkspaceGridDensity(opt.id)}
                        className={`flex-1 sm:flex-none px-2 py-1 rounded-md sm:rounded-lg font-semibold transition-colors ${workspaceGridDensity === opt.id ? 'bg-slate-800 text-cyan-300' : 'text-slate-400 hover:text-white'}`}
                      >
                        <span className="sm:hidden">{opt.label}</span>
                        <span className="hidden sm:inline">{idx === 0 ? 'Compact' : idx === 1 ? 'Standard' : 'Large'}</span>
                      </button>
                    ))}
                  </div>

                  <input
                    type="text"
                    placeholder="Search file..."
                    value={workspaceMediaSearch}
                    onChange={e => setWorkspaceMediaSearch(e.target.value)}
                    className="col-span-2 px-2.5 py-1.5 bg-slate-950 border border-slate-800 rounded-lg sm:rounded-xl text-[11px] sm:text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500 w-full sm:w-44"
                  />
                </div>
              </div>
            </div>

            {loadingMedia && filteredWorkspaceMedia.length === 0 ? (
              <MediaGridSkeleton count={10} />
            ) : filteredWorkspaceMedia.length === 0 && !loadingMedia ? (
              <div className="p-8 sm:p-12 rounded-2xl sm:rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-2 sm:space-y-3">
                <Camera className="w-10 h-10 sm:w-12 sm:h-12 text-slate-600 mx-auto" />
                <h4 className="text-sm sm:text-base font-bold text-white">No media in "{workspaceFolder}"</h4>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Upload photos or videos above, or switch folders/filters.
                </p>
              </div>
            ) : (
              <>
                <div className={`grid ${workspaceGridDensity === 'compact'
                  ? 'grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2 sm:gap-3'
                  : workspaceGridDensity === 'large'
                    ? 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-5'
                    : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-4'
                  }`}>
                  {filteredWorkspaceMedia.slice(0, visibleWorkspaceCount).map(m => {
                    const isSelected = selectedMediaIds.includes(m.id);
                    const isVid = m.type === 'video';
                    const thumbSrc = m.thumbnailUrl || (m.thumbnail_key ? `/api/v1/storage/thumbnails/${m.thumbnail_key}` : '');
                    return (
                      <div
                        key={m.id}
                        className={`group relative rounded-2xl overflow-hidden border transition-all bg-slate-950 flex flex-col justify-between ${isSelected ? 'border-cyan-500 ring-2 ring-cyan-500/50' : 'border-slate-800 hover:border-cyan-500/40'
                          }`}
                      >
                        {/* Clean Uncropped Media Frame */}
                        <div
                          className="relative aspect-[4/3] bg-slate-950 cursor-pointer overflow-hidden"
                          onClick={() => setLightboxMedia(m)}
                        >
                          {thumbSrc ? (
                            <img
                              src={thumbSrc}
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
                              src={`${m.streamUrl || `/api/v1/media/${m.id}/stream`}?token=${encodeURIComponent(token)}#t=0.5`}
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
                            className={`absolute top-2 left-2 z-20 p-2 sm:p-1.5 rounded-lg backdrop-blur-md transition-all ${isSelected ? 'bg-cyan-500 text-slate-950 shadow-md' : 'bg-black/65 text-slate-200 opacity-90 sm:opacity-0 sm:group-hover:opacity-100'
                              }`}
                            title={isSelected ? 'Deselect' : 'Select'}
                          >
                            {isSelected ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                          </button>

                          {/* Folder Tag */}
                          <span className="absolute top-2 right-2 z-20 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-md text-[10px] font-semibold text-cyan-300 border border-white/10">
                            {m.folder_name || 'All'}
                          </span>

                          {/* Video Duration & Play Pill */}
                          {isVid && (
                            <span className="absolute bottom-2 left-2 z-20 px-2 py-0.5 rounded-md bg-black/80 text-white text-[10px] font-mono font-bold flex items-center gap-1 border border-cyan-500/40">
                              <Film className="w-3 h-3 text-cyan-400" />
                              {m.duration > 0 ? formatDuration(m.duration) : 'VIDEO'}
                            </span>
                          )}

                          {/* 1-Click Set as Event Cover Thumbnail */}
                          {m.thumbnail_key && selectedEventWorkspace && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSetEventCover(selectedEventWorkspace.id, { mediaId: m.id });
                              }}
                              disabled={isUpdatingCover}
                              title="Set as Event Cover Thumbnail"
                              className={`absolute bottom-2 right-2 z-20 px-2 py-0.5 rounded-md text-[10px] font-bold backdrop-blur-md border transition-all flex items-center gap-1 ${selectedEventWorkspace.cover_thumbnail_key === m.thumbnail_key
                                ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow'
                                : 'bg-black/75 text-slate-200 hover:bg-cyan-500 hover:text-slate-950 border-white/15 opacity-0 group-hover:opacity-100'
                                }`}
                            >
                              <Camera className="w-3 h-3" />
                              {selectedEventWorkspace.cover_thumbnail_key === m.thumbnail_key ? 'Cover' : 'Set Cover'}
                            </button>
                          )}

                          {/* Zoom / Play overlay hint */}
                          <div className="absolute inset-0 z-10 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                            <span className="px-3 py-1.5 rounded-full bg-black/75 text-white text-[11px] font-semibold flex items-center gap-1.5 border border-white/15">
                              {isVid ? <><Play className="w-3.5 h-3.5 text-cyan-400 fill-cyan-400" /> Play Video</> : <><Maximize2 className="w-3.5 h-3.5" /> Preview</>}
                            </span>
                          </div>
                        </div>

                        {/* Meta info & actions */}
                        <div className="p-1.5 sm:p-2.5 text-xs space-y-0.5 sm:space-y-1 border-t border-slate-900 bg-slate-950">
                          <p className="font-semibold text-white truncate text-[10px] sm:text-[11px]" title={m.original_filename}>
                            {m.original_filename}
                          </p>
                          <div className="flex items-center justify-between text-[9px] sm:text-[10px] text-slate-400">
                            <span className="truncate">
                              {m.previewSize && m.previewSize > 0 && m.previewSize < m.size ? (
                                <>
                                  <span className="text-emerald-400 font-semibold" title="Compressed streaming/preview size">{formatFileSize(m.previewSize)}</span>
                                  <span className="text-slate-500" title="Full lossless original download size"> • Orig {formatFileSize(m.size)}</span>
                                </>
                              ) : (
                                formatFileSize(m.size)
                              )}
                            </span>
                            <div className="flex items-center gap-0.5 sm:gap-1">
                              <button
                                type="button"
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  try {
                                    await downloadMediaFile(
                                      `/api/v1/customer/media/${m.id}/original?token=${encodeURIComponent(token)}`,
                                      m.original_filename || `PixLix_${m.id}`,
                                      { expectedSize: m.size }
                                    );
                                  } catch (err: any) {
                                    showToast?.(err?.message || 'Failed to download original file.', 'error');
                                  }
                                }}
                                className="p-1.5 sm:p-1 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-slate-900 transition-colors"
                                title="Download Original"
                              >
                                <Download className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteMedia(m.id, selectedEventWorkspace.id);
                                }}
                                className="p-1.5 sm:p-1 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-900 transition-colors"
                                title="Delete Media"
                              >
                                <Trash2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <LazyLoadSentinel
                  hasMore={filteredWorkspaceMedia.length > visibleWorkspaceCount}
                  onLoadMore={() => setVisibleWorkspaceCount(c => c + 36)}
                  label={`Load more media (${filteredWorkspaceMedia.length - visibleWorkspaceCount} remaining)`}
                />
              </>
            )}
          </div>
        </div>
      )}

      {/* Verify & Assign User Modal */}
      {assigningEvent && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 my-8">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" /> Verify & Assign User
              </h3>
              <button onClick={() => setAssigningEvent(null)} className="text-slate-400 hover:text-white text-sm">✕</button>
            </div>
            <p className="text-xs text-slate-400">
              Verify any user&apos;s unique <strong>@username</strong> or <strong>Email</strong> to assign upload access for <strong>{assigningEvent.title}</strong> ({assigningEvent.public_event_code}).
            </p>

            {assignedCrewList.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">Currently Assigned Users</span>
                <div className="space-y-1.5 max-h-36 overflow-y-auto dark-scroll">
                  {assignedCrewList.map(c => (
                    <div key={c.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate flex items-center gap-1.5">
                          <span className="truncate">{c.name}</span>
                          {c.role && (
                            <span className="px-1.5 py-0.2 rounded bg-cyan-950 text-cyan-300 border border-cyan-800/50 text-[9px] font-bold uppercase shrink-0">
                              {c.role}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-cyan-300 font-mono truncate">{c.username || c.email}</div>
                        {c.username && <div className="text-[10px] text-slate-400 truncate">{c.email}</div>}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleUnassignUploader(c.id)}
                        className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/60 shrink-0"
                        title="Remove from event"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleAssignUploader} autoComplete="off" className="space-y-4">
              <div>
                <label className="text-xs text-slate-300 font-medium">Unique @Username or Email</label>
                <div className="flex items-center gap-2 mt-1.5">
                  <input
                    type="text"
                    name="pixlix_verify_username"
                    autoComplete="off"
                    value={uploaderEmail}
                    onChange={e => {
                      setUploaderEmail(e.target.value);
                      setVerifiedAssignUsers([]);
                      setSelectedAssignUserId('');
                      setAssignVerifyError('');
                    }}
                    placeholder="e.g. @username or crew@studio.com"
                    className="flex-1 px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs sm:text-sm text-white font-mono focus:outline-none focus:border-cyan-500"
                    required
                  />
                  <button
                    type="button"
                    disabled={verifyingAssignUser || !uploaderEmail.trim()}
                    onClick={() => handleVerifyUserToAssign()}
                    className="px-3.5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-extrabold text-xs hover:brightness-110 disabled:opacity-40 shrink-0"
                  >
                    {verifyingAssignUser ? '...' : 'Verify'}
                  </button>
                </div>
              </div>

              {assignVerifyError && (
                <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-800/60 text-xs text-rose-300">
                  {assignVerifyError}
                </div>
              )}

              {verifiedAssignUsers.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Verified Account{verifiedAssignUsers.length > 1 ? 's (Select one)' : ''}
                  </div>
                  {verifiedAssignUsers.map(u => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => setSelectedAssignUserId(u.id)}
                      className={`w-full p-3 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all ${selectedAssignUserId === u.id
                        ? 'bg-emerald-950/50 border-emerald-500 shadow-sm'
                        : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                        }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-full overflow-hidden bg-slate-800 flex items-center justify-center text-xs font-black text-white uppercase shrink-0">
                          {u.avatarUrl ? <img src={u.avatarUrl} alt={u.name} className="w-full h-full object-cover" /> : String(u.name || 'PX').slice(0, 2)}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                            <span>{u.name}</span>
                            <span className="px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-300 text-[9px] font-bold uppercase">
                              {u.role}
                            </span>
                          </div>
                          <div className="text-[10px] text-emerald-300 font-mono truncate">{u.username}</div>
                          <div className="text-[10px] text-slate-400 truncate">{u.email}</div>
                        </div>
                      </div>
                      <CheckCircle2 className={`w-4 h-4 shrink-0 ${selectedAssignUserId === u.id ? 'text-emerald-400' : 'text-slate-600'}`} />
                    </button>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setAssigningEvent(null)}
                  className="px-4 py-2 text-sm text-slate-400 hover:text-white"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={!selectedAssignUserId && !uploaderEmail.includes('@')}
                  className="px-5 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-bold hover:brightness-110 disabled:opacity-40 text-sm shadow-lg shadow-cyan-500/20"
                >
                  {selectedAssignUserId ? 'Assign Verified User' : 'Assign Crew'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Credentials Deliver Modal (SRS 4.3) */}
      {credentialModalEvent && (() => {
        const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
        const directLink = `${origin}/?event=${credentialModalEvent.public_event_code}`;
        const displayPwd = credentialModalEvent._visiblePassword
          ? credentialModalEvent._visiblePassword
          : '(Set during creation — reset below if needed)';
        const copyPwd = credentialModalEvent._visiblePassword || '[Use Master Event Password]';

        return (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 my-8">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-white">Customer Access Credentials</h3>
                <button onClick={() => setCredentialModalEvent(null)} className="text-slate-400 hover:text-white text-sm font-semibold">✕</button>
              </div>
              <p className="text-xs text-slate-400">
                Deliver these credentials to <strong>{credentialModalEvent.title}</strong> for master photo & video access.
              </p>

              <div className="space-y-3 p-4 rounded-2xl bg-slate-950 border border-slate-800 text-xs">
                <div>
                  <span className="text-slate-500 block uppercase font-bold text-[10px]">Event Code</span>
                  <span className="text-cyan-300 font-mono text-base font-bold">{credentialModalEvent.public_event_code}</span>
                </div>
                <div>
                  <span className="text-slate-500 block uppercase font-bold text-[10px]">Master Password</span>
                  <span className="text-white font-mono text-sm font-semibold">{displayPwd}</span>
                </div>
                <div>
                  <span className="text-slate-500 block uppercase font-bold text-[10px]">Customer Direct Link</span>
                  <span className="text-slate-300 break-all underline">{directLink}</span>
                </div>
              </div>

              <button
                onClick={() => {
                  navigator.clipboard.writeText(`Your PixLix Gallery Access (${credentialModalEvent.title}):\nEvent Code: ${credentialModalEvent.public_event_code}\nPassword: ${copyPwd}\nDirect Link: ${directLink}`);
                  showToast('Credentials copied to clipboard for WhatsApp / SMS!');
                }}
                className="w-full py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-bold hover:brightness-110 text-xs flex items-center justify-center gap-2"
              >
                <Copy className="w-3.5 h-3.5" /> Copy Credentials for WhatsApp / SMS
              </button>

              <form onSubmit={handleResetCredentialPassword} className="pt-3 border-t border-slate-800 space-y-2">
                <label className="text-[11px] text-slate-400 font-semibold block">Set / Change Customer Master Password</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Enter new password..."
                    value={credResetPassword}
                    onChange={e => setCredResetPassword(e.target.value)}
                    className="flex-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-500"
                    required
                  />
                  <button
                    type="submit"
                    disabled={isResettingCredPwd}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-bold border border-slate-700"
                  >
                    {isResettingCredPwd ? 'Saving...' : 'Update'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Create Event Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="max-w-2xl w-full bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 my-4 max-h-[92vh] overflow-y-auto dark-scroll">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-lg sm:text-xl font-bold text-white">Create New Event Gallery</h3>
                <p className="text-[11px] text-slate-400">Arranged setup with live hosting packages assigned by Admin.</p>
              </div>
              <button onClick={() => setShowNewModal(false)} className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center text-sm">✕</button>
            </div>

            <form onSubmit={handleCreateEvent} className="space-y-4">
              {/* 1. Event Information */}
              <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-3">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-cyan-400">1. Event Details</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="text-xs text-slate-300 font-medium">Event Title</label>
                    <input
                      type="text"
                      placeholder="e.g., Sameer & Ananya Grand Wedding"
                      value={title}
                      onChange={e => setTitle(e.target.value)}
                      className="w-full mt-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-cyan-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-300 font-medium">Event Type</label>
                    <select
                      value={eventType}
                      onChange={e => setEventType(e.target.value)}
                      className="w-full mt-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-cyan-500"
                    >
                      <option value="Wedding">Wedding</option>
                      <option value="Pre-Wedding">Pre-Wedding</option>
                      <option value="Engagement">Engagement</option>
                      <option value="Reception">Reception</option>
                      <option value="Birthday">Birthday</option>
                      <option value="Corporate">Corporate</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs text-slate-300 font-medium">Event Date</label>
                    <input
                      type="date"
                      value={eventDate}
                      onChange={e => setEventDate(e.target.value)}
                      className="w-full mt-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-cyan-500"
                      required
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-xs text-slate-300 font-medium">Venue / Location</label>
                    <input
                      type="text"
                      placeholder="e.g., The Leela Palace, Udaipur"
                      value={venue}
                      onChange={e => setVenue(e.target.value)}
                      className="w-full mt-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>
              </div>

              {/* 2. Live Hosting Packages Assigned by Admin */}
              <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
                    2. Select Hosting Package ({packages.length} Live Admin Tier{packages.length === 1 ? '' : 's'})
                  </span>
                  <button
                    type="button"
                    onClick={fetchPackages}
                    className="text-[11px] text-cyan-400 hover:text-cyan-300 font-semibold flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" /> Sync Live
                  </button>
                </div>

                {packages.length === 0 ? (
                  <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-400 text-center">
                    Loading live hosting packages from Admin...
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {packages.map(p => {
                      const isSelected = selectedPkg === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedPkg(p.id)}
                          className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-1.5 ${isSelected
                            ? 'bg-cyan-950/50 border-cyan-400 ring-1 ring-cyan-400/50 shadow-md shadow-cyan-500/10'
                            : 'bg-slate-900 border-slate-800 hover:border-slate-600'
                            }`}
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <span className="text-xs font-bold text-white leading-snug line-clamp-2">{p.name}</span>
                            {isSelected && <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />}
                          </div>
                          <div className="text-sm font-black text-emerald-400">₹{p.price}</div>
                          <div className="text-[10px] text-slate-400 font-mono border-t border-slate-800/80 pt-1.5 flex items-center justify-between">
                            <span className="text-cyan-300 font-bold">{p.storage_quota_gb} GB</span>
                            <span>{p.file_limit} files • {p.retention_days} days</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 3. Customer Credentials & Pixligram Link */}
              <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-3">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-fuchsia-400">
                  3. Customer Access & Pixligram Link
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs text-slate-300 font-medium">Customer Name</label>
                    <input
                      type="text"
                      placeholder="Sameer & Ananya"
                      value={customerName}
                      onChange={e => setCustomerName(e.target.value)}
                      className="w-full mt-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-300 font-medium">Customer Email</label>
                    <input
                      type="email"
                      placeholder="client@example.com"
                      value={customerEmail}
                      onChange={e => setCustomerEmail(e.target.value)}
                      className="w-full mt-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-300 font-medium">Master Password *</label>
                    <input
                      type="text"
                      placeholder="Set event password (min 4 chars)"
                      value={newCustomerPassword}
                      onChange={e => setNewCustomerPassword(e.target.value)}
                      className="w-full mt-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs sm:text-sm text-white font-mono focus:outline-none focus:border-cyan-500"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-300 font-semibold flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-fuchsia-400" />
                    Customer Pixligram @Username (Optional — Sends Link Request)
                  </label>
                  <div className="flex items-center gap-2 mt-1">
                    <input
                      type="text"
                      placeholder="@username (auto-shows in customer Pixligram after accept)"
                      value={customerUsername}
                      onChange={e => { setCustomerUsername(e.target.value); setCustVerifyResult({ status: 'idle' }); }}
                      className="flex-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white font-mono focus:outline-none focus:border-fuchsia-500"
                    />
                    <button
                      type="button"
                      onClick={() => verifyCustomerHandleInput(customerUsername)}
                      className="px-3.5 py-2 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-xs font-bold shrink-0"
                    >
                      Verify
                    </button>
                  </div>
                  {custVerifyResult.status !== 'idle' && (
                    <p className={`mt-1 text-[11px] font-semibold ${custVerifyResult.status === 'ok' ? 'text-emerald-400' : custVerifyResult.status === 'err' ? 'text-rose-400' : 'text-slate-400'
                      }`}>
                      {custVerifyResult.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-1">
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
              <div
                onDragOver={e => { e.preventDefault(); setIsDragActive(true); }}
                onDragLeave={e => { e.preventDefault(); setIsDragActive(false); }}
                onDrop={e => {
                  e.preventDefault();
                  setIsDragActive(false);
                  handleSelectOrDropFiles(e.dataTransfer.files);
                }}
                className={`border-2 border-dashed rounded-2xl p-6 text-center transition-colors ${isDragActive ? 'border-cyan-400 bg-cyan-950/30' : 'border-slate-700 hover:border-cyan-500 bg-slate-950/60'
                  }`}
              >
                <UploadCloud className="w-10 h-10 text-cyan-400 mx-auto mb-2" />
                <h4 className="text-sm font-bold text-white">Drag & drop or select photos and videos</h4>
                <p className="text-xs text-slate-400 mt-1">Supports JPG, PNG, WebP, RAW, MP4, MOV, WebM</p>
                <input
                  type="file"
                  multiple
                  accept="image/*,video/*,.mkv,.mov,.mp4,.webm,.m4v"
                  onChange={e => { handleSelectOrDropFiles(e.target.files); e.target.value = ''; }}
                  className="mt-4 text-xs text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-cyan-500 file:text-slate-950 hover:file:brightness-110 cursor-pointer"
                />
              </div>

              {uploadFiles.length > 0 && (
                <div className="p-3 rounded-xl bg-cyan-950/40 border border-cyan-800/60 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-cyan-300 font-semibold">
                      📎 {uploadFiles.length} file(s) queued ({formatFileSize(uploadFiles.reduce((s, f) => s + f.size, 0))})
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {!isUploading && (
                        <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-900 border border-slate-800 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setSkipDuplicatesOnUpload(true)}
                            className={`px-2.5 py-1 rounded-lg font-bold transition-all ${skipDuplicatesOnUpload
                              ? 'bg-cyan-500 text-slate-950 shadow'
                              : 'text-slate-400 hover:text-white'
                              }`}
                          >
                            Skip Same Files
                          </button>
                          <button
                            type="button"
                            onClick={() => setSkipDuplicatesOnUpload(false)}
                            className={`px-2.5 py-1 rounded-lg font-bold transition-all ${!skipDuplicatesOnUpload
                              ? 'bg-emerald-500 text-slate-950 shadow'
                              : 'text-slate-400 hover:text-white'
                              }`}
                          >
                            Upload Anyway (Keep Both)
                          </button>
                        </div>
                      )}
                      <button
                        type="submit"
                        disabled={isUploading}
                        className="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-bold text-xs hover:brightness-110 disabled:opacity-50 transition-all flex items-center gap-2"
                      >
                        {isUploading ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Uploading ({uploadProgress?.percent || 0}%)...
                          </>
                        ) : (
                          <>
                            <UploadCloud className="w-3.5 h-3.5" /> Start Instant Upload
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-300">
                    {skipDuplicatesOnUpload
                      ? 'Skip Same Files active: existing files are kept & skipped; new files are added alongside all old media.'
                      : 'Upload Anyway active: all selected files upload and both old & new photos remain visible together.'}
                  </p>
                  {isUploading && uploadProgress && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-slate-300">
                        <span className="truncate">
                          {uploadProgress.phase === 'compressing' ? 'Compressing video:' : uploadProgress.phase === 'processing' ? 'Finalizing:' : 'Uploading:'} {uploadProgress.currentFileLabel}
                        </span>
                        <span className="font-mono text-cyan-400">{uploadProgress.percent}%</span>
                      </div>
                      <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden">
                        <div className="h-full bg-cyan-400 transition-all duration-200" style={{ width: `${uploadProgress.percent}%` }} />
                      </div>
                    </div>
                  )}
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

              {loadingMedia && eventMediaList.length === 0 ? (
                <MediaGridSkeleton count={8} />
              ) : eventMediaList.length === 0 && !loadingMedia ? (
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
                          className="w-full h-28 object-cover object-[50%_20%] group-hover:scale-105 transition-transform"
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
                        type="button"
                        onClick={() => handleDeleteMedia(m.id)}
                        className="absolute top-1.5 right-1.5 p-1.5 sm:p-1 rounded-lg bg-red-950/85 hover:bg-red-900 border border-red-700/60 text-red-300 opacity-95 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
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
              {/* Event Cover Thumbnail Editor */}
              <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex items-center gap-3.5">
                  <div className="w-16 h-20 shrink-0 rounded-xl overflow-hidden bg-slate-900 border border-slate-700/80 shadow">
                    {editingEvent.coverUrl || editingEvent.cover_thumbnail_key ? (
                      <img
                        src={editingEvent.coverUrl || `/api/v1/storage/thumbnails/${editingEvent.cover_thumbnail_key}`}
                        alt={editingEvent.title}
                        className="w-full h-full object-cover object-[50%_20%]"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-600">
                        <Camera className="w-5 h-5" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-2">
                    <div>
                      <span className="text-xs font-bold text-white block">Event Thumbnail / Cover Photo</span>
                      <span className="text-[11px] text-slate-400">
                        {editingEvent.custom_cover_thumbnail_key ? 'Custom cover set' : 'Auto cover from gallery'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className={`px-3 py-1.5 rounded-xl bg-cyan-500 hover:brightness-110 text-slate-950 font-bold text-[11px] inline-flex items-center gap-1.5 cursor-pointer transition-all ${isUpdatingCover ? 'opacity-50 pointer-events-none' : ''}`}>
                        {isUpdatingCover ? <RefreshCw className="w-3 h-3 animate-spin" /> : <UploadCloud className="w-3 h-3" />}
                        <span>Upload Cover Photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={isUpdatingCover}
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleSetEventCover(editingEvent.id, { file });
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {editingEvent.custom_cover_thumbnail_key && (
                        <button
                          type="button"
                          disabled={isUpdatingCover}
                          onClick={() => handleSetEventCover(editingEvent.id, { reset: true })}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-[11px] font-semibold"
                        >
                          Reset Auto
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {editModalMedia.length > 0 && (
                  <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      Or pick thumbnail from gallery photos
                    </span>
                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                      {editModalMedia.slice(0, 24).map((m) => {
                        const isCurrent = editingEvent.cover_thumbnail_key === m.thumbnail_key;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            disabled={isUpdatingCover}
                            onClick={() => handleSetEventCover(editingEvent.id, { mediaId: m.id })}
                            title={`Use ${m.original_filename}`}
                            className={`relative w-12 h-12 shrink-0 rounded-lg overflow-hidden border-2 transition-all ${isCurrent
                              ? 'border-cyan-400 ring-2 ring-cyan-500/40 scale-105'
                              : 'border-slate-800 hover:border-slate-500 opacity-85 hover:opacity-100'
                              }`}
                          >
                            <img
                              src={m.thumbnailUrl || `/api/v1/storage/thumbnails/${m.thumbnail_key}`}
                              alt={m.original_filename}
                              className="w-full h-full object-cover object-[50%_20%]"
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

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

              <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-fuchsia-500/30 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="text-xs text-slate-200 font-bold flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-fuchsia-400" />
                    Customer Pixligram @Username (Link Invite)
                  </label>
                  {editingEvent?.invite_status && (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${editingEvent.invite_status === 'accepted'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : editingEvent.invite_status === 'declined'
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      }`}>
                      {editingEvent.invite_status === 'accepted' ? 'Accepted & Linked' : editingEvent.invite_status === 'declined' ? 'Declined' : 'Pending Customer Accept'}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="e.g. @manish — customer accepts in Pixligram"
                    value={editCustomerUsername}
                    onChange={e => { setEditCustomerUsername(e.target.value); setCustVerifyResult({ status: 'idle' }); }}
                    className="flex-1 px-3.5 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white font-mono focus:outline-none focus:border-fuchsia-500"
                  />
                  <button
                    type="button"
                    onClick={() => verifyCustomerHandleInput(editCustomerUsername)}
                    className="px-3 py-2 rounded-xl bg-fuchsia-600/80 hover:bg-fuchsia-500 text-white text-xs font-bold shrink-0"
                  >
                    Verify @
                  </button>
                </div>
                {custVerifyResult.status !== 'idle' && (
                  <p className={`text-[11px] font-semibold ${custVerifyResult.status === 'ok' ? 'text-emerald-400' : custVerifyResult.status === 'err' ? 'text-rose-400' : 'text-slate-400'
                    }`}>
                    {custVerifyResult.message}
                  </p>
                )}
                <p className="text-[11px] text-slate-400">
                  When the customer accepts the link request, this gallery automatically shows in their Pixligram &amp; Event portal after login.
                </p>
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
          <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <FolderPlus className="w-5 h-5 text-cyan-400" /> Create New Album / Folder
              </h3>
              <button
                type="button"
                onClick={() => setShowNewFolderModal(false)}
                className="text-slate-400 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-slate-400">Pick a quick suggestion below or enter a custom album name.</p>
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

              {/* Suggested Folder Name Chips */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                  Suggested Folder Names
                </span>
                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
                  {[
                    'Highlights',
                    'Ceremony',
                    'Reception',
                    'Haldi & Mehendi',
                    'Pre-Wedding',
                    'Family',
                    'Sangeet',
                    'Engagement',
                    'Ring Ceremony',
                    'Tilak',
                    'Matkor',
                    'Baraat',
                    'Varmala',
                    'Vidaai',
                    'Couple Portraits',
                    'Candid Moments',
                    'Stage & Decor',
                    'Bride & Groom',
                    'Birthday',
                    'Reels & Teasers'
                  ]
                    .filter(name => !workspaceFolders.some(wf => wf.toLowerCase() === name.toLowerCase()))
                    .map(name => {
                      const isSelected = newFolderNameInput.trim().toLowerCase() === name.toLowerCase();
                      return (
                        <button
                          key={name}
                          type="button"
                          onClick={() => setNewFolderNameInput(name)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors border ${isSelected
                            ? 'bg-cyan-500/20 border-cyan-500 text-cyan-300 font-semibold'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-cyan-500/50 hover:text-white'
                            }`}
                        >
                          + {name}
                        </button>
                      );
                    })}
                </div>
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

      {/* Lightbox Fullscreen Preview & Video Player Modal */}
      {lightboxMedia && (
        <MediaLightbox
          items={filteredWorkspaceMedia.length > 0 ? filteredWorkspaceMedia : eventMediaList}
          currentItem={lightboxMedia}
          onClose={() => setLightboxMedia(null)}
          onSelectItem={setLightboxMedia}
          streamUrlFor={(m) => `${m.streamUrl || `/api/v1/media/${m.id}/stream`}?token=${encodeURIComponent(token)}`}
          previewUrlFor={(m) => m.previewUrl || m.thumbnailUrl || ''}
          downloadUrlFor={(m) => `/api/v1/customer/media/${m.id}/original?token=${encodeURIComponent(token)}`}
          downloadLabel="Download Original"
          onDownloadError={(msg) => showToast?.(msg, 'error')}
        />
      )}
    </div>
  );
}
