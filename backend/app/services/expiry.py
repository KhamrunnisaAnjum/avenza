"""Batch-level Medicine Expiry Intelligence using FEFO allocation for AVENZA.

Avoids double-counting demand across multiple batches by allocating predicted
consumption sequentially from earliest-expiring usable batch to latest (FEFO).
Clearly distinguishes confirmed wastage (already expired) from potential wastage
(unexpired units projected to remain unused before expiry).
"""

from __future__ import annotations

from datetime import date
import math
from typing import Optional

from app.schemas import ExpiryBatchRisk, SimulationConfig


EXPIRY_ALERT_WINDOW_DAYS = 45
MIN_TRANSFERABLE_DAYS_BUFFER = 3


def analyze_expiry_risks(
    facilities: list,
    medicines: list,
    batches: list,
    stockout_predictions: list,
    reference_date: date,
    scenario: Optional[SimulationConfig] = None,
) -> list[ExpiryBatchRisk]:
    """Evaluate batch-level expiry exposure using FEFO demand allocation."""
    facility_map = {f.id: f for f in facilities}
    medicine_map = {m.id: m for m in medicines}
    pred_map = {(p.facility_id, p.medicine_id): p for p in stockout_predictions}

    # Group batches by (facility_id, medicine_id)
    grouped: dict[tuple[int, int], list] = {}
    for b in batches:
        if b.quantity > 0:
            grouped.setdefault((b.facility_id, b.medicine_id), []).append(b)

    # Track network shortage demand per medicine (for rescue opportunity estimation)
    network_shortage_by_med: dict[int, int] = {}
    for p in stockout_predictions:
        if p.days_until_stockout is not None and p.days_until_stockout <= 14.0:
            shortage = max(0, math.ceil(p.predicted_daily_demand * 14) - (p.usable_stock + p.incoming_po_stock + p.incoming_transfer_stock))
            if shortage > 0:
                network_shortage_by_med[p.medicine_id] = (
                    network_shortage_by_med.get(p.medicine_id, 0) + shortage
                )

    results: list[ExpiryBatchRisk] = []

    for (fac_id, med_id), med_batches in grouped.items():
        fac = facility_map.get(fac_id)
        med = medicine_map.get(med_id)
        if not fac or not med:
            continue

        pred = pred_map.get((fac_id, med_id))
        daily_demand = pred.predicted_daily_demand if pred else 0.0

        # Separate already expired vs unexpired
        expired_batches = [b for b in med_batches if b.expiry_date <= reference_date]
        usable_batches = sorted(
            [b for b in med_batches if b.expiry_date > reference_date],
            key=lambda b: (b.expiry_date, b.received_date, b.id),
        )

        # Confirmed wastage: already expired batches
        for b in expired_batches:
            days_rem = (b.expiry_date - reference_date).days
            results.append(
                ExpiryBatchRisk(
                    batch_id=b.id,
                    batch_number=b.batch_number,
                    facility_id=fac.id,
                    facility_name=fac.name,
                    medicine_id=med.id,
                    medicine_name=med.name,
                    unit=med.unit,
                    available_quantity=b.quantity,
                    received_date=b.received_date,
                    expiry_date=b.expiry_date,
                    days_remaining=days_rem,
                    is_expired=True,
                    daily_demand=daily_demand,
                    estimated_consumed_before_expiry=0,
                    estimated_unused_quantity=b.quantity,
                    confirmed_wastage_units=b.quantity,
                    potential_wastage_units=0,
                    potentially_transferable_units=0,
                    potential_recovery_units=0,
                    rescue_opportunity="Expired — quarantine & dispose per protocol",
                    risk_level="Expired",
                    explanation=(
                        f"Batch {b.batch_number} expired on {b.expiry_date.isoformat()} "
                        f"({abs(days_rem)} days ago). Confirmed wastage: {b.quantity} {med.unit}; "
                        f"excluded from usable inventory and transfers."
                    ),
                )
            )

        # FEFO allocation across unexpired batches so demand is never double-counted
        day_cursor = 0.0
        total_usable = sum(b.quantity for b in usable_batches)
        safety_stock = math.ceil(daily_demand * med.safety_stock_days)
        donor_surplus_cap = max(0, total_usable - safety_stock)
        remaining_transfer_cap = donor_surplus_cap

        transport_delay = (
            scenario.transport_delay_days
            if scenario and scenario.scenario_type in ("transport_delay", "combined_crisis")
            else 0
        )
        is_disrupted = (
            scenario is not None
            and scenario.scenario_type in ("facility_disruption", "combined_crisis")
            and scenario.disrupted_facility_id == fac.id
        )

        for b in usable_batches:
            days_rem = (b.expiry_date - reference_date).days
            if daily_demand > 0:
                consumable_days = max(0.0, days_rem - day_cursor)
                est_consumed = min(b.quantity, int(math.floor(consumable_days * daily_demand)))
                est_unused = max(0, b.quantity - est_consumed)
                day_cursor += est_consumed / daily_demand
            else:
                est_consumed = 0
                est_unused = b.quantity

            # Determine transferable portion respecting donor safety stock and transit window
            min_transit_required = 1 + transport_delay + 1
            if is_disrupted or days_rem <= min_transit_required or est_unused <= 0:
                potentially_transferable = 0
            else:
                potentially_transferable = min(est_unused, remaining_transfer_cap)
                remaining_transfer_cap = max(0, remaining_transfer_cap - potentially_transferable)

            med_shortage_demand = network_shortage_by_med.get(med.id, 0)
            # Exclude this facility's own shortage if any
            if pred and pred.days_until_stockout is not None and pred.days_until_stockout <= 14.0:
                own_shortage = max(0, math.ceil(pred.predicted_daily_demand * 14) - (pred.usable_stock + pred.incoming_po_stock + pred.incoming_transfer_stock))
                med_shortage_demand = max(0, med_shortage_demand - own_shortage)

            potential_recovery = min(potentially_transferable, med_shortage_demand)

            # Classify expiry risk
            if est_unused > 0 and days_rem <= 14:
                risk_level = "Critical"
            elif est_unused > 0 and days_rem <= 30:
                risk_level = "Warning"
            elif days_rem <= EXPIRY_ALERT_WINDOW_DAYS or est_unused > 0:
                risk_level = "Monitor"
            else:
                # Healthy batch far from expiry and fully consumable locally
                continue

            if potential_recovery > 0:
                rescue_opportunity = (
                    f"Redistribute up to {potential_recovery} {med.unit} to shortage facilities"
                )
            elif potentially_transferable > 0:
                rescue_opportunity = (
                    f"{potentially_transferable} {med.unit} transferable; no active peer shortage"
                )
            elif is_disrupted:
                rescue_opportunity = "Outbound transfers paused due to simulated facility disruption"
            elif days_rem <= min_transit_required:
                rescue_opportunity = "Insufficient shelf life remaining for inter-facility transit"
            else:
                rescue_opportunity = "Local consumption promotion / monitor closely"

            if est_unused > 0:
                explanation = (
                    f"Batch {b.batch_number} expires in {days_rem} days ({b.expiry_date.isoformat()}). "
                    f"Under FEFO allocation at {daily_demand:.1f} {med.unit}/day, {est_consumed} {med.unit} "
                    f"will be consumed locally before expiry, leaving {est_unused} {med.unit} as potential wastage."
                )
            else:
                explanation = (
                    f"Batch {b.batch_number} expires in {days_rem} days ({b.expiry_date.isoformat()}), "
                    f"but local FEFO consumption ({daily_demand:.1f} {med.unit}/day) is projected to consume "
                    f"all {b.quantity} {med.unit} prior to expiry."
                )

            results.append(
                ExpiryBatchRisk(
                    batch_id=b.id,
                    batch_number=b.batch_number,
                    facility_id=fac.id,
                    facility_name=fac.name,
                    medicine_id=med.id,
                    medicine_name=med.name,
                    unit=med.unit,
                    available_quantity=b.quantity,
                    received_date=b.received_date,
                    expiry_date=b.expiry_date,
                    days_remaining=days_rem,
                    is_expired=False,
                    daily_demand=daily_demand,
                    estimated_consumed_before_expiry=est_consumed,
                    estimated_unused_quantity=est_unused,
                    confirmed_wastage_units=0,
                    potential_wastage_units=est_unused,
                    potentially_transferable_units=potentially_transferable,
                    potential_recovery_units=potential_recovery,
                    rescue_opportunity=rescue_opportunity,
                    risk_level=risk_level,
                    explanation=explanation,
                )
            )

    severity_rank = {"Expired": 0, "Critical": 1, "Warning": 2, "Monitor": 3}
    results.sort(
        key=lambda r: (
            severity_rank[r.risk_level],
            -r.potential_wastage_units,
            r.days_remaining,
        )
    )
    return results
