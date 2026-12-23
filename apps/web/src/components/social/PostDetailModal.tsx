import React from 'react';
import {
  Bookmark, ChevronLeft, ChevronRight, Download, Edit3, ExternalLink, Heart,
  LayoutGrid, MapPin, MessageCircle, MoreHorizontal, Music, Repeat2, Send, Share2, Shirt,
  Trash2, UserCheck, UserPlus, Volume2, X
} from 'lucide-react';
import { formatTimeAgo, getStoryLookCss } from './socialConstants';
import { VisualEffectsAndStickersLayer } from './VisualOverlays';
import { FusionIcon } from './SocialIcons';
import { downloadMediaFile } from '../../utils/mediaDownload';

interface PostDetailModalProps {
  lightboxPost: any;
  modalItems: any[];
  posts: any[];
  profileData: any;
  currentUser: any;
  myProfileKey: string;
  authorName: string;
  modalMediaIndex: number;
  modalCollageView: boolean;
  playingPostAudioId: string | null;
  doubleTapHeartId: string | null;
  modalReplyTarget: { commentId: string; authorName: string } | null;
  modalCommentText: string;
  commentSubmitting: Record<string, boolean>;
  modalCommentInputRef: React.RefObject<HTMLInputElement>;
  onClose: () => void;
  onSelectPost: (post: any) => void;
  onSetModalMediaIndex: (idx: number) => void;
  onToggleModalCollageView: () => void;
  onSetModalCollageView: (val: boolean) => void;
  onOpenProfile: (profileKey: string, tab?: 'posts') => void;
  onSearchTag: (tag: string) => void;
  onToggleFollow: (profileKey: string, authorName: string) => void;
  onMediaTap: (post: any, isVideo?: boolean) => void;
  onToggleFeedAudio: (post: any) => void;
  onToggleLike: (post: any) => void;
  onToggleRepost: (post: any) => void;
  onSharePost: (post: any) => void;
  onUseAudioFromPost: (post: any) => void;
  onToggleSave: (post: any) => void;
  canDeletePost?: (post: any) => boolean;
  onDeletePost?: (post: any) => void;
  onEditPost?: (post: any) => void;
  onShareToPing?: (post: any) => void;
  onRateFitCheck: (postId: string, score: number) => void;
  onDeleteComment: (postId: string, commentId: string) => void;
  onToggleCommentLike: (postId: string, commentId: string) => void;
  onSetModalReplyTarget: (target: { commentId: string; authorName: string } | null) => void;
  onSetModalCommentText: React.Dispatch<React.SetStateAction<string>>;
  onAddComment: (postId: string, e: React.FormEvent, text: string, parentId: string | null) => void;
  onRespondFusion?: (postId: string, action: 'accept' | 'decline') => void;
  fusionRespondingId?: string | null;
  onDownloadError?: (msg: string) => void;
  renderCollageGrid: (
    items: { src: string; isVideo: boolean; poster?: string; alt: string }[],
    layout: 'grid' | 'hero' | 'split',
    opts?: { heightClass?: string; onTileClick?: (idx: number, e: React.MouseEvent) => void }
  ) => React.ReactNode;
}

export const PostDetailModal: React.FC<PostDetailModalProps> = ({
  lightboxPost,
  modalItems,
  posts,
  profileData,
  currentUser,
  myProfileKey,
  authorName,
  modalMediaIndex,
  modalCollageView,
  playingPostAudioId,
  doubleTapHeartId,
  modalReplyTarget,
  modalCommentText,
  commentSubmitting,
  modalCommentInputRef,
  onClose,
  onSelectPost,
  onSetModalMediaIndex,
  onToggleModalCollageView,
  onSetModalCollageView,
  onOpenProfile,
  onSearchTag,
  onToggleFollow,
  onMediaTap,
  onToggleFeedAudio,
  onToggleLike,
  onToggleRepost,
  onSharePost,
  onUseAudioFromPost,
  onToggleSave,
  canDeletePost,
  onDeletePost,
  onEditPost,
  onShareToPing,
  onRateFitCheck,
  onDeleteComment,
  onToggleCommentLike,
  onSetModalReplyTarget,
  onSetModalCommentText,
  onAddComment,
  onRespondFusion,
  fusionRespondingId,
  onDownloadError,
  renderCollageGrid
}) => {
  const [downloadingOriginal, setDownloadingOriginal] = React.useState(false);
  const [optionsOpen, setOptionsOpen] = React.useState(false);
  React.useEffect(() => {
    setOptionsOpen(false);
  }, [lightboxPost?.id]);
  if (!lightboxPost) return null;

  const currentIndex = modalItems.findIndex((i: any) => i.id === lightboxPost.id);
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < modalItems.length - 1;
  const modalPost =
    posts.find(p => p.id === lightboxPost.id) ||
    (profileData?.posts || []).find((p: any) => p.id === lightboxPost.id) ||
    lightboxPost;
  const modalMediaList =
    Array.isArray(modalPost.mediaItems) && modalPost.mediaItems.length > 0
      ? modalPost.mediaItems
      : [
        {
          id: modalPost.id,
          index: 0,
          type: modalPost.type,
          streamUrl: modalPost.streamUrl,
          previewUrl: modalPost.previewUrl,
          thumbnailUrl: modalPost.thumbnailUrl,
          downloadUrl: modalPost.downloadUrl
        }
      ];
  const isMultiModal = modalMediaList.length > 1;
  const safeMediaIndex = Math.max(0, Math.min(modalMediaList.length - 1, modalMediaIndex));
  const activeModalMedia = modalMediaList[safeMediaIndex] || modalMediaList[0];
  const isModalVid = (activeModalMedia?.type || modalPost.type) === 'video';
  const modalComments: any[] = modalPost.comments || [];
  const topComments = modalComments.filter(c => !c.parent_id);
  const repliesByParent: Record<string, any[]> = {};
  for (const c of modalComments) {
    if (c.parent_id) {
      if (!repliesByParent[c.parent_id]) repliesByParent[c.parent_id] = [];
      repliesByParent[c.parent_id].push(c);
    }
  }

  const renderModalCommentRow = (c: any, isReply = false) => {
    const canDelCmt =
      currentUser?.role === 'admin' ||
      Boolean(
        currentUser?.id &&
        ((c.author_key && c.author_key === currentUser.id) || (modalPost.author_id && modalPost.author_id === currentUser.id))
      );
    return (
      <div key={`modal_cmt_${c.id}`} className={`flex items-start justify-between gap-2.5 ${isReply ? 'pl-8 pt-2' : ''}`}>
        <div className="flex items-start gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (c.author_key) {
                onClose();
                onOpenProfile(c.author_key, 'posts');
              }
            }}
            className="w-7 h-7 rounded-full overflow-hidden bg-slate-800 shrink-0 flex items-center justify-center text-[10px] font-bold text-white uppercase"
          >
            {c.author_avatar ? (
              <img src={c.author_avatar} alt={c.author_name} className="w-full h-full object-cover" />
            ) : (
              String(c.author_name || 'PX').slice(0, 2)
            )}
          </button>
          <div className="min-w-0 space-y-0.5">
            <div className="text-xs text-slate-200 leading-relaxed break-words">
              <button
                type="button"
                onClick={() => {
                  if (c.author_key) {
                    onClose();
                    onOpenProfile(c.author_key, 'posts');
                  }
                }}
                className="font-bold text-white mr-1.5 hover:underline"
              >
                {c.author_name}
              </button>
              <span>{c.body}</span>
            </div>
            <div className="flex items-center gap-3 text-[10px] text-slate-400">
              <span>{formatTimeAgo(c.created_at)}</span>
              {(c.likes_count || 0) > 0 && (
                <span className="font-semibold text-slate-300">
                  {c.likes_count} {c.likes_count === 1 ? 'like' : 'likes'}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  onSetModalReplyTarget({ commentId: isReply && c.parent_id ? c.parent_id : c.id, authorName: c.author_name });
                  onSetModalCommentText(`@${c.author_name} `);
                  modalCommentInputRef.current?.focus();
                }}
                className="font-bold hover:text-white"
              >
                Reply
              </button>
              {canDelCmt && (
                <button
                  type="button"
                  onClick={() => onDeleteComment(modalPost.id, c.id)}
                  className="text-rose-400/80 hover:text-rose-400 font-semibold"
                >
                  Delete
                </button>
              )}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onToggleCommentLike(modalPost.id, c.id)}
          className="p-1 text-slate-400 hover:text-rose-400 shrink-0"
          title="Like comment"
        >
          <Heart className={`w-3.5 h-3.5 ${c.likedByMe ? 'fill-rose-500 text-rose-500' : ''}`} />
        </button>
      </div>
    );
  };

  const renderPostAuthorBar = (extraClass = '') => (
    <div className={`px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2.5 shrink-0 ${extraClass}`}>
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={() => {
            if (modalPost.profileKey) {
              onClose();
              onOpenProfile(modalPost.profileKey, 'posts');
            }
          }}
          className="w-8 h-8 rounded-full overflow-hidden bg-gradient-to-br from-cyan-500 to-indigo-600 flex items-center justify-center text-white text-xs font-bold shrink-0 ring-2 ring-cyan-500/30"
        >
          {modalPost.author_avatar ? (
            <img src={modalPost.author_avatar} alt={modalPost.author_name} className="w-full h-full object-cover" />
          ) : (
            String(modalPost.author_name || 'PX').slice(0, 2).toUpperCase()
          )}
        </button>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => {
                if (modalPost.profileKey) {
                  onClose();
                  onOpenProfile(modalPost.profileKey, 'posts');
                }
              }}
              className="text-xs font-extrabold text-white hover:text-cyan-400 truncate"
            >
              {modalPost.author_name}
            </button>
            {modalPost.fusionPartners?.length > 0 && (
              <>
                <span className="text-xs text-fuchsia-400 font-black">×</span>
                {modalPost.fusionPartners.map((fp: any, fpIdx: number) => (
                  <React.Fragment key={fp.profileKey}>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenProfile(fp.profileKey, 'posts');
                      }}
                      className="text-xs font-extrabold text-cyan-300 hover:underline truncate"
                    >
                      {fp.displayName}
                    </button>
                    {fpIdx < modalPost.fusionPartners.length - 1 && <span className="text-xs text-slate-500">&amp;</span>}
                  </React.Fragment>
                ))}
                <span className="px-1.5 py-0.5 rounded-full bg-gradient-to-r from-cyan-500/20 to-fuchsia-500/20 border border-fuchsia-500/35 text-fuchsia-200 text-[9px] font-extrabold inline-flex items-center gap-1">
                  <FusionIcon className="w-2.5 h-2.5 text-cyan-300" /> Fusion
                </span>
              </>
            )}
            {modalPost.author_role === 'photographer' && (
              <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[9px] font-bold uppercase">
                Studio
              </span>
            )}
            {modalPost.event_tag && (
              <span className="px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 font-mono text-[9px] font-bold">
                {modalPost.event_tag}
              </span>
            )}
          </div>
          {modalPost.location && (
            <div className="text-[10px] text-slate-400 truncate flex items-center gap-1">
              <MapPin className="w-2.5 h-2.5 text-rose-400 shrink-0" />
              <span>{modalPost.location}</span>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {modalPost.profileKey && modalPost.profileKey !== myProfileKey && (
          <button
            type="button"
            onClick={() => onToggleFollow(modalPost.profileKey, modalPost.author_name)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors ${modalPost.isFollowingAuthor
              ? 'bg-slate-800 border border-slate-700 text-emerald-300'
              : 'bg-cyan-500 text-slate-950 hover:brightness-110'
              }`}
          >
            {modalPost.isFollowingAuthor ? (
              <><UserCheck className="w-3 h-3" /> Following</>
            ) : (
              <><UserPlus className="w-3 h-3" /> Follow</>
            )}
          </button>
        )}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOptionsOpen(v => !v)}
            className="p-1.5 rounded-full bg-slate-800/90 text-slate-200 hover:text-white hover:bg-slate-700 transition-colors"
            title="Post Options"
            aria-label="Post Options"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
          {optionsOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setOptionsOpen(false)} />
              <div className="absolute right-0 top-9 z-50 w-52 rounded-2xl bg-slate-950/95 backdrop-blur-xl border border-slate-800 shadow-2xl p-1.5 space-y-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setOptionsOpen(false);
                    onToggleSave(modalPost);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-slate-200 hover:bg-slate-800/80 font-semibold flex items-center gap-2.5"
                >
                  <Bookmark className={`w-3.5 h-3.5 text-amber-400 ${modalPost.savedByMe ? 'fill-amber-400' : ''}`} />
                  {modalPost.savedByMe ? 'Remove Saved' : 'Save Post'}
                </button>
                {onShareToPing && (
                  <button
                    type="button"
                    onClick={() => {
                      setOptionsOpen(false);
                      onShareToPing(modalPost);
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left text-slate-200 hover:bg-slate-800/80 font-semibold flex items-center gap-2.5"
                  >
                    <Send className="w-3.5 h-3.5 text-emerald-400" />
                    Send in Ping
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setOptionsOpen(false);
                    onSharePost(modalPost);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-slate-200 hover:bg-slate-800/80 font-semibold flex items-center gap-2.5"
                >
                  <Share2 className="w-3.5 h-3.5 text-fuchsia-400" />
                  Copy Link
                </button>
                {(activeModalMedia?.downloadUrl || modalPost.downloadUrl) && (
                  <button
                    type="button"
                    onClick={async () => {
                      setOptionsOpen(false);
                      const dlUrl = activeModalMedia?.downloadUrl || modalPost.downloadUrl;
                      try {
                        await downloadMediaFile(dlUrl, `${modalPost.author_name || 'pixligram'}_${modalPost.id}`);
                      } catch (err: any) {
                        onDownloadError?.(err?.message || 'Download failed');
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left text-slate-200 hover:bg-slate-800/80 font-semibold flex items-center gap-2.5"
                  >
                    <Download className="w-3.5 h-3.5 text-cyan-400" />
                    Download Original
                  </button>
                )}
                {canDeletePost?.(modalPost) && (
                  <>
                    <div className="my-1 border-t border-slate-800/80" />
                    {onEditPost && (
                      <button
                        type="button"
                        onClick={() => {
                          setOptionsOpen(false);
                          onEditPost(modalPost);
                        }}
                        className="w-full px-3 py-2 rounded-xl text-left text-slate-200 hover:bg-slate-800/80 hover:text-cyan-300 font-semibold flex items-center gap-2.5"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-cyan-400" />
                        Edit Post
                      </button>
                    )}
                    {onDeletePost && (
                      <button
                        type="button"
                        onClick={() => {
                          setOptionsOpen(false);
                          onDeletePost(modalPost);
                        }}
                        className="w-full px-3 py-2 rounded-xl text-left text-rose-400 hover:bg-rose-950/60 font-bold flex items-center gap-2.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {modalPost.type === 'video' ? 'Delete Vybe Reel' : 'Delete Post'}
                      </button>
                    )}
                  </>
                )}
              </div>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-full bg-slate-800 text-slate-300 hover:text-white transition-colors"
          title="Close (Esc)"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl bg-slate-900 border border-slate-800 rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col md:flex-row max-h-[92vh] md:h-[85vh] md:max-h-[780px]"
        onClick={e => e.stopPropagation()}
      >
        {renderPostAuthorBar('md:hidden')}

        <div
          data-keep-dark="true"
          className="relative md:w-[58%] bg-black flex flex-col justify-center overflow-hidden min-h-[220px] max-h-[42vh] md:max-h-none md:h-full select-none shrink-0"
          onClick={() => {
            if (!isModalVid && !modalCollageView) onMediaTap(modalPost, false);
          }}
        >
          {isMultiModal && (
            <div className="absolute top-3 right-3 z-30 flex items-center gap-1.5">
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  onToggleModalCollageView();
                }}
                className={`px-2.5 py-1 rounded-full border text-[10px] font-black inline-flex items-center gap-1 shadow-lg transition-all ${modalCollageView
                  ? 'bg-cyan-500 text-slate-950 border-cyan-300'
                  : 'bg-black/75 text-white border-white/20 hover:bg-black'
                  }`}
              >
                <LayoutGrid className="w-3 h-3" />
                <span>{modalCollageView ? 'Slide View' : `Collage (${modalMediaList.length})`}</span>
              </button>
            </div>
          )}

          {(!modalCollageView && (isMultiModal ? safeMediaIndex > 0 : hasPrev)) && (
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                if (isMultiModal && safeMediaIndex > 0) {
                  onSetModalMediaIndex(safeMediaIndex - 1);
                } else if (hasPrev) {
                  onSetModalMediaIndex(0);
                  onSetModalCollageView(false);
                  onSelectPost(modalItems[currentIndex - 1]);
                }
              }}
              className="absolute left-3 top-1/2 -translate-y-1/2 z-20 p-2 rounded-full bg-black/70 hover:bg-black border border-white/20 text-white shadow-xl transition-all"
              title={isMultiModal ? 'Previous Photo' : 'Previous Post'}
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          {isMultiModal && modalCollageView ? (
            <div className="w-full h-full overflow-y-auto p-2 flex items-center justify-center">
              {renderCollageGrid(
                modalMediaList.map((mi: any, idx: number) => ({
                  src: mi.type === 'video' ? mi.streamUrl : (mi.previewUrl || mi.thumbnailUrl || mi.streamUrl),
                  isVideo: mi.type === 'video',
                  poster: mi.previewUrl || mi.thumbnailUrl || undefined,
                  alt: `${modalPost.caption || modalPost.author_name} (${idx + 1})`
                })),
                modalPost.collageLayout === 'hero' || modalPost.collageLayout === 'split' ? modalPost.collageLayout : 'grid',
                {
                  heightClass: 'w-full h-[260px] sm:h-[360px] md:h-[520px]',
                  onTileClick: (idx, e) => {
                    e.stopPropagation();
                    onSetModalMediaIndex(idx);
                    onSetModalCollageView(false);
                  }
                }
              )}
            </div>
          ) : isModalVid ? (
            <video
              key={activeModalMedia.id}
              src={activeModalMedia.streamUrl}
              poster={activeModalMedia.previewUrl || activeModalMedia.thumbnailUrl || undefined}
              controls
              autoPlay
              loop
              playsInline
              style={getStoryLookCss(modalPost.visualMeta?.look) !== 'none' ? { filter: getStoryLookCss(modalPost.visualMeta?.look) } : undefined}
              className="w-full h-full max-h-[40vh] md:max-h-full object-contain bg-black"
            />
          ) : (
            <img
              key={activeModalMedia.id}
              src={activeModalMedia.previewUrl || activeModalMedia.thumbnailUrl || activeModalMedia.streamUrl}
              alt={modalPost.caption || modalPost.author_name}
              style={getStoryLookCss(modalPost.visualMeta?.look) !== 'none' ? { filter: getStoryLookCss(modalPost.visualMeta?.look) } : undefined}
              className="w-full h-full max-h-[40vh] md:max-h-full object-contain cursor-pointer"
            />
          )}

          <VisualEffectsAndStickersLayer
            effect={modalPost.visualMeta?.effect}
            stickers={modalPost.visualMeta?.stickers}
          />

          {!isModalVid && modalPost.audio?.streamUrl && (
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                onToggleFeedAudio(modalPost);
              }}
              className={`absolute bottom-3 left-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full backdrop-blur-md border text-[10px] font-bold shadow-lg transition-all ${playingPostAudioId === modalPost.id
                ? 'bg-amber-400 text-slate-950 border-amber-300'
                : 'bg-black/75 border-amber-400/50 text-amber-200 hover:bg-amber-400 hover:text-slate-950'
                }`}
            >
              {playingPostAudioId === modalPost.id ? <Volume2 className="w-3 h-3 animate-pulse" /> : <Music className="w-3 h-3" />}
              <span className="max-w-[140px] truncate">{modalPost.audio.title}</span>
            </button>
          )}

          {doubleTapHeartId === modalPost.id && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center animate-in zoom-in duration-150">
              <Heart className="w-20 h-20 text-rose-500 fill-rose-500 drop-shadow-2xl" />
            </div>
          )}

          {modalPost.fitCheck?.isFitCheck && (
            <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-1.5 z-10">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/75 backdrop-blur-md border border-emerald-400/50 text-[10px] font-black text-emerald-300">
                <Shirt className="w-3 h-3" /> FC • {modalPost.fitCheck.vibe || 'Fit Check'}
              </span>
              {modalPost.fitCheck.avgScore > 0 && (
                <span className="px-2 py-1 rounded-full bg-black/75 border border-amber-400/40 text-[10px] font-extrabold text-amber-300">
                  ★ {modalPost.fitCheck.avgScore}/10
                </span>
              )}
            </div>
          )}

          {(!modalCollageView && (isMultiModal ? safeMediaIndex < modalMediaList.length - 1 : hasNext)) && (
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                if (isMultiModal && safeMediaIndex < modalMediaList.length - 1) {
                  onSetModalMediaIndex(safeMediaIndex + 1);
                } else if (hasNext) {
                  onSetModalMediaIndex(0);
                  onSetModalCollageView(false);
                  onSelectPost(modalItems[currentIndex + 1]);
                }
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 z-20 p-2 rounded-full bg-black/70 hover:bg-black border border-white/20 text-white shadow-xl transition-all"
              title={isMultiModal ? 'Next Photo' : 'Next Post'}
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}

          {isMultiModal && (
            <div className="absolute bottom-2.5 inset-x-0 z-20 flex items-center justify-center gap-1.5 px-3 overflow-x-auto no-scrollbar">
              {modalMediaList.map((mi: any, idx: number) => (
                <button
                  key={`m_strip_${mi.id}`}
                  type="button"
                  onClick={e => {
                    e.stopPropagation();
                    onSetModalMediaIndex(idx);
                    onSetModalCollageView(false);
                  }}
                  className={`w-9 h-9 rounded-lg overflow-hidden border-2 shrink-0 transition-all ${safeMediaIndex === idx && !modalCollageView
                    ? 'border-cyan-400 scale-110 shadow-lg'
                    : 'border-white/25 opacity-70 hover:opacity-100'
                    }`}
                >
                  <img
                    src={mi.thumbnailUrl || mi.previewUrl || mi.streamUrl}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}

          {!isMultiModal && currentIndex >= 0 && modalItems.length > 1 && (
            <span className="absolute bottom-3 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-black/65 border border-white/15 text-[10px] font-mono text-white/80">
              {currentIndex + 1} / {modalItems.length}
            </span>
          )}
        </div>

        <div className="md:w-[42%] flex flex-col bg-slate-900 border-t md:border-t-0 md:border-l border-slate-800 min-h-0 flex-1">
          {renderPostAuthorBar('hidden md:flex')}

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {modalPost.myFusionStatus === 'pending' && onRespondFusion && (
              <div className="p-2.5 rounded-xl bg-gradient-to-r from-cyan-950/80 via-fuchsia-950/60 to-slate-900 border border-fuchsia-500/35 flex items-center justify-between gap-2 text-xs">
                <span className="text-fuchsia-200 font-semibold inline-flex items-center gap-1.5">
                  <FusionIcon className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                  <span><strong>{modalPost.author_name}</strong> invited you to collaborate</span>
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={fusionRespondingId === modalPost.id}
                    onClick={() => onRespondFusion(modalPost.id, 'accept')}
                    className="px-2.5 py-1 rounded-lg bg-cyan-500 text-slate-950 font-black text-[11px] hover:brightness-110 disabled:opacity-50"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    disabled={fusionRespondingId === modalPost.id}
                    onClick={() => onRespondFusion(modalPost.id, 'decline')}
                    className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 hover:text-white text-[11px] font-semibold disabled:opacity-50"
                  >
                    Decline
                  </button>
                </div>
              </div>
            )}

            {modalPost.caption && (
              <div className="flex items-start gap-2.5 pb-3 border-b border-slate-800/80">
                <button
                  type="button"
                  onClick={() => {
                    if (modalPost.profileKey) {
                      onClose();
                      onOpenProfile(modalPost.profileKey, 'posts');
                    }
                  }}
                  className="w-7 h-7 rounded-full overflow-hidden bg-slate-800 shrink-0 flex items-center justify-center text-[10px] font-bold text-white uppercase"
                >
                  {modalPost.author_avatar ? (
                    <img src={modalPost.author_avatar} alt={modalPost.author_name} className="w-full h-full object-cover" />
                  ) : (
                    String(modalPost.author_name || 'PX').slice(0, 2)
                  )}
                </button>
                <div className="min-w-0 text-xs text-slate-200 leading-relaxed">
                  <span className="font-bold text-white mr-1.5">{modalPost.author_name}</span>
                  {modalPost.caption.split(/(\s+)/).map((part: string, idx: number) =>
                    part.startsWith('#') && part.length > 1 ? (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          onClose();
                          onSearchTag(part);
                        }}
                        className="text-cyan-400 hover:underline font-medium"
                      >
                        {part}
                      </button>
                    ) : (
                      <React.Fragment key={idx}>{part}</React.Fragment>
                    )
                  )}
                  <div className="text-[10px] text-slate-500 mt-1">{formatTimeAgo(modalPost.created_at)}</div>
                </div>
              </div>
            )}

            {modalPost.fitCheck?.isFitCheck && (
              <div className="p-2.5 rounded-xl bg-emerald-950/30 border border-emerald-500/30 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-extrabold text-white inline-flex items-center gap-1.5 truncate">
                    <Shirt className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">{modalPost.fitCheck.outfitTitle}</span>
                  </span>
                  {modalPost.fitCheck.totalCostInr > 0 && (
                    <span className="text-[10px] font-mono font-extrabold text-cyan-300 shrink-0">
                      ₹{Number(modalPost.fitCheck.totalCostInr).toLocaleString('en-IN')}
                    </span>
                  )}
                </div>
                {Array.isArray(modalPost.fitCheck.products) && modalPost.fitCheck.products.length > 0 && (
                  <div className="space-y-1">
                    {modalPost.fitCheck.products.map((prod: any, pidx: number) => (
                      <div key={`mfc_${modalPost.id}_${pidx}`} className="flex items-center justify-between gap-2 text-[10px] px-2 py-1 rounded-lg bg-slate-950/80 border border-slate-800">
                        <span className="text-white font-semibold truncate">{prod.name}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {prod.price && <span className="text-emerald-300 font-mono font-bold">{prod.price}</span>}
                          {prod.url && /^https?:\/\//i.test(prod.url) && (
                            <a
                              href={prod.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-1.5 py-0.5 rounded bg-cyan-500 text-slate-950 font-black inline-flex items-center gap-0.5"
                            >
                              Shop <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex items-center justify-between gap-1 pt-1 border-t border-emerald-500/20">
                  <span className="text-[10px] font-bold text-slate-400">Rate Fit:</span>
                  <div className="flex items-center gap-1">
                    {[6, 7, 8, 9, 10].map(sc => (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => onRateFitCheck(modalPost.id, sc)}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold border ${modalPost.fitCheck.myScore === sc
                          ? 'bg-amber-400 text-slate-950 border-amber-300'
                          : 'bg-slate-950 border-slate-800 text-slate-300'
                          }`}
                      >
                        {sc === 10 ? '10🔥' : `${sc}★`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {modalComments.length === 0 ? (
              <div className="py-10 text-center space-y-1">
                <MessageCircle className="w-8 h-8 text-slate-600 mx-auto mb-1" />
                <div className="text-sm font-bold text-white">No comments yet</div>
                <p className="text-xs text-slate-400">Start the conversation below.</p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {topComments.map(c => (
                  <div key={`m_thread_${c.id}`}>
                    {renderModalCommentRow(c, false)}
                    {(repliesByParent[c.id] || []).map(rep => renderModalCommentRow(rep, true))}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-slate-800 bg-slate-950/90 p-3 space-y-2 shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => onToggleLike(modalPost)}
                  className="inline-flex items-center gap-1 text-xs font-bold transition-transform active:scale-125"
                  title="Like"
                >
                  <Heart className={`w-5 h-5 ${modalPost.likedByMe ? 'text-rose-500 fill-rose-500' : 'text-slate-200 hover:text-rose-400'}`} />
                  <span className={modalPost.likedByMe ? 'text-rose-400' : 'text-slate-200'}>{modalPost.likes_count || 0}</span>
                </button>
                <button
                  type="button"
                  onClick={() => modalCommentInputRef.current?.focus()}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-200 hover:text-cyan-400"
                  title="Comment"
                >
                  <MessageCircle className="w-5 h-5" />
                  <span>{modalComments.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleRepost(modalPost)}
                  className={`inline-flex items-center gap-1 text-xs font-semibold ${modalPost.repostedByMe ? 'text-emerald-400' : 'text-slate-200 hover:text-emerald-400'}`}
                  title="Repost"
                >
                  <Repeat2 className="w-5 h-5" />
                  {(modalPost.reposts_count || 0) > 0 && <span>{modalPost.reposts_count}</span>}
                </button>
                <button
                  type="button"
                  onClick={() => onSharePost(modalPost)}
                  className="text-slate-200 hover:text-cyan-400"
                  title="Share Link"
                >
                  <Share2 className="w-4 h-4" />
                </button>
                {(isModalVid || modalPost.audio) && (
                  <button
                    type="button"
                    onClick={() => onUseAudioFromPost(modalPost)}
                    className="px-2 py-1 rounded-lg bg-amber-500/20 border border-amber-400/45 text-amber-300 hover:bg-amber-400 hover:text-slate-950 text-[10px] font-black inline-flex items-center gap-1 transition-colors"
                    title="Use this video audio to make a video"
                  >
                    <Music className="w-3 h-3" /> Use Audio
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {(activeModalMedia?.downloadUrl || modalPost.downloadUrl) && (
                  <button
                    type="button"
                    disabled={downloadingOriginal}
                    onClick={async () => {
                      const dl = activeModalMedia?.downloadUrl || modalPost.downloadUrl;
                      if (!dl || downloadingOriginal) return;
                      setDownloadingOriginal(true);
                      try {
                        await downloadMediaFile(dl, modalPost.original_filename || `Pixligram_${modalPost.id}`, {
                          expectedSize: modalPost.size
                        });
                      } catch (err: any) {
                        onDownloadError?.(err?.message || 'Failed to download original file.');
                      } finally {
                        setDownloadingOriginal(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-300 hover:text-cyan-300 px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 disabled:opacity-50"
                    title={isMultiModal ? `Download Photo ${safeMediaIndex + 1}` : 'Download Original'}
                  >
                    <Download className={`w-3.5 h-3.5 ${downloadingOriginal ? 'animate-pulse text-cyan-400' : ''}`} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onToggleSave(modalPost)}
                  className={`p-1.5 rounded-lg border transition-all ${modalPost.savedByMe
                    ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-amber-300'
                    }`}
                  title={modalPost.savedByMe ? 'Saved' : 'Save Post'}
                >
                  <Bookmark className={`w-4 h-4 ${modalPost.savedByMe ? 'fill-amber-300' : ''}`} />
                </button>
              </div>
            </div>

            {modalReplyTarget && (
              <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-300">
                <span>Replying to <strong className="text-cyan-400">{modalReplyTarget.authorName}</strong></span>
                <button type="button" onClick={() => onSetModalReplyTarget(null)} className="text-slate-400 hover:text-white">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar text-sm">
              {['❤️', '🙌', '🔥', '👏', '😍', '🎉'].map(em => (
                <button
                  key={`m_em_${em}`}
                  type="button"
                  onClick={() => {
                    onSetModalCommentText(prev => `${prev}${em}`);
                    modalCommentInputRef.current?.focus();
                  }}
                  className="px-1.5 py-0.5 rounded-md hover:bg-slate-800 text-xs"
                >
                  {em}
                </button>
              ))}
            </div>

            <form
              onSubmit={e => onAddComment(modalPost.id, e, modalCommentText, modalReplyTarget?.commentId || null)}
              className="flex items-center gap-2"
            >
              <input
                ref={modalCommentInputRef}
                type="text"
                value={modalCommentText}
                onChange={e => onSetModalCommentText(e.target.value)}
                placeholder={`Add a comment as ${authorName || currentUser?.name || 'Guest'}...`}
                className="flex-1 px-3.5 py-1.5 rounded-full bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-500"
              />
              <button
                type="submit"
                disabled={!modalCommentText.trim() || Boolean(commentSubmitting[modalPost.id])}
                className="px-3.5 py-1.5 rounded-full bg-cyan-500 text-slate-950 font-bold text-xs disabled:opacity-40"
              >
                {commentSubmitting[modalPost.id] ? '...' : 'Post'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
