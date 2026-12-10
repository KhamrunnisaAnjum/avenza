import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Building2,
  ChevronRight,
  FlaskConical,
  Gauge,
  MapPin,
  Pill,
  RefreshCw,
  ShoppingCart,
  Sparkles,
  Syringe,
  Wind,
} from 'lucide-react'
import { StatusBadge } from '../components/StatusBadge'

const FACILITY_GRADIENTS = [
  'from-teal-600 via-teal-500 to-emerald-400',
  'from-sky-600 via-sky-500 to-cyan-400',
  'from-indigo-600 via-violet-500 to-fuchsia-400',
]

const CATEGORY_ICONS = {
  'Critical Care': Activity,
  Endocrine: Syringe,
  Antibiotic: Pill,
  'Supportive Care': FlaskConical,
  Respiratory: Wind,
}

const TONES = {
  rose: 'bg-rose-100 text-rose-700',
  teal: 'bg-teal-100 text-teal-700',
  amber: 'bg-amber-100 text-amber-700',
}

const RISK_ROWS = [
  { key: 'Critical', bar: 'bg-rose-400', text: 'text-rose-300' },
  { key: 'High', bar: 'bg-amber-400', text: 'text-amber-300' },
  { key: 'Moderate', bar: 'bg-sky-400', text: 'text-sky-300' },
  { key: 'Low', bar: 'bg-emerald-400', text: 'text-emerald-300' },
]

function formatDate(value) {
  if (!value) return ''
  const parsed = new Date(`${value}T00:00:00`)
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function HealthRing({ value, dark = false }) {
  const radius = 26
  const circumference = 2 * Math.PI * radius
  const dash =
    (Math.max(0, Math.min(100, value)) / 100) * circumference

  return (
    <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90" aria-hidden="true">
      <circle
        cx="32"
        cy="32"
        r={radius}
        fill="none"
        stroke={dark ? 'rgba(255,255,255,0.15)' : '#E2E8F0'}
        strokeWidth="6"
      />
      <circle
        cx="32"
        cy="32"
        r={radius}
        fill="none"
        stroke={dark ? '#2DD4BF' : '#0D9488'}
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={`${dash} ${circumference}`}
      />
    </svg>
  )
}

export function AdminDashboard({ data, onRefresh, canManageSimulation }) {
  const [refreshing, setRefreshing] = useState(false)

  const impact = data.impact_summary || {}
  const facilities = data.facility_statuses || []
  const alerts = data.critical_alerts || []
  const risk = Object.fromEntries(
    (data.risk_breakdown || []).map((row) => [row.level, row.count])
  )

  const critical = data.critical_stockout_alerts || 0
  const high = data.high_stockout_alerts || 0
  const transfers = data.pending_transfer_recommendations || 0
  const orders = data.procurement_requirements || 0
  const expiring = data.medicines_at_expiry_risk || 0

  const totalRisk = ['Critical', 'High', 'Moderate', 'Low'].reduce(
    (sum, key) => sum + (risk[key] || 0),
    0
  )
  const healthScore = totalRisk
    ? Math.round(
        (((risk.Low || 0) +
          (risk.Moderate || 0) * 0.75 +
          (risk.High || 0) * 0.4 +
          (risk.Critical || 0) * 0.1) /
          totalRisk) *
          100
      )
    : 100

  const topFacilities = facilities.slice(0, 3)
  const featured = alerts[0]

  const seenMedicines = new Set()
  const atRiskMeds = []
  for (const alert of alerts) {
    if (!seenMedicines.has(alert.medicine_id)) {
      seenMedicines.add(alert.medicine_id)
      atRiskMeds.push(alert)
    }
    if (atRiskMeds.length >= 6) break
  }

  const exposure = data.expiry_exposure_by_facility || []
  const transferable = exposure.reduce(
    (sum, row) => sum + (row.potentially_transferable_units || 0),
    0
  )
  const potential = impact.potential_wastage_units || 0
  const confirmed = impact.confirmed_wastage_units || 0

  const actions = [
    {
      label: 'Resolve stockouts',
      detail: `${critical} critical · ${high} high`,
      to: '/stockouts',
      icon: Activity,
      tone: 'rose',
    },
    {
      label: 'Approve transfers',
      detail: `${transfers} feasible transfers`,
      to: '/redistribution',
      icon: ArrowLeftRight,
      tone: 'teal',
    },
    {
      label: 'Place orders',
      detail: `${orders} requirements`,
      to: '/procurement',
      icon: ShoppingCart,
      tone: 'amber',
    },
  ]

  const handleRefresh = async () => {
    if (!onRefresh) return
    setRefreshing(true)
    try {
      await onRefresh()
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <div className="space-y-5">
      <section className="overview-header rounded-2xl bg-gradient-to-br from-slate-950 via-teal-950 to-teal-800 px-5 py-5 text-white shadow-sm sm:px-7 sm:py-6">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <p className="text-sm font-medium text-teal-100">Snapshot · {formatDate(data.reference_date)}</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">Network Overview</h1>
            <p className="mt-2 text-sm leading-6 text-teal-50">
              {data.total_facilities ?? 0} {(data.total_facilities ?? 0) === 1 ? 'facility' : 'facilities'} monitored
              <span aria-hidden="true"> · </span>
              {' '}{critical} critical stockout {critical === 1 ? 'alert' : 'alerts'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/facilities"
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-white px-3.5 text-sm font-semibold text-teal-950 hover:bg-teal-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Building2 aria-hidden="true" className="h-4 w-4" />
              All facilities
            </Link>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/40 px-3.5 text-sm font-semibold text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-60"
            >
              <RefreshCw aria-hidden="true" className={`h-4 w-4 ${refreshing ? 'motion-safe:animate-spin' : ''}`} />
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
        <div className="space-y-4 md:col-span-3">
          <section className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Network Health</h2>
                <p className="mt-0.5 text-[11px] text-slate-500">Weighted from live risk</p>
              </div>
              <span className="grid h-7 w-7 place-items-center rounded-full bg-slate-900 text-white">
                <Gauge className="h-3.5 w-3.5" />
              </span>
            </div>

            <div className="mt-4 flex items-center gap-3">
              <HealthRing value={healthScore} />
              <div>
                <p className="text-2xl font-semibold tabular-nums text-slate-900">
                  {healthScore}
                  <span className="text-sm font-normal text-slate-400">/100</span>
                </p>
                <p className="text-[11px] font-medium text-teal-700">
                  {healthScore >= 75
                    ? 'Stable network'
                    : healthScore >= 50
                    ? 'Needs attention'
                    : 'Fragile network'}
                </p>
              </div>
            </div>

            <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
              {critical} critical and {high} high-risk medicines need action across{' '}
              {data.total_facilities} connected hospitals.
            </p>

            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              {[
                { label: 'Critical', value: critical, tone: 'text-rose-600' },
                { label: 'Expiring', value: expiring, tone: 'text-amber-600' },
                { label: 'Transfers', value: transfers, tone: 'text-teal-700' },
              ].map((item) => (
                <div key={item.label} className="rounded-xl bg-slate-50 px-2 py-2">
                  <p className={`text-sm font-semibold tabular-nums ${item.tone}`}>
                    {item.value}
                  </p>
                  <p className="text-[9px] uppercase tracking-wide text-slate-400">
                    {item.label}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="relative overflow-hidden rounded-2xl bg-slate-900 p-5 text-white shadow-sm">
            <div className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-teal-400/10" />
            <div className="pointer-events-none absolute -bottom-10 -left-6 h-28 w-28 rounded-full bg-sky-400/10" />
            <div className="relative">
              <h2 className="text-sm font-semibold">Risk Distribution</h2>
              <p className="mt-0.5 text-[11px] text-slate-400">
                All monitored facility–medicine pairs
              </p>

              <div className="mt-4 space-y-2.5">
                {RISK_ROWS.map((row) => {
                  const count = risk[row.key] || 0
                  const width = totalRisk
                    ? Math.max(4, Math.round((count / totalRisk) * 100))
                    : 0
                  return (
                    <div key={row.key}>
                      <div className="flex items-center justify-between text-[10px]">
                        <span className={row.text}>{row.key}</span>
                        <span className="tabular-nums text-white">{count}</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                        <div
                          className={`h-full rounded-full ${row.bar}`}
                          style={{ width: `${width}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">How AVENZA decides</h2>
            <ol className="mt-3 space-y-3">
              {[
                ['Predict', 'Weighted demand with a 7-day holdout check.'],
                ['Rescue', 'Constraint-verified peer redistribution first.'],
                ['Reorder', 'Net procurement after transfers are counted.'],
              ].map(([title, description], index) => (
                <li key={title} className="flex gap-2.5">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-teal-50 text-[10px] font-semibold text-teal-700">
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-[11px] font-medium text-slate-800">{title}</p>
                    <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">
                      {description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>

            <div className="mt-4 flex items-start gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-[10px] leading-relaxed text-amber-800">
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
              Simulated dataset — does not represent real clinical outcomes.
            </div>
          </section>
        </div>

        <div className="space-y-5 md:col-span-6">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight text-slate-900">
              Facility Network
            </h2>
            <span className="text-slate-300">|</span>
            <span className="text-sm text-slate-500">
              {data.total_facilities} connected
            </span>
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700">
              All
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {topFacilities.map((facility, index) => {
              const gradient = FACILITY_GRADIENTS[index % FACILITY_GRADIENTS.length]
              const statusClass =
                facility.status === 'Critical'
                  ? 'bg-rose-100 text-rose-700'
                  : facility.status === 'Watch'
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-emerald-100 text-emerald-700'

              return (
                <Link
                  key={facility.id}
                  to="/facilities"
                  className="group overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className={`relative h-24 bg-gradient-to-br ${gradient}`}>
                    <div className="absolute -right-5 -top-6 h-16 w-16 rounded-full bg-white/10" />
                    <div className="absolute -bottom-8 right-6 h-20 w-20 rounded-full bg-white/10" />
                    <span className="absolute left-3 top-3 inline-flex max-w-[70%] items-center gap-1 truncate rounded-full bg-white/85 px-2 py-0.5 text-[9px] font-medium text-slate-700 backdrop-blur">
                      <MapPin className="h-2.5 w-2.5 shrink-0" />
                      <span className="truncate">{facility.location}</span>
                    </span>
                    <span
                      className={`absolute right-3 top-3 rounded-full px-2 py-0.5 text-[9px] font-semibold ${statusClass}`}
                    >
                      {facility.status}
                    </span>
                    <Building2 className="absolute bottom-3 left-3 h-6 w-6 text-white/90" />
                  </div>

                  <div className="p-3.5">
                    <p className="min-h-[28px] text-xs font-semibold leading-tight text-slate-900">
                      {facility.name}
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-slate-500">
                      {facility.facility_type}
                    </p>
                    <div className="mt-2.5 flex items-center justify-between text-[10px]">
                      <span className="text-slate-500">
                        {facility.total_usable_units.toLocaleString()} units
                      </span>
                      <span
                        className={
                          facility.critical_shortages > 0
                            ? 'font-semibold text-rose-600'
                            : 'font-medium text-emerald-600'
                        }
                      >
                        {facility.critical_shortages} critical
                      </span>
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>

          <section className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold tracking-tight text-slate-900">
                    At-Risk Medicines
                  </h2>
                  <Link
                    to="/stockouts"
                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2 py-0.5 text-[9px] font-medium text-slate-600 transition-colors hover:border-teal-300 hover:text-teal-700"
                  >
                    Detailed alerts
                    <ChevronRight className="h-2.5 w-2.5" />
                  </Link>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Ranked by predicted days until stockout
                </p>
              </div>
              <Link
                to="/inventory"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-800"
              >
                Inventory
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            <div className="mt-4 flex gap-3 overflow-x-auto pb-1">
              {atRiskMeds.map((med) => {
                const Icon = CATEGORY_ICONS[med.category] || Pill
                const riskClass =
                  med.risk_level === 'Critical' ? 'text-rose-600' : 'text-amber-600'

                return (
                  <Link
                    key={med.medicine_id}
                    to="/stockouts"
                    className="group min-w-[68px] text-center"
                  >
                    <div className="mx-auto grid h-14 w-14 place-items-center rounded-full border-[3px] border-slate-100 bg-slate-50 text-slate-600 transition group-hover:border-teal-200 group-hover:bg-teal-50 group-hover:text-teal-700">
                      <Icon className="h-5 w-5" />
                    </div>
                    <p className="mt-1.5 truncate text-[10px] font-medium text-slate-700">
                      {med.medicine_name.split(' ')[0]}
                    </p>
                    <p className={`text-[9px] font-medium ${riskClass}`}>
                      {med.risk_level}
                    </p>
                  </Link>
                )
              })}
              {atRiskMeds.length === 0 && (
                <p className="py-4 text-xs text-slate-500">
                  No critical or high-risk medicines.
                </p>
              )}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-x-5 gap-y-1.5 border-t border-slate-100 pt-3 sm:grid-cols-2">
              {alerts.slice(0, 4).map((alert) => (
                <div
                  key={`${alert.facility_id}-${alert.medicine_id}`}
                  className="flex items-center gap-2 text-[10px] text-slate-500"
                >
                  <span className="h-1 w-1 shrink-0 rounded-full bg-teal-500" />
                  <span className="truncate">{alert.facility_name}</span>
                  <span className="ml-auto shrink-0 font-semibold tabular-nums text-slate-700">
                    {alert.days_until_stockout ?? '—'}d
                  </span>
                </div>
              ))}
            </div>
          </section>

          {featured && (
            <section className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm">
              <div className="grid grid-cols-1 sm:grid-cols-[170px_1fr]">
                <div className="relative flex flex-col justify-between bg-slate-900 p-5 text-white">
                  <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-teal-400/10" />
                  <div className="relative">
                    <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                      Highest urgency
                    </span>
                    <div className="mt-3">
                      <p className="text-3xl font-semibold tabular-nums">
                        {featured.days_until_stockout ?? '—'}
                        <span className="text-sm font-normal text-slate-400">d</span>
                      </p>
                      <p className="text-[10px] text-slate-400">until stockout</p>
                    </div>
                  </div>
                  <div className="relative mt-4">
                    <StatusBadge label={featured.risk_level} />
                  </div>
                </div>

                <div className="p-5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-amber-700">
                    <Sparkles className="h-2.5 w-2.5" />
                    Recommended action
                  </span>
                  <h3 className="mt-2 text-sm font-semibold text-slate-900">
                    {featured.medicine_name}
                  </h3>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {featured.facility_name} · {featured.usable_stock} {featured.unit} usable ·{' '}
                    {Number(featured.predicted_daily_demand || 0).toFixed(1)}/day demand
                  </p>
                  <p className="mt-2.5 text-[11px] leading-relaxed text-slate-600">
                    {featured.suggested_action}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link
                      to="/redistribution"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-slate-800"
                    >
                      Open redistribution
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                    <Link
                      to="/stockouts"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-50"
                    >
                      View calculation
                    </Link>
                  </div>
                </div>
              </div>
            </section>
          )}

          <Link
            to="/redistribution"
            className="flex items-center gap-3 rounded-2xl bg-emerald-100/80 px-4 py-3.5 text-emerald-900 transition-colors hover:bg-emerald-100"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/80">
              <ArrowLeftRight className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold">Move stock before it expires</p>
              <p className="text-[10px] text-emerald-800/80">
                {transferable.toLocaleString()} units are recoverable through peer transfers.
              </p>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0" />
          </Link>
        </div>

        <div className="space-y-4 md:col-span-3">
          <section className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Priority Actions</h2>
              <span className="grid h-6 w-6 place-items-center rounded-full bg-teal-50 text-teal-700">
                <Sparkles className="h-3 w-3" />
              </span>
            </div>

            <div className="mt-3.5 space-y-2.5">
              {actions.map((action, index) => {
                const Icon = action.icon
                return (
                  <Link
                    key={action.label}
                    to={action.to}
                    className="group flex items-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50/60 p-2.5 transition-colors hover:border-teal-200 hover:bg-teal-50/40"
                  >
                    <span
                      className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[10px] font-semibold ${TONES[action.tone]}`}
                    >
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-medium leading-tight text-slate-800">
                        {action.label}
                      </p>
                      <p className="mt-0.5 text-[10px] leading-tight text-slate-500">{action.detail}</p>
                    </div>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-teal-600" />
                  </Link>
                )
              })}
            </div>

            {canManageSimulation && (
              <Link
                to="/simulator"
                className="mt-3 flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-[10px] font-medium text-slate-600 transition-colors hover:bg-slate-50"
              >
                <FlaskConical className="h-3 w-3" />
                Run a crisis what-if
              </Link>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Network Impact</h2>
              {canManageSimulation && (
                <Link
                  to="/simulator"
                  className="grid h-6 w-6 place-items-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
                  aria-label="Open crisis simulator"
                >
                  <FlaskConical className="h-3 w-3" />
                </Link>
              )}
            </div>

            <div className="mt-3.5 flex items-center justify-between rounded-xl bg-slate-900 p-4 text-white">
              <div>
                <p className="text-[9px] uppercase tracking-wide text-slate-400">
                  Health score
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {healthScore}
                  <span className="text-xs font-normal text-slate-400">/100</span>
                </p>
              </div>
              <HealthRing value={healthScore} dark />
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              {[
                { label: 'Facilities', value: data.total_facilities },
                { label: 'Medicines', value: data.medicines_monitored },
                { label: 'At risk', value: critical + high },
                {
                  label: 'Rescued',
                  value: impact.medicine_units_potentially_rescued_from_expiry || 0,
                },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl bg-slate-50 px-2.5 py-2">
                  <p className="text-sm font-semibold tabular-nums text-slate-900">
                    {Number(stat.value).toLocaleString()}
                  </p>
                  <p className="text-[9px] uppercase tracking-wide text-slate-400">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">Expiry Exposure</h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              FEFO projected across usable batches
            </p>

            <div className="mt-3.5 space-y-3">
              {[
                {
                  label: 'Potential wastage',
                  value: potential,
                  dot: 'bg-amber-500',
                  tone: 'text-amber-700',
                },
                {
                  label: 'Already expired',
                  value: confirmed,
                  dot: 'bg-rose-500',
                  tone: 'text-rose-700',
                },
                {
                  label: 'Recoverable',
                  value: transferable,
                  dot: 'bg-emerald-500',
                  tone: 'text-emerald-700',
                },
              ].map((row) => (
                <div key={row.label} className="flex items-center gap-2 text-[11px]">
                  <span className={`h-1.5 w-1.5 rounded-full ${row.dot}`} />
                  <span className="text-slate-600">{row.label}</span>
                  <span className={`ml-auto font-semibold tabular-nums ${row.tone}`}>
                    {Number(row.value || 0).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>

            <Link
              to="/expiry"
              className="mt-4 flex items-center justify-between rounded-xl bg-teal-50 px-3 py-2 text-[10px] font-medium text-teal-800 transition-colors hover:bg-teal-100"
            >
              Open expiry intelligence
              <ArrowRight className="h-3 w-3" />
            </Link>
          </section>
        </div>
      </div>
    </div>
  )
}
