import React from 'react'

export function LogoMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="rvg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#A78BFA" /><stop offset="1" stopColor="#6D28D9" /></linearGradient>
      </defs>
      <rect x="1" y="1" width="30" height="30" rx="9" fill="#151020" stroke="url(#rvg)" strokeWidth="1.5" />
      <path d="M11 9.5v13l11-6.5z" fill="url(#rvg)" />
    </svg>
  )
}

export function Logo() {
  return (
    <div className="flex items-center gap-2.5 select-none" style={{ WebkitAppRegion: 'no-drag' } as any}>
      <LogoMark />
      <div className="leading-none">
        <div className="text-[13px] font-semibold tracking-tight">RuslanVale</div>
        <div className="text-2xs font-medium tracking-[0.14em] uppercase text-primary-soft/80 mt-0.5">AI Studio</div>
      </div>
    </div>
  )
}
