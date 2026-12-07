"""Supply Chain Crisis Simulator service for AVENZA.

Runs isolated what-if simulations against an in-memory scenario state without
mutating baseline database inventory, orders, or transfer records.
"""

from __future__ import annotations

from datetime import date
from typing import Optional

from sqlalchemy.orm import Session

from app.schemas import (
    SimulationConfig,
    SimulationMetricDelta,
    SimulationResultResponse,
)
from app.services.network_engine import compute_network_intelligence, load_network_entities


class SimulationStateStore:
    """Thread-safe/simple single-process temporary scenario state."""

    def __init__(self) -> None:
        self._active_scenario: Optional[SimulationConfig] = None

    def get(self) -> Optional[SimulationConfig]:
        return self._active_scenario

    def set(self, scenario: SimulationConfig) -> None:
        self._active_scenario = scenario

    def reset(self) -> None:
        self._active_scenario = None


simulation_store = SimulationStateStore()


def _summarize_snapshot(snapshot) -> dict:
    critical_count = sum(
        1 for p in snapshot.stockout_predictions if p.risk_level == "Critical"
    )
    high_count = sum(
        1 for p in snapshot.stockout_predictions if p.risk_level == "High"
    )
    expiry_risk_count = sum(
        1
        for e in snapshot.expiry_risks
        if e.risk_level in ("Critical", "Warning") and e.potential_wastage_units > 0
    )
    total_procurement_units = sum(
        p.recommended_order_quantity for p in snapshot.procurement_recommendations
    )
    total_transfer_units = sum(t.transfer_quantity for t in snapshot.feasible_transfers)
    return {
        "critical_stockouts": critical_count,
        "high_stockouts": high_count,
        "expiry_risk_batches": expiry_risk_count,
        "potential_wastage_units": snapshot.impact_summary.potential_wastage_units,
        "feasible_transfers": len(snapshot.feasible_transfers),
        "feasible_transfer_units": total_transfer_units,
        "procurement_orders_needed": sum(
            1 for p in snapshot.procurement_recommendations if p.recommended_order_quantity > 0
        ),
        "recommended_procurement_units": total_procurement_units,
        "rescued_from_expiry_units": snapshot.impact_summary.medicine_units_potentially_rescued_from_expiry,
    }


def run_crisis_simulation(
    db: Session,
    scenario: Optional[SimulationConfig],
    reference_date: Optional[date] = None,
) -> SimulationResultResponse:
    """Compute baseline vs simulated network intelligence without mutating DB."""
    entities = load_network_entities(db)
    baseline = compute_network_intelligence(
        db=db, scenario=None, reference_date=reference_date, entities=entities
    )

    if scenario is None:
        base_summary = _summarize_snapshot(baseline)
        return SimulationResultResponse(
            is_simulated_data=True,
            simulation_active=False,
            scenario=None,
            comparisons=[],
            baseline_summary=base_summary,
            simulated_summary=base_summary,
            affected_stockouts=[],
            affected_transfers=baseline.feasible_transfers,
            affected_procurement=baseline.procurement_recommendations,
            narrative="Baseline mode active. Configure a disruption scenario to evaluate network impact.",
        )

    simulated = compute_network_intelligence(
        db=db, scenario=scenario, reference_date=reference_date, entities=entities
    )

    base_summary = _summarize_snapshot(baseline)
    sim_summary = _summarize_snapshot(simulated)

    metric_labels = [
        ("Critical Stockout Alerts", "critical_stockouts"),
        ("High Risk Alerts", "high_stockouts"),
        ("Feasible Redistribution Transfers", "feasible_transfers"),
        ("Transferable Units Available", "feasible_transfer_units"),
        ("Procurement Orders Required", "procurement_orders_needed"),
        ("Recommended Procurement Units", "recommended_procurement_units"),
        ("Potential Wastage Units", "potential_wastage_units"),
        ("Units Rescued from Expiry", "rescued_from_expiry_units"),
    ]

    comparisons = [
        SimulationMetricDelta(
            metric=label,
            baseline=base_summary[key],
            simulated=sim_summary[key],
            delta=sim_summary[key] - base_summary[key],
        )
        for label, key in metric_labels
    ]

    # Compare stockout predictions item-by-item
    base_pred_map = {
        (p.facility_id, p.medicine_id): p for p in baseline.stockout_predictions
    }
    affected_stockouts = []
    for sim_p in simulated.stockout_predictions:
        base_p = base_pred_map.get((sim_p.facility_id, sim_p.medicine_id))
        if not base_p:
            continue
        changed = (
            base_p.risk_level != sim_p.risk_level
            or base_p.days_until_stockout != sim_p.days_until_stockout
            or base_p.predicted_daily_demand != sim_p.predicted_daily_demand
            or base_p.usable_stock != sim_p.usable_stock
        )
        if changed:
            affected_stockouts.append(
                {
                    "facility_id": sim_p.facility_id,
                    "facility_name": sim_p.facility_name,
                    "medicine_id": sim_p.medicine_id,
                    "medicine_name": sim_p.medicine_name,
                    "unit": sim_p.unit,
                    "baseline_daily_demand": base_p.predicted_daily_demand,
                    "simulated_daily_demand": sim_p.predicted_daily_demand,
                    "baseline_days_until_stockout": base_p.days_until_stockout,
                    "simulated_days_until_stockout": sim_p.days_until_stockout,
                    "baseline_risk": base_p.risk_level,
                    "simulated_risk": sim_p.risk_level,
                    "explanation": sim_p.explanation,
                }
            )

    affected_stockouts.sort(
        key=lambda x: (
            x["simulated_days_until_stockout"] is None,
            x["simulated_days_until_stockout"]
            if x["simulated_days_until_stockout"] is not None
            else 9999.0,
        )
    )

    crit_delta = sim_summary["critical_stockouts"] - base_summary["critical_stockouts"]
    proc_delta = (
        sim_summary["recommended_procurement_units"]
        - base_summary["recommended_procurement_units"]
    )
    tr_delta = sim_summary["feasible_transfers"] - base_summary["feasible_transfers"]

    narrative_parts = [f"Simulated scenario ({scenario.scenario_type.replace('_', ' ').title()}) executed on isolated state."]
    if scenario.demand_increase_pct > 0:
        narrative_parts.append(f"Demand surge: +{scenario.demand_increase_pct:.0f}%.")
    if scenario.supplier_delay_days > 0:
        narrative_parts.append(f"Supplier delay: +{scenario.supplier_delay_days} days.")
    if scenario.transport_delay_days > 0:
        narrative_parts.append(f"Transport delay: +{scenario.transport_delay_days} days.")
    if scenario.disrupted_facility_id is not None:
        narrative_parts.append("Selected donor facility temporarily disrupted.")
    narrative_parts.append(
        f"Network effect: {crit_delta:+d} critical stockout alerts, {tr_delta:+d} feasible transfers, "
        f"{proc_delta:+d} recommended procurement units. Baseline database inventory remains untouched."
    )

    return SimulationResultResponse(
        is_simulated_data=True,
        simulation_active=True,
        scenario=scenario,
        comparisons=comparisons,
        baseline_summary=base_summary,
        simulated_summary=sim_summary,
        affected_stockouts=affected_stockouts[:25],
        affected_transfers=simulated.feasible_transfers,
        affected_procurement=simulated.procurement_recommendations,
        narrative=" ".join(narrative_parts),
    )
