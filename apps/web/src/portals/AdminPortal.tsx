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

export function AdminPortal({ token, user, onLoginSuccess, showToast }: any) {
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
    } catch (e) { }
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
            className={`pb-3 px-4 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap transition-all ${adminTab === tab.id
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
                      <span className={`px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${evt.status === 'published' ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' :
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
                      <span className={`px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${u.status === 'active' ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' : 'bg-rose-950 text-rose-300 border border-rose-800'
                        }`}>
                        {u.status || 'active'}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      {u.role !== 'admin' && (
                        <button
                          onClick={() => handleToggleUserStatus(u.id, u.status || 'active')}
                          className={`px-3 py-1 rounded-lg text-xs font-semibold ${u.status === 'suspended'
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
                      <span className={`px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${tx.status === 'paid' ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' : 'bg-amber-950 text-amber-300'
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
