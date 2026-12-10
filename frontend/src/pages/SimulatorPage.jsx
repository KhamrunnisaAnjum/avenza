import React, { useEffect, useState } from 'react'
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
import { AlertTriangle, FlaskConical, Play, RotateCcw } from 'lucide-react'
import {
  fetchFacilities,
  fetchMedicines,
  fetchSimulationStatus,
  resetSimulation,
  runSimulation,
} from '../api/client'
import { ErrorState, LoadingState, StatusBadge } from '../components/StatusBadge'

const SCENARIO_PRESETS = [
  {
    id: 'demand_surge',
    label: '1. Sudden Demand Surge',
    description: 'Simulates an unexpected clinical demand spike across a selected medicine or facility.',
    defaults: { demand_increase_pct: 40, supplier_delay_days: 0, transport_delay_days: 0 },
  },
  {
    id: 'supplier_delay',
    label: '2. Supplier Delivery Delay',
    description: 'Extends supplier lead times and delays incoming purchase orders.',
    defaults: { demand_increase_pct: 0, supplier_delay_days: 5, transport_delay_days: 0 },
  },
  {
    id: 'facility_disruption',
    label: '3. Temporary Facility Disruption',
    description: 'Suspends outbound donations from a disrupted facility and quarantines 30% local buffer.',
    defaults: { demand_increase_pct: 0, supplier_delay_days: 0, transport_delay_days: 0 },
  },
  {
    id: 'transport_delay',
    label: '4. Transportation Delay',
    description: 'Adds inter-facility transit delays that may invalidate time-sensitive transfers.',
    defaults: { demand_increase_pct: 0, supplier_delay_days: 0, transport_delay_days: 2 },
  },
  {
    id: 'combined_crisis',
    label: '5. Combined Supply-Chain Crisis',
    description: 'Multi-factor shock combining demand surge, supplier delay, transport delay, and facility disruption.',
    defaults: { demand_increase_pct: 35, supplier_delay_days: 4, transport_delay_days: 2 },
  },
]

export function SimulatorPage({ refreshTrigger, onSimulationChange }) {
  const [facilities, setFacilities] = useState([])
  const [medicines, setMedicines] = useState([])
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState(null)

  const [scenarioType, setScenarioType] = useState('demand_surge')
  const [facilityId, setFacilityId] = useState('')
  const [medicineId, setMedicineId] = useState('')
  const [disruptedFacilityId, setDisruptedFacilityId] = useState('')
  const [demandPct, setDemandPct] = useState(40)
  const [supplierDelay, setSupplierDelay] = useState(0)
  const [transportDelay, setTransportDelay] = useState(0)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [simRes, facRes, medRes] = await Promise.all([
        fetchSimulationStatus(),
        fetchFacilities(),
        fetchMedicines(),
      ])
      setResult(simRes)
      setFacilities(facRes.facilities || [])
      setMedicines(medRes.medicines || [])
      if (simRes.scenario) {
        setScenarioType(simRes.scenario.scenario_type)
        setFacilityId(simRes.scenario.facility_id ? String(simRes.scenario.facility_id) : '')
        setMedicineId(simRes.scenario.medicine_id ? String(simRes.scenario.medicine_id) : '')
        setDisruptedFacilityId(
          simRes.scenario.disrupted_facility_id
            ? String(simRes.scenario.disrupted_facility_id)
            : ''
        )
        setDemandPct(simRes.scenario.demand_increase_pct)
        setSupplierDelay(simRes.scenario.supplier_delay_days)
        setTransportDelay(simRes.scenario.transport_delay_days)
      } else if (facRes.facilities?.length > 1 && !disruptedFacilityId) {
        setDisruptedFacilityId(String(facRes.facilities[1].id))
      }
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || 'Failed to load simulator')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [refreshTrigger])

  const handlePresetChange = (type) => {
    setScenarioType(type)
    const preset = SCENARIO_PRESETS.find((p) => p.id === type)
    if (preset) {
      setDemandPct(preset.defaults.demand_increase_pct)
      setSupplierDelay(preset.defaults.supplier_delay_days)
      setTransportDelay(preset.defaults.transport_delay_days)
    }
  }

  const handleRun = async (e) => {
    e.preventDefault()
    setRunning(true)
    setError(null)
    try {
      const payload = {
        scenario_type: scenarioType,
        facility_id: facilityId ? Number(facilityId) : null,
        medicine_id: medicineId ? Number(medicineId) : null,
        disrupted_facility_id:
          scenarioType === 'facility_disruption' || scenarioType === 'combined_crisis'
            ? disruptedFacilityId
              ? Number(disruptedFacilityId)
              : facilities[1]?.id || null
            : null,
        demand_increase_pct: Number(demandPct) || 0,
        supplier_delay_days: Number(supplierDelay) || 0,
        transport_delay_days: Number(transportDelay) || 0,
      }
      const res = await runSimulation(payload)
      setResult(res)
      onSimulationChange?.(res)
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || 'Simulation run failed')
    } finally {
      setRunning(false)
    }
  }

  const handleReset = async () => {
    setRunning(true)
    setError(null)
    try {
      const res = await resetSimulation()
      setResult(res)
      onSimulationChange?.(res)
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || 'Reset failed')
    } finally {
      setRunning(false)
    }
  }

  if (loading && !result) return <LoadingState message="Initializing crisis simulator..." />
  if (error) return <ErrorState message={error} onRetry={load} />

  const currentPreset = SCENARIO_PRESETS.find((p) => p.id === scenarioType)
  const chartData =
    result?.comparisons?.slice(0, 6).map((c) => ({
      metric: c.metric.replace('Recommended ', '').replace(' Alerts', ''),
      Baseline: c.baseline,
      Simulated: c.simulated,
    })) || []

  return (
    <div className="space-y-6">
      {/* Scenario Builder */}
      <form
        onSubmit={handleRun}
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <FlaskConical className="h-5 w-5 text-teal-700" />
            <div>
              <h2 className="text-sm font-bold text-avenza-navy">
                What-If Crisis Scenario Configuration
              </h2>
              <p className="text-xs text-slate-500">
                Runs full forecasting, expiry, redistribution, and procurement engines on an isolated temporary state
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              disabled={running || !result?.simulation_active}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Simulation
            </button>
            <button
              type="submit"
              disabled={running}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {running ? 'Simulating...' : 'Run Simulation'}
            </button>
          </div>
        </div>

        {/* Scenario Type Cards */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {SCENARIO_PRESETS.map((preset) => (
            <button
              type="button"
              key={preset.id}
              onClick={() => handlePresetChange(preset.id)}
              className={`rounded-lg border p-3 text-left transition-all ${
                scenarioType === preset.id
                  ? 'border-teal-600 bg-teal-50/60 ring-1 ring-teal-600'
                  : 'border-slate-200 bg-slate-50/40 hover:border-slate-300'
              }`}
            >
              <p className="text-xs font-bold text-avenza-navy">{preset.label}</p>
              <p className="mt-1 text-[11px] text-slate-500 leading-snug">
                {preset.description}
              </p>
            </button>
          ))}
        </div>

        {/* Controls */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-6">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Demand Target Facility
            </label>
            <select
              value={facilityId}
              onChange={(e) => setFacilityId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
            >
              <option value="">All Network Facilities</option>
              {facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Target Medicine
            </label>
            <select
              value={medicineId}
              onChange={(e) => setMedicineId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
            >
              <option value="">All Monitored Medicines</option>
              {medicines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Disrupted Donor Facility
            </label>
            <select
              value={disruptedFacilityId}
              onChange={(e) => setDisruptedFacilityId(e.target.value)}
              disabled={
                scenarioType !== 'facility_disruption' &&
                scenarioType !== 'combined_crisis'
              }
              className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs disabled:bg-slate-100 disabled:text-slate-400"
            >
              {facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Demand Surge: <strong className="text-teal-700">+{demandPct}%</strong>
            </label>
            <input
              type="range"
              min="0"
              max="150"
              step="5"
              value={demandPct}
              onChange={(e) => setDemandPct(Number(e.target.value))}
              className="w-full accent-teal-600 mt-2"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Supplier Delay: <strong className="text-amber-700">+{supplierDelay}d</strong>
            </label>
            <input
              type="range"
              min="0"
              max="21"
              step="1"
              value={supplierDelay}
              onChange={(e) => setSupplierDelay(Number(e.target.value))}
              className="w-full accent-amber-600 mt-2"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Transport Delay: <strong className="text-red-700">+{transportDelay}d</strong>
            </label>
            <input
              type="range"
              min="0"
              max="10"
              step="1"
              value={transportDelay}
              onChange={(e) => setTransportDelay(Number(e.target.value))}
              className="w-full accent-red-600 mt-2"
            />
          </div>
        </div>

        {currentPreset && (
          <p className="text-xs text-slate-500">
            Selected: <strong>{currentPreset.label}</strong> — {currentPreset.description}
          </p>
        )}
      </form>

      {/* Results View */}
      {result && !result.simulation_active ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-sm font-bold text-avenza-navy">Baseline State Active</p>
          <p className="mt-1 text-xs text-slate-500 max-w-lg mx-auto">
            {result.narrative} Baseline inventory has{' '}
            <strong>{result.baseline_summary.critical_stockouts}</strong> critical
            stockouts, <strong>{result.baseline_summary.feasible_transfers}</strong>{' '}
            feasible transfers, and{' '}
            <strong>{result.baseline_summary.recommended_procurement_units}</strong>{' '}
            recommended procurement units.
          </p>
        </div>
      ) : (
        result && (
          <div className="space-y-6">
            {/* Simulated Banner */}
            <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <p className="font-bold">
                  SIMULATED CRISIS IMPACT REPORT (Baseline Database Unchanged)
                </p>
                <p className="mt-0.5">{result.narrative}</p>
              </div>
            </div>

            {/* Before vs After Metric Delta Cards */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {result.comparisons.map((c) => {
                const deltaPrefix = c.delta > 0 ? `+${c.delta}` : `${c.delta}`
                return (
                  <div
                    key={c.metric}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      {c.metric}
                    </p>
                    <div className="mt-2 flex items-baseline justify-between">
                      <div>
                        <span className="text-xs text-slate-400">Baseline: </span>
                        <span className="text-sm font-semibold text-slate-600 tabular-nums">
                          {c.baseline}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-slate-400">Simulated: </span>
                        <span className="text-lg font-bold text-avenza-navy tabular-nums">
                          {c.simulated}
                        </span>
                      </div>
                    </div>
                    <p
                      className={`mt-1 text-xs font-semibold tabular-nums ${
                        c.delta === 0
                          ? 'text-slate-400'
                          : c.delta > 0
                          ? 'text-amber-700'
                          : 'text-teal-700'
                      }`}
                    >
                      Delta: {deltaPrefix}
                    </p>
                  </div>
                )
              })}
            </div>

            {/* Before vs After Chart */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-bold text-avenza-navy">
                Before vs. After Network Impact Comparison (Simulated)
              </h3>
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="metric" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="Baseline" fill="#64748B" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Simulated" fill="#D97706" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Affected Stockout Predictions */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-bold text-avenza-navy mb-3">
                Affected Stockout Predictions ({result.affected_stockouts.length} impacted pairs)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-semibold">Medicine</th>
                      <th className="py-2 pr-3 font-semibold">Facility</th>
                      <th className="py-2 pr-3 font-semibold text-right">Demand (Base → Sim)</th>
                      <th className="py-2 pr-3 font-semibold text-right">Runway (Base → Sim)</th>
                      <th className="py-2 pr-3 font-semibold">Baseline Risk</th>
                      <th className="py-2 font-semibold">Simulated Risk</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.affected_stockouts.map((row) => (
                      <tr key={`${row.facility_id}-${row.medicine_id}`}>
                        <td className="py-2.5 pr-3 font-semibold text-slate-900">
                          {row.medicine_name}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-700">{row.facility_name}</td>
                        <td className="py-2.5 pr-3 text-right tabular-nums">
                          {row.baseline_daily_demand.toFixed(1)} →{' '}
                          <strong className="text-amber-800">
                            {row.simulated_daily_demand.toFixed(1)}
                          </strong>
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums">
                          {row.baseline_days_until_stockout ?? '—'}d →{' '}
                          <strong className="text-red-700">
                            {row.simulated_days_until_stockout ?? '—'}d
                          </strong>
                        </td>
                        <td className="py-2.5 pr-3">
                          <StatusBadge label={row.baseline_risk} />
                        </td>
                        <td className="py-2.5">
                          <StatusBadge label={row.simulated_risk} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )
      )}
    </div>
  )
}
