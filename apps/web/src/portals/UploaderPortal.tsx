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

export function UploaderPortal({ token, user, onLoginSuccess, showToast }: any) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [assignedEvents, setAssignedEvents] = useState<any[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [selectedFolder, setSelectedFolder] = useState<string>('All');
  const [uploading, setUploading] = useState(false);
  const [filesToUpload, setFilesToUpload] = useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = useState<UploadProgressState | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const [uploadHistory, setUploadHistory] = useState<any[]>([]);
  const [uploaderTab, setUploaderTab] = useState<'upload' | 'assigned' | 'history'>('upload');

  const isUploader = Boolean(token && (user?.role === 'uploader' || user?.role === 'photographer' || user?.role === 'admin' || assignedEvents.length > 0));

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
    } catch (e) { }
  };

  const fetchHistory = async () => {
    try {
      const res = await fetch('/api/v1/uploader/history', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) setUploadHistory(await res.json());
    } catch (e) { }
  };

  useEffect(() => {
    if (token && user?.id) {
      fetchAssigned();
      fetchHistory();
    }
  }, [token, user?.id]);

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

  const handleAddFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setFilesToUpload(prev => [...prev, ...Array.from(list)]);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId || filesToUpload.length === 0) {
      showToast('Please choose an event and select media files to upload', 'error');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setUploading(true);
    setUploadProgress({
      percent: 0,
      loadedBytes: 0,
      totalBytes: filesToUpload.reduce((s, f) => s + f.size, 0),
      speedMBps: 0,
      currentFileLabel: filesToUpload[0].name,
      completedFiles: 0,
      totalFiles: filesToUpload.length,
      phase: 'preparing'
    });

    try {
      const res = await uploadMediaQueue({
        eventId: selectedEventId,
        token,
        files: filesToUpload,
        folder: selectedFolder,
        onProgress: setUploadProgress,
        signal: controller.signal
      });
      const skipNote = res.skippedCount > 0 ? ` • Skipped ${res.skippedCount} already uploaded` : '';
      if (res.failedCount > 0) {
        const errHint = res.errors?.[0] ? ` (${res.errors[0]})` : '';
        showToast(`Uploaded ${res.uploadedCount} file(s)${skipNote}; ${res.failedCount} failed${errHint}`, 'error');
      } else if (res.uploadedCount === 0 && res.skippedCount > 0) {
        showToast(`All ${res.skippedCount} file(s) are already uploaded in "${selectedFolder}"!`);
      } else {
        showToast(`Successfully uploaded ${res.uploadedCount} photos/videos into "${selectedFolder}"${skipNote}!`);
      }
      setFilesToUpload([]);
      fetchAssigned();
      fetchHistory();
    } catch (err: any) {
      showToast(err.message || 'Upload failed', 'error');
    } finally {
      setUploading(false);
      setUploadProgress(null);
      abortRef.current = null;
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
            <PasswordInput
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="mt-1"
              inputClassName="w-full py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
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
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${uploaderTab === 'upload' ? 'border-cyan-500 text-cyan-400' : 'border-transparent text-slate-400 hover:text-white'
            }`}
        >
          <UploadCloud className="w-4 h-4" /> Bulk Upload Batch
        </button>
        <button
          onClick={() => setUploaderTab('assigned')}
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${uploaderTab === 'assigned' ? 'border-cyan-500 text-cyan-400' : 'border-transparent text-slate-400 hover:text-white'
            }`}
        >
          <Camera className="w-4 h-4" /> Assigned Events ({assignedEvents.length})
        </button>
        <button
          onClick={() => setUploaderTab('history')}
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${uploaderTab === 'history' ? 'border-cyan-500 text-cyan-400' : 'border-transparent text-slate-400 hover:text-white'
            }`}
        >
          <CheckCircle2 className="w-4 h-4" /> Uploaded History Log ({uploadHistory.length})
        </button>
      </div>

      {/* TAB 1: BULK UPLOAD CONSOLE */}
      {uploaderTab === 'upload' && (
        <div className="p-6 sm:p-8 rounded-3xl bg-slate-900 border border-slate-800 space-y-6">
          {assignedEvents.length === 0 ? (
            <div className="p-8 rounded-2xl bg-slate-950 border border-slate-800 text-center space-y-2">
              <Camera className="w-10 h-10 text-slate-600 mx-auto" />
              <h4 className="text-base font-bold text-white">No Events Assigned Yet</h4>
              <p className="text-xs text-slate-400">Ask your studio owner to assign your cameraman email to an event first.</p>
            </div>
          ) : (
            <>
              <div className="grid sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="text-xs text-slate-300 font-semibold block mb-2">1. Select Target Assigned Event</label>
                  <select
                    value={selectedEventId}
                    onChange={e => setSelectedEventId(e.target.value)}
                    className="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-2xl text-sm text-white focus:outline-none focus:border-cyan-500"
                  >
                    {assignedEvents.map(evt => (
                      <option key={evt.id} value={evt.id}>
                        {evt.public_event_code} — {evt.title} ({evt.media_count} items)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs text-slate-300 font-semibold block mb-2">2. Ceremony / Folder</label>
                  <select
                    value={selectedFolder}
                    onChange={e => setSelectedFolder(e.target.value)}
                    className="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-2xl text-sm text-cyan-300 font-semibold focus:outline-none focus:border-cyan-500"
                  >
                    {['All', 'Highlights', 'Ceremony', 'Reception', 'Haldi & Mehendi', 'Pre-Wedding', 'Videos', 'Family'].map(f => (
                      <option key={f} value={f}>{f === 'All' ? 'Main / General' : f}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div
                onDragOver={e => { e.preventDefault(); setIsDragActive(true); }}
                onDragLeave={e => { e.preventDefault(); setIsDragActive(false); }}
                onDrop={e => {
                  e.preventDefault();
                  setIsDragActive(false);
                  handleAddFiles(e.dataTransfer.files);
                }}
                className={`border-2 border-dashed rounded-3xl p-10 text-center transition-all ${isDragActive ? 'border-cyan-400 bg-cyan-950/30 scale-[1.01]' : 'border-slate-700 hover:border-cyan-500/60 bg-slate-950/40'
                  }`}
              >
                <UploadCloud className={`w-14 h-14 mx-auto mb-3 ${isDragActive ? 'text-cyan-300 animate-bounce' : 'text-cyan-400'}`} />
                <h4 className="text-lg font-bold text-white">
                  {isDragActive ? 'Drop photos & videos here!' : 'Drag & drop raw photos and videos here'}
                </h4>
                <p className="text-xs text-slate-400 mt-1 mb-6 max-w-md mx-auto">
                  Supports high-res photos & up to 2GB HD/4K videos (MP4, MOV, WebM, MKV) with automatic poster & streaming prep.
                </p>
                <input
                  type="file"
                  multiple
                  accept="image/*,video/*,.mkv,.mov,.mp4,.webm,.m4v"
                  onChange={e => { handleAddFiles(e.target.files); e.target.value = ''; }}
                  className="hidden"
                  id="cameramanFilePicker"
                />
                <label
                  htmlFor="cameramanFilePicker"
                  className="px-6 py-3 rounded-xl bg-slate-800 border border-slate-600 text-xs font-bold text-white cursor-pointer hover:bg-slate-700 transition-colors shadow-md inline-block"
                >
                  Select Batch Files ({filesToUpload.length} queued)
                </label>
              </div>

              {filesToUpload.length > 0 && (
                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                      Queued ({filesToUpload.length} files • {formatFileSize(filesToUpload.reduce((s, f) => s + f.size, 0))})
                    </span>
                    {!uploading && (
                      <button type="button" onClick={() => setFilesToUpload([])} className="text-xs text-rose-400 hover:underline">
                        Clear Queue
                      </button>
                    )}
                  </div>
                  {!uploading && (
                    <div className="max-h-40 overflow-y-auto space-y-1 text-xs">
                      {filesToUpload.map((f, idx) => (
                        <div key={`${f.name}-${idx}`} className="flex justify-between items-center text-slate-300 py-1 border-b border-slate-900">
                          <span className="truncate max-w-sm flex items-center gap-2">
                            {isVideoFilename(f.name, f.type) ? <Film className="w-3.5 h-3.5 text-cyan-400 shrink-0" /> : <ImageIcon className="w-3.5 h-3.5 text-purple-400 shrink-0" />}
                            {f.name}
                          </span>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="text-slate-500 font-mono">{formatFileSize(f.size)}</span>
                            <button type="button" onClick={() => setFilesToUpload(prev => prev.filter((_, i) => i !== idx))} className="text-slate-500 hover:text-rose-400">
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {uploading && uploadProgress && (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300 truncate max-w-md">
                          {uploadProgress.phase === 'compressing' ? 'Compressing video:' : uploadProgress.phase === 'preparing' ? 'Preparing video:' : uploadProgress.phase === 'processing' ? 'Finalizing:' : 'Uploading:'} <strong className="text-white">{uploadProgress.currentFileLabel}</strong>
                        </span>
                        <div className="flex items-center gap-3 font-mono text-[11px]">
                          <span className="text-cyan-400 font-bold">{uploadProgress.percent}%</span>
                          <span className="text-slate-400">{uploadProgress.speedMBps.toFixed(1)} MB/s</span>
                          <button type="button" onClick={() => abortRef.current?.abort()} className="text-rose-400 hover:text-rose-300 font-sans font-semibold">
                            Cancel
                          </button>
                        </div>
                      </div>
                      <div className="w-full h-2.5 bg-slate-900 rounded-full overflow-hidden">
                        <div className="h-full bg-cyan-500 transition-all duration-200" style={{ width: `${uploadProgress.percent}%` }} />
                      </div>
                    </div>
                  )}
                </div>
              )}

              <button
                onClick={handleUploadSubmit}
                disabled={uploading || filesToUpload.length === 0}
                className="w-full py-3.5 rounded-2xl bg-cyan-500 text-slate-950 font-black hover:brightness-110 shadow-lg shadow-cyan-500/25 disabled:opacity-50 transition-all flex items-center justify-center gap-2 text-sm"
              >
                {uploading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" /> Uploading Batch ({uploadProgress?.percent || 0}%)...
                  </>
                ) : (
                  `Start Batch Upload (${filesToUpload.length} files)`
                )}
              </button>
            </>
          )}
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
