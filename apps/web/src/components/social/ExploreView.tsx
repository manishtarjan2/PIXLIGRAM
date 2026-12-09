import React from 'react';
import { ArrowLeft, Camera, Heart, Layers, RefreshCw, Search, Shirt, UserCheck, UserPlus, X } from 'lucide-react';
import { PingIcon, VybeIcon } from './SocialIcons';

interface ExploreViewProps {
  peopleSearch: string;
  exploreFilter: 'all' | 'vybe' | 'fitcheck' | 'creators';
  profilesList: any[];
  posts: any[];
  loadingProfiles: boolean;
  onBackToFeed: () => void;
  onChangeSearch: (q: string) => void;
  onChangeExploreFilter: (filter: 'all' | 'vybe' | 'fitcheck' | 'creators') => void;
  onOpenProfile: (profileKey: string, tab?: 'posts') => void;
  onToggleFollow: (profileKey: string, displayName: string) => void;
  onOpenChatWith: (profileKey: string) => void;
  onOpenPostInVybe: (postId: string) => void;
  onOpenPostModal: (post: any, index?: number, collageView?: boolean) => void;
}

export const ExploreView: React.FC<ExploreViewProps> = ({
  peopleSearch,
  exploreFilter,
  profilesList,
  posts,
  loadingProfiles,
  onBackToFeed,
  onChangeSearch,
  onChangeExploreFilter,
  onOpenProfile,
  onToggleFollow,
  onOpenChatWith,
  onOpenPostInVybe,
  onOpenPostModal
}) => {
  const q = peopleSearch.trim().toLowerCase();
  const qNoAt = q.replace(/^@+/, '');
  const isAccountIdSearch = Boolean(q) && !q.startsWith('#');
  const matchedProfiles = profilesList.filter(pr => {
    if (!q) return true;
    return (
      (pr.displayName || '').toLowerCase().includes(qNoAt) ||
      (pr.username || '').toLowerCase().includes(qNoAt) ||
      (pr.profileKey || '').toLowerCase().includes(qNoAt) ||
      (pr.location || '').toLowerCase().includes(qNoAt) ||
      (pr.bio || '').toLowerCase().includes(qNoAt)
    );
  });
  const explorePosts = posts.filter(p => {
    if (exploreFilter === 'vybe' && p.type !== 'video') return false;
    if (exploreFilter === 'fitcheck' && !p.fitCheck?.isFitCheck) return false;
    if (!q) return true;
    return (
      (p.author_name || '').toLowerCase().includes(qNoAt) ||
      (p.author_username || '').toLowerCase().includes(qNoAt) ||
      (p.caption || '').toLowerCase().includes(q) ||
      (p.location || '').toLowerCase().includes(q) ||
      (p.event_tag || '').toLowerCase().includes(q) ||
      (p.fitCheck?.outfitTitle || '').toLowerCase().includes(q) ||
      (p.fitCheck?.brands || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-3">
      <div className="sticky top-0 md:static z-20 -mx-2.5 sm:mx-0 px-2.5 sm:px-0 pt-1 pb-2 bg-slate-950/95 md:bg-transparent backdrop-blur-md space-y-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBackToFeed}
            className="md:hidden p-2 rounded-full bg-slate-900 border border-slate-800 text-slate-200 hover:text-white shrink-0"
            title="Back to Feed"
            aria-label="Back to Feed"
          >
            <ArrowLeft className="w-4 h-4 text-cyan-400" />
          </button>
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={peopleSearch}
              onChange={e => onChangeSearch(e.target.value)}
              placeholder="Search @username, name, ID, #tags..."
              className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-slate-900 border border-slate-800 text-xs sm:text-sm text-white placeholder-slate-400 focus:outline-none focus:border-purple-500 shadow-sm"
            />
            {peopleSearch && (
              <button
                type="button"
                onClick={() => onChangeSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {!isAccountIdSearch && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar text-[11px]">
            {([
              { id: 'all', label: 'Explore All' },
              { id: 'vybe', label: 'Vybe Reels' },
              { id: 'fitcheck', label: 'FC Looks' },
              { id: 'creators', label: `Creators (${matchedProfiles.length})` }
            ] as const).map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeExploreFilter(tab.id)}
                className={`px-3 py-1.5 rounded-full font-bold border shrink-0 transition-all ${exploreFilter === tab.id
                  ? 'bg-gradient-to-r from-fuchsia-500 to-cyan-500 text-white border-transparent shadow'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {!isAccountIdSearch && exploreFilter !== 'creators' && matchedProfiles.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Suggested Creators
            </span>
            <button
              type="button"
              onClick={() => onChangeExploreFilter('creators')}
              className="text-[11px] font-bold text-cyan-400 hover:underline"
            >
              See all →
            </button>
          </div>
          <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1">
            {matchedProfiles.map(pr => (
              <div
                key={`exp_prof_${pr.profileKey}`}
                className="w-32 shrink-0 p-2.5 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col items-center text-center gap-2"
              >
                <button
                  type="button"
                  onClick={() => onOpenProfile(pr.profileKey, 'posts')}
                  className="flex flex-col items-center gap-1.5 min-w-0 w-full"
                >
                  <div className="w-12 h-12 rounded-full p-[2px] pixligram-ring shrink-0">
                    <div className="w-full h-full rounded-full overflow-hidden bg-slate-950 flex items-center justify-center text-xs font-black text-white uppercase">
                      {pr.avatarUrl ? (
                        <img src={pr.avatarUrl} alt={pr.displayName} className="w-full h-full object-cover" />
                      ) : (
                        String(pr.displayName || 'PX').slice(0, 2)
                      )}
                    </div>
                  </div>
                  <div className="w-full min-w-0">
                    <div className="text-xs font-bold text-white truncate">{pr.displayName}</div>
                    <div className="text-[10px] text-cyan-400 font-mono truncate">{pr.username}</div>
                  </div>
                </button>
                {!pr.isOwnProfile ? (
                  <button
                    type="button"
                    onClick={() => onToggleFollow(pr.profileKey, pr.displayName)}
                    className={`w-full py-1 rounded-xl text-[10px] font-bold transition-colors ${pr.isFollowing
                      ? 'bg-slate-800 border border-slate-700 text-emerald-300'
                      : 'bg-cyan-500 text-slate-950 hover:brightness-110'
                      }`}
                  >
                    {pr.isFollowing ? 'Following' : 'Follow'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenProfile(pr.profileKey, 'posts')}
                    className="w-full py-1 rounded-xl text-[10px] font-bold bg-slate-800 text-slate-200"
                  >
                    Profile
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {(isAccountIdSearch || exploreFilter === 'creators') ? (
        loadingProfiles ? (
          <div className="p-12 text-center text-slate-400 text-sm flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" /> Searching accounts...
          </div>
        ) : matchedProfiles.length === 0 ? (
          <div className="p-10 rounded-3xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400">
            No matching accounts found for "{peopleSearch}".
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {matchedProfiles.map(pr => (
              <div key={pr.profileKey} className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onOpenProfile(pr.profileKey, 'posts')}
                  className="flex items-center gap-3 text-left"
                >
                  <div className="w-11 h-11 rounded-full p-[2px] pixligram-ring shrink-0">
                    <div className="w-full h-full rounded-full overflow-hidden bg-slate-950 flex items-center justify-center text-xs font-black text-white uppercase">
                      {pr.avatarUrl ? (
                        <img src={pr.avatarUrl} alt={pr.displayName} className="w-full h-full object-cover" />
                      ) : (
                        String(pr.displayName || 'PX').slice(0, 2)
                      )}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-white truncate">{pr.displayName}</span>
                      {pr.role === 'photographer' && (
                        <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[9px] font-bold uppercase">Studio</span>
                      )}
                    </div>
                    <div className="text-[11px] text-cyan-400 font-mono truncate">{pr.username}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {pr.postsCount} posts • {pr.followersCount} followers
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenProfile(pr.profileKey, 'posts')}
                    className="flex-1 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 text-xs font-semibold text-slate-200"
                  >
                    View Profile
                  </button>
                  {!pr.isOwnProfile && (
                    <>
                      <button
                        type="button"
                        onClick={() => onToggleFollow(pr.profileKey, pr.displayName)}
                        className={`flex-1 py-1.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors ${pr.isFollowing
                          ? 'bg-slate-800 border border-slate-700 text-emerald-300'
                          : 'bg-cyan-500 text-slate-950'
                          }`}
                      >
                        {pr.isFollowing ? <><UserCheck className="w-3.5 h-3.5" /> Following</> : <><UserPlus className="w-3.5 h-3.5" /> Follow</>}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenChatWith(pr.profileKey)}
                        className="p-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-emerald-500/50 text-emerald-400"
                        title={`Ping ${pr.displayName}`}
                      >
                        <PingIcon className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        explorePosts.length === 0 ? (
          <div className="p-12 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-2">
            <Search className="w-8 h-8 text-slate-500 mx-auto" />
            <div className="text-sm font-bold text-white">No matching Explore content</div>
            <p className="text-xs text-slate-400">Try searching another #hashtag, creator, or city.</p>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-0.5 sm:gap-1.5 auto-rows-[115px] sm:auto-rows-[175px] grid-flow-dense rounded-xl overflow-hidden">
            {explorePosts.map((p, idx) => {
              const isTallFeature = idx % 7 === 2;
              const mediaSrc = p.thumbnailUrl || p.previewUrl || p.streamUrl;
              const isMultiPost = Array.isArray(p.mediaItems) && p.mediaItems.length > 1;
              return (
                <button
                  key={`explore_grid_${p.id}`}
                  type="button"
                  onClick={() => (p.type === 'video' ? onOpenPostInVybe(p.id) : onOpenPostModal(p, 0, false))}
                  className={`relative overflow-hidden bg-slate-900 group ${isTallFeature ? 'row-span-2' : ''}`}
                >
                  {mediaSrc ? (
                    <img
                      src={mediaSrc}
                      alt={p.caption || p.author_name}
                      loading="lazy"
                      className="w-full h-full object-cover object-[50%_20%] group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-500">
                      <Camera className="w-6 h-6" />
                    </div>
                  )}

                  <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                    {p.type === 'video' ? (
                      <span className="p-1 rounded-md bg-black/75 text-white shadow">
                        <VybeIcon className="w-3.5 h-3.5" />
                      </span>
                    ) : isMultiPost ? (
                      <span className="px-1.5 py-0.5 rounded-md bg-black/75 text-white text-[9px] font-black inline-flex items-center gap-0.5 shadow">
                        <Layers className="w-3 h-3" /> {p.mediaItems.length}
                      </span>
                    ) : null}
                  </div>

                  {p.fitCheck?.isFitCheck && (
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-emerald-500/90 text-slate-950 text-[9px] font-black inline-flex items-center gap-0.5 shadow">
                      <Shirt className="w-2.5 h-2.5" /> FC
                    </span>
                  )}

                  <div className="absolute inset-x-0 bottom-0 p-1.5 sm:p-2 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex items-center justify-between gap-1 text-[10px] text-white opacity-95 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                    <span className="font-bold truncate">{p.author_name}</span>
                    <span className="inline-flex items-center gap-1.5 shrink-0 font-semibold">
                      <span className="inline-flex items-center gap-0.5"><Heart className="w-3 h-3 fill-white" /> {p.likes_count || 0}</span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )
      )}
    </div>
  );
};
