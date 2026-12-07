"""Relational SQLAlchemy ORM models for the AVENZA healthcare supply network."""

from datetime import date, datetime
from typing import Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class User(Base):
    """Authenticated healthcare supply-chain user."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    full_name: Mapped[str] = mapped_column(String(140), nullable=False)
    email: Mapped[str] = mapped_column(String(180), unique=True, nullable=False, index=True)
    role: Mapped[str] = mapped_column(String(64), nullable=False, default="Analyst")
    facility_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("facilities.id", ondelete="SET NULL"), nullable=True
    )
    facility_name: Mapped[str] = mapped_column(String(160), nullable=False, default="Regional Network")
    password_hash: Mapped[str] = mapped_column(String(256), nullable=False)
    account_status: Mapped[str] = mapped_column(String(32), nullable=False, default="ACTIVE")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=datetime.utcnow
    )


class Facility(Base):
    """Healthcare facility participating in the AVENZA supply network."""

    __tablename__ = "facilities"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(160), unique=True, nullable=False)
    facility_type: Mapped[str] = mapped_column(String(80), nullable=False)
    location: Mapped[str] = mapped_column(String(160), nullable=False)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    contact_information: Mapped[str] = mapped_column(String(200), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    batches: Mapped[list["InventoryBatch"]] = relationship(
        back_populates="facility", cascade="all, delete-orphan"
    )
    consumption_records: Mapped[list["ConsumptionRecord"]] = relationship(
        back_populates="facility", cascade="all, delete-orphan"
    )
    outgoing_transfers: Mapped[list["Transfer"]] = relationship(
        foreign_keys="Transfer.donor_facility_id",
        back_populates="donor_facility",
    )
    incoming_transfers: Mapped[list["Transfer"]] = relationship(
        foreign_keys="Transfer.receiver_facility_id",
        back_populates="receiver_facility",
    )
    purchase_orders: Mapped[list["PurchaseOrder"]] = relationship(
        back_populates="facility", cascade="all, delete-orphan"
    )


class Supplier(Base):
    """Pharmaceutical supplier with lead times and reliability metrics."""

    __tablename__ = "suppliers"
    __table_args__ = (
        CheckConstraint("lead_time_days >= 0", name="ck_supplier_lead_time_nonneg"),
        CheckConstraint(
            "reliability_score >= 0.0 AND reliability_score <= 1.0",
            name="ck_supplier_reliability_range",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(160), unique=True, nullable=False)
    lead_time_days: Mapped[int] = mapped_column(Integer, nullable=False)
    reliability_score: Mapped[float] = mapped_column(Float, nullable=False)

    medicines: Mapped[list["Medicine"]] = relationship(back_populates="default_supplier")
    purchase_orders: Mapped[list["PurchaseOrder"]] = relationship(back_populates="supplier")


class Medicine(Base):
    """Monitored medicine catalog entry with safety-stock policy and primary supplier."""

    __tablename__ = "medicines"
    __table_args__ = (
        CheckConstraint("safety_stock_days >= 1", name="ck_medicine_safety_days_pos"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(160), unique=True, nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False)
    unit: Mapped[str] = mapped_column(String(40), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    safety_stock_days: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    default_supplier_id: Mapped[int] = mapped_column(
        ForeignKey("suppliers.id", ondelete="RESTRICT"), nullable=False
    )

    default_supplier: Mapped["Supplier"] = relationship(back_populates="medicines")
    batches: Mapped[list["InventoryBatch"]] = relationship(
        back_populates="medicine", cascade="all, delete-orphan"
    )
    consumption_records: Mapped[list["ConsumptionRecord"]] = relationship(
        back_populates="medicine", cascade="all, delete-orphan"
    )
    transfers: Mapped[list["Transfer"]] = relationship(back_populates="medicine")
    purchase_orders: Mapped[list["PurchaseOrder"]] = relationship(back_populates="medicine")


class InventoryBatch(Base):
    """Batch-level medicine inventory stored at a facility."""

    __tablename__ = "inventory_batches"
    __table_args__ = (
        CheckConstraint("quantity >= 0", name="ck_batch_quantity_nonneg"),
        UniqueConstraint(
            "facility_id",
            "medicine_id",
            "batch_number",
            name="uq_facility_medicine_batch",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    facility_id: Mapped[int] = mapped_column(
        ForeignKey("facilities.id", ondelete="CASCADE"), nullable=False, index=True
    )
    medicine_id: Mapped[int] = mapped_column(
        ForeignKey("medicines.id", ondelete="CASCADE"), nullable=False, index=True
    )
    batch_number: Mapped[str] = mapped_column(String(64), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    received_date: Mapped[date] = mapped_column(Date, nullable=False)
    expiry_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)

    facility: Mapped["Facility"] = relationship(back_populates="batches")
    medicine: Mapped["Medicine"] = relationship(back_populates="batches")
    transfers: Mapped[list["Transfer"]] = relationship(back_populates="batch")


class ConsumptionRecord(Base):
    """Daily historical medicine consumption per facility and medicine."""

    __tablename__ = "consumption_records"
    __table_args__ = (
        CheckConstraint("quantity_consumed >= 0", name="ck_consumption_nonneg"),
        UniqueConstraint(
            "facility_id",
            "medicine_id",
            "consumption_date",
            name="uq_daily_consumption",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    facility_id: Mapped[int] = mapped_column(
        ForeignKey("facilities.id", ondelete="CASCADE"), nullable=False, index=True
    )
    medicine_id: Mapped[int] = mapped_column(
        ForeignKey("medicines.id", ondelete="CASCADE"), nullable=False, index=True
    )
    consumption_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    quantity_consumed: Mapped[float] = mapped_column(Float, nullable=False)

    facility: Mapped["Facility"] = relationship(back_populates="consumption_records")
    medicine: Mapped["Medicine"] = relationship(back_populates="consumption_records")


class Transfer(Base):
    """Inter-facility medicine redistribution record."""

    __tablename__ = "transfers"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_transfer_qty_pos"),
        CheckConstraint(
            "donor_facility_id != receiver_facility_id",
            name="ck_transfer_distinct_facilities",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    medicine_id: Mapped[int] = mapped_column(
        ForeignKey("medicines.id", ondelete="CASCADE"), nullable=False
    )
    donor_facility_id: Mapped[int] = mapped_column(
        ForeignKey("facilities.id", ondelete="CASCADE"), nullable=False
    )
    receiver_facility_id: Mapped[int] = mapped_column(
        ForeignKey("facilities.id", ondelete="CASCADE"), nullable=False
    )
    batch_id: Mapped[int] = mapped_column(
        ForeignKey("inventory_batches.id", ondelete="CASCADE"), nullable=False
    )
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    estimated_arrival: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="approved")
    rationale: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=datetime.utcnow
    )

    medicine: Mapped["Medicine"] = relationship(back_populates="transfers")
    donor_facility: Mapped["Facility"] = relationship(
        foreign_keys=[donor_facility_id], back_populates="outgoing_transfers"
    )
    receiver_facility: Mapped["Facility"] = relationship(
        foreign_keys=[receiver_facility_id], back_populates="incoming_transfers"
    )
    batch: Mapped["InventoryBatch"] = relationship(back_populates="transfers")


class PurchaseOrder(Base):
    """Supplier purchase order for medicine replenishment."""

    __tablename__ = "purchase_orders"
    __table_args__ = (CheckConstraint("quantity > 0", name="ck_po_qty_pos"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    facility_id: Mapped[int] = mapped_column(
        ForeignKey("facilities.id", ondelete="CASCADE"), nullable=False
    )
    medicine_id: Mapped[int] = mapped_column(
        ForeignKey("medicines.id", ondelete="CASCADE"), nullable=False
    )
    supplier_id: Mapped[int] = mapped_column(
        ForeignKey("suppliers.id", ondelete="RESTRICT"), nullable=False
    )
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    expected_delivery: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="ordered")
    rationale: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=datetime.utcnow
    )

    facility: Mapped["Facility"] = relationship(back_populates="purchase_orders")
    medicine: Mapped["Medicine"] = relationship(back_populates="purchase_orders")
    supplier: Mapped["Supplier"] = relationship(back_populates="purchase_orders")
