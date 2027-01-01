import React from 'react';

interface AvatarProps {
  src?: string | null;
  alt: string;
  size?: number;
}

export const Avatar: React.FC<AvatarProps> = ({ src, alt, size = 54 }) => {
  if (src) {
    return (
      <img
        src={src}
        alt={alt}
        className="avatar-box"
        style={{ width: size, height: size }}
        draggable={false}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className="avatar-box"
      role="img"
      aria-label={alt}
    >
      <defs>
        <clipPath id="avatar-square-clip">
          <rect x="0" y="0" width="64" height="64" rx="10" />
        </clipPath>
      </defs>
      <g clipPath="url(#avatar-square-clip)">
        <rect x="0" y="0" width="64" height="64" fill="#cfd9de" />
        <circle cx="32" cy="24" r="11" fill="#657786" />
        <path
          d="M11 58c3-11 11.5-17 21-17s18 6 21 17"
          fill="#657786"
        />
      </g>
    </svg>
  );
};
