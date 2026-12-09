import React, { useState, useEffect, useRef } from 'react';
import { ChevronDown, Folder, Check, Layers } from 'lucide-react';

interface MediaFilterDropdownProps {
  selectedFolder: string;
  onSelectFolder: (folder: string) => void;
  folders: string[];
  items: any[];
}

export const MediaFilterDropdown: React.FC<MediaFilterDropdownProps> = ({
  selectedFolder,
  onSelectFolder,
  folders,
  items
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [open]);

  const getCountForFolder = (folder: string) => {
    if (folder === 'all') return items.length;
    return items.filter(i => (i.folder_name || 'All') === folder).length;
  };

  const formatFolderLabel = (folder: string) => (folder === 'all' ? 'All Folders' : folder);

  return (
    <div ref={containerRef} className="relative inline-block shrink-0">
      <button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        className={`px-2.5 sm:px-3.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold inline-flex items-center gap-1 sm:gap-2 transition-all shadow-md whitespace-nowrap ${
          selectedFolder === 'all'
            ? 'bg-cyan-500 text-slate-950 shadow-cyan-500/20'
            : 'bg-cyan-950/80 text-cyan-300 border border-cyan-500/50'
        }`}
      >
        {selectedFolder === 'all' ? (
          <Layers className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
        ) : (
          <Folder className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
        )}
        <span className="max-w-[74px] sm:max-w-[140px] truncate">{formatFolderLabel(selectedFolder)}</span>
        <span className={`px-1 sm:px-1.5 py-0.5 rounded text-[9px] sm:text-[10px] font-mono ${
          selectedFolder === 'all' ? 'bg-slate-950/20 text-slate-950' : 'bg-cyan-500/20 text-cyan-200'
        }`}>
          {getCountForFolder(selectedFolder)}
        </span>
        <ChevronDown className={`w-3 h-3 sm:w-3.5 sm:h-3.5 transition-transform duration-200 shrink-0 ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute left-0 mt-2 w-60 max-w-[85vw] rounded-2xl bg-slate-900 border border-slate-700/90 shadow-2xl z-40 overflow-hidden animate-in fade-in duration-150">
          <div className="p-2 space-y-1">
            <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Select Folder
            </div>
            <div className="max-h-72 overflow-y-auto space-y-1">
              {folders.map(folder => {
                const isActive = selectedFolder === folder;
                const count = getCountForFolder(folder);
                return (
                  <button
                    key={folder}
                    type="button"
                    onClick={() => {
                      onSelectFolder(folder);
                      setOpen(false);
                    }}
                    className={`w-full px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors ${
                      isActive
                        ? 'bg-cyan-500 text-slate-950 font-bold'
                        : 'text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0 truncate">
                      {folder === 'all' ? (
                        <Layers className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Folder className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-slate-950' : 'text-cyan-400'}`} />
                      )}
                      <span className="truncate">{formatFolderLabel(folder)}</span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0 ml-2">
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                        isActive ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-950 text-slate-400'
                      }`}>
                        {count}
                      </span>
                      {isActive && <Check className="w-3.5 h-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
