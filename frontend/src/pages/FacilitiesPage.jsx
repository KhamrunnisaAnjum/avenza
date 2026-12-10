import React, { useEffect, useState } from 'react'
import { Building2, Edit2, MapPin, Phone, Plus } from 'lucide-react'
import {
  createFacility,
  fetchFacilities,
  fetchFacilityDetail,
  fetchRedistribution,
  updateFacility,
} from '../api/client'
import { NetworkGraph } from '../components/NetworkGraph'
import { ErrorState, LoadingState, StatusBadge } from '../components/StatusBadge'

export function FacilitiesPage({ user, refreshTrigger, onGlobalRefresh }) {
  const isAdmin = user?.role === 'Network Administrator'
  const [facilities, setFacilities] = useState([])
  const [transfers, setTransfers] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [detail, setDetail] = useState(null)
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [error, setError] = useState(null)
  const [toast, setToast] = useState(null)

  const [showForm, setShowForm] = useState(false)
  const [editingFacId, setEditingFacId] = useState(null)
  const [facName, setFacName] = useState('')
  const [facType, setFacType] = useState('Tertiary Hospital')
  const [facLoc, setFacLoc] = useState('')
  const [facContact, setFacContact] = useState('')
  const [busySave, setBusySave] = useState(false)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [facRes, redRes] = await Promise.all([
        fetchFacilities(),
        fetchRedistribution(),
      ])
      setFacilities(facRes.facilities || [])
      setTransfers(redRes.feasible_recommendations || [])
      if (facRes.facilities?.length > 0) {
        const targetId = selectedId || facRes.facilities[0].id
        setSelectedId(targetId)
        const det = await fetchFacilityDetail(targetId)
        setDetail(det)
      }
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || 'Network error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [refreshTrigger])

  const handleSelectFacility = async (id) => {
    setSelectedId(id)
    setDetailLoading(true)
    try {
      const det = await fetchFacilityDetail(id)
      setDetail(det)
    } finally {
      setDetailLoading(false)
    }
  }

  const openAddFacility = () => {
    setEditingFacId(null)
    setFacName('')
    setFacType('Community Hospital')
    setFacLoc('')
    setFacContact('')
    setShowForm(true)
  }

  const openEditFacility = (fac, e) => {
    e.stopPropagation()
    setEditingFacId(fac.id)
    setFacName(fac.name)
    setFacType(fac.facility_type)
    setFacLoc(fac.location)
    setFacContact(fac.contact_information)
    setShowForm(true)
  }

  const handleSaveFacility = async (e) => {
    e.preventDefault()
    setBusySave(true)
    setToast(null)
    try {
      const payload = {
        name: facName,
        facility_type: facType,
        location: facLoc,
        contact_information: facContact,
      }
      const res = editingFacId
        ? await updateFacility(editingFacId, payload)
        : await createFacility(payload)
      setToast({ type: 'success', text: res.message })
      setShowForm(false)
      await load()
      onGlobalRefresh?.()
    } catch (err) {
      setToast({ type: 'error', text: err?.response?.data?.detail || 'Save failed.' })
    } finally {
      setBusySave(false)
    }
  }

  const handleToggleActive = async (fac, e) => {
    e.stopPropagation()
    if (!window.confirm(`${fac.is_active ? 'Deactivate' : 'Activate'} ${fac.name}?`)) return
    setToast(null)
    try {
      const res = await updateFacility(fac.id, { is_active: !fac.is_active })
      setToast({ type: 'success', text: res.message })
      await load()
      onGlobalRefresh?.()
    } catch (err) {
      setToast({ type: 'error', text: err?.response?.data?.detail || 'Update failed.' })
    }
  }

  if (loading) return <LoadingState message="Loading facility network..." />
  if (error) return <ErrorState message={error} onRetry={load} />

  // Normalize lat/lon coordinates to SVG map viewport (620 x 290)
  const lats = facilities.map((f) => f.latitude)
  const lons = facilities.map((f) => f.longitude)
  const minLat = Math.min(...lats) - 0.03
  const maxLat = Math.max(...lats) + 0.03
  const minLon = Math.min(...lons) - 0.04
  const maxLon = Math.max(...lons) + 0.04

  const project = (lat, lon) => {
    const x = 60 + ((lon - minLon) / (maxLon - minLon || 1)) * 500
    const y = 240 - ((lat - minLat) / (maxLat - minLat || 1)) * 190
    return { x, y }
  }

  const posMap = Object.fromEntries(
    facilities.map((f) => [f.id, project(f.latitude, f.longitude)])
  )

  const uniqueCorridors = []
  const seenPairs = new Set()
  for (const t of transfers) {
    const k = `${t.donor_facility_id}-${t.receiver_facility_id}`
    if (!seenPairs.has(k)) {
      seenPairs.add(k)
      uniqueCorridors.push(t)
    }
  }

  const statusNodeColor = {
    Critical: '#B91C1C',
    Watch: '#D97706',
    Healthy: '#059669',
  }

  return (
    <div className="space-y-6">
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

      {isAdmin && (
        <div className="flex justify-end">
          <button
            onClick={openAddFacility}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Hospital
          </button>
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSaveFacility}
          className="rounded-xl border border-slate-200/80 bg-white p-5 space-y-4"
        >
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {editingFacId ? 'Edit Hospital Details' : 'Add New Hospital'}
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="text"
              required
              value={facName}
              onChange={(e) => setFacName(e.target.value)}
              placeholder="Hospital Name"
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              value={facType}
              onChange={(e) => setFacType(e.target.value)}
              placeholder="Facility Type"
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              value={facLoc}
              onChange={(e) => setFacLoc(e.target.value)}
              placeholder="Location / District"
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              value={facContact}
              onChange={(e) => setFacContact(e.target.value)}
              placeholder="Contact Email / Desk"
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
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
              disabled={busySave}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {busySave ? 'Saving...' : 'Save Hospital'}
            </button>
          </div>
        </form>
      )}

      {/* Interactive Geographic Supply Network Map */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <NetworkGraph
            facilities={facilities}
            feasibleTransfers={transfers}
            selectedFacilityId={selectedId}
            onSelectFacility={handleSelectFacility}
          />
        </div>

        {/* Selected Facility Inspector */}
        <div className="xl:col-span-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          {detailLoading || !detail ? (
            <LoadingState message="Loading facility details..." />
          ) : (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-avenza-navy" />
                    <h3 className="text-sm font-bold text-avenza-navy">
                      {detail.facility.name}
                    </h3>
                  </div>
                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5" />
                    {detail.facility.facility_type} · {detail.facility.location} (
                    {detail.facility.latitude.toFixed(3)},{' '}
                    {detail.facility.longitude.toFixed(3)})
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                    <Phone className="h-3 w-3" />
                    {detail.facility.contact_information}
                  </p>
                </div>
                <StatusBadge label={detail.facility.status} />
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-center text-xs">
                <div>
                  <span className="text-slate-500">Usable Units</span>
                  <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                    {detail.facility.total_usable_units}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Critical / High</span>
                  <p className="mt-0.5 text-base font-bold text-red-700 tabular-nums">
                    {detail.facility.critical_shortages} / {detail.facility.high_shortages}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Surplus Meds</span>
                  <p className="mt-0.5 text-base font-bold text-emerald-700 tabular-nums">
                    {detail.facility.surplus_medicines}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">
                  Top Urgent Medicines at Facility
                </p>
                <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {detail.stockout_predictions.slice(0, 6).map((p) => (
                    <div
                      key={p.medicine_id}
                      className="flex items-center justify-between px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-medium text-slate-800">{p.medicine_name}</p>
                        <p className="text-[11px] text-slate-500">
                          {p.usable_stock} {p.unit} · {p.predicted_daily_demand}/day
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold tabular-nums text-slate-700">
                          {p.days_until_stockout !== null
                            ? `${p.days_until_stockout}d`
                            : 'No demand'}
                        </span>
                        <StatusBadge label={p.risk_level} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Network Facility Directory Table */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-bold text-avenza-navy mb-3">
          Connected Healthcare Facilities
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-4 font-semibold">Facility Name</th>
                <th className="py-2.5 pr-4 font-semibold">Type</th>
                <th className="py-2.5 pr-4 font-semibold">Location</th>
                <th className="py-2.5 pr-4 font-semibold text-right">Monitored Meds</th>
                <th className="py-2.5 pr-4 font-semibold text-right">Critical Shortages</th>
                <th className="py-2.5 pr-4 font-semibold text-right">Surplus Stock</th>
                <th className="py-2.5 pr-4 font-semibold text-right">Expiry Risk Batches</th>
                <th className="py-2.5 pr-4 font-semibold">Status</th>
                {isAdmin && <th className="py-2.5 font-semibold text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {facilities.map((fac) => (
                <tr
                  key={fac.id}
                  onClick={() => handleSelectFacility(fac.id)}
                  className={`cursor-pointer transition-colors hover:bg-slate-50 ${
                    selectedId === fac.id ? 'bg-teal-50/40' : ''
                  } ${!fac.is_active ? 'opacity-60' : ''}`}
                >
                  <td className="py-3 pr-4 font-semibold text-slate-900">
                    <button
                      type="button"
                      aria-label={`View ${fac.name} facility details`}
                      className="rounded text-left hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
                      onClick={(event) => {
                        event.stopPropagation()
                        handleSelectFacility(fac.id)
                      }}
                    >
                      {fac.name}
                    </button>
                  </td>
                  <td className="py-3 pr-4 text-slate-600">{fac.facility_type}</td>
                  <td className="py-3 pr-4 text-slate-600">{fac.location}</td>
                  <td className="py-3 pr-4 text-right tabular-nums">
                    {fac.monitored_medicines}
                  </td>
                  <td className="py-3 pr-4 text-right font-semibold text-red-700 tabular-nums">
                    {fac.critical_shortages}
                  </td>
                  <td className="py-3 pr-4 text-right font-semibold text-emerald-700 tabular-nums">
                    {fac.surplus_medicines}
                  </td>
                  <td className="py-3 pr-4 text-right font-semibold text-amber-700 tabular-nums">
                    {fac.expiry_risk_batches}
                  </td>
                  <td className="py-3 pr-4">
                    <StatusBadge label={fac.is_active ? fac.status : 'Monitor'} />
                  </td>
                  {isAdmin && (
                    <td className="py-3 text-right space-x-2">
                      <button
                        onClick={(e) => openEditFacility(fac, e)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800"
                      >
                        <Edit2 className="h-3 w-3" />
                        Edit
                      </button>
                      <button
                        onClick={(e) => handleToggleActive(fac, e)}
                        className="text-xs font-medium text-slate-600 hover:text-rose-700"
                      >
                        {fac.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
