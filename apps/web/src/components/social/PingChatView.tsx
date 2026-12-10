import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, Camera, Check, CheckCheck, Clock, Download, Edit3, ExternalLink, EyeOff,
  FileText, Flame, Heart, Image as ImageIcon, MapPin, Mic, Navigation, Paperclip,
  Phone, RefreshCw, RotateCcw, Search, Send, Smile, Sparkles, Square, Trash2, Video, X
} from 'lucide-react';
import { PingIcon } from './SocialIcons';
import { PING_EMOJI_GROUPS, formatTimeAgo, generatePingEmojis } from './socialConstants';
import { formatDuration, formatFileSize } from '../../utils/mediaUpload';

export type ChatThreadMode = 'normal' | '24h' | 'vanish';

export interface ChatLocationPayload {
  lat: number | null;
  lng: number | null;
  label: string;
  address?: string;
  isLive?: boolean;
}

interface PingChatViewProps {
  token: string | null;
  myProfileKey: string;
  authorName: string;
  currentUser: any;
  isAdmin?: boolean;
  inboxThreads: any[];
  totalUnread: number;
  loadingInbox: boolean;
  dmSearch: string;
  pingInboxTab: 'chats' | 'people';
  profilesList: any[];
  activeChatPartnerKey: string | null;
  chatPartner: any;
  chatMessages: any[];
  loadingChat: boolean;
  chatMode: ChatThreadMode;
  chatInput: string;
  chatError?: string;
  sendingMsg: boolean;
  editingDm: { id: string; originalBody: string } | null;
  pingEmojiOpen: boolean;
  pingEmojiSeed: number;
  posts: any[];
  chatEndRef: React.RefObject<HTMLDivElement>;
  onDismissChatError?: () => void;
  onChangeDmSearch: (q: string) => void;
  onChangeInboxTab: (tab: 'chats' | 'people') => void;
  onRefreshInbox: () => void;
  onSelectPartner: (partnerKey: string) => void;
  onCloseActiveChat: () => void;
  onOpenProfile: (profileKey: string, tab?: 'posts') => void;
  onStartCall: (partner: any, type: 'audio' | 'video') => void;
  onToggleFollow: (profileKey: string, displayName: string) => void;
  onChangeChatMode: (mode: ChatThreadMode) => void;
  onClearSeenVanish: () => void;
  onChangeChatInput: React.Dispatch<React.SetStateAction<string>>;
  onSendMessage: (e: React.FormEvent, extra?: { file?: File | null; location?: ChatLocationPayload | null }) => void;
  onStartEditDm: (msg: any) => void;
  onCancelEditDm: () => void;
  onToggleDmLike: (msgId: string) => void;
  onDeleteDm: (msgId: string, scope: 'me' | 'forever') => void;
  onToggleEmojiOpen: () => void;
  onBumpEmojiSeed: () => void;
  onOpenLightboxPost: (post: any) => void;
}

export const PingChatView: React.FC<PingChatViewProps> = ({
  token,
  myProfileKey,
  authorName,
  currentUser,
  isAdmin = false,
  inboxThreads,
  totalUnread,
  loadingInbox,
  dmSearch,
  pingInboxTab,
  profilesList,
  activeChatPartnerKey,
  chatPartner,
  chatMessages,
  loadingChat,
  chatMode,
  chatInput,
  chatError,
  sendingMsg,
  editingDm,
  pingEmojiOpen,
  pingEmojiSeed,
  posts,
  chatEndRef,
  onDismissChatError,
  onChangeDmSearch,
  onChangeInboxTab,
  onRefreshInbox,
  onSelectPartner,
  onCloseActiveChat,
  onOpenProfile,
  onStartCall,
  onToggleFollow,
  onChangeChatMode,
  onClearSeenVanish,
  onChangeChatInput,
  onSendMessage,
  onStartEditDm,
  onCancelEditDm,
  onToggleDmLike,
  onDeleteDm,
  onToggleEmojiOpen,
  onBumpEmojiSeed,
  onOpenLightboxPost
}) => {
  const lastDmTapRef = useRef<{ id: string; time: number }>({ id: '', time: 0 });
  const composerInputRef = useRef<HTMLInputElement | null>(null);
  const mediaFileInputRef = useRef<HTMLInputElement | null>(null);
  const docFileInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCamInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedMsgId, setSelectedMsgId] = useState<string | null>(null);
  const [confirmForeverId, setConfirmForeverId] = useState<string | null>(null);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [stagedFile, setStagedFile] = useState<File | null>(null);
  const [stagedPreviewUrl, setStagedPreviewUrl] = useState<string>('');
  const [locationPanelOpen, setLocationPanelOpen] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [manualPlaceLabel, setManualPlaceLabel] = useState('');
  const [manualAddress, setManualAddress] = useState('');

  // Voice Note Recorder state
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [voiceRecordSec, setVoiceRecordSec] = useState(0);
  const voiceRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<BlobPart[]>([]);
  const voiceTimerRef = useRef<any>(null);
  const sendVoiceOnStopRef = useRef<boolean>(false);

  // In-Chat Camera Capture state
  const [chatCameraOpen, setChatCameraOpen] = useState(false);
  const [chatCameraFacing, setChatCameraFacing] = useState<'user' | 'environment'>('environment');
  const [chatCameraMode, setChatCameraMode] = useState<'photo' | 'video'>('photo');
  const [chatCameraRecording, setChatCameraRecording] = useState(false);
  const [chatCameraSec, setChatCameraSec] = useState(0);
  const chatCameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const chatCameraStreamRef = useRef<MediaStream | null>(null);
  const chatCamRecorderRef = useRef<MediaRecorder | null>(null);
  const chatCamChunksRef = useRef<BlobPart[]>([]);
  const chatCamTimerRef = useRef<any>(null);

  const stopVoiceResources = () => {
    if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (voiceStreamRef.current) {
      voiceStreamRef.current.getTracks().forEach(t => {
        try { t.stop(); } catch { }
      });
      voiceStreamRef.current = null;
    }
    voiceRecorderRef.current = null;
    setVoiceRecording(false);
    setVoiceRecordSec(0);
  };

  const stopChatCamera = () => {
    if (chatCamTimerRef.current) {
      clearInterval(chatCamTimerRef.current);
      chatCamTimerRef.current = null;
    }
    if (chatCamRecorderRef.current && chatCamRecorderRef.current.state !== 'inactive') {
      try { chatCamRecorderRef.current.stop(); } catch { }
    }
    if (chatCameraStreamRef.current) {
      chatCameraStreamRef.current.getTracks().forEach(t => {
        try { t.stop(); } catch { }
      });
      chatCameraStreamRef.current = null;
    }
    setChatCameraRecording(false);
    setChatCameraSec(0);
    setChatCameraOpen(false);
  };

  useEffect(() => {
    setSelectedMsgId(null);
    setConfirmForeverId(null);
    setAttachMenuOpen(false);
    setLocationPanelOpen(false);
    setStagedFile(null);
    sendVoiceOnStopRef.current = false;
    if (voiceRecorderRef.current && voiceRecorderRef.current.state !== 'inactive') {
      try { voiceRecorderRef.current.stop(); } catch { }
    }
    stopVoiceResources();
    stopChatCamera();
  }, [activeChatPartnerKey]);

  useEffect(() => {
    return () => {
      stopVoiceResources();
      stopChatCamera();
    };
  }, []);

  const startVoiceRecord = async () => {
    if (voiceRecording || sendingMsg) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setGpsError('Voice note recording requires HTTPS or localhost with microphone access.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceStreamRef.current = stream;
      voiceChunksRef.current = [];
      sendVoiceOnStopRef.current = true;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      rec.ondataavailable = ev => {
        if (ev.data && ev.data.size > 0) voiceChunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        const shouldSend = sendVoiceOnStopRef.current;
        const chunks = [...voiceChunksRef.current];
        const actualMime = rec.mimeType || mimeType || 'audio/webm';
        stopVoiceResources();
        if (shouldSend && chunks.length > 0) {
          const ext = actualMime.includes('mp4') ? 'm4a' : actualMime.includes('ogg') ? 'ogg' : 'webm';
          const blob = new Blob(chunks, { type: actualMime });
          const voiceFile = new File([blob], `voice_ping_${Date.now()}.${ext}`, { type: actualMime });
          onSendMessage({ preventDefault: () => { } } as React.FormEvent, { file: voiceFile });
        }
      };
      voiceRecorderRef.current = rec;
      rec.start(250);
      setVoiceRecording(true);
      setVoiceRecordSec(0);
      setAttachMenuOpen(false);
      setLocationPanelOpen(false);
      voiceTimerRef.current = setInterval(() => setVoiceRecordSec(s => s + 1), 1000);
    } catch {
      stopVoiceResources();
    }
  };

  const finishVoiceRecord = (shouldSend: boolean) => {
    sendVoiceOnStopRef.current = shouldSend;
    if (voiceRecorderRef.current && voiceRecorderRef.current.state !== 'inactive') {
      try {
        voiceRecorderRef.current.stop();
        return;
      } catch { }
    }
    stopVoiceResources();
  };

  const startChatCameraStream = async (facing: 'user' | 'environment', mode: 'photo' | 'video') => {
    if (!navigator.mediaDevices?.getUserMedia) {
      nativeCamInputRef.current?.click();
      return;
    }
    if (chatCameraStreamRef.current) {
      chatCameraStreamRef.current.getTracks().forEach(t => {
        try { t.stop(); } catch { }
      });
      chatCameraStreamRef.current = null;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: mode === 'video'
      });
      chatCameraStreamRef.current = stream;
      setChatCameraOpen(true);
      setAttachMenuOpen(false);
      setLocationPanelOpen(false);
      setTimeout(() => {
        if (chatCameraVideoRef.current) {
          chatCameraVideoRef.current.srcObject = stream;
          chatCameraVideoRef.current.play().catch(() => { });
        }
      }, 60);
    } catch {
      nativeCamInputRef.current?.click();
    }
  };

  const handleChatTakePhoto = () => {
    const vid = chatCameraVideoRef.current;
    if (!vid || !vid.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (chatCameraFacing === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(blob => {
      if (!blob) return;
      const file = new File([blob], `camera_ping_${Date.now()}.jpg`, { type: 'image/jpeg' });
      stopChatCamera();
      setStagedFile(file);
    }, 'image/jpeg', 0.92);
  };

  const handleChatToggleVideoRecord = () => {
    if (chatCameraRecording) {
      if (chatCamRecorderRef.current && chatCamRecorderRef.current.state !== 'inactive') {
        try { chatCamRecorderRef.current.stop(); } catch { }
      }
      return;
    }
    const stream = chatCameraStreamRef.current;
    if (!stream || typeof MediaRecorder === 'undefined') return;
    chatCamChunksRef.current = [];
    const mimeType = MediaRecorder.isTypeSupported('video/webm') ? 'video/webm' : 'video/mp4';
    const rec = new MediaRecorder(stream, { mimeType });
    rec.ondataavailable = ev => {
      if (ev.data && ev.data.size > 0) chatCamChunksRef.current.push(ev.data);
    };
    rec.onstop = () => {
      if (chatCamTimerRef.current) {
        clearInterval(chatCamTimerRef.current);
        chatCamTimerRef.current = null;
      }
      const chunks = [...chatCamChunksRef.current];
      setChatCameraRecording(false);
      setChatCameraSec(0);
      if (chunks.length > 0) {
        const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(chunks, { type: mimeType });
        const file = new File([blob], `camera_video_${Date.now()}.${ext}`, { type: mimeType });
        stopChatCamera();
        setStagedFile(file);
      }
    };
    chatCamRecorderRef.current = rec;
    rec.start(250);
    setChatCameraRecording(true);
    setChatCameraSec(0);
    chatCamTimerRef.current = setInterval(() => setChatCameraSec(s => s + 1), 1000);
  };

  useEffect(() => {
    if (!stagedFile) {
      setStagedPreviewUrl('');
      return;
    }
    if (stagedFile.type.startsWith('image/') || stagedFile.type.startsWith('video/')) {
      const url = URL.createObjectURL(stagedFile);
      setStagedPreviewUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setStagedPreviewUrl('');
  }, [stagedFile]);

  const appendTokenParam = (url?: string | null) => {
    if (!url) return '';
    if (!token || url.includes('token=')) return url;
    return `${url}${url.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`;
  };

  const handleShareCurrentGps = (isLive = false) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('GPS geolocation is not supported in this browser. Enter a place or address below.');
      return;
    }
    setGpsError('');
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingGps(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLocationPanelOpen(false);
        setAttachMenuOpen(false);
        onSendMessage(
          { preventDefault: () => { } } as React.FormEvent,
          {
            location: {
              lat,
              lng,
              label: manualPlaceLabel.trim() || (isLive ? 'Live Location' : 'Current Location'),
              address: manualAddress.trim() || `GPS ±${Math.round(pos.coords.accuracy || 15)}m`,
              isLive
            }
          }
        );
        setManualPlaceLabel('');
        setManualAddress('');
      },
      (err) => {
        setLocatingGps(false);
        setGpsError(
          err?.code === 1
            ? 'Location permission denied. Enable GPS or enter a place name below.'
            : 'Could not detect GPS location. You can enter any place/address below.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  };

  const handleSendManualLocation = (e: React.FormEvent) => {
    e.preventDefault();
    const label = manualPlaceLabel.trim();
    const addr = manualAddress.trim();
    if (!label && !addr) return;
    setLocationPanelOpen(false);
    setAttachMenuOpen(false);
    onSendMessage(e, {
      location: {
        lat: null,
        lng: null,
        label: label || addr,
        address: label ? addr : '',
        isLive: false
      }
    });
    setManualPlaceLabel('');
    setManualAddress('');
  };

  useEffect(() => {
    if (editingDm) {
      setTimeout(() => composerInputRef.current?.focus(), 40);
    }
  }, [editingDm?.id]);

  const isVanish = chatMode === 'vanish';
  const is24h = chatMode === '24h';
  const seenVanishCount = chatMessages.filter(m => m.chatMode === 'vanish' && m.read_at).length;

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 h-[calc(100dvh-140px)] min-h-[420px] md:h-[78vh] md:min-h-[540px] md:max-h-[760px]">
      {/* Ping Inbox Pane (Hidden on mobile when chat is active) */}
      <div className={`md:col-span-5 bg-slate-900/95 border border-slate-800 rounded-3xl overflow-hidden flex-col h-full ${activeChatPartnerKey ? 'hidden md:flex' : 'flex'}`}>
        <div className="px-4 py-3.5 border-b border-slate-800/90 bg-slate-950/60 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-emerald-500/20 to-cyan-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
              <PingIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2 truncate">
                <span className="truncate">{authorName || currentUser?.name || 'Ping'}</span>
                {totalUnread > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black leading-none">
                    {totalUnread}
                  </span>
                )}
              </h3>
              <p className="text-[10px] text-slate-400">Direct Pings</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRefreshInbox}
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700 transition-colors shrink-0"
            title="Refresh Pings"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingInbox ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="p-3 space-y-2.5 border-b border-slate-800/70 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={dmSearch}
              onChange={e => onChangeDmSearch(e.target.value)}
              placeholder="Search Pings or creators..."
              className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500/70"
            />
            {dmSearch && (
              <button
                type="button"
                onClick={() => onChangeDmSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {!dmSearch.trim() && (
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800/80">
              <button
                type="button"
                onClick={() => onChangeInboxTab('chats')}
                className={`py-1.5 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1.5 ${pingInboxTab === 'chats'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
                  }`}
              >
                <span>Pings</span>
                <span className="px-1.5 py-0.2 rounded-full bg-slate-900 text-[10px] text-slate-300">
                  {inboxThreads.filter(th => th.partnerKey !== myProfileKey).length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onChangeInboxTab('people')}
                className={`py-1.5 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1.5 ${pingInboxTab === 'people'
                  ? 'bg-slate-800 text-emerald-300 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
                  }`}
              >
                <span>People</span>
                <span className="px-1.5 py-0.2 rounded-full bg-slate-900 text-[10px] text-slate-300">
                  {profilesList.filter(p => !p.isOwnProfile && p.profileKey !== myProfileKey).length}
                </span>
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto dark-scroll p-2.5 space-y-1.5">
          {(dmSearch.trim() || pingInboxTab === 'chats') && (
            <>
              {inboxThreads
                .filter(th => th.partnerKey !== myProfileKey)
                .filter(th => !dmSearch.trim() || th.displayName.toLowerCase().includes(dmSearch.trim().toLowerCase()))
                .map(th => (
                  <button
                    key={th.partnerKey}
                    type="button"
                    onClick={() => onSelectPartner(th.partnerKey)}
                    className={`w-full p-2.5 rounded-2xl flex items-center justify-between gap-2.5 text-left transition-all border ${activeChatPartnerKey === th.partnerKey
                      ? 'bg-gradient-to-r from-emerald-950/60 to-slate-900 border-emerald-500/50 shadow-sm'
                      : th.unreadCount > 0
                        ? 'bg-slate-950 border-fuchsia-500/40'
                        : 'bg-slate-950/50 border-transparent hover:bg-slate-800/60 hover:border-slate-800'
                      }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative w-11 h-11 rounded-full shrink-0">
                        <div className="w-full h-full rounded-full overflow-hidden bg-slate-800 border border-slate-700/80 flex items-center justify-center text-xs font-black text-white uppercase">
                          {th.avatarUrl ? <img src={th.avatarUrl} alt={th.displayName} className="w-full h-full object-cover" /> : String(th.displayName || 'PX').slice(0, 2)}
                        </div>
                        {th.unreadCount > 0 && (
                          <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-fuchsia-500 border-2 border-slate-900" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className={`text-xs truncate ${th.unreadCount > 0 ? 'font-extrabold text-white' : 'font-bold text-slate-200'}`}>
                            {th.displayName}
                          </span>
                          {th.chatMode === 'vanish' && (
                            <span className="px-1.5 py-0.2 rounded bg-violet-500/20 text-violet-300 text-[9px] font-bold shrink-0">Vanish</span>
                          )}
                          {th.chatMode === '24h' && (
                            <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 text-[9px] font-bold shrink-0">24h</span>
                          )}
                        </div>
                        <div className={`text-[11px] truncate mt-0.5 ${th.unreadCount > 0 ? 'text-white font-semibold' : 'text-slate-400'}`}>
                          {th.lastSenderKey === myProfileKey ? 'You: ' : ''}{th.lastMessage}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span className="text-[10px] text-slate-500">{formatTimeAgo(th.lastAt)}</span>
                      {th.unreadCount > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-400 text-slate-950 text-[10px] font-black flex items-center justify-center">
                          {th.unreadCount}
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              {!dmSearch.trim() && pingInboxTab === 'chats' && inboxThreads.filter(th => th.partnerKey !== myProfileKey).length === 0 && (
                <div className="text-center py-10 px-4 space-y-2">
                  <PingIcon className="w-8 h-8 text-slate-600 mx-auto" />
                  <div className="text-xs font-bold text-slate-300">No Pings yet</div>
                  <button
                    type="button"
                    onClick={() => onChangeInboxTab('people')}
                    className="px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold hover:bg-emerald-500/25"
                  >
                    Find Someone to Ping
                  </button>
                </div>
              )}
            </>
          )}

          {(dmSearch.trim() || pingInboxTab === 'people') && (
            <div className="space-y-1.5">
              {dmSearch.trim() && (
                <div className="text-[10px] uppercase tracking-wider font-bold text-slate-500 px-1.5 pt-2">Creators &amp; Studios</div>
              )}
              {profilesList
                .filter(p => !p.isOwnProfile && p.profileKey !== myProfileKey && (!dmSearch.trim() || p.displayName.toLowerCase().includes(dmSearch.trim().toLowerCase()) || (p.username || '').toLowerCase().includes(dmSearch.trim().toLowerCase())))
                .map(p => (
                  <button
                    key={`dm_pick_${p.profileKey}`}
                    type="button"
                    onClick={() => onSelectPartner(p.profileKey)}
                    className={`w-full p-2.5 rounded-2xl flex items-center justify-between gap-2.5 text-left transition-all border ${activeChatPartnerKey === p.profileKey
                      ? 'bg-emerald-950/40 border-emerald-500/50'
                      : 'bg-slate-950/60 hover:bg-slate-800/70 border-slate-800/60'
                      }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-full overflow-hidden bg-slate-800 border border-slate-700/70 flex items-center justify-center text-[11px] font-bold text-white uppercase shrink-0">
                        {p.avatarUrl ? <img src={p.avatarUrl} alt={p.displayName} className="w-full h-full object-cover" /> : String(p.displayName || 'PX').slice(0, 2)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                          <span className="truncate">{p.displayName}</span>
                          {p.role === 'photographer' && (
                            <span className="px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-300 text-[9px] font-bold uppercase shrink-0">Studio</span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">{p.username}</div>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[11px] text-emerald-300 font-bold shrink-0 inline-flex items-center gap-1">
                      <PingIcon className="w-3 h-3" /> Ping
                    </span>
                  </button>
                ))}
            </div>
          )}
        </div>
      </div>

      {/* Ping Active Chat Thread */}
      <div
        data-keep-dark={isVanish ? 'true' : undefined}
        className={`md:col-span-7 flex-col overflow-hidden transition-colors ${activeChatPartnerKey
          ? 'fixed inset-0 z-50 h-[100dvh] w-full rounded-none border-0 md:static md:inset-auto md:z-auto md:h-full md:rounded-3xl md:border flex'
          : 'hidden md:flex md:h-full md:rounded-3xl md:border'
          } ${isVanish
            ? 'bg-gradient-to-b from-violet-950 via-slate-950 to-black border-violet-500/45 shadow-2xl shadow-violet-950/40'
            : 'bg-slate-900/95 border-slate-800'
          }`}
      >
        {!activeChatPartnerKey ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-emerald-500/20 via-cyan-500/20 to-fuchsia-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-300 shadow-lg shadow-emerald-500/10">
              <PingIcon className="w-8 h-8" />
            </div>
            <div className="text-lg font-extrabold text-white">Your Pings</div>
            <p className="text-xs text-slate-400 max-w-xs leading-relaxed">
              Select a chat or pick a creator to send private photos, Vybe reels, emoji Pings, choose Normal / 24hr / Vanish Mode, or start Voice &amp; Video calls.
            </p>
          </div>
        ) : (
          <>
            {/* Chat Partner Header */}
            <div className={`px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0 ${isVanish ? 'bg-violet-950/80 border-violet-500/35' : 'border-slate-800/90 bg-slate-950/75'}`}>
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={onCloseActiveChat}
                  className="md:hidden p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
                  title="Back to Pings"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => chatPartner && onOpenProfile(chatPartner.profileKey, 'posts')}
                  className="flex items-center gap-2.5 min-w-0 text-left group"
                >
                  <div className="relative w-10 h-10 rounded-full bg-gradient-to-tr from-emerald-500 to-cyan-500 p-[2px] shrink-0">
                    <div className="w-full h-full rounded-full overflow-hidden bg-slate-950 flex items-center justify-center text-xs font-black text-white uppercase">
                      {chatPartner?.avatarUrl ? (
                        <img src={chatPartner.avatarUrl} alt={chatPartner.displayName} className="w-full h-full object-cover" />
                      ) : (
                        String(chatPartner?.displayName || 'PX').slice(0, 2)
                      )}
                    </div>
                    <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-slate-950" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate group-hover:text-cyan-300 transition-colors">{chatPartner?.displayName || 'Conversation'}</div>
                    <div className="text-[11px] text-slate-400 font-mono truncate">{chatPartner?.username || 'Active on Pixligram'}</div>
                  </div>
                </button>
              </div>
              {chatPartner && (
                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onStartCall(chatPartner, 'audio')}
                    className="p-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-400 transition-colors"
                    title={`Voice Call ${chatPartner.displayName}`}
                    aria-label={`Voice Call ${chatPartner.displayName}`}
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartCall(chatPartner, 'video')}
                    className="p-2 rounded-xl bg-fuchsia-500/15 hover:bg-fuchsia-500/25 border border-fuchsia-500/40 text-fuchsia-400 transition-colors"
                    title={`Video Call ${chatPartner.displayName}`}
                    aria-label={`Video Call ${chatPartner.displayName}`}
                  >
                    <Video className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenProfile(chatPartner.profileKey, 'posts')}
                    className="hidden sm:inline-flex px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-[11px] font-semibold text-slate-300 hover:text-white hover:border-slate-700"
                  >
                    Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleFollow(chatPartner.profileKey, chatPartner.displayName)}
                    className={`px-3 sm:px-3.5 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all ${chatPartner.isFollowing
                      ? 'bg-slate-800 border border-slate-700 text-emerald-300 hover:border-slate-600'
                      : 'bg-cyan-500 text-slate-950 hover:brightness-110 shadow-sm shadow-cyan-500/20'
                      }`}
                  >
                    {chatPartner.isFollowing ? 'Following' : 'Follow'}
                  </button>
                </div>
              )}
            </div>

            {/* Chat Retention Mode Switcher: Normal vs 24 hr vs Vanish Mode */}
            <div className={`px-3 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0 ${isVanish
              ? 'bg-violet-950/65 border-violet-500/35'
              : is24h
                ? 'bg-amber-950/25 border-amber-500/30'
                : 'bg-slate-950/50 border-slate-800/80'
              }`}>
              <div className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-slate-950/90 border border-slate-800">
                <button
                  type="button"
                  onClick={() => onChangeChatMode('normal')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${chatMode === 'normal'
                    ? 'bg-cyan-500 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white'
                    }`}
                >
                  Normal
                </button>
                <button
                  type="button"
                  onClick={() => onChangeChatMode('24h')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-all ${chatMode === '24h'
                    ? 'bg-amber-400 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-amber-300'
                    }`}
                >
                  <Clock className="w-3 h-3" /> 24 hr
                </button>
                <button
                  type="button"
                  onClick={() => onChangeChatMode('vanish')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-all ${chatMode === 'vanish'
                    ? 'bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow'
                    : 'text-slate-300 hover:text-violet-300'
                    }`}
                >
                  <EyeOff className="w-3 h-3" /> Vanish Mode
                </button>
              </div>

              <div className="flex items-center gap-2 text-[10px]">
                {isVanish ? (
                  <>
                    <span className="text-violet-200 font-semibold">
                      👻 Seen vanish messages clear on exit
                    </span>
                    {seenVanishCount > 0 && (
                      <button
                        type="button"
                        onClick={onClearSeenVanish}
                        className="px-2 py-0.5 rounded-full bg-violet-500/30 hover:bg-violet-500/50 border border-violet-400/50 text-white font-bold"
                      >
                        Clear Seen ({seenVanishCount})
                      </button>
                    )}
                  </>
                ) : is24h ? (
                  <span className="text-amber-300 font-semibold">
                    ⏱️ New messages auto-delete after 24 hours
                  </span>
                ) : (
                  <span className="text-slate-400 font-medium">
                    Standard chat • Messages saved
                  </span>
                )}
              </div>
            </div>

            {/* Message Bubbles */}
            <div className={`flex-1 min-h-0 px-3 sm:px-4 py-3 space-y-2.5 overflow-y-auto dark-scroll ${isVanish ? 'bg-black/40' : 'bg-slate-950/30'}`}>
              {loadingChat && chatMessages.length === 0 ? (
                <div className="h-full flex items-center justify-center gap-2 text-xs text-slate-400">
                  <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" /> Loading Pings...
                </div>
              ) : chatMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-6 space-y-3">
                  <div className="w-14 h-14 rounded-full bg-gradient-to-tr from-emerald-500 to-cyan-500 p-[2px]">
                    <div className="w-full h-full rounded-full overflow-hidden bg-slate-950 flex items-center justify-center text-sm font-black text-white uppercase">
                      {chatPartner?.avatarUrl ? (
                        <img src={chatPartner.avatarUrl} alt={chatPartner.displayName} className="w-full h-full object-cover" />
                      ) : (
                        String(chatPartner?.displayName || 'PX').slice(0, 2)
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white">{chatPartner?.displayName}</div>
                    <div className="text-xs text-cyan-400 font-mono">{chatPartner?.username}</div>
                  </div>
                  <p className="text-xs text-slate-400">
                    {isVanish
                      ? 'Vanish Mode is active — seen messages vanish once you close this chat.'
                      : is24h
                        ? '24 hr Mode is active — messages sent now auto-expire in 24 hours.'
                        : 'Send a Ping or tap a quick starter below!'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1 max-w-sm">
                    {['⚡ Hey!', '📸 Loved your shots!', '🔥 Fire Vybe!', '🎉 Congrats!'].map(starter => (
                      <button
                        key={starter}
                        type="button"
                        onClick={() => onChangeChatInput(starter)}
                        className="px-3 py-1.5 rounded-full bg-slate-900 border border-slate-800 hover:border-emerald-500/50 text-xs text-slate-200 transition-colors"
                      >
                        {starter}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                chatMessages.map((msg: any, idx: number) => {
                  const isMine = msg.sender_key === myProfileKey;
                  const canManageForever = isMine || isAdmin;
                  const isSelected = selectedMsgId === msg.id;
                  const isConfirmingForever = confirmForeverId === msg.id;
                  const msgMode: ChatThreadMode = msg.chatMode || 'normal';
                  const isLastMine =
                    isMine &&
                    chatMessages
                      .slice(idx + 1)
                      .every(m => m.sender_key !== myProfileKey);
                  return (
                    <div key={msg.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'} gap-1`}>
                      <div className={`flex items-end gap-2 max-w-[88%] sm:max-w-[82%] group ${isMine ? 'flex-row-reverse' : 'flex-row'}`}>
                        {!isMine && (
                          <div className="w-6 h-6 rounded-full overflow-hidden bg-slate-800 shrink-0 flex items-center justify-center text-[9px] font-bold text-white uppercase mb-0.5">
                            {chatPartner?.avatarUrl ? (
                              <img src={chatPartner.avatarUrl} alt="" className="w-full h-full object-cover" />
                            ) : (
                              String(chatPartner?.displayName || 'PX').slice(0, 2)
                            )}
                          </div>
                        )}

                        <div
                          onClick={() => {
                            const now = Date.now();
                            if (lastDmTapRef.current.id === msg.id && now - lastDmTapRef.current.time < 300) {
                              lastDmTapRef.current = { id: '', time: 0 };
                              onToggleDmLike(msg.id);
                            } else {
                              lastDmTapRef.current = { id: msg.id, time: now };
                              setSelectedMsgId(prev => (prev === msg.id ? null : msg.id));
                              setConfirmForeverId(null);
                            }
                          }}
                          className={`relative rounded-2xl text-xs sm:text-sm overflow-hidden cursor-pointer select-none shadow-sm transition-all ${isSelected ? 'ring-2 ring-cyan-400/70' : ''} ${isMine
                            ? msgMode === 'vanish'
                              ? 'bg-gradient-to-br from-violet-600 via-fuchsia-600 to-indigo-700 text-white rounded-br-md shadow-violet-500/25 border border-violet-300/30'
                              : 'bg-gradient-to-br from-fuchsia-600 via-rose-500 to-amber-500 text-white rounded-br-md shadow-rose-500/15'
                            : msgMode === 'vanish'
                              ? 'bg-violet-950/90 border border-violet-500/40 border-dashed text-violet-100 rounded-bl-md'
                              : 'bg-slate-800/95 border border-slate-700/60 text-slate-100 rounded-bl-md'
                            }`}
                          title="Tap for Edit / Delete options • Double-tap for ❤️"
                        >
                          {msg.sharedPost && (
                            <button
                              type="button"
                              onClick={(ev) => {
                                ev.stopPropagation();
                                const full = posts.find(p => p.id === msg.sharedPost.id);
                                if (full) onOpenLightboxPost(full);
                              }}
                              className="block w-full text-left bg-black/30 border-b border-white/10"
                            >
                              {(msg.sharedPost.thumbnailUrl || msg.sharedPost.previewUrl) && (
                                <img
                                  src={msg.sharedPost.thumbnailUrl || msg.sharedPost.previewUrl}
                                  alt={msg.sharedPost.author_name}
                                  className="w-48 sm:w-56 h-36 object-cover"
                                />
                              )}
                              <div className="px-3 py-1.5">
                                <div className="text-[11px] font-bold text-white truncate">{msg.sharedPost.author_name}</div>
                                {msg.sharedPost.caption && (
                                  <div className="text-[10px] text-white/80 truncate">{msg.sharedPost.caption}</div>
                                )}
                              </div>
                            </button>
                          )}

                          {msg.attachment && (
                            <div
                              onClick={ev => ev.stopPropagation()}
                              className="border-b border-white/10 bg-black/25"
                            >
                              {msg.attachment.kind === 'image' ? (
                                <div className="relative group/att">
                                  <a
                                    href={appendTokenParam(msg.attachment.streamUrl)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="block"
                                  >
                                    <img
                                      src={msg.attachment.previewUrl || msg.attachment.thumbnailUrl || appendTokenParam(msg.attachment.streamUrl)}
                                      alt={msg.attachment.fileName}
                                      className="w-52 sm:w-64 max-h-64 object-cover"
                                    />
                                  </a>
                                  <a
                                    href={appendTokenParam(msg.attachment.downloadUrl)}
                                    download={msg.attachment.fileName}
                                    className="absolute bottom-2 right-2 p-1.5 rounded-full bg-black/75 text-white hover:bg-black shadow"
                                    title={`Download ${msg.attachment.fileName}`}
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </a>
                                </div>
                              ) : msg.attachment.kind === 'video' ? (
                                <div className="space-y-1">
                                  <video
                                    src={appendTokenParam(msg.attachment.streamUrl)}
                                    poster={msg.attachment.previewUrl || msg.attachment.thumbnailUrl || undefined}
                                    controls
                                    playsInline
                                    className="w-56 sm:w-64 max-h-64 bg-black"
                                  />
                                  <div className="px-2.5 pb-1.5 flex items-center justify-between gap-2 text-[10px]">
                                    <span className="truncate opacity-80">{msg.attachment.fileName}</span>
                                    <a
                                      href={appendTokenParam(msg.attachment.downloadUrl)}
                                      download={msg.attachment.fileName}
                                      className="inline-flex items-center gap-0.5 font-bold underline shrink-0"
                                    >
                                      <Download className="w-3 h-3" /> Save
                                    </a>
                                  </div>
                                </div>
                              ) : msg.attachment.kind === 'audio' ? (
                                <div className="p-2.5 space-y-1.5 w-56 sm:w-64">
                                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                                    <span className="truncate">{msg.attachment.fileName}</span>
                                    <a
                                      href={appendTokenParam(msg.attachment.downloadUrl)}
                                      download={msg.attachment.fileName}
                                      className="p-1 rounded bg-white/15 hover:bg-white/25 shrink-0"
                                      title="Download Audio"
                                    >
                                      <Download className="w-3 h-3" />
                                    </a>
                                  </div>
                                  <audio src={appendTokenParam(msg.attachment.streamUrl)} controls className="w-full h-8" />
                                </div>
                              ) : (
                                <a
                                  href={appendTokenParam(msg.attachment.downloadUrl)}
                                  download={msg.attachment.fileName}
                                  className="flex items-center justify-between gap-2.5 p-2.5 sm:p-3 min-w-[210px] max-w-[270px] hover:bg-black/20 transition-colors"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                                      <FileText className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                      <div className="text-xs font-bold truncate">{msg.attachment.fileName}</div>
                                      <div className="text-[10px] opacity-75 font-mono">
                                        {msg.attachment.size > 0 ? formatFileSize(msg.attachment.size) : 'Document'}
                                      </div>
                                    </div>
                                  </div>
                                  <Download className="w-4 h-4 shrink-0 opacity-90" />
                                </a>
                              )}
                            </div>
                          )}

                          {msg.location && (() => {
                            const hasCoords = msg.location.lat !== null && msg.location.lng !== null;
                            const mapsQuery = hasCoords
                              ? `${msg.location.lat},${msg.location.lng}`
                              : [msg.location.label, msg.location.address].filter(Boolean).join(', ');
                            const mapsHref = `https://www.google.com/maps?q=${encodeURIComponent(mapsQuery)}`;
                            return (
                              <a
                                href={mapsHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={ev => ev.stopPropagation()}
                                className="block w-56 sm:w-64 bg-slate-950/75 border-b border-white/10 hover:brightness-110 transition-all"
                              >
                                <div
                                  className="relative h-24 bg-gradient-to-br from-emerald-900/80 via-teal-900/70 to-cyan-950/90 flex items-center justify-center overflow-hidden"
                                  style={{
                                    backgroundImage:
                                      'linear-gradient(to right, rgba(255,255,255,0.07) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.07) 1px, transparent 1px)',
                                    backgroundSize: '20px 20px'
                                  }}
                                >
                                  <div className="w-9 h-9 rounded-full bg-rose-500/25 border border-rose-400/50 flex items-center justify-center animate-pulse">
                                    <MapPin className="w-5 h-5 text-rose-400 fill-rose-500/30" />
                                  </div>
                                  {msg.location.isLive && (
                                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[9px] font-black uppercase tracking-wider">
                                      ● Live
                                    </span>
                                  )}
                                  <span className="absolute bottom-1.5 right-2 px-2 py-0.5 rounded-full bg-black/75 text-white text-[9px] font-bold inline-flex items-center gap-1">
                                    Maps <ExternalLink className="w-2.5 h-2.5" />
                                  </span>
                                </div>
                                <div className="px-3 py-2 space-y-0.5">
                                  <div className="text-xs font-extrabold text-white truncate flex items-center gap-1">
                                    <MapPin className="w-3 h-3 text-rose-400 shrink-0" />
                                    <span className="truncate">{msg.location.label || 'Shared Location'}</span>
                                  </div>
                                  {msg.location.address && (
                                    <div className="text-[10px] text-slate-300 truncate">{msg.location.address}</div>
                                  )}
                                  {hasCoords && (
                                    <div className="text-[9px] font-mono text-emerald-300">
                                      {Number(msg.location.lat).toFixed(5)}, {Number(msg.location.lng).toFixed(5)}
                                    </div>
                                  )}
                                </div>
                              </a>
                            );
                          })()}

                          {(msg.body || msg.isEdited || msg.edited_at || msgMode !== 'normal') && (
                            <div className="px-3.5 py-2 break-words leading-relaxed">
                              {msg.body && <span className="whitespace-pre-wrap">{msg.body}</span>}
                              {(msg.isEdited || msg.edited_at || msgMode !== 'normal') && (
                                <div className={`flex items-center gap-1.5 ${msg.body ? 'mt-1' : ''} text-[9px] opacity-80 font-semibold`}>
                                  {(msg.isEdited || msg.edited_at) && <span>(edited)</span>}
                                  {msgMode === 'vanish' && (
                                    <span className="inline-flex items-center gap-0.5">
                                      <EyeOff className="w-2.5 h-2.5" /> Vanish
                                    </span>
                                  )}
                                  {msgMode === '24h' && (
                                    <span className="inline-flex items-center gap-0.5">
                                      <Clock className="w-2.5 h-2.5" /> 24h
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Quick Hover / Tap Timestamp + Heart */}
                        <div className={`flex items-center gap-1 transition-opacity shrink-0 ${isSelected ? 'opacity-100' : 'opacity-70 sm:opacity-0 sm:group-hover:opacity-100'} ${isMine ? 'flex-row-reverse' : 'flex-row'}`}>
                          <span className="text-[9px] text-slate-400 px-1 whitespace-nowrap">
                            {formatTimeAgo(msg.created_at)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onToggleDmLike(msg.id)}
                            className="p-1 text-slate-400 hover:text-rose-400"
                            title="React with Heart"
                          >
                            <Heart className={`w-3.5 h-3.5 ${msg.liked ? 'fill-rose-500 text-rose-500' : ''}`} />
                          </button>
                        </div>
                      </div>

                      {/* Message Actions Bar (Shown on bubble tap or active edit/confirm) */}
                      {(isSelected || isConfirmingForever) && (
                        <div
                          className={`flex flex-wrap items-center gap-1.5 px-2 py-1 rounded-xl bg-slate-950/90 border border-slate-800 shadow-lg text-[10px] font-bold ${isMine ? 'mr-1' : 'ml-8'}`}
                        >
                          <button
                            type="button"
                            onClick={() => onToggleDmLike(msg.id)}
                            className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-rose-300 inline-flex items-center gap-1"
                          >
                            <Heart className={`w-3 h-3 ${msg.liked ? 'fill-rose-500 text-rose-500' : ''}`} />
                            {msg.liked ? 'Liked' : 'Like'}
                          </button>

                          {isMine && !msg.shared_post_id && (
                            <button
                              type="button"
                              onClick={() => {
                                onStartEditDm(msg);
                                setSelectedMsgId(null);
                              }}
                              className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-cyan-300 inline-flex items-center gap-1"
                            >
                              <Edit3 className="w-3 h-3" /> Edit
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              onDeleteDm(msg.id, 'me');
                              setSelectedMsgId(null);
                            }}
                            className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-300 inline-flex items-center gap-1"
                            title="Remove only from your view"
                          >
                            <Trash2 className="w-3 h-3" /> Delete (Me)
                          </button>

                          {canManageForever && !isConfirmingForever && (
                            <button
                              type="button"
                              onClick={() => setConfirmForeverId(msg.id)}
                              className="px-2 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-500/40 text-rose-300 inline-flex items-center gap-1"
                              title="Permanently delete for both users"
                            >
                              <Flame className="w-3 h-3" /> Delete Forever
                            </button>
                          )}

                          {canManageForever && isConfirmingForever && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteDm(msg.id, 'forever');
                                  setConfirmForeverId(null);
                                  setSelectedMsgId(null);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-black inline-flex items-center gap-1"
                              >
                                Confirm Forever
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmForeverId(null)}
                                className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 hover:text-white"
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {msg.liked && (
                        <span className="px-1.5 py-0.5 -mt-0.5 rounded-full bg-slate-950 border border-slate-800 text-[10px] shadow">
                          ❤️
                        </span>
                      )}

                      {isLastMine && (
                        <span className="text-[10px] text-slate-400 inline-flex items-center gap-1 pr-1">
                          {msg.read_at ? (
                            <><CheckCheck className="w-3 h-3 text-cyan-400" /> Seen</>
                          ) : (
                            <><Check className="w-3 h-3" /> Sent</>
                          )}
                        </span>
                      )}
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Smart Ping Emoji Generator + Composer */}
            <div className={`border-t px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-3 space-y-2 shrink-0 ${isVanish ? 'bg-violet-950/75 border-violet-500/35' : 'border-slate-800/90 bg-slate-950/90'}`}>
              {chatError && (
                <div className="px-3 py-1.5 rounded-xl bg-rose-500/20 border border-rose-500/45 flex items-center justify-between gap-2 text-[11px] text-rose-200 font-semibold">
                  <span className="truncate">{chatError}</span>
                  {onDismissChatError && (
                    <button type="button" onClick={onDismissChatError} className="text-rose-200 hover:text-white shrink-0">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
              {editingDm && (
                <div className="px-3 py-1.5 rounded-xl bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5 min-w-0 text-cyan-200 font-semibold">
                    <Edit3 className="w-3.5 h-3.5 shrink-0 text-cyan-400" />
                    <span className="truncate">Editing message: "{editingDm.originalBody}"</span>
                  </div>
                  <button
                    type="button"
                    onClick={onCancelEditDm}
                    className="text-slate-300 hover:text-white font-bold shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {pingEmojiOpen && (
                <div className="p-2.5 rounded-2xl bg-slate-900/95 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                      {generatePingEmojis(chatInput, pingEmojiSeed).map((em, eIdx) => (
                        <button
                          key={`${em}_${eIdx}`}
                          type="button"
                          onClick={() => onChangeChatInput(prev => `${prev}${em}`)}
                          className="w-7 h-7 rounded-lg bg-slate-950 border border-slate-800 hover:border-emerald-500/50 flex items-center justify-center text-sm"
                          title="Insert quick emoji"
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          const generated = generatePingEmojis(chatInput, pingEmojiSeed + 1);
                          onBumpEmojiSeed();
                          onChangeChatInput(prev => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${generated[0]}${generated[1]}`);
                        }}
                        className="px-2 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 text-[10px] font-bold inline-flex items-center gap-1"
                      >
                        <Sparkles className="w-3 h-3" /> Gen Emoji
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const combo = generatePingEmojis(chatInput, pingEmojiSeed + 2).slice(0, 3).join('');
                          onBumpEmojiSeed();
                          onChangeChatInput(prev => `${prev}${combo}`);
                        }}
                        className="text-[10px] font-bold text-cyan-400 hover:text-cyan-300"
                      >
                        ⚡ Auto
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1.5 max-h-32 overflow-y-auto dark-scroll pr-1">
                    {PING_EMOJI_GROUPS.map(grp => (
                      <div key={grp.label} className="space-y-1">
                        <div className="text-[9px] font-semibold text-slate-500 uppercase">{grp.label}</div>
                        <div className="flex flex-wrap gap-1">
                          {grp.emojis.map(em => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => onChangeChatInput(prev => `${prev}${em}`)}
                              className="w-7 h-7 rounded-lg bg-slate-950/80 hover:bg-slate-800 flex items-center justify-center text-sm transition-transform hover:scale-110"
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <input
                ref={nativeCamInputRef}
                type="file"
                accept="image/*,video/*"
                capture="environment"
                className="hidden"
                onChange={e => {
                  const f = e.target.files?.[0] || null;
                  e.target.value = '';
                  if (f) {
                    setStagedFile(f);
                    setAttachMenuOpen(false);
                    setLocationPanelOpen(false);
                  }
                }}
              />

              <input
                ref={mediaFileInputRef}
                type="file"
                accept="image/*,video/*"
                className="hidden"
                onChange={e => {
                  const f = e.target.files?.[0] || null;
                  e.target.value = '';
                  if (f) {
                    setStagedFile(f);
                    setAttachMenuOpen(false);
                    setLocationPanelOpen(false);
                  }
                }}
              />
              <input
                ref={docFileInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.txt,.csv,.mp3,.m4a,.wav,*/*"
                className="hidden"
                onChange={e => {
                  const f = e.target.files?.[0] || null;
                  e.target.value = '';
                  if (f) {
                    setStagedFile(f);
                    setAttachMenuOpen(false);
                    setLocationPanelOpen(false);
                  }
                }}
              />

              {attachMenuOpen && (
                <div className="grid grid-cols-3 gap-2 p-2.5 rounded-2xl bg-slate-900 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => mediaFileInputRef.current?.click()}
                    className="p-2.5 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-slate-800 flex flex-col items-center gap-1 text-[11px] font-bold text-cyan-300 transition-colors"
                  >
                    <ImageIcon className="w-4 h-4" />
                    <span>Photo / Video</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => docFileInputRef.current?.click()}
                    className="p-2.5 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-slate-800 flex flex-col items-center gap-1 text-[11px] font-bold text-indigo-300 transition-colors"
                  >
                    <FileText className="w-4 h-4" />
                    <span>Document / File</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLocationPanelOpen(true);
                      setAttachMenuOpen(false);
                    }}
                    className="p-2.5 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-slate-800 flex flex-col items-center gap-1 text-[11px] font-bold text-emerald-300 transition-colors"
                  >
                    <MapPin className="w-4 h-4" />
                    <span>Location</span>
                  </button>
                </div>
              )}

              {locationPanelOpen && (
                <div className="p-3 rounded-2xl bg-slate-900 border border-emerald-500/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-emerald-300 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" /> Share Location (WhatsApp-style)
                    </span>
                    <button
                      type="button"
                      onClick={() => { setLocationPanelOpen(false); setGpsError(''); }}
                      className="text-slate-400 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={locatingGps || sendingMsg}
                      onClick={() => handleShareCurrentGps(false)}
                      className="py-2 px-3 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs hover:brightness-110 inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <Navigation className={`w-3.5 h-3.5 ${locatingGps ? 'animate-spin' : ''}`} />
                      {locatingGps ? 'Detecting GPS...' : 'Send Current Location'}
                    </button>
                    <button
                      type="button"
                      disabled={locatingGps || sendingMsg}
                      onClick={() => handleShareCurrentGps(true)}
                      className="py-2 px-3 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold text-xs hover:bg-emerald-500/30 inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      ● Share Live Location
                    </button>
                  </div>
                  {gpsError && (
                    <div className="text-[11px] text-amber-300 font-medium">{gpsError}</div>
                  )}
                  <form onSubmit={handleSendManualLocation} className="grid grid-cols-1 sm:grid-cols-5 gap-1.5 pt-1 border-t border-slate-800">
                    <input
                      type="text"
                      value={manualPlaceLabel}
                      onChange={e => setManualPlaceLabel(e.target.value)}
                      placeholder="Venue / Place name (e.g. Studio / Hall)"
                      className="sm:col-span-2 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-emerald-500"
                    />
                    <input
                      type="text"
                      value={manualAddress}
                      onChange={e => setManualAddress(e.target.value)}
                      placeholder="Area / City / Landmark"
                      className="sm:col-span-2 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="submit"
                      disabled={(!manualPlaceLabel.trim() && !manualAddress.trim()) || sendingMsg}
                      className="py-1.5 px-3 rounded-xl bg-cyan-500 text-slate-950 font-extrabold text-xs disabled:opacity-40"
                    >
                      Pin Place
                    </button>
                  </form>
                </div>
              )}

              {stagedFile && (
                <div className="px-3 py-2 rounded-2xl bg-slate-900 border border-cyan-500/40 flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {stagedPreviewUrl && stagedFile.type.startsWith('image/') ? (
                      <img src={stagedPreviewUrl} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0 border border-white/15" />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center text-cyan-300 shrink-0">
                        <FileText className="w-4 h-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{stagedFile.name}</div>
                      <div className="text-[10px] text-slate-400 font-mono">{formatFileSize(stagedFile.size)}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStagedFile(null)}
                    className="p-1.5 rounded-full bg-slate-800 text-slate-300 hover:text-white shrink-0"
                    title="Remove file"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {voiceRecording ? (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-full bg-rose-950/80 border border-rose-500/50">
                  <div className="flex items-center gap-2 text-xs font-bold text-rose-200">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
                    <span>Recording Voice {formatDuration(voiceRecordSec) || `0:${String(voiceRecordSec).padStart(2, '0')}`}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => finishVoiceRecord(false)}
                      className="px-2.5 py-1 rounded-full bg-slate-900 border border-slate-700 text-slate-300 hover:text-white text-xs font-bold inline-flex items-center gap-1"
                      title="Cancel Voice Note"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-400" /> Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => finishVoiceRecord(true)}
                      className="px-3 py-1 rounded-full bg-emerald-500 text-slate-950 text-xs font-black inline-flex items-center gap-1 shadow"
                      title="Send Voice Note"
                    >
                      <Send className="w-3.5 h-3.5" /> Send
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={e => {
                    const fileToSend = stagedFile;
                    onSendMessage(e, { file: fileToSend });
                    if (fileToSend) setStagedFile(null);
                  }}
                  className="flex items-center gap-1.5 sm:gap-2"
                >
                  <div
                    className={`flex-1 flex items-center gap-1 px-2 py-1 rounded-full border min-w-0 ${isVanish
                      ? 'bg-slate-950/90 border-violet-500/50 focus-within:border-violet-400'
                      : 'bg-slate-900 border-slate-700/90 focus-within:border-emerald-500'
                      }`}
                  >
                    <button
                      type="button"
                      onClick={onToggleEmojiOpen}
                      className={`p-1.5 rounded-full transition-colors shrink-0 ${pingEmojiOpen
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'text-slate-300 hover:text-white'
                        }`}
                      title="Emoji"
                      aria-label="Emoji"
                    >
                      <Smile className="w-4 h-4" />
                    </button>

                    <input
                      ref={composerInputRef}
                      type="text"
                      value={chatInput}
                      onChange={e => onChangeChatInput(e.target.value)}
                      placeholder={
                        editingDm
                          ? 'Edit your message...'
                          : stagedFile
                            ? 'Add a caption...'
                            : isVanish
                              ? `Vanish message...`
                              : is24h
                                ? `24h message...`
                                : `Message ${chatPartner?.displayName || ''}...`
                      }
                      className="flex-1 min-w-0 py-1.5 px-1 bg-transparent text-xs sm:text-sm text-white placeholder-slate-400 focus:outline-none"
                    />

                    {!editingDm && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setAttachMenuOpen(v => !v);
                            setLocationPanelOpen(false);
                          }}
                          className={`p-1.5 rounded-full transition-colors shrink-0 ${attachMenuOpen || locationPanelOpen || stagedFile
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'text-slate-300 hover:text-white'
                            }`}
                          title="Attach file or location"
                          aria-label="Attach file or location"
                        >
                          <Paperclip className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => startChatCameraStream(chatCameraFacing, chatCameraMode)}
                          className="p-1.5 rounded-full text-slate-300 hover:text-cyan-300 transition-colors shrink-0"
                          title="Camera"
                          aria-label="Open Camera"
                        >
                          <Camera className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>

                  {chatInput.trim().length > 0 || stagedFile || editingDm ? (
                    <button
                      type="submit"
                      disabled={sendingMsg}
                      className={`p-2.5 sm:px-4 sm:py-2.5 rounded-full font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition-all shrink-0 ${editingDm
                        ? 'bg-cyan-400 text-slate-950 hover:brightness-110 shadow-lg'
                        : isVanish
                          ? 'bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white hover:brightness-110 shadow-lg shadow-violet-500/25'
                          : is24h
                            ? 'bg-amber-400 text-slate-950 hover:brightness-110 shadow-lg shadow-amber-500/25'
                            : 'bg-gradient-to-r from-emerald-400 via-cyan-400 to-teal-300 text-slate-950 hover:brightness-110 shadow-lg shadow-emerald-500/25'
                        }`}
                      title={editingDm ? 'Save' : 'Send'}
                      aria-label={editingDm ? 'Save' : 'Send'}
                    >
                      {editingDm ? (
                        <>
                          <Check className="w-4 h-4" />
                          <span className="hidden sm:inline">{sendingMsg ? '...' : 'Save'}</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          <span className="hidden sm:inline">{sendingMsg ? '...' : isVanish ? 'Vanish' : is24h ? '24h' : 'Send'}</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={startVoiceRecord}
                      className="p-2.5 rounded-full bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 hover:brightness-110 shadow-lg shadow-emerald-500/25 transition-all shrink-0 flex items-center justify-center"
                      title="Record Voice Note"
                      aria-label="Record Voice Note"
                    >
                      <Mic className="w-4 h-4" />
                    </button>
                  )}
                </form>
              )}
            </div>
          </>
        )}
      </div>

      {/* In-Chat Live Camera Capture Modal */}
      {chatCameraOpen && (
        <div data-keep-dark="true" className="fixed inset-0 z-[70] bg-black flex flex-col justify-between">
          <div className="px-4 py-3 bg-gradient-to-b from-black/85 to-transparent flex items-center justify-between gap-2 z-20">
            <button
              type="button"
              onClick={stopChatCamera}
              className="p-2 rounded-full bg-black/60 border border-white/20 text-white hover:bg-black"
              title="Close Camera"
            >
              <X className="w-5 h-5" />
            </button>
            {chatCameraRecording && (
              <span className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-xs font-mono font-bold inline-flex items-center gap-1.5 animate-pulse">
                <span className="w-2 h-2 rounded-full bg-white" />
                {formatDuration(chatCameraSec) || `0:${String(chatCameraSec).padStart(2, '0')}`}
              </span>
            )}
            <button
              type="button"
              disabled={chatCameraRecording}
              onClick={() => {
                const nextFacing = chatCameraFacing === 'user' ? 'environment' : 'user';
                setChatCameraFacing(nextFacing);
                startChatCameraStream(nextFacing, chatCameraMode);
              }}
              className="p-2 rounded-full bg-black/60 border border-white/20 text-white hover:bg-black disabled:opacity-40"
              title="Flip Camera"
            >
              <RotateCcw className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 min-h-0 flex items-center justify-center relative overflow-hidden bg-black">
            <video
              ref={chatCameraVideoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-contain ${chatCameraFacing === 'user' ? '-scale-x-100' : ''}`}
            />
          </div>

          <div className="px-4 py-5 bg-gradient-to-t from-black/90 via-black/60 to-transparent flex flex-col items-center gap-3 z-20">
            <div className="flex items-center gap-1 p-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs">
              <button
                type="button"
                disabled={chatCameraRecording}
                onClick={() => {
                  setChatCameraMode('photo');
                  startChatCameraStream(chatCameraFacing, 'photo');
                }}
                className={`px-3.5 py-1 rounded-full font-bold transition-all ${chatCameraMode === 'photo' ? 'bg-white text-slate-950' : 'text-white/80 hover:text-white'}`}
              >
                Photo
              </button>
              <button
                type="button"
                disabled={chatCameraRecording}
                onClick={() => {
                  setChatCameraMode('video');
                  startChatCameraStream(chatCameraFacing, 'video');
                }}
                className={`px-3.5 py-1 rounded-full font-bold transition-all ${chatCameraMode === 'video' ? 'bg-amber-400 text-slate-950' : 'text-white/80 hover:text-white'}`}
              >
                Video
              </button>
            </div>

            {chatCameraMode === 'photo' ? (
              <button
                type="button"
                onClick={handleChatTakePhoto}
                className="w-16 h-16 rounded-full border-4 border-white p-1 flex items-center justify-center active:scale-95 transition-transform shadow-2xl"
                title="Take Photo"
              >
                <span className="w-full h-full rounded-full bg-white" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleChatToggleVideoRecord}
                className={`w-16 h-16 rounded-full border-4 p-1 flex items-center justify-center active:scale-95 transition-all shadow-2xl ${chatCameraRecording ? 'border-rose-500' : 'border-white'}`}
                title={chatCameraRecording ? 'Stop Recording' : 'Record Video'}
              >
                {chatCameraRecording ? (
                  <Square className="w-6 h-6 text-rose-500 fill-rose-500" />
                ) : (
                  <span className="w-full h-full rounded-full bg-rose-500" />
                )}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
