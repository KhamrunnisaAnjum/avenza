import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ArrowRight } from 'lucide-react'
import {
  fetchDashboard,
  fetchExpiry,
  fetchProcurement,
  fetchRedistribution,
  fetchSuppliers,
} from '../api/client'
import {
  ErrorState,
  LoadingState,
  MetricCard,
  StatusBadge,
} from '../components/StatusBadge'

function AdminOverview({ data }) {
  const impact = data.impact_summary
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          title="Connected Hospitals"
          value={data.total_facilities}
          subtitle={`${data.medicines_monitored} medicines monitored`}
          badge={<StatusBadge label="Healthy" />}
        />
        <MetricCard
          title="Critical Shortages"
          value={data.critical_stockout_alerts}
          subtitle={`${data.high_stockout_alerts} high-risk items (4–7d)`}
          badge={<StatusBadge label="Critical" />}
        />
        <MetricCard
          title="Expiry Risk Units"
          value={impact.potential_wastage_units}
          subtitle={`${impact.confirmed_wastage_units} already expired`}
          badge={<StatusBadge label="Warning" />}
        />
        <MetricCard
          title="Pending Redistributions"
          value={data.pending_transfer_recommendations}
          subtitle={`${data.procurement_requirements} procurement orders needed`}
          badge={<StatusBadge label="Feasible" />}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="lg:col-span-7 rounded-xl border border-slate-200/80 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Hospital Expiry Exposure &amp; Rescue Potential
              </h2>
              <p className="text-xs text-slate-500">
                Potential wastage vs. transferable surplus across all connected hospitals
              </p>
            </div>
          </div>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.expiry_exposure_by_facility}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                <XAxis dataKey="facility" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="potential_wastage_units" name="Potential Wastage" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="potentially_transferable_units" name="Transferable" fill="#0D9488" radius={[4, 4, 0, 0]} />
                <Bar dataKey="confirmed_wastage_units" name="Expired" fill="#E11D48" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600">
            <span><strong className="text-slate-900">{impact.potential_stockouts_addressed}</strong> shortages addressable</span>
            <span><strong className="text-slate-900">{impact.medicine_units_potentially_rescued_from_expiry}</strong> units rescue-eligible</span>
            <span><strong className="text-slate-900">{impact.approved_transfers_count}</strong> transfers approved</span>
          </div>
        </section>

        <section className="lg:col-span-5 rounded-xl border border-slate-200/80 bg-white p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Network-Wide Alerts</h2>
              <p className="text-xs text-slate-500">Shortest stockout runway across facilities</p>
            </div>
            <Link to="/redistribution" className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800">
              Redistribution <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100 flex-1">
            {data.critical_alerts.slice(0, 5).map((alert) => (
              <div key={`${alert.facility_id}-${alert.medicine_id}`} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-900">{alert.medicine_name}</p>
                  <p className="truncate text-[11px] text-slate-500">{alert.facility_name} · {alert.usable_stock} {alert.unit}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-semibold text-slate-800 tabular-nums">{alert.days_until_stockout ?? '—'}d</span>
                  <StatusBadge label={alert.risk_level} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-slate-200/80 bg-white p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-900">Hospital Comparison</h2>
          <Link to="/facilities" className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800">
            Manage Hospitals <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-4 font-medium">Hospital</th>
                <th className="py-2 pr-4 font-medium">Type</th>
                <th className="py-2 pr-4 font-medium text-right">Usable Units</th>
                <th className="py-2 pr-4 font-medium text-right">Critical</th>
                <th className="py-2 pr-4 font-medium text-right">Expiry Batches</th>
                <th className="py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.facility_statuses.map((fac) => (
                <tr key={fac.id}>
                  <td className="py-2.5 pr-4 font-medium text-slate-900">{fac.name}</td>
                  <td className="py-2.5 pr-4 text-slate-600">{fac.facility_type}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">{fac.total_usable_units.toLocaleString()}</td>
                  <td className="py-2.5 pr-4 text-right font-semibold text-rose-700 tabular-nums">{fac.critical_shortages}</td>
                  <td className="py-2.5 pr-4 text-right text-amber-700 tabular-nums">{fac.expiry_risk_batches}</td>
                  <td className="py-2.5"><StatusBadge label={fac.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

function CoordinatorOverview({ data, user, expiryBatches, transfers }) {
  const myFacility = data.facility_statuses[0]
  const incoming = transfers.filter((t) => t.receiver_facility_id === user.facility_id)
  const outgoing = transfers.filter((t) => t.donor_facility_id === user.facility_id)

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-teal-200/80 bg-teal-50/50 px-5 py-3.5 text-xs text-teal-900">
        Scoped to <strong>{myFacility?.name || user.facility_name}</strong> ({myFacility?.location || 'Assigned Hospital'}). You have full inventory, batch, consumption, and transfer response control for this hospital.
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          title="My Hospital Usable Stock"
          value={myFacility ? myFacility.total_usable_units.toLocaleString() : 0}
          subtitle={`${data.medicines_monitored} monitored medicines`}
          badge={<StatusBadge label={myFacility?.status || 'Healthy'} />}
        />
        <MetricCard
          title="Critical &amp; High Shortages"
          value={data.critical_stockout_alerts + data.high_stockout_alerts}
          subtitle={`${data.critical_stockout_alerts} critical (0–3d)`}
          badge={<StatusBadge label="Critical" />}
        />
        <MetricCard
          title="Expiring Batches"
          value={expiryBatches.length}
          subtitle="Within 45d or FEFO at-risk"
          badge={<StatusBadge label="Warning" />}
        />
        <MetricCard
          title="Transfer Requests"
          value={incoming.length + outgoing.length}
          subtitle={`${incoming.length} incoming · ${outgoing.length} outgoing`}
          badge={<StatusBadge label="Feasible" />}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200/80 bg-white p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900">Predicted Shortages at My Hospital</h2>
            <Link to="/inventory" className="text-xs font-medium text-teal-700 hover:text-teal-800">
              Update Stock / Consumption →
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {data.critical_alerts.length === 0 ? (
              <p className="py-6 text-xs text-slate-500">No critical or high shortages at this hospital.</p>
            ) : (
              data.critical_alerts.map((a) => (
                <div key={a.medicine_id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <p className="font-medium text-slate-900">{a.medicine_name}</p>
                    <p className="text-[11px] text-slate-500">
                      {a.usable_stock} {a.unit} usable · {a.predicted_daily_demand.toFixed(1)}/day demand
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold tabular-nums">{a.days_until_stockout ?? '—'}d</span>
                    <StatusBadge label={a.risk_level} />
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200/80 bg-white p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900">Incoming &amp; Outgoing Transfer Requests</h2>
            <Link to="/redistribution" className="text-xs font-medium text-teal-700 hover:text-teal-800">
              Respond to Transfers →
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {transfers.length === 0 ? (
              <p className="py-6 text-xs text-slate-500">No pending transfer requests for this hospital.</p>
            ) : (
              transfers.slice(0, 6).map((t) => {
                const isIncoming = t.receiver_facility_id === user.facility_id
                return (
                  <div key={t.recommendation_key} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <p className="font-medium text-slate-900">{t.medicine_name}</p>
                      <p className="text-[11px] text-slate-500">
                        {isIncoming ? `From ${t.donor_facility_name}` : `To ${t.receiver_facility_name}`} · ETA {t.estimated_arrival_date}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-teal-700 tabular-nums">
                        {isIncoming ? '+' : '-'}{t.transfer_quantity} {t.unit}
                      </span>
                      <StatusBadge label={isIncoming ? 'Feasible' : 'ordered'} />
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

function ProcurementOverview({ procData, suppliers }) {
  const recs = procData?.recommendations || []
  const orders = procData?.purchase_orders || []
  const activeOrders = orders.filter((o) => o.status === 'ordered' || o.status === 'pending')
  const urgentRecs = recs.filter((r) => r.priority === 'Critical' || r.priority === 'High')
  const totalOrderUnits = recs.reduce((acc, r) => acc + r.recommended_order_quantity, 0)

  const chartData = recs.slice(0, 6).map((r) => ({
    medicine: r.medicine_name.split(' ')[0],
    Recommended: r.recommended_order_quantity,
    Avoided: r.avoided_via_redistribution_units,
  }))

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          title="Pending Recommendations"
          value={recs.filter((r) => r.recommended_order_quantity > 0).length}
          subtitle={`${totalOrderUnits.toLocaleString()} total units recommended`}
          badge={<StatusBadge label="ordered" />}
        />
        <MetricCard
          title="Urgent Requirements"
          value={urgentRecs.length}
          subtitle="Critical or High priority items"
          badge={<StatusBadge label="Critical" />}
        />
        <MetricCard
          title="Incoming Purchase Orders"
          value={activeOrders.length}
          subtitle={`${orders.filter((o) => o.status === 'received').length} completed deliveries`}
          badge={<StatusBadge label="Feasible" />}
        />
        <MetricCard
          title="Active Suppliers"
          value={suppliers.length}
          subtitle="Configured lead times &amp; reliability"
          badge={<StatusBadge label="Healthy" />}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="lg:col-span-7 rounded-xl border border-slate-200/80 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">
            Recommended Order Quantities vs. Avoided via Redistribution
          </h2>
          <p className="text-xs text-slate-500">Top procurement items after accounting for peer transfers</p>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                <XAxis dataKey="medicine" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="Recommended" name="Order Qty" fill="#0F766E" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Avoided" name="Saved via Transfer" fill="#94A3B8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 rounded-xl border border-slate-200/80 bg-white p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900">Supplier Lead Times</h2>
            <Link to="/suppliers" className="text-xs font-medium text-teal-700 hover:text-teal-800">
              Manage Suppliers →
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {suppliers.map((s) => (
              <div key={s.id} className="flex items-center justify-between py-2.5 text-xs">
                <div>
                  <p className="font-medium text-slate-900">{s.name}</p>
                  <p className="text-[11px] text-slate-500">{s.medicines_count} catalog medicines</p>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-slate-900 tabular-nums">{s.lead_time_days} days</p>
                  <p className="text-[11px] text-emerald-700">{Math.round(s.reliability_score * 100)}% reliable</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}

export function DashboardPage({ user, refreshTrigger }) {
  const [data, setData] = useState(null)
  const [extra, setExtra] = useState({ expiryBatches: [], transfers: [], procData: null, suppliers: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const role = user?.role

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const dash = await fetchDashboard()
      setData(dash)
      if (role === 'Hospital Inventory Coordinator') {
        const [expRes, redRes] = await Promise.all([fetchExpiry(), fetchRedistribution()])
        setExtra({
          expiryBatches: expRes.batches || [],
          transfers: redRes.feasible_recommendations || [],
          procData: null,
          suppliers: [],
        })
      } else if (role === 'Procurement Officer') {
        const [procRes, supRes] = await Promise.all([fetchProcurement(), fetchSuppliers()])
        setExtra({
          expiryBatches: [],
          transfers: [],
          procData: procRes,
          suppliers: supRes.suppliers || [],
        })
      }
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || 'Network error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [refreshTrigger, role])

  if (loading) return <LoadingState message="Loading role workspace..." />
  if (error) return <ErrorState message={error} onRetry={load} />
  if (!data) return null

  return (
    <div className="space-y-6">
      {role === 'Hospital Inventory Coordinator' ? (
        <CoordinatorOverview
          data={data}
          user={user}
          expiryBatches={extra.expiryBatches}
          transfers={extra.transfers}
        />
      ) : role === 'Procurement Officer' ? (
        <ProcurementOverview procData={extra.procData} suppliers={extra.suppliers} />
      ) : (
        <AdminOverview data={data} />
      )}
      <p className="text-[11px] text-slate-400">{data.impact_summary?.disclaimer}</p>
    </div>
  )
}
