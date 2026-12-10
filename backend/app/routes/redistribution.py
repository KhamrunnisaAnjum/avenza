"""Smart Medicine Redistribution endpoints for AVENZA."""

from __future__ import annotations

from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import Facility, InventoryBatch, Medicine, Transfer, User
from app.schemas import RedistributionActionRequest, TransferRecordResponse
from app.services.auth import (
    coordinator_facility_id,
    get_current_user,
    require_transfer_responder,
)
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
    fid = coordinator_facility_id(current_user)
    snapshot = compute_network_intelligence(db, scenario=simulation_store.get())
    history_query = (
        db.query(Transfer)
        .options(
            joinedload(Transfer.medicine),
            joinedload(Transfer.donor_facility),
            joinedload(Transfer.receiver_facility),
            joinedload(Transfer.batch),
        )
        .order_by(Transfer.created_at.desc())
    )
    if fid is not None:
        history_query = history_query.filter(
            (Transfer.donor_facility_id == fid) | (Transfer.receiver_facility_id == fid)
        )
    history_rows = history_query.all()

    feasible = snapshot.feasible_transfers
    infeasible = snapshot.infeasible_transfers[:20]

    if fid is not None:
        feasible = [
            t for t in feasible if t.donor_facility_id == fid or t.receiver_facility_id == fid
        ]
        infeasible = [
            t for t in infeasible if t.donor_facility_id == fid or t.receiver_facility_id == fid
        ]

    return {
        "is_simulated_data": True,
        "simulation_active": simulation_store.get() is not None,
        "reference_date": snapshot.reference_date,
        "feasible_recommendations": feasible,
        "infeasible_candidates": infeasible,
        "transfer_history": [_serialize_transfer(tr) for tr in history_rows],
    }


def _transfer_entities(db: Session, payload: RedistributionActionRequest, *, lock_donor: bool = False):
    if payload.donor_facility_id == payload.receiver_facility_id:
        raise HTTPException(status_code=400, detail="Donor and receiver facilities must be different.")

    donor_query = db.query(Facility).filter(Facility.id == payload.donor_facility_id)
    if lock_donor:
        donor_query = donor_query.with_for_update()
    donor = donor_query.first()
    receiver = db.get(Facility, payload.receiver_facility_id)
    medicine = db.get(Medicine, payload.medicine_id)
    batch = db.query(InventoryBatch).filter_by(
        id=payload.batch_id,
        facility_id=payload.donor_facility_id,
        medicine_id=payload.medicine_id,
    ).first()

    if donor is None or receiver is None or medicine is None or batch is None:
        raise HTTPException(status_code=404, detail="Facility, medicine, or matching donor batch not found.")
    return donor, receiver, medicine, batch


@router.post("/approve")
def approve_transfer(
    payload: RedistributionActionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_transfer_responder),
):
    """Approve a feasible transfer: deduct donor batch inventory and record transfer."""
    coordinator_facility_id(current_user, payload.donor_facility_id, payload.receiver_facility_id)
    if simulation_store.get() is not None:
        raise HTTPException(
            status_code=409,
            detail="Reset the active Crisis Simulation before committing inventory transfers.",
        )

    ref = date.today()
    donor, receiver, medicine, batch = _transfer_entities(db, payload, lock_donor=True)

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

    est_arrival = ref + timedelta(days=estimate_transport_days(donor, receiver))
    if batch.expiry_date <= est_arrival:
        raise HTTPException(
            status_code=400,
            detail=f"Batch {batch.batch_number} expires on {batch.expiry_date} before arrival on {est_arrival}.",
        )

    # The same engine ranks and bounds transfers on the recommendations page.
    snapshot = compute_network_intelligence(db, reference_date=ref)
    candidate = next(
        (
            rec for rec in snapshot.feasible_transfers
            if rec.donor_facility_id == donor.id and rec.receiver_facility_id == receiver.id
            and rec.medicine_id == medicine.id and rec.batch_id == batch.id
        ),
        None,
    )
    if candidate is None or payload.quantity > candidate.transfer_quantity:
        raise HTTPException(
            status_code=409,
            detail="This transfer no longer meets current receiver need, donor stock, or arrival constraints. Refresh recommendations and try again.",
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
    coordinator_facility_id(current_user, payload.donor_facility_id, payload.receiver_facility_id)
    if simulation_store.get() is not None:
        raise HTTPException(
            status_code=409,
            detail="Reset the active Crisis Simulation before modifying transfer records.",
        )

    donor, receiver, medicine, batch = _transfer_entities(db, payload)
    est_arrival = date.today() + timedelta(days=estimate_transport_days(donor, receiver))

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
