"""Deterministic, minimal demonstration dataset seeder for AVENZA.

Seeds 3 hospitals, 3 suppliers, 7 distinct medicines (each illustrating a clear
supply-chain scenario without noisy filler rows), 30 days of consumption
history, initial purchase orders, and 3 role-based demonstration accounts.
"""

from __future__ import annotations

from datetime import date, timedelta
import math
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    ConsumptionRecord,
    Facility,
    InventoryBatch,
    Medicine,
    PurchaseOrder,
    Supplier,
    Transfer,
    User,
)
from app.services.auth import (
    ROLE_ADMIN,
    ROLE_COORDINATOR,
    ROLE_PROCUREMENT,
    hash_password,
)


def ensure_default_users(db: Session, st_jude: Optional[Facility] = None) -> None:
    """Create the 3 role-based demonstration accounts if missing."""
    if st_jude is None:
        st_jude = db.query(Facility).filter_by(name="St. Jude Metro General").first()
        if st_jude is None:
            st_jude = db.query(Facility).order_by(Facility.id).first()

    demo_accounts = [
        {
            "full_name": "Dr. Maya Lin",
            "email": "admin@avenza.health",
            "role": ROLE_ADMIN,
            "facility_id": None,
            "facility_name": "Regional Network HQ",
            "password": "AvenzaAdmin2026!",
        },
        {
            "full_name": "Marcus Vance",
            "email": "coordinator@avenza.health",
            "role": ROLE_COORDINATOR,
            "facility_id": st_jude.id if st_jude else None,
            "facility_name": st_jude.name if st_jude else "St. Jude Metro General",
            "password": "AvenzaCoord2026!",
        },
        {
            "full_name": "Priya Nair",
            "email": "procurement@avenza.health",
            "role": ROLE_PROCUREMENT,
            "facility_id": None,
            "facility_name": "Central Procurement Desk",
            "password": "AvenzaProc2026!",
        },
    ]

    for acc in demo_accounts:
        existing = db.query(User).filter(User.email == acc["email"]).first()
        if existing is None:
            db.add(
                User(
                    full_name=acc["full_name"],
                    email=acc["email"],
                    role=acc["role"],
                    facility_id=acc["facility_id"],
                    facility_name=acc["facility_name"],
                    password_hash=hash_password(acc["password"]),
                    account_status="ACTIVE",
                    is_active=True,
                )
            )
        elif existing.role == ROLE_COORDINATOR and existing.facility_id is None and st_jude:
            existing.facility_id = st_jude.id
            existing.facility_name = st_jude.name


def seed_database(
    db: Session,
    reference_date: Optional[date] = None,
    force_reset: bool = False,
) -> dict:
    """Seed minimal deterministic simulated data if empty (or reset when force_reset=True)."""
    ref = reference_date or date.today()

    if not force_reset and db.query(Facility.id).first() is not None:
        ensure_default_users(db)
        db.commit()
        return {"seeded": False, "message": "Database already populated."}

    # 1. 3 Healthcare Facilities
    facilities_data = [
        {
            "name": "St. Jude Metro General",
            "facility_type": "Tertiary Hospital",
            "location": "Downtown Metro",
            "latitude": 40.7128,
            "longitude": -74.0060,
            "contact_information": "pharmacy@stjude.avenza.health",
        },
        {
            "name": "Mercy Regional Medical",
            "facility_type": "Referral Center",
            "location": "Northside Corridor",
            "latitude": 40.8448,
            "longitude": -73.8648,
            "contact_information": "supply@mercy.avenza.health",
        },
        {
            "name": "Valley Community Clinic",
            "facility_type": "Outpatient Clinic",
            "location": "West Valley",
            "latitude": 40.6782,
            "longitude": -74.2150,
            "contact_information": "dispensary@valley.avenza.health",
        },
    ]
    existing_facilities: dict[str, Facility] = {}
    if force_reset:
        db.query(Transfer).delete()
        db.query(PurchaseOrder).delete()
        db.query(ConsumptionRecord).delete()
        db.query(InventoryBatch).delete()
        db.query(Medicine).delete()
        db.query(Supplier).delete()

        # Keep facility identities referenced by users. Restore the demo facilities in place.
        demo_facility_names = [item["name"] for item in facilities_data]
        assigned_ids = select(User.facility_id).where(User.facility_id.is_not(None))
        db.query(Facility).filter(
            Facility.name.not_in(demo_facility_names),
            Facility.id.not_in(assigned_ids),
        ).delete(synchronize_session=False)
        existing_facilities = {
            facility.name: facility
            for facility in db.query(Facility).filter(Facility.name.in_(demo_facility_names))
        }

    facilities: list[Facility] = []
    for item in facilities_data:
        fac = existing_facilities.get(item["name"])
        if fac is None:
            fac = Facility(**item)
            db.add(fac)
        else:
            for field, value in item.items():
                setattr(fac, field, value)
            fac.is_active = True
        facilities.append(fac)
    db.flush()

    st_jude, mercy, valley = facilities
    ensure_default_users(db, st_jude=st_jude)

    # 2. 3 Suppliers
    suppliers_data = [
        {"name": "MedCore Pharma", "lead_time_days": 3, "reliability_score": 0.97},
        {"name": "BioVanguard Cold-Chain", "lead_time_days": 5, "reliability_score": 0.94},
        {"name": "Apex Therapeutics", "lead_time_days": 7, "reliability_score": 0.91},
    ]
    suppliers: list[Supplier] = []
    for item in suppliers_data:
        sup = Supplier(**item)
        db.add(sup)
        suppliers.append(sup)
    db.flush()

    medcore, biovanguard, apex = suppliers

    # 3. 7 Distinct Medicines (each representing one clear supply-chain scenario)
    medicines_data = [
        ("Epinephrine 1mg/mL Ampoules", "Critical Care", "ampoules", "Emergency vasopressor (St. Jude shortage ← Mercy near-expiry surplus).", 7, apex.id),
        ("Insulin Glargine 100U/mL Pens", "Endocrine", "pens", "Basal insulin cold-chain (Valley shortage ← Mercy surplus).", 7, biovanguard.id),
        ("Ceftriaxone 1g IV Vials", "Antibiotic", "vials", "Acute IV antibiotic (Valley shortage ← St. Jude surplus + incoming PO).", 6, medcore.id),
        ("Ondansetron 4mg/2mL Injection", "Supportive Care", "ampoules", "Antiemetic (Mercy shortage requiring external supplier PO).", 5, medcore.id),
        ("Budesonide 0.5mg/2mL Nebules", "Respiratory", "nebules", "Inhaled steroid (Valley 1d-expiry batch blocked from transit).", 6, biovanguard.id),
        ("Azithromycin 500mg Tablets", "Antibiotic", "tablets", "Macrolide antibiotic (demonstrates expired batch exclusion).", 5, medcore.id),
        ("Metformin 850mg Tablets", "Endocrine", "tablets", "Oral diabetes therapy (demonstrates zero-consumption handling).", 5, biovanguard.id),
    ]
    medicines: list[Medicine] = []
    for name, cat, unit, desc, safety_days, sup_id in medicines_data:
        med = Medicine(
            name=name,
            category=cat,
            unit=unit,
            description=desc,
            safety_stock_days=safety_days,
            default_supplier_id=sup_id,
        )
        db.add(med)
        medicines.append(med)
    db.flush()

    med_by_name = {m.name: m for m in medicines}

    def add_consumption_series(
        fac: Facility,
        med: Medicine,
        base_daily: float,
        recent_spike_mult: float = 1.0,
    ) -> None:
        if base_daily <= 0:
            for day_back in range(1, 31):
                db.add(
                    ConsumptionRecord(
                        facility_id=fac.id,
                        medicine_id=med.id,
                        consumption_date=ref - timedelta(days=day_back),
                        quantity_consumed=0.0,
                    )
                )
            return

        seed_offset = (fac.id * 7 + med.id * 13) % 11
        for day_back in range(1, 31):
            wave = 1.0 + 0.10 * math.sin((day_back + seed_offset) * 0.6)
            qty = base_daily * wave
            if day_back <= 3 and recent_spike_mult != 1.0:
                qty *= recent_spike_mult
            db.add(
                ConsumptionRecord(
                    facility_id=fac.id,
                    medicine_id=med.id,
                    consumption_date=ref - timedelta(days=day_back),
                    quantity_consumed=round(max(0.0, qty), 1),
                )
            )

    def add_batch(
        fac: Facility,
        med: Medicine,
        suffix: str,
        qty: int,
        received_days_ago: int,
        expires_in_days: int,
    ) -> None:
        code = "".join(ch for ch in med.name.upper() if ch.isalnum())[:4]
        db.add(
            InventoryBatch(
                facility_id=fac.id,
                medicine_id=med.id,
                batch_number=f"AVZ-{code}-F{fac.id}-{suffix}",
                quantity=qty,
                received_date=ref - timedelta(days=received_days_ago),
                expiry_date=ref + timedelta(days=expires_in_days),
            )
        )

    # 1. Epinephrine: St. Jude Critical (2d) <- Mercy near-expiry surplus (16d)
    m = med_by_name["Epinephrine 1mg/mL Ampoules"]
    add_consumption_series(st_jude, m, 18.0, recent_spike_mult=1.45)
    add_batch(st_jude, m, "01A", 42, 20, 60)
    add_consumption_series(mercy, m, 8.0)
    add_batch(mercy, m, "01A", 190, 65, 16)
    add_batch(mercy, m, "01B", 220, 15, 120)

    # 2. Insulin Glargine: Valley Critical (2.4d) <- Mercy near-expiry surplus (20d)
    m = med_by_name["Insulin Glargine 100U/mL Pens"]
    add_consumption_series(valley, m, 16.0, recent_spike_mult=1.3)
    add_batch(valley, m, "02A", 44, 24, 55)
    add_consumption_series(mercy, m, 7.0)
    add_batch(mercy, m, "02A", 160, 50, 20)
    add_batch(mercy, m, "02B", 180, 12, 130)

    # 3. Ceftriaxone: Valley High (4.8d) <- St. Jude surplus + incoming PO
    m = med_by_name["Ceftriaxone 1g IV Vials"]
    add_consumption_series(valley, m, 24.0)
    add_batch(valley, m, "03A", 115, 28, 65)
    add_consumption_series(st_jude, m, 12.0)
    add_batch(st_jude, m, "03A", 420, 14, 95)

    # 4. Ondansetron: Mercy Critical (2.9d) -> No peer donor, requires PO
    m = med_by_name["Ondansetron 4mg/2mL Injection"]
    add_consumption_series(mercy, m, 26.0)
    add_batch(mercy, m, "04A", 75, 20, 65)

    # 5. Budesonide: St. Jude High (5.1d); Valley has 1-day-expiry batch -> blocked infeasible
    m = med_by_name["Budesonide 0.5mg/2mL Nebules"]
    add_consumption_series(st_jude, m, 14.0)
    add_batch(st_jude, m, "05A", 72, 22, 60)
    add_consumption_series(valley, m, 5.0)
    add_batch(valley, m, "05X", 85, 89, 1)

    # 6. Azithromycin: Mercy has 1 already-expired batch (-4d) + healthy usable batch
    m = med_by_name["Azithromycin 500mg Tablets"]
    add_consumption_series(mercy, m, 14.0)
    add_batch(mercy, m, "06X", 45, 120, -4)
    add_batch(mercy, m, "06A", 330, 15, 110)

    # 7. Metformin: St. Jude zero-consumption check; Valley healthy chronic baseline
    m = med_by_name["Metformin 850mg Tablets"]
    add_consumption_series(st_jude, m, 0.0)
    add_batch(st_jude, m, "07A", 120, 40, 28)
    add_consumption_series(valley, m, 22.0)
    add_batch(valley, m, "07A", 480, 20, 140)

    # 4. Initial Purchase Order (in transit)
    db.add(
        PurchaseOrder(
            facility_id=st_jude.id,
            medicine_id=med_by_name["Ceftriaxone 1g IV Vials"].id,
            supplier_id=medcore.id,
            quantity=250,
            expected_delivery=ref + timedelta(days=2),
            status="ordered",
            rationale="Scheduled routine antimicrobial replenishment.",
        )
    )

    db.commit()

    return {
        "seeded": True,
        "facilities": len(facilities),
        "suppliers": len(suppliers),
        "medicines": len(medicines),
        "reference_date": ref.isoformat(),
    }
