import React from 'react';

interface VdownLogoIconProps {
  className?: string;
}

export const VdownLogoIcon: React.FC<VdownLogoIconProps> = ({
  className = 'w-8 h-8',
}) => {
  const uid = React.useId().replace(/:/g, '');
  const leftGradId = `vdownLeft_${uid}`;
  const rightGradId = `vdownRight_${uid}`;
  const clipId = `vdownClip_${uid}`;
  const shadowId = `vdownShadow_${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${className} shrink-0 select-none`}
      aria-label="VDOWN Logo"
    >
      <defs>
        <linearGradient
          id={leftGradId}
          x1="0"
          y1="0"
          x2="32"
          y2="64"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#00c25d" />
          <stop offset="100%" stopColor="#00a950" />
        </linearGradient>
        <linearGradient
          id={rightGradId}
          x1="32"
          y1="0"
          x2="64"
          y2="64"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#00a950" />
          <stop offset="100%" stopColor="#00853e" />
        </linearGradient>
        <filter id={shadowId} x="-15%" y="-10%" width="130%" height="130%">
          <feDropShadow
            dx="0"
            dy="1.5"
            stdDeviation="1.2"
            floodColor="#003d1c"
            floodOpacity="0.35"
          />
        </filter>
        <clipPath id={clipId}>
          <rect x="2" y="2" width="60" height="60" rx="14" />
        </clipPath>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        {/* Left Half (#00a950 Brand Green) */}
        <rect x="2" y="2" width="30" height="60" fill={`url(#${leftGradId})`} />
        {/* Right Half (Deep #00a950 Shade) */}
        <rect x="32" y="2" width="30" height="60" fill={`url(#${rightGradId})`} />
        {/* Subtle Top Gloss Highlight */}
        <rect
          x="2"
          y="2"
          width="60"
          height="26"
          fill="#ffffff"
          fillOpacity="0.08"
        />
      </g>

      {/* Crisp Outer Inner-Rim */}
      <rect
        x="2.5"
        y="2.5"
        width="59"
        height="59"
        rx="13.5"
        stroke="#ffffff"
        strokeOpacity="0.24"
        strokeWidth="1"
      />

      {/* White 'V' Merging Into Downward-Facing Arrow Glyph */}
      <g filter={`url(#${shadowId})`}>
        <path
          d="M18.5 13.5 H25.8 L32 29.2 L38.2 13.5 H45.5 L35.6 35.8 V41.5 H42.5 L32 53.5 L21.5 41.5 H28.4 V35.8 L18.5 13.5 Z"
          fill="#FFFFFF"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
};
