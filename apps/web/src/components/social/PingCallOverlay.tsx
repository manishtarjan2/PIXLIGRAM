import React from 'react';
import { Mic, MicOff, Phone, PhoneIncoming, PhoneOff, RefreshCw, Video, VideoOff } from 'lucide-react';

interface PingCallOverlayProps {
  incomingCall: any;
  activeCall: any;
  callDurationSec: number;
  callConnState?: string;
  isMicMuted: boolean;
  isCamOff: boolean;
  callFacingMode: 'user' | 'environment';
  remoteAudioRef: React.RefObject<HTMLAudioElement>;
  remoteVideoRef: React.RefObject<HTMLVideoElement>;
  localVideoRef: React.RefObject<HTMLVideoElement>;
  onDeclineIncomingCall: (call: any) => void;
  onAcceptIncomingCall: (call: any) => void;
  onSwitchCallCamera: () => void;
  onToggleCallMic: () => void;
  onToggleCallCamera: () => void;
  onEndCallSession: (status: 'ended') => void;
}

export const PingCallOverlay: React.FC<PingCallOverlayProps> = ({
  incomingCall,
  activeCall,
  callDurationSec,
  callConnState = 'new',
  isMicMuted,
  isCamOff,
  callFacingMode,
  remoteAudioRef,
  remoteVideoRef,
  localVideoRef,
  onDeclineIncomingCall,
  onAcceptIncomingCall,
  onSwitchCallCamera,
  onToggleCallMic,
  onToggleCallCamera,
  onEndCallSession
}) => {
  return (
    <>
      {incomingCall && !activeCall && (
        <div data-keep-dark="true" className="fixed top-4 inset-x-3 sm:left-auto sm:right-5 sm:w-96 z-50 p-4 rounded-3xl bg-slate-950/95 backdrop-blur-xl border border-emerald-500/50 shadow-2xl shadow-emerald-950/50 animate-in slide-in-from-top-3 duration-200">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-[2.5px] rounded-full pixligram-ring animate-pulse shrink-0">
                <div className="w-11 h-11 rounded-full overflow-hidden bg-slate-900 flex items-center justify-center text-sm font-black text-white uppercase">
                  {incomingCall.caller?.avatarUrl ? (
                    <img src={incomingCall.caller.avatarUrl} alt={incomingCall.caller.displayName} className="w-full h-full object-cover" />
                  ) : (
                    String(incomingCall.caller?.displayName || 'PX').slice(0, 2)
                  )}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                  <PhoneIncoming className="w-3 h-3 animate-bounce" />
                  Incoming Ping {incomingCall.callType === 'video' ? 'Video Call' : 'Voice Call'}
                </div>
                <div className="text-sm font-extrabold text-white truncate">{incomingCall.caller?.displayName}</div>
                <div className="text-[11px] font-mono text-slate-400 truncate">{incomingCall.caller?.username}</div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onDeclineIncomingCall(incomingCall)}
                className="w-10 h-10 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-lg"
                title="Decline Call"
              >
                <PhoneOff className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onAcceptIncomingCall(incomingCall)}
                className="w-10 h-10 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center shadow-lg animate-pulse"
                title="Accept Call"
              >
                {incomingCall.callType === 'video' ? <Video className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      )}

      {activeCall && (
        <div data-keep-dark="true" className="fixed inset-0 z-50 bg-black/95 backdrop-blur-xl flex flex-col items-center justify-between p-4 sm:p-6">
          <audio ref={remoteAudioRef} autoPlay playsInline muted={activeCall.callType === 'video'} className="hidden" />

          <div className="w-full max-w-2xl flex items-center justify-between gap-3 z-20 pt-safe">
            <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15">
              <span className={`w-2 h-2 rounded-full ${activeCall.status === 'active'
                ? callConnState === 'connected' || callConnState === 'completed'
                  ? 'bg-emerald-400 animate-pulse'
                  : 'bg-cyan-400 animate-ping'
                : 'bg-amber-400 animate-ping'
                }`} />
              <span className="text-xs font-bold text-white">
                {activeCall.callType === 'video' ? 'Ping Video Call' : 'Ping Voice Call'}
              </span>
              <span className="text-xs font-mono text-cyan-300">
                {activeCall.status === 'active'
                  ? `${String(Math.floor(callDurationSec / 60)).padStart(2, '0')}:${String(callDurationSec % 60).padStart(2, '0')}${callConnState === 'disconnected' ? ' • Reconnecting...' : ''}`
                  : activeCall.status === 'ringing'
                    ? 'Ringing...'
                    : 'Connecting...'}
              </span>
            </div>
            {activeCall.callType === 'video' && (
              <button
                type="button"
                onClick={onSwitchCallCamera}
                className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5"
                title="Switch Camera"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Flip Camera
              </button>
            )}
          </div>

          {activeCall.callType === 'video' ? (
            <div className="relative w-full max-w-2xl flex-1 my-4 rounded-3xl overflow-hidden bg-slate-950 border border-white/15 shadow-2xl flex items-center justify-center">
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className="w-full h-full object-cover"
              />
              {activeCall.status !== 'active' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/85 space-y-3">
                  <div className="p-[3px] rounded-full pixligram-ring animate-pulse">
                    <div className="w-24 h-24 rounded-full overflow-hidden bg-slate-900 flex items-center justify-center text-2xl font-black text-white uppercase">
                      {activeCall.peer.avatarUrl ? (
                        <img src={activeCall.peer.avatarUrl} alt={activeCall.peer.displayName} className="w-full h-full object-cover" />
                      ) : (
                        String(activeCall.peer.displayName || 'PX').slice(0, 2)
                      )}
                    </div>
                  </div>
                  <div className="text-xl font-extrabold text-white">{activeCall.peer.displayName}</div>
                  <div className="text-xs font-mono text-slate-400">{activeCall.peer.username || 'Calling on Pixligram...'}</div>
                </div>
              )}

              <div className="absolute bottom-3 right-3 w-28 sm:w-36 aspect-[3/4] rounded-2xl overflow-hidden bg-black border-2 border-white/25 shadow-2xl">
                {isCamOff ? (
                  <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 text-[10px] gap-1">
                    <VideoOff className="w-5 h-5 text-rose-400" />
                    <span>Camera Off</span>
                  </div>
                ) : (
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className={`w-full h-full object-cover ${callFacingMode === 'user' ? 'scale-x-[-1]' : ''}`}
                  />
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center space-y-5">
              <div className={`p-1 rounded-full pixligram-ring ${activeCall.status !== 'active' ? 'animate-pulse' : ''}`}>
                <div className="w-32 h-32 rounded-full overflow-hidden bg-slate-900 border-4 border-slate-950 flex items-center justify-center text-3xl font-black text-white uppercase shadow-2xl">
                  {activeCall.peer.avatarUrl ? (
                    <img src={activeCall.peer.avatarUrl} alt={activeCall.peer.displayName} className="w-full h-full object-cover" />
                  ) : (
                    String(activeCall.peer.displayName || 'PX').slice(0, 2)
                  )}
                </div>
              </div>
              <div className="space-y-1">
                <h3 className="text-2xl font-black text-white">{activeCall.peer.displayName}</h3>
                <p className="text-xs font-mono text-cyan-300">{activeCall.peer.username || 'Pixligram Ping'}</p>
                <p className="text-sm font-semibold text-slate-300 pt-1">
                  {activeCall.status === 'active'
                    ? `${String(Math.floor(callDurationSec / 60)).padStart(2, '0')}:${String(callDurationSec % 60).padStart(2, '0')}`
                    : activeCall.status === 'ringing'
                      ? 'Ringing...'
                      : 'Connecting audio...'}
                </p>
              </div>
            </div>
          )}

          <div className="flex items-center justify-center gap-4 pb-safe z-20">
            <button
              type="button"
              onClick={onToggleCallMic}
              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full border transition-all flex items-center justify-center ${isMicMuted
                ? 'bg-rose-500/25 border-rose-400 text-rose-300'
                : 'bg-white/10 hover:bg-white/20 border-white/20 text-white'
                }`}
              title={isMicMuted ? 'Unmute Mic' : 'Mute Mic'}
            >
              {isMicMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            {activeCall.callType === 'video' && (
              <button
                type="button"
                onClick={onToggleCallCamera}
                className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full border transition-all flex items-center justify-center ${isCamOff
                  ? 'bg-rose-500/25 border-rose-400 text-rose-300'
                  : 'bg-white/10 hover:bg-white/20 border-white/20 text-white'
                  }`}
                title={isCamOff ? 'Turn Camera On' : 'Turn Camera Off'}
              >
                {isCamOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
              </button>
            )}

            <button
              type="button"
              onClick={() => onEndCallSession('ended')}
              className="px-6 py-3.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-bold flex items-center gap-2 shadow-xl shadow-rose-900/40 transition-all"
              title="End Call"
            >
              <PhoneOff className="w-5 h-5" />
              <span>End</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};
