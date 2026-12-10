import React, { useEffect, useState } from 'react'
import { Info } from 'lucide-react'
import {
  fetchFacilities,
  fetchMedicines,
  fetchStockouts,
} from '../api/client'
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusBadge,
} from '../components/StatusBadge'

export function StockoutPage({ refreshTrigger }) {
  const [predictions, setPredictions] = useState([])
  const [facilities, setFacilities] = useState([])
  const [medicines, setMedicines] = useState([])
  const [facilityFilter, setFacilityFilter] = useState('')
  const [medicineFilter, setMedicineFilter] = useState('')
  const [severityFilter, setSeverityFilter] = useState('')
  const [expandedKey, setExpandedKey] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [selectorError, setSelectorError] = useState(null)
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => {
    let current = true
    setSelectorError(null)
    Promise.all([fetchFacilities(), fetchMedicines()])
      .then(([facRes, medRes]) => {
        if (!current) return
        setFacilities(facRes.facilities || [])
        setMedicines(medRes.medicines || [])
      })
      .catch((err) => {
        if (current) setSelectorError(err?.response?.data?.detail || err.message || 'Failed to load stockout filters')
      })
    return () => { current = false }
  }, [refreshTrigger, retryCount])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    fetchStockouts({
      facility_id: facilityFilter || undefined,
      medicine_id: medicineFilter || undefined,
      severity: severityFilter || undefined,
    }, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setPredictions(res.predictions || [])
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err?.response?.data?.detail || err.message || 'Failed to load stockout predictions')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [refreshTrigger, retryCount, facilityFilter, medicineFilter, severityFilter])

  if (loading && predictions.length === 0) {
    return <LoadingState message="Calculating stockout forecasts..." />
  }
  if (error || selectorError) {
    return <ErrorState message={error || selectorError} onRetry={() => setRetryCount((count) => count + 1)} />
  }

  return (
    <div className="space-y-5">
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <select
          aria-label="Filter stockouts by facility"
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
          aria-label="Filter stockouts by medicine"
          value={medicineFilter}
          onChange={(e) => setMedicineFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 focus:border-teal-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1"
        >
          <option value="">All Medicines</option>
          {medicines.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter stockouts by risk tier"
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 focus:border-teal-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1"
        >
          <option value="">All Risk Tiers</option>
          <option value="Critical">Critical (0–3 days)</option>
          <option value="High">High (4–7 days)</option>
          <option value="Moderate">Moderate (8–14 days)</option>
          <option value="Low">Low (&gt;14 days)</option>
        </select>

        {(facilityFilter || medicineFilter || severityFilter) && (
          <button
            onClick={() => {
              setFacilityFilter('')
              setMedicineFilter('')
              setSeverityFilter('')
            }}
            className="text-xs font-semibold text-teal-700 hover:text-teal-800"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Predictions Table */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-sm font-bold text-avenza-navy">
              Stockout Runway Predictions ({predictions.length})
            </h2>
            <p className="text-xs text-slate-500">
              Weighted Moving Average demand with 7-day holdout MAE validation & incoming shipment simulation
            </p>
          </div>
          <span className="text-[11px] text-slate-500">
            Click any row to inspect calculation rationale
          </span>
        </div>

        {predictions.length === 0 ? (
          <EmptyState
            title="No predictions match your filters"
            description="Adjust the facility, medicine, or severity filters above."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-3 font-semibold">Medicine</th>
                  <th className="py-2.5 pr-3 font-semibold">Facility</th>
                  <th className="py-2.5 pr-3 font-semibold text-right">Usable Stock</th>
                  <th className="py-2.5 pr-3 font-semibold text-right">Pred. Demand/Day</th>
                  <th className="py-2.5 pr-3 font-semibold text-right">Holdout MAE</th>
                  <th className="py-2.5 pr-3 font-semibold text-right">Days Until Stockout</th>
                  <th className="py-2.5 pr-3 font-semibold">Stockout Date</th>
                  <th className="py-2.5 pr-3 font-semibold">Risk</th>
                  <th className="py-2.5 font-semibold">Suggested Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {predictions.map((p) => {
                  const key = `${p.facility_id}-${p.medicine_id}`
                  const isOpen = expandedKey === key
                  return (
                    <React.Fragment key={key}>
                      <tr
                        onClick={() => setExpandedKey(isOpen ? null : key)}
                        className="cursor-pointer hover:bg-slate-50"
                      >
                        <td className="py-2.5 pr-3 font-semibold text-slate-900">
                          {p.medicine_name}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-700">{p.facility_name}</td>
                        <td className="py-2.5 pr-3 text-right tabular-nums">
                          {p.usable_stock} {p.unit}
                          {(p.incoming_po_stock > 0 || p.incoming_transfer_stock > 0) && (
                            <span className="block text-[10px] text-teal-700">
                              +{p.incoming_po_stock + p.incoming_transfer_stock} incoming
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums font-medium">
                          {p.predicted_daily_demand.toFixed(1)}
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums text-slate-500">
                          {p.holdout_mae !== null ? `±${p.holdout_mae}` : '—'}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-bold tabular-nums">
                          {p.days_until_stockout !== null
                            ? `${p.days_until_stockout}d`
                            : 'Zero demand'}
                        </td>
                        <td className="py-2.5 pr-3 tabular-nums text-slate-600">
                          {p.expected_stockout_date || '—'}
                        </td>
                        <td className="py-2.5 pr-3">
                          <StatusBadge label={p.risk_level} />
                        </td>
                        <td className="py-2.5 text-slate-700">{p.suggested_action}</td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-slate-50/80">
                          <td colSpan={9} className="px-4 py-3 text-xs text-slate-700">
                            <div className="flex items-start gap-2">
                              <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                              <div>
                                <p className="font-semibold text-avenza-navy">
                                  Explainable Forecast Basis ({p.forecast_method})
                                </p>
                                <p className="mt-0.5 leading-relaxed">{p.explanation}</p>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
