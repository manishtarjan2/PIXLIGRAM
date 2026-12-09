import React, { useState } from 'react';
import {
  Bookmark, Camera, Check, Copy, Download, Edit3, Heart, LogOut, Menu, Moon, QrCode,
  Search, Send, Share2, ShieldCheck, Sparkles, Sun, User, Volume2, VolumeX, Wallet, X
} from 'lucide-react';
import { formatTimeAgo } from './socialConstants';
import { PingIcon, VybeIcon } from './SocialIcons';

interface SocialSheetsModalProps {
  posts: any[];
  currentUser: any;
  isLoggedIn: boolean;
  myProfileKey: string;
  activeProfileKey: string | null;
  profileData: any;
  profilesList: any[];
  authorName: string;
  appTheme?: 'midnight' | 'light';
  notifUnread: number;
  totalUnread: number;
  vybeMuted: boolean;

  commentSheetPostId: string | null;
  sheetCommentText: string;
  replyTarget: { commentId: string; authorName: string } | null;
  commentSubmitting: Record<string, boolean>;
  onCloseCommentSheet: () => void;
  onSetSheetCommentText: React.Dispatch<React.SetStateAction<string>>;
  onSetReplyTarget: (t: { commentId: string; authorName: string } | null) => void;
  onDeleteComment: (postId: string, commentId: string) => void;
  onToggleCommentLike: (postId: string, commentId: string) => void;
  onAddComment: (postId: string, e: React.FormEvent, text: string, parentId: string | null) => void;

  followModalMode: 'followers' | 'following' | null;
  followModalSearch: string;
  onCloseFollowModal: () => void;
  onSetFollowModalSearch: (q: string) => void;
  onToggleFollow: (profileKey: string, displayName: string) => void;

  shareToDmPost: any;
  sendingSharePostId: string | null;
  sentShareKeys?: string[];
  onCloseShareToDm: () => void;
  onForwardPostToDm: (profileKey: string, displayName: string) => void;
  onCopyShareLink?: (post: any) => void;
  onSystemSharePost?: (post: any) => void;

  settingsOpen: boolean;
  onCloseSettings: () => void;
  onOpenNotifications: () => void;
  onOpenLikedPosts: () => void;
  onOpenSavedPosts: () => void;
  onOpenMessages: () => void;
  onOpenPeopleSearch: () => void;
  onEditProfile: () => void;
  onOpenProfileQr: () => void;
  onOpenCreatorWallet: () => void;
  onOpenScanner?: () => void;
  onToggleTheme?: (mode?: 'midnight' | 'light') => void;
  onToggleVybeMuted: () => void;
  onNavigateTab?: (tab: 'home' | 'customer' | 'photographer' | 'guest') => void;
  onLogout?: () => void;
  onOpenLogin?: () => void;

  profileQrModalOpen: boolean;
  onCloseProfileQrModal: () => void;

  likedPostsModalOpen: boolean;
  onCloseLikedPostsModal: () => void;
  onOpenPostInVybe: (postId: string) => void;
  onOpenLightboxPost: (post: any) => void;

  onOpenProfile: (profileKey: string, tab?: 'posts') => Promise<any> | void;
  onOpenChatWith: (profileKey: string) => void;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

export const SocialSheetsModal: React.FC<SocialSheetsModalProps> = ({
  posts,
  currentUser,
  isLoggedIn,
  myProfileKey,
  activeProfileKey,
  profileData,
  profilesList,
  authorName,
  appTheme,
  notifUnread,
  totalUnread,
  vybeMuted,
  commentSheetPostId,
  sheetCommentText,
  replyTarget,
  commentSubmitting,
  onCloseCommentSheet,
  onSetSheetCommentText,
  onSetReplyTarget,
  onDeleteComment,
  onToggleCommentLike,
  onAddComment,
  followModalMode,
  followModalSearch,
  onCloseFollowModal,
  onSetFollowModalSearch,
  onToggleFollow,
  shareToDmPost,
  sendingSharePostId,
  sentShareKeys = [],
  onCloseShareToDm,
  onForwardPostToDm,
  onCopyShareLink,
  onSystemSharePost,
  settingsOpen,
  onCloseSettings,
  onOpenNotifications,
  onOpenLikedPosts,
  onOpenSavedPosts,
  onOpenMessages,
  onOpenPeopleSearch,
  onEditProfile,
  onOpenProfileQr,
  onOpenCreatorWallet,
  onOpenScanner,
  onToggleTheme,
  onToggleVybeMuted,
  onNavigateTab,
  onLogout,
  onOpenLogin,
  profileQrModalOpen,
  onCloseProfileQrModal,
  likedPostsModalOpen,
  onCloseLikedPostsModal,
  onOpenPostInVybe,
  onOpenLightboxPost,
  onOpenProfile,
  onOpenChatWith,
  showToast
}) => {
  const [shareSearch, setShareSearch] = useState('');
  const sheetPost = commentSheetPostId ? posts.find(p => p.id === commentSheetPostId) : null;

  return (
    <>
      {sheetPost && (() => {
        const allComments: any[] = sheetPost.comments || [];
        const topComments = allComments.filter(c => !c.parent_id);
        const repliesByParent: Record<string, any[]> = {};
        for (const c of allComments) {
          if (c.parent_id) {
            if (!repliesByParent[c.parent_id]) repliesByParent[c.parent_id] = [];
            repliesByParent[c.parent_id].push(c);
          }
        }
        const renderCommentRow = (c: any, isReply = false) => {
          const canDelCmt =
            currentUser?.role === 'admin' ||
            Boolean(
              currentUser?.id &&
              ((c.author_key && c.author_key === currentUser.id) || (sheetPost.author_id && sheetPost.author_id === currentUser.id))
            );
          return (
            <div key={c.id} className={`flex items-start justify-between gap-2.5 ${isReply ? 'pl-8 pt-2' : ''}`}>
              <div className="flex items-start gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    if (c.author_key) {
                      onCloseCommentSheet();
                      onOpenProfile(c.author_key, 'posts');
                    }
                  }}
                  className="w-8 h-8 rounded-full overflow-hidden bg-slate-800 shrink-0 flex items-center justify-center text-[10px] font-bold text-white uppercase"
                >
                  {c.author_avatar ? <img src={c.author_avatar} alt={c.author_name} className="w-full h-full object-cover" /> : String(c.author_name || 'G').slice(0, 2)}
                </button>
                <div className="min-w-0 space-y-1">
                  <div className="text-xs text-slate-200 leading-relaxed break-words">
                    <button
                      type="button"
                      onClick={() => {
                        if (c.author_key) {
                          onCloseCommentSheet();
                          onOpenProfile(c.author_key, 'posts');
                        }
                      }}
                      className="font-bold text-white mr-1.5 hover:underline"
                    >
                      {c.author_name}
                    </button>
                    <span>{c.body}</span>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-slate-400">
                    <span>{formatTimeAgo(c.created_at)}</span>
                    {(c.likes_count || 0) > 0 && (
                      <span className="font-semibold text-slate-300">{c.likes_count} {c.likes_count === 1 ? 'like' : 'likes'}</span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onSetReplyTarget({ commentId: isReply && c.parent_id ? c.parent_id : c.id, authorName: c.author_name });
                        onSetSheetCommentText(`@${c.author_name} `);
                      }}
                      className="font-bold hover:text-white"
                    >
                      Reply
                    </button>
                    {canDelCmt && (
                      <button
                        type="button"
                        onClick={() => onDeleteComment(sheetPost.id, c.id)}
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
                onClick={() => onToggleCommentLike(sheetPost.id, c.id)}
                className="p-1.5 text-slate-400 hover:text-rose-400 shrink-0"
                title="Like comment"
              >
                <Heart className={`w-3.5 h-3.5 ${c.likedByMe ? 'fill-rose-500 text-rose-500' : ''}`} />
              </button>
            </div>
          );
        };

        return (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4">
            <div className="w-full sm:max-w-lg bg-slate-900 border border-slate-800 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[85vh] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                <span className="w-6" />
                <h3 className="text-sm font-extrabold text-white">Comments ({allComments.length})</h3>
                <button
                  type="button"
                  onClick={onCloseCommentSheet}
                  className="p-1.5 rounded-full bg-slate-800 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {sheetPost.caption && (
                  <div className="pb-3 border-b border-slate-800/80 flex items-start gap-2.5 text-xs">
                    <div className="w-8 h-8 rounded-full overflow-hidden bg-slate-800 shrink-0 flex items-center justify-center text-[10px] font-bold text-white uppercase">
                      {sheetPost.author_avatar ? <img src={sheetPost.author_avatar} alt={sheetPost.author_name} className="w-full h-full object-cover" /> : String(sheetPost.author_name || 'PX').slice(0, 2)}
                    </div>
                    <div className="text-slate-200 leading-relaxed">
                      <span className="font-bold text-white mr-1.5">{sheetPost.author_name}</span>
                      <span>{sheetPost.caption}</span>
                    </div>
                  </div>
                )}

                {allComments.length === 0 ? (
                  <div className="py-10 text-center space-y-1">
                    <div className="text-sm font-bold text-white">No comments yet</div>
                    <p className="text-xs text-slate-400">Start the conversation below.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {topComments.map(c => (
                      <div key={c.id}>
                        {renderCommentRow(c, false)}
                        {(repliesByParent[c.id] || []).map(rep => renderCommentRow(rep, true))}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t border-slate-800 bg-slate-950/90 p-3 space-y-2">
                {replyTarget && (
                  <div className="flex items-center justify-between px-3 py-1 rounded-xl bg-slate-900 border border-slate-800 text-[11px] text-slate-300">
                    <span>Replying to <strong className="text-cyan-400">{replyTarget.authorName}</strong></span>
                    <button type="button" onClick={() => onSetReplyTarget(null)} className="text-slate-400 hover:text-white">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar text-sm">
                  {['❤️', '🙌', '🔥', '👏', '😍', '🎉'].map(em => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => onSetSheetCommentText(prev => `${prev}${em}`)}
                      className="px-2 py-0.5 rounded-lg hover:bg-slate-800"
                    >
                      {em}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={e => onAddComment(sheetPost.id, e, sheetCommentText, replyTarget?.commentId || null)}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={sheetCommentText}
                    onChange={e => onSetSheetCommentText(e.target.value)}
                    placeholder={`Add a comment as ${authorName || currentUser?.name || 'Guest'}...`}
                    className="flex-1 px-4 py-2 rounded-full bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                  <button
                    type="submit"
                    disabled={!sheetCommentText.trim() || Boolean(commentSubmitting[sheetPost.id])}
                    className="px-4 py-2 rounded-full bg-cyan-500 text-slate-950 font-bold text-xs disabled:opacity-40"
                  >
                    {commentSubmitting[sheetPost.id] ? '...' : 'Post'}
                  </button>
                </form>
              </div>
            </div>
          </div>
        );
      })()}

      {followModalMode && profileData && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4">
          <div className="w-full sm:max-w-md bg-slate-900 border border-slate-800 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[80vh] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <span className="w-6" />
              <h3 className="text-sm font-extrabold text-white capitalize">{followModalMode}</h3>
              <button
                type="button"
                onClick={onCloseFollowModal}
                className="p-1.5 rounded-full bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 border-b border-slate-800/80">
              <input
                type="text"
                value={followModalSearch}
                onChange={e => onSetFollowModalSearch(e.target.value)}
                placeholder="Search..."
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {(() => {
                const list = (followModalMode === 'followers' ? profileData.followers : profileData.following) || [];
                const filtered = list.filter((p: any) =>
                  !followModalSearch.trim() ||
                  (p.displayName || '').toLowerCase().includes(followModalSearch.trim().toLowerCase()) ||
                  (p.username || '').toLowerCase().includes(followModalSearch.trim().toLowerCase())
                );
                if (filtered.length === 0) {
                  return <div className="py-10 text-center text-xs text-slate-400">No {followModalMode} found.</div>;
                }
                return filtered.map((person: any) => (
                  <div key={person.profileKey} className="p-2.5 rounded-2xl bg-slate-950/60 border border-slate-800/80 flex items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onCloseFollowModal();
                        onOpenProfile(person.profileKey, 'posts');
                      }}
                      className="flex items-center gap-2.5 min-w-0 text-left"
                    >
                      <div className="w-10 h-10 rounded-full overflow-hidden bg-slate-800 flex items-center justify-center text-xs font-bold text-white uppercase shrink-0">
                        {person.avatarUrl ? <img src={person.avatarUrl} alt={person.displayName} className="w-full h-full object-cover" /> : String(person.displayName || 'PX').slice(0, 2)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{person.displayName}</div>
                        <div className="text-[11px] text-slate-400 truncate">{person.username}</div>
                      </div>
                    </button>
                    {!person.isOwnProfile && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleFollow(person.profileKey, person.displayName)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold ${person.isFollowing ? 'bg-slate-800 border border-slate-700 text-emerald-300' : 'bg-cyan-500 text-slate-950'
                            }`}
                        >
                          {person.isFollowing ? 'Following' : 'Follow'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onCloseFollowModal();
                            onOpenChatWith(person.profileKey);
                          }}
                          className="p-1.5 rounded-xl bg-slate-900 border border-slate-700 text-emerald-400"
                          title="Ping"
                        >
                          <PingIcon className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ));
              })()}
            </div>
          </div>
        </div>
      )}

      {shareToDmPost && (() => {
        const cleanQuery = shareSearch.trim().toLowerCase();
        const friendCandidates = profilesList
          .filter(p => !p.isOwnProfile)
          .filter(p => {
            if (!cleanQuery) return true;
            return (
              String(p.displayName || '').toLowerCase().includes(cleanQuery) ||
              String(p.username || '').toLowerCase().includes(cleanQuery)
            );
          })
          .sort((a, b) => Number(Boolean(b.isFollowing)) - Number(Boolean(a.isFollowing)));

        return (
          <div
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
            onClick={() => { setShareSearch(''); onCloseShareToDm(); }}
          >
            <div
              onClick={e => e.stopPropagation()}
              className="w-full sm:max-w-md bg-slate-900 border border-slate-800 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[82vh] overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                <span className="w-6" />
                <h3 className="text-sm font-extrabold text-white flex items-center gap-1.5">
                  <Send className="w-4 h-4 text-cyan-400" />
                  {shareToDmPost.type === 'video' ? 'Share Reel to Friends' : 'Share to Friends'}
                </h3>
                <button
                  type="button"
                  onClick={() => { setShareSearch(''); onCloseShareToDm(); }}
                  className="p-1.5 rounded-full bg-slate-800 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-3 pt-3 pb-2 border-b border-slate-800/80 space-y-2.5">
                <div className="flex items-center gap-2.5 p-2 rounded-2xl bg-slate-950/70 border border-slate-800/80">
                  <div className="w-10 h-12 rounded-xl overflow-hidden bg-slate-800 shrink-0">
                    {(shareToDmPost.thumbnailUrl || shareToDmPost.previewUrl) && (
                      <img
                        src={shareToDmPost.thumbnailUrl || shareToDmPost.previewUrl}
                        alt={shareToDmPost.author_name}
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-white truncate">{shareToDmPost.author_name}</div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {shareToDmPost.caption || (shareToDmPost.type === 'video' ? 'Vybe Reel' : 'Pixligram Post')}
                    </div>
                  </div>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={shareSearch}
                    onChange={e => setShareSearch(e.target.value)}
                    placeholder="Search friends by name or @username..."
                    className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {friendCandidates.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">No matching friends found.</div>
                ) : (
                  friendCandidates.map(p => {
                    const isSent = sentShareKeys.includes(p.profileKey);
                    const isSending = sendingSharePostId === p.profileKey;
                    return (
                      <div key={`share_dm_${p.profileKey}`} className="p-2.5 rounded-2xl bg-slate-950/60 border border-slate-800/80 flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-10 h-10 rounded-full overflow-hidden bg-slate-800 flex items-center justify-center text-xs font-bold text-white uppercase shrink-0">
                            {p.avatarUrl ? <img src={p.avatarUrl} alt={p.displayName} className="w-full h-full object-cover" /> : String(p.displayName || 'PX').slice(0, 2)}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                              <span className="truncate">{p.displayName}</span>
                              {p.isFollowing && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[9px] font-bold">Friend</span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">{p.username}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isSending || isSent}
                          onClick={() => onForwardPostToDm(p.profileKey, p.displayName)}
                          className={`px-4 py-1.5 rounded-xl font-bold text-xs shrink-0 inline-flex items-center gap-1.5 transition-all ${isSent
                            ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300'
                            : 'bg-gradient-to-r from-fuchsia-500 to-cyan-500 text-white hover:brightness-110 disabled:opacity-60'
                            }`}
                        >
                          {isSent ? (
                            <><Check className="w-3.5 h-3.5" /> Sent</>
                          ) : isSending ? (
                            'Sending...'
                          ) : (
                            <><Send className="w-3 h-3" /> Send</>
                          )}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="p-3 border-t border-slate-800 bg-slate-950/80 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => onCopyShareLink?.(shareToDmPost)}
                  className="py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] font-bold text-slate-200 flex items-center justify-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5 text-cyan-400" /> Copy Link
                </button>
                <button
                  type="button"
                  onClick={() => onSystemSharePost?.(shareToDmPost)}
                  className="py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] font-bold text-slate-200 flex items-center justify-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5 text-fuchsia-400" /> Share Via
                </button>
                <a
                  href={shareToDmPost.downloadUrl}
                  download
                  className="py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] font-bold text-slate-200 flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-amber-400" /> Download
                </a>
              </div>
            </div>
          </div>
        );
      })()}

      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          onClick={onCloseSettings}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full sm:max-w-md bg-slate-900 border border-slate-800 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[85vh] flex flex-col"
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/70">
              <div className="flex items-center gap-2.5">
                <Menu className="w-4 h-4 text-cyan-400" />
                <div>
                  <h3 className="text-sm font-extrabold text-white">Settings &amp; Activity</h3>
                  {isLoggedIn ? (
                    <p className="text-[10px] text-slate-400 flex items-center gap-1.5 flex-wrap">
                      <span>{authorName || currentUser?.name || 'Pixligram Member'} {currentUser?.role ? `• ${currentUser.role}` : ''}</span>
                      {(() => {
                        const ownUsername =
                          (profileData?.isOwnProfile && profileData?.username) ||
                          profilesList.find(p => p.isOwnProfile)?.username ||
                          posts.find(p => p.profileKey === myProfileKey)?.author_username ||
                          `@${String(authorName || currentUser?.name || 'member').trim().toLowerCase().replace(/[^a-z0-9._]+/g, '_').replace(/^[_+.]+|[_+.]+$/g, '').slice(0, 24) || 'member'}`;
                        return (
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(ownUsername);
                              showToast(`Copied ${ownUsername}`);
                            }}
                            className="px-1.5 py-0.2 rounded bg-slate-800 text-cyan-300 font-mono hover:bg-slate-700"
                            title="Click to copy your unique @username"
                          >
                            {ownUsername} 📋
                          </button>
                        );
                      })()}
                    </p>
                  ) : (
                    <p className="text-[10px] text-slate-400 flex items-center gap-1.5">
                      <span>Guest Visitor • Not signed in</span>
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseSettings}
                className="p-1.5 rounded-full bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto dark-scroll">
              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-1">Your Activity</div>
                <button
                  type="button"
                  onClick={() => {
                    onCloseSettings();
                    onOpenNotifications();
                  }}
                  className="w-full p-3 rounded-2xl bg-slate-950/70 hover:bg-slate-800/80 border border-slate-800/80 flex items-center justify-between text-left transition-colors"
                >
                  <span className="flex items-center gap-3 text-xs font-bold text-slate-200">
                    <Heart className="w-4 h-4 text-rose-400" /> Notifications &amp; Activity
                  </span>
                  {notifUnread > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black">{notifUnread}</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onCloseSettings();
                    onOpenLikedPosts();
                  }}
                  className="w-full p-3 rounded-2xl bg-slate-950/70 hover:bg-slate-800/80 border border-slate-800/80 flex items-center justify-between text-left transition-colors"
                >
                  <span className="flex items-center gap-3 text-xs font-bold text-slate-200">
                    <Sparkles className="w-4 h-4 text-amber-400" /> Liked Posts &amp; Vybe
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">{posts.filter(p => p.likedByMe).length}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onCloseSettings();
                    onOpenSavedPosts();
                  }}
                  className="w-full p-3 rounded-2xl bg-slate-950/70 hover:bg-slate-800/80 border border-slate-800/80 flex items-center justify-between text-left transition-colors"
                >
                  <span className="flex items-center gap-3 text-xs font-bold text-slate-200">
                    <Bookmark className="w-4 h-4 text-amber-300" /> Saved Posts &amp; Vybe
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">{posts.filter(p => p.savedByMe).length}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onCloseSettings();
                    onOpenMessages();
                  }}
                  className="w-full p-3 rounded-2xl bg-slate-950/70 hover:bg-slate-800/80 border border-slate-800/80 flex items-center justify-between text-left transition-colors"
                >
                  <span className="flex items-center gap-3 text-xs font-bold text-slate-200">
                    <PingIcon className="w-4 h-4 text-emerald-400" /> Direct Pings
                  </span>
                  {totalUnread > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 text-[10px] font-black">{totalUnread}</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onCloseSettings();
                    onOpenPeopleSearch();
                  }}
                  className="w-full p-3 rounded-2xl bg-slate-950/70 hover:bg-slate-800/80 border border-slate-800/80 flex items-center justify-between text-left transition-colors"
                >
                  <span className="flex items-center gap-3 text-xs font-bold text-slate-200">
                    <Search className="w-4 h-4 text-purple-400" /> Search People &amp; Creators
                  </span>
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-1">Profile, QR &amp; Preferences</div>
                <button
                  type="button"
                  onClick={() => {
                    onCloseSettings();
                    onEditProfile();
                  }}
                  className="w-full p-3 rounded-2xl bg-slate-950/70 hover:bg-slate-800/80 border border-slate-800/80 flex items-center justify-between text-left transition-colors"
                >
                  <span className="flex items-center gap-3 text-xs font-bold text-slate-200">
                    <Edit3 className="w-4 h-4 text-cyan-400" /> Edit Profile &amp; Bio
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onCloseSettings();
                    onOpenProfileQr();
                  }}
                  className="w-full p-3 rounded-2xl bg-slate-950/70 hover:bg-slate-800/80 border border-slate-800/80 flex items-center justify-between text-left transition-colors"
                >
                  <span className="flex items-center gap-3 text-xs font-bold text-slate-200">
                    <QrCode className="w-4 h-4 text-fuchsia-400" /> My Pixligram QR Code
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onCloseSettings();
                    onOpenCreatorWallet();
                  }}
                  className="w-full p-3 rounded-2xl bg-gradient-to-r from-emerald-950/40 to-cyan-950/40 hover:brightness-110 border border-emerald-500/40 flex items-center justify-between text-left transition-all"
                >
                  <span className="flex items-center gap-3 text-xs font-bold text-emerald-300">
                    <Wallet className="w-4 h-4 text-emerald-400" /> FC Creator Wallet &amp; Earnings
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">Earn ₹</span>
                </button>

                {onOpenScanner && (
                  <button
                    type="button"
                    onClick={() => {
                      onCloseSettings();
                      onOpenScanner();
                    }}
                    className="w-full p-3 rounded-2xl bg-slate-950/70 hover:bg-slate-800/80 border border-slate-800/80 flex items-center justify-between text-left transition-colors"
                  >
                    <span className="flex items-center gap-3 text-xs font-bold text-slate-200">
                      <Camera className="w-4 h-4 text-emerald-400" /> Scan QR / Event ID
                    </span>
                  </button>
                )}

                {onToggleTheme && (
                  <div className="w-full p-3 rounded-2xl bg-slate-950/70 border border-slate-800/80 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-3 text-xs font-bold text-slate-200">
                      {appTheme === 'light' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-cyan-400" />}
                      Mode
                    </span>
                    <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-900 border border-slate-800">
                      <button
                        type="button"
                        onClick={() => onToggleTheme('midnight')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all ${appTheme === 'midnight'
                          ? 'bg-slate-800 text-cyan-300 shadow-sm'
                          : 'text-slate-400 hover:text-slate-200'
                          }`}
                      >
                        <Moon className="w-3 h-3" /> Midnight
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleTheme('light')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all ${appTheme === 'light'
                          ? 'bg-amber-400 text-slate-950 shadow-sm'
                          : 'text-slate-400 hover:text-slate-200'
                          }`}
                      >
                        <Sun className="w-3 h-3" /> Light
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={onToggleVybeMuted}
                  className="w-full p-3 rounded-2xl bg-slate-950/70 hover:bg-slate-800/80 border border-slate-800/80 flex items-center justify-between text-left transition-colors"
                >
                  <span className="flex items-center gap-3 text-xs font-bold text-slate-200">
                    {vybeMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
                    Vybe Reels Sound
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${vybeMuted ? 'bg-slate-800 text-slate-400' : 'bg-emerald-500/20 text-emerald-300'}`}>
                    {vybeMuted ? 'Muted' : 'Sound On'}
                  </span>
                </button>
              </div>

              <div className="rounded-2xl overflow-hidden bg-white p-2 border border-slate-800 shadow-inner">
                <img src="/pixligram-logo.jpg" alt="PIXLIGRAM" className="w-full h-24 object-contain" />
              </div>

              <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-1 pt-1">Connected Account &amp; Portals</div>
                {onNavigateTab && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onCloseSettings();
                        onNavigateTab(currentUser?.role === 'photographer' ? 'photographer' : 'customer');
                      }}
                      className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-cyan-500/40 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-purple-400" />
                      {currentUser?.role === 'photographer' ? 'Studio Portal' : 'Event Gallery'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onCloseSettings();
                        onNavigateTab('guest');
                      }}
                      className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-emerald-500/40 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5"
                    >
                      <QrCode className="w-3.5 h-3.5 text-emerald-400" /> Guest Access
                    </button>
                  </div>
                )}
                {currentUser && onLogout ? (
                  <button
                    type="button"
                    onClick={() => {
                      onCloseSettings();
                      onLogout();
                    }}
                    className="w-full py-2.5 rounded-2xl bg-rose-950/50 hover:bg-rose-900/60 border border-rose-800/60 text-rose-300 font-bold text-xs flex items-center justify-center gap-2 mt-2"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Log Out ({currentUser.name})
                  </button>
                ) : !currentUser && onOpenLogin ? (
                  <button
                    type="button"
                    onClick={() => {
                      onCloseSettings();
                      onOpenLogin();
                    }}
                    className="w-full py-2.5 rounded-2xl bg-cyan-500 hover:brightness-110 text-slate-950 font-black text-xs flex items-center justify-center gap-2 mt-2 shadow-lg shadow-cyan-500/20"
                  >
                    <User className="w-3.5 h-3.5" /> Sign In / Create Account
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      )}

      {profileQrModalOpen && (() => {
        const qrProfileKey = (activeProfileKey && profileData?.profileKey) || myProfileKey;
        const qrDisplayName = (activeProfileKey && profileData?.displayName) || authorName || currentUser?.name || 'Pixligram Member';
        const qrUsername =
          (activeProfileKey && profileData?.username) ||
          profileData?.username ||
          `@${String(authorName || currentUser?.name || 'member').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 18)}`;
        const shareLink = `${window.location.origin}/?tab=feed&profile=${encodeURIComponent(qrProfileKey)}`;
        const qrSrc = `/api/v1/social/qr?text=${encodeURIComponent(shareLink)}`;
        return (
          <div
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
            onClick={onCloseProfileQrModal}
          >
            <div
              onClick={e => e.stopPropagation()}
              className="w-full max-w-xs bg-slate-900 border border-slate-800 rounded-3xl p-6 text-center space-y-4 shadow-2xl"
            >
              <div className="rounded-xl overflow-hidden bg-white px-3 py-1.5 mx-auto w-44 shadow-sm">
                <img src="/pixligram-logo.jpg" alt="PIXLIGRAM" className="w-full h-14 object-contain" />
              </div>
              <div className="bg-white p-3 rounded-2xl mx-auto w-52 h-52 flex items-center justify-center shadow-lg">
                <img src={qrSrc} alt="Pixligram Profile QR" className="w-full h-full object-contain" />
              </div>
              <div>
                <div className="text-sm font-extrabold text-white">{qrDisplayName}</div>
                <div className="text-xs font-mono text-cyan-400">
                  {qrUsername}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(shareLink);
                    showToast('Profile link copied!');
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs hover:brightness-110"
                >
                  Copy Link
                </button>
                <button
                  type="button"
                  onClick={onCloseProfileQrModal}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold hover:text-white"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {likedPostsModalOpen && (() => {
        const likedList = posts.filter(p => p.likedByMe);
        return (
          <div
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
            onClick={onCloseLikedPostsModal}
          >
            <div
              onClick={e => e.stopPropagation()}
              className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
            >
              <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                  <Heart className="w-4 h-4 text-rose-500 fill-rose-500" /> Liked Posts ({likedList.length})
                </h3>
                <button
                  type="button"
                  onClick={onCloseLikedPostsModal}
                  className="p-1.5 rounded-full bg-slate-800 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-3 overflow-y-auto dark-scroll">
                {likedList.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-400">
                    Double-tap or click ❤️ on posts and Vybe reels to save them here.
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5">
                    {likedList.map(p => (
                      <button
                        key={`liked_${p.id}`}
                        type="button"
                        onClick={() => {
                          onCloseLikedPostsModal();
                          if (p.type === 'video') onOpenPostInVybe(p.id);
                          else onOpenLightboxPost(p);
                        }}
                        className="relative aspect-square rounded-xl overflow-hidden bg-slate-950 border border-slate-800 group"
                      >
                        {(p.thumbnailUrl || p.previewUrl) ? (
                          <img src={p.thumbnailUrl || p.previewUrl} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-500"><Camera className="w-5 h-5" /></div>
                        )}
                        {p.type === 'video' && (
                          <span className="absolute top-1.5 right-1.5 p-1 rounded bg-black/75 text-white">
                            <VybeIcon className="w-3 h-3" />
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
};
