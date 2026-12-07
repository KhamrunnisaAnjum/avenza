"""Unified intelligence orchestration and impact calculation for AVENZA."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from typing import Optional

from sqlalchemy.orm import Session, joinedload

from app.models import (
    ConsumptionRecord,
    Facility,
    InventoryBatch,
    Medicine,
    PurchaseOrder,
    Supplier,
    Transfer,
)
from app.schemas import (
    ExpiryBatchRisk,
    ImpactSummary,
    ProcurementRecommendation,
    RedistributionRecommendation,
    SimulationConfig,
    StockoutPrediction,
)
from app.services.expiry import analyze_expiry_risks
from app.services.forecasting import build_stockout_predictions
from app.services.procurement import generate_procurement_recommendations
from app.services.redistribution import generate_redistribution_recommendations


@dataclass
class NetworkSnapshot:
    reference_date: date
    facilities: list[Facility]
    medicines: list[Medicine]
    suppliers: list[Supplier]
    batches: list[InventoryBatch]
    consumption_records: list[ConsumptionRecord]
    transfers: list[Transfer]
    purchase_orders: list[PurchaseOrder]
    stockout_predictions: list[StockoutPrediction]
    expiry_risks: list[ExpiryBatchRisk]
    feasible_transfers: list[RedistributionRecommendation]
    infeasible_transfers: list[RedistributionRecommendation]
    procurement_recommendations: list[ProcurementRecommendation]
    impact_summary: ImpactSummary


def load_network_entities(db: Session) -> dict:
    """Load all supply network entities cleanly from SQLAlchemy."""
    facilities = db.query(Facility).order_by(Facility.id).all()
    suppliers = db.query(Supplier).order_by(Supplier.id).all()
    medicines = (
        db.query(Medicine)
        .options(joinedload(Medicine.default_supplier))
        .order_by(Medicine.id)
        .all()
    )
    batches = db.query(InventoryBatch).order_by(InventoryBatch.id).all()
    consumption_records = db.query(ConsumptionRecord).all()
    transfers = db.query(Transfer).order_by(Transfer.created_at.desc()).all()
    purchase_orders = db.query(PurchaseOrder).order_by(PurchaseOrder.created_at.desc()).all()

    return {
        "facilities": facilities,
        "suppliers": suppliers,
        "medicines": medicines,
        "batches": batches,
        "consumption_records": consumption_records,
        "transfers": transfers,
        "purchase_orders": purchase_orders,
    }


def compute_impact_summary(
    stockout_predictions: list[StockoutPrediction],
    expiry_risks: list[ExpiryBatchRisk],
    feasible_transfers: list[RedistributionRecommendation],
    procurement_recommendations: list[ProcurementRecommendation],
    existing_transfers: list[Transfer],
) -> ImpactSummary:
    """Compute simulated/estimated network impact strictly from calculated state."""
    critical_or_high_pairs = {
        (p.facility_id, p.medicine_id)
        for p in stockout_predictions
        if p.risk_level in ("Critical", "High")
    }
    addressed_pairs = {
        (t.receiver_facility_id, t.medicine_id)
        for t in feasible_transfers
        if (t.receiver_facility_id, t.medicine_id) in critical_or_high_pairs
    }
    approved_transfers = [t for t in existing_transfers if t.status == "approved"]
    approved_units = sum(t.quantity for t in approved_transfers)

    rescued_from_expiry = sum(t.expiry_rescue_units for t in feasible_transfers)
    confirmed_wastage = sum(r.confirmed_wastage_units for r in expiry_risks)
    potential_wastage = sum(r.potential_wastage_units for r in expiry_risks)
    procurement_reduced = sum(
        p.avoided_via_redistribution_units for p in procurement_recommendations
    )

    supported_facilities = {
        t.receiver_facility_id for t in feasible_transfers
    } | {t.receiver_facility_id for t in approved_transfers}

    return ImpactSummary(
        is_simulated_data=True,
        disclaimer=(
            "All metrics are estimated from AVENZA's simulated healthcare supply network "
            "and analytical models. They do not represent verified clinical or financial outcomes."
        ),
        potential_stockouts_addressed=len(addressed_pairs),
        medicine_units_potentially_rescued_from_expiry=rescued_from_expiry,
        transfer_recommendations_generated=len(feasible_transfers),
        approved_transfers_count=len(approved_transfers),
        approved_units_redistributed=approved_units,
        procurement_units_reduced_via_redistribution=procurement_reduced,
        facilities_supported=len(supported_facilities),
        confirmed_wastage_units=confirmed_wastage,
        potential_wastage_units=potential_wastage,
    )


def compute_network_intelligence(
    db: Session,
    scenario: Optional[SimulationConfig] = None,
    reference_date: Optional[date] = None,
    entities: Optional[dict] = None,
) -> NetworkSnapshot:
    """Run all AVENZA analytical engines without mutating database state."""
    ref_date = reference_date or date.today()
    data = entities or load_network_entities(db)

    stockouts = build_stockout_predictions(
        facilities=data["facilities"],
        medicines=data["medicines"],
        batches=data["batches"],
        consumption_records=data["consumption_records"],
        purchase_orders=data["purchase_orders"],
        transfers=data["transfers"],
        reference_date=ref_date,
        scenario=scenario,
    )

    expiry_risks = analyze_expiry_risks(
        facilities=data["facilities"],
        medicines=data["medicines"],
        batches=data["batches"],
        stockout_predictions=stockouts,
        reference_date=ref_date,
        scenario=scenario,
    )

    feasible_transfers, infeasible_transfers = generate_redistribution_recommendations(
        facilities=data["facilities"],
        medicines=data["medicines"],
        batches=data["batches"],
        stockout_predictions=stockouts,
        existing_transfers=data["transfers"],
        reference_date=ref_date,
        scenario=scenario,
        include_infeasible=True,
    )

    procurement_recs = generate_procurement_recommendations(
        facilities=data["facilities"],
        medicines=data["medicines"],
        stockout_predictions=stockouts,
        feasible_transfers=feasible_transfers,
        scenario=scenario,
    )

    impact = compute_impact_summary(
        stockout_predictions=stockouts,
        expiry_risks=expiry_risks,
        feasible_transfers=feasible_transfers,
        procurement_recommendations=procurement_recs,
        existing_transfers=data["transfers"],
    )

    return NetworkSnapshot(
        reference_date=ref_date,
        facilities=data["facilities"],
        medicines=data["medicines"],
        suppliers=data["suppliers"],
        batches=data["batches"],
        consumption_records=data["consumption_records"],
        transfers=data["transfers"],
        purchase_orders=data["purchase_orders"],
        stockout_predictions=stockouts,
        expiry_risks=expiry_risks,
        feasible_transfers=feasible_transfers,
        infeasible_transfers=infeasible_transfers,
        procurement_recommendations=procurement_recs,
        impact_summary=impact,
    )
