"""Facility network endpoints for AVENZA."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Facility, User
from app.routes.dashboard import build_facility_summaries
from app.schemas import CreateFacilityRequest, UpdateFacilityRequest
from app.services.auth import ROLE_COORDINATOR, get_current_user, require_admin
from app.services.network_engine import compute_network_intelligence
from app.services.simulation import simulation_store

router = APIRouter(prefix="/api/facilities", tags=["Facilities"])


@router.get("")
def list_facilities(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List healthcare facilities (scoped to assigned hospital for Coordinators)."""
    snapshot = compute_network_intelligence(db, scenario=simulation_store.get())
    summaries = build_facility_summaries(snapshot)
    if current_user.role == ROLE_COORDINATOR and current_user.facility_id:
        summaries = [f for f in summaries if f.id == current_user.facility_id]
    return {
        "is_simulated_data": True,
        "simulation_active": simulation_store.get() is not None,
        "facilities": summaries,
    }


@router.get("/{facility_id}")
def get_facility_detail(
    facility_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get detailed inventory, stockout risks, and expiry exposure for a facility."""
    if (
        current_user.role == ROLE_COORDINATOR
        and current_user.facility_id
        and facility_id != current_user.facility_id
    ):
        raise HTTPException(
            status_code=403,
            detail="Hospital Inventory Coordinators can only view their assigned hospital.",
        )
    snapshot = compute_network_intelligence(db, scenario=simulation_store.get())
    summaries = {f.id: f for f in build_facility_summaries(snapshot)}
    summary = summaries.get(facility_id)
    if not summary:
        raise HTTPException(status_code=404, detail="Facility not found")

    predictions = [
        p for p in snapshot.stockout_predictions if p.facility_id == facility_id
    ]
    expiry_batches = [
        e for e in snapshot.expiry_risks if e.facility_id == facility_id
    ]
    outgoing = [
        t for t in snapshot.feasible_transfers if t.donor_facility_id == facility_id
    ]
    incoming = [
        t for t in snapshot.feasible_transfers if t.receiver_facility_id == facility_id
    ]

    return {
        "is_simulated_data": True,
        "facility": summary,
        "stockout_predictions": predictions,
        "expiry_risks": expiry_batches,
        "recommended_outgoing_transfers": outgoing,
        "recommended_incoming_transfers": incoming,
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def create_facility(
    payload: CreateFacilityRequest,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Add a new healthcare facility to the AVENZA network (Network Administrator only)."""
    existing = db.query(Facility).filter(Facility.name == payload.name.strip()).first()
    if existing:
        raise HTTPException(status_code=409, detail="A facility with this name already exists.")

    fac = Facility(
        name=payload.name.strip(),
        facility_type=payload.facility_type.strip(),
        location=payload.location.strip(),
        latitude=payload.latitude,
        longitude=payload.longitude,
        contact_information=payload.contact_information.strip(),
        is_active=True,
    )
    db.add(fac)
    db.commit()
    db.refresh(fac)
    return {"message": f"Facility '{fac.name}' added to network.", "facility_id": fac.id}


@router.patch("/{facility_id}")
def update_facility(
    facility_id: int,
    payload: UpdateFacilityRequest,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Edit facility details or activate/deactivate a hospital (Network Administrator only)."""
    fac = db.query(Facility).filter(Facility.id == facility_id).first()
    if not fac:
        raise HTTPException(status_code=404, detail="Facility not found.")

    if payload.name is not None:
        fac.name = payload.name.strip()
    if payload.facility_type is not None:
        fac.facility_type = payload.facility_type.strip()
    if payload.location is not None:
        fac.location = payload.location.strip()
    if payload.latitude is not None:
        fac.latitude = payload.latitude
    if payload.longitude is not None:
        fac.longitude = payload.longitude
    if payload.contact_information is not None:
        fac.contact_information = payload.contact_information.strip()
    if payload.is_active is not None:
        fac.is_active = payload.is_active

    db.commit()
    db.refresh(fac)
    return {"message": f"Facility '{fac.name}' updated.", "is_active": fac.is_active}
