export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={(size * 56) / 48} viewBox="0 0 48 56" aria-hidden="true">
      <path d="M24 54C24 54 5 36 5 22a19 19 0 0 1 38 0c0 14-19 32-19 32z" fill="#1e6b3f" />
      <path d="M24 36V21" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <path d="M24 27c-6 0-10-4-10-10 6 0 10 4 10 10z" fill="#fff" />
      <path d="M24 22c0-7 4-11 11-11 0 7-4 11-11 11z" fill="#e9a21b" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2">
      <LogoMark size={30} />
      <span className="flex flex-col leading-none">
        <span className="font-brand text-[26px] font-extrabold text-leaf-dark">Lilotri</span>
        <span className="font-brand text-xs font-semibold text-marigold-ink" lang="gu">
          લીલોતરી
        </span>
      </span>
    </span>
  );
}
