export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path d="M32 6 54 14.5v15.5c0 13.5-9 22.5-22 27-13-4.5-22-13.5-22-27V14.5z" fill="#f5c518" />
      <path d="m22 32 7 7 13-15" stroke="#14181d" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
