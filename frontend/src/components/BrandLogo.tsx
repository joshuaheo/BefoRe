interface BrandLogoProps {
  size?: number;
  className?: string;
}

export function BrandLogo({ size = 44, className }: BrandLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="2" y="2" width="96" height="96" rx="28" fill="#095A4E" />
      <path
        d="M41.5 74.5C36.8 77.6 32.5 79.2 29.2 78.8C31.8 75.2 33.4 71.2 33.6 67.2C28.8 62.6 25.8 56.1 25.8 49C25.8 34.5 37.5 22.8 52 22.8C66.5 22.8 78.2 34.5 78.2 49C78.2 62.8 67.5 74.1 54 75.1"
        stroke="#FFFFFF"
        strokeWidth="5.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M46.5 75.1L57.5 67.8V82.4L46.5 75.1Z" fill="#FFFFFF" />
    </svg>
  );
}
