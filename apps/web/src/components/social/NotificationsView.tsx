import React from 'react';
import { ArrowLeft, Check, Heart, Phone, RefreshCw, Video } from 'lucide-react';
import { formatTimeAgo } from './socialConstants';
import { FusionIcon, PingIcon } from './SocialIcons';

interface NotificationsViewProps {
  notifications: any[];
  posts: any[];
  loadingNotifs: boolean;
  eventInviteRespondingId: string | null;
  fusionRespondingId: string | null;
  onBackToFeed: () => void;
  onRefresh: () => void;
  onOpenProfile: (profileKey: string, tab?: 'posts') => void;
  onRespondEventInvite: (eventId: string, action: 'accept' | 'decline') => void;
  onRespondFusion: (postId: string, action: 'accept' | 'decline') => void;
  onToggleFollow: (profileKey: string, actorName: string) => Promise<void> | void;
  onOpenChatWith: (profileKey: string) => void;
  onOpenPostInVybe: (postId: string) => void;
  onOpenLightboxPost: (post: any) => void;
  onOpenPostById?: (postId: string) => void;
  onStartCall?: (partner: { profileKey: string; displayName: string; username?: string; avatarUrl?: string | null }, callType: 'audio' | 'video') => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  posts,
  loadingNotifs,
  eventInviteRespondingId,
  fusionRespondingId,
  onBackToFeed,
  onRefresh,
  onOpenProfile,
  onRespondEventInvite,
  onRespondFusion,
  onToggleFollow,
  onOpenChatWith,
  onOpenPostInVybe,
  onOpenLightboxPost,
  onOpenPostById,
  onStartCall
}) => {
  const openNotificationPost = (n: any) => {
    if (n.postId) {
      if (onOpenPostById) {
        onOpenPostById(n.postId);
        return;
      }
      const found = posts.find(p => p.id === n.postId);
      if (found) {
        if (found.type === 'video') onOpenPostInVybe(found.id);
        else onOpenLightboxPost(found);
        return;
      }
    }
    if (n.actorKey) onOpenProfile(n.actorKey, 'posts');
  };
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-slate-900 border border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBackToFeed}
            className="md:hidden p-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 hover:text-white shrink-0"
            title="Back to Feed"
            aria-label="Back to Feed"
          >
            <ArrowLeft className="w-4 h-4 text-cyan-400" />
          </button>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Heart className="w-4 h-4 text-rose-400 fill-rose-400" /> Notifications
            </h3>
            <p className="text-xs text-slate-400 truncate">Followers, likes, comments, Fusion &amp; Events</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="p-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-400 hover:text-white transition-colors"
          title="Refresh Notifications"
        >
          <RefreshCw className={`w-4 h-4 ${loadingNotifs ? 'animate-spin text-rose-400' : ''}`} />
        </button>
      </div>

      {loadingNotifs && notifications.length === 0 ? (
        <div className="p-12 text-center text-slate-400 text-sm flex items-center justify-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin text-rose-400" /> Loading notifications...
        </div>
      ) : notifications.length === 0 ? (
        <div className="p-12 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-rose-500/20 to-fuchsia-500/20 border border-rose-500/30 flex items-center justify-center mx-auto text-rose-400">
            <Heart className="w-7 h-7" />
          </div>
          <h4 className="text-base font-bold text-white">All caught up!</h4>
          <p className="text-xs text-slate-400 max-w-xs mx-auto">
            When people follow you, like or comment on your posts and Vybe reels, view your Moments, or send Fusion/Event invites, activity appears here.
          </p>
        </div>
      ) : (
        <div className="rounded-3xl bg-slate-900/95 border border-slate-800 divide-y divide-slate-800/80 overflow-hidden">
          {notifications.map(n => (
            <div
              key={n.id}
              className={`p-3.5 sm:p-4 flex items-center justify-between gap-3 transition-colors ${n.unread ? 'bg-rose-950/20' : 'hover:bg-slate-800/40'
                }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => n.actorKey && onOpenProfile(n.actorKey, 'posts')}
                  className="relative w-11 h-11 rounded-full p-[2px] bg-gradient-to-tr from-rose-500 to-fuchsia-500 shrink-0"
                >
                  <div className="w-full h-full rounded-full overflow-hidden bg-slate-950 flex items-center justify-center text-xs font-black text-white uppercase">
                    {n.actorAvatar ? (
                      <img src={n.actorAvatar} alt={n.actorName} className="w-full h-full object-cover" />
                    ) : (
                      String(n.actorName || 'PX').slice(0, 2)
                    )}
                  </div>
                  {n.unread && (
                    <span className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-rose-500 border-2 border-slate-900" />
                  )}
                </button>

                <div className="min-w-0 text-xs sm:text-sm leading-snug">
                  <button
                    type="button"
                    onClick={() => n.actorKey && onOpenProfile(n.actorKey, 'posts')}
                    className="font-bold text-white hover:text-cyan-300 mr-1.5"
                  >
                    {n.actorName}
                  </button>
                  <span className="text-slate-300 break-words">{n.text}</span>
                  <span className="ml-2 text-[10px] text-slate-500 whitespace-nowrap">{formatTimeAgo(n.createdAt)}</span>
                </div>
              </div>

              <div className="shrink-0 flex items-center gap-2">
                {n.type === 'event_link_invite' && n.eventId ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={eventInviteRespondingId === n.eventId}
                      onClick={() => onRespondEventInvite(n.eventId, 'accept')}
                      className="px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-fuchsia-500 text-white font-black text-[11px] hover:brightness-110 disabled:opacity-50 inline-flex items-center gap-1"
                    >
                      <Check className="w-3 h-3" /> Accept &amp; Link
                    </button>
                    <button
                      type="button"
                      disabled={eventInviteRespondingId === n.eventId}
                      onClick={() => onRespondEventInvite(n.eventId, 'decline')}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-[11px] font-semibold disabled:opacity-50"
                    >
                      Decline
                    </button>
                  </div>
                ) : n.type === 'fusion_invite' && n.postId ? (
                  <div className="flex items-center gap-1.5">
                    {n.mediaThumb && (
                      <button
                        type="button"
                        onClick={() => openNotificationPost(n)}
                        className="w-9 h-9 rounded-lg overflow-hidden border border-slate-700 hover:scale-105 transition-transform shrink-0"
                        title="Preview Fusion Post"
                      >
                        <img src={n.mediaThumb} alt="" className="w-full h-full object-cover" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={fusionRespondingId === n.postId}
                      onClick={() => onRespondFusion(n.postId, 'accept')}
                      className="px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-fuchsia-500 text-slate-950 font-black text-[11px] hover:brightness-110 disabled:opacity-50 inline-flex items-center gap-1"
                    >
                      <FusionIcon className="w-3 h-3" /> Accept
                    </button>
                    <button
                      type="button"
                      disabled={fusionRespondingId === n.postId}
                      onClick={() => onRespondFusion(n.postId, 'decline')}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-[11px] font-semibold disabled:opacity-50"
                    >
                      Decline
                    </button>
                  </div>
                ) : n.type === 'missed_call' && n.actorKey ? (
                  <div className="flex items-center gap-1.5">
                    {onStartCall && (
                      <button
                        type="button"
                        onClick={() =>
                          onStartCall(
                            {
                              profileKey: n.actorKey,
                              displayName: n.actorName,
                              username: n.actorUsername,
                              avatarUrl: n.actorAvatar
                            },
                            n.callType === 'video' ? 'video' : 'audio'
                          )
                        }
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-extrabold text-[11px] inline-flex items-center gap-1 hover:brightness-110"
                      >
                        {n.callType === 'video' ? <Video className="w-3.5 h-3.5" /> : <Phone className="w-3.5 h-3.5" />}
                        Call Back
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenChatWith(n.actorKey)}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-800 text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-slate-700"
                    >
                      <PingIcon className="w-3 h-3 text-emerald-400" /> Message
                    </button>
                  </div>
                ) : n.type === 'follow' && n.actorKey ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await onToggleFollow(n.actorKey, n.actorName);
                      onRefresh();
                    }}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${n.isFollowingActor
                      ? 'bg-slate-800 border border-slate-700 text-emerald-300'
                      : 'bg-cyan-500 text-slate-950 hover:brightness-110'
                      }`}
                  >
                    {n.isFollowingActor ? 'Following' : 'Follow Back'}
                  </button>
                ) : n.type === 'ping' && n.actorKey ? (
                  <button
                    type="button"
                    onClick={() => onOpenChatWith(n.actorKey)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold inline-flex items-center gap-1 hover:bg-emerald-500/25"
                  >
                    <PingIcon className="w-3.5 h-3.5" /> Reply
                  </button>
                ) : n.mediaThumb ? (
                  <button
                    type="button"
                    onClick={() => openNotificationPost(n)}
                    className="w-11 h-11 rounded-xl overflow-hidden border border-slate-700/80 block hover:scale-105 transition-transform"
                  >
                    <img src={n.mediaThumb} alt="" className="w-full h-full object-cover" />
                  </button>
                ) : n.postId ? (
                  <button
                    type="button"
                    onClick={() => openNotificationPost(n)}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-bold"
                  >
                    View Post
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
