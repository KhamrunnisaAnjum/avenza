"""Intelligent Procurement Planning, Supplier Management, and PO endpoints for AVENZA."""

from __future__ import annotations

from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import Facility, InventoryBatch, Medicine, PurchaseOrder, Supplier, User
from app.schemas import (
    CreatePurchaseOrderRequest,
    CreateSupplierRequest,
    PurchaseOrderResponse,
    UpdatePurchaseOrderStatusRequest,
    UpdateSupplierRequest,
)
from app.services.auth import require_procurement
from app.services.network_engine import compute_network_intelligence
from app.services.simulation import simulation_store

router = APIRouter(prefix="/api/procurement", tags=["Procurement"])


def _serialize_po(po: PurchaseOrder) -> PurchaseOrderResponse:
    return PurchaseOrderResponse(
        id=po.id,
        facility_id=po.facility_id,
        facility_name=po.facility.name,
        medicine_id=po.medicine_id,
        medicine_name=po.medicine.name,
        unit=po.medicine.unit,
        supplier_id=po.supplier_id,
        supplier_name=po.supplier.name,
        quantity=po.quantity,
        expected_delivery=po.expected_delivery,
        status=po.status,
        rationale=po.rationale,
        created_at=po.created_at,
    )


@router.get("/recommendations")
def get_procurement_recommendations(
    db: Session = Depends(get_db),
    _procurement: User = Depends(require_procurement),
):
    """Return calculated procurement recommendations and purchase orders."""
    snapshot = compute_network_intelligence(db, scenario=simulation_store.get())
    orders = (
        db.query(PurchaseOrder)
        .options(
            joinedload(PurchaseOrder.facility),
            joinedload(PurchaseOrder.medicine),
            joinedload(PurchaseOrder.supplier),
        )
        .order_by(PurchaseOrder.created_at.desc())
        .all()
    )

    return {
        "is_simulated_data": True,
        "simulation_active": simulation_store.get() is not None,
        "reference_date": snapshot.reference_date,
        "recommendations": snapshot.procurement_recommendations,
        "purchase_orders": [_serialize_po(po) for po in orders],
    }


@router.get("/suppliers")
def list_suppliers(
    db: Session = Depends(get_db),
    _procurement: User = Depends(require_procurement),
):
    """List pharmaceutical suppliers with lead times and reliability."""
    suppliers = db.query(Supplier).order_by(Supplier.name).all()
    return {
        "suppliers": [
            {
                "id": s.id,
                "name": s.name,
                "lead_time_days": s.lead_time_days,
                "reliability_score": s.reliability_score,
                "medicines_count": len(s.medicines),
                "orders_count": len(s.purchase_orders),
            }
            for s in suppliers
        ]
    }


@router.post("/suppliers", status_code=status.HTTP_201_CREATED)
def create_supplier(
    payload: CreateSupplierRequest,
    db: Session = Depends(get_db),
    _procurement: User = Depends(require_procurement),
):
    """Add a new pharmaceutical supplier."""
    existing = db.query(Supplier).filter(Supplier.name == payload.name.strip()).first()
    if existing:
        raise HTTPException(status_code=409, detail="Supplier with this name already exists.")
    sup = Supplier(
        name=payload.name.strip(),
        lead_time_days=payload.lead_time_days,
        reliability_score=payload.reliability_score,
    )
    db.add(sup)
    db.commit()
    db.refresh(sup)
    return {"message": f"Added supplier '{sup.name}'.", "supplier_id": sup.id}


@router.patch("/suppliers/{supplier_id}")
def update_supplier(
    supplier_id: int,
    payload: UpdateSupplierRequest,
    db: Session = Depends(get_db),
    _procurement: User = Depends(require_procurement),
):
    """Update supplier details and lead time."""
    sup = db.query(Supplier).filter(Supplier.id == supplier_id).first()
    if not sup:
        raise HTTPException(status_code=404, detail="Supplier not found.")
    if payload.name is not None:
        sup.name = payload.name.strip()
    if payload.lead_time_days is not None:
        sup.lead_time_days = payload.lead_time_days
    if payload.reliability_score is not None:
        sup.reliability_score = payload.reliability_score
    db.commit()
    return {"message": f"Updated supplier '{sup.name}'."}


@router.post("/orders")
def create_purchase_order(
    payload: CreatePurchaseOrderRequest,
    db: Session = Depends(get_db),
    _procurement: User = Depends(require_procurement),
):
    """Confirm and create a supplier purchase order, updating incoming inventory."""
    if simulation_store.get() is not None:
        raise HTTPException(
            status_code=409,
            detail="Reset the active Crisis Simulation before creating purchase orders.",
        )

    facility = db.query(Facility).filter(Facility.id == payload.facility_id).first()
    medicine = db.query(Medicine).filter(Medicine.id == payload.medicine_id).first()
    supplier = db.query(Supplier).filter(Supplier.id == payload.supplier_id).first()

    if not facility or not medicine or not supplier:
        raise HTTPException(
            status_code=404,
            detail="Facility, medicine, or supplier not found.",
        )

    ref = date.today()
    expected_delivery = ref + timedelta(days=supplier.lead_time_days)

    po = PurchaseOrder(
        facility_id=facility.id,
        medicine_id=medicine.id,
        supplier_id=supplier.id,
        quantity=payload.quantity,
        expected_delivery=expected_delivery,
        status="ordered",
        rationale=payload.rationale
        or f"Confirmed PO for {payload.quantity} {medicine.unit} via {supplier.name} (ETA {expected_delivery.isoformat()}).",
    )
    db.add(po)
    db.commit()
    db.refresh(po)

    saved = (
        db.query(PurchaseOrder)
        .options(
            joinedload(PurchaseOrder.facility),
            joinedload(PurchaseOrder.medicine),
            joinedload(PurchaseOrder.supplier),
        )
        .filter(PurchaseOrder.id == po.id)
        .first()
    )

    return {
        "message": f"Purchase order #{saved.id} confirmed for {payload.quantity} {medicine.unit} of {medicine.name}.",
        "purchase_order": _serialize_po(saved),
    }


@router.patch("/orders/{po_id}")
def update_purchase_order_status(
    po_id: int,
    payload: UpdatePurchaseOrderStatusRequest,
    db: Session = Depends(get_db),
    _procurement: User = Depends(require_procurement),
):
    """Update purchase order status; marking 'received' creates an inventory batch."""
    po = (
        db.query(PurchaseOrder)
        .options(
            joinedload(PurchaseOrder.facility),
            joinedload(PurchaseOrder.medicine),
            joinedload(PurchaseOrder.supplier),
        )
        .filter(PurchaseOrder.id == po_id)
        .first()
    )
    if not po:
        raise HTTPException(status_code=404, detail="Purchase order not found.")

    previous_status = po.status
    po.status = payload.status

    if payload.status == "received" and previous_status != "received":
        today = date.today()
        batch_num = f"AVZ-PO-{po.id}"
        existing_batch = (
            db.query(InventoryBatch)
            .filter(
                InventoryBatch.facility_id == po.facility_id,
                InventoryBatch.medicine_id == po.medicine_id,
                InventoryBatch.batch_number == batch_num,
            )
            .first()
        )
        if not existing_batch:
            db.add(
                InventoryBatch(
                    facility_id=po.facility_id,
                    medicine_id=po.medicine_id,
                    batch_number=batch_num,
                    quantity=po.quantity,
                    received_date=today,
                    expiry_date=today + timedelta(days=180),
                )
            )

    db.commit()
    db.refresh(po)
    return {
        "message": f"Purchase order #{po.id} status updated to '{po.status}'.",
        "purchase_order": _serialize_po(po),
    }
