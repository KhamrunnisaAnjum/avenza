"""Intelligent Procurement Planning service for AVENZA.

Computes reorder points using:
    Reorder Point = Average Daily Demand * Supplier Lead Time + Safety Stock
Accounts for usable stock, incoming purchase orders, incoming approved transfers,
and feasible redistribution proposals to avoid unnecessary procurement.
"""

from __future__ import annotations

from datetime import date
import math
from typing import Optional

from app.schemas import (
    ProcurementRecommendation,
    RedistributionRecommendation,
    RiskLevel,
    SimulationConfig,
)


REVIEW_HORIZON_DAYS = 14


def generate_procurement_recommendations(
    facilities: list,
    medicines: list,
    stockout_predictions: list,
    feasible_transfers: list[RedistributionRecommendation],
    scenario: Optional[SimulationConfig] = None,
) -> list[ProcurementRecommendation]:
    """Generate procurement recommendations accounting for incoming stock & redistribution."""
    medicine_map = {m.id: m for m in medicines}

    # Aggregate incoming feasible redistribution per (receiver_facility_id, medicine_id)
    redistribution_in_map: dict[tuple[int, int], int] = {}
    redistribution_donors_map: dict[tuple[int, int], list[str]] = {}
    for tr in feasible_transfers:
        key = (tr.receiver_facility_id, tr.medicine_id)
        redistribution_in_map[key] = redistribution_in_map.get(key, 0) + tr.transfer_quantity
        if tr.donor_facility_name not in redistribution_donors_map.get(key, []):
            redistribution_donors_map.setdefault(key, []).append(tr.donor_facility_name)

    supplier_delay = (
        scenario.supplier_delay_days
        if scenario and scenario.scenario_type in ("supplier_delay", "combined_crisis")
        else 0
    )

    recommendations: list[ProcurementRecommendation] = []

    for pred in stockout_predictions:
        if pred.predicted_daily_demand <= 0:
            continue

        med = medicine_map.get(pred.medicine_id)
        if not med:
            continue
        supplier = med.default_supplier
        effective_lead_time = supplier.lead_time_days + supplier_delay

        daily_demand = pred.predicted_daily_demand
        safety_stock = math.ceil(daily_demand * med.safety_stock_days)
        reorder_point = math.ceil(daily_demand * effective_lead_time) + safety_stock
        forecast_horizon_demand = math.ceil(
            daily_demand * (effective_lead_time + REVIEW_HORIZON_DAYS)
        )
        target_stock = forecast_horizon_demand + safety_stock

        key = (pred.facility_id, pred.medicine_id)
        feasible_red_in = redistribution_in_map.get(key, 0)

        effective_without_red = (
            pred.usable_stock + pred.incoming_po_stock + pred.incoming_transfer_stock
        )
        effective_with_red = effective_without_red + feasible_red_in

        raw_needed = (
            max(0, target_stock - effective_without_red)
            if effective_without_red <= reorder_point
            else 0
        )
        recommended_qty = (
            max(0, target_stock - effective_with_red)
            if effective_with_red <= reorder_point
            else 0
        )
        avoided_qty = max(0, raw_needed - recommended_qty)

        # Include actionable orders or cases where redistribution prevented/reduced a PO
        if recommended_qty <= 0 and avoided_qty <= 0:
            continue

        days = pred.days_until_stockout
        if recommended_qty == 0:
            priority: RiskLevel = "Low"
        elif days is not None and days <= 3.0:
            priority = "Critical"
        elif days is not None and days <= 7.0:
            priority = "High"
        elif days is not None and days <= 14.0:
            priority = "Moderate"
        else:
            priority = "Low"

        donors_list = redistribution_donors_map.get(key, [])
        donor_text = ", ".join(donors_list) if donors_list else "network peers"

        parts = [
            f"Reorder Point = {daily_demand:.1f}/day × {effective_lead_time}d lead time + {safety_stock} safety stock = {reorder_point} {med.unit}.",
            f"Current usable ({pred.usable_stock}) + incoming POs ({pred.incoming_po_stock}) + incoming transfers ({pred.incoming_transfer_stock}) = {effective_without_red} {med.unit}.",
        ]
        if feasible_red_in > 0:
            parts.append(
                f"Feasible redistribution of {feasible_red_in} {med.unit} from {donor_text} raises effective position to {effective_with_red} {med.unit}, reducing procurement by {avoided_qty} {med.unit}."
            )
        if recommended_qty > 0:
            parts.append(
                f"Recommend ordering {recommended_qty} {med.unit} from {supplier.name} (lead time {effective_lead_time}d) to reach {target_stock} {med.unit} target coverage."
            )
        else:
            parts.append(
                "No external purchase order required right now because network redistribution satisfies the reorder threshold."
            )
        if supplier_delay > 0:
            parts.append(f"Includes +{supplier_delay}d simulated supplier delivery delay.")

        recommendations.append(
            ProcurementRecommendation(
                facility_id=pred.facility_id,
                facility_name=pred.facility_name,
                medicine_id=pred.medicine_id,
                medicine_name=pred.medicine_name,
                unit=med.unit,
                supplier_id=supplier.id,
                supplier_name=supplier.name,
                supplier_lead_time_days=effective_lead_time,
                supplier_reliability_score=supplier.reliability_score,
                current_usable_stock=pred.usable_stock,
                predicted_daily_demand=daily_demand,
                forecast_horizon_demand=forecast_horizon_demand,
                safety_stock=safety_stock,
                reorder_point=reorder_point,
                incoming_po_stock=pred.incoming_po_stock,
                incoming_transfer_stock=pred.incoming_transfer_stock,
                feasible_redistribution_in=feasible_red_in,
                recommended_order_quantity=recommended_qty,
                avoided_via_redistribution_units=avoided_qty,
                priority=priority,
                explanation=" ".join(parts),
            )
        )

    priority_rank = {"Critical": 0, "High": 1, "Moderate": 2, "Low": 3}
    recommendations.sort(
        key=lambda r: (
            priority_rank[r.priority],
            -r.recommended_order_quantity,
            -r.avoided_via_redistribution_units,
        )
    )
    return recommendations
