import React, { useEffect, useState } from 'react'
import { Edit2, Plus } from 'lucide-react'
import { createSupplier, fetchSuppliers, updateSupplier } from '../api/client'
import { ErrorState, LoadingState } from '../components/StatusBadge'

export function SuppliersPage({ refreshTrigger, onGlobalRefresh }) {
  const [suppliers, setSuppliers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [toast, setToast] = useState(null)

  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [name, setName] = useState('')
  const [leadTime, setLeadTime] = useState(4)
  const [reliability, setReliability] = useState(0.95)
  const [busy, setBusy] = useState(false)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchSuppliers()
      setSuppliers(res.suppliers || [])
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || 'Failed to load suppliers')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [refreshTrigger])

  const openAdd = () => {
    setEditingId(null)
    setName('')
    setLeadTime(4)
    setReliability(0.95)
    setShowForm(true)
  }

  const openEdit = (sup) => {
    setEditingId(sup.id)
    setName(sup.name)
    setLeadTime(sup.lead_time_days)
    setReliability(sup.reliability_score)
    setShowForm(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setToast(null)
    try {
      if (editingId) {
        const res = await updateSupplier(editingId, {
          name,
          lead_time_days: Number(leadTime),
          reliability_score: Number(reliability),
        })
        setToast({ type: 'success', text: res.message })
      } else {
        const res = await createSupplier({
          name,
          lead_time_days: Number(leadTime),
          reliability_score: Number(reliability),
        })
        setToast({ type: 'success', text: res.message })
      }
      setShowForm(false)
      await load()
      onGlobalRefresh?.()
    } catch (err) {
      setToast({ type: 'error', text: err?.response?.data?.detail || 'Save failed.' })
    } finally {
      setBusy(false)
    }
  }

  if (loading && suppliers.length === 0) return <LoadingState message="Loading suppliers..." />
  if (error) return <ErrorState message={error} onRetry={load} />

  return (
    <div className="space-y-5">
      {toast && (
        <div
          className={`rounded-lg border px-4 py-2.5 text-xs font-medium ${
            toast.type === 'success'
              ? 'border-teal-200 bg-teal-50 text-teal-900'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {toast.text}
        </div>
      )}

      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Pharmaceutical Suppliers &amp; Lead Times
          </h2>
          <p className="text-xs text-slate-500">
            Configure lead times used directly in AVENZA reorder-point calculations
          </p>
        </div>
        <button
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Supplier
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200/80 bg-white p-5 space-y-4"
        >
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {editingId ? 'Edit Supplier' : 'Add Pharmaceutical Supplier'}
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Supplier Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Lead Time (days)
              </label>
              <input
                type="number"
                min="1"
                max="90"
                required
                value={leadTime}
                onChange={(e) => setLeadTime(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Reliability Score (0.0 – 1.0)
              </label>
              <input
                type="number"
                min="0"
                max="1"
                step="0.01"
                required
                value={reliability}
                onChange={(e) => setReliability(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {busy ? 'Saving...' : 'Save Supplier'}
            </button>
          </div>
        </form>
      )}

      <section className="rounded-xl border border-slate-200/80 bg-white p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-4 font-medium">Supplier</th>
                <th className="py-2 pr-4 font-medium text-right">Lead Time</th>
                <th className="py-2 pr-4 font-medium text-right">Reliability</th>
                <th className="py-2 pr-4 font-medium text-right">Catalog Medicines</th>
                <th className="py-2 pr-4 font-medium text-right">Purchase Orders</th>
                <th className="py-2 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {suppliers.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 pr-4 font-medium text-slate-900">{s.name}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums font-semibold">
                    {s.lead_time_days} days
                  </td>
                  <td className="py-2.5 pr-4 text-right tabular-nums text-emerald-700">
                    {Math.round(s.reliability_score * 100)}%
                  </td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">{s.medicines_count}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">{s.orders_count}</td>
                  <td className="py-2.5 text-right">
                    <button
                      onClick={() => openEdit(s)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800"
                    >
                      <Edit2 className="h-3 w-3" />
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
