import React from 'react'

/** Standard module header: title + one-line purpose + contextual toolbar. */
export function ModuleHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-4 px-6 h-16 shrink-0 border-b border-border">
      <div className="min-w-0">
        <h1 className="text-lg font-semibold leading-tight">{title}</h1>
        {subtitle && <p className="text-xs text-fg-muted truncate">{subtitle}</p>}
      </div>
      <div className="ml-auto flex items-center gap-2 shrink-0">{children}</div>
    </div>
  )
}
