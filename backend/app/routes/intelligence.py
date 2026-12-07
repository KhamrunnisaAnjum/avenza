"""Stockout prediction and batch expiry intelligence endpoints for AVENZA."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User
from app.services.auth import ROLE_COORDINATOR, get_current_user
from app.services.network_engine import compute_network_intelligence
from app.services.simulation import simulation_store

router = APIRouter(prefix="/api/intelligence", tags=["Predictive Intelligence"])


@router.get("/stockouts")
def get_stockout_predictions(
    facility_id: Optional[int] = Query(default=None),
    medicine_id: Optional[int] = Query(default=None),
    severity: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return predictive stockout analysis with explainable calculations."""
    if current_user.role == ROLE_COORDINATOR and current_user.facility_id:
        facility_id = current_user.facility_id
    snapshot = compute_network_intelligence(db, scenario=simulation_store.get())
    preds = snapshot.stockout_predictions
    if facility_id is not None:
        preds = [p for p in preds if p.facility_id == facility_id]
    if medicine_id is not None:
        preds = [p for p in preds if p.medicine_id == medicine_id]
    if severity:
        preds = [p for p in preds if p.risk_level.lower() == severity.lower()]

    return {
        "is_simulated_data": True,
        "simulation_active": simulation_store.get() is not None,
        "reference_date": snapshot.reference_date,
        "predictions": preds,
    }


@router.get("/expiry")
def get_expiry_analysis(
    facility_id: Optional[int] = Query(default=None),
    medicine_id: Optional[int] = Query(default=None),
    risk_level: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return batch-level expiry risk and potential vs confirmed wastage."""
    if current_user.role == ROLE_COORDINATOR and current_user.facility_id:
        facility_id = current_user.facility_id
    snapshot = compute_network_intelligence(db, scenario=simulation_store.get())
    risks = snapshot.expiry_risks
    if facility_id is not None:
        risks = [r for r in risks if r.facility_id == facility_id]
    if medicine_id is not None:
        risks = [r for r in risks if r.medicine_id == medicine_id]
    if risk_level:
        risks = [r for r in risks if r.risk_level.lower() == risk_level.lower()]

    return {
        "is_simulated_data": True,
        "simulation_active": simulation_store.get() is not None,
        "reference_date": snapshot.reference_date,
        "confirmed_wastage_units": sum(r.confirmed_wastage_units for r in risks),
        "potential_wastage_units": sum(r.potential_wastage_units for r in risks),
        "potentially_recoverable_units": sum(r.potential_recovery_units for r in risks),
        "batches": risks,
    }
