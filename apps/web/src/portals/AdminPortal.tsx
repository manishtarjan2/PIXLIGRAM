import React, { useState, useEffect, useCallback } from 'react';
import {
  Camera, Lock, QrCode, Download, ShieldCheck,
  UploadCloud, RefreshCw, Users, Sparkles, KeyRound,
  Edit3, Trash2, Image as ImageIcon, Film, Link2, StopCircle,
  Search, X, Plus, CheckCircle2, CreditCard, Layers,
  Database, Settings, HardDrive, Wallet, ArrowUpRight, AlertTriangle
} from 'lucide-react';
import { PasswordInput } from '../components/PasswordInput';

type AdminTab =
  | 'overview'
  | 'events'
  | 'users'
  | 'social'
  | 'guests'
  | 'packages'
  | 'transactions'
  | 'audit'
  | 'settings';

export function AdminPortal({ token, user, onLoginSuccess, showToast }: any) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [dashboard, setDashboard] = useState<any>(null);
  const [loadingDash, setLoadingDash] = useState(false);
  const [adminTab, setAdminTab] = useState<AdminTab>('overview');

  // Search & Filters
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<string>('all');
  const [eventSearch, setEventSearch] = useState('');
  const [txStatusFilter, setTxStatusFilter] = useState<string>('all');
  const [auditSearch, setAuditSearch] = useState('');
  const [guestSearch, setGuestSearch] = useState('');

  // Social Moderation State
  const [socialData, setSocialData] = useState<{ posts: any[]; moments: any[] } | null>(null);
  const [socialLoading, setSocialLoading] = useState(false);
  const [socialFilter, setSocialFilter] = useState<'all' | 'vybe' | 'fitcheck' | 'moments'>('all');
  const [socialSearch, setSocialSearch] = useState('');

  // Modals & Inline Forms
  const [editingUser, setEditingUser] = useState<any>(null);
  const [editUserForm, setEditUserForm] = useState<{
    name: string;
    role: string;
    status: string;
    studioName: string;
    verificationStatus: string;
    newPassword: string;
  }>({ name: '', role: 'customer', status: 'active', studioName: '', verificationStatus: 'verified', newPassword: '' });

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
    maintenanceMode: false,
    maintenanceMessage: 'Platform is undergoing scheduled maintenance. Please check back shortly.',
    allowStudioSignup: true,
    allowGuestSocial: true,
    announcementBanner: '',
    applyDownloadPriceToExisting: false
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [cleaningCloud, setCleaningCloud] = useState(false);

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
            maintenanceMode: Boolean(data.settings.maintenanceMode),
            maintenanceMessage: data.settings.maintenanceMessage || prev.maintenanceMessage,
            allowStudioSignup: Boolean(data.settings.allowStudioSignup),
            allowGuestSocial: Boolean(data.settings.allowGuestSocial),
            announcementBanner: data.settings.announcementBanner || ''
          }));
        }
      }
    } catch { } finally {
      setLoadingDash(false);
    }
  }, [token, isAdmin]);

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
    if (token && isAdmin && adminTab === 'social' && !socialData) {
      fetchSocialModeration();
    }
  }, [token, isAdmin, adminTab, socialData, fetchSocialModeration]);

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

  const handleDeleteEvent = async (evt: any) => {
    if (!window.confirm(`Permanently delete "${evt.title}" (${evt.public_event_code}) and ALL ${evt.media_count} uploaded photos/videos & guest links? This cannot be undone.`)) {
      return;
    }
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

  const handleDeleteUser = async (u: any) => {
    if (!window.confirm(`Permanently delete user "${u.name}" (${u.email})?`)) return;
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
  const handleDeleteSocialPost = async (postId: string, authorName: string) => {
    if (!window.confirm(`Permanently remove post by "${authorName}" across the entire platform & cloud?`)) return;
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
  };

  const handleDeleteSocialMoment = async (momentId: string, authorName: string) => {
    if (!window.confirm(`Remove 24h Moment by "${authorName}"?`)) return;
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
  };

  // --- GUEST SHARES ACTIONS ---
  const handleGuestShareAction = async (shareId: string, action: 'revoke' | 'activate' | 'delete') => {
    if (action === 'delete' && !window.confirm('Permanently delete this guest invite link? Guests will lose access immediately.')) return;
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
        <h2 className="text-2xl font-bold text-white mb-2">Platform Admin Sign-In</h2>
        <p className="text-slate-400 text-sm">Platform administration, moderation, storage monitoring, and financial controls.</p>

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

  const filteredUsers = (dashboard?.users || []).filter((u: any) => {
    const matchesRole = userRoleFilter === 'all' || u.role === userRoleFilter;
    const q = userSearch.toLowerCase();
    const matchesSearch =
      !q ||
      u.name?.toLowerCase().includes(q) ||
      u.email?.toLowerCase().includes(q) ||
      u.studio_name?.toLowerCase().includes(q) ||
      u.role?.toLowerCase().includes(q);
    return matchesRole && matchesSearch;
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

  const filteredTransactions = (dashboard?.transactions || []).filter((tx: any) =>
    txStatusFilter === 'all' ? true : tx.status === txStatusFilter
  );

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
    if (socialFilter === 'vybe' && !p.is_vybe) return false;
    if (socialFilter === 'fitcheck' && !p.has_fit_check) return false;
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

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 sm:py-8 space-y-6">
      {/* 1. Admin Header & Top Control Bar */}
      <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900 to-rose-950/60 border border-rose-800/40 shadow-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-rose-950 text-rose-300 border border-rose-800 uppercase tracking-wider">
              Operator Root Control
            </span>
            <span className="text-xs text-slate-400">Admin: {user?.name}</span>
            {dashboard?.settings?.maintenanceMode && (
              <span className="px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-700 text-[11px] font-bold">
                MAINTENANCE MODE ACTIVE
              </span>
            )}
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white mt-1.5">Platform Administration Center</h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Complete control over Events, Studios, Pixligram Social/Vybes, Guest QR Shares, Cloud Storage, Pricing, and Security.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleMaintenanceCleanup}
            disabled={cleaningCloud}
            className="px-3.5 py-2 rounded-xl bg-cyan-950/70 hover:bg-cyan-900/80 border border-cyan-700/60 text-cyan-300 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <Database className={`w-3.5 h-3.5 ${cleaningCloud ? 'animate-pulse' : ''}`} />
            {cleaningCloud ? 'Syncing Cloud...' : 'Sync & Flush Cloud Cache'}
          </button>
          <button
            onClick={() => {
              fetchDashboard();
              if (adminTab === 'social') fetchSocialModeration();
            }}
            disabled={loadingDash}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingDash ? 'animate-spin' : ''}`} /> Refresh Data
          </button>
        </div>
      </div>

      {/* 2. Platform KPI Overview Cards */}
      {dashboard && (
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
            <span className="text-[11px] text-slate-400 font-medium">Registered Accounts</span>
            <div className="text-2xl font-black text-white">{dashboard.stats.users}</div>
            <span className="text-[11px] text-slate-500">
              {(dashboard.users || []).filter((u: any) => u.role === 'photographer').length} Studios •{' '}
              {(dashboard.users || []).filter((u: any) => u.role === 'customer').length} Clients
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
            <span className="text-[11px] text-slate-400 font-medium">Event Galleries</span>
            <div className="text-2xl font-black text-white">{dashboard.stats.events}</div>
            <span className="text-[11px] text-emerald-400 font-semibold">
              {dashboard.socialStats?.activeGuestShares || 0} active QR invites
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
            <span className="text-[11px] text-slate-400 font-medium">MongoDB Cloud Storage</span>
            <div className="text-2xl font-black text-cyan-400">
              {dashboard.mongoStats?.totalUsedMB ?? dashboard.stats.totalStorageMB ?? 0} MB
            </div>
            <span className="text-[11px] text-slate-400 font-mono">
              of {dashboard.mongoStats?.quotaMB || 512} MB ({mongoUsedPct}%)
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
            <span className="text-[11px] text-slate-400 font-medium">Pixligram Social</span>
            <div className="text-2xl font-black text-fuchsia-400">{dashboard.socialStats?.totalPosts || 0}</div>
            <span className="text-[11px] text-slate-400">
              {dashboard.socialStats?.vybesCount || 0} Vybes • {dashboard.socialStats?.activeMoments || 0} live 24h
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
            <span className="text-[11px] text-slate-400 font-medium">Gross Platform Revenue</span>
            <div className="text-2xl font-black text-emerald-400">₹{totalGrossRevenue}</div>
            <span className="text-[11px] text-slate-500">
              {dashboard.stats.paidPhotoDownloads} guest downloads
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
            <span className="text-[11px] text-slate-400 font-medium">Creator FitCheck Wallet</span>
            <div className="text-2xl font-black text-amber-400">₹{dashboard.socialStats?.fcTipsRevenueINR || 0}</div>
            <span className={`text-[11px] font-semibold ${(dashboard.socialStats?.pendingPayoutsCount || 0) > 0 ? 'text-rose-400' : 'text-slate-500'}`}>
              {dashboard.socialStats?.pendingPayoutsCount || 0} pending payouts
            </span>
          </div>
        </div>
      )}

      {/* 3. Admin Module Navigation Tabs */}
      <div className="flex border-b border-slate-800 gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {[
          { id: 'overview', label: 'Overview & Cloud' },
          { id: 'events', label: `Events (${dashboard?.events?.length || 0})` },
          { id: 'users', label: `Users & Studios (${dashboard?.users?.length || 0})` },
          { id: 'social', label: `Pixligram & Vybes (${dashboard?.socialStats?.totalPosts || 0})` },
          { id: 'guests', label: `Guest Invites (${dashboard?.guestShares?.length || 0})` },
          { id: 'packages', label: `Packages (${dashboard?.packages?.length || 0})` },
          {
            id: 'transactions',
            label: `Revenue & Payouts${(dashboard?.socialStats?.pendingPayoutsCount || 0) > 0 ? ` (${dashboard.socialStats.pendingPayoutsCount})` : ''}`
          },
          { id: 'audit', label: 'Audit Log' },
          { id: 'settings', label: 'Platform Settings' }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setAdminTab(tab.id as AdminTab)}
            className={`pb-3 px-3.5 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap transition-all ${
              adminTab === tab.id
                ? 'border-rose-500 text-rose-400'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW & CLOUD INFRASTRUCTURE */}
      {adminTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid md:grid-cols-2 gap-6">
            {/* Live MongoDB Atlas & Storage Health */}
            <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <HardDrive className="w-5 h-5 text-cyan-400" /> Cloud Storage & MongoDB Atlas
                </h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    dashboard?.mongoStats?.connected
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                      : 'bg-rose-950 text-rose-300 border border-rose-800'
                  }`}
                >
                  {dashboard?.mongoStats?.connected ? 'MongoDB Connected' : 'Offline Fallback'}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Real-time breakdown across Event Vaults, Pixligram Social/Vybes blobs, streaming video chunks, and SQLite snapshots.
              </p>

              <div className="space-y-3 pt-1 text-xs">
                <div>
                  <div className="flex justify-between text-slate-300 font-medium mb-1">
                    <span>MongoDB Atlas Quota ({dashboard?.mongoStats?.quotaMB || 512} MB Free Tier)</span>
                    <span className="text-cyan-400 font-bold">
                      {dashboard?.mongoStats?.totalUsedMB || 0} MB ({mongoUsedPct}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        mongoUsedPct > 85 ? 'bg-rose-500' : mongoUsedPct > 60 ? 'bg-amber-500' : 'bg-cyan-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(2, mongoUsedPct))}%` }}
                    ></div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                    <span className="text-slate-500 block">Event Media Blobs</span>
                    <span className="text-white font-bold">
                      {dashboard?.mongoStats?.eventsBlobsCount || 0} blobs • {dashboard?.mongoStats?.eventsMB || 0} MB
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                    <span className="text-slate-500 block">Social & Vybe Blobs</span>
                    <span className="text-fuchsia-300 font-bold">
                      {dashboard?.mongoStats?.socialBlobsCount || 0} blobs • {dashboard?.mongoStats?.socialMB || 0} MB
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                    <span className="text-slate-500 block">Adaptive Video Chunks</span>
                    <span className="text-cyan-300 font-bold">
                      {dashboard?.mongoStats?.chunksCount || 0} chunks • {dashboard?.mongoStats?.chunksMB || 0} MB
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                    <span className="text-slate-500 block">SQLite Snapshot & Tombstones</span>
                    <span className="text-emerald-400 font-bold">
                      {dashboard?.mongoStats?.snapshotKB || 0} KB • {dashboard?.mongoStats?.tombstonesCount || 0} tombstones
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Platform Financial Reconciliation & Engagement */}
            <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-emerald-400" /> Financial & Engagement Overview
              </h3>
              <p className="text-xs text-slate-400">
                Gross platform income across package hosting, ₹{dashboard?.settings?.defaultDownloadPrice ?? 3} guest downloads, and FitCheck tips.
              </p>

              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Studio Hosting Package Fees:</span>
                  <span className="text-white font-bold">₹{dashboard?.stats?.packageRevenueINR || 0}.00</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Guest Pay-per-Download Gross:</span>
                  <span className="text-emerald-400 font-bold">₹{dashboard?.stats?.downloadRevenueINR || 0}.00</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Creator FitCheck Super-Ratings / Tips:</span>
                  <span className="text-amber-400 font-bold">
                    ₹{dashboard?.socialStats?.fcTipsRevenueINR || 0}.00 ({dashboard?.socialStats?.fcTipsCount || 0} tips)
                  </span>
                </div>
                <div className="border-t border-slate-800 pt-2 flex justify-between text-sm">
                  <span className="text-slate-200 font-bold">Total Platform Gross:</span>
                  <span className="text-cyan-400 font-black">₹{totalGrossRevenue}.00</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center">
                  <span className="text-slate-500 block">Comments</span>
                  <span className="text-white font-bold text-base">{dashboard?.socialStats?.commentsCount || 0}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center">
                  <span className="text-slate-500 block">Ping Messages</span>
                  <span className="text-white font-bold text-base">{dashboard?.socialStats?.messagesCount || 0}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center">
                  <span className="text-slate-500 block">Active Moments</span>
                  <span className="text-fuchsia-300 font-bold text-base">{dashboard?.socialStats?.activeMoments || 0}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Pending Payouts & Quick Controls Banner */}
          {(dashboard?.socialStats?.pendingPayoutsCount || 0) > 0 && (
            <div className="p-4 rounded-2xl bg-amber-950/30 border border-amber-700/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-xs text-amber-200">
                <Wallet className="w-5 h-5 text-amber-400 shrink-0" />
                <div>
                  <span className="font-bold block text-sm text-white">
                    {dashboard.socialStats.pendingPayoutsCount} Creator UPI Payout Request(s) Pending (₹{dashboard.socialStats.pendingPayoutsINR})
                  </span>
                  <span>Review FitCheck creator wallet withdrawals and mark them as paid or rejected.</span>
                </div>
              </div>
              <button
                onClick={() => setAdminTab('transactions')}
                className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs whitespace-nowrap hover:brightness-110"
              >
                Review Payouts
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: EVENTS MANAGEMENT */}
      {adminTab === 'events' && (
        <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-white">Event Gallery Administration</h3>
              <p className="text-xs text-slate-400">
                Inspect storage, reset gallery passwords, suspend/reactivate access, or permanently delete events.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by code, title, or studio..."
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
                  <th className="p-3">Event Code</th>
                  <th className="p-3">Title & Venue</th>
                  <th className="p-3">Studio Owner</th>
                  <th className="p-3">Media & Storage</th>
                  <th className="p-3">QR Links</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {filteredEvents.map((evt: any) => (
                  <tr key={evt.id} className="hover:bg-slate-950/40">
                    <td className="p-3 font-mono font-bold text-cyan-400">{evt.public_event_code}</td>
                    <td className="p-3">
                      <span className="font-semibold text-white block">{evt.title}</span>
                      <span className="text-[11px] text-slate-500">
                        {evt.venue || 'No venue'} • {evt.event_date}
                      </span>
                    </td>
                    <td className="p-3">
                      <span className="font-medium text-slate-200 block">{evt.photographer_name}</span>
                      <span className="text-[11px] text-slate-500">{evt.package_name || 'Standard'}</span>
                    </td>
                    <td className="p-3">
                      <span className="font-semibold text-cyan-300 block">{evt.media_count} items</span>
                      <span className="text-[11px] text-slate-500 font-mono">
                        {((evt.storage_bytes || 0) / (1024 * 1024)).toFixed(1)} MB
                      </span>
                    </td>
                    <td className="p-3 font-mono text-slate-300">
                      {evt.active_guest_links || 0} / {evt.total_guest_links || 0}
                    </td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${
                          evt.status === 'published' || evt.status === 'ready'
                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                            : evt.status === 'suspended'
                              ? 'bg-rose-950 text-rose-300 border border-rose-800'
                              : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {evt.status}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      <div className="inline-flex items-center gap-1.5 justify-end">
                        <button
                          onClick={() => {
                            setPwdResetEvent(evt);
                            setEventNewPassword('');
                          }}
                          title="Reset Event Password"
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
                          title="Delete Event & All Cloud Media"
                          className="p-1.5 rounded-lg bg-rose-950/70 border border-rose-800 text-rose-300 hover:bg-rose-900"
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

      {/* TAB 3: USER & STUDIO MANAGEMENT */}
      {adminTab === 'users' && (
        <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-white">Global User & Studio Management</h3>
              <p className="text-xs text-slate-400">
                Edit roles, verify studios, reset passwords, suspend access, or remove accounts cleanly.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
              <select
                value={userRoleFilter}
                onChange={e => setUserRoleFilter(e.target.value)}
                className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-rose-500"
              >
                <option value="all">All Roles</option>
                <option value="photographer">Studios / Photographers</option>
                <option value="customer">Customers</option>
                <option value="uploader">Camera Crew</option>
                <option value="admin">Admins</option>
              </select>
              <div className="relative flex-1 sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search user, studio, email..."
                  value={userSearch}
                  onChange={e => setUserSearch(e.target.value)}
                  className="pl-9 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 w-full"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-950 text-slate-400 uppercase font-semibold">
                <tr>
                  <th className="p-3">Account</th>
                  <th className="p-3">Email & Mobile</th>
                  <th className="p-3">Role & Studio</th>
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
                          {u.role}
                        </span>
                        {u.role === 'photographer' && (
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold capitalize ${
                              u.verification_status === 'verified'
                                ? 'bg-cyan-950 text-cyan-300 border border-cyan-800'
                                : u.verification_status === 'rejected'
                                  ? 'bg-rose-950 text-rose-300 border border-rose-800'
                                  : 'bg-amber-950 text-amber-300 border border-amber-800'
                            }`}
                          >
                            {u.verification_status || 'verified'}
                          </span>
                        )}
                      </div>
                      {u.studio_name && <span className="block text-[11px] text-cyan-400 mt-0.5">{u.studio_name}</span>}
                    </td>
                    <td className="p-3 text-[11px] text-slate-400">
                      <span>{u.event_count || 0} events</span> • <span>{u.social_post_count || 0} posts</span>
                    </td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${
                          (u.status || 'active') === 'active'
                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                            : 'bg-rose-950 text-rose-300 border border-rose-800'
                        }`}
                      >
                        {u.status || 'active'}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      <div className="inline-flex items-center gap-1.5 justify-end">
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
                              title="Delete Account"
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

      {/* TAB 4: PIXLIGRAM SOCIAL & VYBE REELS MODERATION */}
      {adminTab === 'social' && (
        <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-fuchsia-400" /> Pixligram Feed, Vybes & 24h Moments Moderation
              </h3>
              <p className="text-xs text-slate-400">
                Inspect and moderate public posts, FitChecks, Vybe reels, and active Moments with persistent cloud deletion.
              </p>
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

          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: `All Posts (${socialData?.posts?.length || 0})` },
              { id: 'vybe', label: `Vybe Reels (${(socialData?.posts || []).filter(p => p.is_vybe).length})` },
              { id: 'fitcheck', label: `FitChecks (${(socialData?.posts || []).filter(p => p.has_fit_check).length})` },
              { id: 'moments', label: `24h Moments (${socialData?.moments?.length || 0})` }
            ].map(f => (
              <button
                key={f.id}
                onClick={() => setSocialFilter(f.id as any)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                  socialFilter === f.id
                    ? 'bg-fuchsia-950 border-fuchsia-600 text-fuchsia-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {socialFilter === 'moments' ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredSocialMoments.map((m: any) => (
                <div key={m.id} className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex gap-3 items-start">
                  <div className="w-16 h-20 rounded-xl overflow-hidden bg-slate-900 border border-slate-800 shrink-0 flex items-center justify-center">
                    {m.media_type === 'video' ? (
                      <Film className="w-6 h-6 text-fuchsia-400" />
                    ) : (
                      <img src={m.thumbUrl} alt="" className="w-full h-full object-cover" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white truncate">{m.author_name}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          m.isExpired ? 'bg-slate-800 text-slate-400' : 'bg-emerald-950 text-emerald-300'
                        }`}
                      >
                        {m.isExpired ? 'Expired' : 'Live 24h'}
                      </span>
                    </div>
                    <p className="text-slate-400 line-clamp-2">{m.caption || 'No caption'}</p>
                    <div className="text-[11px] text-slate-500">
                      {m.views_count || 0} views • {new Date(m.created_at).toLocaleString()}
                    </div>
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
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredSocialPosts.map((p: any) => (
                <div key={p.id} className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex gap-3 items-start">
                  <div className="w-16 h-20 rounded-xl overflow-hidden bg-slate-900 border border-slate-800 shrink-0 flex items-center justify-center relative">
                    {p.media_type === 'video' && !p.thumbnail_key ? (
                      <Film className="w-6 h-6 text-fuchsia-400" />
                    ) : (
                      <img src={p.thumbUrl} alt="" className="w-full h-full object-cover" />
                    )}
                    {p.is_vybe && (
                      <span className="absolute bottom-1 right-1 px-1 rounded bg-black/80 text-[9px] font-bold text-fuchsia-300">
                        VYBE
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white truncate">{p.author_name}</span>
                      {p.has_fit_check && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-800 text-[10px] font-bold">
                          FitCheck
                        </span>
                      )}
                    </div>
                    <p className="text-slate-400 line-clamp-2">{p.caption || 'Untitled post'}</p>
                    <div className="text-[11px] text-slate-500">
                      ♥ {p.likes_count || 0} • 💬 {p.comments_count || 0} • 🔖 {p.saves_count || 0}
                    </div>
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
                <div className="col-span-full py-10 text-center text-xs text-slate-500">No social posts matching filter.</div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: GUEST INVITE LINKS & QR ACCESS */}
      {adminTab === 'guests' && (
        <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <QrCode className="w-5 h-5 text-emerald-400" /> Global Guest QR Links Control
              </h3>
              <p className="text-xs text-slate-400">
                Audit, revoke, re-activate, or permanently remove QR invite tokens across every studio event.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search invite title, event, token..."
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
                        <span className="text-[11px] text-slate-500">
                          {gs.public_event_code} • {gs.photographer_name || 'Studio'}
                        </span>
                      </td>
                      <td className="p-3">
                        <div className="flex flex-wrap gap-1 text-[10px] font-semibold">
                          {Boolean(gs.can_view_photos) && <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">Photos</span>}
                          {Boolean(gs.can_view_videos) && <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">Videos</span>}
                          {Boolean(gs.can_download) && <span className="px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300">Download</span>}
                        </div>
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            isRevoked
                              ? 'bg-rose-950 text-rose-300 border border-rose-800'
                              : isExpired
                                ? 'bg-amber-950 text-amber-300 border border-amber-800'
                                : 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                          }`}
                        >
                          {isRevoked ? 'Revoked' : isExpired ? 'Expired' : 'Active'}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {isRevoked ? (
                            <button
                              onClick={() => handleGuestShareAction(gs.id, 'activate')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-950 border border-emerald-800 text-emerald-300 hover:bg-emerald-900 font-semibold"
                            >
                              Activate
                            </button>
                          ) : (
                            <button
                              onClick={() => handleGuestShareAction(gs.id, 'revoke')}
                              className="px-2.5 py-1 rounded-lg bg-amber-950/70 border border-amber-800 text-amber-300 hover:bg-amber-900/60 font-semibold"
                            >
                              Revoke
                            </button>
                          )}
                          <button
                            onClick={() => handleGuestShareAction(gs.id, 'delete')}
                            title="Delete Guest Link Permanently"
                            className="p-1.5 rounded-lg bg-rose-950/70 border border-rose-800 text-rose-300 hover:bg-rose-900"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredGuestShares.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500">
                      No guest QR links found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: PACKAGES & PRICING CONFIG */}
      {adminTab === 'packages' && (
        <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-white">Package Catalogue & Tier Pricing</h3>
              <p className="text-xs text-slate-400">
                Edit hosting package prices, storage quotas, file caps, retention windows, or create new tiers.
              </p>
            </div>
            <button
              onClick={() => setShowNewPackage(s => !s)}
              className="px-3.5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 hover:brightness-110"
            >
              <Plus className="w-4 h-4" /> {showNewPackage ? 'Cancel New Tier' : 'Create Hosting Package'}
            </button>
          </div>

          {showNewPackage && (
            <form onSubmit={handleCreatePackage} className="p-5 rounded-2xl bg-slate-950 border border-cyan-800/60 grid sm:grid-cols-5 gap-3 items-end">
              <div className="sm:col-span-2">
                <label className="text-[11px] text-slate-400 block mb-1">Package Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Royal Destination Tier"
                  value={newPackageForm.name}
                  onChange={e => setNewPackageForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Price (₹)</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={newPackageForm.price}
                  onChange={e => setNewPackageForm(f => ({ ...f, price: Number(e.target.value) }))}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Storage (GB) / Files</label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={1}
                    value={newPackageForm.storage_quota_gb}
                    onChange={e => setNewPackageForm(f => ({ ...f, storage_quota_gb: Number(e.target.value) }))}
                    className="w-1/2 px-2 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
                  />
                  <input
                    type="number"
                    min={50}
                    value={newPackageForm.file_limit}
                    onChange={e => setNewPackageForm(f => ({ ...f, file_limit: Number(e.target.value) }))}
                    className="w-1/2 px-2 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs hover:brightness-110"
              >
                Add Package
              </button>
            </form>
          )}

          <div className="grid md:grid-cols-3 gap-5 pt-1">
            {dashboard?.packages?.map((pkg: any) => {
              const edit = packageEdits[pkg.id] || pkg;
              return (
                <div key={pkg.id} className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-1 rounded bg-cyan-950 text-cyan-300 font-mono text-xs font-bold">
                      {pkg.id}
                    </span>
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(edit.active)}
                        onChange={e =>
                          setPackageEdits(prev => ({
                            ...prev,
                            [pkg.id]: { ...edit, active: e.target.checked }
                          }))
                        }
                        className="rounded accent-emerald-500"
                      />
                      Active
                    </label>
                  </div>

                  <div>
                    <label className="text-[11px] text-slate-400">Package Title</label>
                    <input
                      type="text"
                      value={edit.name}
                      onChange={e =>
                        setPackageEdits(prev => ({
                          ...prev,
                          [pkg.id]: { ...edit, name: e.target.value }
                        }))
                      }
                      className="w-full mt-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-sm font-bold text-white"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <label className="text-[11px] text-slate-400">Price (₹ INR)</label>
                      <input
                        type="number"
                        min={0}
                        value={edit.price}
                        onChange={e =>
                          setPackageEdits(prev => ({
                            ...prev,
                            [pkg.id]: { ...edit, price: Number(e.target.value) }
                          }))
                        }
                        className="w-full mt-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 font-bold text-emerald-400"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400">Storage Quota (GB)</label>
                      <input
                        type="number"
                        min={1}
                        value={edit.storage_quota_gb}
                        onChange={e =>
                          setPackageEdits(prev => ({
                            ...prev,
                            [pkg.id]: { ...edit, storage_quota_gb: Number(e.target.value) }
                          }))
                        }
                        className="w-full mt-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400">File Limit</label>
                      <input
                        type="number"
                        min={50}
                        value={edit.file_limit}
                        onChange={e =>
                          setPackageEdits(prev => ({
                            ...prev,
                            [pkg.id]: { ...edit, file_limit: Number(e.target.value) }
                          }))
                        }
                        className="w-full mt-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400">Retention (Days)</label>
                      <input
                        type="number"
                        min={7}
                        value={edit.retention_days}
                        onChange={e =>
                          setPackageEdits(prev => ({
                            ...prev,
                            [pkg.id]: { ...edit, retention_days: Number(e.target.value) }
                          }))
                        }
                        className="w-full mt-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
                      />
                    </div>
                  </div>

                  <button
                    onClick={() => handleSavePackage(pkg.id)}
                    className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-colors"
                  >
                    Save Package Changes
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 7: TRANSACTIONS & CREATOR PAYOUTS */}
      {adminTab === 'transactions' && (
        <div className="space-y-6">
          {/* Creator FitCheck Payout Queue */}
          <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-amber-400" /> FitCheck Creator Wallet Payouts
                </h3>
                <p className="text-xs text-slate-400">
                  Approve or reject UPI withdrawal requests submitted by creators earning FitCheck tips.
                </p>
              </div>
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
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold capitalize ${
                            po.status === 'paid'
                              ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                              : po.status === 'rejected'
                                ? 'bg-rose-950 text-rose-300 border border-rose-800'
                                : 'bg-amber-950 text-amber-300 border border-amber-800'
                          }`}
                        >
                          {po.status}
                        </span>
                      </td>
                      <td className="p-3 text-slate-500">{new Date(po.created_at).toLocaleString()}</td>
                      <td className="p-3 text-right">
                        {po.status === 'requested' && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => handleUpdatePayoutStatus(po.id, 'paid')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-500"
                            >
                              Mark Paid
                            </button>
                            <button
                              onClick={() => handleUpdatePayoutStatus(po.id, 'rejected')}
                              className="px-2.5 py-1 rounded-lg bg-rose-950 border border-rose-800 text-rose-300 font-semibold hover:bg-rose-900"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {(dashboard?.payouts || []).length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-slate-500">
                        No creator payout requests yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Orders & Webhook Reconciliation Log */}
          <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-white">Payment Orders & Webhook Log</h3>
                <p className="text-xs text-slate-400">
                  All package purchases and pay-per-download orders processed through Razorpay/UPI.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={txStatusFilter}
                  onChange={e => setTxStatusFilter(e.target.value)}
                  className="px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white"
                >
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
                    <th className="p-3">Gateway Reference</th>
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
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${
                            tx.status === 'paid'
                              ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                              : 'bg-amber-950 text-amber-300'
                          }`}
                        >
                          {tx.status}
                        </span>
                      </td>
                      <td className="p-3 font-mono text-slate-400">{tx.gateway_reference || 'gateway_sim'}</td>
                      <td className="p-3 text-slate-500">{new Date(tx.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                  {filteredTransactions.length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500">
                        No transactions matching filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 8: SECURITY AUDIT LOG */}
      {adminTab === 'audit' && (
        <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-cyan-400" /> Immutable Security Audit Trail
              </h3>
              <p className="text-xs text-slate-400">
                Operator actions, password resets, moderation deletions, pricing updates, and payment verifications.
              </p>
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
              <div
                key={log.id}
                className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-mono text-cyan-400 font-bold mr-2">[{log.action}]</span>
                  <span className="text-slate-200">{log.reason || 'Operation performed'}</span>
                  <span className="text-slate-500 block text-[11px] mt-0.5">
                    Target: {log.target_type} ({log.target_id}) • Actor: {log.actor_name || log.actor_id}
                  </span>
                </div>
                <span className="text-slate-500 font-mono text-[11px] shrink-0">
                  {new Date(log.timestamp).toLocaleString()}
                </span>
              </div>
            ))}
            {filteredAuditLogs.length === 0 && (
              <div className="py-10 text-center text-xs text-slate-500">No audit entries matching search.</div>
            )}
          </div>
        </div>
      )}

      {/* TAB 9: GLOBAL PLATFORM SETTINGS */}
      {adminTab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-6">
          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Settings className="w-5 h-5 text-rose-400" /> Global Platform Controls & Policies
            </h3>
            <p className="text-xs text-slate-400">
              Control platform-wide pricing, studio registrations, announcements, and emergency maintenance mode.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-4">
              <h4 className="text-sm font-bold text-white">Download Pricing & Registrations</h4>

              <div>
                <label className="text-xs text-slate-300 font-semibold block">Default Guest Download Price (₹ INR)</label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={settingsForm.defaultDownloadPrice}
                  onChange={e =>
                    setSettingsForm(f => ({ ...f, defaultDownloadPrice: Math.max(0, Number(e.target.value)) }))
                  }
                  className="w-full mt-1.5 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-bold text-emerald-400"
                />
                <label className="mt-2 inline-flex items-center gap-2 text-xs text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.applyDownloadPriceToExisting}
                    onChange={e =>
                      setSettingsForm(f => ({ ...f, applyDownloadPriceToExisting: e.target.checked }))
                    }
                    className="rounded accent-cyan-500"
                  />
                  Apply new price retroactively to all existing event photos/videos
                </label>
              </div>

              <div className="pt-2 border-t border-slate-800 space-y-3">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <span className="text-xs font-bold text-white block">Allow New Studio Registrations</span>
                    <span className="text-[11px] text-slate-500">Pause to require manual admin studio provisioning</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={settingsForm.allowStudioSignup}
                    onChange={e => setSettingsForm(f => ({ ...f, allowStudioSignup: e.target.checked }))}
                    className="w-4 h-4 accent-emerald-500"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <span className="text-xs font-bold text-white block">Allow Guest Social Access</span>
                    <span className="text-[11px] text-slate-500">Permit anonymous visitors on Pixligram Feed</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={settingsForm.allowGuestSocial}
                    onChange={e => setSettingsForm(f => ({ ...f, allowGuestSocial: e.target.checked }))}
                    className="w-4 h-4 accent-emerald-500"
                  />
                </label>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-4">
              <h4 className="text-sm font-bold text-white">Announcement Banner & Maintenance</h4>

              <div>
                <label className="text-xs text-slate-300 font-semibold block">Global Platform Announcement Banner</label>
                <input
                  type="text"
                  maxLength={300}
                  placeholder="Optional notice shown to all users (leave blank to hide)"
                  value={settingsForm.announcementBanner}
                  onChange={e => setSettingsForm(f => ({ ...f, announcementBanner: e.target.value }))}
                  className="w-full mt-1.5 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                />
              </div>

              <div className="p-3.5 rounded-xl bg-rose-950/20 border border-rose-800/40 space-y-2.5">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <span className="text-xs font-bold text-rose-300 block">Platform Maintenance Notice Mode</span>
                    <span className="text-[11px] text-slate-400">Displays scheduled maintenance alert across the app</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={settingsForm.maintenanceMode}
                    onChange={e => setSettingsForm(f => ({ ...f, maintenanceMode: e.target.checked }))}
                    className="w-4 h-4 accent-rose-500"
                  />
                </label>
                <textarea
                  rows={2}
                  value={settingsForm.maintenanceMessage}
                  onChange={e => setSettingsForm(f => ({ ...f, maintenanceMessage: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-lg shadow-rose-600/20 disabled:opacity-50"
            >
              {savingSettings ? 'Saving Settings...' : 'Save Platform Settings'}
            </button>
          </div>
        </form>
      )}

      {/* MODAL: EDIT USER ACCOUNT */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveUserEdit}
            className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h4 className="text-base font-bold text-white">Edit Account: {editingUser.name}</h4>
                <p className="text-[11px] text-slate-400 font-mono">{editingUser.email}</p>
              </div>
              <button type="button" onClick={() => setEditingUser(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-slate-300 font-medium">Display Name</label>
                <input
                  type="text"
                  required
                  value={editUserForm.name}
                  onChange={e => setEditUserForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full mt-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-300 font-medium">Account Role</label>
                  <select
                    value={editUserForm.role}
                    onChange={e => setEditUserForm(f => ({ ...f, role: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="customer">Customer</option>
                    <option value="photographer">Studio / Photographer</option>
                    <option value="uploader">Camera Crew</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-300 font-medium">Account Status</label>
                  <select
                    value={editUserForm.status}
                    onChange={e => setEditUserForm(f => ({ ...f, status: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
              </div>

              {editUserForm.role === 'photographer' && (
                <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800">
                  <div>
                    <label className="text-slate-300 font-medium">Studio Name</label>
                    <input
                      type="text"
                      value={editUserForm.studioName}
                      onChange={e => setEditUserForm(f => ({ ...f, studioName: e.target.value }))}
                      className="w-full mt-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-slate-300 font-medium">Verification</label>
                    <select
                      value={editUserForm.verificationStatus}
                      onChange={e => setEditUserForm(f => ({ ...f, verificationStatus: e.target.value }))}
                      className="w-full mt-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
                    >
                      <option value="verified">Verified</option>
                      <option value="pending">Pending</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="text-slate-300 font-medium">Reset Password (Optional)</label>
                <PasswordInput
                  placeholder="Leave blank to keep unchanged"
                  value={editUserForm.newPassword}
                  onChange={e => setEditUserForm(f => ({ ...f, newPassword: e.target.value }))}
                  className="mt-1"
                  inputClassName="w-full py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-cyan-500 text-slate-950 text-xs font-bold hover:brightness-110"
              >
                Save Account
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: RESET EVENT GALLERY PASSWORD */}
      {pwdResetEvent && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleResetEventPassword}
            className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h4 className="text-base font-bold text-white">Reset Event Password</h4>
                <p className="text-[11px] text-cyan-400 font-mono">
                  {pwdResetEvent.title} ({pwdResetEvent.public_event_code})
                </p>
              </div>
              <button type="button" onClick={() => setPwdResetEvent(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="text-xs text-slate-300 font-medium">New Client Gallery Password</label>
              <PasswordInput
                placeholder="Minimum 4 characters"
                value={eventNewPassword}
                onChange={e => setEventNewPassword(e.target.value)}
                className="mt-1"
                inputClassName="w-full py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white"
                required
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPwdResetEvent(null)}
                className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-500"
              >
                Update Password
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
