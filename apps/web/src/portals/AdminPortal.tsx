import React, { useState, useEffect, useCallback } from 'react';
import {
  Camera, Lock, QrCode, Download, ShieldCheck,
  RefreshCw, Users, Sparkles, KeyRound,
  Edit3, Trash2, Film, Search, X, Plus,
  CreditCard, Layers, Database, Settings, HardDrive, Wallet,
  CheckCircle2, Menu, ChevronRight, Building2, User
} from 'lucide-react';
import { PasswordInput } from '../components/PasswordInput';
import { AdminDashboardSkeleton, MediaGridSkeleton } from '../components/SkeletonLoaders';
import { DeleteConfirmModal, DeleteConfirmRequest } from '../components/DeleteConfirmModal';

type AdminSection =
  | 'overview'
  | 'events'
  | 'guests'
  | 'social-all'
  | 'social-vybes'
  | 'social-moments'
  | 'social-fitcheck'
  | 'users-studios'
  | 'users-customers'
  | 'users-crew'
  | 'users-all'
  | 'pay-orders'
  | 'pay-payouts'
  | 'pay-packages'
  | 'pay-download-price'
  | 'pay-receiving'
  | 'sys-storage'
  | 'sys-audit'
  | 'sys-settings';

export function AdminPortal({ token, user, onLoginSuccess, showToast }: any) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [dashboard, setDashboard] = useState<any>(null);
  const [loadingDash, setLoadingDash] = useState(false);
  const [activeSection, setActiveSection] = useState<AdminSection>('overview');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Search & Filters
  const [userSearch, setUserSearch] = useState('');
  const [eventSearch, setEventSearch] = useState('');
  const [txStatusFilter, setTxStatusFilter] = useState<string>('all');
  const [txTypeFilter, setTxTypeFilter] = useState<string>('all');
  const [auditSearch, setAuditSearch] = useState('');
  const [guestSearch, setGuestSearch] = useState('');

  // Social Moderation State
  const [socialData, setSocialData] = useState<{ posts: any[]; moments: any[] } | null>(null);
  const [socialLoading, setSocialLoading] = useState(false);
  const [socialSearch, setSocialSearch] = useState('');

  // Modals & Forms
  const [editingUser, setEditingUser] = useState<any>(null);
  const [editUserForm, setEditUserForm] = useState({
    name: '',
    role: 'customer',
    status: 'active',
    studioName: '',
    verificationStatus: 'verified',
    newPassword: ''
  });

  const [showCreateUser, setShowCreateUser] = useState(false);
  const [createUserForm, setCreateUserForm] = useState({
    name: '',
    email: '',
    mobile: '',
    password: '',
    role: 'photographer',
    studioName: '',
    verificationStatus: 'verified'
  });

  const [pwdResetEvent, setPwdResetEvent] = useState<any>(null);
  const [eventNewPassword, setEventNewPassword] = useState('');

  const [packageEdits, setPackageEdits] = useState<Record<string, any>>({});
  const [showNewPackage, setShowNewPackage] = useState(false);
  const [newPackageForm, setNewPackageForm] = useState({
    name: '',
    price: 399,
    storage_quota_gb: 30,
    file_limit: 1500,
    retention_days: 120
  });

  const [settingsForm, setSettingsForm] = useState({
    defaultDownloadPrice: 3,
    otherPersonDownloadPrice: 50,
    maintenanceMode: false,
    maintenanceMessage: 'Platform is undergoing scheduled maintenance. Please check back shortly.',
    allowStudioSignup: true,
    allowGuestSocial: true,
    announcementBanner: '',
    applyDownloadPriceToExisting: false,
    paymentUpiId: 'pixligram@upi',
    paymentUpiName: 'Pixligram Platform',
    paymentQrImageUrl: '',
    bankAccountHolder: '',
    bankAccountNumber: '',
    bankIfsc: '',
    bankName: '',
    bankBranch: ''
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [cleaningCloud, setCleaningCloud] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmRequest | null>(null);

  const isAdmin = user?.role === 'admin';

  const fetchDashboard = useCallback(async () => {
    if (!token || !isAdmin) return;
    setLoadingDash(true);
    try {
      const res = await fetch('/api/v1/admin/dashboard', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store'
      });
      if (res.ok) {
        const data = await res.json();
        setDashboard(data);
        if (data?.packages) {
          const map: Record<string, any> = {};
          for (const pkg of data.packages) {
            map[pkg.id] = {
              name: pkg.name,
              price: pkg.price,
              storage_quota_gb: pkg.storage_quota_gb,
              file_limit: pkg.file_limit,
              retention_days: pkg.retention_days,
              active: Boolean(pkg.active)
            };
          }
          setPackageEdits(map);
        }
        if (data?.settings) {
          setSettingsForm(prev => ({
            ...prev,
            defaultDownloadPrice: Number(data.settings.defaultDownloadPrice ?? 3),
            otherPersonDownloadPrice: Number(data.settings.otherPersonDownloadPrice ?? 50),
            maintenanceMode: Boolean(data.settings.maintenanceMode),
            maintenanceMessage: data.settings.maintenanceMessage || prev.maintenanceMessage,
            allowStudioSignup: Boolean(data.settings.allowStudioSignup),
            allowGuestSocial: Boolean(data.settings.allowGuestSocial),
            announcementBanner: data.settings.announcementBanner || '',
            paymentUpiId: data.settings.paymentUpiId || 'pixligram@upi',
            paymentUpiName: data.settings.paymentUpiName || 'Pixligram Platform',
            paymentQrImageUrl: data.settings.paymentQrImageUrl || '',
            bankAccountHolder: data.settings.bankAccountHolder || '',
            bankAccountNumber: data.settings.bankAccountNumber || '',
            bankIfsc: data.settings.bankIfsc || '',
            bankName: data.settings.bankName || '',
            bankBranch: data.settings.bankBranch || ''
          }));
        }
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err?.error || 'Could not load dashboard metrics', 'error');
      }
    } catch { } finally {
      setLoadingDash(false);
    }
  }, [token, isAdmin, showToast]);

  const fetchSocialModeration = useCallback(async () => {
    if (!token || !isAdmin) return;
    setSocialLoading(true);
    try {
      const res = await fetch('/api/v1/admin/social', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store'
      });
      if (res.ok) {
        setSocialData(await res.json());
      }
    } catch { } finally {
      setSocialLoading(false);
    }
  }, [token, isAdmin]);

  useEffect(() => {
    if (token && isAdmin) {
      fetchDashboard();
    }
  }, [token, isAdmin, fetchDashboard]);

  useEffect(() => {
    if (token && isAdmin && activeSection.startsWith('social-') && !socialData) {
      fetchSocialModeration();
    }
  }, [token, isAdmin, activeSection, socialData, fetchSocialModeration]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, expectedRole: 'admin' })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      onLoginSuccess(data.token, data.user);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleMaintenanceCleanup = async () => {
    setCleaningCloud(true);
    try {
      const res = await fetch('/api/v1/admin/maintenance/cleanup', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Cleanup failed');
      showToast(data.message || 'Cloud caches flushed and synced');
      await fetchDashboard();
      if (socialData) await fetchSocialModeration();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setCleaningCloud(false);
    }
  };

  // --- EVENTS ACTIONS ---
  const handleUpdateEventStatus = async (eventId: string, newStatus: string) => {
    try {
      const res = await fetch(`/api/v1/admin/events/${eventId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: newStatus })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update event status');
      showToast(`Event status updated to ${newStatus}`);
      fetchDashboard();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleResetEventPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pwdResetEvent) return;
    try {
      const res = await fetch(`/api/v1/admin/events/${pwdResetEvent.id}/reset-password`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ newPassword: eventNewPassword })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reset password');
      showToast(data.message || 'Event password updated');
      setPwdResetEvent(null);
      setEventNewPassword('');
      fetchDashboard();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteEvent = (evt: any) => {
    setDeleteConfirm({
      title: `Delete "${evt.title}"`,
      description: `Permanently delete "${evt.title}" (${evt.public_event_code}) and ALL ${evt.media_count} uploaded photos/videos & guest links? This cannot be undone.`,
      confirmButtonLabel: 'Delete Event',
      onConfirm: async () => {
        try {
          const res = await fetch(`/api/v1/admin/events/${evt.id}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` }
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Failed to delete event');
          showToast(`Event "${evt.title}" deleted (${data.deletedAssets} assets removed)`);
          fetchDashboard();
        } catch (err: any) {
          showToast(err.message, 'error');
        }
      }
    });
  };

  // --- USERS ACTIONS ---
  const handleToggleUserStatus = async (userId: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'active' ? 'suspended' : 'active';
    try {
      const res = await fetch(`/api/v1/admin/users/${userId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: nextStatus })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update user status');
      showToast(`User status set to ${nextStatus}`);
      fetchDashboard();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleQuickVerifyStudio = async (u: any, nextStatus: 'verified' | 'rejected') => {
    try {
      const res = await fetch(`/api/v1/admin/users/${u.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ verificationStatus: nextStatus })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Verification update failed');
      showToast(`Studio "${u.studio_name || u.name}" marked ${nextStatus}`);
      fetchDashboard();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const openEditUserModal = (u: any) => {
    setEditingUser(u);
    setEditUserForm({
      name: u.name || '',
      role: u.role || 'customer',
      status: u.status || 'active',
      studioName: u.studio_name || '',
      verificationStatus: u.verification_status || 'verified',
      newPassword: ''
    });
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    try {
      const payload: any = {
        name: editUserForm.name,
        role: editUserForm.role,
        status: editUserForm.status
      };
      if (editUserForm.role === 'photographer') {
        payload.studioName = editUserForm.studioName;
        payload.verificationStatus = editUserForm.verificationStatus;
      }
      if (editUserForm.newPassword.trim()) {
        payload.newPassword = editUserForm.newPassword.trim();
      }
      const res = await fetch(`/api/v1/admin/users/${editingUser.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update user');
      showToast('User account updated');
      setEditingUser(null);
      fetchDashboard();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(createUserForm)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create account');
      showToast(`Created ${createUserForm.role} account "${createUserForm.name}"`);
      setShowCreateUser(false);
      setCreateUserForm({
        name: '',
        email: '',
        mobile: '',
        password: '',
        role: activeSection === 'users-customers' ? 'customer' : 'photographer',
        studioName: '',
        verificationStatus: 'verified'
      });
      fetchDashboard();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteUser = (u: any) => {
    setDeleteConfirm({
      title: `Delete User "${u.name}"`,
      description: `Permanently delete user "${u.name}" (${u.email})? This cannot be undone.`,
      confirmButtonLabel: 'Delete User',
      onConfirm: async () => {
        try {
          const res = await fetch(`/api/v1/admin/users/${u.id}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` }
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Failed to delete user');
          showToast(`Deleted user ${u.name}`);
          fetchDashboard();
        } catch (err: any) {
          showToast(err.message, 'error');
        }
      }
    });
  };

  // --- PACKAGES ACTIONS ---
  const handleSavePackage = async (pkgId: string) => {
    const draft = packageEdits[pkgId];
    if (!draft) return;
    try {
      const res = await fetch(`/api/v1/admin/packages/${pkgId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(draft)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update package');
      showToast(`Package "${draft.name}" saved!`);
      fetchDashboard();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleCreatePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/admin/packages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(newPackageForm)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create package');
      showToast('New hosting package created!');
      setShowNewPackage(false);
      setNewPackageForm({ name: '', price: 399, storage_quota_gb: 30, file_limit: 1500, retention_days: 120 });
      fetchDashboard();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  // --- SOCIAL MODERATION ACTIONS ---
  const handleDeleteSocialPost = (postId: string, authorName: string) => {
    setDeleteConfirm({
      title: 'Delete Pixligram Post',
      description: `Permanently remove post by "${authorName}" across Pixligram & Cloud?`,
      confirmButtonLabel: 'Delete Post',
      onConfirm: async () => {
        try {
          const res = await fetch(`/api/v1/admin/social/posts/${postId}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` }
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Failed to delete post');
          showToast('Post removed from Pixligram');
          fetchSocialModeration();
          fetchDashboard();
        } catch (err: any) {
          showToast(err.message, 'error');
        }
      }
    });
  };

  const handleDeleteSocialMoment = (momentId: string, authorName: string) => {
    setDeleteConfirm({
      title: 'Delete 24h Moment',
      description: `Remove 24h Moment by "${authorName}"?`,
      confirmButtonLabel: 'Delete Moment',
      onConfirm: async () => {
        try {
          const res = await fetch(`/api/v1/admin/social/moments/${momentId}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` }
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Failed to delete moment');
          showToast('Moment removed');
          fetchSocialModeration();
          fetchDashboard();
        } catch (err: any) {
          showToast(err.message, 'error');
        }
      }
    });
  };

  // --- GUEST SHARES ACTIONS ---
  const handleGuestShareAction = async (shareId: string, action: 'revoke' | 'activate' | 'delete') => {
    const runAction = async () => {
      try {
        const url = action === 'delete'
          ? `/api/v1/guest-shares/${shareId}`
          : `/api/v1/guest-shares/${shareId}/${action}`;
        const res = await fetch(url, {
          method: action === 'delete' ? 'DELETE' : 'PATCH',
          headers: { Authorization: `Bearer ${token}` }
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Guest link update failed');
        showToast(data.message || 'Guest invite updated');
        fetchDashboard();
      } catch (err: any) {
        showToast(err.message, 'error');
      }
    };
    if (action === 'delete') {
      setDeleteConfirm({
        title: 'Delete Guest Invite Link',
        description: 'Permanently delete this guest invite link? Guests will lose access immediately.',
        confirmButtonLabel: 'Delete Link',
        onConfirm: runAction
      });
      return;
    }
    await runAction();
  };

  // --- CREATOR PAYOUT ACTIONS ---
  const handleUpdatePayoutStatus = async (payoutId: string, status: 'paid' | 'rejected') => {
    try {
      const res = await fetch(`/api/v1/admin/payouts/${payoutId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update payout');
      showToast(`Payout marked ${status}`);
      fetchDashboard();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  // --- PLATFORM SETTINGS ---
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch('/api/v1/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(settingsForm)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save platform settings');
      showToast('Platform settings saved globally!');
      setSettingsForm(prev => ({ ...prev, applyDownloadPriceToExisting: false }));
      fetchDashboard();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  // --- UPLOAD CUSTOM PAYMENT QR ---
  const handleUploadPaymentQr = async (file: File | undefined) => {
    if (!file) return;
    setUploadingQr(true);
    try {
      const fd = new FormData();
      fd.append('qr', file);
      const res = await fetch('/api/v1/admin/payment-qr', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to upload QR image');
      setSettingsForm(f => ({ ...f, paymentQrImageUrl: data.qrUrl || '' }));
      showToast('Payment QR uploaded and saved!');
      fetchDashboard();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setUploadingQr(false);
    }
  };

  // --- CSV EXPORT ---
  const handleExportTransactionsCsv = () => {
    const rows = filteredTransactions;
    if (!rows.length) return showToast('No transactions to export', 'error');
    const headers = ['Order ID', 'Event', 'Order Type', 'Amount (INR)', 'Status', 'Gateway Ref', 'Created At'];
    const csvLines = [
      headers.join(','),
      ...rows.map((tx: any) =>
        [
          tx.id,
          `"${String(tx.event_title || tx.event_id || '').replace(/"/g, '""')}"`,
          tx.order_type,
          tx.amount,
          tx.status,
          tx.gateway_reference || 'gateway_sim',
          tx.created_at
        ].join(',')
      )
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pixligram-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${rows.length} transactions to CSV`);
  };

  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto my-12 p-8 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl space-y-4">
        <div className="flex items-center gap-2 text-rose-400 text-xs font-bold uppercase tracking-wider">
          <Lock className="w-4 h-4" /> Admin Root Access
        </div>
        <h2 className="text-2xl font-bold text-white">Platform Admin Sign-In</h2>
        <p className="text-slate-400 text-sm">Sign in to manage PixLix Events, Pixligram Social, Studios, Customers, Payments, and Cloud Storage.</p>

        <form onSubmit={handleLogin} className="space-y-4 pt-2">
          <div>
            <label className="text-xs text-slate-300 font-medium">Admin Email</label>
            <input
              type="email"
              placeholder="admin@pixligram.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="w-full mt-1 px-4 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-rose-500"
              required
            />
          </div>
          <div>
            <label className="text-xs text-slate-300 font-medium">Password</label>
            <PasswordInput
              placeholder="••••••••••••"
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="mt-1"
              inputClassName="w-full py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-rose-500"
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

  // Derived collections
  const allUsers = dashboard?.users || [];
  const studiosCount = allUsers.filter((u: any) => u.role === 'photographer').length;
  const customersCount = allUsers.filter((u: any) => u.role === 'customer').length;
  const crewCount = allUsers.filter((u: any) => u.role === 'uploader' || u.role === 'admin').length;

  const filteredUsers = allUsers.filter((u: any) => {
    if (activeSection === 'users-studios' && u.role !== 'photographer') return false;
    if (activeSection === 'users-customers' && u.role !== 'customer') return false;
    if (activeSection === 'users-crew' && u.role !== 'uploader' && u.role !== 'admin') return false;
    const q = userSearch.toLowerCase();
    return (
      !q ||
      u.name?.toLowerCase().includes(q) ||
      u.email?.toLowerCase().includes(q) ||
      u.studio_name?.toLowerCase().includes(q) ||
      u.role?.toLowerCase().includes(q)
    );
  });

  const filteredEvents = (dashboard?.events || []).filter((e: any) => {
    const q = eventSearch.toLowerCase();
    return (
      !q ||
      e.title?.toLowerCase().includes(q) ||
      e.public_event_code?.toLowerCase().includes(q) ||
      e.photographer_name?.toLowerCase().includes(q)
    );
  });

  const filteredTransactions = (dashboard?.transactions || []).filter((tx: any) => {
    if (txStatusFilter !== 'all' && tx.status !== txStatusFilter) return false;
    if (txTypeFilter !== 'all' && tx.order_type !== txTypeFilter) return false;
    return true;
  });

  const filteredAuditLogs = (dashboard?.auditLogs || []).filter((log: any) => {
    const q = auditSearch.toLowerCase();
    return (
      !q ||
      log.action?.toLowerCase().includes(q) ||
      log.reason?.toLowerCase().includes(q) ||
      log.target_id?.toLowerCase().includes(q) ||
      log.actor_name?.toLowerCase().includes(q) ||
      log.actor_id?.toLowerCase().includes(q)
    );
  });

  const filteredGuestShares = (dashboard?.guestShares || []).filter((gs: any) => {
    const q = guestSearch.toLowerCase();
    return (
      !q ||
      gs.title?.toLowerCase().includes(q) ||
      gs.event_title?.toLowerCase().includes(q) ||
      gs.public_event_code?.toLowerCase().includes(q) ||
      gs.token?.toLowerCase().includes(q)
    );
  });

  const filteredSocialPosts = (socialData?.posts || []).filter((p: any) => {
    if (activeSection === 'social-vybes' && !p.is_vybe) return false;
    if (activeSection === 'social-fitcheck' && !p.has_fit_check) return false;
    const q = socialSearch.toLowerCase();
    return (
      !q ||
      p.author_name?.toLowerCase().includes(q) ||
      p.caption?.toLowerCase().includes(q) ||
      p.id?.toLowerCase().includes(q)
    );
  });

  const filteredSocialMoments = (socialData?.moments || []).filter((m: any) => {
    const q = socialSearch.toLowerCase();
    return (
      !q ||
      m.author_name?.toLowerCase().includes(q) ||
      m.caption?.toLowerCase().includes(q) ||
      m.id?.toLowerCase().includes(q)
    );
  });

  const mongoUsedPct = dashboard?.mongoStats
    ? Math.min(100, Math.round((dashboard.mongoStats.totalUsedMB / (dashboard.mongoStats.quotaMB || 512)) * 1000) / 10)
    : 0;
  const totalGrossRevenue =
    (dashboard?.stats?.packageRevenueINR || 0) + (dashboard?.stats?.downloadRevenueINR || 0);

  type MainCategoryId = 'overview' | 'events' | 'social' | 'users' | 'payments' | 'system';

  const activeMainCategory: MainCategoryId =
    activeSection === 'overview'
      ? 'overview'
      : activeSection === 'events' || activeSection === 'guests'
        ? 'events'
        : activeSection.startsWith('social-')
          ? 'social'
          : activeSection.startsWith('users-')
            ? 'users'
            : activeSection.startsWith('pay-')
              ? 'payments'
              : 'system';

  const mainCategories: Array<{
    id: MainCategoryId;
    defaultSection: AdminSection;
    label: string;
    subtitle: string;
    badge?: string | number;
    icon: any;
    accent?: string;
  }> = [
    {
      id: 'overview',
      defaultSection: 'overview',
      label: 'Dashboard Overview',
      subtitle: 'KPIs & quick health',
      icon: Layers
    },
    {
      id: 'events',
      defaultSection: 'events',
      label: 'PixLix Events',
      subtitle: 'Galleries & QR invites',
      badge: dashboard?.events?.length ?? 0,
      icon: Camera
    },
    {
      id: 'social',
      defaultSection: 'social-all',
      label: 'Pixligram Social',
      subtitle: 'Posts, Vybes & Moments',
      badge: dashboard?.socialStats?.totalPosts ?? 0,
      icon: Sparkles
    },
    {
      id: 'users',
      defaultSection: 'users-studios',
      label: 'Users & Accounts',
      subtitle: 'Studios, Customers & Crew',
      badge: allUsers.length,
      icon: Users
    },
    {
      id: 'payments',
      defaultSection: 'pay-orders',
      label: 'Payments & Pricing',
      subtitle: 'Orders, Payouts & Tiers',
      badge: dashboard?.transactions?.length ?? 0,
      icon: CreditCard,
      accent: (dashboard?.socialStats?.pendingPayoutsCount || 0) > 0 ? 'text-amber-400' : undefined
    },
    {
      id: 'system',
      defaultSection: 'sys-storage',
      label: 'System & Security',
      subtitle: 'Cloud DB, Audit & Rules',
      badge: `${mongoUsedPct}%`,
      icon: ShieldCheck
    }
  ];

  const subTabsByCategory: Record<MainCategoryId, Array<{ id: AdminSection; label: string; badge?: string | number; icon: any }>> = {
    overview: [],
    events: [
      { id: 'events', label: 'Event Galleries', badge: dashboard?.events?.length ?? 0, icon: Camera },
      { id: 'guests', label: 'Guest QR Invites', badge: dashboard?.guestShares?.length ?? 0, icon: QrCode }
    ],
    social: [
      { id: 'social-all', label: 'All Posts & Collages', badge: dashboard?.socialStats?.totalPosts ?? 0, icon: Sparkles },
      { id: 'social-vybes', label: 'Vybe Reels', badge: dashboard?.socialStats?.vybesCount ?? 0, icon: Film },
      { id: 'social-moments', label: '24h Moments', badge: dashboard?.socialStats?.activeMoments ?? 0, icon: RefreshCw },
      { id: 'social-fitcheck', label: 'FitChecks', badge: dashboard?.socialStats?.fitChecksCount ?? 0, icon: CheckCircle2 }
    ],
    users: [
      { id: 'users-studios', label: 'Studios', badge: studiosCount, icon: Building2 },
      { id: 'users-customers', label: 'Customers', badge: customersCount, icon: User },
      { id: 'users-crew', label: 'Crew & Admins', badge: crewCount, icon: Users },
      { id: 'users-all', label: 'All Accounts', badge: allUsers.length, icon: Search }
    ],
    payments: [
      { id: 'pay-orders', label: 'Orders & Revenue', badge: dashboard?.transactions?.length ?? 0, icon: CreditCard },
      { id: 'pay-payouts', label: 'Creator Payouts', badge: dashboard?.socialStats?.pendingPayoutsCount ?? 0, icon: Wallet },
      { id: 'pay-packages', label: 'Hosting Packages', badge: dashboard?.packages?.length ?? 0, icon: Layers },
      { id: 'pay-download-price', label: 'Download Pricing', badge: `₹${settingsForm.defaultDownloadPrice}`, icon: Download },
      { id: 'pay-receiving', label: 'QR, UPI & Bank', icon: QrCode }
    ],
    system: [
      { id: 'sys-storage', label: 'Cloud Storage & DB', badge: `${mongoUsedPct}%`, icon: HardDrive },
      { id: 'sys-audit', label: 'Security Audit Log', badge: dashboard?.auditLogs?.length ?? 0, icon: ShieldCheck },
      { id: 'sys-settings', label: 'Platform Settings', icon: Settings }
    ]
  };

  const selectSection = (id: AdminSection) => {
    setActiveSection(id);
    setMobileSidebarOpen(false);
  };

  const renderSidebarNav = () => (
    <nav className="space-y-1.5">
      <div className="px-2 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
        Platform Modules
      </div>
      {mainCategories.map(cat => {
        const Icon = cat.icon;
        const active = activeMainCategory === cat.id;
        return (
          <button
            key={cat.id}
            onClick={() => selectSection(cat.defaultSection)}
            className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-2xl text-left transition-all ${
              active
                ? 'bg-rose-600/20 text-white border border-rose-500/50 shadow-sm'
                : 'text-slate-300 hover:bg-slate-800/70 hover:text-white border border-transparent'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <span
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  active ? 'bg-rose-600 text-white' : 'bg-slate-950 border border-slate-800 text-slate-400'
                }`}
              >
                <Icon className={`w-4 h-4 ${!active && cat.accent ? cat.accent : ''}`} />
              </span>
              <span className="min-w-0">
                <span className="text-xs font-bold block truncate">{cat.label}</span>
                <span className="text-[10px] text-slate-400 block truncate">{cat.subtitle}</span>
              </span>
            </span>
            {cat.badge !== undefined && (
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold font-mono shrink-0 ${
                  active
                    ? 'bg-rose-500/30 text-rose-200'
                    : 'bg-slate-950 text-slate-400 border border-slate-800'
                }`}
              >
                {cat.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  const isUsersSection = activeSection.startsWith('users-');
  const isSocialSection = activeSection.startsWith('social-');

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-5 sm:py-6 space-y-5">
      {/* Top Admin Control Header */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900 to-rose-950/60 border border-rose-800/40 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setMobileSidebarOpen(v => !v)}
            className="md:hidden p-2 rounded-xl bg-slate-800 text-white border border-slate-700"
            aria-label="Toggle Admin Sidebar"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-950 text-rose-300 border border-rose-800 uppercase tracking-wider">
                Operator Root Control
              </span>
              <span className="text-xs text-slate-400">Admin: {user?.name}</span>
              {dashboard?.settings?.maintenanceMode && (
                <span className="px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-700 text-[10px] font-bold">
                  MAINTENANCE ON
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white mt-1">Platform Administration Center</h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
          <button
            onClick={handleMaintenanceCleanup}
            disabled={cleaningCloud}
            className="px-3.5 py-2 rounded-xl bg-cyan-950/70 hover:bg-cyan-900/80 border border-cyan-700/60 text-cyan-300 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <Database className={`w-3.5 h-3.5 ${cleaningCloud ? 'animate-pulse' : ''}`} />
            {cleaningCloud ? 'Syncing Cloud...' : 'Sync & Flush Cloud'}
          </button>
          <button
            onClick={() => {
              fetchDashboard();
              if (isSocialSection) fetchSocialModeration();
            }}
            disabled={loadingDash}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingDash ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {/* Mobile Sidebar Drawer */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 md:hidden bg-black/75 backdrop-blur-sm flex">
          <div className="w-72 max-w-[85vw] bg-slate-900 border-r border-slate-800 h-full p-4 overflow-y-auto space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <span className="text-sm font-extrabold text-white">Admin Navigation</span>
              <button onClick={() => setMobileSidebarOpen(false)} className="p-1.5 rounded-lg bg-slate-800 text-slate-300">
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderSidebarNav()}
          </div>
          <div className="flex-1" onClick={() => setMobileSidebarOpen(false)} />
        </div>
      )}

      {/* Main Sidebar + Content Split */}
      <div className="flex flex-col md:flex-row gap-6 items-start">
        {/* Desktop & Tablet Left Sidebar */}
        <aside className="hidden md:block w-64 shrink-0 p-4 rounded-3xl bg-slate-900 border border-slate-800 sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto dark-scroll">
          {renderSidebarNav()}
        </aside>

        {/* Mobile Quick Main Category Bar */}
        <div className="flex md:hidden w-full gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {mainCategories.map(cat => (
            <button
              key={cat.id}
              onClick={() => selectSection(cat.defaultSection)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border ${
                activeMainCategory === cat.id
                  ? 'bg-rose-600/25 border-rose-500 text-rose-300'
                  : 'bg-slate-900 border-slate-800 text-slate-400'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Right Workspace Content */}
        <div className="flex-1 min-w-0 w-full space-y-5">
          {/* Horizontal Sub-Category Bar for Active Main Category */}
          {subTabsByCategory[activeMainCategory].length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-slate-800 no-scrollbar">
              {subTabsByCategory[activeMainCategory].map(sub => {
                const SubIcon = sub.icon;
                const active = activeSection === sub.id;
                return (
                  <button
                    key={sub.id}
                    onClick={() => selectSection(sub.id)}
                    className={`pb-2.5 pt-1 px-3.5 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap inline-flex items-center gap-2 transition-all ${
                      active
                        ? 'border-rose-500 text-rose-400'
                        : 'border-transparent text-slate-400 hover:text-white'
                    }`}
                  >
                    <SubIcon className="w-3.5 h-3.5" />
                    <span>{sub.label}</span>
                    {sub.badge !== undefined && (
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${
                          active ? 'bg-rose-500/20 text-rose-300' : 'bg-slate-900 text-slate-400 border border-slate-800'
                        }`}
                      >
                        {sub.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
          {/* OVERVIEW */}
          {activeSection === 'overview' && (
            <div className="space-y-6">
              {/* Top 6 KPI Cards */}
              {!dashboard && loadingDash ? (
                <AdminDashboardSkeleton />
              ) : dashboard && (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  <button
                    onClick={() => selectSection('users-studios')}
                    className="p-5 rounded-3xl bg-slate-900 border border-slate-800 hover:border-cyan-700/60 text-left space-y-1 transition-colors"
                  >
                    <span className="text-xs text-slate-400 font-medium">Studios & Customers</span>
                    <div className="text-2xl font-black text-white">{dashboard.stats.users} Accounts</div>
                    <span className="text-[11px] text-cyan-400 font-semibold">
                      {studiosCount} Studios • {customersCount} Customers • {crewCount} Crew
                    </span>
                  </button>

                  <button
                    onClick={() => selectSection('events')}
                    className="p-5 rounded-3xl bg-slate-900 border border-slate-800 hover:border-emerald-700/60 text-left space-y-1 transition-colors"
                  >
                    <span className="text-xs text-slate-400 font-medium">PixLix Event Galleries</span>
                    <div className="text-2xl font-black text-white">{dashboard.stats.events} Events</div>
                    <span className="text-[11px] text-emerald-400 font-semibold">
                      {dashboard.stats.photosUploaded} media • {dashboard.socialStats?.activeGuestShares || 0} QR invites
                    </span>
                  </button>

                  <button
                    onClick={() => selectSection('social-all')}
                    className="p-5 rounded-3xl bg-slate-900 border border-slate-800 hover:border-fuchsia-700/60 text-left space-y-1 transition-colors"
                  >
                    <span className="text-xs text-slate-400 font-medium">Pixligram Social Media</span>
                    <div className="text-2xl font-black text-fuchsia-400">{dashboard.socialStats?.totalPosts || 0} Posts</div>
                    <span className="text-[11px] text-slate-400">
                      {dashboard.socialStats?.vybesCount || 0} Vybes • {dashboard.socialStats?.activeMoments || 0} active 24h • {dashboard.socialStats?.fitChecksCount || 0} FitChecks
                    </span>
                  </button>

                  <button
                    onClick={() => selectSection('pay-orders')}
                    className="p-5 rounded-3xl bg-slate-900 border border-slate-800 hover:border-emerald-700/60 text-left space-y-1 transition-colors"
                  >
                    <span className="text-xs text-slate-400 font-medium">Gross Platform Revenue</span>
                    <div className="text-2xl font-black text-emerald-400">₹{totalGrossRevenue}</div>
                    <span className="text-[11px] text-slate-400">
                      ₹{dashboard.stats.packageRevenueINR} Packages • ₹{dashboard.stats.downloadRevenueINR} Downloads
                    </span>
                  </button>

                  <button
                    onClick={() => selectSection('pay-payouts')}
                    className="p-5 rounded-3xl bg-slate-900 border border-slate-800 hover:border-amber-700/60 text-left space-y-1 transition-colors"
                  >
                    <span className="text-xs text-slate-400 font-medium">Creator FitCheck Wallet</span>
                    <div className="text-2xl font-black text-amber-400">₹{dashboard.socialStats?.fcTipsRevenueINR || 0}</div>
                    <span className={`text-[11px] font-semibold ${(dashboard.socialStats?.pendingPayoutsCount || 0) > 0 ? 'text-rose-400' : 'text-slate-400'}`}>
                      {dashboard.socialStats?.pendingPayoutsCount || 0} pending UPI payout(s)
                    </span>
                  </button>

                  <button
                    onClick={() => selectSection('sys-storage')}
                    className="p-5 rounded-3xl bg-slate-900 border border-slate-800 hover:border-cyan-700/60 text-left space-y-1 transition-colors"
                  >
                    <span className="text-xs text-slate-400 font-medium">MongoDB Atlas Storage</span>
                    <div className="text-2xl font-black text-cyan-400">{dashboard.mongoStats?.totalUsedMB ?? 0} MB</div>
                    <span className="text-[11px] text-slate-400">
                      of {dashboard.mongoStats?.quotaMB || 512} MB Free Quota ({mongoUsedPct}%)
                    </span>
                  </button>
                </div>
              )}

              {/* Split Summary Cards */}
              <div className="grid md:grid-cols-2 gap-6">
                <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-white flex items-center gap-2">
                      <HardDrive className="w-5 h-5 text-cyan-400" /> Cloud Infrastructure Snapshot
                    </h3>
                    <button onClick={() => selectSection('sys-storage')} className="text-xs text-cyan-400 hover:underline flex items-center gap-0.5">
                      Details <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
                    <div
                      className={`h-full rounded-full ${mongoUsedPct > 85 ? 'bg-rose-500' : mongoUsedPct > 60 ? 'bg-amber-500' : 'bg-cyan-500'}`}
                      style={{ width: `${Math.min(100, Math.max(2, mongoUsedPct))}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                      <span className="text-slate-500 block">Event Media</span>
                      <span className="text-white font-bold">{dashboard?.mongoStats?.eventsBlobsCount || 0} blobs • {dashboard?.mongoStats?.eventsMB || 0} MB</span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                      <span className="text-slate-500 block">Social & Vybe Media</span>
                      <span className="text-fuchsia-300 font-bold">{dashboard?.mongoStats?.socialBlobsCount || 0} blobs • {dashboard?.mongoStats?.socialMB || 0} MB</span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                      <span className="text-slate-500 block">Streaming Chunks</span>
                      <span className="text-cyan-300 font-bold">{dashboard?.mongoStats?.chunksCount || 0} chunks • {dashboard?.mongoStats?.chunksMB || 0} MB</span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                      <span className="text-slate-500 block">SQLite Cloud Snapshot</span>
                      <span className="text-emerald-400 font-bold">{dashboard?.mongoStats?.snapshotKB || 0} KB</span>
                    </div>
                  </div>
                </div>

                <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-white flex items-center gap-2">
                      <CreditCard className="w-5 h-5 text-emerald-400" /> Financial & Engagement Breakdown
                    </h3>
                    <button onClick={() => selectSection('pay-orders')} className="text-xs text-emerald-400 hover:underline flex items-center gap-0.5">
                      Ledger <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Studio Hosting Packages:</span>
                      <span className="text-white font-bold">₹{dashboard?.stats?.packageRevenueINR || 0}.00</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Guest Photo/Video Downloads (₹{settingsForm.defaultDownloadPrice} default):</span>
                      <span className="text-emerald-400 font-bold">₹{dashboard?.stats?.downloadRevenueINR || 0}.00</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">FitCheck Creator Tips Volume:</span>
                      <span className="text-amber-400 font-bold">₹{dashboard?.socialStats?.fcTipsRevenueINR || 0}.00</span>
                    </div>
                    <div className="flex justify-between border-t border-slate-800 pt-2 text-sm">
                      <span className="text-white font-bold">Platform Gross Total:</span>
                      <span className="text-cyan-400 font-black">₹{totalGrossRevenue}.00</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2.5 text-xs text-center">
                    <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                      <span className="text-slate-500 block">Comments</span>
                      <span className="text-white font-bold text-sm">{dashboard?.socialStats?.commentsCount || 0}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                      <span className="text-slate-500 block">Ping Messages</span>
                      <span className="text-white font-bold text-sm">{dashboard?.socialStats?.messagesCount || 0}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                      <span className="text-slate-500 block">Active QR Links</span>
                      <span className="text-emerald-300 font-bold text-sm">{dashboard?.socialStats?.activeGuestShares || 0}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* EVENTS MANAGEMENT */}
          {activeSection === 'events' && (
            <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold text-white">Event Gallery Administration</h3>
                  <p className="text-xs text-slate-400">Search, reset client gallery passwords, suspend access, or permanently delete events.</p>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search code, title, studio..."
                    value={eventSearch}
                    onChange={e => setEventSearch(e.target.value)}
                    className="pl-9 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 w-full"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="bg-slate-950 text-slate-400 uppercase font-semibold">
                    <tr>
                      <th className="p-3">Code</th>
                      <th className="p-3">Event & Venue</th>
                      <th className="p-3">Studio Owner</th>
                      <th className="p-3">Media & Storage</th>
                      <th className="p-3">QR Links</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Actions</th>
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
                        <td className="p-3">
                          <span className="font-medium text-slate-200 block">{evt.photographer_name}</span>
                          <span className="text-[11px] text-slate-500">{evt.package_name || 'Standard'} ({evt.package_storage_gb || 50} GB)</span>
                        </td>
                        <td className="p-3">
                          {(() => {
                            const usedBytes = Number(evt.storage_bytes || 0);
                            const quotaGB = Number(evt.package_storage_gb || 50);
                            const usedMB = usedBytes / (1024 * 1024);
                            const pct = Math.min(100, (usedBytes / (quotaGB * 1024 * 1024 * 1024)) * 100);
                            return (
                              <div className="space-y-1 min-w-[120px]">
                                <span className="font-semibold text-cyan-300 block">{evt.media_count} items</span>
                                <span className="text-[11px] text-slate-400 font-mono block">
                                  {usedMB >= 1024 ? `${(usedMB / 1024).toFixed(2)} GB` : `${usedMB.toFixed(1)} MB`} / {quotaGB} GB ({pct > 0 && pct < 0.1 ? '<0.1' : pct.toFixed(1)}%)
                                </span>
                                <div className="w-full h-1 rounded-full bg-slate-950 overflow-hidden">
                                  <div className={`h-full rounded-full ${pct >= 90 ? 'bg-rose-500' : pct >= 75 ? 'bg-amber-500' : 'bg-cyan-500'}`} style={{ width: `${usedBytes > 0 ? Math.max(3, pct) : 0}%` }} />
                                </div>
                              </div>
                            );
                          })()}
                        </td>
                        <td className="p-3 font-mono text-slate-300">{evt.active_guest_links || 0} / {evt.total_guest_links || 0}</td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${
                            evt.status === 'published' || evt.status === 'ready'
                              ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                              : evt.status === 'suspended'
                                ? 'bg-rose-950 text-rose-300 border border-rose-800'
                                : 'bg-slate-800 text-slate-300'
                          }`}>
                            {evt.status}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => { setPwdResetEvent(evt); setEventNewPassword(''); }}
                              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold inline-flex items-center gap-1"
                            >
                              <KeyRound className="w-3 h-3 text-cyan-400" /> Pwd
                            </button>
                            {evt.status === 'suspended' ? (
                              <button
                                onClick={() => handleUpdateEventStatus(evt.id, 'published')}
                                className="px-2.5 py-1 rounded-lg bg-emerald-950 border border-emerald-800 text-emerald-300 hover:bg-emerald-900 font-semibold"
                              >
                                Reactivate
                              </button>
                            ) : (
                              <button
                                onClick={() => handleUpdateEventStatus(evt.id, 'suspended')}
                                className="px-2.5 py-1 rounded-lg bg-amber-950/70 border border-amber-800 text-amber-300 hover:bg-amber-900/60 font-semibold"
                              >
                                Suspend
                              </button>
                            )}
                            <button
                              onClick={() => handleDeleteEvent(evt)}
                              className="p-1.5 rounded-lg bg-rose-950/70 border border-rose-800 text-rose-300 hover:bg-rose-900"
                              title="Delete Event"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* GUEST QR INVITES */}
          {activeSection === 'guests' && (
            <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <QrCode className="w-5 h-5 text-emerald-400" /> Global Guest QR Invites Control
                  </h3>
                  <p className="text-xs text-slate-400">Audit, revoke, re-activate, or permanently delete QR invite tokens across events.</p>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search invite, event, token..."
                    value={guestSearch}
                    onChange={e => setGuestSearch(e.target.value)}
                    className="pl-9 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 w-full"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="bg-slate-950 text-slate-400 uppercase font-semibold">
                    <tr>
                      <th className="p-3">Invite Title & Token</th>
                      <th className="p-3">Event Gallery</th>
                      <th className="p-3">Permissions</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {filteredGuestShares.map((gs: any) => {
                      const isRevoked = Boolean(gs.revoked_at);
                      const isExpired = gs.expires_at && new Date(gs.expires_at).getTime() <= Date.now();
                      return (
                        <tr key={gs.id} className="hover:bg-slate-950/40">
                          <td className="p-3">
                            <span className="font-semibold text-white block">{gs.title || 'Guest Invite'}</span>
                            <span className="font-mono text-[11px] text-cyan-400">{gs.token}</span>
                          </td>
                          <td className="p-3">
                            <span className="text-white font-medium block">{gs.event_title || gs.event_id}</span>
                            <span className="text-[11px] text-slate-500">{gs.public_event_code} • {gs.photographer_name || 'Studio'}</span>
                          </td>
                          <td className="p-3">
                            <div className="flex flex-wrap gap-1 text-[10px] font-semibold">
                              {Boolean(gs.can_view_photos) && <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">Photos</span>}
                              {Boolean(gs.can_view_videos) && <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">Videos</span>}
                              {Boolean(gs.can_download) && <span className="px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300">Download</span>}
                            </div>
                          </td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                              isRevoked ? 'bg-rose-950 text-rose-300 border border-rose-800'
                                : isExpired ? 'bg-amber-950 text-amber-300 border border-amber-800'
                                  : 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                            }`}>
                              {isRevoked ? 'Revoked' : isExpired ? 'Expired' : 'Active'}
                            </span>
                          </td>
                          <td className="p-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {isRevoked ? (
                                <button onClick={() => handleGuestShareAction(gs.id, 'activate')} className="px-2.5 py-1 rounded-lg bg-emerald-950 border border-emerald-800 text-emerald-300 hover:bg-emerald-900 font-semibold">Activate</button>
                              ) : (
                                <button onClick={() => handleGuestShareAction(gs.id, 'revoke')} className="px-2.5 py-1 rounded-lg bg-amber-950/70 border border-amber-800 text-amber-300 hover:bg-amber-900/60 font-semibold">Revoke</button>
                              )}
                              <button onClick={() => handleGuestShareAction(gs.id, 'delete')} className="p-1.5 rounded-lg bg-rose-950/70 border border-rose-800 text-rose-300 hover:bg-rose-900">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PIXLIGRAM SOCIAL MODERATION */}
          {isSocialSection && (
            <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-fuchsia-400" />
                    {activeSection === 'social-vybes'
                      ? 'Vybe Reels Moderation'
                      : activeSection === 'social-moments'
                        ? '24h Moments Moderation'
                        : activeSection === 'social-fitcheck'
                          ? 'FitChecks Moderation'
                          : 'Pixligram Posts & Collages Moderation'}
                  </h3>
                  <p className="text-xs text-slate-400">Moderate user-generated social media with persistent cloud deletion.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                  <div className="relative flex-1 sm:w-56">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search creator or caption..."
                      value={socialSearch}
                      onChange={e => setSocialSearch(e.target.value)}
                      className="pl-9 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-fuchsia-500 w-full"
                    />
                  </div>
                  <button
                    onClick={fetchSocialModeration}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-white font-semibold inline-flex items-center gap-1"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${socialLoading ? 'animate-spin' : ''}`} /> Reload
                  </button>
                </div>
              </div>

              {socialLoading && !socialData ? (
                <MediaGridSkeleton count={6} />
              ) : activeSection === 'social-moments' ? (
                <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {filteredSocialMoments.map((m: any) => (
                    <div key={m.id} className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex gap-3 items-start">
                      <div className="w-16 h-20 rounded-xl overflow-hidden bg-slate-900 border border-slate-800 shrink-0 flex items-center justify-center">
                        {m.media_type === 'video' && !m.thumbnail_key ? (
                          <Film className="w-6 h-6 text-fuchsia-400" />
                        ) : (
                          <img src={m.thumbUrl} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0 space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white truncate">{m.author_name}</span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${m.isExpired ? 'bg-slate-800 text-slate-400' : 'bg-emerald-950 text-emerald-300'}`}>
                            {m.isExpired ? 'Expired' : 'Live 24h'}
                          </span>
                        </div>
                        <p className="text-slate-400 line-clamp-2">{m.caption || 'No caption'}</p>
                        <div className="text-[11px] text-slate-500">{m.views_count || 0} views • {new Date(m.created_at).toLocaleString()}</div>
                        <button
                          onClick={() => handleDeleteSocialMoment(m.id, m.author_name)}
                          className="mt-1 px-2.5 py-1 rounded-lg bg-rose-950 border border-rose-800 text-rose-300 hover:bg-rose-900 text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" /> Delete Moment
                        </button>
                      </div>
                    </div>
                  ))}
                  {!socialLoading && filteredSocialMoments.length === 0 && (
                    <div className="col-span-full py-10 text-center text-xs text-slate-500">No moments found.</div>
                  )}
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {filteredSocialPosts.map((p: any) => (
                    <div key={p.id} className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex gap-3 items-start">
                      <div className="w-16 h-20 rounded-xl overflow-hidden bg-slate-900 border border-slate-800 shrink-0 flex items-center justify-center relative">
                        {p.media_type === 'video' && !p.thumbnail_key ? (
                          <Film className="w-6 h-6 text-fuchsia-400" />
                        ) : (
                          <img src={p.thumbUrl} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />
                        )}
                        {p.is_vybe && <span className="absolute bottom-1 right-1 px-1 rounded bg-black/80 text-[9px] font-bold text-fuchsia-300">VYBE</span>}
                      </div>
                      <div className="flex-1 min-w-0 space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white truncate">{p.author_name}</span>
                          {p.has_fit_check && <span className="px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-800 text-[10px] font-bold">FitCheck</span>}
                        </div>
                        <p className="text-slate-400 line-clamp-2">{p.caption || 'Untitled post'}</p>
                        <div className="text-[11px] text-slate-500">♥ {p.likes_count || 0} • 💬 {p.comments_count || 0} • 🔖 {p.saves_count || 0}</div>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[10px] font-mono text-slate-600">{p.id}</span>
                          <button
                            onClick={() => handleDeleteSocialPost(p.id, p.author_name)}
                            className="px-2.5 py-1 rounded-lg bg-rose-950 border border-rose-800 text-rose-300 hover:bg-rose-900 text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" /> Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                  {!socialLoading && filteredSocialPosts.length === 0 && (
                    <div className="col-span-full py-10 text-center text-xs text-slate-500">No social posts found.</div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* USERS & STUDIOS MANAGEMENT (SPLIT BY CATEGORY IN SIDEBAR) */}
          {isUsersSection && (
            <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold text-white">
                    {activeSection === 'users-studios'
                      ? 'Studios & Photographers'
                      : activeSection === 'users-customers'
                        ? 'Customer Accounts'
                        : activeSection === 'users-crew'
                          ? 'Camera Crew & Operators'
                          : 'All Platform Accounts'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    Manage verification, roles, passwords, access suspension, or provision new accounts.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                  <div className="relative flex-1 sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search name, studio, email..."
                      value={userSearch}
                      onChange={e => setUserSearch(e.target.value)}
                      className="pl-9 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 w-full"
                    />
                  </div>
                  <button
                    onClick={() => {
                      setCreateUserForm(f => ({
                        ...f,
                        role: activeSection === 'users-customers' ? 'customer' : activeSection === 'users-crew' ? 'uploader' : 'photographer'
                      }));
                      setShowCreateUser(true);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 hover:brightness-110"
                  >
                    <Plus className="w-4 h-4" /> Create Account
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="bg-slate-950 text-slate-400 uppercase font-semibold">
                    <tr>
                      <th className="p-3">Account</th>
                      <th className="p-3">Email & Mobile</th>
                      <th className="p-3">Role / Studio</th>
                      <th className="p-3">Activity</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {filteredUsers.map((u: any) => (
                      <tr key={u.id} className="hover:bg-slate-950/40">
                        <td className="p-3">
                          <span className="font-semibold text-white block">{u.name}</span>
                          <span className="font-mono text-[10px] text-slate-500">{u.id}</span>
                        </td>
                        <td className="p-3">
                          <span className="font-mono text-slate-300 block">{u.email}</span>
                          {u.mobile && <span className="text-[11px] text-slate-500">{u.mobile}</span>}
                        </td>
                        <td className="p-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded font-mono uppercase text-[10px] bg-slate-950 border border-slate-700 text-slate-300">
                              {u.role === 'photographer' ? 'Studio' : u.role}
                            </span>
                            {u.role === 'photographer' && (
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold capitalize ${
                                u.verification_status === 'verified'
                                  ? 'bg-cyan-950 text-cyan-300 border border-cyan-800'
                                  : u.verification_status === 'rejected'
                                    ? 'bg-rose-950 text-rose-300 border border-rose-800'
                                    : 'bg-amber-950 text-amber-300 border border-amber-800'
                              }`}>
                                {u.verification_status || 'verified'}
                              </span>
                            )}
                          </div>
                          {u.studio_name && <span className="block text-[11px] text-cyan-400 mt-0.5">{u.studio_name}</span>}
                        </td>
                        <td className="p-3 text-[11px] text-slate-400">
                          {u.event_count || 0} events • {u.social_post_count || 0} posts
                        </td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${
                            (u.status || 'active') === 'active'
                              ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                              : 'bg-rose-950 text-rose-300 border border-rose-800'
                          }`}>
                            {u.status || 'active'}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {u.role === 'photographer' && u.verification_status !== 'verified' && (
                              <button
                                onClick={() => handleQuickVerifyStudio(u, 'verified')}
                                className="px-2 py-1 rounded-lg bg-cyan-950 border border-cyan-800 text-cyan-300 hover:bg-cyan-900 font-semibold"
                              >
                                Verify
                              </button>
                            )}
                            <button
                              onClick={() => openEditUserModal(u)}
                              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold inline-flex items-center gap-1"
                            >
                              <Edit3 className="w-3 h-3 text-cyan-400" /> Edit
                            </button>
                            {u.role !== 'admin' && (
                              <>
                                <button
                                  onClick={() => handleToggleUserStatus(u.id, u.status || 'active')}
                                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                                    u.status === 'suspended'
                                      ? 'bg-emerald-950 border border-emerald-800 text-emerald-300 hover:bg-emerald-900'
                                      : 'bg-amber-950/70 border border-amber-800 text-amber-300 hover:bg-amber-900/60'
                                  }`}
                                >
                                  {u.status === 'suspended' ? 'Activate' : 'Suspend'}
                                </button>
                                <button
                                  onClick={() => handleDeleteUser(u)}
                                  className="p-1.5 rounded-lg bg-rose-950/70 border border-rose-800 text-rose-300 hover:bg-rose-900"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PAYMENTS: ORDERS & TRANSACTIONS */}
          {activeSection === 'pay-orders' && (
            <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-white">Payment Orders & Webhook Ledger</h3>
                  <p className="text-xs text-slate-400">Package purchases and pay-per-download orders across the platform.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select value={txTypeFilter} onChange={e => setTxTypeFilter(e.target.value)} className="px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white">
                    <option value="all">All Types</option>
                    <option value="event_package">Event Packages</option>
                    <option value="photo_download">Photo Downloads</option>
                  </select>
                  <select value={txStatusFilter} onChange={e => setTxStatusFilter(e.target.value)} className="px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white">
                    <option value="all">All Status</option>
                    <option value="paid">Paid</option>
                    <option value="pending">Pending</option>
                  </select>
                  <button
                    onClick={handleExportTransactionsCsv}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-400" /> Export CSV
                  </button>
                </div>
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
                      <th className="p-3">Gateway Ref</th>
                      <th className="p-3">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {filteredTransactions.map((tx: any) => (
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

          {/* PAYMENTS: CREATOR UPI PAYOUTS */}
          {activeSection === 'pay-payouts' && (
            <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-amber-400" /> FitCheck Creator Wallet Payouts
                </h3>
                <p className="text-xs text-slate-400">Review and settle UPI withdrawal requests from FitCheck creators.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="bg-slate-950 text-slate-400 uppercase font-semibold">
                    <tr>
                      <th className="p-3">Payout ID</th>
                      <th className="p-3">Creator</th>
                      <th className="p-3">UPI ID</th>
                      <th className="p-3">Amount</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Requested</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {(dashboard?.payouts || []).map((po: any) => (
                      <tr key={po.id} className="hover:bg-slate-950/40">
                        <td className="p-3 font-mono text-amber-400 font-bold">{po.id}</td>
                        <td className="p-3">
                          <span className="font-semibold text-white block">{po.creator_name || po.creator_key}</span>
                          {po.creator_email && <span className="text-[11px] text-slate-500">{po.creator_email}</span>}
                        </td>
                        <td className="p-3 font-mono text-slate-200">{po.upi_id}</td>
                        <td className="p-3 font-bold text-emerald-400">₹{po.amount_inr}.00</td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded text-[11px] font-bold capitalize ${
                            po.status === 'paid'
                              ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                              : po.status === 'rejected'
                                ? 'bg-rose-950 text-rose-300 border border-rose-800'
                                : 'bg-amber-950 text-amber-300 border border-amber-800'
                          }`}>
                            {po.status}
                          </span>
                        </td>
                        <td className="p-3 text-slate-500">{new Date(po.created_at).toLocaleString()}</td>
                        <td className="p-3 text-right">
                          {po.status === 'requested' && (
                            <div className="inline-flex items-center gap-1.5">
                              <button onClick={() => handleUpdatePayoutStatus(po.id, 'paid')} className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-500">Mark Paid</button>
                              <button onClick={() => handleUpdatePayoutStatus(po.id, 'rejected')} className="px-2.5 py-1 rounded-lg bg-rose-950 border border-rose-800 text-rose-300 font-semibold hover:bg-rose-900">Reject</button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                    {(dashboard?.payouts || []).length === 0 && (
                      <tr><td colSpan={7} className="p-8 text-center text-slate-500">No creator payout requests yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PAYMENTS: HOSTING PACKAGES */}
          {activeSection === 'pay-packages' && (
            <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-5">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold text-white">Event Hosting Packages & Quotas</h3>
                  <p className="text-xs text-slate-400">Configure tier pricing, storage quotas, file caps, and retention limits.</p>
                </div>
                <button
                  onClick={() => setShowNewPackage(s => !s)}
                  className="px-3.5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 hover:brightness-110"
                >
                  <Plus className="w-4 h-4" /> {showNewPackage ? 'Cancel' : 'Add Package'}
                </button>
              </div>

              {showNewPackage && (
                <form onSubmit={handleCreatePackage} className="p-5 rounded-2xl bg-slate-950 border border-cyan-800/60 grid sm:grid-cols-5 gap-3 items-end">
                  <div className="sm:col-span-2">
                    <label className="text-[11px] text-slate-400 block mb-1">Package Name</label>
                    <input type="text" required placeholder="Royal Destination Tier" value={newPackageForm.name} onChange={e => setNewPackageForm(f => ({ ...f, name: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Price (₹)</label>
                    <input type="number" min={0} required value={newPackageForm.price} onChange={e => setNewPackageForm(f => ({ ...f, price: Number(e.target.value) }))} className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">GB / Files</label>
                    <div className="flex gap-1.5">
                      <input type="number" min={1} value={newPackageForm.storage_quota_gb} onChange={e => setNewPackageForm(f => ({ ...f, storage_quota_gb: Number(e.target.value) }))} className="w-1/2 px-2 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                      <input type="number" min={50} value={newPackageForm.file_limit} onChange={e => setNewPackageForm(f => ({ ...f, file_limit: Number(e.target.value) }))} className="w-1/2 px-2 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                    </div>
                  </div>
                  <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs hover:brightness-110">Create</button>
                </form>
              )}

              <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
                {dashboard?.packages?.map((pkg: any) => {
                  const edit = packageEdits[pkg.id] || pkg;
                  return (
                    <div key={pkg.id} className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3.5">
                      <div className="flex items-center justify-between">
                        <span className="px-2.5 py-1 rounded bg-cyan-950 text-cyan-300 font-mono text-xs font-bold">{pkg.id}</span>
                        <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                          <input type="checkbox" checked={Boolean(edit.active)} onChange={e => setPackageEdits(prev => ({ ...prev, [pkg.id]: { ...edit, active: e.target.checked } }))} className="rounded accent-emerald-500" />
                          Active
                        </label>
                      </div>
                      <input type="text" value={edit.name} onChange={e => setPackageEdits(prev => ({ ...prev, [pkg.id]: { ...edit, name: e.target.value } }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-sm font-bold text-white" />
                      <div className="grid grid-cols-2 gap-2.5 text-xs">
                        <div>
                          <label className="text-[11px] text-slate-400">Price (₹ INR)</label>
                          <input type="number" min={0} value={edit.price} onChange={e => setPackageEdits(prev => ({ ...prev, [pkg.id]: { ...edit, price: Number(e.target.value) } }))} className="w-full mt-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 font-bold text-emerald-400" />
                        </div>
                        <div>
                          <label className="text-[11px] text-slate-400">Storage (GB)</label>
                          <input type="number" min={1} value={edit.storage_quota_gb} onChange={e => setPackageEdits(prev => ({ ...prev, [pkg.id]: { ...edit, storage_quota_gb: Number(e.target.value) } }))} className="w-full mt-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white" />
                        </div>
                        <div>
                          <label className="text-[11px] text-slate-400">File Limit</label>
                          <input type="number" min={50} value={edit.file_limit} onChange={e => setPackageEdits(prev => ({ ...prev, [pkg.id]: { ...edit, file_limit: Number(e.target.value) } }))} className="w-full mt-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white" />
                        </div>
                        <div>
                          <label className="text-[11px] text-slate-400">Retention (Days)</label>
                          <input type="number" min={7} value={edit.retention_days} onChange={e => setPackageEdits(prev => ({ ...prev, [pkg.id]: { ...edit, retention_days: Number(e.target.value) } }))} className="w-full mt-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white" />
                        </div>
                      </div>
                      <button onClick={() => handleSavePackage(pkg.id)} className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs">
                        Save Package Changes
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* PAYMENTS: GUEST DOWNLOAD PRICING */}
          {activeSection === 'pay-download-price' && (
            <form onSubmit={handleSaveSettings} className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-5">
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <Download className="w-5 h-5 text-emerald-400" /> Guest Pay-per-Download Pricing
                </h3>
                <p className="text-xs text-slate-400">Configure the default price charged to guests per unwatermarked event photo or video download.</p>
              </div>
              <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-4 max-w-lg">
                <div>
                  <label className="text-xs text-slate-300 font-semibold block">Same-Person Face Match Price (₹ INR per pic)</label>
                  <p className="text-[11px] text-slate-500 mt-0.5">Discounted rate for photos matching the guest&apos;s scanned face.</p>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={settingsForm.defaultDownloadPrice}
                    onChange={e => setSettingsForm(f => ({ ...f, defaultDownloadPrice: Math.max(0, Number(e.target.value)) }))}
                    className="w-full mt-1.5 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-base font-black text-emerald-400"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-300 font-semibold block">Other Person / Unmatched Photo Price (₹ INR per pic)</label>
                  <p className="text-[11px] text-slate-500 mt-0.5">Charged when a guest downloads photos of other people or skips Face AI verification.</p>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={settingsForm.otherPersonDownloadPrice}
                    onChange={e => setSettingsForm(f => ({ ...f, otherPersonDownloadPrice: Math.max(0, Number(e.target.value)) }))}
                    className="w-full mt-1.5 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-base font-black text-amber-400"
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.applyDownloadPriceToExisting}
                    onChange={e => setSettingsForm(f => ({ ...f, applyDownloadPriceToExisting: e.target.checked }))}
                    className="rounded accent-cyan-500"
                  />
                  Update all previously uploaded event photos & videos to this price
                </label>
                <div>
                  <button type="submit" disabled={savingSettings} className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs">
                    {savingSettings ? 'Saving...' : 'Save Download Pricing'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* PAYMENTS: RECEIVING QR, UPI & BANK ACCOUNT */}
          {activeSection === 'pay-receiving' && (
            <form onSubmit={handleSaveSettings} className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-6">
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <QrCode className="w-5 h-5 text-cyan-400" /> Payment QR Code, UPI ID & Bank Account
                </h3>
                <p className="text-xs text-slate-400">
                  Configure the official platform receiving UPI ID, custom Payment QR image, and Bank Account details shown to payers during checkout.
                </p>
              </div>

              <div className="grid md:grid-cols-2 gap-6">
                {/* UPI & QR Card */}
                <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-4">
                  <h4 className="text-sm font-bold text-white">UPI ID & Payment QR</h4>
                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="text-slate-300 font-semibold block">Payee / Business Name</label>
                      <input
                        type="text"
                        placeholder="e.g. Pixligram Studios Pvt Ltd"
                        value={settingsForm.paymentUpiName}
                        onChange={e => setSettingsForm(f => ({ ...f, paymentUpiName: e.target.value }))}
                        className="w-full mt-1 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                      />
                    </div>
                    <div>
                      <label className="text-slate-300 font-semibold block">Official UPI ID (VPA)</label>
                      <input
                        type="text"
                        placeholder="e.g. pixligram@icici or yourname@okaxis"
                        value={settingsForm.paymentUpiId}
                        onChange={e => setSettingsForm(f => ({ ...f, paymentUpiId: e.target.value }))}
                        className="w-full mt-1 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-cyan-300 font-mono font-bold"
                      />
                    </div>

                    <div className="pt-2 border-t border-slate-800 space-y-3">
                      <span className="text-slate-300 font-semibold block">Live Checkout QR Preview</span>
                      <div className="flex flex-col sm:flex-row items-center gap-4">
                        <div className="w-36 h-36 rounded-2xl bg-white p-2 border border-slate-700 shrink-0 flex items-center justify-center overflow-hidden">
                          <img
                            src={
                              settingsForm.paymentQrImageUrl
                                ? settingsForm.paymentQrImageUrl
                                : `/api/v1/social/qr?text=${encodeURIComponent(`upi://pay?pa=${settingsForm.paymentUpiId || 'pixligram@upi'}&pn=${settingsForm.paymentUpiName || 'Pixligram'}&cu=INR`)}`
                            }
                            alt="Admin Payment QR"
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <div className="space-y-2 text-[11px] text-slate-400">
                          <p>
                            {settingsForm.paymentQrImageUrl
                              ? 'Using your uploaded custom QR image.'
                              : 'Auto-generating crisp UPI QR from your UPI ID above.'}
                          </p>
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500 text-slate-950 font-bold cursor-pointer hover:brightness-110">
                            <span>{uploadingQr ? 'Uploading QR...' : 'Upload Custom QR Image'}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              disabled={uploadingQr}
                              onChange={e => {
                                const file = e.target.files?.[0];
                                if (file) handleUploadPaymentQr(file);
                                e.target.value = '';
                              }}
                            />
                          </label>
                          {settingsForm.paymentQrImageUrl && (
                            <button
                              type="button"
                              onClick={() => setSettingsForm(f => ({ ...f, paymentQrImageUrl: '' }))}
                              className="block text-rose-400 hover:text-rose-300 font-semibold"
                            >
                              Remove Custom QR (Use Auto UPI QR)
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bank Account Details Card */}
                <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-4">
                  <h4 className="text-sm font-bold text-white">Bank Account Details (IMPS / NEFT / RTGS)</h4>
                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="text-slate-300 font-semibold block">Account Holder Name</label>
                      <input
                        type="text"
                        placeholder="e.g. Manish Tarjan"
                        value={settingsForm.bankAccountHolder}
                        onChange={e => setSettingsForm(f => ({ ...f, bankAccountHolder: e.target.value }))}
                        className="w-full mt-1 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                      />
                    </div>
                    <div>
                      <label className="text-slate-300 font-semibold block">Bank Name</label>
                      <input
                        type="text"
                        placeholder="e.g. HDFC Bank / State Bank of India"
                        value={settingsForm.bankName}
                        onChange={e => setSettingsForm(f => ({ ...f, bankName: e.target.value }))}
                        className="w-full mt-1 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-slate-300 font-semibold block">Account Number</label>
                        <input
                          type="text"
                          placeholder="e.g. 50100012345678"
                          value={settingsForm.bankAccountNumber}
                          onChange={e => setSettingsForm(f => ({ ...f, bankAccountNumber: e.target.value }))}
                          className="w-full mt-1 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-emerald-400 font-mono font-bold"
                        />
                      </div>
                      <div>
                        <label className="text-slate-300 font-semibold block">IFSC Code</label>
                        <input
                          type="text"
                          placeholder="e.g. HDFC0001234"
                          value={settingsForm.bankIfsc}
                          onChange={e => setSettingsForm(f => ({ ...f, bankIfsc: e.target.value.toUpperCase() }))}
                          className="w-full mt-1 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-cyan-300 font-mono font-bold uppercase"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="text-slate-300 font-semibold block">Branch Name (Optional)</label>
                      <input
                        type="text"
                        placeholder="e.g. Main Branch, Jaipur"
                        value={settingsForm.bankBranch}
                        onChange={e => setSettingsForm(f => ({ ...f, bankBranch: e.target.value }))}
                        className="w-full mt-1 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg shadow-emerald-600/20 disabled:opacity-50"
                >
                  {savingSettings ? 'Saving...' : 'Save Payment QR, UPI & Bank Details'}
                </button>
              </div>
            </form>
          )}

          {/* CLOUD STORAGE & MONGODB */}
          {activeSection === 'sys-storage' && (
            <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <HardDrive className="w-5 h-5 text-cyan-400" /> Cloud Storage & MongoDB Atlas Health
                  </h3>
                  <p className="text-xs text-slate-400">Real-time collection metrics across event originals, social reels, streaming chunks, and SQLite snapshots.</p>
                </div>
                <button
                  onClick={handleMaintenanceCleanup}
                  disabled={cleaningCloud}
                  className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs flex items-center gap-1.5 hover:brightness-110 disabled:opacity-50"
                >
                  <Database className="w-4 h-4" /> {cleaningCloud ? 'Cleaning...' : 'Purge Expired & Sync DB'}
                </button>
              </div>

              <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-4">
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-slate-300">MongoDB Atlas Usage ({dashboard?.mongoStats?.quotaMB || 512} MB Quota)</span>
                  <span className="text-cyan-400">{dashboard?.mongoStats?.totalUsedMB || 0} MB ({mongoUsedPct}%)</span>
                </div>
                <div className="w-full h-3 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                  <div
                    className={`h-full rounded-full ${mongoUsedPct > 85 ? 'bg-rose-500' : mongoUsedPct > 60 ? 'bg-amber-500' : 'bg-cyan-500'}`}
                    style={{ width: `${Math.min(100, Math.max(2, mongoUsedPct))}%` }}
                  />
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="text-slate-500 block">Media Blobs Total</span>
                    <span className="text-white font-bold text-base">{dashboard?.mongoStats?.blobsMB || 0} MB</span>
                    <span className="block text-[11px] text-slate-400">{dashboard?.mongoStats?.eventsBlobsCount || 0} event + {dashboard?.mongoStats?.socialBlobsCount || 0} social</span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="text-slate-500 block">Video Streaming Chunks</span>
                    <span className="text-cyan-300 font-bold text-base">{dashboard?.mongoStats?.chunksMB || 0} MB</span>
                    <span className="block text-[11px] text-slate-400">{dashboard?.mongoStats?.chunksCount || 0} chunk documents</span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="text-slate-500 block">SQLite Cloud Snapshot</span>
                    <span className="text-emerald-400 font-bold text-base">{dashboard?.mongoStats?.snapshotKB || 0} KB</span>
                    <span className="block text-[11px] text-slate-400">Primary database state</span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="text-slate-500 block">Deletion Tombstones</span>
                    <span className="text-rose-300 font-bold text-base">{dashboard?.mongoStats?.tombstonesCount || 0}</span>
                    <span className="block text-[11px] text-slate-400">Prevents resurrection sync</span>
                  </div>
                </div>
              </div>

              {/* CDN & Redis Cache Acceleration Card */}
              <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-emerald-400" /> Global Edge CDN & Redis Cache Engine
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      1-year immutable Edge CDN caching (`Vercel-CDN-Cache-Control`) + low-latency L1/Redis API & thumbnail cache.
                    </p>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold self-start sm:self-auto ${
                    dashboard?.cacheHealth?.redisConnected
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                      : 'bg-cyan-950 text-cyan-300 border border-cyan-800'
                  }`}>
                    {dashboard?.cacheHealth?.mode === 'upstash-rest'
                      ? 'Upstash Redis Connected'
                      : dashboard?.cacheHealth?.mode === 'redis-tcp'
                        ? (dashboard?.cacheHealth?.redisConnected ? 'Redis TCP Connected' : 'Redis Connecting (L1 Active)')
                        : 'Edge CDN + L1 RAM Active'}
                  </span>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="text-slate-500 block">Cache Hit Rate</span>
                    <span className="text-emerald-400 font-bold text-base">{dashboard?.cacheHealth?.hitRatePct ?? 0}%</span>
                    <span className="block text-[11px] text-slate-400">
                      {(dashboard?.cacheHealth?.l1Hits || 0) + (dashboard?.cacheHealth?.redisHits || 0)} hits / {dashboard?.cacheHealth?.misses || 0} misses
                    </span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="text-slate-500 block">L1 Container Memory</span>
                    <span className="text-cyan-300 font-bold text-base">{dashboard?.cacheHealth?.l1MemoryMB ?? 0} MB</span>
                    <span className="block text-[11px] text-slate-400">{dashboard?.cacheHealth?.l1Entries ?? 0} hot keys & buffers</span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="text-slate-500 block">Distributed Redis Hits</span>
                    <span className="text-fuchsia-300 font-bold text-base">{dashboard?.cacheHealth?.redisHits ?? 0}</span>
                    <span className="block text-[11px] text-slate-400">
                      {dashboard?.cacheHealth?.redisConfigured ? 'Cross-instance sync ON' : 'Add UPSTASH_REDIS_REST_URL / REDIS_URL'}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="text-slate-500 block">Edge CDN Policy</span>
                    <span className="text-white font-bold text-base">365d Immutable</span>
                    <span className="block text-[11px] text-slate-400">Thumbnails, Previews, QR & Assets</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SECURITY AUDIT LOG */}
          {activeSection === 'sys-audit' && (
            <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-cyan-400" /> Immutable Security Audit Trail
                  </h3>
                  <p className="text-xs text-slate-400">Operator modifications, moderation deletes, password resets, and payment events.</p>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Filter action, actor, target..."
                    value={auditSearch}
                    onChange={e => setAuditSearch(e.target.value)}
                    className="pl-9 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500 w-full"
                  />
                </div>
              </div>
              <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1 dark-scroll">
                {filteredAuditLogs.map((log: any) => (
                  <div key={log.id} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-mono text-cyan-400 font-bold mr-2">[{log.action}]</span>
                      <span className="text-slate-200">{log.reason || 'Operation performed'}</span>
                      <span className="text-slate-500 block text-[11px] mt-0.5">
                        Target: {log.target_type} ({log.target_id}) • Actor: {log.actor_name || log.actor_id}
                      </span>
                    </div>
                    <span className="text-slate-500 font-mono text-[11px] shrink-0">{new Date(log.timestamp).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* PLATFORM SETTINGS & POLICIES */}
          {activeSection === 'sys-settings' && (
            <form onSubmit={handleSaveSettings} className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-6">
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <Settings className="w-5 h-5 text-rose-400" /> Global Platform Controls & Policies
                </h3>
                <p className="text-xs text-slate-400">Control registrations, announcements, guest social policies, and maintenance notices.</p>
              </div>
              <div className="grid md:grid-cols-2 gap-6">
                <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-4">
                  <h4 className="text-sm font-bold text-white">Registration & Social Policies</h4>
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <div>
                      <span className="text-xs font-bold text-white block">Allow New Studio Registrations</span>
                      <span className="text-[11px] text-slate-500">Pause public studio onboarding when provisioning manually</span>
                    </div>
                    <input type="checkbox" checked={settingsForm.allowStudioSignup} onChange={e => setSettingsForm(f => ({ ...f, allowStudioSignup: e.target.checked }))} className="w-4 h-4 accent-emerald-500" />
                  </label>
                  <label className="flex items-center justify-between gap-3 cursor-pointer pt-2 border-t border-slate-800">
                    <div>
                      <span className="text-xs font-bold text-white block">Allow Guest Social Access</span>
                      <span className="text-[11px] text-slate-500">Permit anonymous visitors to browse Pixligram Feed</span>
                    </div>
                    <input type="checkbox" checked={settingsForm.allowGuestSocial} onChange={e => setSettingsForm(f => ({ ...f, allowGuestSocial: e.target.checked }))} className="w-4 h-4 accent-emerald-500" />
                  </label>
                </div>

                <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-4">
                  <h4 className="text-sm font-bold text-white">Announcement & Maintenance</h4>
                  <div>
                    <label className="text-xs text-slate-300 font-semibold block">Global Announcement Banner</label>
                    <input type="text" maxLength={300} placeholder="Optional notice banner across the app..." value={settingsForm.announcementBanner} onChange={e => setSettingsForm(f => ({ ...f, announcementBanner: e.target.value }))} className="w-full mt-1.5 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" />
                  </div>
                  <div className="p-3.5 rounded-xl bg-rose-950/20 border border-rose-800/40 space-y-2.5">
                    <label className="flex items-center justify-between gap-3 cursor-pointer">
                      <span className="text-xs font-bold text-rose-300">Platform Maintenance Mode</span>
                      <input type="checkbox" checked={settingsForm.maintenanceMode} onChange={e => setSettingsForm(f => ({ ...f, maintenanceMode: e.target.checked }))} className="w-4 h-4 accent-rose-500" />
                    </label>
                    <textarea rows={2} value={settingsForm.maintenanceMessage} onChange={e => setSettingsForm(f => ({ ...f, maintenanceMessage: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                  </div>
                </div>
              </div>
              <div className="flex justify-end">
                <button type="submit" disabled={savingSettings} className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-lg shadow-rose-600/20 disabled:opacity-50">
                  {savingSettings ? 'Saving Settings...' : 'Save Platform Settings'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* MODAL: CREATE NEW USER / STUDIO */}
      {showCreateUser && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleCreateUser} className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h4 className="text-base font-bold text-white">Provision New Account</h4>
              <button type="button" onClick={() => setShowCreateUser(false)} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-slate-300 font-medium">Account Role</label>
                <select value={createUserForm.role} onChange={e => setCreateUserForm(f => ({ ...f, role: e.target.value }))} className="w-full mt-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white">
                  <option value="photographer">Studio / Photographer</option>
                  <option value="customer">Customer</option>
                  <option value="uploader">Camera Crew (Uploader)</option>
                  <option value="admin">Platform Admin</option>
                </select>
              </div>
              <div>
                <label className="text-slate-300 font-medium">Full Name</label>
                <input type="text" required value={createUserForm.name} onChange={e => setCreateUserForm(f => ({ ...f, name: e.target.value }))} className="w-full mt-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white" />
              </div>
              {createUserForm.role === 'photographer' && (
                <div>
                  <label className="text-slate-300 font-medium">Studio Name</label>
                  <input type="text" placeholder="e.g. Golden Lens Studio" value={createUserForm.studioName} onChange={e => setCreateUserForm(f => ({ ...f, studioName: e.target.value }))} className="w-full mt-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white" />
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-300 font-medium">Email</label>
                  <input type="email" required value={createUserForm.email} onChange={e => setCreateUserForm(f => ({ ...f, email: e.target.value }))} className="w-full mt-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white" />
                </div>
                <div>
                  <label className="text-slate-300 font-medium">Mobile (Optional)</label>
                  <input type="text" value={createUserForm.mobile} onChange={e => setCreateUserForm(f => ({ ...f, mobile: e.target.value }))} className="w-full mt-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white" />
                </div>
              </div>
              <div>
                <label className="text-slate-300 font-medium">Initial Password</label>
                <PasswordInput placeholder="Minimum 4 characters" value={createUserForm.password} onChange={e => setCreateUserForm(f => ({ ...f, password: e.target.value }))} className="mt-1" inputClassName="w-full py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white" required />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreateUser(false)} className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-cyan-500 text-slate-950 text-xs font-bold hover:brightness-110">Create Account</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: EDIT USER ACCOUNT */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleSaveUserEdit} className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h4 className="text-base font-bold text-white">Edit Account: {editingUser.name}</h4>
                <p className="text-[11px] text-slate-400 font-mono">{editingUser.email}</p>
              </div>
              <button type="button" onClick={() => setEditingUser(null)} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-slate-300 font-medium">Display Name</label>
                <input type="text" required value={editUserForm.name} onChange={e => setEditUserForm(f => ({ ...f, name: e.target.value }))} className="w-full mt-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-300 font-medium">Account Role</label>
                  <select value={editUserForm.role} onChange={e => setEditUserForm(f => ({ ...f, role: e.target.value }))} className="w-full mt-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white">
                    <option value="customer">Customer</option>
                    <option value="photographer">Studio / Photographer</option>
                    <option value="uploader">Camera Crew</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-300 font-medium">Status</label>
                  <select value={editUserForm.status} onChange={e => setEditUserForm(f => ({ ...f, status: e.target.value }))} className="w-full mt-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white">
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
              </div>
              {editUserForm.role === 'photographer' && (
                <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800">
                  <div>
                    <label className="text-slate-300 font-medium">Studio Name</label>
                    <input type="text" value={editUserForm.studioName} onChange={e => setEditUserForm(f => ({ ...f, studioName: e.target.value }))} className="w-full mt-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white" />
                  </div>
                  <div>
                    <label className="text-slate-300 font-medium">Verification</label>
                    <select value={editUserForm.verificationStatus} onChange={e => setEditUserForm(f => ({ ...f, verificationStatus: e.target.value }))} className="w-full mt-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white">
                      <option value="verified">Verified</option>
                      <option value="pending">Pending</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </div>
              )}
              <div>
                <label className="text-slate-300 font-medium">Reset Password (Optional)</label>
                <PasswordInput placeholder="Leave blank to keep unchanged" value={editUserForm.newPassword} onChange={e => setEditUserForm(f => ({ ...f, newPassword: e.target.value }))} className="mt-1" inputClassName="w-full py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingUser(null)} className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-cyan-500 text-slate-950 text-xs font-bold hover:brightness-110">Save Account</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: RESET EVENT PASSWORD */}
      {pwdResetEvent && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleResetEventPassword} className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h4 className="text-base font-bold text-white">Reset Event Password</h4>
                <p className="text-[11px] text-cyan-400 font-mono">{pwdResetEvent.title} ({pwdResetEvent.public_event_code})</p>
              </div>
              <button type="button" onClick={() => setPwdResetEvent(null)} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div>
              <label className="text-xs text-slate-300 font-medium">New Client Gallery Password</label>
              <PasswordInput placeholder="Minimum 4 characters" value={eventNewPassword} onChange={e => setEventNewPassword(e.target.value)} className="mt-1" inputClassName="w-full py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white" required />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPwdResetEvent(null)} className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-500">Update Password</button>
            </div>
          </form>
        </div>
      )}
      <DeleteConfirmModal request={deleteConfirm} onClose={() => setDeleteConfirm(null)} />
    </div>
  );
}
