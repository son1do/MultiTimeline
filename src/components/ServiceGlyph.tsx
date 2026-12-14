import type { ServiceKind } from '../../shared/types';

interface ServiceGlyphProps {
  service: ServiceKind;
  size?: number;
  className?: string;
}

export function ServiceGlyph({ service, size = 12, className }: ServiceGlyphProps) {
  switch (service) {
    case 'x':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 16 16"
          fill="currentColor"
          className={className}
          aria-hidden="true"
        >
          <path d="M9.42 6.84 14.7 1h-1.26L8.86 6.07 5.21 1H1l5.53 7.7L1 15h1.26l4.83-5.35L10.95 15H15L9.42 6.84Zm-1.72 1.9-.57-.78L2.7 1.91h1.92l3.64 4.98.57.78 4.73 6.46h-1.92L7.7 8.74Z" />
        </svg>
      );

    case 'bluesky':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 16 16"
          fill="currentColor"
          className={className}
          aria-hidden="true"
        >
          <path d="M3.55 2.15C5.23 3.41 7.03 5.96 8 7.45c.97-1.49 2.77-4.04 4.45-5.3 1.24-.93 3.25-1.65 3.25.63 0 .46-.26 3.84-.41 4.39-.54 1.92-2.49 2.41-4.23 2.12 3.04.52 3.82 2.23 2.15 3.94-3.17 3.25-4.56-.82-4.91-1.86-.07-.19-.1-.28-.1-.2 0-.08-.03.01-.1.2-.35 1.04-1.74 5.11-4.91 1.86-1.67-1.71-.89-3.42 2.15-3.94-1.74.29-3.69-.2-4.23-2.12C.96 6.62.7 3.24.7 2.78c0-2.28 2.01-1.56 2.85-.63Z" />
        </svg>
      );

    case 'threads':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M10.7 10.6a4.4 4.4 0 1 1 1.6-3.4c0 2-.9 3.1-2.1 3.1-1 0-1.5-.6-1.5-1.7V5.8" />
          <circle cx="7.4" cy="8.1" r="1.8" />
          <path d="M13.5 8.1A5.5 5.5 0 1 1 8 2.5c2.9 0 5.5 2 5.5 5.6Z" />
        </svg>
      );

    case 'mastodon':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.45"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <rect x="2.2" y="2.2" width="11.6" height="9.8" rx="3.2" />
          <path d="M5 9.2V5.8c0-.8.5-1.3 1.3-1.3.7 0 1.2.4 1.7 1.1.5-.7 1-1.1 1.7-1.1.8 0 1.3.5 1.3 1.3v3.4" />
          <path d="M8 5.6v3.1" />
          <path d="M5.5 13.8c1.4.4 3.4.3 5-.4" />
        </svg>
      );

    case 'misskey':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M2.6 12.6V4.2l4.4 4.6 4.4-4.6v8.4" />
          <path d="M13.3 2.5v2.4M12.1 3.7h2.4" strokeWidth="1.3" />
        </svg>
      );

    case 'instagram':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.45"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <rect x="2.2" y="2.2" width="11.6" height="11.6" rx="3.2" />
          <circle cx="8" cy="8" r="2.7" />
          <circle cx="11.4" cy="4.6" r="0.7" fill="currentColor" stroke="none" />
        </svg>
      );

    case 'reddit':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <ellipse cx="8" cy="9.5" rx="5.6" ry="4.1" />
          <path d="M8 5.4 9.3 2.6l2.6.6" />
          <circle cx="12.6" cy="3.4" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="6.1" cy="9.2" r="0.85" fill="currentColor" stroke="none" />
          <circle cx="9.9" cy="9.2" r="0.85" fill="currentColor" stroke="none" />
          <path d="M6.2 11.4c.5.5 1.1.7 1.8.7s1.3-.2 1.8-.7" />
        </svg>
      );

    case 'tumblr':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 16 16"
          fill="currentColor"
          className={className}
          aria-hidden="true"
        >
          <path d="M9.6 13.9c-2.2 0-3.4-1.2-3.4-3.3V6.8H4.6V4.9c1.5-.5 2.2-1.7 2.4-2.9h1.6v2.7h2.4v2.1H8.6v3.5c0 .9.4 1.4 1.3 1.4.4 0 .9-.1 1.3-.3v2c-.5.3-1.1.5-1.6.5Z" />
        </svg>
      );
  }
}
