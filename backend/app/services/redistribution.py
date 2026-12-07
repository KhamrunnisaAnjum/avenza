"""Smart Medicine Redistribution Engine for AVENZA.

Identifies surplus donor facilities and shortage receivers, enforces all seven
mandatory clinical and operational constraints, prioritizes expiry rescue and
shortage urgency, and provides full explainability for both feasible and
rejected/infeasible transfer candidates.
"""

from __future__ import annotations

from datetime import date, timedelta
import math
from typing import Optional

from app.schemas import RedistributionRecommendation, SimulationConfig


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate great-circle distance between two facility coordinates in km."""
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = (
        math.sin(dphi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    )
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def estimate_transport_days(
    donor,
    receiver,
    transport_delay_days: int = 0,
) -> int:
    """Estimate inter-facility transit days from geographic distance plus delays."""
    dist_km = haversine_km(
        donor.latitude, donor.longitude, receiver.latitude, receiver.longitude
    )
    if dist_km <= 40.0:
        base_days = 1
    elif dist_km <= 180.0:
        base_days = 2
    else:
        base_days = 3
    return base_days + max(0, transport_delay_days)


def generate_redistribution_recommendations(
    facilities: list,
    medicines: list,
    batches: list,
    stockout_predictions: list,
    existing_transfers: list,
    reference_date: date,
    scenario: Optional[SimulationConfig] = None,
    include_infeasible: bool = True,
) -> tuple[list[RedistributionRecommendation], list[RedistributionRecommendation]]:
    """Generate ranked feasible redistribution proposals and explained infeasible candidates."""
    facility_map = {f.id: f for f in facilities}
    medicine_map = {m.id: m for m in medicines}
    pred_map = {(p.facility_id, p.medicine_id): p for p in stockout_predictions}

    transport_delay = (
        scenario.transport_delay_days
        if scenario and scenario.scenario_type in ("transport_delay", "combined_crisis")
        else 0
    )
    disrupted_facility_id = (
        scenario.disrupted_facility_id
        if scenario and scenario.scenario_type in ("facility_disruption", "combined_crisis")
        else None
    )

    # Track user-rejected proposals so they are not re-recommended
    rejected_keys = {
        (t.donor_facility_id, t.receiver_facility_id, t.medicine_id, t.batch_id)
        for t in existing_transfers
        if t.status == "rejected"
    }

    # Index batches by (facility_id, medicine_id)
    batch_index: dict[tuple[int, int], list] = {}
    for b in batches:
        if b.quantity > 0:
            batch_index.setdefault((b.facility_id, b.medicine_id), []).append(b)

    feasible: list[RedistributionRecommendation] = []
    infeasible: list[RedistributionRecommendation] = []

    for med in medicines:
        # Receivers: facilities with actual demand and shortage/moderate risk (<= 14 days runway)
        receivers = []
        for fac in facilities:
            pred = pred_map.get((fac.id, med.id))
            if not pred or pred.predicted_daily_demand <= 0:
                continue
            if pred.days_until_stockout is None or pred.days_until_stockout > 14.0:
                continue
            target_stock = math.ceil(pred.predicted_daily_demand * 14.0)
            effective_stock = (
                pred.usable_stock + pred.incoming_po_stock + pred.incoming_transfer_stock
            )
            shortage_qty = max(0, target_stock - effective_stock)
            if shortage_qty > 0:
                receivers.append((pred, shortage_qty))

        if not receivers:
            continue

        # Process most urgent receivers first
        receivers.sort(
            key=lambda item: (
                item[0].days_until_stockout if item[0].days_until_stockout is not None else 999.0,
                -item[1],
            )
        )

        # Track remaining donor surplus and remaining batch quantities during allocation
        donor_remaining_surplus: dict[int, int] = {}
        donor_safety_map: dict[int, int] = {}
        donor_usable_map: dict[int, int] = {}
        donor_demand_map: dict[int, float] = {}

        for fac in facilities:
            pred = pred_map.get((fac.id, med.id))
            usable = pred.usable_stock if pred else sum(
                b.quantity
                for b in batch_index.get((fac.id, med.id), [])
                if b.expiry_date > reference_date
            )
            demand = pred.predicted_daily_demand if pred else 0.0
            safety = math.ceil(demand * med.safety_stock_days)
            # Retain at least safety stock AND > 7 days runway so donor never enters High/Critical shortage
            min_retain = max(safety, math.ceil(demand * 8.0)) if demand > 0 else safety
            surplus = max(0, usable - min_retain)
            donor_usable_map[fac.id] = usable
            donor_safety_map[fac.id] = safety
            donor_demand_map[fac.id] = demand
            donor_remaining_surplus[fac.id] = surplus

        batch_remaining: dict[int, int] = {}
        for fac in facilities:
            for b in batch_index.get((fac.id, med.id), []):
                batch_remaining[b.id] = b.quantity

        receiver_remaining_need: dict[int, int] = {
            pred.facility_id: need for pred, need in receivers
        }

        for rec_pred, initial_shortage in receivers:
            rec_fac = facility_map[rec_pred.facility_id]
            if receiver_remaining_need[rec_fac.id] <= 0:
                continue

            # Candidate donor batches sorted FEFO (near-expiry first to maximize rescue)
            candidate_pairs: list[tuple] = []
            for don_fac in facilities:
                if don_fac.id == rec_fac.id:
                    continue
                don_batches = batch_index.get((don_fac.id, med.id), [])
                for b in don_batches:
                    candidate_pairs.append((don_fac, b))

            # Sort by unexpired first, earliest expiry first (FEFO), largest surplus
            candidate_pairs.sort(
                key=lambda pair: (
                    pair[1].expiry_date <= reference_date,
                    pair[1].expiry_date,
                    -donor_remaining_surplus.get(pair[0].id, 0),
                )
            )

            for don_fac, batch in candidate_pairs:
                if receiver_remaining_need[rec_fac.id] <= 0:
                    break

                if (don_fac.id, rec_fac.id, med.id, batch.id) in rejected_keys:
                    continue

                avail_batch_qty = batch_remaining.get(batch.id, 0)
                if avail_batch_qty <= 0:
                    continue

                don_usable = donor_usable_map[don_fac.id]
                don_safety = donor_safety_map[don_fac.id]
                don_demand = donor_demand_map[don_fac.id]
                don_surplus = donor_remaining_surplus[don_fac.id]

                transport_days = estimate_transport_days(
                    don_fac, rec_fac, transport_delay_days=transport_delay
                )
                est_arrival = reference_date + timedelta(days=transport_days)
                batch_days_rem = (batch.expiry_date - reference_date).days

                rejection_reasons: list[str] = []

                # Constraint 3: Only usable, unexpired stock
                if batch.expiry_date <= reference_date:
                    rejection_reasons.append(
                        f"Batch {batch.batch_number} expired on {batch.expiry_date.isoformat()}."
                    )

                # Facility disruption check
                if disrupted_facility_id == don_fac.id:
                    rejection_reasons.append(
                        f"{don_fac.name} is offline as a donor under the simulated facility disruption."
                    )

                # Constraint 1 & 7: Donor safety stock & no donor shortage created
                if don_surplus <= 0:
                    rejection_reasons.append(
                        f"{don_fac.name} has no surplus above its {don_safety} {med.unit} safety stock "
                        f"(usable: {don_usable} {med.unit})."
                    )

                # Constraint 4: Batch must remain usable through transportation period
                if batch.expiry_date > reference_date and batch_days_rem <= transport_days:
                    rejection_reasons.append(
                        f"Batch {batch.batch_number} expires in {batch_days_rem} day(s) "
                        f"before the {transport_days}-day transit completes."
                    )

                # Constraint 5: Transfer must arrive before receiver's predicted stockout
                rec_days = rec_pred.days_until_stockout
                if rec_days is not None and transport_days >= rec_days:
                    rejection_reasons.append(
                        f"Estimated arrival ({transport_days} days, {est_arrival.isoformat()}) "
                        f"is not before {rec_fac.name}'s projected stockout ({rec_days:.1f} days)."
                    )

                if rejection_reasons:
                    if include_infeasible:
                        # Record only meaningful near-miss infeasible candidates (not every 0-surplus batch)
                        is_noteworthy = (
                            don_surplus > 0
                            or batch.expiry_date <= reference_date
                            or disrupted_facility_id == don_fac.id
                        )
                        if is_noteworthy:
                            proposed_qty = min(
                                max(1, avail_batch_qty),
                                receiver_remaining_need[rec_fac.id],
                            )
                            infeasible.append(
                                RedistributionRecommendation(
                                    recommendation_key=f"{don_fac.id}-{rec_fac.id}-{med.id}-{batch.id}",
                                    medicine_id=med.id,
                                    medicine_name=med.name,
                                    unit=med.unit,
                                    donor_facility_id=don_fac.id,
                                    donor_facility_name=don_fac.name,
                                    receiver_facility_id=rec_fac.id,
                                    receiver_facility_name=rec_fac.name,
                                    batch_id=batch.id,
                                    batch_number=batch.batch_number,
                                    batch_expiry_date=batch.expiry_date,
                                    batch_days_remaining=batch_days_rem,
                                    transfer_quantity=proposed_qty,
                                    donor_usable_stock=don_usable,
                                    donor_safety_stock=don_safety,
                                    donor_remaining_stock=max(0, don_usable - proposed_qty),
                                    receiver_usable_stock=rec_pred.usable_stock,
                                    receiver_shortage_quantity=initial_shortage,
                                    estimated_transport_days=transport_days,
                                    estimated_arrival_date=est_arrival,
                                    receiver_stockout_date=rec_pred.expected_stockout_date,
                                    receiver_days_until_stockout=rec_days,
                                    urgency_score=0.0,
                                    expiry_rescue_units=0,
                                    feasible=False,
                                    rejection_reasons=rejection_reasons,
                                    explanation="Infeasible: " + " ".join(rejection_reasons),
                                )
                            )
                    continue

                # Constraint 6: Propose quantity <= min(donor surplus, batch qty, receiver need)
                transfer_qty = min(
                    don_surplus,
                    avail_batch_qty,
                    receiver_remaining_need[rec_fac.id],
                )
                if transfer_qty <= 0:
                    continue

                donor_after = don_usable - transfer_qty
                # Constraint 7 double-check: donor runway must stay safe (> 7 days if active demand)
                if don_demand > 0:
                    donor_runway_after = donor_after / don_demand
                    if donor_runway_after <= 7.0 or donor_after < don_safety:
                        continue

                # Estimate expiry rescue: units from this batch that donor wouldn't consume before expiry
                donor_consumable_before_expiry = (
                    int(math.floor(don_demand * batch_days_rem)) if don_demand > 0 else 0
                )
                donor_excess_over_expiry = max(0, avail_batch_qty - donor_consumable_before_expiry)
                expiry_rescue_units = min(transfer_qty, donor_excess_over_expiry)

                # Urgency & benefit score
                rec_urgency = max(1.0, 20.0 - (rec_days if rec_days is not None else 14.0))
                expiry_bonus = 15.0 if batch_days_rem <= 30 else 0.0
                urgency_score = round(
                    rec_urgency * 4.0 + expiry_bonus + min(25.0, transfer_qty / 10.0),
                    1,
                )

                explanation_parts = [
                    f"{don_fac.name} holds {don_usable} {med.unit} usable ({don_surplus} {med.unit} surplus above its {don_safety} {med.unit} safety stock).",
                    f"Transferring {transfer_qty} {med.unit} from batch {batch.batch_number} (expires {batch.expiry_date.isoformat()}, {batch_days_rem}d left) leaves {donor_after} {med.unit} at donor.",
                    f"Estimated transit: {transport_days} day(s) arriving {est_arrival.isoformat()}, ahead of {rec_fac.name}'s stockout in {rec_days:.1f} days.",
                ]
                if expiry_rescue_units > 0:
                    explanation_parts.append(
                        f"Rescues {expiry_rescue_units} {med.unit} from potential local expiry wastage."
                    )

                feasible.append(
                    RedistributionRecommendation(
                        recommendation_key=f"{don_fac.id}-{rec_fac.id}-{med.id}-{batch.id}",
                        medicine_id=med.id,
                        medicine_name=med.name,
                        unit=med.unit,
                        donor_facility_id=don_fac.id,
                        donor_facility_name=don_fac.name,
                        receiver_facility_id=rec_fac.id,
                        receiver_facility_name=rec_fac.name,
                        batch_id=batch.id,
                        batch_number=batch.batch_number,
                        batch_expiry_date=batch.expiry_date,
                        batch_days_remaining=batch_days_rem,
                        transfer_quantity=transfer_qty,
                        donor_usable_stock=don_usable,
                        donor_safety_stock=don_safety,
                        donor_remaining_stock=donor_after,
                        receiver_usable_stock=rec_pred.usable_stock,
                        receiver_shortage_quantity=initial_shortage,
                        estimated_transport_days=transport_days,
                        estimated_arrival_date=est_arrival,
                        receiver_stockout_date=rec_pred.expected_stockout_date,
                        receiver_days_until_stockout=rec_days,
                        urgency_score=urgency_score,
                        expiry_rescue_units=expiry_rescue_units,
                        feasible=True,
                        rejection_reasons=[],
                        explanation=" ".join(explanation_parts),
                    )
                )

                # Update remaining pools for subsequent allocations
                donor_remaining_surplus[don_fac.id] -= transfer_qty
                donor_usable_map[don_fac.id] -= transfer_qty
                batch_remaining[batch.id] -= transfer_qty
                receiver_remaining_need[rec_fac.id] -= transfer_qty

    feasible.sort(key=lambda r: (-r.urgency_score, r.receiver_days_until_stockout or 999.0))
    return feasible, infeasible
