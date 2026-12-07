import React from 'react'

const STATUS_COLORS = {
  Critical: '#E11D48',
  Watch: '#D97706',
  Healthy: '#059669',
}

export function NetworkGraph({
  facilities = [],
  feasibleTransfers = [],
  infeasibleTransfers = [],
  selectedFacilityId = null,
  onSelectFacility = null,
}) {
  if (facilities.length === 0) return null

  const width = 640
  const height = 270
  const cx = width / 2
  const cy = height / 2 + 8

  // Place nodes cleanly in a balanced layout (triangle for 3, circle for N)
  const positions = {}
  if (facilities.length === 1) {
    positions[facilities[0].id] = { x: cx, y: cy }
  } else if (facilities.length === 3) {
    const coords = [
      { x: 140, y: 205 },
      { x: 320, y: 58 },
      { x: 500, y: 205 },
    ]
    facilities.forEach((f, idx) => {
      positions[f.id] = coords[idx]
    })
  } else {
    const rx = 210
    const ry = 88
    facilities.forEach((f, idx) => {
      const angle = (idx / facilities.length) * Math.PI * 2 - Math.PI / 2
      positions[f.id] = {
        x: cx + rx * Math.cos(angle),
        y: cy + ry * Math.sin(angle),
      }
    })
  }

  // Aggregate feasible flows by directed (donor -> receiver) pair
  const flowMap = new Map()
  for (const t of feasibleTransfers) {
    const key = `${t.donor_facility_id}->${t.receiver_facility_id}`
    const prev = flowMap.get(key) || {
      donorId: t.donor_facility_id,
      receiverId: t.receiver_facility_id,
      count: 0,
      units: 0,
    }
    prev.count += 1
    prev.units += t.transfer_quantity
    flowMap.set(key, prev)
  }

  // Aggregate blocked flows
  const blockedPairs = new Set()
  for (const b of infeasibleTransfers) {
    blockedPairs.add(`${b.donor_facility_id}->${b.receiver_facility_id}`)
  }

  const activeFlows = Array.from(flowMap.values())

  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Hospital Supply Network Graph
          </h2>
          <p className="text-xs text-slate-500">
            Connected facilities, status tiers, and feasible inter-hospital transfer corridors
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-rose-600" /> Critical
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-600" /> Watch
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-600" /> Healthy
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-teal-600 inline-block" /> Feasible Transfer
          </span>
        </div>
      </div>

      <div className="rounded-lg border border-slate-100 bg-[#F8FAFC] p-2">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto max-h-[290px]">
          <defs>
            <marker
              id="net-arrow-teal"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#0F766E" />
            </marker>
          </defs>

          {/* Subtle baseline network mesh between all facilities */}
          {facilities.map((f1, i) =>
            facilities.slice(i + 1).map((f2) => {
              const p1 = positions[f1.id]
              const p2 = positions[f2.id]
              if (!p1 || !p2) return null
              const isBlocked =
                blockedPairs.has(`${f1.id}->${f2.id}`) ||
                blockedPairs.has(`${f2.id}->${f1.id}`)
              return (
                <line
                  key={`mesh-${f1.id}-${f2.id}`}
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={isBlocked ? '#FDA4AF' : '#E2E8F0'}
                  strokeWidth={isBlocked ? '1.5' : '1.2'}
                  strokeDasharray="4 4"
                />
              )
            })
          )}

          {/* Active Feasible Redistribution Corridors */}
          {activeFlows.map((flow) => {
            const p1 = positions[flow.donorId]
            const p2 = positions[flow.receiverId]
            if (!p1 || !p2) return null

            const dx = p2.x - p1.x
            const dy = p2.y - p1.y
            const len = Math.hypot(dx, dy) || 1
            // Offset endpoints slightly from node circle radius (20px)
            const ux = dx / len
            const uy = dy / len
            const sx = p1.x + ux * 22
            const sy = p1.y + uy * 22
            const ex = p2.x - ux * 24
            const ey = p2.y - uy * 24

            // Slight perpendicular curve so bidirectional flows never overlap
            const nx = -uy
            const ny = ux
            const ctrlX = (sx + ex) / 2 + nx * 24
            const ctrlY = (sy + ey) / 2 + ny * 24
            const labelX = (sx + 2 * ctrlX + ex) / 4
            const labelY = (sy + 2 * ctrlY + ey) / 4

            return (
              <g key={`flow-${flow.donorId}-${flow.receiverId}`}>
                <path
                  d={`M ${sx} ${sy} Q ${ctrlX} ${ctrlY} ${ex} ${ey}`}
                  fill="none"
                  stroke="#0F766E"
                  strokeWidth="2.4"
                  markerEnd="url(#net-arrow-teal)"
                />
                <rect
                  x={labelX - 36}
                  y={labelY - 10}
                  width="72"
                  height="18"
                  rx="9"
                  fill="#FFFFFF"
                  stroke="#0F766E"
                  strokeWidth="1"
                />
                <text
                  x={labelX}
                  y={labelY + 2}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="600"
                  fill="#0F766E"
                >
                  {flow.units} units ({flow.count})
                </text>
              </g>
            )
          })}

          {/* Hospital Nodes */}
          {facilities.map((fac) => {
            const pos = positions[fac.id]
            if (!pos) return null
            const isSelected = fac.id === selectedFacilityId
            const fill = STATUS_COLORS[fac.status] || '#0F766E'
            const shortName = fac.name.split(' ').slice(0, 2).join(' ')
            return (
              <g
                key={fac.id}
                onClick={() => onSelectFacility?.(fac.id)}
                className={onSelectFacility ? 'cursor-pointer' : ''}
              >
                {isSelected && (
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r="24"
                    fill="none"
                    stroke="#0F766E"
                    strokeWidth="2"
                    strokeDasharray="3 2"
                  />
                )}
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r="17"
                  fill={fill}
                  stroke="#FFFFFF"
                  strokeWidth="3"
                />
                <text
                  x={pos.x}
                  y={pos.y + 4}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="#FFFFFF"
                >
                  H{fac.id}
                </text>
                <rect
                  x={pos.x - 68}
                  y={pos.y + 21}
                  width="136"
                  height="21"
                  rx="5"
                  fill="#FFFFFF"
                  stroke="#CBD5E1"
                />
                <text
                  x={pos.x}
                  y={pos.y + 35}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="600"
                  fill="#0F172A"
                >
                  {shortName}
                </text>
              </g>
            )
          })}
        </svg>
      </div>
    </div>
  )
}
