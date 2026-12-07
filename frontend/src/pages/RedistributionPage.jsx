import React, { useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  Check,
  Info,
  ShieldAlert,
  X,
} from 'lucide-react'
import {
  approveTransfer,
  fetchFacilities,
  fetchRedistribution,
  rejectTransfer,
} from '../api/client'
import { NetworkGraph } from '../components/NetworkGraph'
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusBadge,
} from '../components/StatusBadge'

export function RedistributionPage({ user, refreshTrigger, onGlobalRefresh }) {
  const canRespond =
    user?.role === 'Network Administrator' ||
    user?.role === 'Hospital Inventory Coordinator'
  const [data, setData] = useState(null)
  const [facilities, setFacilities] = useState([])
  const [activeTab, setActiveTab] = useState('feasible')
  const [busyKey, setBusyKey] = useState(null)
  const [toast, setToast] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [res, facRes] = await Promise.all([fetchRedistribution(), fetchFacilities()])
      setData(res)
      setFacilities(facRes.facilities || [])
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || 'Failed to load redistributions')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [refreshTrigger])

  const handleAction = async (rec, action) => {
    setBusyKey(rec.recommendation_key)
    setToast(null)
    try {
      const payload = {
        donor_facility_id: rec.donor_facility_id,
        receiver_facility_id: rec.receiver_facility_id,
        medicine_id: rec.medicine_id,
        batch_id: rec.batch_id,
        quantity: rec.transfer_quantity,
        estimated_arrival: rec.estimated_arrival_date,
        rationale: rec.explanation,
      }
      const res =
        action === 'approve'
          ? await approveTransfer(payload)
          : await rejectTransfer(payload)
      setToast({ type: 'success', text: res.message })
      await load()
      onGlobalRefresh?.()
    } catch (err) {
      setToast({
        type: 'error',
        text: err?.response?.data?.detail || err.message || 'Action failed',
      })
    } finally {
      setBusyKey(null)
    }
  }

  if (loading && !data) {
    return <LoadingState message="Evaluating network transfer feasibility..." />
  }
  if (error) return <ErrorState message={error} onRetry={load} />
  if (!data) return null

  const simActive = data.simulation_active

  return (
    <div className="space-y-5">
      {facilities.length > 1 && (
        <NetworkGraph
          facilities={facilities}
          feasibleTransfers={data.feasible_recommendations}
          infeasibleTransfers={data.infeasible_candidates}
        />
      )}

      {toast && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setActiveTab('feasible')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'feasible'
                ? 'bg-avenza-navy text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            Feasible Recommendations ({data.feasible_recommendations.length})
          </button>
          <button
            onClick={() => setActiveTab('infeasible')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'infeasible'
                ? 'bg-avenza-navy text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            Blocked / Infeasible Checks ({data.infeasible_candidates.length})
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'history'
                ? 'bg-avenza-navy text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            Transfer History Log ({data.transfer_history.length})
          </button>
        </div>

        {simActive && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-amber-900">
            <AlertCircle className="h-3.5 w-3.5" />
            Simulated mode: reset simulation before committing transfers
          </span>
        )}
        {!canRespond && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-medium text-slate-600">
            <AlertCircle className="h-3.5 w-3.5" />
            Read-only: Network Administrator or Hospital Coordinator required to approve/reject
          </span>
        )}
      </div>

      {/* Feasible Recommendations */}
      {activeTab === 'feasible' &&
        (data.feasible_recommendations.length === 0 ? (
          <EmptyState
            title="No pending feasible transfers"
            description="All eligible shortages are covered or no surplus donor batches currently satisfy safety-stock and transit rules."
          />
        ) : (
          <div className="space-y-4">
            {data.feasible_recommendations.map((rec) => (
              <div
                key={rec.recommendation_key}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-avenza-navy">
                        {rec.medicine_name}
                      </h3>
                      <StatusBadge label="Feasible" />
                      {rec.expiry_rescue_units > 0 && (
                        <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          Rescues {rec.expiry_rescue_units} near-expiry {rec.unit}
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-700">
                      <span className="font-semibold">{rec.donor_facility_name}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-teal-600" />
                      <span className="font-semibold text-teal-800">
                        {rec.receiver_facility_name}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono text-[11px] text-slate-600">
                        Batch {rec.batch_number} (exp {rec.batch_expiry_date})
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleAction(rec, 'reject')}
                      disabled={busyKey === rec.recommendation_key || simActive || !canRespond}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </button>
                    <button
                      onClick={() => handleAction(rec, 'approve')}
                      disabled={busyKey === rec.recommendation_key || simActive || !canRespond}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {busyKey === rec.recommendation_key
                        ? 'Processing...'
                        : `Approve ${rec.transfer_quantity} ${rec.unit}`}
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3.5 text-xs sm:grid-cols-3 lg:grid-cols-6">
                  <div>
                    <span className="text-slate-500">Transfer Qty</span>
                    <p className="font-bold text-teal-700 tabular-nums">
                      {rec.transfer_quantity} {rec.unit}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Donor Remaining</span>
                    <p className="font-semibold text-slate-900 tabular-nums">
                      {rec.donor_remaining_stock} {rec.unit}
                      <span className="block text-[10px] text-slate-500">
                        Safety: {rec.donor_safety_stock}
                      </span>
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Receiver Shortage</span>
                    <p className="font-semibold text-red-700 tabular-nums">
                      {rec.receiver_shortage_quantity} {rec.unit}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Estimated Arrival</span>
                    <p className="font-semibold text-slate-900 tabular-nums">
                      {rec.estimated_arrival_date}
                      <span className="block text-[10px] text-slate-500">
                        {rec.estimated_transport_days}d transit
                      </span>
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Receiver Stockout</span>
                    <p className="font-semibold text-red-700 tabular-nums">
                      {rec.receiver_stockout_date || '—'}
                      <span className="block text-[10px] text-slate-500">
                        {rec.receiver_days_until_stockout}d left
                      </span>
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Batch Shelf Life</span>
                    <p className="font-semibold text-slate-900 tabular-nums">
                      {rec.batch_days_remaining}d left
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex items-start gap-2 text-xs text-slate-600">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" />
                  <p>{rec.explanation}</p>
                </div>
              </div>
            ))}
          </div>
        ))}

      {/* Blocked / Infeasible Candidates */}
      {activeTab === 'infeasible' &&
        (data.infeasible_candidates.length === 0 ? (
          <EmptyState
            title="No blocked candidate transfers"
            description="No near-miss transfers violated safety stock, expiry, or transit timing constraints."
          />
        ) : (
          <div className="space-y-3">
            {data.infeasible_candidates.map((rec) => (
              <div
                key={`inf-${rec.recommendation_key}`}
                className="rounded-xl border border-red-200/80 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {rec.medicine_name} ·{' '}
                      <span className="font-mono text-xs text-slate-600">
                        {rec.batch_number}
                      </span>
                    </p>
                    <p className="text-xs text-slate-600">
                      {rec.donor_facility_name} → {rec.receiver_facility_name}
                    </p>
                  </div>
                  <StatusBadge label="Infeasible" />
                </div>
                <div className="mt-2.5 flex items-start gap-2 rounded-lg bg-red-50/70 p-3 text-xs text-red-900">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                  <ul className="list-disc pl-4 space-y-0.5">
                    {rec.rejection_reasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        ))}

      {/* Transfer History */}
      {activeTab === 'history' &&
        (data.transfer_history.length === 0 ? (
          <EmptyState
            title="No transfers executed yet"
            description="Approve or reject a feasible transfer proposal to record an auditable supply action."
          />
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-3 font-semibold">ID</th>
                  <th className="py-2.5 pr-3 font-semibold">Medicine</th>
                  <th className="py-2.5 pr-3 font-semibold">Donor → Receiver</th>
                  <th className="py-2.5 pr-3 font-semibold">Batch</th>
                  <th className="py-2.5 pr-3 font-semibold text-right">Quantity</th>
                  <th className="py-2.5 pr-3 font-semibold">Est. Arrival</th>
                  <th className="py-2.5 pr-3 font-semibold">Status</th>
                  <th className="py-2.5 font-semibold">Rationale</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.transfer_history.map((tr) => (
                  <tr key={tr.id}>
                    <td className="py-2.5 pr-3 font-mono text-slate-500">#{tr.id}</td>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">
                      {tr.medicine_name}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-700">
                      {tr.donor_facility_name} → {tr.receiver_facility_name}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px]">
                      {tr.batch_number}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-semibold tabular-nums">
                      {tr.quantity} {tr.unit}
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums">{tr.estimated_arrival}</td>
                    <td className="py-2.5 pr-3">
                      <StatusBadge label={tr.status} />
                    </td>
                    <td className="py-2.5 text-slate-600 max-w-xs truncate" title={tr.rationale}>
                      {tr.rationale}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
    </div>
  )
}
