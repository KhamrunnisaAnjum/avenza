import React, { useEffect, useState } from 'react'
import { Info } from 'lucide-react'
import { fetchExpiry, fetchFacilities } from '../api/client'
import {
  EmptyState,
  ErrorState,
  LoadingState,
  MetricCard,
  StatusBadge,
} from '../components/StatusBadge'

export function ExpiryPage({ refreshTrigger }) {
  const [data, setData] = useState(null)
  const [facilities, setFacilities] = useState([])
  const [facilityFilter, setFacilityFilter] = useState('')
  const [riskFilter, setRiskFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [expRes, facRes] = await Promise.all([
        fetchExpiry({
          facility_id: facilityFilter || undefined,
          risk_level: riskFilter || undefined,
        }),
        fetchFacilities(),
      ])
      setData(expRes)
      setFacilities(facRes.facilities || [])
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || 'Failed to load expiry data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [refreshTrigger, facilityFilter, riskFilter])

  if (loading && !data) return <LoadingState message="Analyzing batch-level expiry exposure..." />
  if (error) return <ErrorState message={error} onRetry={load} />
  if (!data) return null

  return (
    <div className="space-y-5">
      {/* Confirmed vs Potential Wastage Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard
          title="Confirmed Wastage (Expired)"
          value={data.confirmed_wastage_units}
          subtitle="Already expired units excluded from usable stock"
          accent="crimson"
        />
        <MetricCard
          title="Potential Wastage (At Risk)"
          value={data.potential_wastage_units}
          subtitle="Unexpired units projected unused before expiry (FEFO)"
          accent="amber"
        />
        <MetricCard
          title="Recoverable via Redistribution"
          value={data.potentially_recoverable_units}
          subtitle="At-risk units matchable to active peer shortages"
          accent="emerald"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <select
          aria-label="Filter expiry risk by facility"
          value={facilityFilter}
          onChange={(e) => setFacilityFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 focus:border-teal-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1"
        >
          <option value="">All Facilities</option>
          {facilities.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by expiry risk"
          value={riskFilter}
          onChange={(e) => setRiskFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 focus:border-teal-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1"
        >
          <option value="">All Expiry Risk Tiers</option>
          <option value="Expired">Expired (Confirmed Wastage)</option>
          <option value="Critical">Critical (≤14d &amp; unused)</option>
          <option value="Warning">Warning (≤30d &amp; unused)</option>
          <option value="Monitor">Monitor (≤45d)</option>
        </select>
      </div>

      {/* Batch Expiry Cards / Table */}
      {data.batches.length === 0 ? (
        <EmptyState
          title="No batches match the selected expiry filter"
          description="All other batches are projected to be consumed locally well ahead of expiry."
        />
      ) : (
        <div className="space-y-3">
          {data.batches.map((b) => (
            <div
              key={b.batch_id}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-avenza-navy">
                      {b.medicine_name}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                      {b.batch_number}
                    </span>
                    <StatusBadge label={b.risk_level} />
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{b.facility_name}</p>
                </div>

                <div className="text-right text-xs">
                  <p className="font-semibold text-slate-900">
                    Expires {b.expiry_date} (
                    {b.days_remaining < 0
                      ? `${Math.abs(b.days_remaining)}d ago`
                      : `${b.days_remaining}d left`}
                    )
                  </p>
                  <p className="text-[11px] text-teal-700 font-medium">
                    {b.rescue_opportunity}
                  </p>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-xs sm:grid-cols-5">
                <div>
                  <span className="text-slate-500">Batch Available</span>
                  <p className="font-bold text-slate-900 tabular-nums">
                    {b.available_quantity} {b.unit}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Local Demand</span>
                  <p className="font-semibold text-slate-800 tabular-nums">
                    {b.daily_demand.toFixed(1)}/day
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Est. Consumed</span>
                  <p className="font-semibold text-emerald-700 tabular-nums">
                    {b.estimated_consumed_before_expiry} {b.unit}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">
                    {b.is_expired ? 'Confirmed Wastage' : 'Est. Unused (Potential)'}
                  </span>
                  <p className="font-bold text-amber-700 tabular-nums">
                    {b.estimated_unused_quantity} {b.unit}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Potential Recovery</span>
                  <p className="font-bold text-teal-700 tabular-nums">
                    {b.potential_recovery_units} {b.unit}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex items-start gap-2 text-xs text-slate-600">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" />
                <p>{b.explanation}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
