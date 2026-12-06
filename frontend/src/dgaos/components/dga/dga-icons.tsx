import React, { useId } from 'react';

export type DgaSculpturalIconName =
  | 'launcher'
  | 'briefings'
  | 'operations'
  | 'intelligence'
  | 'armed_forces'
  | 'trace'
  | 'records'
  | 'legal'
  | 'personnel'
  | 'phone'
  | 'radio'
  | 'calendar'
  | 'directives'
  | 'aura'
  | 'archives'
  | 'royal_liaison'
  | 'settings'
  | 'work_management'
  | 'medstat'
  | 'joint_defense'
  | 'world'
  | 'extranet'
  | 'services';

interface DgaSculpturalIconProps {
  name: DgaSculpturalIconName;
  size?: number;
  className?: string;
}

/**
 * Renders an unframed sculptural SVG object (zero tile/box/badge framing).
 * Designed with warm bronze, slate steel, parchment, emerald glass, and royal plum gradients.
 */
export function DgaSculpturalIcon({ name, size = 28, className = '' }: DgaSculpturalIconProps) {
  const uid = useId().replace(/:/g, '');
  const gGold = `${uid}-gold`;
  const gSteel = `${uid}-steel`;
  const gEmerald = `${uid}-emerald`;
  const gPlum = `${uid}-plum`;
  const gParchment = `${uid}-parchment`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 drop-shadow-[0_2px_3px_rgba(0,0,0,0.48)] ${className}`}
    >
      <defs>
        <linearGradient id={gGold} x1="4" y1="3" x2="32" y2="33" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E6D2AF" />
          <stop offset="50%" stopColor="#B8945F" />
          <stop offset="100%" stopColor="#7C5E35" />
        </linearGradient>
        <linearGradient id={gSteel} x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#DCE1E4" />
          <stop offset="52%" stopColor="#8597A4" />
          <stop offset="100%" stopColor="#3B4752" />
        </linearGradient>
        <linearGradient id={gEmerald} x1="6" y1="4" x2="30" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A6C8B8" />
          <stop offset="55%" stopColor="#58806F" />
          <stop offset="100%" stopColor="#264037" />
        </linearGradient>
        <linearGradient id={gPlum} x1="6" y1="4" x2="30" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#D6A9B6" />
          <stop offset="55%" stopColor="#824858" />
          <stop offset="100%" stopColor="#3D2030" />
        </linearGradient>
        <linearGradient id={gParchment} x1="6" y1="4" x2="30" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F4F0E9" />
          <stop offset="100%" stopColor="#C9B6A4" />
        </linearGradient>
      </defs>

      {name === 'launcher' && (
        <g fill={`url(#${gGold})`} stroke="#2B2114" strokeWidth="0.9">
          <rect x="6" y="6" width="6.5" height="6.5" rx="1.4" />
          <rect x="14.75" y="6" width="6.5" height="6.5" rx="1.4" />
          <rect x="23.5" y="6" width="6.5" height="6.5" rx="1.4" />
          <rect x="6" y="14.75" width="6.5" height="6.5" rx="1.4" />
          <rect x="14.75" y="14.75" width="6.5" height="6.5" rx="1.4" />
          <rect x="23.5" y="14.75" width="6.5" height="6.5" rx="1.4" />
          <rect x="6" y="23.5" width="6.5" height="6.5" rx="1.4" />
          <rect x="14.75" y="23.5" width="6.5" height="6.5" rx="1.4" />
          <rect x="23.5" y="23.5" width="6.5" height="6.5" rx="1.4" />
        </g>
      )}

      {name === 'briefings' && (
        <g stroke="#241D15" strokeWidth="1" strokeLinejoin="round">
          <path d="M5 10.5L18 19.5L31 10.5V27.5C31 28.6 30.1 29.5 29 29.5H7C5.9 29.5 5 28.6 5 27.5V10.5Z" fill={`url(#${gParchment})`} />
          <path d="M5.5 9.5C5.5 8.4 6.4 7.5 7.5 7.5H28.5C29.6 7.5 30.5 8.4 30.5 9.5L18 18.5L5.5 9.5Z" fill={`url(#${gGold})`} />
          <circle cx="18" cy="18.5" r="3.4" fill={`url(#${gPlum})`} />
        </g>
      )}

      {name === 'operations' && (
        <g stroke="#1B2228" strokeWidth="1" strokeLinejoin="round">
          <circle cx="18" cy="18" r="12.5" fill={`url(#${gSteel})`} />
          <circle cx="18" cy="18" r="9.5" fill="#1E2830" stroke={`url(#${gGold})`} strokeWidth="1.2" />
          <path d="M18 5.5L20.8 15.2L30.5 18L20.8 20.8L18 30.5L15.2 20.8L5.5 18L15.2 15.2Z" fill={`url(#${gGold})`} />
          <circle cx="18" cy="18" r="2.2" fill="#DCE1E4" />
        </g>
      )}

      {name === 'intelligence' && (
        <g stroke="#211722" strokeWidth="1.05" strokeLinejoin="round">
          <path d="M4 18C7.8 11.2 12.6 8.5 18 8.5C23.4 8.5 28.2 11.2 32 18C28.2 24.8 23.4 27.5 18 27.5C12.6 27.5 7.8 24.8 4 18Z" fill={`url(#${gPlum})`} />
          <circle cx="18" cy="18" r="5.6" fill={`url(#${gGold})`} />
          <circle cx="18" cy="18" r="2.6" fill="#251C29" />
          <circle cx="19.3" cy="16.7" r="0.9" fill="#F4EDE2" stroke="none" />
        </g>
      )}

      {name === 'armed_forces' && (
        <g stroke="#1D231C" strokeWidth="1" strokeLinejoin="round">
          <path d="M9.5 28.5L26.5 7.5L29 7L28.5 9.5L11.5 30.5Z" fill={`url(#${gSteel})`} />
          <path d="M26.5 28.5L9.5 7.5L7 7L7.5 9.5L24.5 30.5Z" fill={`url(#${gSteel})`} />
          <path d="M10.5 24.5L13.5 27.5M25.5 24.5L22.5 27.5" stroke={`url(#${gGold})`} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M18 5.5L20 10.5L18 14L16 10.5Z" fill={`url(#${gGold})`} />
        </g>
      )}

      {name === 'trace' && (
        <g stroke="#13221F" strokeWidth="1.05" strokeLinejoin="round">
          <path d="M14 5.5H22V8.5L20.5 9.5V14.5L27.8 27.2C28.6 28.6 27.6 30.5 25.9 30.5H10.1C8.4 30.5 7.4 28.6 8.2 27.2L15.5 14.5V9.5L14 8.5V5.5Z" fill={`url(#${gSteel})`} />
          <path d="M11.6 22.8L9.6 26.8C9.2 27.6 9.8 28.6 10.7 28.6H25.3C26.2 28.6 26.8 27.6 26.4 26.8L24.4 22.8H11.6Z" fill={`url(#${gEmerald})`} />
          <path d="M13 5.5H23" stroke={`url(#${gGold})`} strokeWidth="1.8" strokeLinecap="round" />
        </g>
      )}

      {name === 'records' && (
        <g stroke="#211D18" strokeWidth="1" strokeLinejoin="round">
          <rect x="8" y="6" width="20" height="7" rx="1.6" fill={`url(#${gPlum})`} />
          <rect x="6.5" y="14.5" width="21.5" height="7" rx="1.6" fill={`url(#${gEmerald})`} />
          <rect x="8.5" y="23" width="20.5" height="7" rx="1.6" fill={`url(#${gGold})`} />
          <path d="M11.5 9.5H24M10 18H23.5M12 26.5H24.5" stroke="#F4F0E9" strokeWidth="1.1" strokeLinecap="round" />
        </g>
      )}

      {name === 'legal' && (
        <g stroke="#241D14" strokeWidth="1" strokeLinejoin="round">
          <path d="M18 6V29M11.5 29.5H24.5" stroke={`url(#${gGold})`} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M8 11.5H28" stroke={`url(#${gGold})`} strokeWidth="2" strokeLinecap="round" />
          <path d="M8.5 12L5.5 20.5H11.5L8.5 12ZM27.5 12L24.5 20.5H30.5L27.5 12Z" fill={`url(#${gSteel})`} />
          <path d="M5 20.5C5 22.7 6.5 24 8.5 24C10.5 24 12 22.7 12 20.5H5ZM24 20.5C24 22.7 25.5 24 27.5 24C29.5 24 31 22.7 31 20.5H24Z" fill={`url(#${gGold})`} />
        </g>
      )}

      {name === 'personnel' && (
        <g stroke="#1B2229" strokeWidth="1" strokeLinejoin="round">
          <path d="M18 5L29 9.5V18.2C29 24.4 24.3 28.9 18 31.2C11.7 28.9 7 24.4 7 18.2V9.5L18 5Z" fill={`url(#${gSteel})`} />
          <circle cx="18" cy="14.5" r="3.4" fill={`url(#${gGold})`} />
          <path d="M12.5 23.8C13.3 20.8 15.3 19.5 18 19.5C20.7 19.5 22.7 20.8 23.5 23.8" fill={`url(#${gGold})`} />
        </g>
      )}

      {name === 'phone' && (
        <g stroke="#192026" strokeWidth="1" strokeLinejoin="round">
          <path d="M10.5 6.5L14.5 7.5L16.2 12.2L13.5 14.5C15 17.8 18.2 21 21.5 22.5L23.8 19.8L28.5 21.5L29.5 25.5C29.7 27.2 28.2 29.2 26.2 29.4C15.8 29.8 6.2 20.2 6.6 9.8C6.8 7.8 8.8 6.3 10.5 6.5Z" fill={`url(#${gSteel})`} />
          <path d="M21 8.5C24.5 9.2 26.8 11.5 27.5 15" stroke={`url(#${gGold})`} strokeWidth="1.8" strokeLinecap="round" />
        </g>
      )}

      {name === 'radio' && (
        <g stroke="#182024" strokeWidth="1" strokeLinejoin="round">
          <rect x="11" y="12.5" width="14" height="17.5" rx="2.4" fill={`url(#${gSteel})`} />
          <path d="M14.5 12.5V5.5" stroke={`url(#${gGold})`} strokeWidth="2.1" strokeLinecap="round" />
          <rect x="13.5" y="15.5" width="9" height="4.5" rx="1" fill="#182B29" />
          <path d="M27.5 11.5C29.5 13.8 29.5 17.7 27.5 20M8.5 11.5C6.5 13.8 6.5 17.7 8.5 20" stroke={`url(#${gEmerald})`} strokeWidth="1.8" strokeLinecap="round" />
        </g>
      )}

      {name === 'calendar' && (
        <g stroke="#221C16" strokeWidth="1" strokeLinejoin="round">
          <rect x="6.5" y="8" width="23" height="22" rx="2.4" fill={`url(#${gParchment})`} />
          <path d="M6.5 10.4C6.5 9.1 7.6 8 8.9 8H27.1C28.4 8 29.5 9.1 29.5 10.4V14.5H6.5V10.4Z" fill={`url(#${gPlum})`} />
          <path d="M12.5 5.5V9.5M23.5 5.5V9.5" stroke={`url(#${gGold})`} strokeWidth="2.2" strokeLinecap="round" />
          <rect x="11" y="18" width="4" height="3.5" rx="0.8" fill={`url(#${gGold})`} stroke="none" />
          <rect x="16.5" y="18" width="4" height="3.5" rx="0.8" fill="#64828F" stroke="none" />
          <rect x="22" y="18" width="4" height="3.5" rx="0.8" fill="#64828F" stroke="none" />
          <rect x="11" y="23.5" width="4" height="3.5" rx="0.8" fill="#64828F" stroke="none" />
          <rect x="16.5" y="23.5" width="4" height="3.5" rx="0.8" fill={`url(#${gPlum})`} stroke="none" />
        </g>
      )}

      {name === 'directives' && (
        <g stroke="#241D14" strokeWidth="1" strokeLinejoin="round">
          <path d="M7.5 23.5L6 11.5L13 16.5L18 8.5L23 16.5L30 11.5L28.5 23.5H7.5Z" fill={`url(#${gGold})`} />
          <rect x="7.5" y="25" width="21" height="3.8" rx="1.2" fill={`url(#${gPlum})`} />
          <circle cx="18" cy="7.5" r="1.6" fill="#F4EDE2" />
        </g>
      )}

      {(name === 'aura' || name === 'services') && (
        <g stroke="#1C202A" strokeWidth="1" strokeLinejoin="round">
          <circle cx="18" cy="18" r="11" fill={`url(#${gSteel})`} />
          <ellipse cx="18" cy="18" rx="14.5" ry="5.5" transform="rotate(-22 18 18)" stroke={`url(#${gGold})`} strokeWidth="1.9" fill="none" />
          <circle cx="18" cy="18" r="4" fill={`url(#${gGold})`} />
        </g>
      )}

      {name === 'archives' && (
        <g stroke="#221D15" strokeWidth="1" strokeLinejoin="round">
          <path d="M5.5 10.5C5.5 9.4 6.4 8.5 7.5 8.5H14.5L17 11.5H28.5C29.6 11.5 30.5 12.4 30.5 13.5V26.5C30.5 27.6 29.6 28.5 28.5 28.5H7.5C6.4 28.5 5.5 27.6 5.5 26.5V10.5Z" fill={`url(#${gGold})`} />
          <path d="M18 16.5V23.5M14.5 20H21.5" stroke="#251C29" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}

      {name === 'royal_liaison' && (
        <g stroke="#241B14" strokeWidth="1" strokeLinejoin="round">
          <path d="M7.5 10.5L13 15.5L18 8.5L23 15.5L28.5 10.5L26.5 24.5H9.5L7.5 10.5Z" fill={`url(#${gGold})`} />
          <path d="M9.5 26.5H26.5" stroke={`url(#${gPlum})`} strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="18" cy="18.5" r="2.4" fill={`url(#${gPlum})`} />
        </g>
      )}

      {name === 'settings' && (
        <g stroke="#1C2228" strokeWidth="1" strokeLinejoin="round">
          <path d="M15.8 5.5H20.2L21 9.1C21.8 9.4 22.6 9.8 23.3 10.3L26.7 8.8L29.8 11.9L28.3 15.3C28.8 16 29.2 16.8 29.5 17.6L33 18.4V22.8L29.4 23.6C29.1 24.4 28.7 25.2 28.2 25.9L29.7 29.3L26.6 32.4L23.2 30.9C22.5 31.4 21.7 31.8 20.9 32.1L20.1 35.5H15.7L14.9 32.1C14.1 31.8 13.3 31.4 12.6 30.9L9.2 32.4L6.1 29.3L7.6 25.9C7.1 25.2 6.7 24.4 6.4 23.6L3 22.8V18.4L6.5 17.6C6.8 16.8 7.2 16 7.7 15.3L6.2 11.9L9.3 8.8L12.7 10.3C13.4 9.8 14.2 9.4 15 9.1L15.8 5.5Z" transform="scale(0.88) translate(2.4, 1.5)" fill={`url(#${gSteel})`} />
          <circle cx="18" cy="19.5" r="4.6" fill={`url(#${gGold})`} />
        </g>
      )}

      {name === 'work_management' && (
        <g stroke="#1C2228" strokeWidth="1" strokeLinejoin="round">
          <rect x="8" y="6.5" width="20" height="24" rx="2.5" fill={`url(#${gParchment})`} />
          <rect x="13.5" y="4.5" width="9" height="4" rx="1.2" fill={`url(#${gGold})`} />
          <path d="M12.5 15.5L15 18L20 12.5" stroke={`url(#${gEmerald})`} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M12.5 23.5H23.5" stroke="#4E626F" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}

      {name === 'medstat' && (
        <g stroke="#162321" strokeWidth="1" strokeLinejoin="round">
          <path d="M14.5 6.5H21.5V14.5H29.5V21.5H21.5V29.5H14.5V21.5H6.5V14.5H14.5V6.5Z" fill={`url(#${gEmerald})`} />
          <path d="M10.5 18H14.5L16.8 13.5L19.5 22.5L21.8 18H25.5" stroke={`url(#${gParchment})`} strokeWidth="1.7" strokeLinecap="round" />
        </g>
      )}

      {name === 'joint_defense' && (
        <g stroke="#1A2229" strokeWidth="1" strokeLinejoin="round">
          <path d="M18 5.5L29.5 10.5V18.5C29.5 24.8 24.6 29.2 18 31.5C11.4 29.2 6.5 24.8 6.5 18.5V10.5L18 5.5Z" fill={`url(#${gSteel})`} />
          <path d="M18 8.8L25.5 12.2V18.3C25.5 22.6 22.2 25.8 18 27.6C13.8 25.8 10.5 22.6 10.5 18.3V12.2L18 8.8Z" fill={`url(#${gGold})`} />
        </g>
      )}

      {(name === 'world' || name === 'extranet') && (
        <g stroke="#1A242B" strokeWidth="1" strokeLinejoin="round">
          <circle cx="18" cy="18" r="12" fill={`url(#${gSteel})`} />
          <ellipse cx="18" cy="18" rx="5.5" ry="12" stroke={`url(#${gGold})`} strokeWidth="1.4" fill="none" />
          <path d="M6.5 14.5H29.5M6.5 21.5H29.5" stroke={`url(#${gGold})`} strokeWidth="1.3" />
        </g>
      )}
    </svg>
  );
}

export type DgaInsigniaId = 'DGA' | 'Shield' | 'Eyes' | 'ArmedForces' | 'Blackout' | 'TRACE' | 'RoyalGuard';

export function DgaDepartmentInsignia({
  insignia,
  size = 24,
  className = '',
}: {
  insignia: DgaInsigniaId;
  size?: number;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const gBrass = `${uid}-brass`;

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      <defs>
        <linearGradient id={gBrass} x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EAD6B2" />
          <stop offset="55%" stopColor="#B8935E" />
          <stop offset="100%" stopColor="#7C5E35" />
        </linearGradient>
      </defs>

      {insignia === 'DGA' && (
        <g stroke={`url(#${gBrass})`} strokeWidth="1.4" strokeLinejoin="round">
          <circle cx="16" cy="16" r="10.5" fill="#181B20" />
          <path d="M16 4L18.2 13.8L28 16L18.2 18.2L16 28L13.8 18.2L4 16L13.8 13.8Z" fill={`url(#${gBrass})`} />
        </g>
      )}

      {insignia === 'Shield' && (
        <g stroke={`url(#${gBrass})`} strokeWidth="1.4" strokeLinejoin="round">
          <path d="M16 4.5L26 8.5V16.5C26 22 21.6 26 16 28C10.4 26 6 22 6 16.5V8.5L16 4.5Z" fill="#202B33" />
          <path d="M16 9.5L17.4 14.6L22.5 16L17.4 17.4L16 22.5L14.6 17.4L9.5 16L14.6 14.6Z" fill={`url(#${gBrass})`} />
        </g>
      )}

      {insignia === 'Eyes' && (
        <g stroke={`url(#${gBrass})`} strokeWidth="1.4" strokeLinejoin="round">
          <path d="M4.5 16C8 10.2 11.9 8 16 8C20.1 8 24 10.2 27.5 16C24 21.8 20.1 24 16 24C11.9 24 8 21.8 4.5 16Z" fill="#251C29" />
          <circle cx="16" cy="16" r="4.2" fill={`url(#${gBrass})`} />
          <circle cx="16" cy="16" r="1.8" fill="#251C29" />
        </g>
      )}

      {insignia === 'ArmedForces' && (
        <g stroke={`url(#${gBrass})`} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 24L24 8M24 24L8 8" />
          <path d="M16 4.5L17.5 8.5L16 11L14.5 8.5Z" fill={`url(#${gBrass})`} />
        </g>
      )}

      {insignia === 'Blackout' && (
        <g stroke="#C2B6D7" strokeWidth="1.3" strokeLinejoin="round">
          <circle cx="16" cy="16" r="10.5" fill="#191927" />
          <path d="M18.5 9.5A6.8 6.8 0 1 0 22.5 20.5A5.4 5.4 0 1 1 18.5 9.5Z" fill="#C2B6D7" />
          <path d="M21 9.5L21.7 11.5L23.7 12.2L21.7 12.9L21 14.9L20.3 12.9L18.3 12.2L20.3 11.5Z" fill="#D1BFA2" stroke="none" />
        </g>
      )}

      {insignia === 'TRACE' && (
        <g stroke="#A6A98C" strokeWidth="1.4" strokeLinejoin="round">
          <path d="M12.5 5.5H19.5V12.5L25 23.5C25.6 24.8 24.7 26.5 23.2 26.5H8.8C7.3 26.5 6.4 24.8 7 23.5L12.5 12.5V5.5Z" fill="#182B29" />
          <path d="M10.5 20.5H21.5" stroke="#BE967E" strokeWidth="1.6" />
        </g>
      )}

      {insignia === 'RoyalGuard' && (
        <g stroke={`url(#${gBrass})`} strokeWidth="1.4" strokeLinejoin="round">
          <path d="M7.5 10.5L12 15L16 9L20 15L24.5 10.5L23 22.5H9L7.5 10.5Z" fill="#543247" />
          <path d="M9 24.5H23" stroke={`url(#${gBrass})`} strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}
