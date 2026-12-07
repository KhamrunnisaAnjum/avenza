"""Medicine catalog, batch inventory, and consumption history endpoints for AVENZA."""

from __future__ import annotations

from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import ConsumptionRecord, Facility, InventoryBatch, Medicine, Supplier, User
from app.schemas import (
    BatchDetail,
    CreateBatchRequest,
    CreateMedicineRequest,
    InventorySummaryItem,
    LogConsumptionRequest,
    UpdateBatchRequest,
    UpdateMedicineRequest,
)
from app.services.auth import (
    ROLE_COORDINATOR,
    get_current_user,
    require_inventory_manager,
)
from app.services.network_engine import compute_network_intelligence
from app.services.simulation import simulation_store

router = APIRouter(prefix="/api", tags=["Inventory & Medicines"])


@router.get("/medicines")
def list_medicines(db: Session = Depends(get_db)):
    """List all monitored medicines and their supplier/safety-stock policies."""
    meds = (
        db.query(Medicine)
        .options(joinedload(Medicine.default_supplier))
        .order_by(Medicine.name)
        .all()
    )
    return {
        "is_simulated_data": True,
        "medicines": [
            {
                "id": m.id,
                "name": m.name,
                "category": m.category,
                "unit": m.unit,
                "description": m.description,
                "safety_stock_days": m.safety_stock_days,
                "default_supplier_id": m.default_supplier_id,
                "default_supplier_name": m.default_supplier.name,
                "lead_time_days": m.default_supplier.lead_time_days,
            }
            for m in meds
        ],
    }


@router.post("/medicines", status_code=status.HTTP_201_CREATED)
def create_medicine(
    payload: CreateMedicineRequest,
    db: Session = Depends(get_db),
    _user: User = Depends(require_inventory_manager),
):
    """Add a new medicine to the monitored catalog."""
    existing = db.query(Medicine).filter(Medicine.name == payload.name.strip()).first()
    if existing:
        raise HTTPException(status_code=409, detail="Medicine with this name already exists.")
    sup = db.query(Supplier).filter(Supplier.id == payload.default_supplier_id).first()
    if not sup:
        raise HTTPException(status_code=404, detail="Default supplier not found.")

    med = Medicine(
        name=payload.name.strip(),
        category=payload.category.strip(),
        unit=payload.unit.strip(),
        description=payload.description.strip(),
        safety_stock_days=payload.safety_stock_days,
        default_supplier_id=payload.default_supplier_id,
    )
    db.add(med)
    db.commit()
    db.refresh(med)
    return {"message": f"Added '{med.name}' to medicine catalog.", "medicine_id": med.id}


@router.patch("/medicines/{medicine_id}")
def update_medicine(
    medicine_id: int,
    payload: UpdateMedicineRequest,
    db: Session = Depends(get_db),
    _user: User = Depends(require_inventory_manager),
):
    """Edit an existing medicine's catalog details."""
    med = db.query(Medicine).filter(Medicine.id == medicine_id).first()
    if not med:
        raise HTTPException(status_code=404, detail="Medicine not found.")

    if payload.name is not None:
        med.name = payload.name.strip()
    if payload.category is not None:
        med.category = payload.category.strip()
    if payload.unit is not None:
        med.unit = payload.unit.strip()
    if payload.description is not None:
        med.description = payload.description.strip()
    if payload.safety_stock_days is not None:
        med.safety_stock_days = payload.safety_stock_days
    if payload.default_supplier_id is not None:
        sup = db.query(Supplier).filter(Supplier.id == payload.default_supplier_id).first()
        if not sup:
            raise HTTPException(status_code=404, detail="Default supplier not found.")
        med.default_supplier_id = payload.default_supplier_id

    db.commit()
    return {"message": f"Updated medicine '{med.name}'."}


@router.get("/inventory")
def list_inventory(
    facility_id: Optional[int] = Query(default=None),
    medicine_id: Optional[int] = Query(default=None),
    search: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return facility-medicine inventory with batch-level drilldown."""
    if current_user.role == ROLE_COORDINATOR and current_user.facility_id:
        facility_id = current_user.facility_id
    snapshot = compute_network_intelligence(db, scenario=simulation_store.get())
    ref = snapshot.reference_date
    fac_map = {f.id: f for f in snapshot.facilities}
    med_map = {m.id: m for m in snapshot.medicines}
    pred_map = {(p.facility_id, p.medicine_id): p for p in snapshot.stockout_predictions}

    batches_by_pair: dict[tuple[int, int], list] = {}
    for b in snapshot.batches:
        batches_by_pair.setdefault((b.facility_id, b.medicine_id), []).append(b)

    items: list[InventorySummaryItem] = []
    search_lower = search.strip().lower() if search else None

    for pred in snapshot.stockout_predictions:
        if facility_id is not None and pred.facility_id != facility_id:
            continue
        if medicine_id is not None and pred.medicine_id != medicine_id:
            continue
        if status and pred.risk_level.lower() != status.lower():
            continue
        if search_lower:
            haystack = f"{pred.medicine_name} {pred.facility_name} {pred.category}".lower()
            if search_lower not in haystack:
                continue

        pair_batches = sorted(
            batches_by_pair.get((pred.facility_id, pred.medicine_id), []),
            key=lambda b: b.expiry_date,
        )
        usable_batches = [
            b for b in pair_batches if b.expiry_date > ref and b.quantity > 0
        ]
        earliest_expiry = usable_batches[0].expiry_date if usable_batches else None

        batch_details = [
            BatchDetail(
                id=b.id,
                batch_number=b.batch_number,
                facility_id=b.facility_id,
                facility_name=fac_map[b.facility_id].name,
                medicine_id=b.medicine_id,
                medicine_name=med_map[b.medicine_id].name,
                unit=med_map[b.medicine_id].unit,
                quantity=b.quantity,
                received_date=b.received_date,
                expiry_date=b.expiry_date,
                days_remaining=(b.expiry_date - ref).days,
                is_expired=b.expiry_date <= ref,
            )
            for b in pair_batches
            if b.quantity > 0
        ]

        items.append(
            InventorySummaryItem(
                facility_id=pred.facility_id,
                facility_name=pred.facility_name,
                medicine_id=pred.medicine_id,
                medicine_name=pred.medicine_name,
                category=pred.category,
                unit=pred.unit,
                usable_stock=pred.usable_stock,
                expired_stock=pred.expired_stock,
                incoming_po_stock=pred.incoming_po_stock,
                incoming_transfer_stock=pred.incoming_transfer_stock,
                batch_count=len(batch_details),
                earliest_expiry_date=earliest_expiry,
                average_daily_consumption=pred.predicted_daily_demand,
                days_until_stockout=pred.days_until_stockout,
                stock_status=pred.risk_level,
                batches=batch_details,
            )
        )

    return {
        "is_simulated_data": True,
        "simulation_active": simulation_store.get() is not None,
        "reference_date": ref,
        "items": items,
    }


@router.get("/consumption")
def get_consumption_history(
    facility_id: int,
    medicine_id: int,
    db: Session = Depends(get_db),
):
    """Return historical daily consumption for a facility-medicine pair."""
    records = (
        db.query(ConsumptionRecord)
        .filter(
            ConsumptionRecord.facility_id == facility_id,
            ConsumptionRecord.medicine_id == medicine_id,
        )
        .order_by(ConsumptionRecord.consumption_date.asc())
        .all()
    )
    return {
        "is_simulated_data": True,
        "facility_id": facility_id,
        "medicine_id": medicine_id,
        "history": [
            {
                "consumption_date": r.consumption_date,
                "quantity_consumed": r.quantity_consumed,
            }
            for r in records
        ],
    }


@router.post("/inventory/batches")
def add_inventory_batch(
    payload: CreateBatchRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manager),
):
    """Add or update a medicine batch at a hospital (Coordinator scoped to own hospital)."""
    if (
        current_user.role == ROLE_COORDINATOR
        and current_user.facility_id != payload.facility_id
    ):
        raise HTTPException(
            status_code=403,
            detail="Hospital Inventory Coordinators can only manage their assigned hospital.",
        )

    fac = db.query(Facility).filter(Facility.id == payload.facility_id).first()
    med = db.query(Medicine).filter(Medicine.id == payload.medicine_id).first()
    if not fac or not med:
        raise HTTPException(status_code=404, detail="Facility or medicine not found.")

    existing = (
        db.query(InventoryBatch)
        .filter(
            InventoryBatch.facility_id == payload.facility_id,
            InventoryBatch.medicine_id == payload.medicine_id,
            InventoryBatch.batch_number == payload.batch_number.strip(),
        )
        .first()
    )
    if existing:
        existing.quantity += payload.quantity
        existing.expiry_date = payload.expiry_date
        batch = existing
    else:
        batch = InventoryBatch(
            facility_id=payload.facility_id,
            medicine_id=payload.medicine_id,
            batch_number=payload.batch_number.strip(),
            quantity=payload.quantity,
            received_date=payload.received_date or date.today(),
            expiry_date=payload.expiry_date,
        )
        db.add(batch)

    db.commit()
    db.refresh(batch)
    return {
        "message": f"Recorded {payload.quantity} {med.unit} of {med.name} (Batch {batch.batch_number}) at {fac.name}.",
        "batch_id": batch.id,
    }


@router.patch("/inventory/batches/{batch_id}")
def update_inventory_batch(
    batch_id: int,
    payload: UpdateBatchRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manager),
):
    """Edit batch quantity or dates (Coordinator scoped to own hospital)."""
    batch = db.query(InventoryBatch).filter(InventoryBatch.id == batch_id).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found.")
    if (
        current_user.role == ROLE_COORDINATOR
        and current_user.facility_id != batch.facility_id
    ):
        raise HTTPException(
            status_code=403,
            detail="Hospital Inventory Coordinators can only edit batches at their assigned hospital.",
        )

    if payload.quantity is not None:
        batch.quantity = payload.quantity
    if payload.received_date is not None:
        batch.received_date = payload.received_date
    if payload.expiry_date is not None:
        batch.expiry_date = payload.expiry_date

    db.commit()
    return {"message": f"Updated batch {batch.batch_number}."}


@router.post("/inventory/consumption")
def log_consumption(
    payload: LogConsumptionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manager),
):
    """Log or update daily medicine consumption for a hospital."""
    if (
        current_user.role == ROLE_COORDINATOR
        and current_user.facility_id != payload.facility_id
    ):
        raise HTTPException(
            status_code=403,
            detail="Hospital Inventory Coordinators can only update consumption at their assigned hospital.",
        )

    fac = db.query(Facility).filter(Facility.id == payload.facility_id).first()
    med = db.query(Medicine).filter(Medicine.id == payload.medicine_id).first()
    if not fac or not med:
        raise HTTPException(status_code=404, detail="Facility or medicine not found.")

    target_date = payload.consumption_date or date.today()
    existing = (
        db.query(ConsumptionRecord)
        .filter(
            ConsumptionRecord.facility_id == payload.facility_id,
            ConsumptionRecord.medicine_id == payload.medicine_id,
            ConsumptionRecord.consumption_date == target_date,
        )
        .first()
    )
    if existing:
        existing.quantity_consumed = payload.quantity_consumed
    else:
        db.add(
            ConsumptionRecord(
                facility_id=payload.facility_id,
                medicine_id=payload.medicine_id,
                consumption_date=target_date,
                quantity_consumed=payload.quantity_consumed,
            )
        )
    db.commit()
    return {
        "message": f"Updated consumption for {med.name} at {fac.name} ({target_date.isoformat()}): {payload.quantity_consumed} {med.unit}.",
    }
