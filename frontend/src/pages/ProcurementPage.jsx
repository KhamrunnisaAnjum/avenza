import React, { useEffect, useState } from 'react'
import { AlertCircle, CheckCircle2, Info, ShoppingCart } from 'lucide-react'
import {
  createPurchaseOrder,
  fetchProcurement,
  updatePurchaseOrderStatus,
} from '../api/client'
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusBadge,
} from '../components/StatusBadge'

export function ProcurementPage({ user, refreshTrigger, onGlobalRefresh }) {
  const canConfirmPO =
    user?.role === 'Network Administrator' || user?.role === 'Procurement Officer'
  const [data, setData] = useState(null)
  const [busyKey, setBusyKey] = useState(null)
  const [toast, setToast] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchProcurement()
      setData(res)
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || 'Failed to load procurement plan')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [refreshTrigger])

  const handleConfirmOrder = async (rec) => {
    const key = `${rec.facility_id}-${rec.medicine_id}`
    setBusyKey(key)
    setToast(null)
    try {
      const res = await createPurchaseOrder({
        facility_id: rec.facility_id,
        medicine_id: rec.medicine_id,
        supplier_id: rec.supplier_id,
        quantity: rec.recommended_order_quantity,
        rationale: rec.explanation,
      })
      setToast({ type: 'success', text: res.message })
      await load()
      onGlobalRefresh?.()
    } catch (err) {
      setToast({
        type: 'error',
        text: err?.response?.data?.detail || err.message || 'Failed to create purchase order',
      })
    } finally {
      setBusyKey(null)
    }
  }

  const handleUpdateOrderStatus = async (po, status) => {
    if (
      status === 'received' &&
      !window.confirm(`Record delivery of ${po.quantity} ${po.unit} of ${po.medicine_name} into ${po.facility_name} inventory?`)
    ) {
      return
    }
    setBusyKey(`po-${po.id}`)
    setToast(null)
    try {
      const res = await updatePurchaseOrderStatus(po.id, status)
      setToast({ type: 'success', text: res.message })
      await load()
      onGlobalRefresh?.()
    } catch (err) {
      setToast({
        type: 'error',
        text: err?.response?.data?.detail || 'Failed to update purchase order',
      })
    } finally {
      setBusyKey(null)
    }
  }

  if (loading && !data) {
    return <LoadingState message="Calculating reorder points & procurement plan..." />
  }
  if (error) return <ErrorState message={error} onRetry={load} />
  if (!data) return null

  const simActive = data.simulation_active

  return (
    <div className="space-y-6">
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

      {/* Formula Callout */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs shadow-sm">
        <div>
          <p className="font-bold text-avenza-navy">
            Reorder Point Methodology (Net of Redistribution &amp; In-Transit Stock)
          </p>
          <p className="mt-0.5 text-slate-600">
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px]">
              Reorder Point = (Average Daily Demand × Supplier Lead Time) + Safety Stock
            </code>{' '}
            — AVENZA subtracts active POs, approved transfers, and feasible peer redistributions before recommending external orders.
          </p>
        </div>
        {simActive && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-amber-900">
            <AlertCircle className="h-3.5 w-3.5" />
            Simulated mode: reset simulation before confirming POs
          </span>
        )}
        {!canConfirmPO && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-medium text-slate-600">
            <AlertCircle className="h-3.5 w-3.5" />
            Read-only: Procurement Officer or Network Administrator required to confirm POs
          </span>
        )}
      </div>

      {/* Procurement Recommendations */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold text-avenza-navy">
          Procurement Recommendations ({data.recommendations.length})
        </h2>

        {data.recommendations.length === 0 ? (
          <EmptyState
            title="All facility stocks exceed reorder thresholds"
            description="No external supplier purchase orders are currently needed."
          />
        ) : (
          data.recommendations.map((rec) => {
            const key = `${rec.facility_id}-${rec.medicine_id}`
            const incomingTotal =
              rec.incoming_po_stock +
              rec.incoming_transfer_stock +
              rec.feasible_redistribution_in
            return (
              <div
                key={key}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-avenza-navy">
                        {rec.medicine_name}
                      </h3>
                      <StatusBadge label={rec.priority} />
                      {rec.avoided_via_redistribution_units > 0 && (
                        <span className="rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
                          {rec.avoided_via_redistribution_units} {rec.unit} avoided via
                          redistribution
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      <strong>{rec.facility_name}</strong> · Supplier: {rec.supplier_name}{' '}
                      ({rec.supplier_lead_time_days}d lead time,{' '}
                      {Math.round(rec.supplier_reliability_score * 100)}% reliability)
                    </p>
                  </div>

                  {rec.recommended_order_quantity > 0 ? (
                    <button
                      onClick={() => handleConfirmOrder(rec)}
                      disabled={busyKey === key || simActive || !canConfirmPO}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                      <ShoppingCart className="h-3.5 w-3.5" />
                      {busyKey === key
                        ? 'Submitting...'
                        : `Confirm PO (${rec.recommended_order_quantity} ${rec.unit})`}
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Covered by Redistribution
                    </span>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-xs sm:grid-cols-3 lg:grid-cols-6">
                  <div>
                    <span className="text-slate-500">Current Usable</span>
                    <p className="font-bold text-slate-900 tabular-nums">
                      {rec.current_usable_stock} {rec.unit}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Forecast Horizon</span>
                    <p className="font-semibold text-slate-800 tabular-nums">
                      {rec.forecast_horizon_demand} {rec.unit}
                      <span className="block text-[10px] text-slate-500">
                        {rec.predicted_daily_demand.toFixed(1)}/day
                      </span>
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Reorder Point</span>
                    <p className="font-semibold text-slate-900 tabular-nums">
                      {rec.reorder_point} {rec.unit}
                      <span className="block text-[10px] text-slate-500">
                        Safety: {rec.safety_stock}
                      </span>
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Incoming + Peers</span>
                    <p className="font-semibold text-teal-700 tabular-nums">
                      +{incomingTotal} {rec.unit}
                      <span className="block text-[10px] text-slate-500">
                        PO {rec.incoming_po_stock} · Tr {rec.incoming_transfer_stock} · Peer{' '}
                        {rec.feasible_redistribution_in}
                      </span>
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Supplier Lead Time</span>
                    <p className="font-semibold text-slate-900 tabular-nums">
                      {rec.supplier_lead_time_days} days
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Recommended Order</span>
                    <p className="font-bold text-avenza-navy tabular-nums">
                      {rec.recommended_order_quantity} {rec.unit}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex items-start gap-2 text-xs text-slate-600">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" />
                  <p>{rec.explanation}</p>
                </div>
              </div>
            )
          })
        )}
      </section>

      {/* Active Purchase Orders Table */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-bold text-avenza-navy mb-3">
          Purchase Orders ({data.purchase_orders.length})
        </h3>
        {data.purchase_orders.length === 0 ? (
          <EmptyState
            title="No purchase orders recorded"
            description="Confirm a recommended purchase order above to schedule supplier replenishment."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-3 font-semibold">PO #</th>
                  <th className="py-2.5 pr-3 font-semibold">Facility</th>
                  <th className="py-2.5 pr-3 font-semibold">Medicine</th>
                  <th className="py-2.5 pr-3 font-semibold">Supplier</th>
                  <th className="py-2.5 pr-3 font-semibold text-right">Quantity</th>
                  <th className="py-2.5 pr-3 font-semibold">Expected Delivery</th>
                  <th className="py-2.5 pr-3 font-semibold">Status</th>
                  <th className="py-2.5 pr-3 font-semibold">Notes</th>
                  {canConfirmPO && <th className="py-2.5 font-semibold text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.purchase_orders.map((po) => (
                  <tr key={po.id}>
                    <td className="py-2.5 pr-3 font-mono text-slate-500">PO-{po.id}</td>
                    <td className="py-2.5 pr-3 font-medium text-slate-900">
                      {po.facility_name}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-800">{po.medicine_name}</td>
                    <td className="py-2.5 pr-3 text-slate-600">{po.supplier_name}</td>
                    <td className="py-2.5 pr-3 text-right font-semibold tabular-nums">
                      {po.quantity} {po.unit}
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums">{po.expected_delivery}</td>
                    <td className="py-2.5 pr-3">
                      <StatusBadge label={po.status} />
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600 max-w-xs truncate" title={po.rationale}>
                      {po.rationale}
                    </td>
                    {canConfirmPO && (
                      <td className="py-2.5 text-right whitespace-nowrap space-x-2">
                        {(po.status === 'ordered' || po.status === 'pending') && (
                          <>
                            <button
                              onClick={() => handleUpdateOrderStatus(po, 'received')}
                              disabled={busyKey === `po-${po.id}`}
                              className="text-xs font-semibold text-teal-700 hover:text-teal-800 disabled:opacity-50"
                            >
                              Mark Received
                            </button>
                            <button
                              onClick={() => handleUpdateOrderStatus(po, 'cancelled')}
                              disabled={busyKey === `po-${po.id}`}
                              className="text-xs font-medium text-slate-500 hover:text-rose-700 disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          </>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
