import React from 'react';
import { Music, RotateCcw, X } from 'lucide-react';
import { formatDuration } from '../../utils/mediaUpload';

interface CameraStudioModalProps {
  open: boolean;
  cameraVideoRef: React.RefObject<HTMLVideoElement>;
  cameraFacing: 'user' | 'environment';
  cameraRecording: boolean;
  cameraRecordSec: number;
  cameraCaptureMode: 'photo' | 'video';
  composerMode: 'post' | 'moment' | 'vybe' | 'fitcheck';
  selectedAudioSource: { title: string } | null;
  onClose: () => void;
  onSwitchFacing: () => void;
  onSwitchMode: (mode: 'photo' | 'video') => void;
  onTakePhoto: () => void;
  onToggleRecord: () => void;
}

export const CameraStudioModal: React.FC<CameraStudioModalProps> = ({
  open,
  cameraVideoRef,
  cameraFacing,
  cameraRecording,
  cameraRecordSec,
  cameraCaptureMode,
  composerMode,
  selectedAudioSource,
  onClose,
  onSwitchFacing,
  onSwitchMode,
  onTakePhoto,
  onToggleRecord
}) => {
  if (!open) return null;

  return (
    <div
      data-keep-dark="true"
      className="fixed inset-0 z-[70] bg-black flex flex-col justify-between"
    >
      <div className="px-4 py-3 bg-gradient-to-b from-black/85 to-transparent flex items-center justify-between gap-2 z-20">
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-full bg-black/60 border border-white/20 text-white hover:bg-black"
          title="Close Camera"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          {selectedAudioSource && (
            <span className="px-3 py-1 rounded-full bg-amber-400/20 border border-amber-400/50 text-amber-300 text-[11px] font-bold inline-flex items-center gap-1.5 max-w-[200px] truncate">
              <Music className="w-3 h-3 shrink-0" />
              <span className="truncate">{selectedAudioSource.title}</span>
            </span>
          )}
          {cameraRecording && (
            <span className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-xs font-mono font-bold inline-flex items-center gap-1.5 animate-pulse">
              <span className="w-2 h-2 rounded-full bg-white" />
              {formatDuration(cameraRecordSec) || `00:${String(cameraRecordSec).padStart(2, '0')}`}
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={cameraRecording}
          onClick={onSwitchFacing}
          className="p-2 rounded-full bg-black/60 border border-white/20 text-white hover:bg-black disabled:opacity-40"
          title="Flip Camera"
        >
          <RotateCcw className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 min-h-0 flex items-center justify-center relative overflow-hidden bg-black">
        <video
          ref={cameraVideoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-contain ${cameraFacing === 'user' ? '-scale-x-100' : ''}`}
        />
      </div>

      <div className="px-4 py-5 bg-gradient-to-t from-black/90 via-black/60 to-transparent flex flex-col items-center gap-3 z-20">
        <div className="flex items-center gap-1 p-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs">
          <button
            type="button"
            disabled={cameraRecording || (composerMode === 'vybe' && !selectedAudioSource)}
            onClick={() => onSwitchMode('photo')}
            className={`px-3.5 py-1 rounded-full font-bold transition-all disabled:opacity-40 ${cameraCaptureMode === 'photo' ? 'bg-white text-slate-950' : 'text-white/80 hover:text-white'}`}
          >
            Photo
          </button>
          <button
            type="button"
            disabled={cameraRecording}
            onClick={() => onSwitchMode('video')}
            className={`px-3.5 py-1 rounded-full font-bold transition-all ${cameraCaptureMode === 'video' ? 'bg-amber-400 text-slate-950' : 'text-white/80 hover:text-white'}`}
          >
            Video
          </button>
        </div>

        {cameraCaptureMode === 'photo' ? (
          <button
            type="button"
            onClick={onTakePhoto}
            className="w-16 h-16 rounded-full border-4 border-white p-1 flex items-center justify-center active:scale-95 transition-transform shadow-2xl"
            title="Capture Photo"
          >
            <span className="w-full h-full rounded-full bg-white" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleRecord}
            className={`w-16 h-16 rounded-full border-4 p-1 flex items-center justify-center active:scale-95 transition-all shadow-2xl ${cameraRecording ? 'border-rose-500' : 'border-white'}`}
            title={cameraRecording ? 'Stop & Use Video' : 'Start Recording Video'}
          >
            <span className={cameraRecording ? 'w-7 h-7 rounded-md bg-rose-500' : 'w-full h-full rounded-full bg-rose-500'} />
          </button>
        )}
      </div>
    </div>
  );
};
