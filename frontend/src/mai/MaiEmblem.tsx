import React from 'react';
import type { MaiAssistantState } from './maiTypes';

interface MaiEmblemProps {
  size?: number;
  state?: MaiAssistantState;
  mouthOpen?: number;
  className?: string;
}

/**
 * MAI Icon Form — Crystalline floral star emblem reflecting her visual identity
 * and real assistant state (never animates speaking/processing unless active).
 */
export default function MaiEmblem({ size = 20, state = 'idle', mouthOpen = 0, className = '' }: MaiEmblemProps) {
  const pulseScale = state === 'speaking' ? 1 + Math.min(0.14, mouthOpen * 0.16) : 1;

  return (
    <span
      className={`mai-emblem mai-emblem--${state} ${className}`}
      style={{ width: size, height: size, ['--mai-voice-scale' as string]: pulseScale }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 36 36" width={size} height={size} fill="none" xmlns="http://www.w3.org/2000/svg">
        {/* Subtle outer orbital halo */}
        <ellipse
          cx="18"
          cy="18"
          rx="14.5"
          ry="8.5"
          transform="rotate(-24 18 18)"
          stroke="currentColor"
          strokeOpacity="0.45"
          strokeWidth="1.15"
        />
        {/* Crystalline lotus petals */}
        <path
          d="M18 4.5 L21.4 13.5 L18 17.2 L14.6 13.5 Z"
          fill="currentColor"
          fillOpacity="0.92"
        />
        <path
          d="M18 31.5 L21.4 22.5 L18 18.8 L14.6 22.5 Z"
          fill="currentColor"
          fillOpacity="0.72"
        />
        <path
          d="M5.5 18 L13.8 14.8 L17.2 18 L13.8 21.2 Z"
          fill="currentColor"
          fillOpacity="0.8"
        />
        <path
          d="M30.5 18 L22.2 14.8 L18.8 18 L22.2 21.2 Z"
          fill="currentColor"
          fillOpacity="0.8"
        />
        {/* Diagonal crystalline facets */}
        <path d="M9.6 9.6 L15.5 14.2 L14.2 15.5 Z" fill="currentColor" fillOpacity="0.55" />
        <path d="M26.4 9.6 L21.8 15.5 L20.5 14.2 Z" fill="currentColor" fillOpacity="0.55" />
        <path d="M9.6 26.4 L14.2 20.5 L15.5 21.8 Z" fill="currentColor" fillOpacity="0.45" />
        <path d="M26.4 26.4 L20.5 21.8 L21.8 20.5 Z" fill="currentColor" fillOpacity="0.45" />
        {/* Core diamond */}
        <path d="M18 14.6 L21.4 18 L18 21.4 L14.6 18 Z" fill="#F5F1FA" />
      </svg>
    </span>
  );
}
