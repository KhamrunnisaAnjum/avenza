import React from 'react'

export function AvenzaLogo({ compact = false }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-avenza-navy">
        <svg
          viewBox="0 0 32 32"
          className="h-4.5 w-4.5 text-white"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            d="M16 6L25 16L16 26L7 16L16 6Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="16" cy="6" r="2" fill="#2DD4BF" />
          <circle cx="25" cy="16" r="2" fill="#2DD4BF" />
          <circle cx="16" cy="26" r="2" fill="#2DD4BF" />
          <circle cx="7" cy="16" r="2" fill="#2DD4BF" />
          <circle cx="16" cy="16" r="2.2" fill="#FFFFFF" />
        </svg>
      </div>
      {!compact && (
        <div className="leading-none">
          <span className="text-sm font-bold tracking-wider text-avenza-navy">
            AVENZA
          </span>
          <p className="mt-1 text-[11px] font-medium text-slate-500">
            Smarter Supply. Healthier Futures.
          </p>
        </div>
      )}
    </div>
  )
}
