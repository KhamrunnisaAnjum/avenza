"""Smart Medicine Redistribution endpoints for AVENZA."""

from __future__ import annotations

from datetime import date, timedelta
import math

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import Facility, InventoryBatch, Medicine, Transfer, User
from app.schemas import RedistributionActionRequest, TransferRecordResponse
from app.services.auth import (
    ROLE_COORDINATOR,
    get_current_user,
    require_transfer_responder,
)
from app.services.forecasting import compute_demand_forecast
from app.services.network_engine import compute_network_intelligence
from app.services.redistribution import estimate_transport_days
from app.services.simulation import simulation_store

router = APIRouter(prefix="/api/redistribution", tags=["Redistribution"])


def _serialize_transfer(tr: Transfer) -> TransferRecordResponse:
    return TransferRecordResponse(
        id=tr.id,
        medicine_id=tr.medicine_id,
        medicine_name=tr.medicine.name,
        unit=tr.medicine.unit,
        donor_facility_id=tr.donor_facility_id,
        donor_facility_name=tr.donor_facility.name,
        receiver_facility_id=tr.receiver_facility_id,
        receiver_facility_name=tr.receiver_facility.name,
        batch_id=tr.batch_id,
        batch_number=tr.batch.batch_number,
        quantity=tr.quantity,
        estimated_arrival=tr.estimated_arrival,
        status=tr.status,
        rationale=tr.rationale,
        created_at=tr.created_at,
    )


@router.get("/recommendations")
def get_redistribution_recommendations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List ranked feasible transfer recommendations, infeasible checks, and transfer log."""
    snapshot = compute_network_intelligence(db, scenario=simulation_store.get())
    history_rows = (
        db.query(Transfer)
        .options(
            joinedload(Transfer.medicine),
            joinedload(Transfer.donor_facility),
            joinedload(Transfer.receiver_facility),
            joinedload(Transfer.batch),
        )
        .order_by(Transfer.created_at.desc())
        .all()
    )

    feasible = snapshot.feasible_transfers
    infeasible = snapshot.infeasible_transfers[:20]

    if current_user.role == ROLE_COORDINATOR and current_user.facility_id:
        fid = current_user.facility_id
        feasible = [
            t for t in feasible if t.donor_facility_id == fid or t.receiver_facility_id == fid
        ]
        infeasible = [
            t for t in infeasible if t.donor_facility_id == fid or t.receiver_facility_id == fid
        ]
        history_rows = [
            tr for tr in history_rows if tr.donor_facility_id == fid or tr.receiver_facility_id == fid
        ]

    return {
        "is_simulated_data": True,
        "simulation_active": simulation_store.get() is not None,
        "reference_date": snapshot.reference_date,
        "feasible_recommendations": feasible,
        "infeasible_candidates": infeasible,
        "transfer_history": [_serialize_transfer(tr) for tr in history_rows],
    }


@router.post("/approve")
def approve_transfer(
    payload: RedistributionActionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_transfer_responder),
):
    """Approve a feasible transfer: deduct donor batch inventory and record transfer."""
    if (
        current_user.role == ROLE_COORDINATOR
        and current_user.facility_id not in (payload.donor_facility_id, payload.receiver_facility_id)
    ):
        raise HTTPException(
            status_code=403,
            detail="Hospital Inventory Coordinators can only approve transfers involving their assigned hospital.",
        )
    if simulation_store.get() is not None:
        raise HTTPException(
            status_code=409,
            detail="Reset the active Crisis Simulation before committing inventory transfers.",
        )

    if payload.donor_facility_id == payload.receiver_facility_id:
        raise HTTPException(
            status_code=400,
            detail="Donor and receiver facilities must be different.",
        )

    ref = date.today()
    donor = db.query(Facility).filter(Facility.id == payload.donor_facility_id).first()
    receiver = db.query(Facility).filter(Facility.id == payload.receiver_facility_id).first()
    medicine = db.query(Medicine).filter(Medicine.id == payload.medicine_id).first()
    batch = (
        db.query(InventoryBatch)
        .filter(
            InventoryBatch.id == payload.batch_id,
            InventoryBatch.facility_id == payload.donor_facility_id,
            InventoryBatch.medicine_id == payload.medicine_id,
        )
        .first()
    )

    if not donor or not receiver or not medicine or not batch:
        raise HTTPException(
            status_code=404,
            detail="Facility, medicine, or donor batch not found.",
        )

    if batch.expiry_date <= ref:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot transfer expired batch {batch.batch_number}.",
        )

    if batch.quantity < payload.quantity:
        raise HTTPException(
            status_code=400,
            detail=f"Requested quantity ({payload.quantity}) exceeds batch available quantity ({batch.quantity}).",
        )

    transport_days = estimate_transport_days(donor, receiver)
    est_arrival = payload.estimated_arrival or (ref + timedelta(days=transport_days))
    if batch.expiry_date <= est_arrival:
        raise HTTPException(
            status_code=400,
            detail=f"Batch {batch.batch_number} expires on {batch.expiry_date} before arrival on {est_arrival}.",
        )

    # Enforce donor safety stock
    donor_batches = (
        db.query(InventoryBatch)
        .filter(
            InventoryBatch.facility_id == donor.id,
            InventoryBatch.medicine_id == medicine.id,
            InventoryBatch.expiry_date > ref,
        )
        .all()
    )
    donor_usable = sum(b.quantity for b in donor_batches)
    donor_cons = [
        c
        for c in donor.consumption_records
        if c.medicine_id == medicine.id
    ]
    forecast = compute_demand_forecast(donor_cons, reference_date=ref)
    donor_safety = math.ceil(forecast.predicted_daily_demand * medicine.safety_stock_days)
    if donor_usable - payload.quantity < donor_safety:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Transfer rejected: would reduce {donor.name} usable stock to "
                f"{donor_usable - payload.quantity} {medicine.unit}, below safety stock ({donor_safety} {medicine.unit})."
            ),
        )

    # Mutate donor batch and create transfer record
    batch.quantity -= payload.quantity
    transfer = Transfer(
        medicine_id=medicine.id,
        donor_facility_id=donor.id,
        receiver_facility_id=receiver.id,
        batch_id=batch.id,
        quantity=payload.quantity,
        estimated_arrival=est_arrival,
        status="approved",
        rationale=payload.rationale
        or f"Approved redistribution of {payload.quantity} {medicine.unit} from {donor.name} to {receiver.name}.",
    )
    db.add(transfer)
    db.commit()
    db.refresh(transfer)

    # Reload with relationships
    saved = (
        db.query(Transfer)
        .options(
            joinedload(Transfer.medicine),
            joinedload(Transfer.donor_facility),
            joinedload(Transfer.receiver_facility),
            joinedload(Transfer.batch),
        )
        .filter(Transfer.id == transfer.id)
        .first()
    )

    return {
        "message": f"Approved transfer of {payload.quantity} {medicine.unit} of {medicine.name} to {receiver.name}.",
        "transfer": _serialize_transfer(saved),
    }


@router.post("/reject")
def reject_transfer(
    payload: RedistributionActionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_transfer_responder),
):
    """Reject a proposed transfer and record the decision."""
    if (
        current_user.role == ROLE_COORDINATOR
        and current_user.facility_id not in (payload.donor_facility_id, payload.receiver_facility_id)
    ):
        raise HTTPException(
            status_code=403,
            detail="Hospital Inventory Coordinators can only reject transfers involving their assigned hospital.",
        )
    if simulation_store.get() is not None:
        raise HTTPException(
            status_code=409,
            detail="Reset the active Crisis Simulation before modifying transfer records.",
        )

    ref = date.today()
    donor = db.query(Facility).filter(Facility.id == payload.donor_facility_id).first()
    receiver = db.query(Facility).filter(Facility.id == payload.receiver_facility_id).first()
    medicine = db.query(Medicine).filter(Medicine.id == payload.medicine_id).first()
    batch = db.query(InventoryBatch).filter(InventoryBatch.id == payload.batch_id).first()

    if not donor or not receiver or not medicine or not batch:
        raise HTTPException(status_code=404, detail="Transfer reference entities not found.")

    transport_days = estimate_transport_days(donor, receiver)
    est_arrival = payload.estimated_arrival or (ref + timedelta(days=transport_days))

    transfer = Transfer(
        medicine_id=medicine.id,
        donor_facility_id=donor.id,
        receiver_facility_id=receiver.id,
        batch_id=batch.id,
        quantity=payload.quantity,
        estimated_arrival=est_arrival,
        status="rejected",
        rationale=payload.rationale or "Rejected by supply coordinator.",
    )
    db.add(transfer)
    db.commit()
    db.refresh(transfer)

    saved = (
        db.query(Transfer)
        .options(
            joinedload(Transfer.medicine),
            joinedload(Transfer.donor_facility),
            joinedload(Transfer.receiver_facility),
            joinedload(Transfer.batch),
        )
        .filter(Transfer.id == transfer.id)
        .first()
    )

    return {
        "message": f"Rejected transfer proposal for {medicine.name} ({donor.name} → {receiver.name}).",
        "transfer": _serialize_transfer(saved),
    }
