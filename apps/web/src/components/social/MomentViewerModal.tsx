import React from 'react';
import { Heart, Send, Trash2, X } from 'lucide-react';
import { formatTimeAgo, getStoryLookCss } from './socialConstants';
import { StoryOverlayLayer } from './VisualOverlays';

interface MomentViewerModalProps {
  activeMomentGroup: any;
  activeMomentItem: any;
  momentViewerItemIndex: number;
  momentProgress: number;
  profilesList: any[];
  momentReplyText: string;
  sendingMomentReply: boolean;
  onClose: () => void;
  onOpenProfile: (profileKey: string, tab?: 'posts') => void;
  onSearchMention: (username: string) => void;
  onDeleteActiveMoment: (item: any) => void;
  onPrevMoment: () => void;
  onNextMoment: () => void;
  onAddMoment: () => void;
  onChangeReplyText: (text: string) => void;
  onSendMomentReply: (e: React.FormEvent, quickEmoji?: string) => void;
}

export const MomentViewerModal: React.FC<MomentViewerModalProps> = ({
  activeMomentGroup,
  activeMomentItem,
  momentViewerItemIndex,
  momentProgress,
  profilesList,
  momentReplyText,
  sendingMomentReply,
  onClose,
  onOpenProfile,
  onSearchMention,
  onDeleteActiveMoment,
  onPrevMoment,
  onNextMoment,
  onAddMoment,
  onChangeReplyText,
  onSendMomentReply
}) => {
  if (!activeMomentGroup || !activeMomentItem) return null;

  return (
    <div data-keep-dark="true" className="fixed inset-0 z-50 bg-black/95 backdrop-blur-xl flex items-center justify-center sm:p-4">
      <div className="relative w-full h-full sm:h-[88vh] sm:max-w-md bg-slate-950 sm:rounded-3xl overflow-hidden flex flex-col border border-slate-800 shadow-2xl">
        <div className="absolute top-0 inset-x-0 z-30 p-3 space-y-2.5 bg-gradient-to-b from-black/80 via-black/40 to-transparent">
          <div className="flex items-center gap-1">
            {(activeMomentGroup.items || []).map((it: any, i: number) => (
              <div key={it.id} className="h-1 flex-1 rounded-full bg-white/25 overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-75"
                  style={{
                    width:
                      i < momentViewerItemIndex
                        ? '100%'
                        : i === momentViewerItemIndex
                          ? `${activeMomentItem.type === 'video' ? 100 : momentProgress}%`
                          : '0%'
                  }}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenProfile(activeMomentItem.profileKey, 'posts');
              }}
              className="flex items-center gap-2.5 min-w-0 text-left"
            >
              <div className="w-8 h-8 rounded-full overflow-hidden bg-slate-800 border border-white/30 shrink-0 flex items-center justify-center text-xs font-bold text-white uppercase">
                {activeMomentGroup.author_avatar ? (
                  <img src={activeMomentGroup.author_avatar} alt={activeMomentItem.author_name} className="w-full h-full object-cover" />
                ) : (
                  String(activeMomentItem.author_name || 'PX').slice(0, 2)
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">{activeMomentItem.author_name}</div>
                <div className="text-[10px] text-white/75">{formatTimeAgo(activeMomentItem.created_at)}</div>
              </div>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              {activeMomentItem.isOwn && (
                <button
                  type="button"
                  onClick={() => onDeleteActiveMoment(activeMomentItem)}
                  className="p-2 rounded-full bg-black/50 text-white hover:text-rose-400"
                  title="Delete Moment"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-full bg-black/50 text-white hover:bg-black/80"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="relative flex-1 bg-black flex items-center justify-center overflow-hidden">
          {activeMomentItem.type === 'video' ? (
            <video
              key={activeMomentItem.id}
              src={activeMomentItem.streamUrl}
              poster={activeMomentItem.previewUrl || activeMomentItem.thumbnailUrl || undefined}
              autoPlay
              playsInline
              controls
              onEnded={onNextMoment}
              style={{ filter: getStoryLookCss(activeMomentItem.storyMeta?.look) }}
              className="w-full h-full object-contain"
            />
          ) : (
            <img
              key={activeMomentItem.id}
              src={activeMomentItem.previewUrl || activeMomentItem.thumbnailUrl}
              alt={activeMomentItem.caption || activeMomentItem.author_name}
              style={{ filter: getStoryLookCss(activeMomentItem.storyMeta?.look) }}
              className="w-full h-full object-contain"
            />
          )}

          <StoryOverlayLayer
            meta={activeMomentItem.storyMeta}
            onSelectMention={mt => {
              const found =
                mt.profileKey ||
                profilesList.find(
                  p => String(p.username || '').toLowerCase() === mt.username.toLowerCase()
                )?.profileKey;
              if (found) {
                onClose();
                onOpenProfile(found, 'posts');
              } else {
                onClose();
                onSearchMention(mt.username);
              }
            }}
          />

          {activeMomentItem.caption && (
            <div className="absolute bottom-3 inset-x-4 z-30 px-3.5 py-2 rounded-2xl bg-black/65 backdrop-blur-md text-xs text-white text-center pointer-events-none">
              {activeMomentItem.caption}
            </div>
          )}

          {activeMomentItem.type !== 'video' && (
            <>
              <button
                type="button"
                onClick={onPrevMoment}
                aria-label="Previous Moment"
                className="absolute inset-y-16 left-0 w-1/3 z-20"
              />
              <button
                type="button"
                onClick={onNextMoment}
                aria-label="Next Moment"
                className="absolute inset-y-16 right-0 w-2/3 z-20"
              />
            </>
          )}
        </div>

        <div className="p-3 bg-slate-950 border-t border-slate-800">
          {activeMomentItem.isOwn ? (
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-semibold">
                👁️ {activeMomentItem.viewsCount || 0} {activeMomentItem.viewsCount === 1 ? 'view' : 'views'}
              </span>
              <button
                type="button"
                onClick={onAddMoment}
                className="px-3.5 py-1.5 rounded-full bg-cyan-500 text-slate-950 font-bold text-xs"
              >
                + Add Moment
              </button>
            </div>
          ) : (
            <form onSubmit={e => onSendMomentReply(e)} className="flex items-center gap-2">
              <input
                type="text"
                value={momentReplyText}
                onChange={e => onChangeReplyText(e.target.value)}
                placeholder={`Reply to ${activeMomentItem.author_name}...`}
                className="flex-1 px-4 py-2 rounded-full bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-fuchsia-500"
              />
              <button
                type="button"
                disabled={sendingMomentReply}
                onClick={e => onSendMomentReply(e as any, '❤️')}
                className="p-2 rounded-full bg-slate-900 border border-slate-700 text-rose-500 hover:scale-110 transition-transform"
                title="Send Heart"
              >
                <Heart className="w-4 h-4 fill-rose-500" />
              </button>
              <button
                type="submit"
                disabled={!momentReplyText.trim() || sendingMomentReply}
                className="p-2 rounded-full bg-cyan-500 text-slate-950 disabled:opacity-40"
                title="Send Reply"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
