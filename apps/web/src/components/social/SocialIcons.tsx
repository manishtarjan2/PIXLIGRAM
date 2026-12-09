import React from 'react';

/** Custom Pixligram Ping SVG Icon (chat pulse with lightning ping bolt) */
export const PingIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7A8.5 8.5 0 1 1 21 11.5Z" />
    <path d="M12.8 7.5 9.8 12h3l-1.3 4.5 3.7-4.7h-3l.6-4.3Z" fill="currentColor" stroke="none" />
  </svg>
);

/** Custom Pixligram Vybe SVG Icon (kinetic reel frame with spark play) */
export const VybeIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <rect x="3" y="4" width="18" height="16" rx="4" />
    <path d="m10 9.5 5 2.5-5 2.5V9.5Z" fill="currentColor" stroke="none" />
    <path d="M17.5 6.5v2" />
    <path d="M16.5 7.5h2" />
  </svg>
);

/** Flagship Transparent Vector Pixligram Emblem (Cyan->Indigo->Magenta->Amber P-Aperture + Pixels) */
export const PixligramEmblem: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => (
  <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="pxg_emblem_grad" x1="18" y1="12" x2="106" y2="108" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#22d3ee" />
        <stop offset="30%" stopColor="#6366f1" />
        <stop offset="68%" stopColor="#ec4899" />
        <stop offset="100%" stopColor="#f59e0b" />
      </linearGradient>
      <linearGradient id="pxg_pix_cool" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#67e8f9" />
        <stop offset="100%" stopColor="#6366f1" />
      </linearGradient>
      <linearGradient id="pxg_pix_warm" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#ec4899" />
        <stop offset="100%" stopColor="#f59e0b" />
      </linearGradient>
    </defs>
    <rect x="16" y="20" width="12" height="12" rx="3.2" fill="url(#pxg_pix_cool)" />
    <rect x="6" y="37" width="10" height="10" rx="2.8" fill="#a855f7" />
    <rect x="19" y="42" width="14" height="14" rx="3.8" fill="url(#pxg_pix_warm)" />
    <rect x="7" y="59" width="8.5" height="8.5" rx="2.5" fill="#fbbf24" />
    <rect x="20" y="62" width="11" height="11" rx="3" fill="#ec4899" />
    <path d="M48 16H71C93.5 16 109 31.5 109 53C109 74.5 93.5 90 71 90H57.5L43.5 104.5C40.2 107.9 35 105.5 35 100.8V29C35 21.8 40.8 16 48 16Z" fill="url(#pxg_emblem_grad)" />
    <rect x="33" y="34" width="10" height="12" rx="3" fill="#020617" />
    <circle cx="91" cy="31" r="4.2" fill="#ffffff" />
    <circle cx="71" cy="53" r="22" stroke="#ffffff" strokeWidth="3.8" />
    <circle cx="71" cy="53" r="8.5" fill="#ffffff" />
    <path d="M71 31L79 46M89 41L77 52M89 65L74 60M71 75L63 60M53 65L65 54M53 41L68 46" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
  </svg>
);

/** Custom Pixligram Seamless Wordmark combining PixLix + Pixligram across Midnight & Light modes */
export const PixligramWordmark: React.FC<{ className?: string }> = ({ className = 'text-xl sm:text-2xl' }) => (
  <span
    className={`font-black tracking-[0.04em] bg-clip-text text-transparent select-none pixligram-wordmark-text ${className}`}
  >
    PIXLIGRAM
  </span>
);

/** Custom Pixligram Fusion SVG Icon (interlocked collaboration rings) */
export const FusionIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <circle cx="9" cy="12" r="5" />
    <circle cx="15" cy="12" r="5" />
  </svg>
);
