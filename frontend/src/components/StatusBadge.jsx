import React from 'react'

const BADGE_STYLES = {
  Critical: 'bg-rose-50/80 text-rose-700 border-rose-200/80',
  Expired: 'bg-rose-50 text-rose-800 border-rose-200',
  High: 'bg-amber-50/80 text-amber-700 border-amber-200/80',
  Warning: 'bg-amber-50/80 text-amber-700 border-amber-200/80',
  Watch: 'bg-amber-50/80 text-amber-700 border-amber-200/80',
  Moderate: 'bg-sky-50/80 text-sky-700 border-sky-200/80',
  Monitor: 'bg-slate-50 text-slate-600 border-slate-200/80',
  Low: 'bg-emerald-50/80 text-emerald-700 border-emerald-200/80',
  Healthy: 'bg-emerald-50/80 text-emerald-700 border-emerald-200/80',
  approved: 'bg-emerald-50/80 text-emerald-700 border-emerald-200/80',
  ordered: 'bg-teal-50/80 text-teal-700 border-teal-200/80',
  rejected: 'bg-slate-50 text-slate-600 border-slate-200/80',
  Feasible: 'bg-emerald-50/80 text-emerald-700 border-emerald-200/80',
  Infeasible: 'bg-rose-50/80 text-rose-700 border-rose-200/80',
}

const DOT_COLORS = {
  Critical: 'bg-rose-500',
  Expired: 'bg-rose-600',
  High: 'bg-amber-500',
  Warning: 'bg-amber-500',
  Watch: 'bg-amber-500',
  Moderate: 'bg-sky-500',
  Monitor: 'bg-slate-400',
  Low: 'bg-emerald-500',
  Healthy: 'bg-emerald-500',
  approved: 'bg-emerald-500',
  ordered: 'bg-teal-600',
  rejected: 'bg-slate-400',
  Feasible: 'bg-emerald-500',
  Infeasible: 'bg-rose-500',
}

export function StatusBadge({ label }) {
  const style =
    BADGE_STYLES[label] || 'bg-slate-50 text-slate-600 border-slate-200/80'
  const dot = DOT_COLORS[label] || 'bg-slate-400'
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize ${style}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {label}
    </span>
  )
}

export function LoadingState({ message = 'Loading...' }) {
  return (
    <div role="status" className="flex flex-col items-center justify-center rounded-xl border border-slate-200/80 bg-white py-16 text-slate-500">
      <div aria-hidden="true" className="mb-3 h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-teal-700" />
      <p className="text-xs font-medium">{message}</p>
    </div>
  )
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="rounded-xl border border-rose-200 bg-white p-5 text-slate-800">
      <div role="alert">
        <p className="text-xs font-semibold text-rose-700">Request failed</p>
        <p className="mt-1 text-xs text-slate-600">{message}</p>
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Retry
        </button>
      )}
    </div>
  )
}

export function EmptyState({ title, description }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-200 bg-white p-10 text-center">
      <p className="text-xs font-semibold text-slate-800">{title}</p>
      {description && (
        <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">{description}</p>
      )}
    </div>
  )
}

export function MetricCard({ title, value, subtitle, badge }) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-slate-500">{title}</p>
        {badge}
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
        {value}
      </p>
      {subtitle && <p className="mt-1 text-[11px] text-slate-500">{subtitle}</p>}
    </div>
  )
}
