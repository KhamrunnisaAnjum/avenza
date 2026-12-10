"""Dashboard and impact summary endpoints for AVENZA."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User
from app.schemas import DashboardResponse, FacilitySummary, ImpactSummary
from app.services.auth import coordinator_facility_id, get_current_user
from app.services.network_engine import compute_impact_summary, compute_network_intelligence
from app.services.simulation import simulation_store

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


def build_facility_summaries(snapshot) -> list[FacilitySummary]:
    """Derive facility-level health metrics strictly from network predictions."""
    summaries: list[FacilitySummary] = []
    for fac in snapshot.facilities:
        fac_preds = [
            p for p in snapshot.stockout_predictions if p.facility_id == fac.id
        ]
        fac_expiry = [
            e
            for e in snapshot.expiry_risks
            if e.facility_id == fac.id
            and e.risk_level in ("Critical", "Warning", "Expired")
        ]
        critical_count = sum(1 for p in fac_preds if p.risk_level == "Critical")
        high_count = sum(1 for p in fac_preds if p.risk_level == "High")
        total_usable = sum(p.usable_stock for p in fac_preds)

        # Count medicines where facility holds > 14 days of stock above demand
        surplus_count = sum(
            1
            for p in fac_preds
            if p.days_until_stockout is not None and p.days_until_stockout > 21.0
        )

        if critical_count > 0:
            status = "Critical"
        elif high_count > 0 or len(fac_expiry) > 0:
            status = "Watch"
        else:
            status = "Healthy"

        summaries.append(
            FacilitySummary(
                id=fac.id,
                name=fac.name,
                facility_type=fac.facility_type,
                location=fac.location,
                latitude=fac.latitude,
                longitude=fac.longitude,
                contact_information=fac.contact_information,
                is_active=fac.is_active,
                monitored_medicines=len(fac_preds),
                total_usable_units=total_usable,
                critical_shortages=critical_count,
                high_shortages=high_count,
                surplus_medicines=surplus_count,
                expiry_risk_batches=len(fac_expiry),
                status=status,
            )
        )
    return summaries


@router.get("", response_model=DashboardResponse)
def get_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DashboardResponse:
    """Return calculated Command Center dashboard metrics, charts, and alerts."""
    scoped_fac_id = coordinator_facility_id(current_user)
    active_scenario = simulation_store.get()
    snapshot = compute_network_intelligence(db, scenario=active_scenario)
    facility_summaries = build_facility_summaries(snapshot)

    preds = snapshot.stockout_predictions
    exps = snapshot.expiry_risks
    transfers = snapshot.feasible_transfers
    proc_recs = snapshot.procurement_recommendations
    facilities_list = snapshot.facilities

    if scoped_fac_id is not None:
        preds = [p for p in preds if p.facility_id == scoped_fac_id]
        exps = [e for e in exps if e.facility_id == scoped_fac_id]
        transfers = [
            t
            for t in transfers
            if t.donor_facility_id == scoped_fac_id or t.receiver_facility_id == scoped_fac_id
        ]
        proc_recs = [p for p in proc_recs if p.facility_id == scoped_fac_id]
        facility_summaries = [f for f in facility_summaries if f.id == scoped_fac_id]
        facilities_list = [f for f in facilities_list if f.id == scoped_fac_id]

    risk_counts = {"Critical": 0, "High": 0, "Moderate": 0, "Low": 0}
    for p in preds:
        risk_counts[p.risk_level] += 1

    risk_breakdown = [
        {"level": level, "count": count} for level, count in risk_counts.items()
    ]

    facility_stock_distribution = [
        {
            "facility_id": fs.id,
            "facility": " ".join(fs.name.split()[:2]),
            "full_name": fs.name,
            "usable_units": fs.total_usable_units,
            "critical_shortages": fs.critical_shortages,
            "surplus_medicines": fs.surplus_medicines,
        }
        for fs in facility_summaries
    ]

    expiry_exposure_by_facility = []
    for fac in facilities_list:
        fac_exp = [e for e in exps if e.facility_id == fac.id]
        expiry_exposure_by_facility.append(
            {
                "facility": " ".join(fac.name.split()[:2]),
                "full_name": fac.name,
                "potential_wastage_units": sum(
                    e.potential_wastage_units for e in fac_exp
                ),
                "confirmed_wastage_units": sum(
                    e.confirmed_wastage_units for e in fac_exp
                ),
                "potentially_transferable_units": sum(
                    e.potentially_transferable_units for e in fac_exp
                ),
            }
        )

    critical_alerts = [
        p for p in preds if p.risk_level in ("Critical", "High")
    ][:8]

    expiry_risk_meds = {
        (e.facility_id, e.medicine_id)
        for e in exps
        if e.potential_wastage_units > 0 or e.confirmed_wastage_units > 0
    }

    procurement_needed = sum(
        1 for p in proc_recs if p.recommended_order_quantity > 0
    )

    return DashboardResponse(
        is_simulated_data=True,
        simulation_active=active_scenario is not None,
        active_scenario=active_scenario,
        reference_date=snapshot.reference_date,
        total_facilities=len(facilities_list),
        medicines_monitored=len({p.medicine_id for p in preds}) if scoped_fac_id else len(snapshot.medicines),
        critical_stockout_alerts=risk_counts["Critical"],
        high_stockout_alerts=risk_counts["High"],
        medicines_at_expiry_risk=len(expiry_risk_meds),
        pending_transfer_recommendations=len(transfers),
        procurement_requirements=procurement_needed,
        risk_breakdown=risk_breakdown,
        facility_stock_distribution=facility_stock_distribution,
        expiry_exposure_by_facility=expiry_exposure_by_facility,
        facility_statuses=facility_summaries,
        critical_alerts=critical_alerts,
        recent_recommendations=transfers[:6],
        impact_summary=_scoped_impact(snapshot, scoped_fac_id),
    )


def _scoped_impact(snapshot, facility_id: int | None) -> ImpactSummary:
    if facility_id is None:
        return snapshot.impact_summary
    return compute_impact_summary(
        [p for p in snapshot.stockout_predictions if p.facility_id == facility_id],
        [e for e in snapshot.expiry_risks if e.facility_id == facility_id],
        [t for t in snapshot.feasible_transfers if facility_id in (t.donor_facility_id, t.receiver_facility_id)],
        [p for p in snapshot.procurement_recommendations if p.facility_id == facility_id],
        [t for t in snapshot.transfers if facility_id in (t.donor_facility_id, t.receiver_facility_id)],
    )


@router.get("/impact", response_model=ImpactSummary)
def get_impact_analysis(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ImpactSummary:
    """Return simulated impact for the network or the coordinator's facility."""
    scope = coordinator_facility_id(current_user)
    snapshot = compute_network_intelligence(db, scenario=simulation_store.get())
    return _scoped_impact(snapshot, scope)
