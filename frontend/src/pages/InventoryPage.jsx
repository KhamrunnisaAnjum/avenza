import React, { useEffect, useState } from 'react'
import { ChevronRight, Search, X } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  addInventoryBatch,
  fetchConsumptionHistory,
  fetchFacilities,
  fetchInventory,
  logConsumption,
} from '../api/client'
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusBadge,
} from '../components/StatusBadge'

export function InventoryPage({ user, refreshTrigger }) {
  const canManageInventory =
    user?.role === 'Network Administrator' ||
    user?.role === 'Hospital Inventory Coordinator'
  const [items, setItems] = useState([])
  const [facilities, setFacilities] = useState([])
  const [facilityFilter, setFacilityFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [selectedItem, setSelectedItem] = useState(null)
  const [history, setHistory] = useState([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [batchQty, setBatchQty] = useState('')
  const [batchCode, setBatchCode] = useState('')
  const [batchExpiry, setBatchExpiry] = useState('')
  const [consQty, setConsQty] = useState('')
  const [actionMsg, setActionMsg] = useState(null)
  const [busyAction, setBusyAction] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [invRes, facRes] = await Promise.all([
        fetchInventory({
          facility_id: facilityFilter || undefined,
          status: statusFilter || undefined,
          search: search || undefined,
        }),
        fetchFacilities(),
      ])
      const nextItems = invRes.items || []
      setItems(nextItems)
      setSelectedItem((previous) => {
        if (!previous) return previous
        return nextItems.find((item) => item.facility_id === previous.facility_id && item.medicine_id === previous.medicine_id) || previous
      })
      setFacilities(facRes.facilities || [])
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || 'Failed to load inventory')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [refreshTrigger, facilityFilter, statusFilter])

  const handleSearchSubmit = (e) => {
    e.preventDefault()
    load()
  }

  const handleInspect = async (item) => {
    setSelectedItem(item)
    setActionMsg(null)
    setHistoryLoading(true)
    try {
      const res = await fetchConsumptionHistory(item.facility_id, item.medicine_id)
      setHistory(res.history || [])
    } catch (err) {
      setHistory([])
      setActionMsg(err?.response?.data?.detail || 'Failed to load consumption history.')
    } finally {
      setHistoryLoading(false)
    }
  }

  const handleAddBatch = async (e) => {
    e.preventDefault()
    if (!selectedItem) return
    setBusyAction(true)
    setActionMsg(null)
    try {
      const res = await addInventoryBatch({
        facility_id: selectedItem.facility_id,
        medicine_id: selectedItem.medicine_id,
        batch_number: batchCode,
        quantity: Number(batchQty),
        expiry_date: batchExpiry,
      })
      setActionMsg(res.message)
      setBatchQty('')
      setBatchCode('')
      setBatchExpiry('')
      await load()
    } catch (err) {
      setActionMsg(err?.response?.data?.detail || 'Failed to add batch.')
    } finally {
      setBusyAction(false)
    }
  }

  const handleLogConsumption = async (e) => {
    e.preventDefault()
    if (!selectedItem) return
    setBusyAction(true)
    setActionMsg(null)
    try {
      const res = await logConsumption({
        facility_id: selectedItem.facility_id,
        medicine_id: selectedItem.medicine_id,
        quantity_consumed: Number(consQty),
      })
      setActionMsg(res.message)
      setConsQty('')
      const hist = await fetchConsumptionHistory(
        selectedItem.facility_id,
        selectedItem.medicine_id
      )
      setHistory(hist.history || [])
      await load()
    } catch (err) {
      setActionMsg(err?.response?.data?.detail || 'Failed to log consumption.')
    } finally {
      setBusyAction(false)
    }
  }

  if (loading && items.length === 0) return <LoadingState message="Loading batch inventory..." />
  if (error) return <ErrorState message={error} onRetry={load} />

  return (
    <div className="space-y-5">
      {/* Search & Filters */}
      <form
        onSubmit={handleSearchSubmit}
        className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            aria-label="Search inventory"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search medicine, category, or facility..."
            className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-xs focus:border-teal-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1"
          />
        </div>
        <select
          aria-label="Filter inventory by facility"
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
          aria-label="Filter inventory by stock status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 focus:border-teal-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1"
        >
          <option value="">All Statuses</option>
          <option value="Critical">Critical (0–3d)</option>
          <option value="High">High (4–7d)</option>
          <option value="Moderate">Moderate (8–14d)</option>
          <option value="Low">Low (&gt;14d)</option>
        </select>
        <button
          type="submit"
          className="rounded-lg bg-avenza-navy px-4 py-2 text-xs font-semibold text-white hover:bg-avenza-slate"
        >
          Apply
        </button>
      </form>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Inventory Table */}
        <div
          className={`${
            selectedItem ? 'xl:col-span-7' : 'xl:col-span-12'
          } rounded-xl border border-slate-200 bg-white p-5 shadow-sm`}
        >
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-avenza-navy">
              Medicine Inventory ({items.length} records)
            </h2>
            <p className="text-xs text-slate-500">
              Select a medicine to inspect batches and 30-day consumption history
            </p>
          </div>

          {items.length === 0 ? (
            <EmptyState
              title="No matching inventory records"
              description="Try clearing your search term or selecting a different facility filter."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-3 font-semibold">Medicine</th>
                    <th className="py-2.5 pr-3 font-semibold">Facility</th>
                    <th className="py-2.5 pr-3 font-semibold text-right">Usable</th>
                    <th className="py-2.5 pr-3 font-semibold text-right">Incoming</th>
                    <th className="py-2.5 pr-3 font-semibold text-right">Batches</th>
                    <th className="py-2.5 pr-3 font-semibold">Earliest Expiry</th>
                    <th className="py-2.5 pr-3 font-semibold text-right">Avg/Day</th>
                    <th className="py-2.5 pr-2 font-semibold">Status</th>
                    <th className="py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item) => {
                    const isSelected =
                      selectedItem &&
                      selectedItem.facility_id === item.facility_id &&
                      selectedItem.medicine_id === item.medicine_id
                    const incoming =
                      item.incoming_po_stock + item.incoming_transfer_stock
                    return (
                      <tr
                        key={`${item.facility_id}-${item.medicine_id}`}
                        onClick={() => handleInspect(item)}
                        className={`cursor-pointer transition-colors hover:bg-slate-50 ${
                          isSelected ? 'bg-teal-50/50' : ''
                        }`}
                      >
                        <td className="py-2.5 pr-3">
                          <button
                            type="button"
                            aria-label={`Inspect ${item.medicine_name} at ${item.facility_name}`}
                            className="rounded text-left font-semibold text-slate-900 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
                            onClick={(event) => {
                              event.stopPropagation()
                              handleInspect(item)
                            }}
                          >
                            {item.medicine_name}
                          </button>
                          <p className="text-[11px] text-slate-500">{item.category}</p>
                        </td>
                        <td className="py-2.5 pr-3 text-slate-700">
                          {item.facility_name}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-semibold tabular-nums">
                          {item.usable_stock} {item.unit}
                          {item.expired_stock > 0 && (
                            <span className="block text-[10px] text-red-700">
                              ({item.expired_stock} expired)
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums text-teal-700">
                          {incoming > 0 ? `+${incoming}` : '—'}
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums">
                          {item.batch_count}
                        </td>
                        <td className="py-2.5 pr-3 tabular-nums text-slate-600">
                          {item.earliest_expiry_date || 'None usable'}
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums">
                          {item.average_daily_consumption.toFixed(1)}
                        </td>
                        <td className="py-2.5 pr-2">
                          <StatusBadge label={item.stock_status} />
                        </td>
                        <td className="py-2.5 text-slate-400">
                          <ChevronRight className="h-4 w-4" />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Batch & Consumption Inspection Panel */}
        {selectedItem && (
          <div className="xl:col-span-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-avenza-navy">
                  {selectedItem.medicine_name}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedItem.facility_name} · {selectedItem.usable_stock}{' '}
                  {selectedItem.unit} usable
                </p>
              </div>
              <button
                onClick={() => setSelectedItem(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close batch inspector"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-700 mb-2">
                Batch-Level Breakdown
              </h4>
              <div className="space-y-2">
                {selectedItem.batches.map((b) => (
                  <div
                    key={b.id}
                    className={`rounded-lg border p-3 text-xs ${
                      b.is_expired
                        ? 'border-red-200 bg-red-50/70'
                        : b.days_remaining <= 25
                        ? 'border-amber-200 bg-amber-50/60'
                        : 'border-slate-200 bg-slate-50/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-slate-900">
                        {b.batch_number}
                      </span>
                      <StatusBadge
                        label={
                          b.is_expired
                            ? 'Expired'
                            : b.days_remaining <= 25
                            ? 'Warning'
                            : 'Healthy'
                        }
                      />
                    </div>
                    <div className="mt-1.5 flex flex-wrap justify-between gap-2 text-[11px] text-slate-600">
                      <span>
                        Qty: <strong>{b.quantity}</strong> {b.unit}
                      </span>
                      <span>Received: {b.received_date}</span>
                      <span>
                        Expires: <strong>{b.expiry_date}</strong> ({b.days_remaining}d)
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-700 mb-2">
                30-Day Historical Consumption ({selectedItem.unit}/day)
              </h4>
              {historyLoading ? (
                <LoadingState message="Loading consumption series..." />
              ) : (
                <div className="h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={history}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis
                        dataKey="consumption_date"
                        tick={{ fontSize: 10 }}
                        tickFormatter={(v) => v.slice(5)}
                      />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar
                        dataKey="quantity_consumed"
                        name="Consumed"
                        fill="#0D9488"
                        radius={[3, 3, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {canManageInventory && (
              <div className="border-t border-slate-100 pt-4 space-y-3">
                {actionMsg && (
                  <p className="rounded-md bg-teal-50 px-3 py-1.5 text-[11px] font-medium text-teal-800">
                    {actionMsg}
                  </p>
                )}
                <form onSubmit={handleLogConsumption} className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Update Today&apos;s Consumption ({selectedItem.unit})
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      required
                      value={consQty}
                      onChange={(e) => setConsQty(e.target.value)}
                      placeholder="e.g. 24"
                      className="flex-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={busyAction}
                      className="rounded-md bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                      Save
                    </button>
                  </div>
                </form>

                <form onSubmit={handleAddBatch} className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Receive New Batch
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      type="text"
                      required
                      value={batchCode}
                      onChange={(e) => setBatchCode(e.target.value)}
                      placeholder="Batch #"
                      className="rounded-md border border-slate-200 px-2 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      min="1"
                      required
                      value={batchQty}
                      onChange={(e) => setBatchQty(e.target.value)}
                      placeholder="Qty"
                      className="rounded-md border border-slate-200 px-2 py-1.5 text-xs"
                    />
                    <input
                      type="date"
                      required
                      value={batchExpiry}
                      onChange={(e) => setBatchExpiry(e.target.value)}
                      className="rounded-md border border-slate-200 px-2 py-1.5 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    Add Batch to Inventory
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
