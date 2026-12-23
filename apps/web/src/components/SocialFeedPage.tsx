import React, { useEffect, useRef, useState } from 'react';
import {
  Heart, MessageCircle, Share2, Download, PlusSquare, Camera,
  MapPin, Trash2, Send, Sparkles, X, UploadCloud, RefreshCw,
  Maximize2, Hash, UserPlus, UserCheck, Users, User, Edit3,
  ArrowLeft, Grid, Film, Check, CheckCheck, Search,
  Volume2, VolumeX, Play, ChevronUp, ChevronDown, Menu, QrCode, LogOut, ShieldCheck,
  Bookmark, Repeat2, Type, AtSign, Music, ScanLine, Pin, ChevronLeft, ChevronRight, RotateCcw, SlidersHorizontal, MoreHorizontal, Sun, Moon, Lock, KeyRound, Building2,
  Phone, PhoneOff, PhoneIncoming, Video, VideoOff, Mic, MicOff, Shirt, Flame, Wallet, IndianRupee, Star, ExternalLink, ShoppingBag, Layers, LayoutGrid
} from 'lucide-react';
import {
  compressImageForUpload,
  compressVideoForUpload,
  extractVideoMetadataAndPoster,
  formatDuration,
  formatFileSize,
  getVybeVideoBudget,
  isRemoteVercelHost,
  isVideoFilename,
  stageSocialPhoto,
  uploadSocialChunkedFile
} from '../utils/mediaUpload';
import { downloadMediaFile } from '../utils/mediaDownload';

import {
  PingIcon, VybeIcon, PixligramEmblem, PixligramWordmark, FusionIcon
} from './social/SocialIcons';
export { PingIcon, VybeIcon, PixligramEmblem, PixligramWordmark, FusionIcon } from './social/SocialIcons';
import {
  StoryLookId, StoryFontId, StoryTextBgId, StoryTextPosId,
  StoryMentionTag, StoryMetaData,
  STORY_LOOK_FILTERS, STORY_FONTS, STORY_TEXT_COLORS, STORY_MOOD_PRESETS,
  ComposerEffectId, ComposerStickerItem,
  BUILTIN_MUSIC_TRACKS, COMPOSER_EFFECTS, STICKER_BADGE_PRESETS, STICKER_EMOJI_PRESETS,
  ProfileGridLayoutId, PROFILE_LAYOUT_PRESETS, ProfileThemeId, PROFILE_PAGE_THEMES,
  getProfileGridContainerClass, getProfileTileClass, getStoryLookCss,
  PING_EMOJI_GROUPS, generatePingEmojis, getOrCreateLocalKey, formatTimeAgo
} from './social/socialConstants';
import { VisualEffectsAndStickersLayer, StoryOverlayLayer } from './social/VisualOverlays';
import { SocialFeedSkeleton, LazyLoadSentinel } from './SkeletonLoaders';

function readSocialCache<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(fallback) ? (Array.isArray(parsed) ? (parsed as unknown as T) : fallback) : (parsed as T);
  } catch {
    return fallback;
  }
}

function writeSocialCache(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { }
}
import { ExploreView } from './social/ExploreView';
import { NotificationsView } from './social/NotificationsView';
import { PingCallOverlay } from './social/PingCallOverlay';
import { FitCheckModals } from './social/FitCheckModals';
import { CameraStudioModal } from './social/CameraStudioModal';
import { PostDetailModal } from './social/PostDetailModal';
import { MomentViewerModal } from './social/MomentViewerModal';
import { SocialSheetsModal } from './social/SocialSheetsModal';
import { PingChatView, ChatThreadMode, ChatLocationPayload } from './social/PingChatView';
import { VybeReelsPlayer } from './social/VybeReelsPlayer';

interface SocialFeedPageProps {
  token: string | null;
  currentUser: any;
  showToast: (msg: string, type?: 'success' | 'error') => void;
  initialPostId?: string;
  initialProfileKey?: string;
  viewSignal?: { view: 'feed' | 'profile' | 'messages' | 'compose' | 'notifications' | 'search' | 'vybe' | 'settings' | 'qr'; targetProfileKey?: string; nonce: number };
  onProfileOpenChange?: (isOpen: boolean) => void;
  onChatOpenChange?: (isOpen: boolean) => void;
  onProfileMetaChange?: (meta: { profileKey?: string; username: string; displayName?: string; role?: string } | null) => void;
  onScopeChange?: (scope: 'all' | 'following' | 'fitcheck' | 'clips' | 'people' | 'notifications' | 'messages' | 'profile') => void;
  onUnreadChange?: (count: number) => void;
  onNotifUnreadChange?: (count: number) => void;
  onOpenScanner?: () => void;
  onNavigateTab?: (tab: 'home' | 'customer' | 'photographer' | 'guest') => void;
  onOpenLogin?: () => void;
  onLogout?: () => void;
  onUserUpdated?: (patch: { name?: string; username?: string }) => void;
  onOpenCustomerEvent?: (evt: any) => void;
  appTheme?: 'midnight' | 'light';
  onToggleTheme?: (mode?: 'midnight' | 'light') => void;
}


const ViewportFeedVideo: React.FC<{
  src: string;
  poster?: string;
  className?: string;
  style?: React.CSSProperties;
}> = ({ src, poster, className, style }) => {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting && entry.intersectionRatio >= 0.45) {
          el.play().catch(() => { });
        } else if (!el.paused) {
          el.pause();
        }
      },
      { threshold: [0.15, 0.45] }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [src, retryCount]);

  const effectiveSrc = retryCount > 0 ? `${src}${src.includes('?') ? '&' : '?'}r=${retryCount}` : src;
  return (
    <video
      ref={ref}
      src={effectiveSrc}
      poster={poster}
      loop
      muted
      playsInline
      preload="metadata"
      onError={() => {
        if (retryCount < 2) {
          setTimeout(() => setRetryCount(c => c + 1), retryCount === 0 ? 400 : 1000);
        }
      }}
      style={style}
      className={className}
    />
  );
};

export const SocialFeedPage: React.FC<SocialFeedPageProps> = ({
  token,
  currentUser,
  showToast,
  initialPostId = '',
  initialProfileKey = '',
  viewSignal,
  onProfileOpenChange,
  onChatOpenChange,
  onProfileMetaChange,
  onScopeChange,
  onUnreadChange,
  onNotifUnreadChange,
  onOpenScanner,
  onNavigateTab,
  onOpenLogin,
  onLogout,
  onUserUpdated,
  onOpenCustomerEvent,
  appTheme = 'midnight',
  onToggleTheme
}) => {
  const initialCacheScope = currentUser?.id || 'anon';
  const [posts, setPosts] = useState<any[]>(() =>
    readSocialCache<any[]>(`pixligram_feed_posts_v1_${initialCacheScope}`, [])
  );
  const [loading, setLoading] = useState<boolean>(
    () => readSocialCache<any[]>(`pixligram_feed_posts_v1_${initialCacheScope}`, []).length === 0
  );
  const [visibleFeedCount, setVisibleFeedCount] = useState(10);
  const [searchQuery, setSearchQuery] = useState('');
  const [lightboxPost, setLightboxPost] = useState<any>(null);
  const [modalMediaIndex, setModalMediaIndex] = useState<number>(0);
  const [modalCollageView, setModalCollageView] = useState<boolean>(false);
  const [feedSlideMap, setFeedSlideMap] = useState<Record<string, number>>({});
  const [modalCommentText, setModalCommentText] = useState('');
  const [modalReplyTarget, setModalReplyTarget] = useState<{ commentId: string; authorName: string } | null>(null);
  const modalCommentInputRef = useRef<HTMLInputElement | null>(null);
  const tapTimeoutRef = useRef<any>(null);

  // Composer modal state (supports single or multi-picture collage up to 10 items)
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerFiles, setComposerFiles] = useState<File[]>([]);
  const [composerPreviewUrls, setComposerPreviewUrls] = useState<string[]>([]);
  const [composerActiveIndex, setComposerActiveIndex] = useState<number>(0);
  const [composerCollageLayout, setComposerCollageLayout] = useState<'grid' | 'hero' | 'split' | 'carousel'>('grid');
  const [selectedAudioSource, setSelectedAudioSource] = useState<{
    postId?: string;
    musicTrackId?: string;
    title: string;
    authorName: string;
    streamUrl: string;
    coverUrl?: string | null;
  } | null>(null);
  const [composerAudioMode, setComposerAudioMode] = useState<'replace' | 'mix'>('replace');
  const [composerAudioPickerOpen, setComposerAudioPickerOpen] = useState(false);
  const [composerAudioPlaying, setComposerAudioPlaying] = useState(false);
  const composerAudioRef = useRef<HTMLAudioElement | null>(null);
  const [playingPostAudioId, setPlayingPostAudioId] = useState<string | null>(null);
  const feedAudioRef = useRef<HTMLAudioElement | null>(null);
  const [composerEffect, setComposerEffect] = useState<ComposerEffectId>('none');
  const [composerStickers, setComposerStickers] = useState<ComposerStickerItem[]>([]);
  const [composerStickerInput, setComposerStickerInput] = useState('');
  const [composerStickerPos, setComposerStickerPos] = useState<'top' | 'center' | 'bottom'>('bottom');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraCaptureMode, setCameraCaptureMode] = useState<'photo' | 'video'>('photo');
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('environment');
  const [cameraRecording, setCameraRecording] = useState(false);
  const [cameraRecordSec, setCameraRecordSec] = useState(0);
  const [cameraAppendMode, setCameraAppendMode] = useState(false);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const cameraTimerRef = useRef<any>(null);
  const nativeCamPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCamVideoInputRef = useRef<HTMLInputElement | null>(null);
  const composerFile = composerFiles[composerActiveIndex] || composerFiles[0] || null;
  const composerPreviewUrl = composerPreviewUrls[composerActiveIndex] || composerPreviewUrls[0] || '';
  const [authorName, setAuthorName] = useState<string>(
    () => currentUser?.name || localStorage.getItem('pixlix_social_name') || ''
  );
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [eventTag, setEventTag] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploadStatusText, setUploadStatusText] = useState('');
  const [uploadJobMeta, setUploadJobMeta] = useState<{ thumbUrl: string | null; isVideo: boolean; label: string; mode: string } | null>(null);
  const [composerError, setComposerError] = useState('');
  const [isDraggingComposer, setIsDraggingComposer] = useState(false);
  const [composerAspect, setComposerAspect] = useState<'auto' | '1:1' | '4:5' | '9:16' | '16:9'>('auto');
  const [composerLook, setComposerLook] = useState<StoryLookId>('natural');
  const [composerFilterToast, setComposerFilterToast] = useState('');
  const filterToastTimerRef = useRef<any>(null);
  const composerSwipeStartX = useRef<number | null>(null);
  const [mobileComposerTool, setMobileComposerTool] = useState<'none' | 'filters' | 'effects' | 'music' | 'stickers' | 'fusion' | 'text' | 'frame' | 'details'>('none');
  const [storyText, setStoryText] = useState('');
  const [storyFont, setStoryFont] = useState<StoryFontId>('classic');
  const [storyColor, setStoryColor] = useState<string>('#ffffff');
  const [storyTextBg, setStoryTextBg] = useState<StoryTextBgId>('pill');
  const [storyTextPos, setStoryTextPos] = useState<StoryTextPosId>('center');
  const [storyMentions, setStoryMentions] = useState<StoryMentionTag[]>([]);
  const [storyMentionInput, setStoryMentionInput] = useState('');
  const [storyMusicMood, setStoryMusicMood] = useState('');
  const [fusionPartners, setFusionPartners] = useState<{ profileKey: string; username: string; displayName?: string }[]>([]);
  const [fusionInput, setFusionInput] = useState('');
  const [fusionRespondingId, setFusionRespondingId] = useState<string | null>(null);
  const [composerMuted, setComposerMuted] = useState(true);
  const [composerVideoMeta, setComposerVideoMeta] = useState<{ duration: number; width: number; height: number } | null>(null);
  const [vybeMuted, setVybeMuted] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [arrangingGrid, setArrangingGrid] = useState(false);
  const [arrangeOrderIds, setArrangeOrderIds] = useState<string[]>([]);
  const [arrangePinnedIds, setArrangePinnedIds] = useState<string[]>([]);
  const [arrangeGridAspect, setArrangeGridAspect] = useState<'square' | 'portrait'>('square');
  const [arrangeGridLayout, setArrangeGridLayout] = useState<ProfileGridLayoutId>('grid-3');
  const [arrangeGridGap, setArrangeGridGap] = useState<'spaced' | 'tight'>('spaced');
  const [arrangeProfileTheme, setArrangeProfileTheme] = useState<ProfileThemeId>('midnight');
  const [dragPostId, setDragPostId] = useState<string | null>(null);
  const [savingArrange, setSavingArrange] = useState(false);
  const [likedPostsModalOpen, setLikedPostsModalOpen] = useState(false);
  const [profileQrModalOpen, setProfileQrModalOpen] = useState(false);
  const [activeVybeIndex, setActiveVybeIndex] = useState(0);
  const [pendingVybeTargetId, setPendingVybeTargetId] = useState<string | null>(null);

  // Per-post interactive UI state
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [doubleTapHeartId, setDoubleTapHeartId] = useState<string | null>(null);
  const lastTapRef = useRef<{ id: string; time: number }>({ id: '', time: 0 });

  const isLoggedIn = Boolean(currentUser?.id && token);
  const LOGIN_REQUIRED_PROFILE = '__login_required__';
  const voterKey = currentUser?.id || getOrCreateLocalKey('pixlix_social_voter', 'voter');
  const myProfileKey = currentUser?.id || '';

  useEffect(() => {
    try {
      localStorage.removeItem('pixlix_social_owner');
    } catch { }
  }, []);

  // Social Feed Tabs, Follow, Profile, Moments & Messages state
  const [feedScope, setFeedScope] = useState<'all' | 'following' | 'fitcheck' | 'clips' | 'people' | 'notifications' | 'messages'>('all');
  const [composerMode, setComposerMode] = useState<'post' | 'moment' | 'vybe' | 'fitcheck'>('post');
  const [fcOutfitTitle, setFcOutfitTitle] = useState('');
  const [fcVibe, setFcVibe] = useState('Streetwear');
  const [fcBrands, setFcBrands] = useState('');
  const [fcProducts, setFcProducts] = useState<{ name: string; price: string; url: string }[]>([
    { name: '', price: '', url: '' }
  ]);
  const [fcTipTargetPost, setFcTipTargetPost] = useState<any>(null);
  const [fcTipAmount, setFcTipAmount] = useState<number>(20);
  const [fcTipRating, setFcTipRating] = useState<number>(10);
  const [fcTipMessage, setFcTipMessage] = useState('');
  const [fcTipSending, setFcTipSending] = useState(false);
  const [fcWalletOpen, setFcWalletOpen] = useState(false);
  const [expandedFcPostIds, setExpandedFcPostIds] = useState<Record<string, boolean>>({});
  const [fcWalletData, setFcWalletData] = useState<any>(null);
  const [fcWalletLoading, setFcWalletLoading] = useState(false);
  const [fcWithdrawUpi, setFcWithdrawUpi] = useState('');
  const [fcWithdrawAmt, setFcWithdrawAmt] = useState('');
  const [fcWithdrawSending, setFcWithdrawSending] = useState(false);
  const [momentGroups, setMomentGroups] = useState<any[]>(() =>
    readSocialCache<any[]>(`pixligram_feed_moments_v1_${initialCacheScope}`, [])
  );
  const lastFeedSyncRef = useRef<{ key: string; tab: string; at: number }>({ key: '', tab: '', at: 0 });
  const lastAuxSyncRef = useRef<{ key: string; at: number }>({ key: '', at: 0 });
  const [momentViewer, setMomentViewer] = useState<{ groupIndex: number; itemIndex: number } | null>(null);
  const [momentReplyText, setMomentReplyText] = useState('');
  const [sendingMomentReply, setSendingMomentReply] = useState(false);
  const [profilesList, setProfilesList] = useState<any[]>([]);
  const [loadingProfiles, setLoadingProfiles] = useState(false);
  const [peopleSearch, setPeopleSearch] = useState('');
  const [exploreFilter, setExploreFilter] = useState<'all' | 'vybe' | 'fitcheck' | 'creators'>('all');
  const [activeProfileKey, setActiveProfileKey] = useState<string | null>(null);
  const [profileData, setProfileData] = useState<any>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [profileTab, setProfileTab] = useState<'posts' | 'followers' | 'following'>('posts');
  const [editingProfile, setEditingProfile] = useState(false);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [dpLightboxData, setDpLightboxData] = useState<{
    imageUrl: string | null;
    displayName: string;
    username: string;
    hasMoment: boolean;
    momentGroupIdx: number;
    isOwnProfile: boolean;
  } | null>(null);
  const profileReqSeqRef = useRef(0);
  const [usernameCheck, setUsernameCheck] = useState<{ status: 'idle' | 'checking' | 'available' | 'taken' | 'invalid'; message?: string; suggestion?: string }>({ status: 'idle' });

  // Direct Messages state
  const [inboxThreads, setInboxThreads] = useState<any[]>([]);
  const [totalUnread, setTotalUnread] = useState(0);
  const [loadingInbox, setLoadingInbox] = useState(false);
  const [activeChatPartnerKey, setActiveChatPartnerKey] = useState<string | null>(null);
  const activeChatPartnerRef = useRef<string | null>(null);
  activeChatPartnerRef.current = activeChatPartnerKey;
  const [chatPartner, setChatPartner] = useState<any>(null);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [chatMode, setChatMode] = useState<ChatThreadMode>('normal');
  const [editingDm, setEditingDm] = useState<{ id: string; originalBody: string } | null>(null);
  const [chatError, setChatError] = useState<string>('');
  const [loadingChat, setLoadingChat] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const [commentSubmitting, setCommentSubmitting] = useState<Record<string, boolean>>({});
  const commentInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [openPostMenuId, setOpenPostMenuId] = useState<string | null>(null);
  const [profileOptionPost, setProfileOptionPost] = useState<any>(null);
  const [editPostCaption, setEditPostCaption] = useState('');
  const [editPostLocation, setEditPostLocation] = useState('');
  const [savingPostEdit, setSavingPostEdit] = useState(false);

  // Instagram-style Profile Avatar, Follow Sheet, Comments Sheet & DM Extras
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [profileMediaFilter, setProfileMediaFilter] = useState<'all' | 'video' | 'reposts' | 'saved' | 'events'>('all');
  const [myLinkedEvents, setMyLinkedEvents] = useState<any[]>([]);
  const [myPendingEventInvites, setMyPendingEventInvites] = useState<any[]>([]);
  const [eventInviteRespondingId, setEventInviteRespondingId] = useState<string | null>(null);
  const [followModalMode, setFollowModalMode] = useState<'followers' | 'following' | null>(null);
  const [followModalSearch, setFollowModalSearch] = useState('');

  const [commentSheetPostId, setCommentSheetPostId] = useState<string | null>(null);
  const [replyTarget, setReplyTarget] = useState<{ commentId: string; authorName: string } | null>(null);
  const [sheetCommentText, setSheetCommentText] = useState('');

  const [dmSearch, setDmSearch] = useState('');
  const [shareToDmPost, setShareToDmPost] = useState<any>(null);
  const [sendingSharePostId, setSendingSharePostId] = useState<string | null>(null);
  const [sentShareKeys, setSentShareKeys] = useState<string[]>([]);
  const lastDmTapRef = useRef<{ id: string; time: number }>({ id: '', time: 0 });
  const [pingEmojiOpen, setPingEmojiOpen] = useState(false);
  const [pingEmojiSeed, setPingEmojiSeed] = useState(0);
  const [pingInboxTab, setPingInboxTab] = useState<'chats' | 'people'>('chats');
  const [notifications, setNotifications] = useState<any[]>([]);
  const [notifUnread, setNotifUnread] = useState(0);
  const [loadingNotifs, setLoadingNotifs] = useState(false);

  // Ping WebRTC Voice & Video Calling state & refs
  const [activeCall, setActiveCall] = useState<{
    id: string;
    callType: 'audio' | 'video';
    direction: 'outgoing' | 'incoming';
    status: 'connecting' | 'ringing' | 'active';
    peer: { profileKey: string; displayName: string; username?: string; avatarUrl?: string | null };
  } | null>(null);
  const [incomingCall, setIncomingCall] = useState<any>(null);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCamOff, setIsCamOff] = useState(false);
  const [remoteCamOff, setRemoteCamOff] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(false);
  const [callDurationSec, setCallDurationSec] = useState(0);
  const [callFacingMode, setCallFacingMode] = useState<'user' | 'environment'>('user');
  const [callConnState, setCallConnState] = useState<string>('new');
  const [inlineFusionInput, setInlineFusionInput] = useState('');
  const [savingInlineFusion, setSavingInlineFusion] = useState(false);

  const profileCacheRef = useRef<Map<string, any>>(new Map());
  const prefetchedVybeUrlsRef = useRef<Set<string>>(new Set());

  const activeCallRef = useRef<typeof activeCall>(null);
  activeCallRef.current = activeCall;
  const peerConnRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const processedIceCountRef = useRef(0);
  const appliedAnswerRef = useRef(false);
  const pendingLocalIceRef = useRef<any[]>([]);
  const pendingRemoteIceRef = useRef<any[]>([]);
  const callAbortedRef = useRef(false);
  const callDurationTimerRef = useRef<any>(null);
  const callRingTimeoutRef = useRef<any>(null);
  const ringToneStopRef = useRef<(() => void) | null>(null);
  const incomingRingIdRef = useRef<string | null>(null);
  const incomingRingTimeoutRef = useRef<any>(null);
  const dismissedCallIdsRef = useRef<Set<string>>(new Set());
  const markCallDismissed = (id?: string | null) => {
    if (!id) return;
    if (dismissedCallIdsRef.current.size > 50) {
      const first = dismissedCallIdsRef.current.values().next().value;
      if (first) dismissedCallIdsRef.current.delete(first);
    }
    dismissedCallIdsRef.current.add(id);
  };
  const iceRestartedRef = useRef(false);
  const callDurationSecRef = useRef(0);
  callDurationSecRef.current = callDurationSec;
  const callDataChannelRef = useRef<RTCDataChannel | null>(null);
  const iceFlushTimerRef = useRef<any>(null);
  const disconnectGraceTimerRef = useRef<any>(null);

  const [myPostIds, setMyPostIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('pixlix_my_posts') || '[]');
    } catch {
      return [];
    }
  });

  useEffect(() => {
    setAuthorName(currentUser?.name || localStorage.getItem('pixlix_social_name') || '');
    setProfileData(null);
    setActiveChatPartnerKey(null);
    setChatPartner(null);
    setChatMessages([]);
    setEditingProfile(false);
    setEditingPostId(null);
    setCommentSheetPostId(null);
    setFollowModalMode(null);
    setShareToDmPost(null);
    setMomentViewer(null);
    if (currentUser?.id && activeProfileKey === LOGIN_REQUIRED_PROFILE) {
      openProfile(currentUser.id, 'posts');
    } else {
      setActiveProfileKey(null);
    }
  }, [currentUser?.id]);

  useEffect(() => {
    if (!isLoggedIn && (activeProfileKey?.startsWith('own_') || profileData?.profileKey?.startsWith('own_') || profileData?.isOwnProfile)) {
      setProfileData(null);
      setEditingProfile(false);
      setArrangingGrid(false);
      setActiveProfileKey(LOGIN_REQUIRED_PROFILE);
    }
  }, [isLoggedIn, activeProfileKey, profileData?.profileKey, profileData?.isOwnProfile]);

  const loadMyEventLinksAndInvites = async () => {
    if (!isLoggedIn || !token) {
      setMyLinkedEvents([]);
      setMyPendingEventInvites([]);
      return;
    }
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [evRes, invRes] = await Promise.all([
        fetch('/api/v1/customer/my-events', { headers, cache: 'no-store' }),
        fetch('/api/v1/customer/event-invites', { headers, cache: 'no-store' })
      ]);
      if (evRes.ok) {
        const rows = await evRes.json();
        setMyLinkedEvents(Array.isArray(rows) ? rows : []);
      }
      if (invRes.ok) {
        const invRows = await invRes.json();
        setMyPendingEventInvites(Array.isArray(invRows) ? invRows : []);
      }
    } catch { }
  };

  useEffect(() => {
    loadMyEventLinksAndInvites();
  }, [isLoggedIn, token, currentUser?.id]);

  useEffect(() => {
    onProfileOpenChange?.(Boolean(activeProfileKey));
    onProfileMetaChange?.(
      activeProfileKey && profileData
        ? {
          profileKey: profileData.profileKey,
          username: profileData.username,
          displayName: profileData.displayName,
          role: profileData.role
        }
        : null
    );
    onScopeChange?.(activeProfileKey ? 'profile' : feedScope);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeProfileKey, feedScope, profileData?.profileKey, profileData?.username, profileData?.displayName, profileData?.role]);

  useEffect(() => {
    onUnreadChange?.(totalUnread);
  }, [totalUnread]);

  useEffect(() => {
    onNotifUnreadChange?.(notifUnread);
  }, [notifUnread]);

  useEffect(() => {
    if (!viewSignal || viewSignal.nonce === 0) return;
    if (viewSignal.view === 'profile') {
      openProfile(viewSignal.targetProfileKey || myProfileKey, 'posts');
    } else if (viewSignal.view === 'messages') {
      if (!isLoggedIn) {
        showToast('Please log in to use Ping messages.', 'error');
        onOpenLogin?.();
        return;
      }
      setActiveProfileKey(null);
      setEditingProfile(false);
      setFeedScope('messages');
    } else if (viewSignal.view === 'notifications') {
      if (!isLoggedIn) {
        showToast('Please log in to view your Notifications.', 'error');
        onOpenLogin?.();
        return;
      }
      setActiveProfileKey(null);
      setEditingProfile(false);
      if (feedScope === 'notifications') {
        loadNotifications(false, true);
      } else {
        setFeedScope('notifications');
      }
    } else if (viewSignal.view === 'search') {
      setActiveProfileKey(null);
      setEditingProfile(false);
      setFeedScope('people');
    } else if (viewSignal.view === 'vybe') {
      setActiveProfileKey(null);
      setEditingProfile(false);
      setFeedScope('clips');
    } else if (viewSignal.view === 'compose') {
      if (!isLoggedIn) {
        showToast('Please log in to upload a Post, Moment, or Vybe.', 'error');
        onOpenLogin?.();
        return;
      }
      setComposerMode(feedScope === 'clips' ? 'vybe' : 'post');
      setComposerOpen(true);
    } else if (viewSignal.view === 'settings') {
      setSettingsOpen(true);
    } else if (viewSignal.view === 'qr') {
      if (!isLoggedIn && (!activeProfileKey || activeProfileKey === LOGIN_REQUIRED_PROFILE)) {
        showToast('Please log in to view your Profile QR code.', 'error');
        onOpenLogin?.();
        return;
      }
      setProfileQrModalOpen(true);
    } else {
      setActiveProfileKey(null);
      setEditingProfile(false);
      setFeedScope('all');
    }
  }, [viewSignal?.nonce]);

  const loadMoments = async () => {
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/v1/social/moments?viewerKey=${encodeURIComponent(myProfileKey)}`, { headers, cache: 'no-store' });
      const data = await res.json();
      if (Array.isArray(data)) {
        setMomentGroups(data);
        writeSocialCache(`pixligram_feed_moments_v1_${myProfileKey || 'anon'}`, data.slice(0, 30));
      }
    } catch { }
  };

  const loadPosts = async (scope: 'all' | 'following' | 'fitcheck' | 'clips' | 'people' | 'notifications' | 'messages' = feedScope) => {
    if (scope === 'messages' || scope === 'notifications') return;
    const tabParam = scope === 'following' ? 'following' : scope === 'fitcheck' ? 'fitcheck' : 'all';
    try {
      if (posts.length === 0) setLoading(true);
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const params = new URLSearchParams({
        voterKey,
        viewerKey: myProfileKey,
        tab: tabParam
      });
      const res = await fetch(`/api/v1/social/posts?${params.toString()}`, { headers, cache: 'no-store' });
      const data = await res.json();
      if (Array.isArray(data)) {
        setPosts(data);
        if (tabParam === 'all') {
          writeSocialCache(`pixligram_feed_posts_v1_${myProfileKey || 'anon'}`, data.slice(0, 30));
        }
        lastFeedSyncRef.current = { key: `${voterKey}|${myProfileKey}`, tab: tabParam, at: Date.now() };
        if (initialPostId) {
          const found = data.find(p => p.id === initialPostId);
          if (found) setLightboxPost(found);
        }
      }
    } catch {
      if (posts.length === 0) showToast('Failed to load Moments feed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const prefetchVybeReels = (candidatePosts: any[]) => {
    if (!Array.isArray(candidatePosts) || candidatePosts.length === 0) return;
    const conn = (navigator as any)?.connection;
    if (conn?.saveData) return;
    const vybes = candidatePosts.filter(p => p?.type === 'video').slice(0, 3);
    vybes.forEach((post, idx) => {
      const pUrl = post?.previewUrl || post?.thumbnailUrl;
      if (pUrl && !prefetchedVybeUrlsRef.current.has(`img::${pUrl}`)) {
        prefetchedVybeUrlsRef.current.add(`img::${pUrl}`);
        const img = new Image();
        img.decoding = 'async';
        img.src = pUrl;
      }
      if (idx < 2) {
        const sUrl = post?.streamUrlsByQuality?.auto || post?.streamUrl;
        if (sUrl && !prefetchedVybeUrlsRef.current.has(`vid::${sUrl}`)) {
          prefetchedVybeUrlsRef.current.add(`vid::${sUrl}`);
          setTimeout(() => {
            fetch(sUrl, { headers: { Range: idx === 0 ? 'bytes=0-1835007' : 'bytes=0-786431' } }).catch(() => { });
          }, idx === 0 ? 150 : 450);
        }
      }
    });
  };

  useEffect(() => {
    if (posts.length > 0) {
      prefetchVybeReels(posts);
    }
  }, []);

  const cacheProfilePayload = (targetKey: string, data: any) => {
    if (!targetKey || !data) return;
    profileCacheRef.current.set(targetKey, data);
    if (data?.profileKey) profileCacheRef.current.set(String(data.profileKey), data);
    writeSocialCache(`pixligram_profile_v1_${targetKey}_${myProfileKey || 'anon'}`, data);
  };

  const buildOptimisticProfilePreview = (targetKey: string) => {
    const knownSummary = profilesList.find(p => p?.profileKey === targetKey || p?.username === targetKey);
    const matchingPosts = posts.filter(p => p?.profileKey === targetKey || (knownSummary && p?.profileKey === knownSummary.profileKey));
    const firstPost = matchingPosts[0];
    const isSelf = Boolean(isLoggedIn && myProfileKey && targetKey === myProfileKey);
    if (!knownSummary && !firstPost && !isSelf) return null;
    const displayName = knownSummary?.displayName || firstPost?.author_name || (isSelf ? (authorName || currentUser?.name || 'PixLix Member') : 'PixLix Creator');
    const username = knownSummary?.username || firstPost?.author_username || (displayName ? `@${displayName.toLowerCase().replace(/[^a-z0-9]+/g, '')}` : '');
    return {
      profileKey: knownSummary?.profileKey || targetKey,
      displayName,
      username,
      role: knownSummary?.role || firstPost?.author_role || (isSelf ? (currentUser?.role || 'member') : 'member'),
      bio: knownSummary?.bio || '',
      location: knownSummary?.location || '',
      avatarUrl: knownSummary?.avatarUrl || firstPost?.author_avatar || null,
      postsCount: knownSummary?.postsCount ?? matchingPosts.length,
      followersCount: knownSummary?.followersCount ?? firstPost?.authorFollowersCount ?? 0,
      followingCount: knownSummary?.followingCount ?? 0,
      isFollowing: Boolean(knownSummary?.isFollowing ?? firstPost?.isFollowingAuthor),
      isOwnProfile: isSelf,
      posts: matchingPosts,
      repostedPosts: [],
      savedPosts: [],
      linkedEvents: isSelf ? myLinkedEvents : [],
      pendingEventInvites: isSelf ? myPendingEventInvites : [],
      followers: [],
      following: []
    };
  };

  const prefetchProfileQuiet = async (targetKey: string) => {
    const cleanTarget = String(targetKey || '').trim();
    if (!cleanTarget || cleanTarget === LOGIN_REQUIRED_PROFILE || !isLoggedIn) return;
    if (profileCacheRef.current.has(cleanTarget)) return;
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(
        `/api/v1/social/profiles/${encodeURIComponent(cleanTarget)}?viewerKey=${encodeURIComponent(myProfileKey)}`,
        { headers, cache: 'no-store' }
      );
      if (!res.ok) return;
      const data = await res.json();
      if (data?.profileKey) {
        cacheProfilePayload(cleanTarget, {
          ...data,
          isOwnProfile: Boolean(isLoggedIn && (data?.isOwnProfile || (myProfileKey && data.profileKey === myProfileKey)))
        });
      }
    } catch { }
  };

  const loadFeedBootstrap = async (scope: 'all' | 'following' | 'fitcheck' | 'clips' | 'people' | 'notifications' | 'messages' = feedScope) => {
    if (scope === 'messages' || scope === 'notifications') return;
    const tabParam = scope === 'following' ? 'following' : scope === 'fitcheck' ? 'fitcheck' : 'all';
    try {
      if (posts.length === 0) setLoading(true);
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const params = new URLSearchParams({
        voterKey,
        viewerKey: myProfileKey,
        tab: tabParam
      });
      const res = await fetch(`/api/v1/social/bootstrap?${params.toString()}`, { headers, cache: 'no-store' });
      if (!res.ok) {
        await Promise.all([loadMoments(), loadPosts(scope)]);
        return;
      }
      const data = await res.json();
      if (Array.isArray(data?.posts)) {
        setPosts(data.posts);
        if (tabParam === 'all') {
          writeSocialCache(`pixligram_feed_posts_v1_${myProfileKey || 'anon'}`, data.posts.slice(0, 30));
        }
        prefetchVybeReels(data.posts);
        if (initialPostId) {
          const found = data.posts.find((p: any) => p.id === initialPostId);
          if (found) setLightboxPost(found);
        }
      }
      if (Array.isArray(data?.moments)) {
        setMomentGroups(data.moments);
        writeSocialCache(`pixligram_feed_moments_v1_${myProfileKey || 'anon'}`, data.moments.slice(0, 30));
        const firstMoment = data.moments[0]?.items?.[0];
        if (firstMoment?.streamUrl && firstMoment.type === 'video') {
          fetch(firstMoment.streamUrl, { headers: { Range: 'bytes=0-327679' } }).catch(() => { });
        } else if (firstMoment?.previewUrl || firstMoment?.thumbnailUrl) {
          const img = new Image();
          img.src = firstMoment.previewUrl || firstMoment.thumbnailUrl;
        }
      }
      lastFeedSyncRef.current = { key: `${voterKey}|${myProfileKey}`, tab: tabParam, at: Date.now() };
      if (isLoggedIn && myProfileKey) {
        setTimeout(() => { void prefetchProfileQuiet(myProfileKey); }, 350);
      }
    } catch {
      if (posts.length === 0) showToast('Failed to load Moments feed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadProfilesList = async () => {
    try {
      setLoadingProfiles(true);
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const params = new URLSearchParams({ viewerKey: myProfileKey });
      const res = await fetch(`/api/v1/social/profiles?${params.toString()}`, { headers, cache: 'no-store' });
      const data = await res.json();
      if (Array.isArray(data)) setProfilesList(data);
    } catch {
      showToast('Failed to load creators', 'error');
    } finally {
      setLoadingProfiles(false);
    }
  };

  const openProfile = async (targetKey: string, initialTab: 'posts' | 'followers' | 'following' = 'posts') => {
    const cleanTarget = String(targetKey || '').trim();
    if (!isLoggedIn && (!cleanTarget || cleanTarget === myProfileKey || cleanTarget === LOGIN_REQUIRED_PROFILE)) {
      setActiveProfileKey(LOGIN_REQUIRED_PROFILE);
      setProfileData(null);
      setEditingProfile(false);
      setArrangingGrid(false);
      setLoadingProfile(false);
      return;
    }
    if (!cleanTarget) return;

    const reqId = ++profileReqSeqRef.current;
    setActiveProfileKey(cleanTarget);
    setProfileTab(initialTab);
    setFollowModalMode(null);
    setDpLightboxData(null);
    const cachedProf =
      profileCacheRef.current.get(cleanTarget) ||
      readSocialCache<any | null>(`pixligram_profile_v1_${cleanTarget}_${myProfileKey || 'anon'}`, null);
    const instantProf =
      profileData?.profileKey === cleanTarget
        ? profileData
        : cachedProf || buildOptimisticProfilePreview(cleanTarget);
    if (instantProf) {
      setProfileData(instantProf);
      setLoadingProfile(false);
    } else {
      setProfileData(null);
      setLoadingProfile(true);
    }
    if ((!isLoggedIn || cleanTarget !== myProfileKey) && profileMediaFilter === 'saved') {
      setProfileMediaFilter('all');
    }
    setEditingProfile(false);
    setArrangingGrid(false);
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const viewerQuery = isLoggedIn ? myProfileKey : '';
      const res = await fetch(
        `/api/v1/social/profiles/${encodeURIComponent(cleanTarget)}?viewerKey=${encodeURIComponent(viewerQuery)}`,
        { headers, cache: 'no-store' }
      );
      const data = await res.json();
      if (reqId !== profileReqSeqRef.current) return;
      if (!res.ok) throw new Error(data.error || 'Could not load profile');
      const resolvedKey = String(data?.profileKey || cleanTarget);
      if (resolvedKey !== cleanTarget) {
        setActiveProfileKey(resolvedKey);
      }
      const normalizedData = {
        ...data,
        isOwnProfile: Boolean(isLoggedIn && (data?.isOwnProfile || (myProfileKey && resolvedKey === myProfileKey)))
      };
      cacheProfilePayload(cleanTarget, normalizedData);
      setProfileData(normalizedData);
      setEditDisplayName(normalizedData.displayName || '');
      setEditUsername(normalizedData.username || '');
      setEditBio(normalizedData.bio || '');
      setEditLocation(normalizedData.location || '');
      setArrangeOrderIds((normalizedData.posts || []).map((p: any) => p.id));
      setArrangePinnedIds(Array.isArray(normalizedData.pinnedPostIds) ? normalizedData.pinnedPostIds : []);
      setArrangeGridAspect(normalizedData.gridAspect === 'portrait' ? 'portrait' : 'square');
      setArrangeGridLayout((normalizedData.gridLayout as ProfileGridLayoutId) || (normalizedData.gridAspect === 'portrait' ? 'portrait-3' : 'grid-3'));
      setArrangeGridGap(normalizedData.gridGap === 'tight' ? 'tight' : 'spaced');
      setArrangeProfileTheme((normalizedData.profileTheme as ProfileThemeId) || 'midnight');
    } catch (err: any) {
      if (reqId === profileReqSeqRef.current) {
        showToast(err.message || 'Could not load profile', 'error');
      }
    } finally {
      if (reqId === profileReqSeqRef.current) {
        setLoadingProfile(false);
      }
    }
  };

  const refreshProfileSilently = async (targetKey: string) => {
    const cleanTarget = String(targetKey || '').trim();
    if (!cleanTarget || cleanTarget === LOGIN_REQUIRED_PROFILE) return;
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const viewerQuery = isLoggedIn ? myProfileKey : '';
      const res = await fetch(
        `/api/v1/social/profiles/${encodeURIComponent(cleanTarget)}?viewerKey=${encodeURIComponent(viewerQuery)}`,
        { headers, cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok) return;
      const nextNormalized = {
        ...data,
        isOwnProfile: Boolean(isLoggedIn && (data?.isOwnProfile || (myProfileKey && (data?.profileKey || cleanTarget) === myProfileKey)))
      };
      cacheProfilePayload(cleanTarget, nextNormalized);
      setProfileData((curr: any) => {
        if (!curr || curr.profileKey !== (data?.profileKey || cleanTarget)) return curr;
        return nextNormalized;
      });
    } catch { }
  };

  const startArrangeGrid = () => {
    if (!profileData?.isOwnProfile) return;
    setProfileTab('posts');
    setProfileMediaFilter('all');
    setEditingProfile(false);
    setArrangeOrderIds((profileData.posts || []).map((p: any) => p.id));
    setArrangePinnedIds(Array.isArray(profileData.pinnedPostIds) ? profileData.pinnedPostIds : []);
    setArrangeGridAspect(profileData.gridAspect === 'portrait' ? 'portrait' : 'square');
    setArrangeGridLayout((profileData.gridLayout as ProfileGridLayoutId) || (profileData.gridAspect === 'portrait' ? 'portrait-3' : 'grid-3'));
    setArrangeGridGap(profileData.gridGap === 'tight' ? 'tight' : 'spaced');
    setArrangeProfileTheme((profileData.profileTheme as ProfileThemeId) || 'midnight');
    setArrangingGrid(true);
  };

  const reorderArrangePost = (fromId: string, toId: string) => {
    if (!fromId || !toId || fromId === toId) return;
    setArrangeOrderIds(prev => {
      const next = [...prev];
      const fromIdx = next.indexOf(fromId);
      const toIdx = next.indexOf(toId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const moveArrangePost = (postId: string, delta: -1 | 1) => {
    setArrangeOrderIds(prev => {
      const idx = prev.indexOf(postId);
      if (idx === -1) return prev;
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const togglePinInArrange = (postId: string) => {
    setArrangePinnedIds(prev => {
      if (prev.includes(postId)) {
        return prev.filter(id => id !== postId);
      }
      if (prev.length >= 3) {
        showToast('You can pin up to 3 posts at the top', 'error');
        return prev;
      }
      const nextPinned = [...prev, postId];
      // Float pinned post to right after existing pinned items
      setArrangeOrderIds(order => {
        const rest = order.filter(id => id !== postId);
        const insertAt = Math.min(rest.length, nextPinned.length - 1);
        const updated = [...rest];
        updated.splice(insertAt, 0, postId);
        return updated;
      });
      return nextPinned;
    });
  };

  const applyQuickSortArrange = (mode: 'latest' | 'likes' | 'videos' | 'photos') => {
    const pinnedSet = new Set(arrangePinnedIds);
    const sortedAll = [...(profileData?.posts || [])].sort((a: any, b: any) => {
      const aPin = pinnedSet.has(a.id);
      const bPin = pinnedSet.has(b.id);
      if (aPin !== bPin) return aPin ? -1 : 1;
      if (aPin && bPin) return arrangePinnedIds.indexOf(a.id) - arrangePinnedIds.indexOf(b.id);
      if (mode === 'likes') {
        const diff = (b.likes_count || 0) - (a.likes_count || 0);
        if (diff !== 0) return diff;
      } else if (mode === 'videos') {
        if ((a.type === 'video') !== (b.type === 'video')) return a.type === 'video' ? -1 : 1;
      } else if (mode === 'photos') {
        if ((a.type !== 'video') !== (b.type !== 'video')) return a.type !== 'video' ? -1 : 1;
      }
      return String(b.created_at).localeCompare(String(a.created_at));
    });
    setArrangeOrderIds(sortedAll.map((p: any) => p.id));
  };

  const handleResetArrangeOrder = () => {
    const newestFirst = [...(profileData?.posts || [])]
      .sort((a: any, b: any) => String(b.created_at).localeCompare(String(a.created_at)))
      .map((p: any) => p.id);
    setArrangePinnedIds([]);
    setArrangeOrderIds(newestFirst);
    setArrangeGridAspect('square');
    setArrangeGridLayout('grid-3');
    setArrangeGridGap('spaced');
    setArrangeProfileTheme('midnight');
  };

  const handleSaveArrangeGrid = async () => {
    if (savingArrange) return;
    setSavingArrange(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      // Ensure pinned IDs sit cleanly first in saved order as well
      const pinnedSet = new Set(arrangePinnedIds);
      const unpinnedOrder = arrangeOrderIds.filter(id => !pinnedSet.has(id));
      const res = await fetch('/api/v1/social/profile/arrange', {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          profileKey: myProfileKey,
          order: unpinnedOrder,
          pinned: arrangePinnedIds,
          gridAspect: arrangeGridLayout === 'portrait-3' ? 'portrait' : 'square',
          gridLayout: arrangeGridLayout,
          gridGap: arrangeGridGap,
          profileTheme: arrangeProfileTheme
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save grid arrangement');
      await openProfile(myProfileKey, 'posts');
      setArrangingGrid(false);
      showToast('Profile post layout saved!');
    } catch (err: any) {
      showToast(err?.message || 'Could not save arrangement', 'error');
    } finally {
      setSavingArrange(false);
    }
  };

  const handleToggleFollow = async (targetKey: string, targetName?: string) => {
    if (!isLoggedIn) {
      showToast('Please log in to follow creators.', 'error');
      onOpenLogin?.();
      return;
    }
    if (!targetKey || targetKey === myProfileKey) return;

    const myName = (authorName || currentUser?.name || 'PixLix Member').trim();
    const knownTarget =
      profilesList.find(p => p?.profileKey === targetKey) ||
      (profileData?.profileKey === targetKey ? profileData : null) ||
      (chatPartner?.profileKey === targetKey ? chatPartner : null) ||
      posts.find(p => p?.profileKey === targetKey);
    const knownSelf =
      profileCacheRef.current.get(myProfileKey) ||
      profilesList.find(p => p?.profileKey === myProfileKey);
    const currentlyFollowing = Boolean(
      (profileData?.profileKey === targetKey ? profileData.isFollowing : undefined) ??
      knownTarget?.isFollowing ??
      knownTarget?.isFollowingAuthor ??
      (profileData?.following || []).some((f: any) => f.profileKey === targetKey)
    );
    const optFollowing = !currentlyFollowing;
    const baseFollowersCount = Number(
      (profileData?.profileKey === targetKey ? profileData.followersCount : undefined) ??
      knownTarget?.followersCount ??
      knownTarget?.authorFollowersCount ??
      0
    );
    const optFollowersCount = Math.max(0, baseFollowersCount + (optFollowing ? 1 : -1));
    const optMyFollowingCount = Math.max(0, Number(knownSelf?.followingCount ?? profileData?.followingCount ?? 0) + (optFollowing ? 1 : -1));

    const myMini = {
      profileKey: myProfileKey,
      displayName: knownSelf?.displayName || myName,
      username: knownSelf?.username || `@${myName.toLowerCase().replace(/[^a-z0-9]+/g, '')}`,
      role: currentUser?.role || 'member',
      avatarUrl: knownSelf?.avatarUrl || null,
      followersCount: knownSelf?.followersCount || 0,
      postsCount: knownSelf?.postsCount || 0,
      isFollowing: false,
      isOwnProfile: true
    };
    const targetMini = {
      profileKey: targetKey,
      displayName: knownTarget?.displayName || knownTarget?.author_name || targetName || 'PixLix Member',
      username: knownTarget?.username || knownTarget?.author_username || '',
      role: knownTarget?.role || knownTarget?.author_role || 'member',
      avatarUrl: knownTarget?.avatarUrl || knownTarget?.author_avatar || null,
      followersCount: optFollowersCount,
      postsCount: knownTarget?.postsCount || 0,
      isFollowing: optFollowing,
      isOwnProfile: false
    };

    const applyFollowState = (isFol: boolean, tFollowersCount: number, selfFollowingCount?: number) => {
      setPosts(prev => {
        const nextPosts = prev.map(p =>
          p.profileKey === targetKey
            ? { ...p, isFollowingAuthor: isFol, authorFollowersCount: tFollowersCount }
            : p
        );
        if (feedScope !== 'following' && feedScope !== 'fitcheck') {
          writeSocialCache(`pixligram_feed_posts_v1_${myProfileKey || 'anon'}`, nextPosts.slice(0, 30));
        }
        return nextPosts;
      });
      setLightboxPost((curr: any) =>
        curr && curr.profileKey === targetKey
          ? { ...curr, isFollowingAuthor: isFol, authorFollowersCount: tFollowersCount }
          : curr
      );
      setChatPartner((curr: any) =>
        curr && curr.profileKey === targetKey
          ? { ...curr, isFollowing: isFol, followersCount: tFollowersCount }
          : curr
      );
      setNotifications(prev =>
        prev.map(n => (n.actorKey === targetKey ? { ...n, isFollowingActor: isFol } : n))
      );
      setProfilesList(prev =>
        prev.map(pr =>
          pr.profileKey === targetKey
            ? { ...pr, isFollowing: isFol, followersCount: tFollowersCount }
            : pr.profileKey === myProfileKey && selfFollowingCount !== undefined
              ? { ...pr, followingCount: selfFollowingCount }
              : pr
        )
      );
      setProfileData((curr: any) => {
        if (!curr) return curr;
        let nextCurr = { ...curr };
        if (curr.profileKey === targetKey) {
          const existingFollowers = Array.isArray(curr.followers) ? curr.followers : [];
          const nextFollowers = isFol
            ? [myMini, ...existingFollowers.filter((f: any) => f.profileKey !== myProfileKey)]
            : existingFollowers.filter((f: any) => f.profileKey !== myProfileKey);
          nextCurr = {
            ...nextCurr,
            isFollowing: isFol,
            followersCount: tFollowersCount,
            followers: nextFollowers
          };
        } else {
          const existingFollowing = Array.isArray(curr.following) ? curr.following : [];
          const nextFollowing = curr.profileKey === myProfileKey
            ? isFol
              ? existingFollowing.some((f: any) => f.profileKey === targetKey)
                ? existingFollowing.map((f: any) => (f.profileKey === targetKey ? { ...f, isFollowing: true, followersCount: tFollowersCount } : f))
                : [{ ...targetMini, isFollowing: true }, ...existingFollowing]
              : existingFollowing.filter((f: any) => f.profileKey !== targetKey)
            : existingFollowing.map((f: any) =>
              f.profileKey === targetKey ? { ...f, isFollowing: isFol, followersCount: tFollowersCount } : f
            );
          nextCurr = {
            ...nextCurr,
            ...(curr.profileKey === myProfileKey && selfFollowingCount !== undefined ? { followingCount: selfFollowingCount } : {}),
            followers: (curr.followers || []).map((f: any) =>
              f.profileKey === targetKey ? { ...f, isFollowing: isFol, followersCount: tFollowersCount } : f
            ),
            following: nextFollowing
          };
        }
        cacheProfilePayload(nextCurr.profileKey, nextCurr);
        return nextCurr;
      });
    };

    // Optimistic instant feedback before server roundtrip completes
    applyFollowState(optFollowing, optFollowersCount, optMyFollowingCount);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/v1/social/follow', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          targetKey,
          targetName: targetName || 'PixLix Member',
          followerKey: myProfileKey,
          followerName: myName
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update follow');

      profileCacheRef.current.delete(targetKey);
      if (myProfileKey) profileCacheRef.current.delete(myProfileKey);
      applyFollowState(Boolean(data.following), Number(data.followersCount ?? optFollowersCount), Number(data.myFollowingCount ?? optMyFollowingCount));

      if (profileData?.profileKey === targetKey) {
        refreshProfileSilently(targetKey);
      } else if (profileData?.profileKey === myProfileKey) {
        refreshProfileSilently(myProfileKey);
      }

      loadProfilesList();
      if (feedScope === 'following') {
        loadPosts('following');
      }
      showToast(data.following ? `Following ${targetName || 'creator'}!` : `Unfollowed ${targetName || 'creator'}`);
    } catch (err: any) {
      applyFollowState(currentlyFollowing, baseFollowersCount, Number(knownSelf?.followingCount ?? profileData?.followingCount ?? 0));
      showToast(err.message, 'error');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDisplayName.trim()) {
      showToast('Display Name is required', 'error');
      return;
    }
    setSavingProfile(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/v1/social/profile', {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          profileKey: myProfileKey,
          displayName: editDisplayName.trim(),
          username: editUsername.trim(),
          bio: editBio.trim(),
          location: editLocation.trim()
        })
      });
      const updated = await res.json();
      if (!res.ok) throw new Error(updated.error || 'Failed to update profile');
      // Also persist selected Page Theme alongside profile details
      try {
        await fetch('/api/v1/social/profile/arrange', {
          method: 'PUT',
          headers,
          body: JSON.stringify({
            profileKey: myProfileKey,
            profileTheme: arrangeProfileTheme
          })
        });
      } catch { }
      setProfileData((prev: any) =>
        prev ? { ...prev, ...updated, profileTheme: arrangeProfileTheme } : updated
      );
      setAuthorName(updated.displayName);
      setEditDisplayName(updated.displayName || editDisplayName.trim());
      setEditUsername(updated.username || editUsername.trim());
      setProfilesList(prev =>
        prev.map(pr =>
          pr.profileKey === myProfileKey
            ? {
              ...pr,
              displayName: updated.displayName,
              username: updated.username,
              bio: updated.bio,
              location: updated.location
            }
            : pr
        )
      );
      setPosts(prev =>
        prev.map(p => ({
          ...p,
          ...(p.profileKey === myProfileKey
            ? { author_name: updated.displayName, author_username: updated.username }
            : {}),
          ...(Array.isArray(p.fusionPartners)
            ? {
              fusionPartners: p.fusionPartners.map((fp: any) =>
                fp.profileKey === myProfileKey
                  ? { ...fp, displayName: updated.displayName, username: updated.username }
                  : fp
              )
            }
            : {})
        }))
      );
      try {
        localStorage.setItem('pixlix_social_name', updated.displayName);
      } catch { }
      onUserUpdated?.({ name: updated.displayName, username: updated.username });
      onProfileMetaChange?.({
        profileKey: updated.profileKey || myProfileKey,
        username: updated.username,
        displayName: updated.displayName,
        role: updated.role
      });
      setEditingProfile(false);
      loadPosts();
      loadProfilesList();
      showToast(`Profile updated! User ID: ${updated.username}`);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const loadInbox = async (silent = false) => {
    if (!isLoggedIn) {
      setInboxThreads([]);
      setTotalUnread(0);
      return;
    }
    try {
      if (!silent) setLoadingInbox(true);
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/v1/social/messages/inbox?viewerKey=${encodeURIComponent(myProfileKey)}`, { headers, cache: 'no-store' });
      const data = await res.json();
      if (res.ok) {
        setInboxThreads(Array.isArray(data.threads) ? data.threads : []);
        setTotalUnread(data.totalUnread || 0);
      }
    } catch { } finally {
      if (!silent) setLoadingInbox(false);
    }
  };

  const loadChatThread = async (partnerKey: string, silent = false) => {
    if (!partnerKey) return;
    try {
      if (!silent) setLoadingChat(true);
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(
        `/api/v1/social/messages/thread/${encodeURIComponent(partnerKey)}?viewerKey=${encodeURIComponent(myProfileKey)}`,
        { headers, cache: 'no-store' }
      );
      const data = await res.json();
      if (activeChatPartnerRef.current && activeChatPartnerRef.current !== partnerKey) {
        return;
      }
      if (res.ok) {
        setChatError('');
        setChatPartner(data.partner || null);
        const incoming: any[] = Array.isArray(data.messages) ? data.messages : [];
        let shouldScroll = !silent;
        setChatMessages(prev => {
          const prevLast = prev[prev.length - 1]?.id;
          const nextLast = incoming[incoming.length - 1]?.id;
          if (incoming.length > prev.length || (nextLast && nextLast !== prevLast)) {
            shouldScroll = true;
          }
          return incoming;
        });
        setChatMode(data.chatMode === '24h' || data.chatMode === 'vanish' ? data.chatMode : 'normal');
        loadInbox(true);
        if (shouldScroll) {
          setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: silent ? 'smooth' : 'auto' }), 70);
        }
      } else {
        const errMsg = data?.error || 'Could not load chat';
        setChatError(errMsg);
        if (!silent) {
          showToast(errMsg, 'error');
          if (res.status === 401) onOpenLogin?.();
        }
      }
    } catch {
      if (!silent) {
        setChatError('Failed to connect to Ping server');
        showToast('Failed to load chat', 'error');
      }
    } finally {
      if (!silent) setLoadingChat(false);
    }
  };

  const cleanupVanishChat = async (partnerKey: string | null) => {
    if (!partnerKey || !myProfileKey) return;
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      await fetch(`/api/v1/social/messages/thread/${encodeURIComponent(partnerKey)}/vanish-cleanup`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ viewerKey: myProfileKey })
      });
    } catch { }
  };

  const openChatWith = async (partnerKey: string) => {
    if (!isLoggedIn) {
      showToast('Please log in to send Ping messages.', 'error');
      onOpenLogin?.();
      return;
    }
    if (!partnerKey || partnerKey === myProfileKey) return;
    if (activeChatPartnerKey && activeChatPartnerKey !== partnerKey && chatMode === 'vanish') {
      await cleanupVanishChat(activeChatPartnerKey);
    }
    const knownProfile = profilesList.find(p => p.profileKey === partnerKey) || inboxThreads.find(t => t.partnerKey === partnerKey);
    if (knownProfile) {
      setChatPartner({
        profileKey: partnerKey,
        displayName: knownProfile.displayName,
        username: knownProfile.username,
        role: knownProfile.role,
        avatarUrl: knownProfile.avatarUrl,
        isFollowing: Boolean(knownProfile.isFollowing)
      });
    }
    setChatError('');
    setEditingDm(null);
    setChatInput('');
    if (activeChatPartnerRef.current !== partnerKey) {
      setChatMessages([]);
    }
    activeChatPartnerRef.current = partnerKey;
    setActiveProfileKey(null);
    setFeedScope('messages');
    setActiveChatPartnerKey(partnerKey);
    await loadChatThread(partnerKey);
    setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
  };

  const handleCloseActiveChat = async () => {
    const prevKey = activeChatPartnerKey;
    if (prevKey && chatMode === 'vanish') {
      await cleanupVanishChat(prevKey);
    }
    setEditingDm(null);
    setChatInput('');
    setActiveChatPartnerKey(null);
    loadInbox(true);
  };

  const handleChangeChatMode = async (nextMode: ChatThreadMode) => {
    if (!activeChatPartnerKey || nextMode === chatMode) return;
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/v1/social/messages/thread/${encodeURIComponent(activeChatPartnerKey)}/mode`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ viewerKey: myProfileKey, mode: nextMode })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update chat mode');
      setChatMode(data.chatMode || nextMode);
      if (data.vanishedCleared > 0) {
        setChatMessages(prev => prev.filter(m => !(m.chatMode === 'vanish' && m.read_at)));
      }
      loadInbox(true);
      showToast(
        nextMode === 'vanish'
          ? 'Vanish Mode enabled'
          : nextMode === '24h'
            ? '24 hr Disappearing Mode enabled'
            : 'Normal chat mode enabled'
      );
    } catch (err: any) {
      showToast(err.message || 'Could not change chat mode', 'error');
    }
  };

  const handleSendMessage = async (
    e: React.FormEvent,
    extra?: { file?: File | null; location?: ChatLocationPayload | null }
  ) => {
    e.preventDefault();
    const text = chatInput.trim();
    const attachFile = extra?.file || null;
    const shareLocation = extra?.location || null;
    if ((!text && !attachFile && !shareLocation) || !activeChatPartnerKey || sendingMsg) return;
    if (!token) {
      const msg = 'Session expired. Please sign in again to send Pings.';
      setChatError(msg);
      showToast(msg, 'error');
      onOpenLogin?.();
      return;
    }
    setChatError('');
    setSendingMsg(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

      if (editingDm) {
        if (!text) return;
        const res = await fetch(`/api/v1/social/messages/${encodeURIComponent(editingDm.id)}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({ actorKey: myProfileKey, body: text })
        });
        const updated = await res.json();
        if (!res.ok) {
          if (res.status === 401) onOpenLogin?.();
          throw new Error(updated.error || 'Failed to edit ping');
        }
        setChatMessages(prev => prev.map(m => (m.id === editingDm.id ? updated : m)));
        setEditingDm(null);
        setChatInput('');
        loadInbox(true);
        showToast('Message edited');
        return;
      }

      const myName = (authorName || currentUser?.name || 'PixLix Member').trim();
      let res: Response;
      if (attachFile) {
        const isImgAttach = String(attachFile.type || '').startsWith('image/');
        const finalAttach = isImgAttach && isRemoteVercelHost() && attachFile.size > 2.9 * 1024 * 1024
          ? await compressImageForUpload(attachFile, { maxEdge: 2560, targetMaxBytes: 2.8 * 1024 * 1024, quality: 0.92, minQuality: 0.82 })
          : attachFile;
        const fd = new FormData();
        fd.append('file', finalAttach);
        fd.append('senderKey', myProfileKey);
        fd.append('senderName', myName);
        fd.append('recipientKey', activeChatPartnerKey);
        fd.append('recipientName', chatPartner?.displayName || 'PixLix Member');
        fd.append('body', text);
        fd.append('chatMode', chatMode);
        if (shareLocation) fd.append('location', JSON.stringify(shareLocation));
        res = await fetch('/api/v1/social/messages', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: fd
        });
      } else {
        res = await fetch('/api/v1/social/messages', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            senderKey: myProfileKey,
            senderName: myName,
            recipientKey: activeChatPartnerKey,
            recipientName: chatPartner?.displayName || 'PixLix Member',
            body: text,
            location: shareLocation || undefined,
            chatMode
          })
        });
      }
      const created = await res.json();
      if (!res.ok) {
        if (res.status === 401) onOpenLogin?.();
        throw new Error(created.error || 'Failed to send ping');
      }
      setChatInput('');
      setPingEmojiOpen(false);
      setChatMessages(prev => [...prev, created]);
      loadInbox(true);
      setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    } catch (err: any) {
      const errMsg = err.message || 'Could not send ping';
      setChatError(errMsg);
      showToast(errMsg, 'error');
    } finally {
      setSendingMsg(false);
    }
  };

  const stopRingTone = () => {
    if (incomingRingTimeoutRef.current) {
      clearTimeout(incomingRingTimeoutRef.current);
      incomingRingTimeoutRef.current = null;
    }
    try {
      ringToneStopRef.current?.();
    } catch { }
    ringToneStopRef.current = null;
  };

  const startRingTone = (mode: 'incoming' | 'outgoing') => {
    stopRingTone();
    try {
      const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      let stopped = false;
      let currentOsc: OscillatorNode | null = null;
      let currentGain: GainNode | null = null;
      let maxSafetyTimer: ReturnType<typeof setTimeout> | null = null;

      const playPulse = () => {
        if (stopped || ctx.state === 'closed') return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        currentOsc = osc;
        currentGain = gain;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(mode === 'incoming' ? 523.25 : 440, now);
        if (mode === 'incoming') {
          osc.frequency.setValueAtTime(659.25, now + 0.16);
        }
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(mode === 'incoming' ? 0.08 : 0.035, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + (mode === 'incoming' ? 0.45 : 0.65));
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.onended = () => {
          if (currentOsc === osc) currentOsc = null;
          if (currentGain === gain) currentGain = null;
        };
        osc.start(now);
        osc.stop(now + 0.7);
      };

      const interval = setInterval(playPulse, mode === 'incoming' ? 2200 : 2800);
      const stopAll = () => {
        if (stopped) return;
        stopped = true;
        clearInterval(interval);
        if (maxSafetyTimer) {
          clearTimeout(maxSafetyTimer);
          maxSafetyTimer = null;
        }
        try {
          if (currentGain && ctx.state !== 'closed') {
            currentGain.gain.cancelScheduledValues(ctx.currentTime);
            currentGain.gain.setValueAtTime(0.0001, ctx.currentTime);
          }
          currentOsc?.stop();
        } catch { }
        currentOsc = null;
        currentGain = null;
        try { ctx.close(); } catch { }
      };
      // Hard fail-safe cap at 45s so ringtone can never continue indefinitely
      maxSafetyTimer = setTimeout(stopAll, 45500);
      ringToneStopRef.current = stopAll;

      ctx.resume?.().then(() => {
        if (!stopped) playPulse();
      }).catch(() => {});
    } catch { }
  };

  const applySpeakerOutput = async (speakerOn: boolean) => {
    const targets: Array<HTMLMediaElement | null> = [remoteAudioRef.current, remoteVideoRef.current];
    const targetVolume = speakerOn ? 1.0 : 0.72;
    for (const el of targets) {
      if (!el) continue;
      try {
        el.volume = targetVolume;
      } catch { }
    }
    try {
      if (navigator.mediaDevices?.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const outputs = devices.filter(d => d.kind === 'audiooutput');
        if (outputs.length > 0) {
          const preferred = speakerOn
            ? outputs.find(d => /speaker|loud|built-in|default/i.test(d.label)) || outputs.find(d => d.deviceId === 'default') || outputs[0]
            : outputs.find(d => /earpiece|handset|receiver|phone/i.test(d.label)) || outputs.find(d => d.deviceId === 'communications') || outputs.find(d => d.deviceId === 'default') || outputs[0];
          if (preferred?.deviceId) {
            for (const el of targets) {
              const mediaEl = el as (HTMLMediaElement & { setSinkId?: (id: string) => Promise<void> }) | null;
              if (mediaEl && typeof mediaEl.setSinkId === 'function') {
                mediaEl.setSinkId(preferred.deviceId).catch(() => { });
              }
            }
          }
        }
      }
    } catch { }
  };

  const attachCallMediaElements = () => {
    if (localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.muted = true;
      if (localVideoRef.current.srcObject !== localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      localVideoRef.current.play?.().catch(() => {});
    }
    if (remoteVideoRef.current && remoteStreamRef.current) {
      remoteVideoRef.current.muted = false;
      if (remoteVideoRef.current.srcObject !== remoteStreamRef.current) {
        remoteVideoRef.current.srcObject = remoteStreamRef.current;
      }
      remoteVideoRef.current.play?.().catch(() => {});
    }
    if (remoteAudioRef.current && remoteStreamRef.current) {
      if (remoteAudioRef.current.srcObject !== remoteStreamRef.current) {
        remoteAudioRef.current.srcObject = remoteStreamRef.current;
      }
      remoteAudioRef.current.play?.().catch(() => {});
    }
    void applySpeakerOutput(isSpeakerOn);
  };

  const stopCallResources = (deferPcClose = false) => {
    stopRingTone();
    incomingRingIdRef.current = null;
    if (iceFlushTimerRef.current) {
      clearTimeout(iceFlushTimerRef.current);
      iceFlushTimerRef.current = null;
    }
    if (disconnectGraceTimerRef.current) {
      clearTimeout(disconnectGraceTimerRef.current);
      disconnectGraceTimerRef.current = null;
    }
    if (callDurationTimerRef.current) {
      clearInterval(callDurationTimerRef.current);
      callDurationTimerRef.current = null;
    }
    if (callRingTimeoutRef.current) {
      clearTimeout(callRingTimeoutRef.current);
      callRingTimeoutRef.current = null;
    }
    const dc = callDataChannelRef.current;
    callDataChannelRef.current = null;
    if (peerConnRef.current) {
      const pcToClose = peerConnRef.current;
      peerConnRef.current = null;
      try {
        pcToClose.onicecandidate = null;
        pcToClose.ontrack = null;
        pcToClose.oniceconnectionstatechange = null;
        pcToClose.onconnectionstatechange = null;
        pcToClose.ondatachannel = null;
        if (deferPcClose && dc?.readyState === 'open') {
          setTimeout(() => {
            try { dc.close(); } catch { }
            try { pcToClose.close(); } catch { }
          }, 120);
        } else {
          try { dc?.close(); } catch { }
          pcToClose.close();
        }
      } catch { }
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(t => {
        try { t.stop(); } catch { }
      });
      localStreamRef.current = null;
    }
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach(t => {
        try { t.stop(); } catch { }
      });
      remoteStreamRef.current = null;
    }
    processedIceCountRef.current = 0;
    appliedAnswerRef.current = false;
    pendingLocalIceRef.current = [];
    pendingRemoteIceRef.current = [];
    iceRestartedRef.current = false;
    setIsMicMuted(false);
    setIsCamOff(false);
    setRemoteCamOff(false);
    setIsSpeakerOn(false);
    setCallDurationSec(0);
    setCallConnState('new');
  };

  const endCallSession = async (reason: 'ended' | 'declined' | 'missed' = 'ended', explicitCallId?: string, partnerToRefresh?: string) => {
    callAbortedRef.current = true;
    const cid = explicitCallId || activeCallRef.current?.id;
    markCallDismissed(cid);
    markCallDismissed(incomingRingIdRef.current);
    const pKey = partnerToRefresh || activeCallRef.current?.peer?.profileKey;
    const dur = callDurationSecRef.current;

    // Notify peer immediately over P2P DataChannel (~15ms) before tearing down the socket
    let sentP2pHangup = false;
    try {
      if (callDataChannelRef.current?.readyState === 'open') {
        callDataChannelRef.current.send(JSON.stringify({ type: 'hangup', reason }));
        sentP2pHangup = true;
      }
    } catch { }

    stopCallResources(sentP2pHangup);
    setActiveCall(null);
    setIncomingCall(null);

    if (cid && token) {
      try {
        await fetch(`/api/v1/social/calls/${encodeURIComponent(cid)}/end`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ reason, durationSeconds: dur }),
          keepalive: true
        });
      } catch { }
    }
    if (pKey && activeChatPartnerKey === pKey) {
      loadChatThread(pKey, true);
    }
    loadInbox(true);
    loadNotifications(true);
  };

  const drainPendingRemoteIce = async (pc: RTCPeerConnection) => {
    if (!pc.remoteDescription || pendingRemoteIceRef.current.length === 0) return;
    const buffered = [...pendingRemoteIceRef.current];
    pendingRemoteIceRef.current = [];
    for (const c of buffered) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(c));
      } catch { }
    }
  };

  const enqueueOrAddRemoteIce = async (pc: RTCPeerConnection, cand: any) => {
    if (!cand) return;
    if (!pc.remoteDescription) {
      pendingRemoteIceRef.current.push(cand);
      return;
    }
    try {
      await pc.addIceCandidate(new RTCIceCandidate(cand));
    } catch { }
  };

  const buildPeerConnection = (getCallId: () => string, isOfferer = false) => {
    const pc = new RTCPeerConnection({
      iceServers: [
        {
          urls: [
            'stun:stun.l.google.com:19302',
            'stun:stun1.l.google.com:19302',
            'stun:stun.cloudflare.com:3478'
          ]
        }
      ],
      bundlePolicy: 'max-bundle',
      rtcpMuxPolicy: 'require',
      iceCandidatePoolSize: 6
    });
    const rStream = new MediaStream();
    remoteStreamRef.current = rStream;

    const attachCtrlChannel = (dc: RTCDataChannel) => {
      callDataChannelRef.current = dc;
      dc.onopen = () => {
        try {
          dc.send(JSON.stringify({ type: 'mediaState', camOff: !(localStreamRef.current?.getVideoTracks()?.some(t => t.enabled)) }));
        } catch { }
      };
      dc.onmessage = (msgEv) => {
        try {
          const payload = JSON.parse(String(msgEv.data || '{}'));
          if (payload?.type === 'hangup') {
            const cid = activeCallRef.current?.id || getCallId();
            const pKey = activeCallRef.current?.peer?.profileKey;
            markCallDismissed(cid);
            stopCallResources(false);
            setActiveCall(null);
            setIncomingCall(null);
            showToast(payload.reason === 'declined' ? 'Call declined.' : 'Call ended.');
            if (pKey && activeChatPartnerKey === pKey) loadChatThread(pKey, true);
            loadInbox(true);
            loadNotifications(true);
          } else if (payload?.type === 'callType' && payload.callType === 'video') {
            setIsSpeakerOn(true);
            setRemoteCamOff(false);
            setActiveCall(curr => (curr ? { ...curr, callType: 'video' } : curr));
          } else if (payload?.type === 'mediaState' && typeof payload.camOff === 'boolean') {
            setRemoteCamOff(payload.camOff);
          }
        } catch { }
      };
    };

    if (isOfferer) {
      try {
        attachCtrlChannel(pc.createDataChannel('call-ctrl', { ordered: true }));
      } catch { }
    } else {
      pc.ondatachannel = (ev) => {
        if (ev.channel?.label === 'call-ctrl') attachCtrlChannel(ev.channel);
      };
    }

    pc.ontrack = (ev) => {
      ev.streams?.[0]?.getTracks().forEach(tr => {
        if (!rStream.getTracks().some(existing => existing.id === tr.id)) {
          rStream.addTrack(tr);
        }
      });
      if (ev.track && !rStream.getTracks().some(existing => existing.id === ev.track.id)) {
        rStream.addTrack(ev.track);
      }
      if (ev.track?.kind === 'video') {
        ev.track.onunmute = () => {
          setActiveCall(curr => (curr && curr.callType !== 'video' ? { ...curr, callType: 'video' } : curr));
          attachCallMediaElements();
        };
      }
      attachCallMediaElements();
    };

    const scheduleDisconnectCheck = () => {
      if (disconnectGraceTimerRef.current) return;
      disconnectGraceTimerRef.current = setTimeout(async () => {
        disconnectGraceTimerRef.current = null;
        const currCall = activeCallRef.current;
        if (!currCall?.id) return;
        const connSt = pc.connectionState;
        const iceSt = pc.iceConnectionState;
        if (connSt === 'closed' || connSt === 'failed' || iceSt === 'failed' || iceSt === 'closed' || iceSt === 'disconnected') {
          try {
            if (token) {
              const checkRes = await fetch(`/api/v1/social/calls/${encodeURIComponent(currCall.id)}`, {
                headers: { Authorization: `Bearer ${token}` },
                cache: 'no-store'
              });
              const checkData = await checkRes.json().catch(() => ({}));
              const st = checkData?.call?.status;
              if (st === 'ended' || st === 'declined' || st === 'missed' || connSt === 'closed' || connSt === 'failed' || iceSt === 'failed') {
                markCallDismissed(currCall.id);
                stopCallResources(false);
                setActiveCall(null);
                setIncomingCall(null);
                showToast('Call ended.');
                return;
              }
            }
          } catch { }
        }
      }, 2500);
    };

        pc.oniceconnectionstatechange = () => {
      const state = pc.iceConnectionState;
      setCallConnState(state);
      if (state === 'connected' || state === 'completed') {
        if (disconnectGraceTimerRef.current) {
          clearTimeout(disconnectGraceTimerRef.current);
          disconnectGraceTimerRef.current = null;
        }
        stopRingTone();
        iceRestartedRef.current = false;
        // Favor smooth fluid motion over frame drops under varying mobile bandwidth
        try {
          pc.getSenders().forEach(sender => {
            if (sender.track?.kind === 'video' && typeof sender.getParameters === 'function' && typeof sender.setParameters === 'function') {
              const params = sender.getParameters();
              (params as any).degradationPreference = 'balanced';
              sender.setParameters(params).catch(() => {});
            }
          });
        } catch { }
        attachCallMediaElements();
      } else if (state === 'disconnected') {
        scheduleDisconnectCheck();
        if (!iceRestartedRef.current && typeof pc.restartIce === 'function') {
          iceRestartedRef.current = true;
          try {
            pc.restartIce();
            if (activeCallRef.current?.direction === 'outgoing' && getCallId() && token) {
              pc.createOffer({ iceRestart: true })
                .then(offer => pc.setLocalDescription(offer))
                .then(() => {
                  const cid = getCallId();
                  if (!cid || !pc.localDescription) return;
                  return fetch(`/api/v1/social/calls/${encodeURIComponent(cid)}/signal`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                    body: JSON.stringify({ offerSdp: pc.localDescription })
                  });
                })
                .catch(() => {});
            }
          } catch { }
        }
      } else if (state === 'failed' || state === 'closed') {
        scheduleDisconnectCheck();
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        if (disconnectGraceTimerRef.current) {
          clearTimeout(disconnectGraceTimerRef.current);
          disconnectGraceTimerRef.current = null;
        }
        setCallConnState('connected');
        stopRingTone();
        attachCallMediaElements();
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'closed' || pc.connectionState === 'disconnected') {
        if (pc.connectionState === 'failed') setCallConnState('failed');
        scheduleDisconnectCheck();
      }
    };

    pc.onicecandidate = (ev) => {
      if (!ev.candidate || !token) return;
      const cand = ev.candidate.toJSON();
      pendingLocalIceRef.current.push(cand);
      const cid = getCallId();
      if (!cid) return;
      if (!iceFlushTimerRef.current) {
        iceFlushTimerRef.current = setTimeout(() => {
          iceFlushTimerRef.current = null;
          const batchId = getCallId();
          if (!batchId || pendingLocalIceRef.current.length === 0) return;
          const batch = pendingLocalIceRef.current.splice(0, 60);
          fetch(`/api/v1/social/calls/${encodeURIComponent(batchId)}/signal`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ candidates: batch })
          }).catch(() => { });
        }, 25);
      }
    };

    return pc;
  };

  const startCallTimer = () => {
    stopRingTone();
    if (callRingTimeoutRef.current) {
      clearTimeout(callRingTimeoutRef.current);
      callRingTimeoutRef.current = null;
    }
    if (callDurationTimerRef.current) clearInterval(callDurationTimerRef.current);
    setCallDurationSec(0);
    callDurationTimerRef.current = setInterval(() => {
      setCallDurationSec(s => s + 1);
    }, 1000);
  };

  const acquireCallMediaStream = async (callType: 'audio' | 'video', fallbackMsg: string): Promise<MediaStream> => {
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: callType === 'video' ? { facingMode: 'user', width: { ideal: 960, max: 1280 }, height: { ideal: 540, max: 720 }, frameRate: { ideal: 30, max: 30 } } : false
      });
    } catch (mediaErr: any) {
      if (
        callType === 'video' &&
        (mediaErr?.name === 'NotFoundError' || mediaErr?.name === 'NotReadableError' || mediaErr?.name === 'OverconstrainedError')
      ) {
        const audioOnlyStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false
        });
        setIsCamOff(true);
        showToast(fallbackMsg);
        return audioOnlyStream;
      }
      throw mediaErr;
    }
  };

  const handleStartCall = async (partner: any, callType: 'audio' | 'video') => {
    if (!isLoggedIn || !token) {
      showToast('Please log in to start Voice or Video calls.', 'error');
      onOpenLogin?.();
      return;
    }
    if (!partner?.profileKey || partner.profileKey === myProfileKey || activeCallRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast('Microphone/camera access requires HTTPS or localhost.', 'error');
      return;
    }

    callAbortedRef.current = false;
    stopCallResources();
    let callIdBox = '';
    setCallFacingMode('user');
    setIsSpeakerOn(callType === 'video');
    setIsCamOff(callType !== 'video');
    setActiveCall({
      id: '',
      callType,
      direction: 'outgoing',
      status: 'connecting',
      peer: {
        profileKey: partner.profileKey,
        displayName: partner.displayName,
        username: partner.username,
        avatarUrl: partner.avatarUrl
      }
    });

    try {
      const stream = await acquireCallMediaStream(callType, 'Camera unavailable — joined with voice audio only.');

      if (callAbortedRef.current) {
        stream.getTracks().forEach(t => { try { t.stop(); } catch { } });
        return;
      }
      localStreamRef.current = stream;

      const pc = buildPeerConnection(() => callIdBox, true);
      peerConnRef.current = pc;
      stream.getTracks().forEach(track => pc.addTrack(track, stream));
      // Pre-allocate video transceiver on voice calls so either side can turn on video mid-call via replaceTrack
      if (callType !== 'video' && !stream.getVideoTracks().length && typeof pc.addTransceiver === 'function') {
        try {
          pc.addTransceiver('video', { direction: 'sendrecv' });
        } catch { }
      }
      attachCallMediaElements();

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      const res = await fetch('/api/v1/social/calls/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          calleeKey: partner.profileKey,
          callType,
          offerSdp: pc.localDescription
        })
      });
      const data = await res.json();
      if (!res.ok || !data.call?.id) {
        throw new Error(data.error || 'Could not start call');
      }

      callIdBox = data.call.id;
      if (callAbortedRef.current) {
        endCallSession('missed', callIdBox, partner.profileKey);
        return;
      }

      setActiveCall(curr => (curr ? { ...curr, id: callIdBox, status: 'ringing' } : curr));
      startRingTone('outgoing');

      callRingTimeoutRef.current = setTimeout(() => {
        if (activeCallRef.current?.id === callIdBox && activeCallRef.current?.status !== 'active') {
          showToast('No answer — marked as missed call.');
          endCallSession('missed', callIdBox, partner.profileKey);
        }
      }, 45000);

      const queued = [...pendingLocalIceRef.current];
      pendingLocalIceRef.current = [];
      if (queued.length > 0) {
        fetch(`/api/v1/social/calls/${encodeURIComponent(callIdBox)}/signal`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ candidates: queued })
        }).catch(() => { });
      }
    } catch (err: any) {
      stopCallResources();
      setActiveCall(null);
      showToast(
        err?.name === 'NotAllowedError'
          ? 'Microphone or camera permission denied.'
          : err?.name === 'NotFoundError'
            ? 'No microphone or camera detected on this device.'
            : err?.message || 'Unable to start call',
        'error'
      );
    }
  };

  const handleAcceptIncomingCall = async (inc: any) => {
    if (!inc?.id || !token) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast('Microphone/camera access requires HTTPS or localhost.', 'error');
      return;
    }

    callAbortedRef.current = false;
    markCallDismissed(inc.id);
    stopCallResources();
    setIncomingCall(null);
    const callType: 'audio' | 'video' = inc.callType === 'video' ? 'video' : 'audio';
    setIsSpeakerOn(callType === 'video');
    setIsCamOff(callType !== 'video');
    setActiveCall({
      id: inc.id,
      callType,
      direction: 'incoming',
      status: 'connecting',
      peer: inc.caller
    });

    try {
      const stream = await acquireCallMediaStream(callType, 'Camera unavailable — answering with voice audio only.');
      if (callAbortedRef.current) {
        stream.getTracks().forEach(t => { try { t.stop(); } catch { } });
        return;
      }
      localStreamRef.current = stream;

      const pc = buildPeerConnection(() => inc.id, false);
      peerConnRef.current = pc;
      stream.getTracks().forEach(track => pc.addTrack(track, stream));
      attachCallMediaElements();

      let latestCall = inc;
      if (!latestCall.offerSdp) {
        try {
          const freshRes = await fetch(`/api/v1/social/calls/${encodeURIComponent(inc.id)}`, {
            headers: { Authorization: `Bearer ${token}` },
            cache: 'no-store'
          });
          const freshData = await freshRes.json();
          if (freshRes.ok && freshData.call) latestCall = freshData.call;
        } catch { }
      }

      if (latestCall.status && latestCall.status !== 'ringing') {
        throw new Error('Call ended before answering');
      }

      if (latestCall.offerSdp) {
        await pc.setRemoteDescription(new RTCSessionDescription(latestCall.offerSdp));
        if (typeof pc.getTransceivers === 'function') {
          pc.getTransceivers().forEach(tr => {
            if (tr.receiver?.track?.kind === 'video' && (tr.direction === 'recvonly' || tr.direction === 'inactive')) {
              try {
                tr.direction = 'sendrecv';
              } catch { }
            }
          });
        }
        await drainPendingRemoteIce(pc);
      }
      if (Array.isArray(latestCall.callerIce)) {
        for (const c of latestCall.callerIce) {
          await enqueueOrAddRemoteIce(pc, c);
        }
        processedIceCountRef.current = latestCall.callerIce.length;
      }

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      const res = await fetch(`/api/v1/social/calls/${encodeURIComponent(inc.id)}/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ answerSdp: pc.localDescription })
      });
      if (!res.ok) throw new Error('Call ended before answering');

      appliedAnswerRef.current = true;
      setActiveCall(curr => (curr ? { ...curr, status: 'active' } : curr));
      startCallTimer();
    } catch (err: any) {
      showToast(err?.message || 'Could not join call', 'error');
      await endCallSession('ended', inc.id, inc.caller?.profileKey);
    }
  };

  const handleDeclineIncomingCall = async (inc: any) => {
    if (!inc?.id) {
      incomingRingIdRef.current = null;
      stopRingTone();
      setIncomingCall(null);
      return;
    }
    markCallDismissed(inc.id);
    incomingRingIdRef.current = null;
    stopRingTone();
    setIncomingCall(null);
    await endCallSession('declined', inc.id, inc.caller?.profileKey);
  };

  const toggleCallMic = () => {
    const nextMuted = !isMicMuted;
    localStreamRef.current?.getAudioTracks().forEach(t => {
      t.enabled = !nextMuted;
    });
    setIsMicMuted(nextMuted);
  };

  const toggleCallSpeaker = () => {
    const nextSpeaker = !isSpeakerOn;
    setIsSpeakerOn(nextSpeaker);
    void applySpeakerOutput(nextSpeaker);
    showToast(nextSpeaker ? 'Loudspeaker on' : 'Loudspeaker off');
  };

  const toggleCallCamera = async () => {
    const currentVideoTracks = localStreamRef.current?.getVideoTracks() || [];
    if (currentVideoTracks.length === 0) {
      if (!navigator.mediaDevices?.getUserMedia || !activeCallRef.current) {
        showToast('Camera access requires HTTPS or localhost.', 'error');
        return;
      }
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: callFacingMode, width: { ideal: 960, max: 1280 }, height: { ideal: 540, max: 720 }, frameRate: { ideal: 30, max: 30 } },
          audio: false
        });
        const newTrack = camStream.getVideoTracks()[0];
        if (!newTrack) return;

        if (!localStreamRef.current) localStreamRef.current = new MediaStream();
        localStreamRef.current.addTrack(newTrack);

        const pc = peerConnRef.current;
        if (pc) {
          const videoTransceiver = typeof pc.getTransceivers === 'function'
            ? pc.getTransceivers().find(t => t.receiver?.track?.kind === 'video' || t.sender?.track?.kind === 'video')
            : null;
          if (videoTransceiver?.sender) {
            if (videoTransceiver.direction === 'recvonly' || videoTransceiver.direction === 'inactive') {
              try { videoTransceiver.direction = 'sendrecv'; } catch { }
            }
            await videoTransceiver.sender.replaceTrack(newTrack);
          } else {
            const sender = pc.getSenders().find(s => s.track?.kind === 'video');
            if (sender) {
              await sender.replaceTrack(newTrack);
            } else {
              pc.addTrack(newTrack, localStreamRef.current);
            }
          }
        }

        setIsCamOff(false);
        setIsSpeakerOn(true);
        setActiveCall(curr => (curr ? { ...curr, callType: 'video' } : curr));
        attachCallMediaElements();

        try {
          if (callDataChannelRef.current?.readyState === 'open') {
            callDataChannelRef.current.send(JSON.stringify({ type: 'callType', callType: 'video' }));
            callDataChannelRef.current.send(JSON.stringify({ type: 'mediaState', camOff: false }));
          }
        } catch { }
        const cid = activeCallRef.current?.id;
        if (cid && token) {
          fetch(`/api/v1/social/calls/${encodeURIComponent(cid)}/signal`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ callType: 'video' })
          }).catch(() => { });
        }
      } catch (err: any) {
        showToast(
          err?.name === 'NotAllowedError'
            ? 'Camera permission denied.'
            : 'Camera not available on this device.',
          'error'
        );
      }
      return;
    }

    const nextOff = !isCamOff;
    currentVideoTracks.forEach(t => {
      t.enabled = !nextOff;
    });
    setIsCamOff(nextOff);
    try {
      if (callDataChannelRef.current?.readyState === 'open') {
        callDataChannelRef.current.send(JSON.stringify({ type: 'mediaState', camOff: nextOff }));
      }
    } catch { }
    if (!nextOff && activeCallRef.current?.callType !== 'video') {
      setIsSpeakerOn(true);
      setActiveCall(curr => (curr ? { ...curr, callType: 'video' } : curr));
      const cid = activeCallRef.current?.id;
      if (cid && token) {
        fetch(`/api/v1/social/calls/${encodeURIComponent(cid)}/signal`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ callType: 'video' })
        }).catch(() => { });
      }
    }
  };

  const switchCallCamera = async () => {
    if (!activeCall || activeCall.callType !== 'video' || !navigator.mediaDevices?.getUserMedia) return;
    const nextMode: 'user' | 'environment' = callFacingMode === 'user' ? 'environment' : 'user';
    try {
      const newCamStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: nextMode }, audio: false });
      const newTrack = newCamStream.getVideoTracks()[0];
      if (!newTrack) return;
      const oldTrack = localStreamRef.current?.getVideoTracks()[0];
      const sender = peerConnRef.current?.getSenders().find(s => s.track?.kind === 'video');
      if (sender) await sender.replaceTrack(newTrack);
      if (oldTrack && localStreamRef.current) {
        localStreamRef.current.removeTrack(oldTrack);
        oldTrack.stop();
        localStreamRef.current.addTrack(newTrack);
      }
      setCallFacingMode(nextMode);
      setIsCamOff(false);
      attachCallMediaElements();
    } catch {
      showToast('Could not switch camera on this device.', 'error');
    }
  };

  useEffect(() => {
    attachCallMediaElements();
  }, [activeCall?.status, activeCall?.callType, isCamOff, isSpeakerOn]);

  useEffect(() => {
    if (!isLoggedIn || !token || activeCall?.id) return;
    let cancelled = false;
    const clearIncomingRingState = () => {
      if (incomingRingIdRef.current) {
        incomingRingIdRef.current = null;
      }
      stopRingTone();
      setIncomingCall(null);
    };
    const pollIncoming = async () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden' && !incomingRingIdRef.current) {
        return;
      }
      try {
        const res = await fetch('/api/v1/social/calls/incoming', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store'
        });
        const data = await res.json();
        if (cancelled || activeCallRef.current?.id || !res.ok) return;
        const nextCall = data.call || null;
        if (!nextCall?.id || dismissedCallIdsRef.current.has(nextCall.id)) {
          clearIncomingRingState();
          return;
        }
        const startedMs = Date.parse(String(nextCall.startedAt || ''));
        const elapsedMs = Number.isFinite(startedMs) ? Math.max(0, Date.now() - startedMs) : 0;
        if (elapsedMs >= 45000) {
          markCallDismissed(nextCall.id);
          clearIncomingRingState();
          fetch(`/api/v1/social/calls/${encodeURIComponent(nextCall.id)}/end`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ reason: 'missed', durationSeconds: 0 })
          }).catch(() => { });
          return;
        }

        setIncomingCall(nextCall);
        if (incomingRingIdRef.current !== nextCall.id) {
          incomingRingIdRef.current = nextCall.id;
          startRingTone('incoming');
          const remainingMs = Math.max(500, 45000 - elapsedMs);
          if (incomingRingTimeoutRef.current) clearTimeout(incomingRingTimeoutRef.current);
          incomingRingTimeoutRef.current = setTimeout(() => {
            markCallDismissed(nextCall.id);
            clearIncomingRingState();
            fetch(`/api/v1/social/calls/${encodeURIComponent(nextCall.id)}/end`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
              body: JSON.stringify({ reason: 'missed', durationSeconds: 0 })
            }).catch(() => { });
            showToast('Missed call');
          }, remainingMs);
        }
      } catch { }
    };
    pollIncoming();
    const t = setInterval(pollIncoming, 2200);
    document.addEventListener('visibilitychange', pollIncoming);
    return () => {
      cancelled = true;
      clearInterval(t);
      document.removeEventListener('visibilitychange', pollIncoming);
      if (incomingRingTimeoutRef.current) {
        clearTimeout(incomingRingTimeoutRef.current);
        incomingRingTimeoutRef.current = null;
      }
      if (!activeCallRef.current?.id) {
        incomingRingIdRef.current = null;
        stopRingTone();
      }
    };
  }, [isLoggedIn, token, activeCall?.id]);

  useEffect(() => {
    const cid = activeCall?.id;
    if (!cid || !token) return;
    let cancelled = false;
    const pollCallSignal = async () => {
      try {
        const res = await fetch(`/api/v1/social/calls/${encodeURIComponent(cid)}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store'
        });
        const data = await res.json();
        if (cancelled || !res.ok || !data.call) return;
        const c = data.call;

        if (c.status === 'ended' || c.status === 'declined' || c.status === 'missed') {
          markCallDismissed(cid);
          const pKey = activeCallRef.current?.peer?.profileKey;
          stopCallResources();
          setActiveCall(null);
          setIncomingCall(null);
          showToast(
            c.status === 'declined'
              ? 'Call declined.'
              : c.status === 'missed'
                ? 'Call missed.'
                : 'Call ended.'
          );
          if (pKey && activeChatPartnerKey === pKey) loadChatThread(pKey, true);
          loadInbox(true);
          loadNotifications(true);
          return;
        }

        if (c.callType === 'video' && activeCallRef.current?.callType !== 'video') {
          setIsSpeakerOn(true);
          setActiveCall(curr => (curr ? { ...curr, callType: 'video' } : curr));
        }

        const pc = peerConnRef.current;
        if (!pc) return;

        if (c.status === 'active' && c.answerSdp && !appliedAnswerRef.current && activeCallRef.current?.direction === 'outgoing') {
          appliedAnswerRef.current = true;
          await pc.setRemoteDescription(new RTCSessionDescription(c.answerSdp));
          await drainPendingRemoteIce(pc);
          setActiveCall(curr => (curr ? { ...curr, status: 'active' } : curr));
          startCallTimer();
        } else if (
          activeCallRef.current?.direction === 'incoming' &&
          c.offerSdp &&
          pc.signalingState === 'stable' &&
          pc.remoteDescription &&
          pc.remoteDescription.sdp !== c.offerSdp.sdp
        ) {
          await pc.setRemoteDescription(new RTCSessionDescription(c.offerSdp));
          const reAnswer = await pc.createAnswer();
          await pc.setLocalDescription(reAnswer);
          fetch(`/api/v1/social/calls/${encodeURIComponent(cid)}/signal`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ answerSdp: pc.localDescription })
          }).catch(() => {});
        } else if (
          activeCallRef.current?.direction === 'outgoing' &&
          appliedAnswerRef.current &&
          c.answerSdp &&
          pc.signalingState === 'have-local-offer' &&
          pc.remoteDescription?.sdp !== c.answerSdp.sdp
        ) {
          await pc.setRemoteDescription(new RTCSessionDescription(c.answerSdp));
          await drainPendingRemoteIce(pc);
        }

        const remoteIceList = activeCallRef.current?.direction === 'outgoing' ? c.calleeIce : c.callerIce;
        if (Array.isArray(remoteIceList) && remoteIceList.length > processedIceCountRef.current) {
          for (let i = processedIceCountRef.current; i < remoteIceList.length; i++) {
            await enqueueOrAddRemoteIce(pc, remoteIceList[i]);
          }
          processedIceCountRef.current = remoteIceList.length;
        }
      } catch { }
    };

    let timerId: ReturnType<typeof setTimeout> | null = null;
    const scheduleNext = () => {
      if (cancelled) return;
      const isConnected = peerConnRef.current?.connectionState === 'connected' || peerConnRef.current?.iceConnectionState === 'connected' || peerConnRef.current?.iceConnectionState === 'completed';
      timerId = setTimeout(async () => {
        await pollCallSignal();
        scheduleNext();
      }, isConnected ? 1000 : 220);
    };
    pollCallSignal().then(() => scheduleNext());
    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
    };
  }, [activeCall?.id, token]);

  useEffect(() => {
    return () => {
      stopCallResources();
    };
  }, []);

  const loadNotifications = async (silent = false, markRead = false) => {
    if (!isLoggedIn) {
      setNotifications([]);
      setNotifUnread(0);
      return;
    }
    try {
      if (!silent) setLoadingNotifs(true);
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(
        `/api/v1/social/notifications?viewerKey=${encodeURIComponent(myProfileKey)}`,
        { headers, cache: 'no-store' }
      );
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setNotifications(data.items);
        setNotifUnread(markRead ? 0 : (data.unreadCount || 0));
        if (markRead && (data.unreadCount || 0) > 0) {
          fetch('/api/v1/social/notifications/read', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...headers },
            body: JSON.stringify({ viewerKey: myProfileKey })
          }).catch(() => { });
        }
      } else if (!res.ok && !silent) {
        showToast(data?.error || 'Failed to load notifications', 'error');
      }
    } catch {
      if (!silent) showToast('Failed to load notifications', 'error');
    } finally {
      if (!silent) setLoadingNotifs(false);
    }
  };

  const openPostInVybe = (postId: string) => {
    setPendingVybeTargetId(postId);
    const vybePosts = posts.filter(p => p.type === 'video');
    const idx = vybePosts.findIndex(p => p.id === postId);
    setActiveVybeIndex(idx >= 0 ? idx : 0);
    setVybeMuted(false);
    setSearchQuery('');
    setActiveProfileKey(null);
    setEditingProfile(false);
    setFeedScope('clips');
  };

  useEffect(() => {
    if (feedScope === 'clips') {
      if (!pendingVybeTargetId) {
        setActiveVybeIndex(0);
      }
    }
    const identityKey = `${voterKey}|${myProfileKey}`;
    const tabParam = feedScope === 'following' ? 'following' : feedScope === 'fitcheck' ? 'fitcheck' : 'all';
    const now = Date.now();

    if (feedScope !== 'messages' && feedScope !== 'notifications') {
      const sameIdentity = lastFeedSyncRef.current.key === identityKey;
      const sameTab = lastFeedSyncRef.current.tab === tabParam;
      const isFresh = sameIdentity && sameTab && now - lastFeedSyncRef.current.at < 45000 && posts.length > 0;
      if (!isFresh) {
        loadFeedBootstrap(feedScope);
      }
    }

    const auxFresh = lastAuxSyncRef.current.key === identityKey && now - lastAuxSyncRef.current.at < 45000;
    if (feedScope === 'messages') {
      loadInbox(true);
      if (profilesList.length === 0) loadProfilesList();
    } else if (feedScope === 'notifications') {
      loadNotifications(false, true);
    } else {
      if (!auxFresh) {
        lastAuxSyncRef.current = { key: identityKey, at: now };
        loadInbox(true);
        loadNotifications(true, false);
      }
      if (feedScope === 'people' && profilesList.length === 0) {
        loadProfilesList();
      }
    }
  }, [voterKey, myProfileKey, feedScope]);

  useEffect(() => {
    if (feedScope !== 'messages' || !activeChatPartnerKey || chatMode !== 'vanish') return;
    return () => {
      cleanupVanishChat(activeChatPartnerKey);
    };
  }, [feedScope, activeChatPartnerKey, chatMode]);

  useEffect(() => {
    onChatOpenChange?.(feedScope === 'messages' && Boolean(activeChatPartnerKey));
    return () => onChatOpenChange?.(false);
  }, [feedScope, activeChatPartnerKey]);

  useEffect(() => {
    if (!editingProfile) {
      setUsernameCheck({ status: 'idle' });
      return;
    }
    const clean = editUsername.trim();
    if (!clean) {
      setUsernameCheck({ status: 'invalid', message: 'Username is required' });
      return;
    }
    const timer = setTimeout(async () => {
      setUsernameCheck({ status: 'checking' });
      try {
        const headers: Record<string, string> = {};
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch(
          `/api/v1/social/username-check?username=${encodeURIComponent(clean)}&viewerKey=${encodeURIComponent(myProfileKey)}`,
          { headers }
        );
        const data = await res.json();
        if (!data.valid) {
          setUsernameCheck({ status: 'invalid', message: data.error || 'Minimum 3 characters' });
        } else if (data.available) {
          setUsernameCheck({ status: 'available', message: `${data.username} is available (unique)` });
        } else {
          setUsernameCheck({ status: 'taken', message: `${data.username} is already taken`, suggestion: data.suggestion });
        }
      } catch {
        setUsernameCheck({ status: 'idle' });
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [editUsername, editingProfile, myProfileKey]);

  useEffect(() => {
    if (initialProfileKey) {
      openProfile(initialProfileKey, 'posts');
    }
  }, [initialProfileKey]);

  const activeMomentGroup = momentViewer ? momentGroups[momentViewer.groupIndex] : null;
  const activeMomentItem = activeMomentGroup ? activeMomentGroup.items?.[momentViewer!.itemIndex] : null;

  const goNextMoment = () => {
    setMomentViewer(curr => {
      if (!curr) return null;
      const grp = momentGroups[curr.groupIndex];
      if (!grp) return null;
      if (curr.itemIndex + 1 < (grp.items?.length || 0)) {
        return { groupIndex: curr.groupIndex, itemIndex: curr.itemIndex + 1 };
      }
      if (curr.groupIndex + 1 < momentGroups.length) {
        const nextGrp = momentGroups[curr.groupIndex + 1];
        const firstUnseen = (nextGrp?.items || []).findIndex((it: any) => !it.viewedByMe);
        return { groupIndex: curr.groupIndex + 1, itemIndex: firstUnseen >= 0 ? firstUnseen : 0 };
      }
      return null;
    });
  };

  const goPrevMoment = () => {
    setMomentViewer(curr => {
      if (!curr) return null;
      if (curr.itemIndex > 0) {
        return { groupIndex: curr.groupIndex, itemIndex: curr.itemIndex - 1 };
      }
      if (curr.groupIndex > 0) {
        const prevGrp = momentGroups[curr.groupIndex - 1];
        return {
          groupIndex: curr.groupIndex - 1,
          itemIndex: Math.max(0, (prevGrp?.items?.length || 1) - 1)
        };
      }
      return curr;
    });
  };

  const goNextMomentGroup = () => {
    setMomentViewer(curr => {
      if (!curr) return null;
      if (curr.groupIndex + 1 < momentGroups.length) {
        const nextGrp = momentGroups[curr.groupIndex + 1];
        const firstUnseen = (nextGrp?.items || []).findIndex((it: any) => !it.viewedByMe);
        return { groupIndex: curr.groupIndex + 1, itemIndex: firstUnseen >= 0 ? firstUnseen : 0 };
      }
      return null;
    });
  };

  const goPrevMomentGroup = () => {
    setMomentViewer(curr => {
      if (!curr) return null;
      if (curr.groupIndex > 0) {
        return { groupIndex: curr.groupIndex - 1, itemIndex: 0 };
      }
      return { groupIndex: 0, itemIndex: 0 };
    });
  };

  useEffect(() => {
    if (!activeMomentItem) return;

    // Immediately mark current story slide viewed in UI state so unseen tray ring updates smoothly
    const viewedId = activeMomentItem.id;
    const viewedGroupIdx = momentViewer?.groupIndex;
    setMomentGroups(prev => {
      const next = prev.map((g, gi) =>
        gi !== viewedGroupIdx
          ? g
          : {
            ...g,
            items: (g.items || []).map((it: any) =>
              it.id === viewedId ? { ...it, viewedByMe: true } : it
            ),
            hasUnseen: (g.items || []).some((it: any) => it.id !== viewedId && !it.viewedByMe)
          }
      );
      writeSocialCache(`pixligram_feed_moments_v1_${myProfileKey || 'anon'}`, next.slice(0, 30));
      return next;
    });

    // Record view on server & sync count
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    fetch(`/api/v1/social/moments/${viewedId}/view`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ viewerKey: myProfileKey })
    })
      .then(r => r.json())
      .then(data => {
        if (data?.viewsCount !== undefined) {
          setMomentGroups(prev =>
            prev.map((g, gi) =>
              gi !== viewedGroupIdx
                ? g
                : {
                  ...g,
                  items: (g.items || []).map((it: any) =>
                    it.id === viewedId ? { ...it, viewedByMe: true, viewsCount: data.viewsCount } : it
                  )
                }
            )
          );
        }
      })
      .catch(() => { });
  }, [activeMomentItem?.id]);

  const handleDeleteActiveMoment = async (momentItem: any) => {
    if (!window.confirm('Delete this Moment?')) return;
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const url = `/api/v1/social/moments/${momentItem.id}`;
      const res = await fetch(url, { method: 'DELETE', headers });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not delete moment');

      lastFeedSyncRef.current.at = 0;

      // Immediately update local moment groups & localStorage cache (and advance or close smoothly)
      setMomentGroups(prev => {
        const nextGroups = prev
          .map(g => ({ ...g, items: (g.items || []).filter((it: any) => it.id !== momentItem.id) }))
          .filter(g => g.items.length > 0);
        writeSocialCache(`pixligram_feed_moments_v1_${myProfileKey || 'anon'}`, nextGroups.slice(0, 30));

        setMomentViewer(curr => {
          if (!curr) return null;
          if (nextGroups.length === 0) return null;
          const nextGroupIdx = Math.min(curr.groupIndex, nextGroups.length - 1);
          const nextItems = nextGroups[nextGroupIdx]?.items || [];
          if (nextItems.length === 0) return null;
          return { groupIndex: nextGroupIdx, itemIndex: Math.min(curr.itemIndex, nextItems.length - 1) };
        });
        return nextGroups;
      });

      await loadMoments();
      showToast('Moment deleted.');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleSendMomentReply = async (e: React.FormEvent, customBody?: string) => {
    e.preventDefault();
    if (!activeMomentItem || sendingMomentReply) return;
    const text = (customBody !== undefined ? customBody : momentReplyText).trim();
    if (!text) return;
    if (activeMomentItem.profileKey === myProfileKey) return;

    setSendingMomentReply(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const myName = (authorName || currentUser?.name || 'PixLix Member').trim();
      const res = await fetch('/api/v1/social/messages', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          senderKey: myProfileKey,
          senderName: myName,
          recipientKey: activeMomentItem.profileKey,
          recipientName: activeMomentItem.author_name,
          body: `Replied to your Moment: ${text}`
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not send reply');
      if (customBody === undefined) setMomentReplyText('');
      loadInbox(true);
      showToast(`Sent to ${activeMomentItem.author_name}!`);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSendingMomentReply(false);
    }
  };

  useEffect(() => {
    if (feedScope !== 'messages') return;
    const interval = setInterval(() => {
      loadInbox(true);
      if (activeChatPartnerKey) loadChatThread(activeChatPartnerKey, true);
    }, 5000);
    return () => clearInterval(interval);
  }, [feedScope, activeChatPartnerKey, myProfileKey]);

  useEffect(() => {
    if (!isLoggedIn || !token) return;
    let lastAlertAt = Date.now();
    const refreshAlerts = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastAlertAt < 20000) return;
      lastAlertAt = now;
      loadNotifications(true, feedScope === 'notifications');
      loadMyEventLinksAndInvites();
    };
    const interval = setInterval(refreshAlerts, 30000);
    window.addEventListener('focus', refreshAlerts);
    document.addEventListener('visibilitychange', refreshAlerts);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', refreshAlerts);
      document.removeEventListener('visibilitychange', refreshAlerts);
    };
  }, [isLoggedIn, token, myProfileKey, feedScope]);

  useEffect(() => {
    if (composerOpen) {
      if (composerMode === 'moment' && composerAspect === 'auto') setComposerAspect('9:16');
      if (profilesList.length === 0) loadProfilesList();
    }
  }, [composerOpen, composerMode]);

  const getMomentStatusForProfile = (targetKey?: string) => {
    if (!targetKey) return { groupIndex: -1, hasMoment: false, hasUnseen: false, count: 0 };
    const idx = momentGroups.findIndex(g => g.profileKey === targetKey && (g.items?.length || 0) > 0);
    if (idx === -1) return { groupIndex: -1, hasMoment: false, hasUnseen: false, count: 0 };
    const grp = momentGroups[idx];
    return {
      groupIndex: idx,
      hasMoment: true,
      hasUnseen: Boolean(grp?.hasUnseen),
      count: grp?.items?.length || 0
    };
  };

  const resetStoryFields = () => {
    setStoryText('');
    setStoryFont('classic');
    setStoryColor('#ffffff');
    setStoryTextBg('pill');
    setStoryTextPos('center');
    setStoryMentions([]);
    setStoryMentionInput('');
    setStoryMusicMood('');
    setFusionPartners([]);
    setFusionInput('');
    setMobileComposerTool('none');
  };

  const openPostById = async (postId: string) => {
    if (!postId) return;
    const existing = posts.find(p => p.id === postId);
    if (existing) {
      if (existing.type === 'video') openPostInVybe(existing.id);
      else openPostModal(existing, 0, false);
      return;
    }
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/v1/social/posts/${encodeURIComponent(postId)}`, { headers, cache: 'no-store' });
      const data = await res.json();
      const loadedPost = data?.post || (data?.id ? data : null);
      if (!res.ok || !loadedPost) {
        showToast(data?.error || 'Post is no longer available.', 'error');
        return;
      }
      setPosts(prev => (prev.some(p => p.id === loadedPost.id) ? prev : [loadedPost, ...prev]));
      if (loadedPost.type === 'video') openPostInVybe(loadedPost.id);
      else openPostModal(loadedPost, 0, false);
    } catch {
      showToast('Could not load post.', 'error');
    }
  };

  const handleAddFusionPartner = async (partner: { profileKey?: string; username: string; displayName?: string }) => {
    const cleanHandle = String(partner.username || '').replace(/^@+/, '').trim().toLowerCase();
    let matched = profilesList.find(
      p =>
        (partner.profileKey && p.profileKey === partner.profileKey) ||
        String(p.username || '').replace(/^@+/, '').toLowerCase() === cleanHandle
    );

    if (!matched && !partner.profileKey && cleanHandle) {
      try {
        const headers: Record<string, string> = {};
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch(`/api/v1/social/profiles?q=${encodeURIComponent(cleanHandle)}`, { headers, cache: 'no-store' });
        const data = await res.json();
        const items = Array.isArray(data) ? data : Array.isArray(data?.profiles) ? data.profiles : [];
        matched = items.find(
          (p: any) => String(p.username || '').replace(/^@+/, '').toLowerCase() === cleanHandle
        ) || items[0];
        if (items.length > 0) {
          setProfilesList(prev => {
            const seen = new Set(prev.map(x => x.profileKey));
            const additions = items.filter((x: any) => x?.profileKey && !seen.has(x.profileKey));
            return additions.length ? [...prev, ...additions] : prev;
          });
        }
      } catch { }
    }

    const resolvedKey = partner.profileKey || matched?.profileKey || '';
    if (!resolvedKey) {
      showToast('No Pixligram user found with that @username.', 'error');
      return;
    }
    if (resolvedKey === myProfileKey) {
      showToast('Cannot add yourself as a Fusion collaborator', 'error');
      return;
    }
    setFusionPartners(prev => {
      if (prev.some(f => f.profileKey === resolvedKey)) return prev;
      if (prev.length >= 3) {
        showToast('Up to 3 Fusion partners allowed per post', 'error');
        return prev;
      }
      return [
        ...prev,
        {
          profileKey: resolvedKey,
          username: String(matched?.username || partner.username || cleanHandle).replace(/^@+/, ''),
          displayName: matched?.displayName || partner.displayName
        }
      ];
    });
    setFusionInput('');
  };

  const handleInviteFusionOnExistingPost = async (postId: string, usernameInput: string) => {
    const clean = usernameInput.replace(/^@+/, '').trim();
    if (!postId || !clean || savingInlineFusion) return;
    setSavingInlineFusion(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/v1/social/posts/${encodeURIComponent(postId)}/fusion`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ username: clean, actorKey: myProfileKey })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not send Fusion invite');
      if (data.post) {
        syncPostPatch(postId, () => data.post);
      }
      setInlineFusionInput('');
      showToast(`Fusion invite sent to @${clean}!`);
    } catch (err: any) {
      showToast(err?.message || 'Could not send Fusion invite', 'error');
    } finally {
      setSavingInlineFusion(false);
    }
  };

  const handleRespondFusion = async (postId: string, action: 'accept' | 'decline') => {
    if (!postId || fusionRespondingId) return;
    setFusionRespondingId(postId);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/v1/social/fusions/${encodeURIComponent(postId)}/respond`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action, actorKey: myProfileKey })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not respond to Fusion invite');
      if (data.post) {
        syncPostPatch(postId, () => data.post);
      }
      lastFeedSyncRef.current.at = 0;
      await Promise.all([
        loadNotifications(true, feedScope === 'notifications'),
        loadFeedBootstrap(feedScope === 'notifications' ? 'all' : feedScope)
      ]);
      if (activeProfileKey) refreshProfileSilently(activeProfileKey);
      showToast(action === 'accept' ? 'Fusion accepted! Post now appears on both profiles.' : 'Fusion invite declined.');
    } catch (err: any) {
      showToast(err?.message || 'Could not update Fusion status', 'error');
    } finally {
      setFusionRespondingId(null);
    }
  };

  const handleRespondEventInvite = async (eventId: string, action: 'accept' | 'decline') => {
    if (!isLoggedIn || !token) {
      showToast('Please log in first.', 'error');
      onOpenLogin?.();
      return;
    }
    if (!eventId || eventInviteRespondingId) return;
    setEventInviteRespondingId(eventId);
    try {
      const res = await fetch(`/api/v1/customer/event-invites/${encodeURIComponent(eventId)}/respond`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ action })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not respond to event link invitation');
      await Promise.all([
        loadMyEventLinksAndInvites(),
        loadNotifications(true, feedScope === 'notifications')
      ]);
      if (activeProfileKey === myProfileKey) {
        await openProfile(myProfileKey, 'posts');
        if (action === 'accept') setProfileMediaFilter('events');
      }
      showToast(
        action === 'accept'
          ? `Accepted! "${data.event?.title || 'Event Gallery'}" is now linked to your Pixligram & Event account.`
          : 'Event link invitation declined.'
      );
    } catch (err: any) {
      showToast(err?.message || 'Failed to update event invitation', 'error');
    } finally {
      setEventInviteRespondingId(null);
    }
  };

  const renderFcProductBuilder = (compact = false) => {
    const calcTotal = fcProducts.reduce((sum, p) => {
      const m = p.price.replace(/,/g, '').match(/\d+(?:\.\d+)?/);
      return sum + (m ? Math.round(Number(m[0])) : 0);
    }, 0);
    return (
      <div className="space-y-2 pt-1.5 border-t border-emerald-500/20">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1">
            <ShoppingBag className="w-3 h-3" /> Products, Cost &amp; Shop Links
          </span>
          {calcTotal > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-extrabold font-mono">
              Total: ₹{calcTotal.toLocaleString('en-IN')}
            </span>
          )}
        </div>
        <div className={`space-y-1.5 ${compact ? 'max-h-32 overflow-y-auto dark-scroll pr-0.5' : ''}`}>
          {fcProducts.map((prod, idx) => (
            <div key={`fc_prod_row_${idx}`} className="grid grid-cols-12 gap-1.5 items-center">
              <input
                type="text"
                placeholder="Product (e.g. Zara Shirt)"
                value={prod.name}
                onChange={e =>
                  setFcProducts(prev => prev.map((it, i) => (i === idx ? { ...it, name: e.target.value } : it)))
                }
                className="col-span-5 px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-[11px] text-white"
              />
              <input
                type="text"
                placeholder="₹ Cost"
                value={prod.price}
                onChange={e =>
                  setFcProducts(prev => prev.map((it, i) => (i === idx ? { ...it, price: e.target.value } : it)))
                }
                className="col-span-3 px-2 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-[11px] text-white font-mono"
              />
              <input
                type="url"
                placeholder="Product URL (https://...)"
                value={prod.url}
                onChange={e =>
                  setFcProducts(prev => prev.map((it, i) => (i === idx ? { ...it, url: e.target.value } : it)))
                }
                className={`${fcProducts.length > 1 ? 'col-span-3' : 'col-span-4'} px-2 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-[11px] text-cyan-300`}
              />
              {fcProducts.length > 1 && (
                <button
                  type="button"
                  onClick={() => setFcProducts(prev => prev.filter((_, i) => i !== idx))}
                  className="col-span-1 p-1 rounded-lg text-slate-400 hover:text-rose-400 text-xs flex items-center justify-center"
                  title="Remove Item"
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>
        {fcProducts.length < 10 && (
          <button
            type="button"
            onClick={() => setFcProducts(prev => [...prev, { name: '', price: '', url: '' }])}
            className="text-[11px] font-bold text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1"
          >
            + Add Product / Cost / Link
          </button>
        )}
      </div>
    );
  };

  const applyComposerLook = (lookId: StoryLookId, announce = true) => {
    setComposerLook(lookId);
    if (!announce) return;
    const found = STORY_LOOK_FILTERS.find(l => l.id === lookId);
    if (!found) return;
    setComposerFilterToast(found.label);
    if (filterToastTimerRef.current) clearTimeout(filterToastTimerRef.current);
    filterToastTimerRef.current = setTimeout(() => setComposerFilterToast(''), 950);
  };

  const cycleComposerLook = (step: 1 | -1) => {
    const idx = STORY_LOOK_FILTERS.findIndex(l => l.id === composerLook);
    const baseIdx = idx === -1 ? 0 : idx;
    const nextIdx = (baseIdx + step + STORY_LOOK_FILTERS.length) % STORY_LOOK_FILTERS.length;
    applyComposerLook(STORY_LOOK_FILTERS[nextIdx].id, true);
  };

  const handleAddStoryMention = (mention: StoryMentionTag) => {
    const cleanHandle = mention.username.replace(/^@+/, '').trim().toLowerCase();
    if (!cleanHandle) return;
    setStoryMentions(prev => {
      if (prev.some(m => m.username.toLowerCase() === cleanHandle)) return prev;
      return [...prev.slice(0, 9), { ...mention, username: cleanHandle }];
    });
    setStoryMentionInput('');
  };

  const handlePickComposerFiles = (
    input: FileList | File[] | File | null,
    targetMode: 'post' | 'moment' | 'vybe' | 'fitcheck' = composerMode,
    append = false
  ) => {
    setComposerError('');
    setComposerVideoMeta(null);
    if (!input) {
      composerPreviewUrls.forEach(u => {
        try { URL.revokeObjectURL(u); } catch { }
      });
      setComposerFiles([]);
      setComposerPreviewUrls([]);
      setComposerActiveIndex(0);
      return;
    }

    const incomingRaw = input instanceof File ? [input] : Array.from(input || []);
    if (incomingRaw.length === 0) return;

    const allowMultiple = targetMode === 'post' || targetMode === 'fitcheck' || targetMode === 'moment';
    if (targetMode === 'vybe') {
      const vid = incomingRaw.find(f => isVideoFilename(f.name, f.type));
      const img = incomingRaw.find(f => f.type.startsWith('image/'));
      const chosenClip = vid || (selectedAudioSource ? img : null);
      if (!chosenClip) {
        composerPreviewUrls.forEach(u => { try { URL.revokeObjectURL(u); } catch { } });
        setComposerFiles([]);
        setComposerPreviewUrls([]);
        setComposerActiveIndex(0);
        const msg = 'Vybe requires a video reel (MP4, MOV, MKV, WebM), or select a Video Audio first to use a photo.';
        setComposerError(msg);
        showToast(msg, 'error');
        return;
      }
      composerPreviewUrls.forEach(u => { try { URL.revokeObjectURL(u); } catch { } });
      setComposerFiles([chosenClip]);
      setComposerPreviewUrls([URL.createObjectURL(chosenClip)]);
      setComposerActiveIndex(0);
      setComposerAspect('9:16');
      if (isVideoFilename(chosenClip.name, chosenClip.type)) {
        extractVideoMetadataAndPoster(chosenClip)
          .then(meta => setComposerVideoMeta({ duration: meta.duration || 0, width: meta.width || 0, height: meta.height || 0 }))
          .catch(() => { });
      }
      return;
    }

    const maxItems = targetMode === 'moment' ? 8 : 10;
    const chosen = allowMultiple ? incomingRaw.slice(0, maxItems) : [incomingRaw[0]];
    if (append && allowMultiple && composerFiles.length > 0) {
      const remainingSlots = Math.max(0, maxItems - composerFiles.length);
      if (remainingSlots <= 0) {
        showToast(`Maximum ${maxItems} items allowed here.`, 'error');
        return;
      }
      const extras = chosen.slice(0, remainingSlots);
      const extraUrls = extras.map(f => URL.createObjectURL(f));
      const mergedFiles = [...composerFiles, ...extras];
      const mergedUrls = [...composerPreviewUrls, ...extraUrls];
      setComposerFiles(mergedFiles);
      setComposerPreviewUrls(mergedUrls);
      setComposerActiveIndex(mergedFiles.length - 1);
      return;
    }

    composerPreviewUrls.forEach(u => { try { URL.revokeObjectURL(u); } catch { } });
    const urls = chosen.map(f => URL.createObjectURL(f));
    setComposerFiles(chosen);
    setComposerPreviewUrls(urls);
    setComposerActiveIndex(0);
    if (targetMode === 'moment' && composerAspect === 'auto') {
      setComposerAspect('9:16');
    }
    const first = chosen[0];
    if (first && isVideoFilename(first.name, first.type)) {
      extractVideoMetadataAndPoster(first)
        .then(meta => setComposerVideoMeta({ duration: meta.duration || 0, width: meta.width || 0, height: meta.height || 0 }))
        .catch(() => { });
    }
  };

  const handlePickComposerFile = (file: File | null, targetMode: 'post' | 'moment' | 'vybe' | 'fitcheck' = composerMode) => {
    handlePickComposerFiles(file, targetMode, false);
  };

  const removeComposerFileAt = (removeIdx: number) => {
    if (removeIdx < 0 || removeIdx >= composerFiles.length) return;
    const urlToRevoke = composerPreviewUrls[removeIdx];
    if (urlToRevoke) {
      try { URL.revokeObjectURL(urlToRevoke); } catch { }
    }
    const nextFiles = composerFiles.filter((_, idx) => idx !== removeIdx);
    const nextUrls = composerPreviewUrls.filter((_, idx) => idx !== removeIdx);
    setComposerFiles(nextFiles);
    setComposerPreviewUrls(nextUrls);
    setComposerActiveIndex(prev => (nextFiles.length === 0 ? 0 : Math.min(prev, nextFiles.length - 1)));
  };

  const handleUseAudioFromPost = (post: any) => {
    if (!isLoggedIn) {
      showToast('Please log in to use video audio and create a reel.', 'error');
      onOpenLogin?.();
      return;
    }
    const audioId = post.audio?.sourcePostId || post.id;
    const audioTitle = post.audio?.title || `Original Audio • ${post.author_name || 'Creator'}`;
    setSelectedAudioSource({
      postId: audioId,
      title: audioTitle,
      authorName: post.audio?.authorName || post.author_name || 'Creator',
      streamUrl: post.audio?.streamUrl || `/api/v1/social/posts/${audioId}/audio`,
      coverUrl: post.thumbnailUrl || post.previewUrl || null
    });
    setComposerAudioMode('replace');
    setComposerAudioPickerOpen(false);
    setComposerAudioPlaying(false);
    setComposerMode('vybe');
    setComposerAspect('9:16');
    setLightboxPost(null);
    setComposerOpen(true);
    showToast(`Using audio: ${audioTitle}`);
  };

  const stopInAppCamera = () => {
    if (cameraTimerRef.current) {
      clearInterval(cameraTimerRef.current);
      cameraTimerRef.current = null;
    }
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      }
    } catch { }
    mediaRecorderRef.current = null;
    recordedChunksRef.current = [];
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach(t => t.stop());
      cameraStreamRef.current = null;
    }
    if (composerAudioRef.current) {
      try {
        composerAudioRef.current.pause();
        composerAudioRef.current.currentTime = 0;
      } catch { }
      setComposerAudioPlaying(false);
    }
    setCameraRecording(false);
    setCameraRecordSec(0);
    setCameraOpen(false);
  };

  // Mobile hardware / browser Back button stack so swiping/tapping Back closes overlays, forms, and Ping chat step-by-step instead of exiting the page
  const hasSecondarySheet = Boolean(
    commentSheetPostId ||
    shareToDmPost ||
    followModalMode ||
    settingsOpen ||
    profileQrModalOpen ||
    likedPostsModalOpen ||
    fcWalletOpen ||
    fcTipTargetPost
  );
  const backLayerDepth =
    (feedScope !== 'all' ? 1 : 0) +
    (activeProfileKey ? 1 : 0) +
    (activeChatPartnerKey ? 1 : 0) +
    (composerOpen ? 1 : 0) +
    (composerOpen && composerFile ? 1 : 0) +
    (cameraOpen ? 1 : 0) +
    (momentViewer ? 1 : 0) +
    (lightboxPost ? 1 : 0) +
    (hasSecondarySheet ? 1 : 0);

  const backSyncRef = useRef<{ syncedDepth: number; handlingPop: boolean; ignorePopCount: number }>({
    syncedDepth: 0,
    handlingPop: false,
    ignorePopCount: 0
  });
  const backHandlersRef = useRef<() => boolean>(() => false);
  backHandlersRef.current = () => {
    if (cameraOpen) {
      stopInAppCamera();
      return true;
    }
    if (momentViewer) {
      setMomentViewer(null);
      return true;
    }
    if (lightboxPost) {
      setLightboxPost(null);
      return true;
    }
    if (composerOpen) {
      if (uploading) return false;
      if (composerFile) {
        handlePickComposerFile(null);
        setComposerAspect('auto');
        setComposerLook('natural');
        return true;
      }
      setComposerOpen(false);
      return true;
    }
    if (shareToDmPost) {
      setShareToDmPost(null);
      setSentShareKeys([]);
      return true;
    }
    if (commentSheetPostId) {
      setCommentSheetPostId(null);
      return true;
    }
    if (followModalMode) {
      setFollowModalMode(null);
      return true;
    }
    if (settingsOpen) {
      setSettingsOpen(false);
      return true;
    }
    if (profileQrModalOpen) {
      setProfileQrModalOpen(false);
      return true;
    }
    if (likedPostsModalOpen) {
      setLikedPostsModalOpen(false);
      return true;
    }
    if (fcWalletOpen) {
      setFcWalletOpen(false);
      return true;
    }
    if (fcTipTargetPost) {
      setFcTipTargetPost(null);
      return true;
    }
    if (activeChatPartnerKey) {
      void handleCloseActiveChat();
      return true;
    }
    if (activeProfileKey) {
      setActiveProfileKey(null);
      return true;
    }
    if (feedScope !== 'all') {
      setFeedScope('all');
      return true;
    }
    return false;
  };

  useEffect(() => {
    const onPopState = () => {
      const state = backSyncRef.current;
      if (state.ignorePopCount > 0) {
        state.ignorePopCount -= 1;
        return;
      }
      if (state.syncedDepth <= 0) return;
      state.handlingPop = true;
      const handled = backHandlersRef.current();
      if (handled) {
        state.syncedDepth = Math.max(0, state.syncedDepth - 1);
      }
      window.setTimeout(() => {
        state.handlingPop = false;
      }, 0);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const state = backSyncRef.current;
    if (state.handlingPop) return;
    const diff = backLayerDepth - state.syncedDepth;
    if (diff > 0) {
      for (let i = 1; i <= diff; i++) {
        window.history.pushState({ pixFeedLayer: state.syncedDepth + i }, '');
      }
      state.syncedDepth = backLayerDepth;
    } else if (diff < 0) {
      const stepsBack = Math.abs(diff);
      state.ignorePopCount += stepsBack;
      state.syncedDepth = backLayerDepth;
      window.history.go(-stepsBack);
    }
  }, [backLayerDepth]);

  const startCameraPreviewStream = async (mode: 'photo' | 'video', facing: 'user' | 'environment'): Promise<boolean> => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach(t => t.stop());
      cameraStreamRef.current = null;
    }
    if (!navigator.mediaDevices?.getUserMedia) return false;
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: mode === 'video'
        });
      } catch {
        // Fallback if microphone is missing or denied when recording
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing },
          audio: false
        });
      }
      cameraStreamRef.current = stream;
      if (cameraVideoRef.current) {
        cameraVideoRef.current.srcObject = stream;
        cameraVideoRef.current.play().catch(() => { });
      }
      return true;
    } catch {
      return false;
    }
  };

  const openInAppCamera = async (mode: 'photo' | 'video' = 'photo', append = false) => {
    setComposerError('');
    setCameraCaptureMode(mode);
    setCameraAppendMode(append);
    setCameraOpen(true);
    const ok = await startCameraPreviewStream(mode, cameraFacing);
    if (!ok) {
      stopInAppCamera();
      // Fallback cleanly to OS / Mobile hardware camera input when getUserMedia is unavailable
      if (mode === 'video') nativeCamVideoInputRef.current?.click();
      else nativeCamPhotoInputRef.current?.click();
    }
  };

  useEffect(() => {
    if (cameraOpen && cameraVideoRef.current && cameraStreamRef.current && cameraVideoRef.current.srcObject !== cameraStreamRef.current) {
      cameraVideoRef.current.srcObject = cameraStreamRef.current;
      cameraVideoRef.current.play().catch(() => { });
    }
  }, [cameraOpen]);

  const handleCameraSwitchFacing = async () => {
    if (cameraRecording) return;
    const nextFacing = cameraFacing === 'environment' ? 'user' : 'environment';
    setCameraFacing(nextFacing);
    await startCameraPreviewStream(cameraCaptureMode, nextFacing);
  };

  const handleCameraSwitchMode = async (nextMode: 'photo' | 'video') => {
    if (cameraRecording) return;
    if (composerMode === 'vybe' && !selectedAudioSource && nextMode === 'photo') {
      showToast('Vybe reels require video (or choose Video Audio first to snap a photo).', 'error');
      return;
    }
    setCameraCaptureMode(nextMode);
    await startCameraPreviewStream(nextMode, cameraFacing);
  };

  const handleCameraTakePhoto = () => {
    const vid = cameraVideoRef.current;
    if (!vid || !vid.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (cameraFacing === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      blob => {
        if (!blob) return;
        const file = new File([blob], `pixlix_camera_${Date.now()}.jpg`, { type: 'image/jpeg' });
        const appendFlag = cameraAppendMode && composerFiles.length > 0;
        stopInAppCamera();
        setComposerAspect(composerMode === 'vybe' || composerMode === 'moment' ? '9:16' : 'auto');
        handlePickComposerFiles([file], composerMode, appendFlag);
      },
      'image/jpeg',
      0.94
    );
  };

  const handleCameraToggleRecord = () => {
    if (cameraRecording) {
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch { }
      return;
    }
    const stream = cameraStreamRef.current;
    if (!stream || typeof MediaRecorder === 'undefined') {
      stopInAppCamera();
      nativeCamVideoInputRef.current?.click();
      return;
    }
    const mimeCandidates = ['video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'];
    const supportedMime = mimeCandidates.find(m => MediaRecorder.isTypeSupported?.(m)) || '';
    recordedChunksRef.current = [];
    const recorder = supportedMime ? new MediaRecorder(stream, { mimeType: supportedMime }) : new MediaRecorder(stream);
    mediaRecorderRef.current = recorder;

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) recordedChunksRef.current.push(ev.data);
    };
    recorder.onstop = () => {
      if (cameraTimerRef.current) {
        clearInterval(cameraTimerRef.current);
        cameraTimerRef.current = null;
      }
      if (composerAudioRef.current) {
        try {
          composerAudioRef.current.pause();
          composerAudioRef.current.currentTime = 0;
        } catch { }
        setComposerAudioPlaying(false);
      }
      const actualMime = recorder.mimeType || supportedMime || 'video/webm';
      const ext = actualMime.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(recordedChunksRef.current, { type: actualMime });
      const file = new File([blob], `pixlix_cam_video_${Date.now()}.${ext}`, { type: actualMime });
      const appendFlag = cameraAppendMode && composerFiles.length > 0;
      stopInAppCamera();
      if (blob.size > 0) {
        setComposerAspect(composerMode === 'vybe' || composerMode === 'moment' ? '9:16' : 'auto');
        handlePickComposerFiles([file], composerMode, appendFlag);
      }
    };

    recorder.start(250);
    setCameraRecording(true);
    setCameraRecordSec(0);
    if (selectedAudioSource && composerAudioRef.current) {
      try {
        composerAudioRef.current.currentTime = 0;
        composerAudioRef.current.play().then(() => setComposerAudioPlaying(true)).catch(() => { });
      } catch { }
    }
    cameraTimerRef.current = setInterval(() => {
      setCameraRecordSec(prev => prev + 1);
    }, 1000);
  };

  const handleToggleFeedAudio = (post: any) => {
    const streamUrl = post?.audio?.streamUrl;
    if (!streamUrl) return;
    if (playingPostAudioId === post.id) {
      feedAudioRef.current?.pause();
      setPlayingPostAudioId(null);
      return;
    }
    if (!feedAudioRef.current) {
      feedAudioRef.current = new Audio();
      feedAudioRef.current.loop = true;
    }
    feedAudioRef.current.src = streamUrl;
    feedAudioRef.current.play()
      .then(() => setPlayingPostAudioId(post.id))
      .catch(() => setPlayingPostAudioId(null));
  };

  const handleSelectBuiltinTrack = (track: { id: string; title: string; subtitle: string }) => {
    composerAudioRef.current?.pause();
    setComposerAudioPlaying(false);
    setSelectedAudioSource({
      musicTrackId: track.id,
      title: track.title,
      authorName: track.subtitle,
      streamUrl: `/api/v1/social/music/${encodeURIComponent(track.id)}`
    });
    setStoryMusicMood(`🎵 ${track.title}`);
    setComposerAudioPickerOpen(false);
  };

  const handleAddComposerSticker = (labelRaw: string) => {
    const label = labelRaw.trim().slice(0, 40);
    if (!label) return;
    setComposerStickers(prev => {
      if (prev.length >= 8) {
        showToast('Maximum 8 stickers per post.', 'error');
        return prev;
      }
      return [...prev, { id: `stk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, label, pos: composerStickerPos }];
    });
    setComposerStickerInput('');
  };

  const renderComposerAudioSection = (compact = false) => {
    const audioVideoPosts = posts.filter(p => p.type === 'video' || p.audio?.sourcePostId);
    return (
      <div className={`rounded-2xl border border-amber-500/35 bg-amber-950/20 ${compact ? 'p-2.5' : 'p-3'} space-y-2`}>
        <div className="flex items-center justify-between gap-2">
          <div className="text-[11px] font-extrabold text-amber-300 inline-flex items-center gap-1.5">
            <Music className="w-3.5 h-3.5" />
            <span>Music &amp; Video Audio</span>
          </div>
          {audioVideoPosts.length > 0 && (
            <button
              type="button"
              onClick={() => setComposerAudioPickerOpen(o => !o)}
              className="px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-700 hover:border-amber-400/60 text-[10px] font-bold text-amber-200"
            >
              {composerAudioPickerOpen ? 'Hide Video Audio' : '+ Video Audio'}
            </button>
          )}
        </div>

        {/* Built-in Studio Music Tracks */}
        <div className="flex flex-wrap gap-1.5">
          {BUILTIN_MUSIC_TRACKS.map(tr => {
            const active = selectedAudioSource?.musicTrackId === tr.id;
            return (
              <button
                key={tr.id}
                type="button"
                onClick={() => (active ? setSelectedAudioSource(null) : handleSelectBuiltinTrack(tr))}
                className={`px-2.5 py-1 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 transition-all ${active
                  ? 'bg-amber-400 text-slate-950 border-amber-300 shadow'
                  : 'bg-slate-900/90 text-slate-200 border-slate-700 hover:border-amber-400/50'
                  }`}
                title={tr.subtitle}
              >
                <Music className="w-2.5 h-2.5" />
                <span>{tr.title}</span>
              </button>
            );
          })}
        </div>

        {selectedAudioSource ? (
          <div className="p-2 rounded-xl bg-slate-950/90 border border-amber-500/30 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    const el = composerAudioRef.current;
                    if (!el) return;
                    if (el.paused) {
                      el.play().then(() => setComposerAudioPlaying(true)).catch(() => { });
                    } else {
                      el.pause();
                      setComposerAudioPlaying(false);
                    }
                  }}
                  className="w-8 h-8 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shrink-0 font-black hover:brightness-110"
                  title={composerAudioPlaying ? 'Pause Audio Preview' : 'Play Audio Preview'}
                >
                  {composerAudioPlaying ? <Volume2 className="w-4 h-4" /> : <Play className="w-3.5 h-3.5 fill-current ml-0.5" />}
                </button>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-white truncate">{selectedAudioSource.title}</div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {selectedAudioSource.authorName}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  composerAudioRef.current?.pause();
                  setComposerAudioPlaying(false);
                  setSelectedAudioSource(null);
                  setStoryMusicMood('');
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-rose-400 shrink-0"
                title="Remove Audio"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {composerFile && isVideoFilename(composerFile.name, composerFile.type) && (
              <div className="flex items-center gap-1.5 text-[10px]">
                <span className="text-slate-400 font-semibold">Track:</span>
                <button
                  type="button"
                  onClick={() => setComposerAudioMode('replace')}
                  className={`px-2 py-0.5 rounded-md font-bold border ${composerAudioMode === 'replace'
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-slate-900 text-slate-300 border-slate-700'
                    }`}
                >
                  Replace Video Sound
                </button>
                <button
                  type="button"
                  onClick={() => setComposerAudioMode('mix')}
                  className={`px-2 py-0.5 rounded-md font-bold border ${composerAudioMode === 'mix'
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-slate-900 text-slate-300 border-slate-700'
                    }`}
                >
                  Mix w/ Video Mic
                </button>
              </div>
            )}

            <audio
              ref={composerAudioRef}
              src={selectedAudioSource.streamUrl}
              loop
              onEnded={() => setComposerAudioPlaying(false)}
              className="hidden"
            />
          </div>
        ) : (
          <p className="text-[10px] text-slate-300">
            Pick a built-in track above or tap <strong>+ Video Audio</strong> to reuse sound from any video.
          </p>
        )}

        {composerAudioPickerOpen && (
          <div className="max-h-40 overflow-y-auto dark-scroll space-y-1.5 pt-1 border-t border-amber-500/20">
            {audioVideoPosts.length === 0 ? (
              <p className="text-[10px] text-slate-400 py-2 text-center">No video posts with audio found yet.</p>
            ) : (
              audioVideoPosts.map(vp => {
                const vTitle = vp.audio?.title || `Original Audio • ${vp.author_name}`;
                const targetPid = vp.audio?.sourcePostId || vp.id;
                const isSelected = selectedAudioSource?.postId === targetPid;
                return (
                  <button
                    key={`aud_pick_${vp.id}`}
                    type="button"
                    onClick={() => {
                      composerAudioRef.current?.pause();
                      setComposerAudioPlaying(false);
                      setSelectedAudioSource({
                        postId: targetPid,
                        title: vTitle,
                        authorName: vp.audio?.authorName || vp.author_name,
                        streamUrl: vp.audio?.streamUrl || `/api/v1/social/posts/${targetPid}/audio`,
                        coverUrl: vp.thumbnailUrl || vp.previewUrl || null
                      });
                      setComposerAudioPickerOpen(false);
                    }}
                    className={`w-full p-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors ${isSelected
                      ? 'bg-amber-500/20 border-amber-400 text-white'
                      : 'bg-slate-900/90 border-slate-800 hover:border-amber-400/50 text-slate-200'
                      }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-8 h-8 rounded-lg overflow-hidden bg-slate-800 shrink-0 flex items-center justify-center">
                        {vp.thumbnailUrl || vp.previewUrl ? (
                          <img src={vp.thumbnailUrl || vp.previewUrl} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <Music className="w-3.5 h-3.5 text-amber-300" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold truncate">{vTitle}</div>
                        <div className="text-[9px] text-slate-400 truncate">
                          {vp.caption ? vp.caption.slice(0, 36) : vp.author_name} {vp.duration > 0 ? `• ${formatDuration(vp.duration)}` : ''}
                        </div>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 font-black text-[9px] shrink-0">
                      {isSelected ? 'Selected' : 'Use'}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>
    );
  };

  const renderComposerStickersPanel = () => (
    <div className="space-y-2.5 p-2.5 rounded-2xl bg-slate-950/90 border border-slate-800">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-extrabold text-amber-300 inline-flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5" /> Stickers &amp; Stamps
        </span>
        <div className="flex items-center gap-1 text-[9px]">
          <span className="text-slate-400 font-bold">Pos:</span>
          {(['top', 'center', 'bottom'] as const).map(pos => (
            <button
              key={pos}
              type="button"
              onClick={() => setComposerStickerPos(pos)}
              className={`px-1.5 py-0.5 rounded font-bold capitalize ${composerStickerPos === pos ? 'bg-cyan-500 text-slate-950' : 'bg-slate-900 text-slate-300 border border-slate-700'}`}
            >
              {pos}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <input
          type="text"
          maxLength={40}
          placeholder="Custom sticker text (e.g. Just Married ✨)"
          value={composerStickerInput}
          onChange={e => setComposerStickerInput(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAddComposerSticker(composerStickerInput);
            }
          }}
          className="flex-1 px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
        />
        <button
          type="button"
          onClick={() => handleAddComposerSticker(composerStickerInput)}
          className="px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 font-black text-xs shrink-0"
        >
          Add
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {STICKER_BADGE_PRESETS.map(badge => (
          <button
            key={badge}
            type="button"
            onClick={() => handleAddComposerSticker(badge)}
            className="px-2 py-1 rounded-full bg-slate-900 hover:bg-amber-400 hover:text-slate-950 border border-slate-700 text-[10px] font-bold text-white transition-colors"
          >
            {badge}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
        {STICKER_EMOJI_PRESETS.map(em => (
          <button
            key={`stk_em_${em}`}
            type="button"
            onClick={() => handleAddComposerSticker(em)}
            className="w-8 h-8 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 flex items-center justify-center text-base shrink-0"
          >
            {em}
          </button>
        ))}
      </div>

      {composerStickers.length > 0 && (
        <div className="flex items-center justify-between pt-1 border-t border-slate-800 text-[10px] text-slate-400">
          <span>{composerStickers.length} sticker(s) on canvas (tap sticker to remove)</span>
          <button
            type="button"
            onClick={() => setComposerStickers([])}
            className="text-rose-400 hover:underline font-bold"
          >
            Clear all
          </button>
        </div>
      )}
    </div>
  );

  const openPostModal = (post: any, startIndex = 0, showCollage = false) => {
    setModalMediaIndex(startIndex);
    setModalCollageView(showCollage);
    setLightboxPost(post);
  };

  const handlePublishMoment = async (e: React.FormEvent) => {
    e.preventDefault();
    setComposerError('');
    if (uploading) {
      showToast('A post is already uploading in the background...', 'error');
      return;
    }
    if (!isLoggedIn) {
      showToast('Please log in to publish posts or Moments.', 'error');
      onOpenLogin?.();
      return;
    }
    if (composerFiles.length === 0) {
      const msg = 'Please select a photo or video first';
      setComposerError(msg);
      showToast(msg, 'error');
      return;
    }
    const cleanAuthor = (authorName || currentUser?.name || 'PixLix Guest').trim();
    if (!authorName.trim()) setAuthorName(cleanAuthor);
    try {
      localStorage.setItem('pixlix_social_name', cleanAuthor);
    } catch { }

    // Snapshot composer state immediately so user goes straight to the Feed with Instagram-style top upload progress
    const snapMode = composerMode;
    const snapFiles = [...composerFiles];
    const snapCaption = caption.trim();
    const snapLocation = location.trim();
    const snapEventTag = eventTag.trim();
    const snapCollageLayout = composerCollageLayout;
    const snapFusionPartners = [...fusionPartners];
    const snapAudioSource = selectedAudioSource;
    const snapAudioMode = composerAudioMode;
    const snapLook = composerLook;
    const snapEffect = composerEffect;
    const snapStickers = [...composerStickers];
    const snapFcOutfitTitle = fcOutfitTitle.trim();
    const snapFcVibe = fcVibe;
    const snapFcBrands = fcBrands.trim();
    const snapFcProducts = [...fcProducts];
    const snapStoryPayload: StoryMetaData = {
      look: composerLook,
      effect: composerEffect,
      stickers: [...composerStickers],
      storyText: storyText.trim(),
      fontStyle: storyFont,
      textColor: storyColor,
      textBg: storyTextBg,
      textPos: storyTextPos,
      mentions: storyMentions,
      location: location.trim(),
      musicMood: storyMusicMood.trim()
    };

    const firstSnap = snapFiles[0];
    const firstIsVid = Boolean(firstSnap && isVideoFilename(firstSnap.name, firstSnap.type));
    const jobThumbUrl = firstSnap && !firstIsVid ? URL.createObjectURL(firstSnap) : null;
    const jobLabel =
      snapMode === 'moment'
        ? '24h Moment'
        : snapMode === 'vybe'
          ? 'Vybe Reel'
          : snapMode === 'fitcheck'
            ? 'Fit Check'
            : snapFiles.length > 1
              ? `${snapFiles.length}-item Collage`
              : 'Pixligram Post';

    setUploadJobMeta({ thumbUrl: jobThumbUrl, isVideo: firstIsVid, label: jobLabel, mode: snapMode });
    setUploading(true);
    setUploadPercent(1);
    setUploadStatusText(snapMode === 'moment' ? 'Sharing Moment...' : snapMode === 'vybe' ? 'Sharing Vybe reel...' : 'Sharing to Feed...');

    // Close composer immediately & jump to the Feed page
    stopInAppCamera();
    handlePickComposerFile(null);
    setCaption('');
    setLocation('');
    setEventTag('');
    setFcOutfitTitle('');
    setFcBrands('');
    setFcProducts([{ name: '', price: '', url: '' }]);
    setComposerLook('natural');
    setComposerEffect('none');
    setComposerStickers([]);
    setComposerStickerInput('');
    setComposerAspect('auto');
    setComposerCollageLayout('grid');
    composerAudioRef.current?.pause();
    setComposerAudioPlaying(false);
    setSelectedAudioSource(null);
    setComposerAudioMode('replace');
    setComposerAudioPickerOpen(false);
    setMobileComposerTool('none');
    resetStoryFields();
    setComposerError('');
    setComposerOpen(false);
    setActiveProfileKey(null);
    setFeedScope('all');
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch { }

    try {
      const formData = new FormData();
      const rawUploadList = snapMode === 'vybe' ? [snapFiles[0]] : snapFiles;
      const isRemoteHost = isRemoteVercelHost();
      const perPhotoLimit = isRemoteHost ? 3.0 * 1024 * 1024 : 15 * 1024 * 1024;
      const preExtractedByFile = new Map<File, Awaited<ReturnType<typeof extractVideoMetadataAndPoster>>>();

      const uploadList: File[] = [];
      for (const f of rawUploadList) {
        if (isVideoFilename(f.name, f.type)) {
          setUploadStatusText(`Checking ${f.name} resolution & size...`);
          const vMeta = await extractVideoMetadataAndPoster(f);
          const shortEdge = Math.min(vMeta.width || 1080, vMeta.height || 1920);
          const budget = getVybeVideoBudget(vMeta.duration, vMeta.width, vMeta.height);
          const effectiveMaxBytes = snapMode === 'moment'
            ? Math.min(budget.maxBytes, 24 * 1024 * 1024)
            : budget.maxBytes;
          const isExtra = shortEdge > 1080 || f.size > effectiveMaxBytes;
          if (isExtra) {
            setUploadStatusText(`Compressing ${f.name} to 1080p max...`);
            const comp = await compressVideoForUpload(f, {
              targetMaxBytes: effectiveMaxBytes,
              maxShortEdge: 1080,
              preExtractedMeta: vMeta,
              onProgress: (pct) => {
                setUploadPercent(Math.max(2, Math.min(45, Math.round(pct * 0.45))));
                setUploadStatusText(`Preparing video (${pct}%)...`);
              }
            });
            preExtractedByFile.set(comp.file, comp.meta);
            uploadList.push(comp.file);
          } else {
            preExtractedByFile.set(f, vMeta);
            uploadList.push(f);
          }
        } else if (isRemoteHost && f.size > perPhotoLimit) {
          setUploadStatusText(`Optimizing ${f.name} (high-res)...`);
          uploadList.push(await compressImageForUpload(f, { maxEdge: 3840, targetMaxBytes: 2.9 * 1024 * 1024, quality: 0.94, minQuality: 0.84 }));
        } else {
          uploadList.push(f);
        }
      }

      const totalPreparedBytes = uploadList.reduce((sum, f) => sum + (f.size || 0), 0);
      const useSplitOrChunked = isRemoteHost && totalPreparedBytes > 3.1 * 1024 * 1024;

      if (!useSplitOrChunked) {
        if (uploadList.length === 1) {
          formData.append('file', uploadList[0]);
        } else {
          for (const f of uploadList) {
            formData.append('files', f);
          }
          formData.append('collageLayout', snapCollageLayout);
        }
      } else {
        if (uploadList.length > 1) {
          formData.append('collageLayout', snapCollageLayout);
        }
      }
      formData.append('authorName', cleanAuthor);
      if (snapCaption) formData.append('caption', snapCaption);
      if (snapLocation) formData.append('location', snapLocation);
      if (snapEventTag) formData.append('eventTag', snapEventTag.toUpperCase());
      if (snapMode !== 'moment' && snapFusionPartners.length > 0) {
        formData.append(
          'fusionPartners',
          JSON.stringify(snapFusionPartners.map(f => ({ profileKey: f.profileKey, username: f.username })))
        );
      }
      if (snapMode !== 'moment' && snapAudioSource) {
        formData.append('postMode', snapMode);
        if (snapAudioSource.postId) {
          formData.append('audioSourcePostId', snapAudioSource.postId);
        } else if (snapAudioSource.musicTrackId) {
          formData.append('musicTrackId', snapAudioSource.musicTrackId);
        }
        formData.append('audioTitle', snapAudioSource.title);
        formData.append('audioMode', snapAudioMode);
      }
      if (snapMode !== 'moment' && (snapLook !== 'natural' || snapEffect !== 'none' || snapStickers.length > 0)) {
        formData.append(
          'visualMeta',
          JSON.stringify({
            look: snapLook,
            effect: snapEffect,
            stickers: snapStickers
          })
        );
      }
      if (snapMode === 'fitcheck') {
        const cleanProducts = snapFcProducts
          .map(p => ({ name: p.name.trim(), price: p.price.trim(), url: p.url.trim() }))
          .filter(p => p.name || p.price || p.url);
        formData.append(
          'fitCheckMeta',
          JSON.stringify({
            isFitCheck: true,
            outfitTitle: snapFcOutfitTitle || 'Fit Check Look',
            vibe: snapFcVibe || 'Streetwear',
            brands: snapFcBrands,
            products: cleanProducts
          })
        );
      }
      if (snapMode === 'moment') {
        formData.append('storyMeta', JSON.stringify(snapStoryPayload));
      }

      const videoMetaList: any[] = [];
      const stagedItemsPayload: any[] = [];
      const chunkedVideosPayload: any[] = [];
      let hasAnyVideo = false;
      for (let idx = 0; idx < uploadList.length; idx++) {
        const currentFile = uploadList[idx];
        const isVidItem = isVideoFilename(currentFile.name, currentFile.type);
        if (isVidItem) {
          hasAnyVideo = true;
          const cachedMeta = preExtractedByFile.get(currentFile);
          if (!cachedMeta) {
            setUploadStatusText(`Preparing video (${idx + 1}/${uploadList.length})...`);
          }
          const extracted = cachedMeta || (await extractVideoMetadataAndPoster(currentFile));
          videoMetaList[idx] = {
            width: extracted.width,
            height: extracted.height,
            duration: extracted.duration
          };
          if (extracted.posterBlob) {
            const posterField = useSplitOrChunked
              ? `poster_${chunkedVideosPayload.length}`
              : uploadList.length === 1
                ? 'poster'
                : `poster_${idx}`;
            formData.append(posterField, extracted.posterBlob, `${posterField}.jpg`);
          }
          if (useSplitOrChunked) {
            const objectKey = await uploadSocialChunkedFile(currentFile, token || '', (pct) => {
              setUploadPercent(Math.max(5, Math.min(96, pct)));
              setUploadStatusText(`Uploading ${snapMode === 'vybe' ? 'Vybe reel' : 'video'}...`);
            });
            chunkedVideosPayload.push({
              objectKey,
              rawName: currentFile.name,
              mimeType: currentFile.type || 'video/mp4',
              totalSize: currentFile.size,
              width: extracted.width,
              height: extracted.height,
              duration: extracted.duration
            });
          }
        } else {
          videoMetaList[idx] = {};
          if (useSplitOrChunked) {
            setUploadStatusText(`Uploading photo ${idx + 1} of ${uploadList.length}...`);
            setUploadPercent(Math.max(5, Math.min(95, Math.round(((idx + 0.5) / uploadList.length) * 100))));
            const staged = await stageSocialPhoto(currentFile, token || '');
            stagedItemsPayload.push(staged);
          }
        }
      }
      if (stagedItemsPayload.length > 0) {
        formData.append('stagedItems', JSON.stringify(stagedItemsPayload));
      }
      if (chunkedVideosPayload.length > 0) {
        formData.append('chunkedVideos', JSON.stringify(chunkedVideosPayload));
      }
      if (hasAnyVideo && !useSplitOrChunked) {
        formData.append('metadata', JSON.stringify(uploadList.length === 1 ? videoMetaList[0] : videoMetaList));
      }

      setUploadStatusText(
        snapMode === 'moment'
          ? 'Sharing Moment...'
          : snapMode === 'vybe'
            ? 'Finishing Vybe reel...'
            : uploadList.length > 1
              ? `Sharing ${uploadList.length} photos...`
              : 'Sharing post...'
      );
      const endpoint = snapMode === 'moment' ? '/api/v1/social/moments' : '/api/v1/social/posts';
      const created: any = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', endpoint);
        if (token && token !== 'null' && token !== 'undefined') {
          xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        }
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && !useSplitOrChunked) {
            const pct = Math.max(5, Math.min(98, Math.round((ev.loaded / ev.total) * 100)));
            setUploadPercent(pct);
            if (pct >= 98) setUploadStatusText('Finalizing post...');
          }
        };
        xhr.onload = () => {
          try {
            const parsed = JSON.parse(xhr.responseText || '{}');
            if (xhr.status >= 200 && xhr.status < 300) resolve(parsed);
            else reject(new Error(parsed.error || `Upload failed (HTTP ${xhr.status})`));
          } catch {
            reject(new Error(`Upload failed (HTTP ${xhr.status || 0}). Check API server connection.`));
          }
        };
        xhr.onerror = () => reject(new Error('Cannot reach API server while uploading.'));
        xhr.send(formData);
      });

      const publishedMode = snapMode;
      const publishedCount = uploadList.length;
      setUploadPercent(100);
      setUploadStatusText('Posted!');
      if (publishedMode === 'moment') {
        const addedItems: any[] = Array.isArray(created?.items) && created.items.length > 0
          ? created.items
          : created?.id
            ? [created]
            : [];
        if (addedItems.length > 0) {
          setMomentGroups(prev => {
            const targetKey = addedItems[0].profileKey || myProfileKey;
            const existingIdx = prev.findIndex(g => g.isOwnGroup || g.profileKey === targetKey);
            let nextGroups: any[];
            if (existingIdx >= 0) {
              nextGroups = prev.map((g, gi) =>
                gi !== existingIdx
                  ? g
                  : {
                    ...g,
                    hasUnseen: true,
                    latestAt: addedItems[addedItems.length - 1].created_at,
                    items: [...(g.items || []), ...addedItems.filter(a => !(g.items || []).some((x: any) => x.id === a.id))]
                  }
              );
            } else {
              const first = addedItems[0];
              nextGroups = [
                {
                  profileKey: targetKey,
                  author_name: first.author_name,
                  author_username: first.author_username,
                  author_avatar: first.author_avatar || first.thumbnailUrl || first.previewUrl,
                  author_role: first.author_role,
                  isOwnGroup: true,
                  hasUnseen: true,
                  latestAt: addedItems[addedItems.length - 1].created_at,
                  items: addedItems
                },
                ...prev
              ];
            }
            writeSocialCache(`pixligram_feed_moments_v1_${myProfileKey || 'anon'}`, nextGroups.slice(0, 30));
            return nextGroups;
          });
        }
        await loadMoments();
      } else {
        setPosts(prev => [created, ...prev]);
        if (!currentUser?.id) {
          const updatedMine = [created.id, ...myPostIds];
          setMyPostIds(updatedMine);
          try {
            localStorage.setItem('pixlix_my_posts', JSON.stringify(updatedMine));
          } catch { }
        }
      }

      showToast(
        publishedMode === 'moment'
          ? 'Moment added (visible for 24h)!'
          : publishedMode === 'vybe'
            ? 'Vybe reel published to Pixligram!'
            : publishedMode === 'fitcheck'
              ? 'FC Fit Check posted! Fans can now rate & tip you.'
              : publishedCount > 1
                ? `${publishedCount}-photo collage posted to Pixligram!`
                : 'Post published to Pixligram Feed!'
      );
    } catch (err: any) {
      const msg = err?.message || 'Could not publish post';
      setComposerError(msg);
      showToast(msg, 'error');
    } finally {
      if (jobThumbUrl) {
        try { URL.revokeObjectURL(jobThumbUrl); } catch { }
      }
      setUploading(false);
      setUploadPercent(0);
      setUploadStatusText('');
      setUploadJobMeta(null);
    }
  };

  const syncPostPatch = (postId: string, updater: (p: any) => any) => {
    setPosts(prev => prev.map(p => (p.id === postId ? updater(p) : p)));
    setProfileData((curr: any) =>
      curr ? { ...curr, posts: (curr.posts || []).map((p: any) => (p.id === postId ? updater(p) : p)) } : curr
    );
  };

  useEffect(() => {
    setModalCommentText('');
    setModalReplyTarget(null);
    if (!lightboxPost) {
      setModalMediaIndex(0);
      setModalCollageView(false);
    }
  }, [lightboxPost?.id]);

  useEffect(() => {
    if (!lightboxPost) return;
    const modalItems = activeProfileKey && profileData?.posts ? profileData.posts : posts;
    const idx = modalItems.findIndex((i: any) => i.id === lightboxPost.id);
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.key === 'Escape') {
        setLightboxPost(null);
        return;
      }
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft' && idx > 0) {
        openPostModal(modalItems[idx - 1], 0, false);
      } else if (e.key === 'ArrowRight' && idx >= 0 && idx < modalItems.length - 1) {
        openPostModal(modalItems[idx + 1], 0, false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxPost, activeProfileKey, profileData?.posts, posts]);

  const handleToggleLike = async (post: any) => {
    const optimisticLiked = !post.likedByMe;
    const optimisticCount = Math.max(0, (post.likes_count || 0) + (optimisticLiked ? 1 : -1));
    syncPostPatch(post.id, p => ({ ...p, likedByMe: optimisticLiked, likes_count: optimisticCount }));

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/v1/social/posts/${post.id}/like`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ voterKey })
      });
      const data = await res.json();
      if (res.ok) {
        syncPostPatch(post.id, p => ({ ...p, likedByMe: data.liked, likes_count: data.likesCount }));
      }
    } catch { }
  };

  const loadCreatorWallet = async () => {
    if (!isLoggedIn || !token) return;
    setFcWalletLoading(true);
    try {
      const res = await fetch('/api/v1/social/wallet', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setFcWalletData(data);
        if (data.availableBalanceInr > 0 && !fcWithdrawAmt) {
          setFcWithdrawAmt(String(data.availableBalanceInr));
        }
      }
    } catch { } finally {
      setFcWalletLoading(false);
    }
  };

  const openCreatorWallet = () => {
    if (!isLoggedIn) {
      showToast('Please log in to open your FC Creator Wallet.', 'error');
      onOpenLogin?.();
      return;
    }
    setFcWalletOpen(true);
    loadCreatorWallet();
  };

  const handleRateFitCheck = async (postId: string, score: number) => {
    if (!isLoggedIn || !token) {
      showToast('Please log in to rate Fit Checks.', 'error');
      onOpenLogin?.();
      return;
    }
    try {
      const res = await fetch(`/api/v1/social/posts/${encodeURIComponent(postId)}/fitcheck-rate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ score })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not rate fit');
      if (data.post) {
        setPosts(prev => prev.map(p => (p.id === postId ? data.post : p)));
      }
      showToast(`Rated ${score}/10 🔥`);
    } catch (err: any) {
      showToast(err?.message || 'Rating failed', 'error');
    }
  };

  const handleSendFitCheckTip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fcTipTargetPost || fcTipSending) return;
    if (!isLoggedIn || !token) {
      showToast('Please log in to tip creators.', 'error');
      onOpenLogin?.();
      return;
    }
    setFcTipSending(true);
    try {
      const res = await fetch(`/api/v1/social/posts/${encodeURIComponent(fcTipTargetPost.id)}/fitcheck-tip`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          amountInr: fcTipAmount,
          superRating: fcTipRating,
          message: fcTipMessage.trim(),
          upiRef: `fc_upi_${Date.now()}`
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Tip failed');
      if (data.post) {
        setPosts(prev => prev.map(p => (p.id === fcTipTargetPost.id ? data.post : p)));
      }
      showToast(`Sent ₹${fcTipAmount} Super-Rate (${fcTipRating}/10 🔥) to ${fcTipTargetPost.author_name}!`);
      setFcTipTargetPost(null);
      setFcTipMessage('');
    } catch (err: any) {
      showToast(err?.message || 'Payment failed', 'error');
    } finally {
      setFcTipSending(false);
    }
  };

  const handleRequestWalletWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || fcWithdrawSending) return;
    setFcWithdrawSending(true);
    try {
      const res = await fetch('/api/v1/social/wallet/withdraw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          upiId: fcWithdrawUpi.trim(),
          amountInr: Number(fcWithdrawAmt || fcWalletData?.availableBalanceInr || 0)
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Withdrawal failed');
      if (data.wallet) setFcWalletData(data.wallet);
      setFcWithdrawAmt('');
      showToast(data.message || 'UPI payout requested!');
    } catch (err: any) {
      showToast(err?.message || 'Could not withdraw', 'error');
    } finally {
      setFcWithdrawSending(false);
    }
  };

  const handleToggleSave = async (post: any) => {
    if (!isLoggedIn) {
      showToast('Please log in to save posts.', 'error');
      onOpenLogin?.();
      return;
    }
    const optimisticSaved = !post.savedByMe;
    const optimisticCount = Math.max(0, (post.saves_count || 0) + (optimisticSaved ? 1 : -1));
    syncPostPatch(post.id, p => ({ ...p, savedByMe: optimisticSaved, saves_count: optimisticCount }));
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/v1/social/posts/${post.id}/save`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ saverKey: myProfileKey })
      });
      const data = await res.json();
      if (res.ok) {
        syncPostPatch(post.id, p => ({ ...p, savedByMe: data.saved, saves_count: data.savesCount }));
        showToast(data.saved ? 'Saved to your collection!' : 'Removed from Saved');
      }
    } catch { }
  };

  const handleToggleRepost = async (post: any) => {
    if (!isLoggedIn) {
      showToast('Please log in to repost.', 'error');
      onOpenLogin?.();
      return;
    }
    const optimisticReposted = !post.repostedByMe;
    const optimisticCount = Math.max(0, (post.reposts_count || 0) + (optimisticReposted ? 1 : -1));
    syncPostPatch(post.id, p => ({ ...p, repostedByMe: optimisticReposted, reposts_count: optimisticCount }));
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const myName = (authorName || currentUser?.name || 'Pixligram Member').trim();
      const res = await fetch(`/api/v1/social/posts/${post.id}/repost`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ reposterKey: myProfileKey, reposterName: myName })
      });
      const data = await res.json();
      if (res.ok) {
        syncPostPatch(post.id, p => ({ ...p, repostedByMe: data.reposted, reposts_count: data.repostsCount }));
        showToast(data.reposted ? 'Reposted to your profile!' : 'Removed repost');
      }
    } catch { }
  };

  const handleMediaTap = (post: any, openOnSingleTap = true, startIndex = 0) => {
    const now = Date.now();
    if (lastTapRef.current.id === post.id && now - lastTapRef.current.time < 280) {
      if (tapTimeoutRef.current) {
        clearTimeout(tapTimeoutRef.current);
        tapTimeoutRef.current = null;
      }
      lastTapRef.current = { id: '', time: 0 };
      if (!post.likedByMe) {
        handleToggleLike(post);
      }
      setDoubleTapHeartId(post.id);
      setTimeout(() => setDoubleTapHeartId(curr => (curr === post.id ? null : curr)), 700);
      return;
    }
    lastTapRef.current = { id: post.id, time: now };
    if (openOnSingleTap) {
      if (tapTimeoutRef.current) clearTimeout(tapTimeoutRef.current);
      tapTimeoutRef.current = setTimeout(() => {
        tapTimeoutRef.current = null;
        openPostModal(post, startIndex, false);
      }, 240);
    }
  };

  /** Reusable Collage Grid renderer for Composer, Feed Post Cards & Instagram Modal */
  const renderCollageGrid = (
    items: { src: string; isVideo?: boolean; poster?: string; alt?: string }[],
    layout: 'grid' | 'hero' | 'split' | 'carousel' | 'single',
    options?: {
      onTileClick?: (idx: number, e: React.MouseEvent) => void;
      activeIndex?: number;
      filterCss?: string;
      heightClass?: string;
      showExtraBadge?: boolean;
    }
  ) => {
    if (!items || items.length === 0) return null;
    const count = items.length;
    const displayLimit = layout === 'split' ? Math.min(3, count) : Math.min(4, count);
    const visible = items.slice(0, displayLimit);
    const extraCount = count - visible.length;
    const effectiveLayout = layout === 'carousel' || layout === 'single' ? 'grid' : layout;

    let gridCls = 'grid-cols-2 grid-rows-2';
    let containerH = options?.heightClass || 'h-[360px] sm:h-[440px]';
    if (effectiveLayout === 'split') {
      gridCls = count === 2 ? 'grid-cols-2 grid-rows-1' : 'grid-cols-3 grid-rows-1';
      containerH = options?.heightClass || 'h-[260px] sm:h-[340px]';
    } else if (effectiveLayout === 'hero') {
      if (count === 2) {
        gridCls = 'grid-cols-3 grid-rows-1';
        containerH = options?.heightClass || 'h-[300px] sm:h-[380px]';
      } else {
        gridCls = count === 3 ? 'grid-cols-2 grid-rows-2' : 'grid-cols-3 grid-rows-2';
      }
    } else {
      if (count === 2) {
        gridCls = 'grid-cols-2 grid-rows-1';
        containerH = options?.heightClass || 'h-[300px] sm:h-[360px]';
      } else if (count === 3) {
        gridCls = 'grid-cols-2 grid-rows-2';
      } else {
        gridCls = 'grid-cols-2 grid-rows-2';
      }
    }

    const getTileSpan = (idx: number) => {
      if (effectiveLayout === 'hero') {
        if (count === 2) return idx === 0 ? 'col-span-2' : 'col-span-1';
        if (count === 3) return idx === 0 ? 'col-span-2 row-span-1' : 'col-span-1 row-span-1';
        return idx === 0 ? 'col-span-3 row-span-1' : 'col-span-1 row-span-1';
      }
      if (effectiveLayout === 'grid' && count === 3 && idx === 0) {
        return 'row-span-2 col-span-1';
      }
      return '';
    };

    return (
      <div className={`w-full ${containerH} grid ${gridCls} gap-0.5 bg-slate-950 overflow-hidden`}>
        {visible.map((item, idx) => {
          const isActive = options?.activeIndex === idx;
          const isLastWithMore = (options?.showExtraBadge ?? true) && idx === visible.length - 1 && extraCount > 0;
          return (
            <div
              key={`col_${idx}`}
              onClick={e => options?.onTileClick?.(idx, e)}
              className={`relative overflow-hidden bg-slate-900 group cursor-pointer ${getTileSpan(idx)} ${isActive ? 'ring-2 ring-inset ring-cyan-400' : ''}`}
            >
              {item.isVideo ? (
                <video
                  src={item.src}
                  poster={item.poster}
                  muted
                  playsInline
                  loop
                  autoPlay
                  style={options?.filterCss ? { filter: options.filterCss } : undefined}
                  className="w-full h-full object-cover"
                />
              ) : (
                <img
                  src={item.src}
                  alt={item.alt || `Photo ${idx + 1}`}
                  loading="lazy"
                  style={options?.filterCss ? { filter: options.filterCss } : undefined}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
              )}
              {item.isVideo && !isLastWithMore && (
                <span className="absolute top-2 right-2 p-1 rounded-md bg-black/70 text-white">
                  <Play className="w-3 h-3 fill-white" />
                </span>
              )}
              {isLastWithMore && (
                <div className="absolute inset-0 bg-black/60 backdrop-blur-[1px] flex items-center justify-center">
                  <span className="px-3 py-1 rounded-full bg-black/70 border border-white/25 text-white font-black text-base tracking-wide">
                    +{extraCount}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const handleUploadAvatar = async (file: File | null) => {
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const optimizedAvatar = await compressImageForUpload(file, {
        maxEdge: 1024,
        targetMaxBytes: 420 * 1024,
        quality: 0.88
      });
      const formData = new FormData();
      formData.append('avatar', optimizedAvatar);
      if (!currentUser?.id) formData.append('profileKey', myProfileKey);
      formData.append('displayName', (editDisplayName || authorName || currentUser?.name || 'PixLix Member').trim());

      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/v1/social/profile/avatar', {
        method: 'POST',
        headers,
        body: formData
      });
      const rawText = await res.text();
      let updated: any = {};
      try {
        updated = rawText ? JSON.parse(rawText) : {};
      } catch {
        throw new Error(res.status === 413 ? 'Profile photo is too large (max 4.5 MB).' : `Avatar upload failed (HTTP ${res.status})`);
      }
      if (!res.ok) throw new Error(updated.error || `Avatar upload failed (HTTP ${res.status})`);
      setProfileData((prev: any) => (prev ? { ...prev, ...updated } : updated));
      if (updated?.avatarUrl) {
        setProfilesList(prev =>
          prev.map(pr => (pr.profileKey === myProfileKey ? { ...pr, avatarUrl: updated.avatarUrl } : pr))
        );
        setPosts(prev =>
          prev.map(p => (p.profileKey === myProfileKey ? { ...p, author_avatar: updated.avatarUrl } : p))
        );
      }
      loadFeedBootstrap(feedScope);
      loadProfilesList();
      showToast('Profile photo updated!');
    } catch (err: any) {
      showToast(err.message || 'Could not update profile photo', 'error');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleShareProfile = () => {
    if (!profileData) return;
    const text = `${profileData.displayName} (${profileData.username}) on PixLix`;
    navigator.clipboard.writeText(`${window.location.origin}/?tab=feed&profile=${encodeURIComponent(profileData.profileKey)}`);
    showToast(`Copied profile link for ${text}`);
  };

  const handleToggleCommentLike = async (postId: string, commentId: string) => {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/v1/social/comments/${commentId}/like`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ voterKey: myProfileKey })
      });
      const data = await res.json();
      if (!res.ok) return;
      const patchComments = (list: any[]) =>
        list.map(c => (c.id === commentId ? { ...c, likedByMe: data.liked, likes_count: data.likesCount } : c));
      setPosts(prev => prev.map(p => (p.id === postId ? { ...p, comments: patchComments(p.comments || []) } : p)));
      if (profileData?.posts) {
        setProfileData((curr: any) =>
          curr
            ? {
              ...curr,
              posts: (curr.posts || []).map((p: any) =>
                p.id === postId ? { ...p, comments: patchComments(p.comments || []) } : p
              )
            }
            : curr
        );
      }
    } catch { }
  };

  const handleToggleDmLike = async (msgId: string) => {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/v1/social/messages/${msgId}/like`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ actorKey: myProfileKey })
      });
      const data = await res.json();
      if (res.ok) {
        setChatMessages(prev => prev.map(m => (m.id === msgId ? { ...m, liked: data.liked, liked_by_recipient: data.liked ? 1 : 0 } : m)));
      }
    } catch { }
  };

  const handleDeleteDm = async (msgId: string, scope: 'me' | 'forever' = 'forever') => {
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/v1/social/messages/${msgId}?actorKey=${encodeURIComponent(myProfileKey)}&scope=${scope}`, {
        method: 'DELETE',
        headers
      });
      if (res.ok) {
        setChatMessages(prev => prev.filter(m => m.id !== msgId));
        if (editingDm?.id === msgId) {
          setEditingDm(null);
          setChatInput('');
        }
        loadInbox(true);
        showToast(scope === 'forever' ? 'Message deleted forever' : 'Message deleted for you');
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Could not delete message', 'error');
      }
    } catch { }
  };

  const openShareToFriendsSheet = (post: any) => {
    if (!isLoggedIn) {
      showToast('Please log in to share with friends.', 'error');
      onOpenLogin?.();
      return;
    }
    loadProfilesList();
    setSentShareKeys([]);
    setShareToDmPost(post);
  };

  const handleCopyPostLink = (post: any) => {
    const shareUrl = `${window.location.origin}/?tab=feed&post=${post.id}`;
    navigator.clipboard.writeText(shareUrl);
    showToast(post.type === 'video' ? 'Reel link copied!' : 'Post link copied to share!');
  };

  const handleForwardPostToDm = async (partnerKey: string, partnerName: string) => {
    if (!shareToDmPost || sendingSharePostId) return;
    setSendingSharePostId(partnerKey);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const myName = (authorName || currentUser?.name || 'PixLix Member').trim();
      const res = await fetch('/api/v1/social/messages', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          senderKey: myProfileKey,
          senderName: myName,
          recipientKey: partnerKey,
          recipientName: partnerName,
          sharedPostId: shareToDmPost.id,
          body: shareToDmPost.type === 'video'
            ? `Shared ${shareToDmPost.author_name}'s Vybe reel`
            : `Shared ${shareToDmPost.author_name}'s post`
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not share');
      setSentShareKeys(prev => (prev.includes(partnerKey) ? prev : [...prev, partnerKey]));
      showToast(`Shared with ${partnerName}!`);
      loadInbox(true);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSendingSharePostId(null);
    }
  };

  const handleAddComment = async (postId: string, e: React.FormEvent, customText?: string, parentId?: string | null) => {
    e.preventDefault();
    const text = (customText !== undefined ? customText : (commentInputs[postId] || '')).trim();
    if (!text || commentSubmitting[postId]) return;

    const commenter = (authorName || currentUser?.name || 'Guest').trim();
    setCommentSubmitting(prev => ({ ...prev, [postId]: true }));
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/v1/social/posts/${postId}/comments`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          body: text,
          authorName: commenter,
          authorKey: myProfileKey,
          parentId: parentId || undefined
        })
      });
      const comment = await res.json();
      if (!res.ok) throw new Error(comment.error || 'Comment failed');

      setPosts(prev =>
        prev.map(p =>
          p.id === postId
            ? { ...p, comments: [...(p.comments || []), comment], comments_count: (p.comments_count || 0) + 1 }
            : p
        )
      );
      if (profileData?.posts) {
        setProfileData((curr: any) =>
          curr
            ? {
              ...curr,
              posts: (curr.posts || []).map((p: any) =>
                p.id === postId
                  ? { ...p, comments: [...(p.comments || []), comment], comments_count: (p.comments_count || 0) + 1 }
                  : p
              )
            }
            : curr
        );
      }
      if (customText !== undefined) {
        setSheetCommentText('');
        setReplyTarget(null);
        setModalCommentText('');
        setModalReplyTarget(null);
      } else {
        setCommentInputs(prev => ({ ...prev, [postId]: '' }));
      }
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setCommentSubmitting(prev => ({ ...prev, [postId]: false }));
    }
  };

  const handleDeleteComment = async (postId: string, commentId: string) => {
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/v1/social/comments/${commentId}?actorKey=${encodeURIComponent(myProfileKey)}`, {
        method: 'DELETE',
        headers
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not delete comment');
      syncPostPatch(postId, p => ({
        ...p,
        comments: (p.comments || []).filter((c: any) => c.id !== commentId),
        comments_count: Math.max(0, (p.comments_count || 1) - 1)
      }));
      showToast('Comment deleted.');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleEditPostSave = async (postId: string, e: React.FormEvent) => {
    e.preventDefault();
    if (savingPostEdit) return;
    setSavingPostEdit(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/v1/social/posts/${postId}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          caption: editPostCaption.trim(),
          location: editPostLocation.trim()
        })
      });
      const updated = await res.json();
      if (!res.ok) throw new Error(updated.error || 'Could not update post');
      setPosts(prev => prev.map(p => (p.id === postId ? updated : p)));
      if (profileData?.posts) {
        setProfileData((curr: any) =>
          curr ? { ...curr, posts: (curr.posts || []).map((p: any) => (p.id === postId ? updated : p)) } : curr
        );
      }
      setEditingPostId(null);
      showToast('Post updated.');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSavingPostEdit(false);
    }
  };

  const handleDeletePost = async (post: any) => {
    const isReel = post?.type === 'video';
    if (!window.confirm(`Delete this ${isReel ? 'Vybe reel' : 'post'} permanently?`)) return;
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const url = `/api/v1/social/posts/${post.id}`;
      const res = await fetch(url, {
        method: 'DELETE',
        headers
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not delete post');

      lastFeedSyncRef.current.at = 0;

      setPosts(prev => {
        const nextPosts = prev.filter(p => p.id !== post.id);
        writeSocialCache(`pixligram_feed_posts_v1_${myProfileKey || 'anon'}`, nextPosts.slice(0, 30));
        return nextPosts;
      });
      if (lightboxPost?.id === post.id) {
        setLightboxPost(null);
      }
      setProfileData((prev: any) => {
        if (!prev) return prev;
        const nextList = Array.isArray(prev.posts) ? prev.posts.filter((p: any) => p.id !== post.id) : prev.posts;
        return {
          ...prev,
          posts: nextList,
          videoPosts: Array.isArray(prev.videoPosts) ? prev.videoPosts.filter((p: any) => p.id !== post.id) : prev.videoPosts,
          savedPosts: Array.isArray(prev.savedPosts) ? prev.savedPosts.filter((p: any) => p.id !== post.id) : prev.savedPosts,
          repostedPosts: Array.isArray(prev.repostedPosts) ? prev.repostedPosts.filter((p: any) => p.id !== post.id) : prev.repostedPosts,
          postsCount: Array.isArray(nextList) ? nextList.length : Math.max(0, (prev.postsCount || 1) - 1)
        };
      });
      showToast(isReel ? 'Vybe reel deleted permanently.' : 'Post deleted permanently.');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleSharePost = async (post: any) => {
    const shareUrl = `${window.location.origin}/?tab=feed&post=${post.id}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${post.author_name} on PixLix Feed`,
          text: post.caption || 'Check out this post on PixLix!',
          url: shareUrl
        });
        return;
      } catch { }
    }
    navigator.clipboard.writeText(shareUrl);
    showToast('Post link copied to share!');
  };

  const filteredPosts = posts.filter(p => {
    if (feedScope === 'clips' && p.type !== 'video') return false;
    if (feedScope === 'fitcheck' && !p.fitCheck?.isFitCheck) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        (p.caption || '').toLowerCase().includes(q) ||
        (p.author_name || '').toLowerCase().includes(q) ||
        (p.location || '').toLowerCase().includes(q) ||
        (p.event_tag || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const canDeletePost = (p: any) => {
    if (currentUser?.role === 'admin') return true;
    if (currentUser?.id) return Boolean(p.author_id && p.author_id === currentUser.id);
    return !p.author_id && myPostIds.includes(p.id);
  };

  const isVybeView = !activeProfileKey && feedScope === 'clips';

  return (
    <div className={`max-w-6xl mx-auto ${isVybeView ? 'px-0 py-0 md:px-4 md:py-3' : 'px-2.5 sm:px-4 py-2.5 sm:py-6'}`}>
      <div className="flex flex-col md:flex-row md:items-start gap-3 sm:gap-4 md:gap-6">
        {/* Desktop Vertical Left Sidebar (Instagram Web Style) */}
        <aside className={`hidden md:flex md:flex-col md:w-56 lg:w-64 shrink-0 sticky ${isVybeView ? 'top-3' : 'top-20'} p-3.5 rounded-3xl bg-slate-900/95 border border-slate-800/90 shadow-xl space-y-1.5`}>
          <div className="px-3 pt-1 pb-2 border-b border-slate-800/80 mb-1">
            <div className="inline-flex items-center gap-2">
              <PixligramEmblem className="w-7 h-7 shrink-0 drop-shadow-[0_0_8px_rgba(236,72,153,0.35)]" />
              <PixligramWordmark className="text-base" />
            </div>
          </div>

          <button
            type="button"
            onClick={() => { setActiveProfileKey(null); setEditingProfile(false); setFeedScope('all'); }}
            className={`w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold transition-all flex items-center gap-3 ${!activeProfileKey && feedScope === 'all'
              ? 'bg-gradient-to-r from-fuchsia-500 to-rose-500 text-white shadow-lg shadow-rose-500/20'
              : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>All Feed</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveProfileKey(null); setEditingProfile(false); setFeedScope('following'); }}
            className={`w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold transition-all flex items-center gap-3 ${!activeProfileKey && feedScope === 'following'
              ? 'bg-cyan-500 text-slate-950 shadow-lg shadow-cyan-500/20'
              : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
          >
            <UserCheck className="w-4 h-4 shrink-0" />
            <span>Following</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveProfileKey(null); setEditingProfile(false); setFeedScope('clips'); }}
            className={`w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold transition-all flex items-center gap-3 ${!activeProfileKey && feedScope === 'clips'
              ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/20'
              : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
          >
            <VybeIcon className="w-4 h-4 shrink-0" />
            <span>Vybe</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveProfileKey(null); setEditingProfile(false); setFeedScope('fitcheck'); }}
            className={`w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold transition-all flex items-center justify-between gap-2 ${!activeProfileKey && feedScope === 'fitcheck'
              ? 'bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 shadow-lg shadow-emerald-500/20'
              : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
          >
            <span className="flex items-center gap-3">
              <Shirt className="w-4 h-4 shrink-0" />
              <span>FC • Fit Check</span>
            </span>
            <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase ${!activeProfileKey && feedScope === 'fitcheck' ? 'bg-slate-950/20 text-slate-950' : 'bg-emerald-500/20 text-emerald-300'}`}>
              Earn ₹
            </span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveProfileKey(null); setEditingProfile(false); setFeedScope('people'); }}
            className={`w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold transition-all flex items-center gap-3 ${!activeProfileKey && feedScope === 'people'
              ? 'bg-purple-600 text-white shadow-lg shadow-purple-500/20'
              : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
          >
            <Search className="w-4 h-4 shrink-0" />
            <span>Search</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveProfileKey(null);
              setEditingProfile(false);
              if (feedScope === 'notifications') {
                loadNotifications(false, true);
              } else {
                setFeedScope('notifications');
              }
            }}
            className={`w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold transition-all flex items-center justify-between gap-2 ${!activeProfileKey && feedScope === 'notifications'
              ? 'bg-gradient-to-r from-rose-500 to-pink-600 text-white shadow-lg shadow-rose-500/20'
              : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
          >
            <span className="flex items-center gap-3">
              <Heart className="w-4 h-4 shrink-0" />
              <span>Notifications</span>
            </span>
            {notifUnread > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black">
                {notifUnread}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => { setActiveProfileKey(null); setEditingProfile(false); setFeedScope('messages'); }}
            className={`w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold transition-all flex items-center justify-between gap-2 ${!activeProfileKey && feedScope === 'messages'
              ? 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/20'
              : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
          >
            <span className="flex items-center gap-3">
              <PingIcon className="w-4 h-4 shrink-0" />
              <span>Ping</span>
            </span>
            {totalUnread > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black">
                {totalUnread}
              </span>
            )}
          </button>

          <div className="pt-2 mt-2 border-t border-slate-800/80 space-y-1.5">
            <button
              type="button"
              onClick={() => {
                if (!isLoggedIn) {
                  showToast('Please log in to create a post or Moment.', 'error');
                  onOpenLogin?.();
                  return;
                }
                setComposerMode(feedScope === 'clips' ? 'vybe' : 'post');
                setComposerOpen(true);
              }}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 via-rose-500 to-fuchsia-600 text-white font-bold text-sm hover:brightness-110 shadow-lg shadow-rose-500/20 transition-all flex items-center gap-3"
            >
              <PlusSquare className="w-4 h-4 shrink-0" />
              <span>Create</span>
            </button>

            <button
              type="button"
              onClick={() => openProfile(myProfileKey, 'posts')}
              className={`w-full px-3.5 py-2.5 rounded-2xl font-bold text-sm transition-all flex items-center gap-3 border ${activeProfileKey === myProfileKey || activeProfileKey === LOGIN_REQUIRED_PROFILE
                ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow'
                : 'bg-slate-950/80 border-slate-800 text-slate-200 hover:border-cyan-500/50 hover:text-white'
                }`}
            >
              {isLoggedIn ? <User className="w-4 h-4 shrink-0" /> : <Lock className="w-4 h-4 shrink-0" />}
              <span>{isLoggedIn ? 'My Profile' : 'Log In / Profile'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="w-full px-3.5 py-2.5 rounded-2xl font-bold text-sm transition-all flex items-center gap-3 text-slate-300 hover:bg-slate-800/80 hover:text-white"
            >
              <Menu className="w-4 h-4 shrink-0" />
              <span>More / Settings</span>
            </button>
          </div>
        </aside>

        {/* Main Center/Right Column */}
        <div className="flex-1 min-w-0 space-y-3 sm:space-y-5">
          {/* Instagram-style Top Feed Upload Progress Bar */}
          {uploading && (
            <div className="p-2.5 sm:p-3 rounded-2xl bg-slate-900/95 border border-slate-800 shadow-lg space-y-2 animate-in fade-in duration-150">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl overflow-hidden bg-slate-950 border border-slate-800 shrink-0 flex items-center justify-center">
                    {uploadJobMeta?.thumbUrl && !uploadJobMeta.isVideo ? (
                      <img src={uploadJobMeta.thumbUrl} alt="Uploading" className="w-full h-full object-cover" />
                    ) : (
                      <Film className="w-5 h-5 text-cyan-400 animate-pulse" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">
                      {uploadStatusText || 'Sharing to Pixligram...'}
                    </p>
                    <p className="text-[10px] text-slate-400 truncate">
                      {uploadJobMeta?.label || 'Uploading media'}
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-xs font-mono font-extrabold text-cyan-300 shrink-0">
                  {uploadPercent}%
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-fuchsia-500 via-amber-400 to-cyan-400 transition-all duration-200"
                  style={{ width: `${Math.max(4, uploadPercent)}%` }}
                />
              </div>
            </div>
          )}

          {/* 1. Moments Strip Only (All navigation moved to Desktop Sidebar + Mobile Header & Bottom Bar) */}
          {!activeProfileKey && feedScope !== 'people' && feedScope !== 'notifications' && feedScope !== 'messages' && feedScope !== 'clips' && (
            <div className="p-2.5 sm:p-4 rounded-2xl sm:rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900 to-fuchsia-950/35 border border-slate-800/90 shadow-xl space-y-2.5">
              {/* Moments Bar (Real 24h Instagram-Style Stories — Separate from Posts) */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <div className="flex items-center gap-2 min-w-0">
                    <span>Moments (24h Stories)</span>
                    <span className="text-slate-500 font-normal normal-case">
                      {momentGroups.reduce((acc, g) => acc + (g.items?.length || 0), 0)} active
                    </span>
                  </div>
                  <div className="flex md:hidden items-center gap-1 bg-slate-950/90 border border-slate-800 rounded-full p-0.5 text-[10px] normal-case tracking-normal">
                    <button
                      type="button"
                      onClick={() => setFeedScope('all')}
                      className={`px-2 py-0.5 rounded-full font-bold transition-colors ${feedScope === 'all' ? 'bg-fuchsia-500 text-white' : 'text-slate-400'}`}
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() => setFeedScope('following')}
                      className={`px-2 py-0.5 rounded-full font-bold transition-colors ${feedScope === 'following' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400'}`}
                    >
                      Following
                    </button>
                    <button
                      type="button"
                      onClick={() => setFeedScope('fitcheck')}
                      className={`px-2 py-0.5 rounded-full font-bold transition-colors inline-flex items-center gap-1 ${feedScope === 'fitcheck' ? 'bg-emerald-500 text-slate-950' : 'text-emerald-300'}`}
                    >
                      <Shirt className="w-3 h-3" /> FC
                    </button>
                    <button
                      type="button"
                      onClick={() => setFeedScope('people')}
                      className="px-2 py-0.5 rounded-full font-bold text-purple-300 hover:text-white inline-flex items-center gap-1"
                      title="Search Pixligram"
                    >
                      <Search className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pt-1 pb-1">
                  {(() => {
                    const myGroupIdx = momentGroups.findIndex(g => g.isOwnGroup || g.profileKey === myProfileKey);
                    const myGroup = myGroupIdx >= 0 ? momentGroups[myGroupIdx] : null;
                    const myItems = myGroup?.items || [];
                    const myHasItems = myItems.length > 0;
                    const myRingClass = myHasItems
                      ? (myGroup?.hasUnseen ? 'pixligram-ring' : 'bg-slate-600/85')
                      : 'border-2 border-dashed border-cyan-400/70 bg-slate-950 flex items-center justify-center';
                    return (
                      <div className="flex flex-col items-center gap-1.5 shrink-0">
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => {
                              if (myGroup && myItems.length > 0) {
                                const firstUnseen = myItems.findIndex((it: any) => !it.viewedByMe);
                                setMomentViewer({ groupIndex: myGroupIdx, itemIndex: firstUnseen >= 0 ? firstUnseen : 0 });
                              } else {
                                setComposerMode('moment');
                                setComposerOpen(true);
                              }
                            }}
                            className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full p-[2.5px] transition-transform hover:scale-105 ${myRingClass}`}
                          >
                            {myGroup ? (
                              <div className="w-full h-full rounded-full overflow-hidden bg-slate-950 border-2 border-slate-950 flex items-center justify-center text-xs font-black text-white uppercase">
                                {myGroup.author_avatar ? (
                                  <img src={myGroup.author_avatar} alt={myGroup.author_name} className="w-full h-full object-cover object-[50%_20%]" />
                                ) : (
                                  String(authorName || currentUser?.name || 'ME').slice(0, 2)
                                )}
                              </div>
                            ) : (
                              <PlusSquare className="w-5 h-5 text-cyan-400" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => { setComposerMode('moment'); setComposerOpen(true); }}
                            title="Add Moment (24h Story)"
                            className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-cyan-500 text-slate-950 border-2 border-slate-950 flex items-center justify-center text-xs font-black hover:brightness-110"
                          >
                            +
                          </button>
                        </div>
                        <span className="text-[10px] sm:text-[11px] text-cyan-300 font-semibold max-w-[68px] truncate">
                          {myGroup ? `Your Story${myItems.length > 1 ? ` (${myItems.length})` : ''}` : 'Add Moment'}
                        </span>
                      </div>
                    );
                  })()}

                  {momentGroups
                    .map((grp, idx) => ({ grp, idx }))
                    .filter(({ grp }) => !(grp.isOwnGroup || grp.profileKey === myProfileKey))
                    .map(({ grp, idx }) => {
                      const items = grp.items || [];
                      return (
                        <button
                          key={`moment_grp_${grp.profileKey}`}
                          type="button"
                          onClick={() => {
                            const firstUnseen = items.findIndex((it: any) => !it.viewedByMe);
                            setMomentViewer({ groupIndex: idx, itemIndex: firstUnseen >= 0 ? firstUnseen : 0 });
                          }}
                          className="flex flex-col items-center gap-1.5 shrink-0 group"
                        >
                          <div className="relative">
                            <div
                              className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full p-[2.5px] group-hover:scale-105 transition-transform ${
                                items.length === 0
                                  ? 'bg-slate-700'
                                  : grp.hasUnseen
                                    ? 'pixligram-ring'
                                    : 'bg-slate-600/85'
                              }`}
                            >
                              <div className="w-full h-full rounded-full overflow-hidden bg-slate-950 border-2 border-slate-950 flex items-center justify-center text-xs font-black text-white uppercase">
                                {grp.author_avatar ? (
                                  <img
                                    src={grp.author_avatar}
                                    alt={grp.author_name}
                                    className="w-full h-full object-cover object-[50%_20%]"
                                  />
                                ) : (
                                  String(grp.author_name || 'PX').slice(0, 2)
                                )}
                              </div>
                            </div>
                            {items.length > 1 && (
                              <span className="absolute -bottom-0.5 -right-0.5 px-1.5 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-[9px] font-black text-white">
                                {items.length}
                              </span>
                            )}
                          </div>
                          <span className={`text-[10px] sm:text-[11px] max-w-[64px] truncate ${grp.hasUnseen ? 'text-white font-semibold' : 'text-slate-400'}`}>
                            {grp.author_name.split(' ')[0]}
                          </span>
                        </button>
                      );
                    })}
                </div>
              </div>
            </div>
          )}

          {/* Active Fit Check Creator Bar when viewing FC Feed */}
          {!activeProfileKey && feedScope === 'fitcheck' && (
            <div className="p-4 rounded-3xl bg-gradient-to-r from-emerald-950/50 via-slate-900 to-cyan-950/50 border border-emerald-500/35 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-sm font-black text-white flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-lg bg-emerald-500 text-slate-950 text-[10px] font-black uppercase">FC</span>
                  Fit Check Arena • Rate &amp; Earn
                </div>
                <p className="text-xs text-slate-300">
                  Upload your outfit look to earn real ₹5–₹100 Super-Rating tips directly into your FC Creator Wallet.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {isLoggedIn && (
                  <button
                    type="button"
                    onClick={openCreatorWallet}
                    className="px-3.5 py-2 rounded-xl bg-slate-950 border border-emerald-500/40 text-emerald-300 hover:border-emerald-400 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Wallet className="w-3.5 h-3.5" /> FC Wallet
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (!isLoggedIn) {
                      showToast('Please log in to post your FC Fit Check.', 'error');
                      onOpenLogin?.();
                      return;
                    }
                    setComposerMode('fitcheck');
                    setComposerOpen(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-black text-xs hover:brightness-110 inline-flex items-center gap-1.5 shadow-lg shadow-emerald-500/20"
                >
                  <Shirt className="w-3.5 h-3.5" /> Post Fit Check
                </button>
              </div>
            </div>
          )}

          {/* Active #hashtag chip only when user clicks a tag in a caption */}
          {searchQuery.trim() && (
            <div className="max-w-xl mx-auto flex items-center justify-between px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs">
              <span className="text-slate-300">
                Showing posts matching <strong className="text-cyan-400">{searchQuery}</strong> ({filteredPosts.length})
              </span>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-slate-400 hover:text-white inline-flex items-center gap-1 font-semibold"
              >
                <X className="w-3.5 h-3.5" /> Clear
              </button>
            </div>
          )}

          {/* 2. Instagram Profile View OR Profiles Directory OR Direct Messages OR Feed Body */}
          {activeProfileKey ? (
            <div className="max-w-3xl mx-auto space-y-5">
              {activeProfileKey === LOGIN_REQUIRED_PROFILE ? (
                <div className="max-w-md mx-auto mt-4 p-6 sm:p-8 rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl text-center space-y-5">
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-cyan-500/20 via-fuchsia-500/20 to-amber-500/20 border border-cyan-500/35 flex items-center justify-center mx-auto relative">
                    <User className="w-7 h-7 text-cyan-400" />
                    <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-slate-950 border border-slate-700 flex items-center justify-center">
                      <Lock className="w-3 h-3 text-amber-400" />
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="text-xl font-extrabold text-white">Sign In to View Your Profile</h2>
                    <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                      Log in with your Customer or Studio account to access your profile, customize your theme, arrange your grid, and view Saved posts.
                    </p>
                  </div>
                  <div className="space-y-2.5">
                    {onOpenLogin && (
                      <button
                        type="button"
                        onClick={onOpenLogin}
                        className="w-full py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-black text-sm hover:brightness-110 shadow-lg shadow-cyan-500/20 flex items-center justify-center gap-2 transition-all"
                      >
                        <KeyRound className="w-4 h-4" /> Log In / Register Account
                      </button>
                    )}
                    {onNavigateTab && (
                      <button
                        type="button"
                        onClick={() => onNavigateTab('photographer')}
                        className="w-full py-2.5 rounded-2xl bg-slate-950 border border-slate-800 hover:border-cyan-500/40 text-xs font-bold text-slate-200 flex items-center justify-center gap-2 transition-colors"
                      >
                        <Building2 className="w-4 h-4 text-cyan-400" /> Studio Sign In
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveProfileKey(null)}
                      className="w-full py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white inline-flex items-center justify-center gap-1.5"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Back to Feed
                    </button>
                  </div>
                </div>
              ) : loadingProfile || !profileData ? (
                <div className="p-12 text-center text-slate-400 text-sm flex items-center justify-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" /> Loading profile...
                </div>
              ) : (() => {
                const activeThemeId: ProfileThemeId =
                  profileData.isOwnProfile && (arrangingGrid || editingProfile)
                    ? arrangeProfileTheme
                    : ((profileData.profileTheme as ProfileThemeId) || 'midnight');
                const themeMeta =
                  PROFILE_PAGE_THEMES.find(t => t.id === activeThemeId) || PROFILE_PAGE_THEMES[0];
                return (
                  <div
                    data-keep-dark={themeMeta.id !== 'midnight' && !themeMeta.isLight ? 'true' : undefined}
                    className={`space-y-5 transition-all ${themeMeta.wrapperCls}`}
                  >
                    {/* Instagram Profile Top Navigation Bar */}
                    {/* Desktop Inline Profile Top Bar (Mobile already shows @username + Scan + QR in Main Header) */}
                    <div className="hidden md:flex items-center justify-between px-1">
                      <button
                        type="button"
                        onClick={() => { setActiveProfileKey(null); setEditingProfile(false); }}
                        className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 hover:text-white inline-flex items-center gap-1.5 text-xs font-bold"
                      >
                        <ArrowLeft className="w-4 h-4 text-cyan-400" /> Back to Feed
                      </button>
                      <div className="flex items-center gap-2">
                        {profileData.isOwnProfile && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setSettingsOpen(false);
                                openCreatorWallet();
                              }}
                              className="p-2.5 rounded-xl bg-gradient-to-r from-emerald-950/40 to-cyan-950/40 hover:brightness-110 border border-emerald-500/40 inline-flex items-center gap-2 text-left transition-all"
                            >
                              <span className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                                <Wallet className="w-4 h-4 text-emerald-400" /> FC Wallet
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">Earn ₹</span>
                            </button>

                            {onOpenScanner && (
                              <button
                                type="button"
                                onClick={onOpenScanner}
                                className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-emerald-300 hover:text-emerald-200 hover:border-emerald-500/40 transition-colors inline-flex items-center gap-1.5 text-xs font-bold"
                                title="QR / Barcode Scanner"
                                aria-label="QR / Barcode Scanner"
                              >
                                <ScanLine className="w-3.5 h-3.5" /> Scan QR
                              </button>
                            )}
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => (profileData.isOwnProfile ? setProfileQrModalOpen(true) : handleShareProfile())}
                          className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-fuchsia-300 hover:text-cyan-300 hover:border-fuchsia-500/40 transition-colors inline-flex items-center gap-1.5 text-xs font-bold"
                          title={profileData.isOwnProfile ? 'My QR / Barcode' : 'Share Profile Link'}
                          aria-label={profileData.isOwnProfile ? 'Profile QR Code' : 'Share Profile Link'}
                        >
                          {profileData.isOwnProfile ? <><QrCode className="w-3.5 h-3.5" /> Profile QR</> : <><Share2 className="w-3.5 h-3.5" /> Share Profile</>}
                        </button>
                      </div>
                    </div>

                    {/* Instagram Profile Card */}
                    <div className={`p-5 sm:p-6 rounded-3xl border space-y-5 transition-all ${themeMeta.cardCls}`}>
                      <div className="flex items-center gap-5 sm:gap-8">
                        {/* Moment-Aware Story Ring Avatar (Colored Gradient Border = Active 24h Moments, Plain = None) */}
                        {(() => {
                          const dpMoment = getMomentStatusForProfile(profileData.profileKey);
                          const ringCls = dpMoment.hasMoment
                            ? 'p-[3px] pixligram-ring cursor-pointer hover:scale-105'
                            : 'p-[2px] bg-slate-800 border border-slate-700 cursor-pointer hover:border-cyan-500/60 hover:scale-105';
                          return (
                            <div className="relative shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setDpLightboxData({
                                    imageUrl: profileData.avatarUrl || null,
                                    displayName: profileData.displayName || 'PixLix Member',
                                    username: profileData.username || '',
                                    hasMoment: dpMoment.hasMoment,
                                    momentGroupIdx: dpMoment.groupIndex,
                                    isOwnProfile: Boolean(profileData.isOwnProfile)
                                  })
                                }
                                title="Click to view Profile Photo (DP)"
                                className={`w-20 h-20 sm:w-24 sm:h-24 rounded-full transition-transform block ${ringCls}`}
                              >
                                <div className="w-full h-full rounded-full overflow-hidden bg-slate-950 border-2 border-slate-950 flex items-center justify-center">
                                  {profileData.avatarUrl ? (
                                    <img src={profileData.avatarUrl} alt={profileData.displayName} className="w-full h-full object-cover" />
                                  ) : (
                                    <span className="text-xl sm:text-2xl font-black text-white uppercase">
                                      {String(profileData.displayName || 'PX').slice(0, 2)}
                                    </span>
                                  )}
                                </div>
                              </button>
                              {profileData.isOwnProfile && (
                                <>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      avatarInputRef.current?.click();
                                    }}
                                    disabled={uploadingAvatar}
                                    className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-cyan-500 text-slate-950 border-2 border-slate-900 flex items-center justify-center shadow-lg hover:brightness-110"
                                    title="Change Profile Photo"
                                  >
                                    {uploadingAvatar ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                                  </button>
                                  <input
                                    ref={avatarInputRef}
                                    type="file"
                                    accept="image/*"
                                    onChange={e => {
                                      handleUploadAvatar(e.target.files?.[0] || null);
                                      e.target.value = '';
                                    }}
                                    className="hidden"
                                  />
                                </>
                              )}
                            </div>
                          );
                        })()}

                        {/* Instagram 3-Column Stats (Inline Horizontal) */}
                        <div className="grid grid-cols-3 gap-2 sm:gap-4 flex-1 text-center">
                          <button
                            type="button"
                            onClick={() => { setProfileTab('posts'); setFollowModalMode(null); }}
                            className={`p-2 rounded-2xl transition-colors ${themeMeta.statHoverCls}`}
                          >
                            <div className={`text-lg sm:text-2xl font-black ${themeMeta.titleCls}`}>{profileData.postsCount || 0}</div>
                            <div className={`text-[11px] sm:text-xs font-medium ${themeMeta.isLight ? 'text-slate-500' : 'text-slate-400'}`}>posts</div>
                          </button>
                          <button
                            type="button"
                            onClick={() => { setFollowModalSearch(''); setFollowModalMode('followers'); }}
                            className={`p-2 rounded-2xl transition-colors ${themeMeta.statHoverCls}`}
                          >
                            <div className={`text-lg sm:text-2xl font-black ${themeMeta.titleCls}`}>{profileData.followersCount || 0}</div>
                            <div className={`text-[11px] sm:text-xs font-medium ${themeMeta.isLight ? 'text-slate-500' : 'text-slate-400'}`}>followers</div>
                          </button>
                          <button
                            type="button"
                            onClick={() => { setFollowModalSearch(''); setFollowModalMode('following'); }}
                            className={`p-2 rounded-2xl transition-colors ${themeMeta.statHoverCls}`}
                          >
                            <div className={`text-lg sm:text-2xl font-black ${themeMeta.titleCls}`}>{profileData.followingCount || 0}</div>
                            <div className={`text-[11px] sm:text-xs font-medium ${themeMeta.isLight ? 'text-slate-500' : 'text-slate-400'}`}>following</div>
                          </button>
                        </div>
                      </div>

                      {/* Instagram Name + Bio Block */}
                      <div className="space-y-1">
                        <div className={`text-sm sm:text-base font-bold ${themeMeta.titleCls}`}>{profileData.displayName}</div>
                        {profileData.bio && (
                          <p className={`text-xs sm:text-sm leading-relaxed max-w-xl ${themeMeta.subTextCls}`}>{profileData.bio}</p>
                        )}
                        {profileData.location && (
                          <p className={`text-xs flex items-center gap-1 pt-0.5 ${themeMeta.isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                            <MapPin className="w-3.5 h-3.5 text-rose-400" /> {profileData.location}
                          </p>
                        )}
                      </div>

                      {/* Full-Width Instagram Action Buttons Row */}
                      <div className={`grid ${profileData.isOwnProfile ? 'grid-cols-3' : 'grid-cols-4'} gap-2`}>
                        {profileData.isOwnProfile ? (
                          <>
                            <button
                              type="button"
                              onClick={() => { setArrangingGrid(false); setEditingProfile(!editingProfile); }}
                              className={`py-2.5 px-2 sm:px-4 rounded-xl text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${themeMeta.btnCls}`}
                            >
                              <Edit3 className="w-3.5 h-3.5 text-cyan-400 shrink-0" /> {editingProfile ? 'Close' : 'Edit Profile'}
                            </button>
                            <button
                              type="button"
                              onClick={handleShareProfile}
                              className={`py-2.5 px-2 sm:px-4 rounded-xl text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${themeMeta.btnCls}`}
                            >
                              <Share2 className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" /> Share
                            </button>
                            <button
                              type="button"
                              onClick={() => (arrangingGrid ? setArrangingGrid(false) : startArrangeGrid())}
                              className={`py-2.5 px-2 sm:px-4 rounded-xl text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${arrangingGrid
                                ? 'bg-cyan-500 text-slate-950 shadow-lg shadow-cyan-500/20'
                                : themeMeta.btnCls
                                }`}
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" /> {arrangingGrid ? 'Done' : 'Arrange'}
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleFollow(profileData.profileKey, profileData.displayName)}
                              className={`py-2.5 px-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all ${profileData.isFollowing
                                ? 'bg-slate-800 border border-slate-700 text-emerald-300 hover:border-rose-500/40 hover:text-rose-300'
                                : 'bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 shadow-lg shadow-cyan-500/20 hover:brightness-110'
                                }`}
                            >
                              {profileData.isFollowing ? <><UserCheck className="w-4 h-4 shrink-0" /> Following</> : <><UserPlus className="w-4 h-4 shrink-0" /> Follow</>}
                            </button>
                            <button
                              type="button"
                              onClick={() => openChatWith(profileData.profileKey)}
                              className="py-2.5 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <PingIcon className="w-4 h-4 text-emerald-400 shrink-0" /> Ping
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStartCall(profileData, 'audio')}
                              className="py-2.5 px-2.5 rounded-xl bg-slate-800 hover:bg-emerald-600/30 border border-slate-700 hover:border-emerald-500/50 text-emerald-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                              title="Ping Voice Call"
                            >
                              <Phone className="w-3.5 h-3.5 shrink-0" /> Voice
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStartCall(profileData, 'video')}
                              className="py-2.5 px-2.5 rounded-xl bg-slate-800 hover:bg-cyan-600/30 border border-slate-700 hover:border-cyan-500/50 text-cyan-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                              title="Ping Video Call"
                            >
                              <Video className="w-3.5 h-3.5 shrink-0" /> Video
                            </button>
                          </>
                        )}
                      </div>

                      {/* Inline Edit Profile Form */}
                      {editingProfile && profileData.isOwnProfile && (
                        <form onSubmit={handleSaveProfile} className="pt-4 border-t border-slate-800 space-y-3">
                          <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-950 border border-slate-800">
                            <span className="text-xs text-slate-300 font-semibold">Profile Picture</span>
                            <button
                              type="button"
                              onClick={() => avatarInputRef.current?.click()}
                              disabled={uploadingAvatar}
                              className="px-3 py-1.5 rounded-lg bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-bold hover:bg-cyan-500 hover:text-slate-950 transition-colors"
                            >
                              {uploadingAvatar ? 'Uploading...' : 'Change Photo'}
                            </button>
                          </div>
                          <div className="grid sm:grid-cols-2 gap-3">
                            <div>
                              <label className="text-xs text-slate-300 font-semibold">Display Name *</label>
                              <input
                                type="text"
                                value={editDisplayName}
                                onChange={e => setEditDisplayName(e.target.value)}
                                className="w-full mt-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                                required
                              />
                            </div>
                            <div>
                              <label className="text-xs text-slate-300 font-semibold flex items-center justify-between">
                                <span>Unique Username</span>
                                <span className="text-[10px] text-slate-500 font-normal">Used for Search & Verification</span>
                              </label>
                              <input
                                type="text"
                                value={editUsername}
                                onChange={e => setEditUsername(e.target.value)}
                                placeholder="@unique_username"
                                className={`w-full mt-1 px-3 py-2 bg-slate-950 border rounded-xl text-xs text-white font-mono focus:outline-none ${usernameCheck.status === 'taken' || usernameCheck.status === 'invalid'
                                  ? 'border-rose-500'
                                  : usernameCheck.status === 'available'
                                    ? 'border-emerald-500'
                                    : 'border-slate-700'
                                  }`}
                              />
                              {usernameCheck.status !== 'idle' && (
                                <div className="mt-1 flex items-center justify-between gap-2 text-[10px]">
                                  <span
                                    className={
                                      usernameCheck.status === 'available'
                                        ? 'text-emerald-400 font-semibold'
                                        : usernameCheck.status === 'checking'
                                          ? 'text-slate-400'
                                          : 'text-rose-400 font-semibold'
                                    }
                                  >
                                    {usernameCheck.status === 'checking' ? 'Checking availability...' : usernameCheck.message}
                                  </span>
                                  {usernameCheck.suggestion && (
                                    <button
                                      type="button"
                                      onClick={() => setEditUsername(usernameCheck.suggestion!)}
                                      className="text-cyan-400 hover:underline font-mono font-bold shrink-0"
                                    >
                                      Use {usernameCheck.suggestion}
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="grid sm:grid-cols-2 gap-3">
                            <div>
                              <label className="text-xs text-slate-300 font-semibold">Location</label>
                              <input
                                type="text"
                                value={editLocation}
                                onChange={e => setEditLocation(e.target.value)}
                                placeholder="e.g. Jaipur, India"
                                className="w-full mt-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                              />
                            </div>
                            <div>
                              <label className="text-xs text-slate-300 font-semibold">Bio</label>
                              <input
                                type="text"
                                value={editBio}
                                onChange={e => setEditBio(e.target.value)}
                                placeholder="Wedding stories, portraits & celebrations"
                                className="w-full mt-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                              />
                            </div>
                          </div>

                          {/* Profile Page Theme Selector inside Edit Profile */}
                          <div className="p-3 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-2">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-bold text-cyan-300">Page Theme</span>
                              <span className="text-slate-400">{themeMeta.label}</span>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {PROFILE_PAGE_THEMES.map(tm => (
                                <button
                                  key={`edit_tm_${tm.id}`}
                                  type="button"
                                  onClick={() => setArrangeProfileTheme(tm.id)}
                                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border inline-flex items-center gap-1.5 transition-all ${arrangeProfileTheme === tm.id
                                    ? 'bg-slate-800 text-white border-cyan-400 ring-2 ring-cyan-400/30'
                                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                                    }`}
                                >
                                  <span
                                    className="w-3.5 h-3.5 rounded-full border border-white/25 shrink-0"
                                    style={{ background: tm.swatch }}
                                  />
                                  <span>{tm.label}</span>
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingProfile(false)}
                              className="px-4 py-2 text-xs text-slate-400 hover:text-white"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={savingProfile || usernameCheck.status === 'taken' || usernameCheck.status === 'invalid'}
                              className="px-5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs hover:brightness-110 disabled:opacity-40"
                            >
                              {savingProfile ? 'Saving...' : 'Save Profile'}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>

                    {/* Instagram Profile Grid Sub-Tabs: All Posts | Vybe | Reposts | Saved | Events */}
                    <div className="space-y-3">
                      <div className={`grid ${profileData.isOwnProfile ? 'grid-cols-5' : 'grid-cols-3'} border-b border-slate-800`}>
                        <button
                          type="button"
                          onClick={() => setProfileMediaFilter('all')}
                          className={`py-2.5 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 border-b-2 transition-colors ${profileMediaFilter === 'all' ? 'border-white text-white' : 'border-transparent text-slate-500 hover:text-slate-300'
                            }`}
                        >
                          <Grid className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> Posts ({profileData.posts?.length || 0})
                        </button>
                        <button
                          type="button"
                          onClick={() => setProfileMediaFilter('video')}
                          className={`py-2.5 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 border-b-2 transition-colors ${profileMediaFilter === 'video' ? 'border-white text-white' : 'border-transparent text-slate-500 hover:text-slate-300'
                            }`}
                        >
                          <VybeIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> Vybe ({(profileData.posts || []).filter((p: any) => p.type === 'video').length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setProfileMediaFilter('reposts')}
                          className={`py-2.5 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 border-b-2 transition-colors ${profileMediaFilter === 'reposts' ? 'border-white text-emerald-300' : 'border-transparent text-slate-500 hover:text-slate-300'
                            }`}
                        >
                          <Repeat2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> Reposts ({profileData.repostedPosts?.length || 0})
                        </button>
                        {profileData.isOwnProfile && (
                          <>
                            <button
                              type="button"
                              onClick={() => setProfileMediaFilter('saved')}
                              className={`py-2.5 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 border-b-2 transition-colors ${profileMediaFilter === 'saved' ? 'border-white text-amber-300' : 'border-transparent text-slate-500 hover:text-slate-300'
                                }`}
                            >
                              <Bookmark className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> Saved ({profileData.savedPosts?.length || 0})
                            </button>
                            <button
                              type="button"
                              onClick={() => setProfileMediaFilter('events')}
                              className={`py-2.5 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 border-b-2 transition-colors ${profileMediaFilter === 'events' ? 'border-cyan-400 text-cyan-300' : 'border-transparent text-slate-500 hover:text-slate-300'
                                }`}
                            >
                              <Camera className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> Events ({(profileData.linkedEvents || myLinkedEvents || []).length})
                            </button>
                          </>
                        )}
                      </div>

                      {arrangingGrid && profileData.isOwnProfile && profileMediaFilter === 'all' && (
                        <div className="p-3 sm:p-4 rounded-2xl bg-slate-900/95 border border-cyan-500/40 shadow-xl space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="text-xs font-extrabold text-cyan-300 flex items-center gap-1.5">
                                <SlidersHorizontal className="w-3.5 h-3.5" /> Customize Profile Grid &amp; Collage
                              </div>
                              <div className="text-[11px] text-slate-400">
                                Choose a Collage template, auto-sort, drag or tap ← → to arrange, and Pin up to 3 posts
                              </div>
                            </div>

                            {/* Collage Gap Style */}
                            <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-[10px]">
                              <button
                                type="button"
                                onClick={() => setArrangeGridGap('spaced')}
                                className={`px-2 py-1 rounded-lg font-bold transition-colors ${arrangeGridGap === 'spaced' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
                                  }`}
                              >
                                Carded
                              </button>
                              <button
                                type="button"
                                onClick={() => setArrangeGridGap('tight')}
                                className={`px-2 py-1 rounded-lg font-bold transition-colors ${arrangeGridGap === 'tight' ? 'bg-fuchsia-500 text-white' : 'text-slate-400 hover:text-white'
                                  }`}
                              >
                                Seamless Collage
                              </button>
                            </div>
                          </div>

                          {/* Profile Page Theme Picker inside Arrange */}
                          <div className="space-y-1.5 pt-1 border-t border-slate-800/70">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Page Theme</div>
                            <div className="flex flex-wrap gap-1.5">
                              {PROFILE_PAGE_THEMES.map(tm => (
                                <button
                                  key={`arr_tm_${tm.id}`}
                                  type="button"
                                  onClick={() => setArrangeProfileTheme(tm.id)}
                                  className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border inline-flex items-center gap-1.5 transition-all ${arrangeProfileTheme === tm.id
                                    ? 'bg-slate-800 text-white border-cyan-400 ring-2 ring-cyan-400/25'
                                    : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
                                    }`}
                                >
                                  <span
                                    className="w-3 h-3 rounded-full border border-white/25 shrink-0"
                                    style={{ background: tm.swatch }}
                                  />
                                  <span>{tm.label}</span>
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Grid & Collage Template Picker */}
                          <div className="space-y-1.5">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Layout &amp; Collage Style</div>
                            <div className="flex flex-wrap gap-1.5">
                              {PROFILE_LAYOUT_PRESETS.map(preset => (
                                <button
                                  key={preset.id}
                                  type="button"
                                  onClick={() => {
                                    setArrangeGridLayout(preset.id);
                                    setArrangeGridAspect(preset.id === 'portrait-3' ? 'portrait' : 'square');
                                  }}
                                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all inline-flex items-center gap-1.5 ${arrangeGridLayout === preset.id
                                    ? 'bg-gradient-to-r from-cyan-500 to-fuchsia-500 text-slate-950 border-white/20 shadow'
                                    : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
                                    }`}
                                >
                                  <span>{preset.label}</span>
                                  <span
                                    className={`text-[9px] px-1.5 py-0.5 rounded uppercase ${arrangeGridLayout === preset.id
                                      ? 'bg-black/25 text-white'
                                      : preset.badge === 'Collage'
                                        ? 'bg-fuchsia-500/20 text-fuchsia-300'
                                        : 'bg-slate-800 text-slate-400'
                                      }`}
                                  >
                                    {preset.badge}
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Quick Auto-Arrange Sort Options */}
                          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800/70">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">Auto-Sort:</span>
                            {[
                              { id: 'latest' as const, label: 'Latest First' },
                              { id: 'likes' as const, label: 'Top Liked ❤️' },
                              { id: 'videos' as const, label: 'Vybe First 🎬' },
                              { id: 'photos' as const, label: 'Photos First 📸' }
                            ].map(opt => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => applyQuickSortArrange(opt.id)}
                                className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-cyan-500/40 text-[10px] font-semibold text-slate-200 transition-colors"
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-800/80">
                            <button
                              type="button"
                              onClick={handleResetArrangeOrder}
                              className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-slate-300 hover:text-white text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <RotateCcw className="w-3 h-3" /> Reset Default
                            </button>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={savingArrange}
                                onClick={() => setArrangingGrid(false)}
                                className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-[11px] font-semibold"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={savingArrange}
                                onClick={handleSaveArrangeGrid}
                                className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 text-slate-950 font-black text-[11px] hover:brightness-110 disabled:opacity-50 inline-flex items-center gap-1"
                              >
                                <Check className="w-3.5 h-3.5" /> {savingArrange ? 'Saving...' : 'Save Layout'}
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {profileMediaFilter === 'events' && profileData.isOwnProfile ? (
                        (() => {
                          const profInvites = profileData.pendingEventInvites || myPendingEventInvites || [];
                          const profLinked = profileData.linkedEvents || myLinkedEvents || [];
                          return (
                            <div className="space-y-3">
                              {profInvites.length > 0 && (
                                <div className="p-3.5 rounded-2xl bg-gradient-to-r from-fuchsia-950/35 via-slate-900 to-cyan-950/35 border border-fuchsia-500/40 space-y-2.5">
                                  <div className="text-xs font-extrabold text-fuchsia-300 flex items-center gap-1.5">
                                    <Sparkles className="w-3.5 h-3.5" /> Pending Studio Event Invites ({profInvites.length})
                                  </div>
                                  {profInvites.map((inv: any) => (
                                    <div key={`prof_inv_${inv.id}`} className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-2">
                                      <div className="min-w-0">
                                        <div className="text-xs font-bold text-white truncate">{inv.title}</div>
                                        <div className="text-[10px] text-slate-400 truncate">
                                          {inv.studioName} • <span className="font-mono text-cyan-300">{inv.publicCode}</span>
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <button
                                          type="button"
                                          disabled={eventInviteRespondingId === inv.eventId}
                                          onClick={() => handleRespondEventInvite(inv.eventId, 'accept')}
                                          className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-cyan-500 to-fuchsia-500 text-white font-bold text-[11px]"
                                        >
                                          Accept
                                        </button>
                                        <button
                                          type="button"
                                          disabled={eventInviteRespondingId === inv.eventId}
                                          onClick={() => handleRespondEventInvite(inv.eventId, 'decline')}
                                          className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 text-[11px] font-semibold"
                                        >
                                          Decline
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {profLinked.length === 0 ? (
                                <div className="p-10 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-2">
                                  <Camera className="w-8 h-8 text-slate-500 mx-auto" />
                                  <div className="text-sm font-bold text-white">No Linked Event Galleries Yet</div>
                                  <p className="text-xs text-slate-400">
                                    Accept a studio @username gallery invitation or link an Event Code from the Event tab.
                                  </p>
                                </div>
                              ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  {profLinked.map((evt: any) => (
                                    <div key={`prof_ev_${evt.id}`} className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden shadow-lg flex flex-col">
                                      <div className="relative h-36 bg-slate-950 overflow-hidden">
                                        {evt.coverUrl ? (
                                          <img src={evt.coverUrl} alt={evt.title} className="w-full h-full object-cover" />
                                        ) : (
                                          <div className="w-full h-full flex items-center justify-center text-slate-600">
                                            <Camera className="w-8 h-8" />
                                          </div>
                                        )}
                                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                                        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-lg bg-black/75 border border-cyan-400/40 text-cyan-300 font-mono text-[10px] font-bold">
                                          {evt.publicCode}
                                        </span>
                                        <div className="absolute bottom-2.5 left-2.5 right-2.5">
                                          <div className="text-sm font-bold text-white truncate">{evt.title}</div>
                                          <div className="text-[10px] text-slate-200 truncate">{evt.venue || 'Event'} • {evt.eventDate}</div>
                                        </div>
                                      </div>
                                      <div className="p-3 flex items-center justify-between gap-2">
                                        <span className="text-[11px] text-slate-400">
                                          {evt.photo_count ?? 0} Photos • {evt.video_count ?? 0} Videos
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => (onOpenCustomerEvent ? onOpenCustomerEvent(evt) : onNavigateTab?.('customer'))}
                                          className="px-3 py-1.5 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs hover:brightness-110"
                                        >
                                          Open Gallery
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })()
                      ) : (() => {
                        const rawAllPosts = profileData.posts || [];
                        const arrangedPosts =
                          arrangingGrid && profileMediaFilter === 'all'
                            ? [
                              ...arrangeOrderIds
                                .map(id => rawAllPosts.find((p: any) => p.id === id))
                                .filter(Boolean),
                              ...rawAllPosts.filter((p: any) => !arrangeOrderIds.includes(p.id))
                            ]
                            : rawAllPosts;
                        const gridPosts =
                          profileMediaFilter === 'reposts'
                            ? (profileData.repostedPosts || [])
                            : profileMediaFilter === 'saved'
                              ? (profileData.savedPosts || [])
                              : arrangedPosts.filter((p: any) =>
                                profileMediaFilter === 'video' ? p.type === 'video' : true
                              );
                        const activeLayout: ProfileGridLayoutId =
                          profileMediaFilter === 'all'
                            ? arrangingGrid
                              ? arrangeGridLayout
                              : ((profileData.gridLayout as ProfileGridLayoutId) ||
                                ((profileData.gridAspect === 'portrait' ? 'portrait-3' : 'grid-3')))
                            : 'grid-3';
                        const activeGap: 'spaced' | 'tight' =
                          profileMediaFilter === 'all'
                            ? arrangingGrid
                              ? arrangeGridGap
                              : (profileData.gridGap === 'tight' ? 'tight' : 'spaced')
                            : 'spaced';
                        const activePinnedList: string[] = arrangingGrid
                          ? arrangePinnedIds
                          : (Array.isArray(profileData.pinnedPostIds) ? profileData.pinnedPostIds : []);

                        if (gridPosts.length === 0) {
                          return (
                            <div className="p-10 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-3">
                              <Grid className="w-8 h-8 text-slate-500 mx-auto" />
                              <div className="text-sm font-bold text-white">
                                {profileMediaFilter === 'video'
                                  ? 'No Vybe reels yet'
                                  : profileMediaFilter === 'reposts'
                                    ? 'No reposts yet'
                                    : profileMediaFilter === 'saved'
                                      ? 'No saved posts yet'
                                      : 'No posts yet'}
                              </div>
                              {profileData.isOwnProfile && profileMediaFilter !== 'saved' && profileMediaFilter !== 'reposts' && (
                                <button
                                  type="button"
                                  onClick={() => setComposerOpen(true)}
                                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-fuchsia-500 to-rose-500 text-white font-bold text-xs inline-flex items-center gap-1.5"
                                >
                                  <PlusSquare className="w-4 h-4" /> Share Your First Post
                                </button>
                              )}
                            </div>
                          );
                        }
                        return (
                          <div className={getProfileGridContainerClass(activeLayout, activeGap)}>
                            {gridPosts.map((p: any, idx: number) => {
                              const isPinned = profileMediaFilter === 'all' && activePinnedList.includes(p.id);
                              const tileCls = getProfileTileClass(activeLayout, idx, activeGap);
                              const useHiRes = activeLayout.startsWith('collage-') && p.previewUrl;
                              const mediaSrc = useHiRes ? p.previewUrl : (p.thumbnailUrl || p.previewUrl);
                              if (arrangingGrid && profileMediaFilter === 'all') {
                                return (
                                  <div
                                    key={p.id}
                                    draggable
                                    onDragStart={() => setDragPostId(p.id)}
                                    onDragOver={e => e.preventDefault()}
                                    onDrop={e => {
                                      e.preventDefault();
                                      if (dragPostId) reorderArrangePost(dragPostId, p.id);
                                      setDragPostId(null);
                                    }}
                                    onDragEnd={() => setDragPostId(null)}
                                    className={`relative ${tileCls} overflow-hidden bg-slate-900 border-2 transition-all cursor-grab active:cursor-grabbing ${dragPostId === p.id
                                      ? 'border-cyan-400 opacity-60 scale-95'
                                      : isPinned
                                        ? 'border-amber-400/80'
                                        : 'border-slate-700 hover:border-cyan-500/60'
                                      }`}
                                  >
                                    {mediaSrc ? (
                                      <img
                                        src={mediaSrc}
                                        alt={p.caption || profileData.displayName}
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <div className="w-full h-full flex items-center justify-center text-slate-500">
                                        <Camera className="w-6 h-6" />
                                      </div>
                                    )}
                                    <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/75 pointer-events-none" />

                                    {/* Top Row: Order # + Pin Toggle */}
                                    <div className="absolute top-1.5 inset-x-1.5 flex items-center justify-between gap-1">
                                      <span className="px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono font-bold text-white">
                                        #{idx + 1}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => togglePinInArrange(p.id)}
                                        className={`p-1 rounded-lg border text-[10px] font-bold transition-colors ${isPinned
                                          ? 'bg-amber-400 text-slate-950 border-amber-300'
                                          : 'bg-black/70 text-slate-200 border-white/20 hover:bg-slate-800'
                                          }`}
                                        title={isPinned ? 'Unpin Post' : 'Pin to Top'}
                                      >
                                        <Pin className="w-3 h-3" />
                                      </button>
                                    </div>

                                    {/* Bottom Row: Left / Right Reorder Arrows */}
                                    <div className="absolute bottom-1.5 inset-x-1.5 flex items-center justify-between gap-1">
                                      <button
                                        type="button"
                                        disabled={idx === 0}
                                        onClick={() => moveArrangePost(p.id, -1)}
                                        className="p-1.5 rounded-lg bg-black/80 text-white hover:bg-cyan-500 hover:text-slate-950 disabled:opacity-30 transition-colors"
                                        title="Move Earlier"
                                      >
                                        <ChevronLeft className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={idx === gridPosts.length - 1}
                                        onClick={() => moveArrangePost(p.id, 1)}
                                        className="p-1.5 rounded-lg bg-black/80 text-white hover:bg-cyan-500 hover:text-slate-950 disabled:opacity-30 transition-colors"
                                        title="Move Later"
                                      >
                                        <ChevronRight className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              }

                              return (
                                <div
                                  key={p.id}
                                  className={`relative ${tileCls} overflow-hidden bg-slate-900 border border-slate-800/80 group`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => (p.type === 'video' ? openPostInVybe(p.id) : setLightboxPost(p))}
                                    className="w-full h-full block"
                                  >
                                    {mediaSrc ? (
                                      <img
                                        src={mediaSrc}
                                        alt={p.caption || profileData.displayName}
                                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                      />
                                    ) : (
                                      <div className="w-full h-full flex items-center justify-center text-slate-500">
                                        <Camera className="w-6 h-6" />
                                      </div>
                                    )}
                                  </button>
                                  {isPinned && (
                                    <span className="pointer-events-none absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-amber-400/95 text-slate-950 text-[9px] font-black inline-flex items-center gap-0.5 shadow">
                                      <Pin className="w-2.5 h-2.5" /> Pinned
                                    </span>
                                  )}
                                  {p.fusionPartners?.length > 0 && (
                                    <span className={`pointer-events-none absolute ${isPinned ? 'bottom-1.5 left-1.5' : 'top-1.5 left-1.5'} px-1.5 py-0.5 rounded-md bg-gradient-to-r from-cyan-500/90 to-fuchsia-500/90 text-white text-[9px] font-black inline-flex items-center gap-0.5 shadow`}>
                                      <FusionIcon className="w-2.5 h-2.5" /> Fusion
                                    </span>
                                  )}
                                  {p.type === 'video' ? (
                                    <span className="pointer-events-none absolute top-1.5 right-1.5 p-1 rounded-md bg-black/75 text-white">
                                      <Film className="w-3.5 h-3.5" />
                                    </span>
                                  ) : Array.isArray(p.mediaItems) && p.mediaItems.length > 1 && (
                                    <span className="pointer-events-none absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-black/75 text-white text-[9px] font-black inline-flex items-center gap-0.5">
                                      <Layers className="w-3 h-3" /> {p.mediaItems.length}
                                    </span>
                                  )}
                                  <div className="pointer-events-none absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3 text-xs font-bold text-white">
                                    <span className="inline-flex items-center gap-1"><Heart className="w-4 h-4 fill-white" /> {p.likes_count || 0}</span>
                                    <span className="inline-flex items-center gap-1"><MessageCircle className="w-4 h-4 fill-white" /> {p.comments_count || 0}</span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={e => {
                                      e.stopPropagation();
                                      setProfileOptionPost(p);
                                    }}
                                    className="absolute bottom-1.5 right-1.5 z-10 p-1.5 rounded-full bg-black/60 hover:bg-black/85 text-white border border-white/20 backdrop-blur-sm opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-all shadow"
                                    title="Post Options"
                                    aria-label="Post Options"
                                  >
                                    <MoreHorizontal className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : feedScope === 'people' ? (
            <ExploreView
              peopleSearch={peopleSearch}
              exploreFilter={exploreFilter}
              profilesList={profilesList}
              posts={posts}
              loadingProfiles={loadingProfiles}
              onBackToFeed={() => setFeedScope('all')}
              onChangeSearch={setPeopleSearch}
              onChangeExploreFilter={setExploreFilter}
              onOpenProfile={openProfile}
              onToggleFollow={handleToggleFollow}
              onOpenChatWith={openChatWith}
              onOpenPostInVybe={openPostInVybe}
              onOpenPostModal={openPostModal}
            />
          ) : feedScope === 'notifications' ? (
            <NotificationsView
              notifications={notifications}
              posts={posts}
              loadingNotifs={loadingNotifs}
              eventInviteRespondingId={eventInviteRespondingId}
              fusionRespondingId={fusionRespondingId}
              onBackToFeed={() => setFeedScope('all')}
              onRefresh={() => loadNotifications(false, true)}
              onOpenProfile={openProfile}
              onRespondEventInvite={handleRespondEventInvite}
              onRespondFusion={handleRespondFusion}
              onToggleFollow={handleToggleFollow}
              onOpenChatWith={openChatWith}
              onOpenPostInVybe={openPostInVybe}
              onOpenLightboxPost={setLightboxPost}
              onOpenPostById={openPostById}
              onStartCall={handleStartCall}
            />
          ) : feedScope === 'messages' ? (
            <PingChatView
              token={token}
              myProfileKey={myProfileKey}
              authorName={authorName}
              currentUser={currentUser}
              isAdmin={currentUser?.role === 'admin'}
              inboxThreads={inboxThreads}
              totalUnread={totalUnread}
              loadingInbox={loadingInbox}
              dmSearch={dmSearch}
              pingInboxTab={pingInboxTab}
              profilesList={profilesList}
              activeChatPartnerKey={activeChatPartnerKey}
              chatPartner={chatPartner}
              chatMessages={chatMessages}
              loadingChat={loadingChat}
              chatMode={chatMode}
              chatInput={chatInput}
              chatError={chatError}
              sendingMsg={sendingMsg}
              editingDm={editingDm}
              pingEmojiOpen={pingEmojiOpen}
              pingEmojiSeed={pingEmojiSeed}
              posts={posts}
              chatEndRef={chatEndRef}
              onDismissChatError={() => setChatError('')}
              onChangeDmSearch={setDmSearch}
              onChangeInboxTab={setPingInboxTab}
              onRefreshInbox={() => { loadInbox(); loadProfilesList(); }}
              onSelectPartner={openChatWith}
              onCloseActiveChat={handleCloseActiveChat}
              onOpenProfile={openProfile}
              onStartCall={handleStartCall}
              onToggleFollow={handleToggleFollow}
              onChangeChatMode={handleChangeChatMode}
              onClearSeenVanish={async () => {
                if (!activeChatPartnerKey) return;
                await cleanupVanishChat(activeChatPartnerKey);
                await loadChatThread(activeChatPartnerKey, true);
                showToast('Seen vanish messages cleared');
              }}
              onChangeChatInput={setChatInput}
              onSendMessage={handleSendMessage}
              onStartEditDm={(msg) => {
                setEditingDm({ id: msg.id, originalBody: msg.body });
                setChatInput(msg.body || '');
              }}
              onCancelEditDm={() => {
                setEditingDm(null);
                setChatInput('');
              }}
              onToggleDmLike={handleToggleDmLike}
              onDeleteDm={handleDeleteDm}
              onToggleEmojiOpen={() => setPingEmojiOpen(v => !v)}
              onBumpEmojiSeed={() => setPingEmojiSeed(s => s + 1)}
              onOpenLightboxPost={setLightboxPost}
            />
          ) : loading ? (
            <SocialFeedSkeleton />
          ) : filteredPosts.length === 0 ? (
            <div className="p-10 sm:p-14 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-fuchsia-500/20 to-cyan-500/20 border border-fuchsia-500/30 flex items-center justify-center mx-auto text-fuchsia-300">
                <Camera className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-bold text-white">
                {feedScope === 'following'
                  ? 'Your Following feed is empty'
                  : feedScope === 'clips'
                    ? 'No Vybe reels yet'
                    : feedScope === 'fitcheck'
                      ? 'No Fit Check looks posted yet'
                      : 'No posts shared yet'}
              </h3>
              <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
                {feedScope === 'following'
                  ? 'Follow creators or studios in All Feed or Search to see their posts here!'
                  : feedScope === 'clips'
                    ? 'Upload a short video reel to feature it in the Vybe feed!'
                    : feedScope === 'fitcheck'
                      ? 'Post your outfit with FC Fit Check to get style ratings (1–10) and earn ₹5–₹100 Super-Rate tips!'
                      : 'Be the first to share a photo or Vybe reel to Pixligram!'}
              </p>
              {feedScope === 'following' ? (
                <button
                  type="button"
                  onClick={() => setFeedScope('people')}
                  className="px-5 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs inline-flex items-center gap-2"
                >
                  <Search className="w-4 h-4" /> Search Creators to Follow
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (!isLoggedIn) {
                      showToast('Please log in to publish.', 'error');
                      onOpenLogin?.();
                      return;
                    }
                    setComposerMode(feedScope === 'clips' ? 'vybe' : feedScope === 'fitcheck' ? 'fitcheck' : 'post');
                    setComposerAspect(feedScope === 'clips' ? '9:16' : 'auto');
                    setComposerOpen(true);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-500 via-rose-500 to-amber-500 text-white font-bold text-xs inline-flex items-center gap-2"
                >
                  <PlusSquare className="w-4 h-4" />{' '}
                  {feedScope === 'clips'
                    ? 'Upload First Vybe Reel'
                    : feedScope === 'fitcheck'
                      ? 'Post First FC Fit Check'
                      : 'Create First Post'}
                </button>
              )}
            </div>
          ) : feedScope === 'clips' ? (
            <VybeReelsPlayer
              reels={filteredPosts}
              activeIndex={activeVybeIndex}
              onChangeActiveIndex={setActiveVybeIndex}
              muted={vybeMuted}
              onToggleMuted={() => setVybeMuted(m => !m)}
              myProfileKey={myProfileKey}
              initialTargetPostId={pendingVybeTargetId}
              onClearInitialTarget={() => setPendingVybeTargetId(null)}
              canDeletePost={canDeletePost}
              getMomentStatusForProfile={getMomentStatusForProfile}
              onBackToFeed={() => setFeedScope('all')}
              onCreateVybe={() => {
                if (!isLoggedIn) {
                  showToast('Please log in to create a Vybe reel.', 'error');
                  onOpenLogin?.();
                  return;
                }
                setComposerMode('vybe');
                setComposerAspect('9:16');
                setComposerOpen(true);
              }}
              onOpenProfile={openProfile}
              onToggleLike={handleToggleLike}
              onToggleSave={handleToggleSave}
              onToggleFollow={handleToggleFollow}
              onOpenComments={postId => {
                setReplyTarget(null);
                setSheetCommentText('');
                setCommentSheetPostId(postId);
              }}
              onOpenShareToFriends={openShareToFriendsSheet}
              onUseAudio={handleUseAudioFromPost}
              onDeletePost={handleDeletePost}
            />
          ) : (
            /* Scrollable Feed Cards (Windowed Lazy Rendering) */
            <div className="max-w-xl mx-auto space-y-5">
              {filteredPosts.slice(0, visibleFeedCount).map(post => {
                const isVid = post.type === 'video';
                const comments = post.comments || [];

                return (
                  <article
                    key={post.id}
                    className="rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden"
                  >
                    {post.myFusionStatus === 'pending' && (
                      <div className="px-4 py-2 bg-gradient-to-r from-cyan-950/80 via-fuchsia-950/60 to-slate-900 border-b border-fuchsia-500/30 flex items-center justify-between gap-2 text-xs">
                        <span className="text-fuchsia-200 font-semibold inline-flex items-center gap-1.5">
                          <FusionIcon className="w-3.5 h-3.5 text-cyan-300" />
                          <span><strong>{post.author_name}</strong> invited you to a Fusion</span>
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={fusionRespondingId === post.id}
                            onClick={() => handleRespondFusion(post.id, 'accept')}
                            className="px-2.5 py-1 rounded-lg bg-cyan-500 text-slate-950 font-black text-[11px] hover:brightness-110"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            disabled={fusionRespondingId === post.id}
                            onClick={() => handleRespondFusion(post.id, 'decline')}
                            className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 hover:text-white text-[11px] font-semibold"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Post Header */}
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Single or Overlapping Dual Fusion Avatars (Colored Ring when Active 24h Moments Uploaded) */}
                        {(() => {
                          const authorMoment = getMomentStatusForProfile(post.profileKey);
                          const authorRing = authorMoment.hasMoment
                            ? 'p-[2px] pixligram-ring'
                            : 'p-[1.5px] bg-slate-800 border border-slate-700';
                          const partnerMoment = post.fusionPartners?.[0]
                            ? getMomentStatusForProfile(post.fusionPartners[0].profileKey)
                            : null;
                          const partnerRing = partnerMoment?.hasMoment
                            ? 'p-[2px] pixligram-ring'
                            : 'p-[1.5px] bg-slate-800 border border-slate-700';
                          return (
                            <button
                              type="button"
                              onClick={() => {
                                if (authorMoment.hasMoment) {
                                  setMomentViewer({ groupIndex: authorMoment.groupIndex, itemIndex: 0 });
                                } else {
                                  openProfile(post.profileKey, 'posts');
                                }
                              }}
                              title={authorMoment.hasMoment ? `View ${post.author_name}'s active Moment` : `Open ${post.author_name}'s profile`}
                              className="flex items-center shrink-0 group"
                            >
                              <div className={`w-9 h-9 rounded-full ${authorRing} group-hover:scale-105 transition-transform z-10`}>
                                <div className="w-full h-full rounded-full overflow-hidden bg-slate-950 flex items-center justify-center text-xs font-black text-white uppercase">
                                  {post.author_avatar ? (
                                    <img src={post.author_avatar} alt={post.author_name} className="w-full h-full object-cover" />
                                  ) : (
                                    post.author_name.slice(0, 2)
                                  )}
                                </div>
                              </div>
                              {post.fusionPartners?.[0] && (
                                <div className={`w-9 h-9 -ml-3 rounded-full ${partnerRing} group-hover:scale-105 transition-transform`}>
                                  <div className="w-full h-full rounded-full overflow-hidden bg-slate-950 border border-slate-900 flex items-center justify-center text-xs font-black text-white uppercase">
                                    {post.fusionPartners[0].avatarUrl ? (
                                      <img src={post.fusionPartners[0].avatarUrl} alt={post.fusionPartners[0].displayName} className="w-full h-full object-cover" />
                                    ) : (
                                      String(post.fusionPartners[0].displayName || 'FX').slice(0, 2)
                                    )}
                                  </div>
                                </div>
                              )}
                            </button>
                          );
                        })()}

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => openProfile(post.profileKey, 'posts')}
                              className="text-xs sm:text-sm font-bold text-white truncate hover:text-cyan-300 transition-colors"
                            >
                              {post.author_name}
                            </button>
                            {post.fusionPartners?.length > 0 && (
                              <>
                                <span className="text-xs text-fuchsia-400 font-black">×</span>
                                {post.fusionPartners.map((fp: any, fpIdx: number) => (
                                  <React.Fragment key={fp.profileKey}>
                                    <button
                                      type="button"
                                      onClick={() => openProfile(fp.profileKey, 'posts')}
                                      className="text-xs sm:text-sm font-bold text-cyan-300 hover:underline truncate"
                                    >
                                      {fp.displayName}
                                    </button>
                                    {fpIdx < post.fusionPartners.length - 1 && <span className="text-xs text-slate-500">&amp;</span>}
                                  </React.Fragment>
                                ))}
                                <span className="px-1.5 py-0.5 rounded-full bg-gradient-to-r from-cyan-500/20 to-fuchsia-500/20 border border-fuchsia-500/35 text-fuchsia-200 text-[9px] font-extrabold inline-flex items-center gap-1">
                                  <FusionIcon className="w-2.5 h-2.5 text-cyan-300" /> Fusion
                                </span>
                              </>
                            )}
                            {post.author_role === 'photographer' && (
                              <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[9px] font-bold uppercase">
                                Studio
                              </span>
                            )}
                            {post.event_tag && (
                              <span className="px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 font-mono text-[9px] font-bold">
                                {post.event_tag}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 flex items-center gap-1.5 truncate">
                            {post.location && (
                              <span className="inline-flex items-center gap-0.5 truncate">
                                <MapPin className="w-3 h-3 text-rose-400 shrink-0" /> {post.location} •
                              </span>
                            )}
                            <span>{formatTimeAgo(post.created_at)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {post.profileKey && post.profileKey !== myProfileKey && (
                          <button
                            type="button"
                            onClick={() => handleToggleFollow(post.profileKey, post.author_name)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors ${post.isFollowingAuthor
                              ? 'bg-slate-800 border border-slate-700 text-emerald-300'
                              : 'bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 hover:bg-cyan-500 hover:text-slate-950'
                              }`}
                          >
                            {post.isFollowingAuthor ? (
                              <><UserCheck className="w-3 h-3" /> Following</>
                            ) : (
                              <><UserPlus className="w-3 h-3" /> Follow</>
                            )}
                          </button>
                        )}
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setOpenPostMenuId(prev => (prev === post.id ? null : post.id))}
                            className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
                            title="Post Options"
                            aria-label="Post Options"
                          >
                            <MoreHorizontal className="w-5 h-5" />
                          </button>

                          {openPostMenuId === post.id && (
                            <>
                              <div
                                className="fixed inset-0 z-30"
                                onClick={() => setOpenPostMenuId(null)}
                              />
                              <div className="absolute right-0 top-10 z-40 w-48 rounded-2xl bg-slate-950/95 backdrop-blur-xl border border-slate-800 shadow-2xl p-1.5 space-y-0.5 text-xs">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenPostMenuId(null);
                                    if (isVid) openPostInVybe(post.id);
                                    else setLightboxPost(post);
                                  }}
                                  className="w-full px-3 py-2 rounded-xl text-left text-slate-200 hover:bg-slate-800/80 hover:text-white font-semibold flex items-center gap-2.5"
                                >
                                  <Maximize2 className="w-3.5 h-3.5 text-cyan-400" />
                                  {isVid ? 'Watch in Vybe' : 'Fullscreen View'}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenPostMenuId(null);
                                    handleToggleSave(post);
                                  }}
                                  className="w-full px-3 py-2 rounded-xl text-left text-slate-200 hover:bg-slate-800/80 hover:text-amber-300 font-semibold flex items-center gap-2.5"
                                >
                                  <Bookmark className={`w-3.5 h-3.5 text-amber-400 ${post.savedByMe ? 'fill-amber-400' : ''}`} />
                                  {post.savedByMe ? 'Remove Saved' : 'Save Post'}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenPostMenuId(null);
                                    openShareToFriendsSheet(post);
                                  }}
                                  className="w-full px-3 py-2 rounded-xl text-left text-slate-200 hover:bg-slate-800/80 hover:text-emerald-300 font-semibold flex items-center gap-2.5"
                                >
                                  <Send className="w-3.5 h-3.5 text-emerald-400" />
                                  Send in Ping
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenPostMenuId(null);
                                    handleSharePost(post);
                                  }}
                                  className="w-full px-3 py-2 rounded-xl text-left text-slate-200 hover:bg-slate-800/80 hover:text-white font-semibold flex items-center gap-2.5"
                                >
                                  <Share2 className="w-3.5 h-3.5 text-fuchsia-400" />
                                  Copy Link
                                </button>

                                {post.downloadUrl && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      setOpenPostMenuId(null);
                                      try {
                                        await downloadMediaFile(post.downloadUrl, `${post.author_name || 'pixligram'}_${post.id}`);
                                      } catch (err: any) {
                                        showToast(err?.message || 'Download failed', 'error');
                                      }
                                    }}
                                    className="w-full px-3 py-2 rounded-xl text-left text-slate-200 hover:bg-slate-800/80 hover:text-cyan-300 font-semibold flex items-center gap-2.5"
                                  >
                                    <Download className="w-3.5 h-3.5 text-cyan-400" />
                                    Download Original
                                  </button>
                                )}

                                {canDeletePost(post) && (
                                  <>
                                    <div className="my-1 border-t border-slate-800/80" />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenPostMenuId(null);
                                        if (editingPostId === post.id) {
                                          setEditingPostId(null);
                                        } else {
                                          setEditingPostId(post.id);
                                          setEditPostCaption(post.caption || '');
                                          setEditPostLocation(post.location || '');
                                        }
                                      }}
                                      className="w-full px-3 py-2 rounded-xl text-left text-slate-200 hover:bg-slate-800/80 hover:text-cyan-300 font-semibold flex items-center gap-2.5"
                                    >
                                      <Edit3 className="w-3.5 h-3.5 text-cyan-400" />
                                      Edit Post
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenPostMenuId(null);
                                        handleDeletePost(post);
                                      }}
                                      className="w-full px-3 py-2 rounded-xl text-left text-rose-400 hover:bg-rose-950/60 font-bold flex items-center gap-2.5"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      Delete Post
                                    </button>
                                  </>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Media Stage (Multi-Photo Collage / Carousel OR Single Photo/Video) */}
                    {(() => {
                      const mediaList =
                        Array.isArray(post.mediaItems) && post.mediaItems.length > 0
                          ? post.mediaItems
                          : [
                            {
                              id: post.id,
                              index: 0,
                              type: post.type,
                              streamUrl: post.streamUrl,
                              previewUrl: post.previewUrl,
                              thumbnailUrl: post.thumbnailUrl,
                              downloadUrl: post.downloadUrl
                            }
                          ];
                      const isMulti = mediaList.length > 1;
                      const activeFeedIdx = Math.min(mediaList.length - 1, feedSlideMap[post.id] || 0);
                      const activeFeedItem = mediaList[activeFeedIdx] || mediaList[0];
                      const postFilterCss = getStoryLookCss(post.visualMeta?.look);
                      const isMusicPlaying = playingPostAudioId === post.id;

                      return (
                        <div
                          className="relative bg-black flex items-center justify-center overflow-hidden select-none"
                          onClick={() => {
                            if (isMulti) {
                              if (post.collageLayout === 'carousel') {
                                handleMediaTap(post, true, activeFeedIdx);
                              }
                            } else if (isVid) {
                              openPostInVybe(post.id);
                            } else {
                              handleMediaTap(post, true, 0);
                            }
                          }}
                        >
                          {isMulti && post.collageLayout !== 'carousel' ? (
                            <div className="relative w-full">
                              {renderCollageGrid(
                                mediaList.map((mi: any, idx: number) => ({
                                  src: mi.type === 'video' ? mi.streamUrl : (mi.previewUrl || mi.thumbnailUrl || mi.streamUrl),
                                  isVideo: mi.type === 'video',
                                  poster: mi.previewUrl || mi.thumbnailUrl || undefined,
                                  alt: `${post.caption || post.author_name} (${idx + 1})`
                                })),
                                post.collageLayout || 'grid',
                                {
                                  filterCss: postFilterCss,
                                  onTileClick: (idx, e) => {
                                    e.stopPropagation();
                                    handleMediaTap(post, true, idx);
                                  }
                                }
                              )}
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  openPostModal(post, 0, true);
                                }}
                                className="absolute bottom-3 right-3 z-20 px-2.5 py-1 rounded-full bg-black/75 backdrop-blur-md border border-white/20 text-[10px] font-black text-white inline-flex items-center gap-1 hover:bg-black shadow-lg"
                                title="View full collage & comments"
                              >
                                <LayoutGrid className="w-3 h-3 text-cyan-400" />
                                <span>{mediaList.length} Photos</span>
                              </button>
                            </div>
                          ) : isMulti && post.collageLayout === 'carousel' ? (
                            <div className="relative w-full group">
                              {activeFeedItem.type === 'video' ? (
                                <ViewportFeedVideo
                                  key={activeFeedItem.id}
                                  src={activeFeedItem.streamUrl}
                                  poster={activeFeedItem.previewUrl || activeFeedItem.thumbnailUrl || undefined}
                                  style={postFilterCss !== 'none' ? { filter: postFilterCss } : undefined}
                                  className="w-full max-h-[540px] object-cover bg-black"
                                />
                              ) : (
                                <img
                                  key={activeFeedItem.id}
                                  src={activeFeedItem.previewUrl || activeFeedItem.thumbnailUrl || activeFeedItem.streamUrl}
                                  alt={post.caption || post.author_name}
                                  loading="lazy"
                                  decoding="async"
                                  style={postFilterCss !== 'none' ? { filter: postFilterCss } : undefined}
                                  className="w-full max-h-[560px] object-cover object-[50%_20%] cursor-pointer"
                                />
                              )}
                              {activeFeedIdx > 0 && (
                                <button
                                  type="button"
                                  onClick={e => {
                                    e.stopPropagation();
                                    setFeedSlideMap(prev => ({ ...prev, [post.id]: activeFeedIdx - 1 }));
                                  }}
                                  className="absolute left-2.5 top-1/2 -translate-y-1/2 z-20 p-1.5 rounded-full bg-black/70 text-white border border-white/20 hover:bg-black"
                                  aria-label="Previous photo"
                                >
                                  <ChevronLeft className="w-4 h-4" />
                                </button>
                              )}
                              {activeFeedIdx < mediaList.length - 1 && (
                                <button
                                  type="button"
                                  onClick={e => {
                                    e.stopPropagation();
                                    setFeedSlideMap(prev => ({ ...prev, [post.id]: activeFeedIdx + 1 }));
                                  }}
                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 z-20 p-1.5 rounded-full bg-black/70 text-white border border-white/20 hover:bg-black"
                                  aria-label="Next photo"
                                >
                                  <ChevronRight className="w-4 h-4" />
                                </button>
                              )}
                              <div className="absolute bottom-3 inset-x-0 z-20 flex items-center justify-center gap-1.5 pointer-events-none">
                                {mediaList.map((_: any, dotIdx: number) => (
                                  <span
                                    key={`dot_${post.id}_${dotIdx}`}
                                    className={`h-1.5 rounded-full transition-all ${dotIdx === activeFeedIdx ? 'w-4 bg-white' : 'w-1.5 bg-white/45'}`}
                                  />
                                ))}
                              </div>
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  openPostModal(post, activeFeedIdx, true);
                                }}
                                className="absolute top-3 right-3 z-20 px-2.5 py-1 rounded-full bg-black/75 backdrop-blur-md border border-white/20 text-[10px] font-black text-white inline-flex items-center gap-1 hover:bg-black shadow"
                                title="Open Collage View"
                              >
                                <Layers className="w-3 h-3 text-cyan-400" />
                                <span>{activeFeedIdx + 1}/{mediaList.length}</span>
                              </button>
                            </div>
                          ) : isVid ? (
                            <div className="relative w-full group cursor-pointer">
                              <ViewportFeedVideo
                                src={post.streamUrl}
                                poster={post.previewUrl || post.thumbnailUrl || undefined}
                                style={postFilterCss !== 'none' ? { filter: postFilterCss } : undefined}
                                className="w-full max-h-[540px] object-cover bg-black"
                              />
                              <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-[11px] font-extrabold text-amber-300 shadow">
                                <VybeIcon className="w-3.5 h-3.5" />
                                <span>Vybe</span>
                                {post.duration > 0 && (
                                  <span className="text-[10px] font-mono text-white/80 ml-0.5">{formatDuration(post.duration)}</span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  handleUseAudioFromPost(post);
                                }}
                                className="absolute bottom-3 left-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-black/75 hover:bg-amber-400 hover:text-slate-950 backdrop-blur-md border border-amber-400/45 text-[10px] font-bold text-amber-200 transition-all shadow"
                                title="Use Audio from this video"
                              >
                                <Music className="w-3 h-3" />
                                <span className="max-w-[120px] truncate">{post.audio?.title || 'Use Audio'}</span>
                              </button>
                              <div className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-[11px] font-bold text-white group-hover:bg-amber-500 group-hover:text-slate-950 transition-all shadow">
                                <Play className="w-3 h-3 fill-current" /> Watch in Vybe
                              </div>
                            </div>
                          ) : (
                            <img
                              src={post.previewUrl || post.thumbnailUrl}
                              alt={post.caption || post.author_name}
                              loading="lazy"
                              decoding="async"
                              style={postFilterCss !== 'none' ? { filter: postFilterCss } : undefined}
                              className="w-full max-h-[560px] object-cover object-[50%_20%] cursor-pointer"
                            />
                          )}

                          <VisualEffectsAndStickersLayer
                            effect={post.visualMeta?.effect}
                            stickers={post.visualMeta?.stickers}
                          />

                          {!isVid && post.audio?.streamUrl && (
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                handleToggleFeedAudio(post);
                              }}
                              className={`absolute bottom-3 left-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full backdrop-blur-md border text-[10px] font-bold shadow-lg transition-all ${isMusicPlaying
                                ? 'bg-amber-400 text-slate-950 border-amber-300'
                                : 'bg-black/75 border-amber-400/50 text-amber-200 hover:bg-amber-400 hover:text-slate-950'
                                }`}
                              title={isMusicPlaying ? 'Mute Music' : 'Play Attached Music'}
                            >
                              {isMusicPlaying ? <Volume2 className="w-3 h-3 animate-pulse" /> : <Music className="w-3 h-3" />}
                              <span className="max-w-[130px] truncate">{post.audio.title}</span>
                            </button>
                          )}

                          {doubleTapHeartId === post.id && (
                            <div className="pointer-events-none absolute inset-0 flex items-center justify-center animate-in zoom-in duration-150 z-30">
                              <Heart className="w-20 h-20 text-rose-500 fill-rose-500 drop-shadow-2xl" />
                            </div>
                          )}

                          {post.fitCheck?.isFitCheck && (
                            <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-center justify-between gap-2 z-20">
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  setExpandedFcPostIds(prev => ({ ...prev, [post.id]: !prev[post.id] }));
                                }}
                                title={expandedFcPostIds[post.id] ? 'Hide Outfit Breakout' : 'Show Outfit Breakout'}
                                className={`pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full backdrop-blur-md border text-[10px] font-black shadow-lg transition-all cursor-pointer ${expandedFcPostIds[post.id]
                                  ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                                  : 'bg-black/75 border-emerald-400/50 text-emerald-300 hover:bg-emerald-500 hover:text-slate-950'
                                  }`}
                              >
                                <Shirt className="w-3 h-3" />
                                <span>FC • {post.fitCheck.vibe || 'Fit Check'}</span>
                              </button>
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={e => {
                                    e.stopPropagation();
                                    setExpandedFcPostIds(prev => ({ ...prev, [post.id]: !prev[post.id] }));
                                  }}
                                  title={expandedFcPostIds[post.id] ? 'Hide Outfit Breakout' : 'Show Outfit Breakout'}
                                  className={`pointer-events-auto px-2.5 py-1 rounded-full backdrop-blur-md border text-[10px] font-extrabold shadow transition-all cursor-pointer ${expandedFcPostIds[post.id]
                                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                                    : 'bg-black/75 border-amber-400/50 text-amber-300 hover:bg-amber-400 hover:text-slate-950'
                                    }`}
                                >
                                  ★ {post.fitCheck.avgScore > 0 ? `${post.fitCheck.avgScore}/10` : 'Rate Fit'} {expandedFcPostIds[post.id] ? '▲' : '▼'}
                                </button>
                                {post.fitCheck.totalEarnedInr > 0 && (
                                  <span className="px-2.5 py-1 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black shadow-lg">
                                    ₹{post.fitCheck.totalEarnedInr} Earned
                                  </span>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* FC (Fit Check): Single-line Rating + Outfit Breakout strip across mobile & desktop */}
                    {post.fitCheck?.isFitCheck && (
                      <div className="mx-2.5 sm:mx-3 mt-1.5 px-2 sm:px-2.5 py-1.5 rounded-xl bg-gradient-to-br from-emerald-950/35 via-slate-950/70 to-cyan-950/30 border border-emerald-500/35 space-y-1.5">
                        <div className="flex items-center justify-between gap-1 sm:gap-1.5 flex-nowrap overflow-x-auto no-scrollbar">
                          <div className="flex items-center gap-1 min-w-0 shrink-0">
                            <Shirt className="w-3 h-3 text-emerald-400 shrink-0" />
                            <span className="text-[10px] sm:text-[11px] font-extrabold text-white truncate max-w-[56px] sm:max-w-[120px]">{post.fitCheck.outfitTitle}</span>
                            {post.fitCheck.ratingsCount > 0 && (
                              <span className="text-[9px] sm:text-[10px] font-semibold text-amber-300 shrink-0">
                                ★{post.fitCheck.avgScore}<span className="hidden sm:inline">/10</span>
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => setExpandedFcPostIds(prev => ({ ...prev, [post.id]: !prev[post.id] }))}
                              className={`px-1.5 sm:px-2 py-0.5 rounded-md sm:rounded-lg border font-bold text-[9px] sm:text-[10px] transition-all inline-flex items-center gap-0.5 sm:gap-1 shrink-0 whitespace-nowrap ${expandedFcPostIds[post.id]
                                ? 'bg-cyan-500 text-slate-950 border-cyan-300 shadow'
                                : 'bg-slate-900/90 border-emerald-500/35 text-emerald-300 hover:border-cyan-400/60'
                                }`}
                            >
                              <ShoppingBag className="w-2.5 h-2.5 shrink-0" />
                              <span>
                                Breakout
                                {Array.isArray(post.fitCheck.products) && post.fitCheck.products.length > 0
                                  ? `(${post.fitCheck.products.length})`
                                  : ''}
                                {post.fitCheck.totalCostInr > 0
                                  ? `·₹${Number(post.fitCheck.totalCostInr).toLocaleString('en-IN')}`
                                  : ''}
                              </span>
                              <span>{expandedFcPostIds[post.id] ? '▲' : '▼'}</span>
                            </button>
                          </div>

                          <div className="flex items-center gap-0.5 sm:gap-1 flex-nowrap shrink-0">
                            <span className="hidden sm:inline text-[9px] font-bold uppercase text-slate-400 mr-0.5">
                              {post.fitCheck.myScore ? `${post.fitCheck.myScore}/10` : 'Rate:'}
                            </span>
                            {[6, 7, 8, 9, 10].map(sc => (
                              <button
                                key={sc}
                                type="button"
                                onClick={() => handleRateFitCheck(post.id, sc)}
                                className={`px-1 sm:px-1.5 py-0.5 rounded text-[9px] sm:text-[10px] font-extrabold transition-all border leading-none shrink-0 ${post.fitCheck.myScore === sc
                                  ? 'bg-amber-400 text-slate-950 border-amber-300 shadow'
                                  : 'bg-slate-900/90 border-slate-800 text-slate-300 hover:border-amber-400/50'
                                  }`}
                              >
                                {sc === 10 ? '10🔥' : `${sc}★`}
                              </button>
                            ))}

                            {post.profileKey !== myProfileKey ? (
                              <button
                                type="button"
                                onClick={() => {
                                  if (!isLoggedIn) {
                                    showToast('Please log in to send a Fit Check Super-Rate tip.', 'error');
                                    onOpenLogin?.();
                                    return;
                                  }
                                  setFcTipAmount(20);
                                  setFcTipRating(10);
                                  setFcTipMessage('');
                                  setFcTipTargetPost(post);
                                }}
                                className="ml-0.5 px-1.5 sm:px-2 py-0.5 rounded-md sm:rounded-lg bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-black text-[9px] sm:text-[10px] hover:brightness-110 inline-flex items-center gap-0.5 shrink-0 whitespace-nowrap"
                              >
                                <IndianRupee className="w-2.5 h-2.5" /> Tip
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={openCreatorWallet}
                                className="ml-0.5 px-1.5 sm:px-2 py-0.5 rounded-md sm:rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold text-[9px] sm:text-[10px] inline-flex items-center gap-0.5 sm:gap-1 shrink-0 whitespace-nowrap"
                              >
                                <Wallet className="w-2.5 h-2.5" /> ₹{post.fitCheck.totalEarnedInr || 0}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Expandable Outfit Breakout: Brands, Product Costs & Shop Links (Hidden until clicked) */}
                        {expandedFcPostIds[post.id] && (
                          <div className="space-y-1 pt-1.5 border-t border-emerald-500/20 animate-in fade-in slide-in-from-top-1 duration-150">
                            {post.fitCheck.brands && (
                              <p className="text-[10px] text-slate-300 truncate">
                                Tags: <span className="text-cyan-300 font-medium">{post.fitCheck.brands}</span>
                              </p>
                            )}
                            {Array.isArray(post.fitCheck.products) && post.fitCheck.products.length > 0 ? (
                              <>
                                <div className="flex items-center justify-between text-[10px]">
                                  <span className="font-bold uppercase tracking-wider text-emerald-300 inline-flex items-center gap-1">
                                    <ShoppingBag className="w-2.5 h-2.5" /> Outfit Items ({post.fitCheck.products.length})
                                  </span>
                                  {post.fitCheck.totalCostInr > 0 && (
                                    <span className="font-mono font-extrabold text-cyan-300">
                                      Total: ₹{Number(post.fitCheck.totalCostInr).toLocaleString('en-IN')}
                                    </span>
                                  )}
                                </div>
                                <div className="space-y-1">
                                  {post.fitCheck.products.map((prod: any, pidx: number) => (
                                    <div
                                      key={`fc_item_${post.id}_${pidx}`}
                                      className="px-2 py-1 rounded-lg bg-slate-900/90 border border-slate-800/80 flex items-center justify-between gap-2 text-[10px]"
                                    >
                                      <span className="font-bold text-white truncate">{prod.name}</span>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        {prod.price && (
                                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-mono font-extrabold text-[10px]">
                                            {prod.price}
                                          </span>
                                        )}
                                        {prod.url && /^https?:\/\//i.test(prod.url) && (
                                          <a
                                            href={prod.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={e => e.stopPropagation()}
                                            className="px-1.5 py-0.5 rounded bg-cyan-500 text-slate-950 font-black text-[10px] hover:brightness-110 inline-flex items-center gap-0.5"
                                          >
                                            <span>Shop</span>
                                            <ExternalLink className="w-2.5 h-2.5" />
                                          </a>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </>
                            ) : (
                              !post.fitCheck.brands && (
                                <p className="text-[10px] text-slate-400 italic">No itemized products added for this outfit.</p>
                              )
                            )}
                          </div>
                        )}

                        {post.fitCheck.recentTips?.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {post.fitCheck.recentTips.slice(0, 2).map((tip: any, tidx: number) => (
                              <span
                                key={`fctip_${post.id}_${tidx}`}
                                className="px-2 py-0.5 rounded-full bg-slate-900/90 border border-emerald-500/30 text-[10px] text-emerald-300 font-semibold inline-flex items-center gap-1"
                              >
                                <Flame className="w-2.5 h-2.5 text-amber-400" />
                                {tip.tipperName} tipped ₹{tip.amountInr} ({tip.superRating}/10)
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Action Row */}
                    <div className="px-4 pt-3 pb-2 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                          <button
                            type="button"
                            onClick={() => handleToggleLike(post)}
                            className="inline-flex items-center gap-1.5 text-xs font-bold transition-transform active:scale-125"
                          >
                            <Heart
                              className={`w-5 h-5 transition-colors ${post.likedByMe ? 'text-rose-500 fill-rose-500' : 'text-slate-200 hover:text-rose-400'
                                }`}
                            />
                            <span className={post.likedByMe ? 'text-rose-400' : 'text-slate-200'}>
                              {post.likes_count || 0}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setReplyTarget(null);
                              setSheetCommentText('');
                              setCommentSheetPostId(post.id);
                            }}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200 hover:text-cyan-400 transition-colors"
                          >
                            <MessageCircle className="w-5 h-5" />
                            <span>{post.comments_count || 0}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleRepost(post)}
                            className={`inline-flex items-center gap-1 text-xs font-semibold transition-colors ${post.repostedByMe ? 'text-emerald-400' : 'text-slate-200 hover:text-emerald-400'
                              }`}
                            title={post.repostedByMe ? 'Remove Repost' : 'Repost to Profile'}
                          >
                            <Repeat2 className="w-5 h-5" />
                            {(post.reposts_count || 0) > 0 && <span>{post.reposts_count}</span>}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSharePost(post)}
                            className="inline-flex items-center gap-1 text-slate-200 hover:text-cyan-400 transition-colors"
                            title="Copy Share Link"
                          >
                            <Share2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await downloadMediaFile(
                                  post.downloadUrl,
                                  post.original_filename || `Pixligram_${post.id}`,
                                  { expectedSize: post.size }
                                );
                              } catch (err: any) {
                                showToast(err?.message || 'Failed to download original file.', 'error');
                              }
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-300 hover:text-cyan-300 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800"
                            title={`Download original quality (${formatFileSize(post.size)})`}
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Original ({formatFileSize(post.size)})</span>
                            <span className="sm:hidden">{formatFileSize(post.size)}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleSave(post)}
                            className={`p-1.5 rounded-lg border transition-all ${post.savedByMe
                              ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                              : 'bg-slate-950 border-slate-800 text-slate-300 hover:text-amber-300 hover:border-slate-700'
                              }`}
                            title={post.savedByMe ? 'Saved' : 'Save Post'}
                            aria-label={post.savedByMe ? 'Saved' : 'Save Post'}
                          >
                            <Bookmark className={`w-4 h-4 ${post.savedByMe ? 'fill-amber-300' : ''}`} />
                          </button>
                        </div>
                      </div>

                      {/* Inline Edit Post Form (Own Posts Only) */}
                      {editingPostId === post.id && (
                        <form onSubmit={e => handleEditPostSave(post.id, e)} className="p-3 rounded-2xl bg-slate-950 border border-slate-800 space-y-2.5">
                          <input
                            type="text"
                            value={editPostLocation}
                            onChange={e => setEditPostLocation(e.target.value)}
                            placeholder="Location (e.g. Jaipur, India)"
                            className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white"
                          />
                          <textarea
                            rows={2}
                            value={editPostCaption}
                            onChange={e => setEditPostCaption(e.target.value)}
                            placeholder="Edit caption..."
                            className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white"
                          />
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={inlineFusionInput}
                              onChange={e => setInlineFusionInput(e.target.value)}
                              placeholder="Invite Fusion collaborator (@username)..."
                              className="flex-1 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white"
                            />
                            <button
                              type="button"
                              disabled={!inlineFusionInput.trim() || savingInlineFusion}
                              onClick={() => handleInviteFusionOnExistingPost(post.id, inlineFusionInput)}
                              className="px-3 py-1.5 rounded-lg bg-fuchsia-500/20 border border-fuchsia-400/50 text-fuchsia-200 hover:bg-fuchsia-500/35 text-[11px] font-bold disabled:opacity-40"
                            >
                              {savingInlineFusion ? '...' : 'Invite Fusion'}
                            </button>
                          </div>
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingPostId(null)}
                              className="px-3 py-1 text-xs text-slate-400 hover:text-white"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={savingPostEdit}
                              className="px-3.5 py-1 rounded-lg bg-cyan-500 text-slate-950 font-bold text-xs"
                            >
                              {savingPostEdit ? 'Saving...' : 'Save'}
                            </button>
                          </div>
                        </form>
                      )}

                      {/* Caption with clickable hashtags */}
                      {post.caption && (
                        <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                          <span className="font-bold text-white mr-1.5">{post.author_name}</span>
                          {post.caption.split(/(\s+)/).map((part: string, idx: number) =>
                            part.startsWith('#') && part.length > 1 ? (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setSearchQuery(part)}
                                className="text-cyan-400 hover:underline font-medium"
                              >
                                {part}
                              </button>
                            ) : (
                              <React.Fragment key={idx}>{part}</React.Fragment>
                            )
                          )}
                        </p>
                      )}

                      {/* Comments Sheet Trigger (Hidden inline until user taps to view comments) */}
                      {comments.length > 0 && (
                        <button
                          type="button"
                          onClick={() => { setReplyTarget(null); setSheetCommentText(''); setCommentSheetPostId(post.id); }}
                          className="text-xs text-slate-400 hover:text-slate-200 font-medium block"
                        >
                          {comments.length === 1 ? 'View 1 comment' : `View all ${comments.length} comments`}
                        </button>
                      )}

                      {/* Add Comment Bar */}
                      <form
                        onSubmit={e => handleAddComment(post.id, e)}
                        className="flex items-center gap-2 pt-2 border-t border-slate-800/80"
                      >
                        <input
                          ref={el => { commentInputRefs.current[post.id] = el; }}
                          type="text"
                          placeholder="Add a comment..."
                          value={commentInputs[post.id] || ''}
                          onChange={e => setCommentInputs(prev => ({ ...prev, [post.id]: e.target.value }))}
                          className="flex-1 bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none py-1"
                        />
                        <button
                          type="submit"
                          disabled={!(commentInputs[post.id] || '').trim() || Boolean(commentSubmitting[post.id])}
                          className="text-xs font-bold text-cyan-400 hover:text-cyan-300 disabled:opacity-40 inline-flex items-center gap-1 px-2 py-1"
                        >
                          <Send className="w-3.5 h-3.5" /> {commentSubmitting[post.id] ? '...' : 'Post'}
                        </button>
                      </form>
                    </div>
                  </article>
                );
              })}
              <LazyLoadSentinel
                hasMore={filteredPosts.length > visibleFeedCount}
                onLoadMore={() => setVisibleFeedCount(c => c + 10)}
                label={`Load more posts (${filteredPosts.length - visibleFeedCount} remaining)`}
              />
            </div>
          )}
        </div>
      </div>

      {/* PixLix Studio-Inspired Fullscreen Mobile / Split Desktop Upload Composer */}
      {composerOpen && (
        <div
          className={`fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex justify-center ${composerFile ? 'p-0 items-stretch md:p-3 md:items-center overflow-hidden' : 'p-2 sm:p-4 items-center overflow-y-auto'
            }`}
        >
          <form
            onSubmit={handlePublishMoment}
            data-keep-dark={composerFile ? 'true' : undefined}
            className={`w-full shadow-2xl overflow-hidden transition-all flex flex-col ${composerFile
              ? 'h-[100dvh] rounded-none border-0 bg-black md:h-[min(92dvh,800px)] md:max-h-[calc(100dvh-1.5rem)] md:max-w-5xl md:rounded-3xl md:border md:border-slate-800 md:bg-slate-900'
              : 'max-w-lg rounded-3xl border border-slate-800 bg-slate-900 my-4'
              }`}
          >
            {/* Top Bar */}
            <div className="px-3.5 sm:px-4 py-2.5 sm:py-3 border-b border-slate-800 bg-slate-950/90 flex items-center justify-between gap-2 shrink-0">
              {composerFile ? (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => {
                    handlePickComposerFile(null);
                    setComposerAspect('auto');
                    setComposerLook('natural');
                  }}
                  className="text-xs font-bold text-slate-300 hover:text-white inline-flex items-center gap-1"
                >
                  <ArrowLeft className="w-4 h-4 text-cyan-400" />
                  <span className="hidden sm:inline">Change Media</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  <PixligramWordmark className="text-xs" />
                  <span className="text-[11px] font-bold text-slate-300">Studio</span>
                </span>
              )}

              {/* Center Instagram-Style Create Mode Switcher: Post | Moments | Vybe */}
              <div className="flex items-center gap-0.5 sm:gap-1 p-0.5 sm:p-1 rounded-full bg-slate-900 border border-slate-800 text-[10px] sm:text-[11px] shrink-0">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => { setComposerError(''); setMobileComposerTool('none'); setComposerMode('post'); }}
                  className={`px-2 sm:px-3 py-1 rounded-full font-bold transition-all inline-flex items-center gap-1 ${composerMode === 'post'
                    ? 'bg-gradient-to-r from-fuchsia-500 to-rose-500 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                    }`}
                >
                  <PlusSquare className="w-3 h-3" /> Post
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => {
                    setComposerError('');
                    setMobileComposerTool('none');
                    setComposerMode('moment');
                    if (composerAspect === 'auto') setComposerAspect('9:16');
                    if (profilesList.length === 0) loadProfilesList();
                  }}
                  className={`px-2 sm:px-3 py-1 rounded-full font-bold transition-all inline-flex items-center gap-1 ${composerMode === 'moment'
                    ? 'bg-cyan-500 text-slate-950 shadow'
                    : 'text-slate-400 hover:text-white'
                    }`}
                >
                  <Sparkles className="w-3 h-3" /> Moments
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => {
                    if (composerFile && !isVideoFilename(composerFile.name, composerFile.type) && !selectedAudioSource) {
                      handlePickComposerFile(null, 'vybe');
                      setComposerError('Switched to Vybe Reels — select a video (or pick a Video Audio first to use a photo).');
                    } else {
                      setComposerError('');
                    }
                    setMobileComposerTool('none');
                    if (composerAspect === 'auto') setComposerAspect('9:16');
                    setComposerMode('vybe');
                  }}
                  className={`px-2 sm:px-3 py-1 rounded-full font-bold transition-all inline-flex items-center gap-1 ${composerMode === 'vybe'
                    ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow'
                    : 'text-slate-400 hover:text-white'
                    }`}
                >
                  <VybeIcon className="w-3 h-3" /> Vybe
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => { setComposerError(''); setMobileComposerTool('none'); setComposerMode('fitcheck'); }}
                  className={`px-2 sm:px-3 py-1 rounded-full font-bold transition-all inline-flex items-center gap-1 ${composerMode === 'fitcheck'
                    ? 'bg-gradient-to-r from-emerald-400 to-cyan-500 text-slate-950 shadow'
                    : 'text-emerald-300 hover:text-white'
                    }`}
                >
                  <Shirt className="w-3 h-3" /> FC
                </button>
              </div>

              <div className="flex items-center gap-2">
                {composerFile && (
                  <button
                    type="submit"
                    disabled={uploading}
                    className={`hidden sm:inline-flex px-4 py-1.5 rounded-full font-bold text-xs items-center gap-1.5 transition-all ${composerMode === 'moment'
                      ? 'bg-cyan-500 text-slate-950 hover:brightness-110'
                      : composerMode === 'vybe'
                        ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 hover:brightness-110'
                        : composerMode === 'fitcheck'
                          ? 'bg-gradient-to-r from-emerald-400 to-cyan-500 text-slate-950 hover:brightness-110'
                          : 'bg-gradient-to-r from-fuchsia-500 to-cyan-500 text-white hover:brightness-110'
                      }`}
                  >
                    {uploading
                      ? 'Sharing...'
                      : composerMode === 'moment'
                        ? 'Share Moment'
                        : composerMode === 'vybe'
                          ? 'Share Vybe'
                          : composerMode === 'fitcheck'
                            ? 'Publish FC'
                            : 'Share Post'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (uploading) return;
                    stopInAppCamera();
                    setComposerOpen(false);
                  }}
                  className="p-1.5 rounded-full bg-slate-800 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {composerError && (
              <div className="mx-4 mt-3 p-3 rounded-xl bg-rose-950/70 border border-rose-700 text-rose-200 text-xs font-medium">
                {composerError}
              </div>
            )}

            {!composerFile ? (
              /* Step 1: Sleek Media Picker Stage */
              <div className="p-6 sm:p-8 space-y-5">
                {selectedAudioSource && renderComposerAudioSection(true)}
                <div
                  onDragOver={e => { e.preventDefault(); setIsDraggingComposer(true); }}
                  onDragLeave={e => { e.preventDefault(); setIsDraggingComposer(false); }}
                  onDrop={e => {
                    e.preventDefault();
                    setIsDraggingComposer(false);
                    if (e.dataTransfer.files?.length) {
                      setComposerAspect(composerMode === 'vybe' ? '9:16' : 'auto');
                      setComposerLook('natural');
                      handlePickComposerFiles(e.dataTransfer.files);
                    }
                  }}
                  className={`border-2 border-dashed rounded-3xl p-6 sm:p-8 text-center transition-all ${isDraggingComposer
                    ? 'border-cyan-400 bg-cyan-950/25 scale-[1.01]'
                    : 'border-slate-700/80 hover:border-fuchsia-500/60 bg-slate-950/60'
                    }`}
                >
                  <div className={`w-16 h-16 rounded-full p-[2.5px] mx-auto mb-4 ${composerMode === 'moment'
                    ? 'bg-gradient-to-tr from-cyan-400 via-sky-500 to-indigo-500'
                    : composerMode === 'vybe'
                      ? 'bg-gradient-to-tr from-amber-400 via-orange-500 to-rose-500'
                      : 'pixligram-ring'
                    }`}>
                    <div className="w-full h-full rounded-full bg-slate-950 flex items-center justify-center">
                      {composerMode === 'vybe' ? (
                        <VybeIcon className="w-7 h-7 text-amber-400" />
                      ) : composerMode === 'moment' ? (
                        <Sparkles className="w-7 h-7 text-cyan-400" />
                      ) : (
                        <UploadCloud className="w-7 h-7 text-rose-400" />
                      )}
                    </div>
                  </div>
                  <h4 className="text-base font-extrabold text-white">
                    {composerMode === 'moment'
                      ? 'Add a 24-Hour Moment (Story)'
                      : composerMode === 'vybe'
                        ? 'Create a Vybe Reel'
                        : 'Create a Pixligram Post'}
                  </h4>
                  <p className="text-xs text-slate-400 mt-1.5 max-w-xs mx-auto">
                    {composerMode === 'moment'
                      ? 'Share a photo or short clip that stays live in Moments for 24 hours.'
                      : composerMode === 'vybe'
                        ? selectedAudioSource
                          ? 'Upload your video clip (or photo) or open Camera to record with the selected video audio!'
                          : 'Upload your short video reel or open Camera to record live.'
                        : 'Upload 1–10 photos/videos for a post or collage, or open Camera.'}
                  </p>

                  {/* Equal Upload & Single Camera Action Buttons */}
                  <div className="mt-5 grid grid-cols-2 gap-2.5 max-w-md mx-auto">
                    <label
                      className={`px-4 py-2.5 rounded-full font-bold text-xs shadow-lg cursor-pointer inline-flex items-center justify-center gap-1.5 transition-all hover:brightness-110 ${composerMode === 'moment'
                        ? 'bg-cyan-500 text-slate-950 shadow-cyan-500/20'
                        : composerMode === 'vybe'
                          ? 'bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 text-slate-950 shadow-amber-500/20'
                          : 'bg-gradient-to-r from-fuchsia-500 via-rose-500 to-cyan-500 text-white shadow-fuchsia-500/20'
                        }`}
                    >
                      <UploadCloud className="w-4 h-4 shrink-0" />
                      <span className="truncate">{composerMode === 'vybe' ? (selectedAudioSource ? 'Upload Video / Photo' : 'Upload Video') : 'Upload Media'}</span>
                      <input
                        type="file"
                        multiple={composerMode === 'post' || composerMode === 'fitcheck'}
                        accept={composerMode === 'vybe' && !selectedAudioSource ? 'video/*,.mkv,.mov,.mp4,.webm,.m4v' : 'image/*,video/*,.mkv,.mov,.mp4,.webm,.m4v'}
                        onChange={e => {
                          setComposerAspect(composerMode === 'vybe' ? '9:16' : 'auto');
                          setComposerLook('natural');
                          if (e.target.files?.length) {
                            handlePickComposerFiles(e.target.files);
                          }
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => openInAppCamera(composerMode === 'vybe' ? 'video' : 'photo', false)}
                      className="px-4 py-2.5 rounded-full bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-cyan-400/70 text-white font-bold text-xs shadow-lg inline-flex items-center justify-center gap-1.5 transition-all"
                      title="Open live camera (Photo & Video)"
                    >
                      <Camera className="w-4 h-4 text-cyan-400 shrink-0" />
                      <span className="truncate">Open Camera</span>
                    </button>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[10px] text-slate-500">
                    {composerMode !== 'vybe' && (
                      <span className="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-800">Multi-Photo Collage (Up to 10)</span>
                    )}
                    <span className="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-800">
                      {composerMode === 'vybe'
                        ? selectedAudioSource
                          ? 'Videos (MP4/MOV) or Photo -> Music Reel'
                          : 'Vybe Video Reels (MP4/MOV/MKV/WebM)'
                        : 'Videos / Vybe (MP4/MOV/MKV)'}
                    </span>
                  </div>
                </div>

                {/* Hidden Native Camera Fallbacks for Mobile Devices */}
                <input
                  ref={nativeCamPhotoInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={e => {
                    if (e.target.files?.length) {
                      setComposerAspect(composerMode === 'vybe' || composerMode === 'moment' ? '9:16' : 'auto');
                      handlePickComposerFiles(e.target.files, composerMode, cameraAppendMode && composerFiles.length > 0);
                    }
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <input
                  ref={nativeCamVideoInputRef}
                  type="file"
                  accept="video/*"
                  capture="environment"
                  onChange={e => {
                    if (e.target.files?.length) {
                      setComposerAspect(composerMode === 'vybe' || composerMode === 'moment' ? '9:16' : 'auto');
                      handlePickComposerFiles(e.target.files, composerMode, cameraAppendMode && composerFiles.length > 0);
                    }
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </div>
            ) : (
              /* Step 2: Instagram-Style Fullscreen Mobile Editor / Two-Pane Desktop Split Stage */
              <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-12 md:overflow-hidden">
                {/* Visual Canvas (Swipe Left/Right Anywhere on Screen to Switch Filters) */}
                <div className="flex-1 min-h-0 md:h-full md:col-span-7 bg-black flex flex-col justify-between md:border-r border-slate-800 relative overflow-hidden">
                  <div
                    onTouchStart={e => {
                      composerSwipeStartX.current = e.touches[0]?.clientX ?? null;
                    }}
                    onTouchEnd={e => {
                      if (composerSwipeStartX.current === null) return;
                      const endX = e.changedTouches[0]?.clientX ?? composerSwipeStartX.current;
                      const dx = endX - composerSwipeStartX.current;
                      composerSwipeStartX.current = null;
                      if (Math.abs(dx) > 36) {
                        cycleComposerLook(dx < 0 ? 1 : -1);
                      }
                    }}
                    className="flex-1 min-h-0 flex items-center justify-center p-2 sm:p-3 relative overflow-hidden select-none touch-pan-y"
                  >
                    {(() => {
                      const aspectCls =
                        composerAspect === '9:16'
                          ? 'aspect-[9/16] h-full max-h-full w-auto max-w-full'
                          : composerAspect === '1:1'
                            ? 'aspect-square h-full max-h-full max-w-full md:max-w-[360px]'
                            : composerAspect === '4:5'
                              ? 'aspect-[4/5] h-full max-h-full w-auto max-w-full'
                              : composerAspect === '16:9'
                                ? 'aspect-video w-full max-h-full'
                                : 'w-full h-full max-h-full';
                      const lookFilterCss = getStoryLookCss(composerLook);
                      const isClip = isVideoFilename(composerFile.name, composerFile.type);
                      const isMultiComposer = composerFiles.length > 1 && (composerMode === 'post' || composerMode === 'fitcheck');
                      return (
                        <div data-keep-dark="true" className={`relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-800/80 flex items-center justify-center ${isMultiComposer ? 'w-full h-full max-h-full' : aspectCls}`}>
                          {isMultiComposer && composerCollageLayout !== 'carousel' ? (
                            renderCollageGrid(
                              composerFiles.map((f, i) => ({
                                src: composerPreviewUrls[i] || '',
                                isVideo: isVideoFilename(f.name, f.type),
                                alt: f.name
                              })),
                              composerCollageLayout,
                              {
                                activeIndex: composerActiveIndex,
                                filterCss: lookFilterCss,
                                heightClass: 'w-full h-full min-h-[240px]',
                                onTileClick: idx => setComposerActiveIndex(idx)
                              }
                            )
                          ) : isClip ? (
                            <>
                              <video
                                src={composerPreviewUrl}
                                autoPlay
                                loop
                                muted={composerMuted || (Boolean(selectedAudioSource) && composerAudioMode === 'replace')}
                                playsInline
                                style={{ filter: lookFilterCss }}
                                className={`w-full h-full ${composerAspect === 'auto' ? 'object-contain' : 'object-cover'} transition-all`}
                              />
                              <button
                                type="button"
                                onClick={() => setComposerMuted(m => !m)}
                                className="absolute bottom-2.5 right-2.5 z-30 p-2 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-white hover:bg-black/90"
                                title={composerMuted ? 'Unmute Preview' : 'Mute Preview'}
                              >
                                {composerMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-300" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-300" />}
                              </button>
                            </>
                          ) : (
                            <img
                              src={composerPreviewUrl}
                              alt="Preview"
                              style={{ filter: lookFilterCss }}
                              className={`w-full h-full ${composerAspect === 'auto' ? 'object-contain' : 'object-cover'} transition-all`}
                            />
                          )}
                          {composerMode === 'moment' ? (
                            <StoryOverlayLayer
                              compact
                              meta={{
                                look: composerLook,
                                storyText,
                                fontStyle: storyFont,
                                textColor: storyColor,
                                textBg: storyTextBg,
                                textPos: storyTextPos,
                                mentions: storyMentions,
                                location,
                                musicMood: storyMusicMood
                              }}
                            />
                          ) : null}

                          <VisualEffectsAndStickersLayer
                            effect={composerEffect}
                            stickers={composerStickers}
                            editable
                            onRemoveSticker={id => setComposerStickers(prev => prev.filter(s => s.id !== id))}
                          />

                          {selectedAudioSource && composerMode !== 'moment' && (
                            <button
                              type="button"
                              onClick={() => {
                                const el = composerAudioRef.current;
                                if (!el) return;
                                if (el.paused) {
                                  el.play().then(() => setComposerAudioPlaying(true)).catch(() => { });
                                } else {
                                  el.pause();
                                  setComposerAudioPlaying(false);
                                }
                              }}
                              className="absolute top-2.5 right-2.5 z-30 px-2.5 py-1 rounded-full bg-black/75 border border-amber-400/50 text-amber-300 text-[10px] font-bold inline-flex items-center gap-1 shadow-lg max-w-[155px]"
                            >
                              {composerAudioPlaying ? <Volume2 className="w-3 h-3 animate-pulse shrink-0" /> : <Music className="w-3 h-3 shrink-0" />}
                              <span className="truncate">{selectedAudioSource.title}</span>
                            </button>
                          )}

                          {/* Transient Instagram-Style Center Filter Name Flash on Swipe */}
                          {composerFilterToast && (
                            <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center animate-in fade-in duration-150">
                              <div className="px-5 py-2 rounded-full bg-black/75 backdrop-blur-md border border-white/20 text-sm sm:text-base font-black tracking-wide text-white shadow-2xl">
                                {composerFilterToast}
                              </div>
                            </div>
                          )}

                          {/* Top-Left File Info + Active Filter Pill */}
                          <div className="absolute top-2.5 left-2.5 z-30 flex items-center gap-1.5">
                            <span className="px-2.5 py-0.5 rounded-full bg-black/75 backdrop-blur-md text-[10px] font-mono text-slate-200 border border-white/10">
                              {formatFileSize(composerFile.size)}
                            </span>
                            {isClip && composerVideoMeta?.duration ? (
                              <span className="px-2 py-0.5 rounded-full bg-amber-500/90 text-slate-950 text-[10px] font-bold font-mono">
                                {formatDuration(composerVideoMeta.duration)}
                              </span>
                            ) : null}
                            {composerLook !== 'natural' && (
                              <span className="px-2 py-0.5 rounded-full bg-fuchsia-500/85 text-white text-[10px] font-bold">
                                {STORY_LOOK_FILTERS.find(l => l.id === composerLook)?.label}
                              </span>
                            )}
                          </div>

                          {/* Quick Left/Right Filter Swipe Chevrons */}
                          <button
                            type="button"
                            onClick={() => cycleComposerLook(-1)}
                            className="absolute left-1.5 top-1/2 -translate-y-1/2 z-30 p-1.5 rounded-full bg-black/45 hover:bg-black/75 text-white/80 hover:text-white transition-all"
                            title="Previous Filter"
                            aria-label="Previous Filter"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => cycleComposerLook(1)}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 z-30 p-1.5 rounded-full bg-black/45 hover:bg-black/75 text-white/80 hover:text-white transition-all"
                            title="Next Filter"
                            aria-label="Next Filter"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>

                          {/* Filter Pagination Dots + Swipe Hint */}
                          <div className="pointer-events-none absolute bottom-2 inset-x-0 z-20 flex flex-col items-center gap-1">
                            <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-black/45 backdrop-blur-sm">
                              {STORY_LOOK_FILTERS.map(lk => (
                                <span
                                  key={lk.id}
                                  className={`h-1.5 rounded-full transition-all ${composerLook === lk.id ? 'w-3.5 bg-white' : 'w-1.5 bg-white/40'
                                    }`}
                                />
                              ))}
                            </div>
                            <span className="md:hidden text-[9px] font-semibold text-white/75 drop-shadow">
                              Swipe screen left / right for filters
                            </span>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Mobile Floating Top-Right Quick Action Pills (When Upload Progress Runs) */}
                    {uploading && (
                      <div className="md:hidden absolute bottom-3 inset-x-3 z-40 p-2.5 rounded-2xl bg-slate-950/95 border border-slate-800 space-y-1 shadow-2xl">
                        <div className="flex justify-between text-[11px] text-slate-200">
                          <span>{uploadStatusText || 'Uploading...'}</span>
                          <span className="font-mono text-cyan-400 font-bold">{uploadPercent}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden">
                          <div className="h-full bg-gradient-to-r from-fuchsia-500 to-cyan-500 transition-all" style={{ width: `${uploadPercent}%` }} />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Mobile Interactive Slide-Up Tool Sheets (Filters Strip, Aa Text, @Stickers, Frame, Caption Details) */}
                  {mobileComposerTool !== 'none' && (
                    <div className="md:hidden bg-slate-950/95 backdrop-blur-xl border-t border-slate-800 px-3.5 py-3 max-h-[42dvh] overflow-y-auto dark-scroll space-y-3 shrink-0">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-cyan-300">
                          {mobileComposerTool === 'filters'
                            ? 'Swipe or Tap Filter'
                            : mobileComposerTool === 'effects'
                              ? 'Visual Effects & Frames'
                              : mobileComposerTool === 'music'
                                ? 'Music & Video Audio'
                                : mobileComposerTool === 'stickers'
                                  ? 'Stickers & Stamps'
                                  : mobileComposerTool === 'text'
                                    ? 'Story Text, Font & Color'
                                    : mobileComposerTool === 'fusion'
                                      ? composerMode === 'moment' ? 'Mentions & Mood' : 'Fusion, Location & Event'
                                      : mobileComposerTool === 'frame'
                                        ? 'Aspect & Framing'
                                        : 'Caption & Details'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setMobileComposerTool('none')}
                          className="text-[11px] font-bold text-slate-300 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800"
                        >
                          Done
                        </button>
                      </div>

                      {mobileComposerTool === 'filters' && (
                        <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
                          {STORY_LOOK_FILTERS.map(lk => (
                            <button
                              key={lk.id}
                              type="button"
                              onClick={() => applyComposerLook(lk.id, true)}
                              className="shrink-0 flex flex-col items-center gap-1 group"
                            >
                              <div
                                className={`w-16 h-16 rounded-xl overflow-hidden border-2 transition-all bg-slate-900 ${composerLook === lk.id ? 'border-fuchsia-500 scale-105 shadow-lg' : 'border-slate-800'
                                  }`}
                              >
                                {isVideoFilename(composerFile.name, composerFile.type) ? (
                                  <video
                                    src={composerPreviewUrl}
                                    muted
                                    playsInline
                                    style={{ filter: lk.filterCss }}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <img
                                    src={composerPreviewUrl}
                                    alt={lk.label}
                                    style={{ filter: lk.filterCss }}
                                    className="w-full h-full object-cover"
                                  />
                                )}
                              </div>
                              <span className={`text-[10px] font-bold ${composerLook === lk.id ? 'text-fuchsia-300' : 'text-slate-400'}`}>
                                {lk.label}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {mobileComposerTool === 'frame' && (
                        <div className="flex flex-wrap gap-1.5">
                          {(['auto', '9:16', '4:5', '1:1', '16:9'] as const).map(ratio => (
                            <button
                              key={ratio}
                              type="button"
                              onClick={() => setComposerAspect(ratio)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${composerAspect === ratio
                                ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                                : 'bg-slate-900 text-slate-300 border-slate-800'
                                }`}
                            >
                              {ratio === 'auto' ? 'Original' : ratio === '9:16' ? '9:16 Reel' : ratio}
                            </button>
                          ))}
                        </div>
                      )}

                      {mobileComposerTool === 'text' && (
                        <div className="space-y-2.5">
                          <input
                            type="text"
                            maxLength={140}
                            placeholder="Type on your story..."
                            value={storyText}
                            onChange={e => setStoryText(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-500"
                          />
                          <div className="flex flex-wrap items-center gap-1.5">
                            {STORY_FONTS.map(f => (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => setStoryFont(f.id)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] border ${f.className} ${storyFont === f.id
                                  ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                                  : 'bg-slate-900 text-slate-300 border-slate-800'
                                  }`}
                              >
                                {f.label}
                              </button>
                            ))}
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              {STORY_TEXT_COLORS.map(hex => (
                                <button
                                  key={hex}
                                  type="button"
                                  onClick={() => setStoryColor(hex)}
                                  style={{ backgroundColor: hex }}
                                  className={`w-6 h-6 rounded-full border-2 ${storyColor === hex ? 'border-cyan-400 scale-110' : 'border-slate-600'
                                    }`}
                                />
                              ))}
                            </div>
                            <div className="flex items-center gap-1 text-[10px]">
                              {(['pill', 'glass', 'clean'] as const).map(bg => (
                                <button
                                  key={bg}
                                  type="button"
                                  onClick={() => setStoryTextBg(bg)}
                                  className={`px-2 py-1 rounded-md font-bold capitalize ${storyTextBg === bg ? 'bg-fuchsia-500 text-white' : 'bg-slate-900 text-slate-400 border border-slate-800'
                                    }`}
                                >
                                  {bg}
                                </button>
                              ))}
                              {(['top', 'center', 'bottom'] as const).map(pos => (
                                <button
                                  key={pos}
                                  type="button"
                                  onClick={() => setStoryTextPos(pos)}
                                  className={`px-2 py-1 rounded-md font-bold capitalize ${storyTextPos === pos ? 'bg-slate-200 text-slate-950' : 'bg-slate-900 text-slate-400 border border-slate-800'
                                    }`}
                                >
                                  {pos}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}

                      {mobileComposerTool === 'effects' && (
                        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                          {COMPOSER_EFFECTS.map(ef => (
                            <button
                              key={ef.id}
                              type="button"
                              onClick={() => setComposerEffect(ef.id)}
                              className={`shrink-0 px-3 py-2 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 transition-all ${composerEffect === ef.id
                                ? 'bg-cyan-500 text-slate-950 border-cyan-300 shadow'
                                : 'bg-slate-900 text-slate-200 border-slate-800 hover:border-cyan-400/50'
                                }`}
                            >
                              <span>{ef.icon}</span>
                              <span>{ef.label}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      {mobileComposerTool === 'music' && (
                        composerMode === 'moment' ? (
                          <div className="space-y-2">
                            <input
                              type="text"
                              placeholder="Music / Vibe note..."
                              value={storyMusicMood}
                              onChange={e => setStoryMusicMood(e.target.value)}
                              className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
                            />
                            <div className="flex flex-wrap gap-1.5">
                              {STORY_MOOD_PRESETS.map(mood => (
                                <button
                                  key={mood}
                                  type="button"
                                  onClick={() => setStoryMusicMood(prev => (prev === mood ? '' : mood))}
                                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${storyMusicMood === mood
                                    ? 'bg-fuchsia-500 text-white border-fuchsia-400'
                                    : 'bg-slate-900 text-slate-200 border-slate-800'
                                    }`}
                                >
                                  {mood}
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : renderComposerAudioSection(true)
                      )}

                      {mobileComposerTool === 'stickers' && (
                        renderComposerStickersPanel()
                      )}

                      {mobileComposerTool === 'fusion' && (
                        <div className="space-y-2.5">
                          {composerMode === 'moment' && (
                            <>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  placeholder="Mention @username..."
                                  value={storyMentionInput}
                                  onChange={e => setStoryMentionInput(e.target.value)}
                                  className="flex-1 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const raw = storyMentionInput.replace(/^@+/, '').trim().toLowerCase();
                                    if (!raw) return;
                                    const matched = profilesList.find(p => String(p.username || '').toLowerCase() === raw);
                                    handleAddStoryMention({
                                      profileKey: matched?.profileKey,
                                      username: raw,
                                      displayName: matched?.displayName
                                    });
                                  }}
                                  className="px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs"
                                >
                                  @Tag
                                </button>
                              </div>
                              {storyMentionInput.replace(/^@+/, '').trim().length > 0 && profilesList.length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                  {profilesList
                                    .filter(p => {
                                      const uname = String(p.username || '').toLowerCase();
                                      if (!uname) return false;
                                      if (storyMentions.some(m => m.username.toLowerCase() === uname)) return false;
                                      const q = storyMentionInput.replace(/^@+/, '').trim().toLowerCase();
                                      return uname.includes(q) || String(p.displayName || '').toLowerCase().includes(q);
                                    })
                                    .slice(0, 6)
                                    .map(p => (
                                      <button
                                        key={p.profileKey}
                                        type="button"
                                        onClick={() =>
                                          handleAddStoryMention({
                                            profileKey: p.profileKey,
                                            username: p.username,
                                            displayName: p.displayName
                                          })
                                        }
                                        className="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-[10px] text-slate-200 font-semibold"
                                      >
                                        + @{p.username}
                                      </button>
                                    ))}
                                </div>
                              )}
                              {storyMentions.length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                  {storyMentions.map(mt => (
                                    <span
                                      key={mt.username}
                                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-500/80 to-fuchsia-600/80 text-white text-[10px] font-bold"
                                    >
                                      @{mt.username}
                                      <button type="button" onClick={() => setStoryMentions(prev => prev.filter(x => x.username !== mt.username))}>×</button>
                                    </span>
                                  ))}
                                </div>
                              )}
                              <div className="flex flex-wrap gap-1">
                                {STORY_MOOD_PRESETS.map(mood => (
                                  <button
                                    key={mood}
                                    type="button"
                                    onClick={() => setStoryMusicMood(prev => (prev === mood ? '' : mood))}
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${storyMusicMood === mood
                                      ? 'bg-fuchsia-500 text-white border-fuchsia-400'
                                      : 'bg-slate-900 text-slate-300 border-slate-800'
                                      }`}
                                  >
                                    {mood}
                                  </button>
                                ))}
                              </div>
                            </>
                          )}
                          {composerMode !== 'moment' && (
                            <div className="space-y-2 p-2.5 rounded-xl bg-slate-900/90 border border-fuchsia-500/30">
                              <div className="text-[11px] font-extrabold text-fuchsia-300 flex items-center gap-1.5">
                                <FusionIcon className="w-3.5 h-3.5 text-cyan-300" /> Invite Fusion Collaborators
                              </div>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  placeholder="Search @username for Fusion..."
                                  value={fusionInput}
                                  onChange={e => setFusionInput(e.target.value)}
                                  onKeyDown={e => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleAddFusionPartner({ username: fusionInput });
                                    }
                                  }}
                                  className="flex-1 px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleAddFusionPartner({ username: fusionInput })}
                                  className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-fuchsia-500 text-slate-950 font-black text-xs"
                                >
                                  Invite
                                </button>
                              </div>
                              {fusionInput.replace(/^@+/, '').trim().length > 0 && profilesList.filter(p => !p.isOwnProfile && p.profileKey !== myProfileKey).length > 0 && (
                                <div className="flex flex-wrap gap-1 max-h-16 overflow-y-auto dark-scroll">
                                  {profilesList
                                    .filter(p => {
                                      if (p.isOwnProfile || p.profileKey === myProfileKey) return false;
                                      if (fusionPartners.some(fp => fp.profileKey === p.profileKey)) return false;
                                      const q = fusionInput.replace(/^@+/, '').trim().toLowerCase();
                                      return (
                                        String(p.username || '').toLowerCase().includes(q) ||
                                        String(p.displayName || '').toLowerCase().includes(q)
                                      );
                                    })
                                    .slice(0, 5)
                                    .map(p => (
                                      <button
                                        key={`mob_fus_${p.profileKey}`}
                                        type="button"
                                        onClick={() => handleAddFusionPartner({ profileKey: p.profileKey, username: p.username, displayName: p.displayName })}
                                        className="px-2 py-0.5 rounded-full bg-slate-950 border border-slate-700 text-[10px] text-slate-200 font-semibold"
                                      >
                                        + @{String(p.username || '').replace(/^@+/, '')}
                                      </button>
                                    ))}
                                </div>
                              )}
                              {fusionPartners.length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                  {fusionPartners.map(fp => (
                                    <span
                                      key={fp.profileKey}
                                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-cyan-500/80 to-fuchsia-600/80 text-white text-[10px] font-bold"
                                    >
                                      <FusionIcon className="w-2.5 h-2.5" /> @{fp.username}
                                      <button type="button" onClick={() => setFusionPartners(prev => prev.filter(x => x.profileKey !== fp.profileKey))}>×</button>
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              placeholder="Location (e.g. Jaipur)"
                              value={location}
                              onChange={e => setLocation(e.target.value)}
                              className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
                            />
                            {composerMode === 'fitcheck' && (
                              <div className="space-y-2.5 p-3 rounded-2xl bg-emerald-950/30 border border-emerald-500/35">
                                <div className="text-xs font-extrabold text-emerald-300 flex items-center gap-1.5">
                                  <Shirt className="w-3.5 h-3.5" /> FC • Fit Check Outfit Info (Earn Money via Tips)
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                  <input
                                    type="text"
                                    placeholder="Outfit Title (e.g. Reception Kurta)"
                                    value={fcOutfitTitle}
                                    onChange={e => setFcOutfitTitle(e.target.value)}
                                    className="px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                                  />
                                  <select
                                    value={fcVibe}
                                    onChange={e => setFcVibe(e.target.value)}
                                    className="px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                                  >
                                    <option value="Streetwear">Streetwear</option>
                                    <option value="Wedding">Wedding Look</option>
                                    <option value="Ethnic">Ethnic / Traditional</option>
                                    <option value="Party">Party / Night Out</option>
                                    <option value="Casual">Daily Casual</option>
                                  </select>
                                </div>
                                <input
                                  type="text"
                                  placeholder="Brands & Tags (e.g. Kurta: Manyavar, Shoes: Nike)"
                                  value={fcBrands}
                                  onChange={e => setFcBrands(e.target.value)}
                                  className="w-full px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                                />
                              </div>
                            )}

                            {composerMode === 'moment' ? (
                              <input
                                type="text"
                                placeholder="Music / Vibe"
                                value={storyMusicMood}
                                onChange={e => setStoryMusicMood(e.target.value)}
                                className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
                              />
                            ) : (
                              <input
                                type="text"
                                placeholder="Event Code (PX-...)"
                                value={eventTag}
                                onChange={e => setEventTag(e.target.value)}
                                className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white font-mono uppercase"
                              />
                            )}
                          </div>
                        </div>
                      )}

                      {mobileComposerTool === 'details' && (
                        <div className="space-y-2.5">
                          {composerMode === 'fitcheck' && (
                            <div className="p-2.5 rounded-2xl bg-emerald-950/35 border border-emerald-500/35 space-y-2">
                              <div className="text-[11px] font-bold text-emerald-300 flex items-center gap-1.5">
                                <Shirt className="w-3.5 h-3.5" /> FC Fit Check Outfit Details (Earn Tips ₹5–₹100)
                              </div>
                              <div className="grid grid-cols-2 gap-1.5">
                                <input
                                  type="text"
                                  placeholder="Outfit title (e.g. Black Street Fit)"
                                  value={fcOutfitTitle}
                                  onChange={e => setFcOutfitTitle(e.target.value)}
                                  className="px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
                                />
                                <select
                                  value={fcVibe}
                                  onChange={e => setFcVibe(e.target.value)}
                                  className="px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
                                >
                                  <option value="Streetwear">Streetwear</option>
                                  <option value="Wedding">Wedding Look</option>
                                  <option value="Ethnic">Ethnic / Traditional</option>
                                  <option value="Party">Party / Night Out</option>
                                  <option value="Casual">Daily Casual</option>
                                </select>
                              </div>
                              <input
                                type="text"
                                placeholder="Brands / items (e.g. Nike Dunk, Zara Jacket)"
                                value={fcBrands}
                                onChange={e => setFcBrands(e.target.value)}
                                className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
                              />
                              {renderFcProductBuilder(true)}
                            </div>
                          )}

                          {composerMode !== 'moment' && renderComposerAudioSection(true)}

                          <textarea
                            rows={2}
                            maxLength={1000}
                            placeholder={
                              composerMode === 'moment'
                                ? 'Story note... (24h)'
                                : composerMode === 'vybe'
                                  ? 'Vybe reel caption... #Vybe'
                                  : 'Write a caption... #Wedding #Pixligram'
                            }
                            value={caption}
                            onChange={e => setCaption(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white resize-none"
                          />
                          {!currentUser?.id && (
                            <input
                              type="text"
                              placeholder="Your Display Name (optional)"
                              value={authorName}
                              onChange={e => setAuthorName(e.target.value)}
                              className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
                            />
                          )}
                          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar text-sm">
                            {['❤️', '✨', '🔥', '📸', '🙌', '😍', '🎉'].map(em => (
                              <button
                                key={em}
                                type="button"
                                onClick={() => setCaption(prev => `${prev}${em}`)}
                                className="px-1.5 py-0.5 rounded-lg hover:bg-slate-800"
                              >
                                {em}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Mobile Instagram Bottom Editor Tool Dock */}
                  <div className="md:hidden bg-slate-950 border-t border-slate-800 px-3 py-2 pb-safe flex items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                      <button
                        type="button"
                        onClick={() => setMobileComposerTool(t => (t === 'filters' ? 'none' : 'filters'))}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 border transition-colors shrink-0 ${mobileComposerTool === 'filters'
                          ? 'bg-fuchsia-500 text-white border-fuchsia-400'
                          : 'bg-slate-900 text-slate-200 border-slate-800'
                          }`}
                      >
                        <Sparkles className="w-3.5 h-3.5" /> Filter
                      </button>

                      <button
                        type="button"
                        onClick={() => setMobileComposerTool(t => (t === 'effects' ? 'none' : 'effects'))}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 border transition-colors shrink-0 ${mobileComposerTool === 'effects' || composerEffect !== 'none'
                          ? 'bg-cyan-500 text-slate-950 border-cyan-300'
                          : 'bg-slate-900 text-slate-200 border-slate-800'
                          }`}
                      >
                        <Flame className="w-3.5 h-3.5" /> Effects
                      </button>

                      <button
                        type="button"
                        onClick={() => setMobileComposerTool(t => (t === 'music' ? 'none' : 'music'))}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 border transition-colors shrink-0 ${mobileComposerTool === 'music' || Boolean(selectedAudioSource || storyMusicMood)
                          ? 'bg-amber-400 text-slate-950 border-amber-300'
                          : 'bg-slate-900 text-slate-200 border-slate-800'
                          }`}
                      >
                        <Music className="w-3.5 h-3.5" /> Music
                      </button>

                      <button
                        type="button"
                        onClick={() => setMobileComposerTool(t => (t === 'stickers' ? 'none' : 'stickers'))}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 border transition-colors shrink-0 ${mobileComposerTool === 'stickers' || composerStickers.length > 0
                          ? 'bg-rose-500 text-white border-rose-400'
                          : 'bg-slate-900 text-slate-200 border-slate-800'
                          }`}
                      >
                        <Star className="w-3.5 h-3.5" />
                        {composerStickers.length > 0 ? `Stickers (${composerStickers.length})` : 'Stickers'}
                      </button>

                      {composerMode === 'moment' && (
                        <button
                          type="button"
                          onClick={() => setMobileComposerTool(t => (t === 'text' ? 'none' : 'text'))}
                          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 border transition-colors shrink-0 ${mobileComposerTool === 'text'
                            ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                            : 'bg-slate-900 text-slate-200 border-slate-800'
                            }`}
                        >
                          <Type className="w-3.5 h-3.5" /> Aa
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setMobileComposerTool(t => (t === 'fusion' ? 'none' : 'fusion'))}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 border transition-colors shrink-0 ${mobileComposerTool === 'fusion'
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-slate-900 text-slate-200 border-slate-800'
                          }`}
                      >
                        {composerMode === 'moment' ? <AtSign className="w-3.5 h-3.5" /> : <FusionIcon className="w-3.5 h-3.5 text-fuchsia-400" />}
                        {composerMode === 'moment' ? 'Tags' : fusionPartners.length > 0 ? `Fusion (${fusionPartners.length})` : 'Fusion'}
                      </button>

                      <button
                        type="button"
                        onClick={() => setMobileComposerTool(t => (t === 'frame' ? 'none' : 'frame'))}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 border transition-colors shrink-0 ${mobileComposerTool === 'frame'
                          ? 'bg-slate-200 text-slate-950 border-white'
                          : 'bg-slate-900 text-slate-200 border-slate-800'
                          }`}
                      >
                        <Maximize2 className="w-3.5 h-3.5" /> Crop
                      </button>

                      <button
                        type="button"
                        onClick={() => setMobileComposerTool(t => (t === 'details' ? 'none' : 'details'))}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 border transition-colors shrink-0 ${mobileComposerTool === 'details'
                          ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50'
                          : 'bg-slate-900 text-slate-200 border-slate-800'
                          }`}
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Note
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={uploading || !composerFile}
                      className={`px-3.5 py-2 rounded-full font-black text-xs shrink-0 inline-flex items-center gap-1 shadow-lg disabled:opacity-50 ${composerMode === 'moment'
                        ? 'bg-cyan-500 text-slate-950'
                        : composerMode === 'vybe'
                          ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950'
                          : 'bg-gradient-to-r from-fuchsia-500 via-rose-500 to-cyan-500 text-white'
                        }`}
                    >
                      {uploading ? `${uploadPercent}%` : composerMode === 'moment' ? 'Share Story' : 'Publish'}
                    </button>
                  </div>

                  {/* Multi-Picture & Collage Builder Strip (Post, Fit Check & Multi-Slide Moments) */}
                  {(composerMode === 'post' || composerMode === 'fitcheck' || composerMode === 'moment') && (
                    <div className="px-3 py-2 bg-slate-950/95 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 shrink-0">
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
                        {composerFiles.map((f, fIdx) => {
                          const isVidItem = isVideoFilename(f.name, f.type);
                          return (
                            <div
                              key={`cmp_thumb_${fIdx}`}
                              onClick={() => setComposerActiveIndex(fIdx)}
                              className={`relative w-10 h-10 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer transition-all ${composerActiveIndex === fIdx
                                ? 'border-cyan-400 scale-105'
                                : 'border-slate-700 opacity-75 hover:opacity-100'
                                }`}
                            >
                              {isVidItem ? (
                                <video src={composerPreviewUrls[fIdx]} className="w-full h-full object-cover" muted />
                              ) : (
                                <img src={composerPreviewUrls[fIdx]} alt="" className="w-full h-full object-cover" />
                              )}
                              {composerFiles.length > 1 && (
                                <button
                                  type="button"
                                  onClick={e => {
                                    e.stopPropagation();
                                    removeComposerFileAt(fIdx);
                                  }}
                                  className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-black/85 text-white flex items-center justify-center hover:bg-rose-500"
                                  title="Remove"
                                >
                                  <X className="w-2.5 h-2.5" />
                                </button>
                              )}
                            </div>
                          );
                        })}

                        {composerFiles.length < (composerMode === 'moment' ? 8 : 10) && (
                          <>
                            <label className="w-10 h-10 rounded-lg border border-dashed border-cyan-500/50 bg-slate-900 hover:bg-slate-800 flex flex-col items-center justify-center text-[9px] font-bold text-cyan-300 shrink-0 cursor-pointer">
                              <PlusSquare className="w-3.5 h-3.5" />
                              <span>Add</span>
                              <input
                                type="file"
                                multiple
                                accept="image/*,video/*,.mkv,.mov,.mp4,.webm,.m4v"
                                onChange={e => {
                                  if (e.target.files?.length) {
                                    handlePickComposerFiles(e.target.files, composerMode, true);
                                  }
                                  e.target.value = '';
                                }}
                                className="hidden"
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => openInAppCamera('photo', true)}
                              className="w-10 h-10 rounded-lg border border-dashed border-amber-500/50 bg-slate-900 hover:bg-slate-800 flex flex-col items-center justify-center text-[9px] font-bold text-amber-300 shrink-0"
                              title="Snap another photo from Camera"
                            >
                              <Camera className="w-3.5 h-3.5" />
                              <span>Cam</span>
                            </button>
                          </>
                        )}
                      </div>

                      {composerFiles.length > 1 && composerMode !== 'moment' && (
                        <div className="flex items-center gap-1 text-[10px]">
                          <span className="text-slate-400 font-bold mr-0.5">Collage:</span>
                          {([
                            { id: 'grid', label: 'Grid' },
                            { id: 'hero', label: 'Hero' },
                            { id: 'split', label: 'Strip' },
                            { id: 'carousel', label: 'Slides' }
                          ] as const).map(opt => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setComposerCollageLayout(opt.id)}
                              className={`px-2 py-0.5 rounded-lg font-bold transition-colors ${composerCollageLayout === opt.id
                                ? 'bg-cyan-500 text-slate-950'
                                : 'bg-slate-900 text-slate-300 border border-slate-800 hover:text-white'
                                }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Desktop Framing & Look Toolbar */}
                  <div className="hidden md:flex shrink-0 px-3 py-2 bg-slate-950/90 border-t border-slate-800/80 flex-wrap items-center justify-between gap-1.5 text-[11px]">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-slate-500 font-semibold mr-1">Frame:</span>
                      {(['auto', '9:16', '4:5', '1:1', '16:9'] as const).map(ratio => (
                        <button
                          key={ratio}
                          type="button"
                          onClick={() => setComposerAspect(ratio)}
                          className={`px-2 py-0.5 rounded-lg font-bold transition-colors ${composerAspect === ratio
                            ? 'bg-cyan-500 text-slate-950'
                            : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                            }`}
                        >
                          {ratio === 'auto' ? 'Original' : ratio === '9:16' ? '9:16 Reel' : ratio}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-slate-500 font-semibold mr-1">Filter:</span>
                      {STORY_LOOK_FILTERS.map(lk => (
                        <button
                          key={lk.id}
                          type="button"
                          onClick={() => applyComposerLook(lk.id, true)}
                          className={`px-2 py-0.5 rounded-lg font-semibold transition-colors ${composerLook === lk.id
                            ? 'bg-fuchsia-500 text-white'
                            : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                            }`}
                        >
                          {lk.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-1 w-full pt-1 border-t border-slate-800/60">
                      <span className="text-slate-500 font-semibold mr-1">Effects:</span>
                      {COMPOSER_EFFECTS.map(ef => (
                        <button
                          key={`desk_ef_${ef.id}`}
                          type="button"
                          onClick={() => setComposerEffect(ef.id)}
                          className={`px-2 py-0.5 rounded-lg font-semibold transition-colors inline-flex items-center gap-1 ${composerEffect === ef.id
                            ? 'bg-cyan-500 text-slate-950 font-bold'
                            : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                            }`}
                        >
                          <span>{ef.icon}</span>
                          <span>{ef.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Desktop Right Sidebar Details (Hidden on Mobile in favor of Instagram-style Bottom Dock Sheets) */}
                <div className="hidden md:flex md:col-span-5 md:h-full md:min-h-0 p-4 flex-col justify-between gap-4 overflow-y-auto dark-scroll">
                  <div className="space-y-4">
                    {/* Author Identity Pill */}
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-fuchsia-500 to-cyan-500 p-[2px] shrink-0">
                        <div className="w-full h-full rounded-full bg-slate-950 flex items-center justify-center text-xs font-black text-white uppercase">
                          {String(authorName || currentUser?.name || 'PX').slice(0, 2)}
                        </div>
                      </div>
                      {currentUser?.id ? (
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{currentUser.name}</div>
                          <div className="text-[10px] text-cyan-400 capitalize">{currentUser.role}</div>
                        </div>
                      ) : (
                        <input
                          type="text"
                          placeholder="Your Display Name (optional)"
                          value={authorName}
                          onChange={e => setAuthorName(e.target.value)}
                          className="flex-1 px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-500"
                        />
                      )}
                    </div>

                    {/* Caption + Character Counter */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-400 font-semibold">Caption</span>
                        <span className="text-slate-500 font-mono">{caption.length}/1000</span>
                      </div>
                      <textarea
                        rows={4}
                        maxLength={1000}
                        placeholder={
                          composerMode === 'moment'
                            ? 'Add a quick Moments story note... (expires in 24h)'
                            : composerMode === 'vybe'
                              ? 'Describe your Vybe reel... #Vybe #Reel'
                              : 'Write a caption... #Wedding #Pixligram'
                        }
                        value={caption}
                        onChange={e => setCaption(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-2xl text-xs text-white focus:outline-none focus:border-fuchsia-500 resize-none"
                      />
                      {/* Emoji Quick Bar */}
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5 text-sm">
                        {['❤️', '✨', '🔥', '📸', '🙌', '😍', '🎉'].map(em => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => setCaption(prev => `${prev}${em}`)}
                            className="px-1.5 py-0.5 rounded-lg hover:bg-slate-800 transition-colors"
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                      {/* Pixligram Event / Vybe Hashtag Quick Chips */}
                      {composerMode !== 'moment' && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {(composerMode === 'vybe'
                            ? ['#Vybe', '#Highlights', '#WeddingReel', '#Sangeet', '#Cinematography']
                            : ['#Wedding', '#Sangeet', '#Haldi', '#Reception', '#Candid']
                          ).map(tag => (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => setCaption(prev => (prev.includes(tag) ? prev : `${prev ? prev + ' ' : ''}${tag}`))}
                              className="px-2 py-0.5 rounded-full bg-slate-950 border border-slate-800 hover:border-cyan-500/50 text-[10px] text-cyan-300 font-semibold"
                            >
                              {tag}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {composerMode !== 'moment' && renderComposerAudioSection(false)}

                    {renderComposerStickersPanel()}

                    {composerMode === 'fitcheck' && (
                      <div className="space-y-2.5 p-3 rounded-2xl bg-emerald-950/30 border border-emerald-500/35">
                        <div className="text-xs font-extrabold text-emerald-300 flex items-center gap-1.5">
                          <Shirt className="w-3.5 h-3.5" /> FC • Fit Check Outfit Info (Earn Money via Tips)
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            placeholder="Outfit Title (e.g. Reception Kurta)"
                            value={fcOutfitTitle}
                            onChange={e => setFcOutfitTitle(e.target.value)}
                            className="px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                          />
                          <select
                            value={fcVibe}
                            onChange={e => setFcVibe(e.target.value)}
                            className="px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                          >
                            <option value="Streetwear">Streetwear</option>
                            <option value="Wedding">Wedding Look</option>
                            <option value="Ethnic">Ethnic / Traditional</option>
                            <option value="Party">Party / Night Out</option>
                            <option value="Casual">Daily Casual</option>
                          </select>
                        </div>
                        <input
                          type="text"
                          placeholder="Brands & Tags (e.g. Kurta: Manyavar, Shoes: Nike)"
                          value={fcBrands}
                          onChange={e => setFcBrands(e.target.value)}
                          className="w-full px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                        />
                        {renderFcProductBuilder(false)}
                      </div>
                    )}

                    {composerMode === 'moment' ? (
                      <div className="space-y-3.5 pt-1 border-t border-slate-800/80">
                        {/* Instagram Story Text (Aa), Font, Color & Backdrop */}
                        <div className="space-y-2 p-3 rounded-2xl bg-slate-950/90 border border-slate-800">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-cyan-300 font-bold inline-flex items-center gap-1.5">
                              <Type className="w-3.5 h-3.5" /> Story Text (Aa)
                            </span>
                            {storyText && (
                              <button
                                type="button"
                                onClick={() => setStoryText('')}
                                className="text-[10px] text-slate-400 hover:text-rose-400"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                          <input
                            type="text"
                            maxLength={140}
                            placeholder="Type on your story..."
                            value={storyText}
                            onChange={e => setStoryText(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-500"
                          />

                          {/* Font Family */}
                          <div className="flex flex-wrap items-center gap-1">
                            {STORY_FONTS.map(f => (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => setStoryFont(f.id)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] border transition-colors ${f.className} ${storyFont === f.id
                                  ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                                  : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                                  }`}
                              >
                                {f.label}
                              </button>
                            ))}
                          </div>

                          {/* Color Swatches */}
                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <div className="flex items-center gap-1.5">
                              {STORY_TEXT_COLORS.map(hex => (
                                <button
                                  key={hex}
                                  type="button"
                                  onClick={() => setStoryColor(hex)}
                                  style={{ backgroundColor: hex }}
                                  className={`w-5 h-5 rounded-full border-2 transition-transform ${storyColor === hex
                                    ? 'border-cyan-400 scale-110 ring-2 ring-cyan-400/30'
                                    : 'border-slate-600 hover:scale-105'
                                    }`}
                                  title={`Text Color ${hex}`}
                                />
                              ))}
                            </div>
                          </div>

                          {/* Text Backdrop & Position */}
                          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] pt-0.5">
                            <div className="flex items-center gap-1">
                              {(['pill', 'glass', 'clean'] as const).map(bg => (
                                <button
                                  key={bg}
                                  type="button"
                                  onClick={() => setStoryTextBg(bg)}
                                  className={`px-2 py-0.5 rounded-md font-semibold capitalize ${storyTextBg === bg
                                    ? 'bg-fuchsia-500 text-white'
                                    : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
                                    }`}
                                >
                                  {bg}
                                </button>
                              ))}
                            </div>
                            <div className="flex items-center gap-1">
                              {(['top', 'center', 'bottom'] as const).map(pos => (
                                <button
                                  key={pos}
                                  type="button"
                                  onClick={() => setStoryTextPos(pos)}
                                  className={`px-2 py-0.5 rounded-md font-semibold capitalize ${storyTextPos === pos
                                    ? 'bg-slate-200 text-slate-950'
                                    : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
                                    }`}
                                >
                                  {pos}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* @Mention Friends / Creators */}
                        <div className="space-y-2 p-3 rounded-2xl bg-slate-950/90 border border-slate-800">
                          <label className="text-[11px] text-amber-300 font-bold flex items-center gap-1.5">
                            <AtSign className="w-3.5 h-3.5" /> Mention People
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              placeholder="Type @username..."
                              value={storyMentionInput}
                              onChange={e => setStoryMentionInput(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  const raw = storyMentionInput.replace(/^@+/, '').trim().toLowerCase();
                                  if (!raw) return;
                                  const matched = profilesList.find(
                                    p => String(p.username || '').toLowerCase() === raw
                                  );
                                  handleAddStoryMention({
                                    profileKey: matched?.profileKey,
                                    username: raw,
                                    displayName: matched?.displayName
                                  });
                                }
                              }}
                              className="flex-1 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-amber-500"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const raw = storyMentionInput.replace(/^@+/, '').trim().toLowerCase();
                                if (!raw) return;
                                const matched = profilesList.find(
                                  p => String(p.username || '').toLowerCase() === raw
                                );
                                handleAddStoryMention({
                                  profileKey: matched?.profileKey,
                                  username: raw,
                                  displayName: matched?.displayName
                                });
                              }}
                              className="px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-[11px] hover:brightness-110"
                            >
                              Tag
                            </button>
                          </div>

                          {/* Search-as-you-type @Mention Suggestions */}
                          {storyMentionInput.replace(/^@+/, '').trim().length > 0 && profilesList.length > 0 && (
                            <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto dark-scroll">
                              {profilesList
                                .filter(p => {
                                  const uname = String(p.username || '').toLowerCase();
                                  if (!uname) return false;
                                  if (storyMentions.some(m => m.username.toLowerCase() === uname)) return false;
                                  const q = storyMentionInput.replace(/^@+/, '').trim().toLowerCase();
                                  return uname.includes(q) || String(p.displayName || '').toLowerCase().includes(q);
                                })
                                .slice(0, 6)
                                .map(p => (
                                  <button
                                    key={p.profileKey}
                                    type="button"
                                    onClick={() =>
                                      handleAddStoryMention({
                                        profileKey: p.profileKey,
                                        username: p.username,
                                        displayName: p.displayName
                                      })
                                    }
                                    className="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 hover:border-amber-400 text-[10px] text-slate-200 font-semibold"
                                  >
                                    + @{p.username}
                                  </button>
                                ))}
                            </div>
                          )}

                          {storyMentions.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {storyMentions.map(mt => (
                                <span
                                  key={mt.username}
                                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-500/80 to-fuchsia-600/80 text-white text-[10px] font-bold"
                                >
                                  @{mt.username}
                                  <button
                                    type="button"
                                    onClick={() => setStoryMentions(prev => prev.filter(x => x.username !== mt.username))}
                                    className="hover:text-slate-950 ml-0.5"
                                    title="Remove mention"
                                  >
                                    ×
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Stickers: Location & Music/Vibe */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label className="text-[11px] text-slate-400 font-semibold flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-rose-400" /> Location Sticker
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. Udaipur"
                              value={location}
                              onChange={e => setLocation(e.target.value)}
                              className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-500"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] text-slate-400 font-semibold flex items-center gap-1">
                              <Music className="w-3 h-3 text-fuchsia-400" /> Music / Vibe
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. Sangeet Beats"
                              value={storyMusicMood}
                              onChange={e => setStoryMusicMood(e.target.value)}
                              className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-fuchsia-500"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1">
                          {STORY_MOOD_PRESETS.map(mood => (
                            <button
                              key={mood}
                              type="button"
                              onClick={() => setStoryMusicMood(prev => (prev === mood ? '' : mood))}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-colors ${storyMusicMood === mood
                                ? 'bg-fuchsia-500 text-white border-fuchsia-400'
                                : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                                }`}
                            >
                              {mood}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <>
                        {/* Invite Fusion Collaborator */}
                        <div className="space-y-2 p-3 rounded-2xl bg-slate-950/90 border border-fuchsia-500/30">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] text-fuchsia-300 font-bold flex items-center gap-1.5">
                              <FusionIcon className="w-3.5 h-3.5 text-cyan-300" /> Invite Fusion Partner
                            </label>
                            <span className="text-[10px] text-slate-500">Shows on both profiles</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              placeholder="Type @username for Fusion..."
                              value={fusionInput}
                              onChange={e => setFusionInput(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleAddFusionPartner({ username: fusionInput });
                                }
                              }}
                              className="flex-1 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-fuchsia-500"
                            />
                            <button
                              type="button"
                              onClick={() => handleAddFusionPartner({ username: fusionInput })}
                              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-fuchsia-500 text-slate-950 font-black text-[11px] hover:brightness-110"
                            >
                              Invite
                            </button>
                          </div>
                          {fusionInput.replace(/^@+/, '').trim().length > 0 && profilesList.filter(p => !p.isOwnProfile && p.profileKey !== myProfileKey).length > 0 && (
                            <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto dark-scroll">
                              {profilesList
                                .filter(p => {
                                  if (p.isOwnProfile || p.profileKey === myProfileKey) return false;
                                  if (fusionPartners.some(fp => fp.profileKey === p.profileKey)) return false;
                                  const q = fusionInput.replace(/^@+/, '').trim().toLowerCase();
                                  return (
                                    String(p.username || '').toLowerCase().includes(q) ||
                                    String(p.displayName || '').toLowerCase().includes(q)
                                  );
                                })
                                .slice(0, 6)
                                .map(p => (
                                  <button
                                    key={`fus_sug_${p.profileKey}`}
                                    type="button"
                                    onClick={() => handleAddFusionPartner({ profileKey: p.profileKey, username: p.username, displayName: p.displayName })}
                                    className="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 hover:border-fuchsia-400 text-[10px] text-slate-200 font-semibold"
                                  >
                                    + @{String(p.username || '').replace(/^@+/, '')}
                                  </button>
                                ))}
                            </div>
                          )}
                          {fusionPartners.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {fusionPartners.map(fp => (
                                <span
                                  key={fp.profileKey}
                                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-cyan-500/80 to-fuchsia-600/80 text-white text-[10px] font-bold"
                                >
                                  <FusionIcon className="w-2.5 h-2.5" /> @{fp.username}
                                  <button
                                    type="button"
                                    onClick={() => setFusionPartners(prev => prev.filter(x => x.profileKey !== fp.profileKey))}
                                    className="hover:text-slate-950 ml-0.5"
                                    title="Remove Fusion partner"
                                  >
                                    ×
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Location */}
                        <div className="space-y-1.5">
                          <label className="text-[11px] text-slate-400 font-semibold flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-rose-400" /> Add Location
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Jaipur, India"
                            value={location}
                            onChange={e => setLocation(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-500"
                          />
                        </div>

                        {/* PixLix Exclusive Event Gallery Tag */}
                        <div className="space-y-1.5">
                          <label className="text-[11px] text-slate-400 font-semibold flex items-center gap-1">
                            <Hash className="w-3 h-3 text-cyan-400" /> Link Event Code (PixLix Exclusive)
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. PX-339930"
                            value={eventTag}
                            onChange={e => setEventTag(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white font-mono uppercase focus:outline-none focus:border-cyan-500"
                          />
                        </div>
                      </>
                    )}

                    {uploading && (
                      <div className="space-y-1.5 p-3 rounded-2xl bg-slate-950 border border-slate-800">
                        <div className="flex justify-between text-xs text-slate-300">
                          <span>{uploadStatusText || 'Uploading & optimizing...'}</span>
                          <span className="font-mono text-cyan-400 font-bold">{uploadPercent}%</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-fuchsia-500 to-cyan-500 transition-all duration-200"
                            style={{ width: `${uploadPercent}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Action Footer */}
                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => setComposerOpen(false)}
                      className="px-4 py-2 text-xs text-slate-400 hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={uploading || !composerFile}
                      className={`px-5 py-2.5 rounded-full font-bold text-xs hover:brightness-110 disabled:opacity-50 inline-flex items-center gap-1.5 shadow-lg ${composerMode === 'moment'
                        ? 'bg-cyan-500 text-slate-950 shadow-cyan-500/20'
                        : composerMode === 'vybe'
                          ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow-amber-500/20'
                          : 'bg-gradient-to-r from-fuchsia-500 via-rose-500 to-cyan-500 text-white shadow-fuchsia-500/20'
                        }`}
                    >
                      {uploading
                        ? <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        : composerMode === 'moment'
                          ? <Sparkles className="w-3.5 h-3.5" />
                          : composerMode === 'vybe'
                            ? <VybeIcon className="w-3.5 h-3.5" />
                            : <PlusSquare className="w-3.5 h-3.5" />}
                      {uploading
                        ? 'Sharing...'
                        : composerMode === 'moment'
                          ? 'Share to Moments'
                          : composerMode === 'vybe'
                            ? 'Publish Vybe'
                            : 'Publish Post'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </form>
        </div>
      )}

      {dpLightboxData && (
        <div
          data-keep-dark="true"
          className="fixed inset-0 z-50 bg-black/92 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setDpLightboxData(null)}
        >
          <div
            className="relative max-w-md w-full bg-slate-900/95 border border-slate-800 rounded-3xl p-6 text-center space-y-4 shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setDpLightboxData(null)}
              className="absolute top-3.5 right-3.5 p-2 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-60 h-60 sm:w-72 sm:h-72 mx-auto rounded-full p-[3px] pixligram-ring shadow-2xl">
              <div className="w-full h-full rounded-full overflow-hidden bg-slate-950 border-4 border-slate-950 flex items-center justify-center">
                {dpLightboxData.imageUrl ? (
                  <img
                    src={dpLightboxData.imageUrl}
                    alt={dpLightboxData.displayName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-5xl font-black text-white uppercase">
                    {String(dpLightboxData.displayName || 'PX').slice(0, 2)}
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-0.5">
              <h3 className="text-lg font-extrabold text-white">{dpLightboxData.displayName}</h3>
              {dpLightboxData.username && (
                <p className="text-xs font-mono text-cyan-400">{dpLightboxData.username}</p>
              )}
            </div>

            {(dpLightboxData.hasMoment || dpLightboxData.isOwnProfile) && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {dpLightboxData.hasMoment && dpLightboxData.momentGroupIdx >= 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const gIdx = dpLightboxData.momentGroupIdx;
                      setDpLightboxData(null);
                      setMomentViewer({ groupIndex: gIdx, itemIndex: 0 });
                    }}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 via-rose-500 to-fuchsia-600 text-white font-bold text-xs inline-flex items-center gap-1.5 hover:brightness-110"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> View Active 24h Moment
                  </button>
                )}
                {dpLightboxData.isOwnProfile && (
                  <button
                    type="button"
                    onClick={() => {
                      setDpLightboxData(null);
                      avatarInputRef.current?.click();
                    }}
                    className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 hover:brightness-110"
                  >
                    <Camera className="w-3.5 h-3.5" /> Change Profile Photo
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <MomentViewerModal
        activeMomentGroup={activeMomentGroup}
        activeMomentItem={activeMomentItem}
        momentViewerItemIndex={momentViewer?.itemIndex || 0}
        profilesList={profilesList}
        momentReplyText={momentReplyText}
        sendingMomentReply={sendingMomentReply}
        onClose={() => setMomentViewer(null)}
        onOpenProfile={openProfile}
        onSearchMention={username => {
          setActiveProfileKey(null);
          setFeedScope('people');
          setPeopleSearch(username);
        }}
        onDeleteActiveMoment={handleDeleteActiveMoment}
        onPrevMoment={goPrevMoment}
        onNextMoment={goNextMoment}
        onPrevGroup={goPrevMomentGroup}
        onNextGroup={goNextMomentGroup}
        onAddMoment={() => {
          setMomentViewer(null);
          setComposerMode('moment');
          setComposerOpen(true);
        }}
        onChangeReplyText={setMomentReplyText}
        onSendMomentReply={handleSendMomentReply}
      />

      <SocialSheetsModal
        posts={posts}
        currentUser={currentUser}
        isLoggedIn={isLoggedIn}
        myProfileKey={myProfileKey}
        activeProfileKey={activeProfileKey}
        profileData={profileData}
        profilesList={profilesList}
        authorName={authorName}
        appTheme={appTheme}
        notifUnread={notifUnread}
        totalUnread={totalUnread}
        vybeMuted={vybeMuted}
        commentSheetPostId={commentSheetPostId}
        sheetCommentText={sheetCommentText}
        replyTarget={replyTarget}
        commentSubmitting={commentSubmitting}
        onCloseCommentSheet={() => setCommentSheetPostId(null)}
        onSetSheetCommentText={setSheetCommentText}
        onSetReplyTarget={setReplyTarget}
        onDeleteComment={handleDeleteComment}
        onToggleCommentLike={handleToggleCommentLike}
        onAddComment={handleAddComment}
        followModalMode={followModalMode}
        followModalSearch={followModalSearch}
        onCloseFollowModal={() => setFollowModalMode(null)}
        onSetFollowModalSearch={setFollowModalSearch}
        onToggleFollow={handleToggleFollow}
        shareToDmPost={shareToDmPost}
        sendingSharePostId={sendingSharePostId}
        sentShareKeys={sentShareKeys}
        onCloseShareToDm={() => { setShareToDmPost(null); setSentShareKeys([]); }}
        onForwardPostToDm={handleForwardPostToDm}
        onCopyShareLink={handleCopyPostLink}
        onSystemSharePost={handleSharePost}
        settingsOpen={settingsOpen}
        onCloseSettings={() => setSettingsOpen(false)}
        onOpenNotifications={() => {
          setActiveProfileKey(null);
          setFeedScope('notifications');
        }}
        onOpenLikedPosts={() => setLikedPostsModalOpen(true)}
        onOpenSavedPosts={() => {
          if (!isLoggedIn) {
            showToast('Please log in to view Saved posts.', 'error');
            onOpenLogin?.();
            return;
          }
          openProfile(myProfileKey, 'posts').then(() => setProfileMediaFilter('saved'));
        }}
        onOpenMessages={() => {
          setActiveProfileKey(null);
          setFeedScope('messages');
        }}
        onOpenPeopleSearch={() => {
          setActiveProfileKey(null);
          setFeedScope('people');
        }}
        onEditProfile={() => {
          if (!isLoggedIn) {
            showToast('Please log in to edit your profile.', 'error');
            onOpenLogin?.();
            return;
          }
          openProfile(myProfileKey, 'posts').then(() => setEditingProfile(true));
        }}
        onOpenProfileQr={() => {
          if (!isLoggedIn) {
            showToast('Please log in to view your Profile QR code.', 'error');
            onOpenLogin?.();
            return;
          }
          setProfileQrModalOpen(true);
        }}
        onOpenCreatorWallet={openCreatorWallet}
        onOpenScanner={onOpenScanner}
        onToggleTheme={onToggleTheme}
        onToggleVybeMuted={() => setVybeMuted(m => !m)}
        onNavigateTab={onNavigateTab}
        onLogout={onLogout}
        onOpenLogin={onOpenLogin}
        profileQrModalOpen={profileQrModalOpen}
        onCloseProfileQrModal={() => setProfileQrModalOpen(false)}
        likedPostsModalOpen={likedPostsModalOpen}
        onCloseLikedPostsModal={() => setLikedPostsModalOpen(false)}
        onOpenPostInVybe={openPostInVybe}
        onOpenLightboxPost={setLightboxPost}
        onOpenProfile={openProfile}
        onOpenChatWith={openChatWith}
        showToast={showToast}
      />

      <PingCallOverlay
        incomingCall={incomingCall}
        activeCall={activeCall}
        callDurationSec={callDurationSec}
        callConnState={callConnState}
        remoteCamOff={remoteCamOff}
        isMicMuted={isMicMuted}
        isSpeakerOn={isSpeakerOn}
        isCamOff={isCamOff}
        callFacingMode={callFacingMode}
        remoteAudioRef={remoteAudioRef}
        remoteVideoRef={remoteVideoRef}
        localVideoRef={localVideoRef}
        onDeclineIncomingCall={handleDeclineIncomingCall}
        onAcceptIncomingCall={handleAcceptIncomingCall}
        onSwitchCallCamera={switchCallCamera}
        onToggleCallMic={toggleCallMic}
        onToggleCallSpeaker={toggleCallSpeaker}
        onToggleCallCamera={toggleCallCamera}
        onEndCallSession={endCallSession}
      />

      <FitCheckModals
        fcTipTargetPost={fcTipTargetPost}
        fcTipAmount={fcTipAmount}
        fcTipRating={fcTipRating}
        fcTipMessage={fcTipMessage}
        fcTipSending={fcTipSending}
        onCloseTip={() => setFcTipTargetPost(null)}
        onChangeTipAmount={setFcTipAmount}
        onChangeTipRating={setFcTipRating}
        onChangeTipMessage={setFcTipMessage}
        onSubmitTip={handleSendFitCheckTip}
        fcWalletOpen={fcWalletOpen}
        fcWalletLoading={fcWalletLoading}
        fcWalletData={fcWalletData}
        fcWithdrawUpi={fcWithdrawUpi}
        fcWithdrawAmt={fcWithdrawAmt}
        fcWithdrawSending={fcWithdrawSending}
        onCloseWallet={() => setFcWalletOpen(false)}
        onChangeWithdrawUpi={setFcWithdrawUpi}
        onChangeWithdrawAmt={setFcWithdrawAmt}
        onSubmitWithdraw={handleRequestWalletWithdraw}
      />

      <CameraStudioModal
        open={cameraOpen}
        cameraVideoRef={cameraVideoRef}
        cameraFacing={cameraFacing}
        cameraRecording={cameraRecording}
        cameraRecordSec={cameraRecordSec}
        cameraCaptureMode={cameraCaptureMode}
        composerMode={composerMode}
        selectedAudioSource={selectedAudioSource}
        onClose={stopInAppCamera}
        onSwitchFacing={handleCameraSwitchFacing}
        onSwitchMode={handleCameraSwitchMode}
        onTakePhoto={handleCameraTakePhoto}
        onToggleRecord={handleCameraToggleRecord}
      />

      <PostDetailModal
        lightboxPost={lightboxPost}
        modalItems={activeProfileKey && profileData?.posts ? profileData.posts : filteredPosts}
        posts={posts}
        profileData={profileData}
        currentUser={currentUser}
        myProfileKey={myProfileKey}
        authorName={authorName}
        modalMediaIndex={modalMediaIndex}
        modalCollageView={modalCollageView}
        playingPostAudioId={playingPostAudioId}
        doubleTapHeartId={doubleTapHeartId}
        modalReplyTarget={modalReplyTarget}
        modalCommentText={modalCommentText}
        commentSubmitting={commentSubmitting}
        modalCommentInputRef={modalCommentInputRef}
        onClose={() => setLightboxPost(null)}
        onSelectPost={setLightboxPost}
        onSetModalMediaIndex={setModalMediaIndex}
        onToggleModalCollageView={() => setModalCollageView(v => !v)}
        onSetModalCollageView={setModalCollageView}
        onOpenProfile={openProfile}
        onSearchTag={setSearchQuery}
        onToggleFollow={handleToggleFollow}
        onMediaTap={handleMediaTap}
        onToggleFeedAudio={handleToggleFeedAudio}
        onToggleLike={handleToggleLike}
        onToggleRepost={handleToggleRepost}
        onSharePost={handleSharePost}
        onUseAudioFromPost={handleUseAudioFromPost}
        onToggleSave={handleToggleSave}
        canDeletePost={canDeletePost}
        onDeletePost={handleDeletePost}
        onEditPost={(p) => {
          setLightboxPost(null);
          setActiveProfileKey(null);
          setEditingPostId(p.id);
          setEditPostCaption(p.caption || '');
          setEditPostLocation(p.location || '');
        }}
        onShareToPing={openShareToFriendsSheet}
        onRateFitCheck={handleRateFitCheck}
        onDeleteComment={handleDeleteComment}
        onToggleCommentLike={handleToggleCommentLike}
        onSetModalReplyTarget={setModalReplyTarget}
        onSetModalCommentText={setModalCommentText}
        onAddComment={handleAddComment}
        onRespondFusion={handleRespondFusion}
        fusionRespondingId={fusionRespondingId}
        onDownloadError={(msg) => showToast(msg, 'error')}
        renderCollageGrid={renderCollageGrid}
      />

      {profileOptionPost && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setProfileOptionPost(null)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full sm:max-w-sm bg-slate-900 border border-slate-800 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden divide-y divide-slate-800/80 text-sm"
          >
            <div className="px-4 py-3 flex items-center justify-between bg-slate-950/60">
              <span className="font-bold text-white text-xs truncate">
                {profileOptionPost.type === 'video' ? 'Vybe Options' : 'Post Options'}
              </span>
              <button
                type="button"
                onClick={() => setProfileOptionPost(null)}
                className="p-1 rounded-full text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-1.5 space-y-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  const p = profileOptionPost;
                  setProfileOptionPost(null);
                  if (p.type === 'video') openPostInVybe(p.id);
                  else setLightboxPost(p);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl text-left text-slate-200 hover:bg-slate-800/80 flex items-center gap-3"
              >
                <Maximize2 className="w-4 h-4 text-cyan-400" />
                {profileOptionPost.type === 'video' ? 'Watch in Vybe' : 'Open Full Post'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const p = profileOptionPost;
                  setProfileOptionPost(null);
                  handleToggleSave(p);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl text-left text-slate-200 hover:bg-slate-800/80 flex items-center gap-3"
              >
                <Bookmark className={`w-4 h-4 text-amber-400 ${profileOptionPost.savedByMe ? 'fill-amber-400' : ''}`} />
                {profileOptionPost.savedByMe ? 'Remove from Saved' : 'Save Post'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const p = profileOptionPost;
                  setProfileOptionPost(null);
                  openShareToFriendsSheet(p);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl text-left text-slate-200 hover:bg-slate-800/80 flex items-center gap-3"
              >
                <Send className="w-4 h-4 text-emerald-400" />
                Send in Ping
              </button>
              <button
                type="button"
                onClick={() => {
                  const p = profileOptionPost;
                  setProfileOptionPost(null);
                  handleSharePost(p);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl text-left text-slate-200 hover:bg-slate-800/80 flex items-center gap-3"
              >
                <Share2 className="w-4 h-4 text-fuchsia-400" />
                Copy Link
              </button>
              {profileOptionPost.downloadUrl && (
                <button
                  type="button"
                  onClick={async () => {
                    const p = profileOptionPost;
                    setProfileOptionPost(null);
                    try {
                      await downloadMediaFile(p.downloadUrl, `${p.author_name || 'pixligram'}_${p.id}`);
                    } catch (err: any) {
                      showToast(err?.message || 'Download failed', 'error');
                    }
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl text-left text-slate-200 hover:bg-slate-800/80 flex items-center gap-3"
                >
                  <Download className="w-4 h-4 text-cyan-400" />
                  Download Original
                </button>
              )}
              {canDeletePost(profileOptionPost) && (
                <>
                  <div className="my-1 border-t border-slate-800/80" />
                  <button
                    type="button"
                    onClick={() => {
                      const p = profileOptionPost;
                      setProfileOptionPost(null);
                      setActiveProfileKey(null);
                      setEditingPostId(p.id);
                      setEditPostCaption(p.caption || '');
                      setEditPostLocation(p.location || '');
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl text-left text-slate-200 hover:bg-slate-800/80 hover:text-cyan-300 flex items-center gap-3"
                  >
                    <Edit3 className="w-4 h-4 text-cyan-400" />
                    Edit Post
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const p = profileOptionPost;
                      setProfileOptionPost(null);
                      handleDeletePost(p);
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl text-left text-rose-400 hover:bg-rose-950/60 font-bold flex items-center gap-3"
                  >
                    <Trash2 className="w-4 h-4" />
                    {profileOptionPost.type === 'video' ? 'Delete Vybe Reel' : 'Delete Post'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
