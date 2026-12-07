"""Comprehensive automated tests for AVENZA's intelligence and API workflows."""

from __future__ import annotations

from datetime import date, timedelta
import os
import sys

from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Ensure backend/ is on sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database import Base
from app.models import (
    ConsumptionRecord,
    Facility,
    InventoryBatch,
    Medicine,
    PurchaseOrder,
    Supplier,
    User,
)
from app.routes.auth import (
    admin_create_user,
    approve_user_registration,
    get_me,
    login,
    register,
    reject_user_registration,
    update_user,
)
from app.routes.dashboard import get_dashboard
from app.routes.facilities import create_facility, update_facility
from app.routes.intelligence import get_stockout_predictions
from app.routes.inventory import add_inventory_batch, create_medicine, log_consumption
from app.routes.procurement import (
    create_purchase_order,
    create_supplier,
    get_procurement_recommendations,
    update_purchase_order_status,
)
from app.routes.redistribution import (
    approve_transfer,
    get_redistribution_recommendations,
)
from app.routes.simulation import reset_simulation, run_simulation
from app.schemas import (
    AdminCreateUserRequest,
    CreateBatchRequest,
    CreateFacilityRequest,
    CreateMedicineRequest,
    CreatePurchaseOrderRequest,
    CreateSupplierRequest,
    LogConsumptionRequest,
    LoginRequest,
    RedistributionActionRequest,
    RegisterRequest,
    SimulationConfig,
    UpdateFacilityRequest,
    UpdatePurchaseOrderStatusRequest,
    UpdateUserRequest,
)
from app.seed import seed_database
from app.services.auth import (
    ROLE_ADMIN,
    ROLE_COORDINATOR,
    ROLE_PENDING,
    ROLE_PROCUREMENT,
    get_current_user,
    require_admin,
    require_procurement,
    require_transfer_responder,
)
from app.services.network_engine import compute_network_intelligence
from app.services.simulation import run_crisis_simulation, simulation_store


@pytest.fixture()
def db_session():
    """Create an isolated in-memory/temp SQLite database per test."""
    engine = create_engine(
        "sqlite:///:memory:", connect_args={"check_same_thread": False}
    )
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    session = TestingSession()
    try:
        yield session
    finally:
        session.close()
        simulation_store.reset()


def _create_minimal_network(db, ref_date: date):
    sup = Supplier(name="TestSupplier", lead_time_days=4, reliability_score=0.95)
    db.add(sup)
    db.flush()
    med = Medicine(
        name="TestMed",
        category="Critical Care",
        unit="vials",
        description="Test medicine",
        safety_stock_days=5,
        default_supplier_id=sup.id,
    )
    db.add(med)
    # Two facilities ~20 km apart -> 1 day transit
    donor = Facility(
        name="Donor Hospital",
        facility_type="Hospital",
        location="North",
        latitude=40.84,
        longitude=-73.86,
        contact_information="donor@test",
    )
    receiver = Facility(
        name="Receiver Hospital",
        facility_type="Hospital",
        location="South",
        latitude=40.71,
        longitude=-74.00,
        contact_information="rec@test",
    )
    db.add_all([donor, receiver])
    db.flush()
    return sup, med, donor, receiver


def test_1_stockout_calculation_and_3_expired_batch_exclusion(db_session):
    ref = date(2026, 6, 15)
    _, med, donor, receiver = _create_minimal_network(db_session, ref)

    # Receiver has 30 usable units and 100 expired units -> only 30 usable must count
    db_session.add(
        InventoryBatch(
            facility_id=receiver.id,
            medicine_id=med.id,
            batch_number="USABLE-1",
            quantity=30,
            received_date=ref - timedelta(days=10),
            expiry_date=ref + timedelta(days=30),
        )
    )
    db_session.add(
        InventoryBatch(
            facility_id=receiver.id,
            medicine_id=med.id,
            batch_number="EXPIRED-1",
            quantity=100,
            received_date=ref - timedelta(days=90),
            expiry_date=ref - timedelta(days=2),
        )
    )
    for d in range(1, 21):
        db_session.add(
            ConsumptionRecord(
                facility_id=receiver.id,
                medicine_id=med.id,
                consumption_date=ref - timedelta(days=d),
                quantity_consumed=10.0,
            )
        )
    db_session.commit()

    snap = compute_network_intelligence(db_session, reference_date=ref)
    pred = next(p for p in snap.stockout_predictions if p.facility_id == receiver.id)

    assert pred.usable_stock == 30
    assert pred.expired_stock == 100
    assert pred.predicted_daily_demand == 10.0
    assert pred.days_until_stockout == 3.0
    assert pred.risk_level == "Critical"


def test_2_zero_consumption_handling(db_session):
    ref = date(2026, 6, 15)
    _, med, _, receiver = _create_minimal_network(db_session, ref)

    db_session.add(
        InventoryBatch(
            facility_id=receiver.id,
            medicine_id=med.id,
            batch_number="ZERO-CONS",
            quantity=50,
            received_date=ref - timedelta(days=5),
            expiry_date=ref + timedelta(days=60),
        )
    )
    for d in range(1, 15):
        db_session.add(
            ConsumptionRecord(
                facility_id=receiver.id,
                medicine_id=med.id,
                consumption_date=ref - timedelta(days=d),
                quantity_consumed=0.0,
            )
        )
    db_session.commit()

    snap = compute_network_intelligence(db_session, reference_date=ref)
    pred = next(p for p in snap.stockout_predictions if p.facility_id == receiver.id)
    assert pred.predicted_daily_demand == 0.0
    assert pred.days_until_stockout is None
    assert pred.risk_level == "Low"


def test_4_expiry_risk_estimation_fefo_no_double_counting(db_session):
    ref = date(2026, 6, 15)
    _, med, donor, _ = _create_minimal_network(db_session, ref)

    # Daily demand = 10/day. Batch A = 100 exp in 5d -> 50 consumed, 50 unused.
    # Batch B = 100 exp in 20d -> consumes from day 5..15 (100 consumed, 0 unused).
    db_session.add(
        InventoryBatch(
            facility_id=donor.id,
            medicine_id=med.id,
            batch_number="BATCH-A",
            quantity=100,
            received_date=ref - timedelta(days=50),
            expiry_date=ref + timedelta(days=5),
        )
    )
    db_session.add(
        InventoryBatch(
            facility_id=donor.id,
            medicine_id=med.id,
            batch_number="BATCH-B",
            quantity=100,
            received_date=ref - timedelta(days=10),
            expiry_date=ref + timedelta(days=20),
        )
    )
    for d in range(1, 20):
        db_session.add(
            ConsumptionRecord(
                facility_id=donor.id,
                medicine_id=med.id,
                consumption_date=ref - timedelta(days=d),
                quantity_consumed=10.0,
            )
        )
    db_session.commit()

    snap = compute_network_intelligence(db_session, reference_date=ref)
    batch_a = next(e for e in snap.expiry_risks if e.batch_number == "BATCH-A")
    assert batch_a.estimated_consumed_before_expiry == 50
    assert batch_a.estimated_unused_quantity == 50
    assert batch_a.potential_wastage_units == 50
    assert batch_a.confirmed_wastage_units == 0


def test_5_6_donor_safety_stock_and_receiver_shortage(db_session):
    ref = date(2026, 6, 15)
    _, med, donor, receiver = _create_minimal_network(db_session, ref)

    # Donor demand = 10/day -> safety stock (5d) = 50, plus runway guard > 7d (70).
    # Give donor 180 units -> surplus over 50 safety stock = 130, max keeping >7d runway = 109.
    db_session.add(
        InventoryBatch(
            facility_id=donor.id,
            medicine_id=med.id,
            batch_number="DON-1",
            quantity=180,
            received_date=ref - timedelta(days=10),
            expiry_date=ref + timedelta(days=60),
        )
    )
    # Receiver demand = 20/day, usable = 50 -> 2.5 days until stockout, 14d shortage = 280 - 50 = 230
    db_session.add(
        InventoryBatch(
            facility_id=receiver.id,
            medicine_id=med.id,
            batch_number="REC-1",
            quantity=50,
            received_date=ref - timedelta(days=10),
            expiry_date=ref + timedelta(days=60),
        )
    )
    for d in range(1, 20):
        db_session.add(
            ConsumptionRecord(
                facility_id=donor.id,
                medicine_id=med.id,
                consumption_date=ref - timedelta(days=d),
                quantity_consumed=10.0,
            )
        )
        db_session.add(
            ConsumptionRecord(
                facility_id=receiver.id,
                medicine_id=med.id,
                consumption_date=ref - timedelta(days=d),
                quantity_consumed=20.0,
            )
        )
    db_session.commit()

    snap = compute_network_intelligence(db_session, reference_date=ref)
    assert len(snap.feasible_transfers) == 1
    tr = snap.feasible_transfers[0]
    assert tr.donor_safety_stock == 50
    assert tr.donor_remaining_stock >= tr.donor_safety_stock
    assert tr.donor_remaining_stock == 80  # Retains 8 days runway (> 7d shortage guard)
    assert tr.receiver_shortage_quantity == 230
    assert tr.transfer_quantity <= tr.receiver_shortage_quantity
    assert tr.transfer_quantity == 100


def test_7_8_transport_arrival_and_batch_expiry_during_transit(db_session):
    ref = date(2026, 6, 15)
    _, med, donor, receiver = _create_minimal_network(db_session, ref)

    # Make facilities far apart (> 200 km -> 3 days transit)
    donor.latitude, donor.longitude = 40.71, -74.00
    receiver.latitude, receiver.longitude = 42.36, -71.06  # Boston (~306 km -> 3d transit)

    # Donor batch expires in 2 days (< 3 days transit!) -> must be infeasible
    db_session.add(
        InventoryBatch(
            facility_id=donor.id,
            medicine_id=med.id,
            batch_number="EXP-IN-TRANSIT",
            quantity=200,
            received_date=ref - timedelta(days=30),
            expiry_date=ref + timedelta(days=2),
        )
    )
    # Receiver runs out in 2 days (< 3 days transit!) -> arrival fails too
    db_session.add(
        InventoryBatch(
            facility_id=receiver.id,
            medicine_id=med.id,
            batch_number="REC-LOW",
            quantity=20,
            received_date=ref - timedelta(days=10),
            expiry_date=ref + timedelta(days=60),
        )
    )
    for d in range(1, 20):
        db_session.add(
            ConsumptionRecord(
                facility_id=donor.id,
                medicine_id=med.id,
                consumption_date=ref - timedelta(days=d),
                quantity_consumed=5.0,
            )
        )
        db_session.add(
            ConsumptionRecord(
                facility_id=receiver.id,
                medicine_id=med.id,
                consumption_date=ref - timedelta(days=d),
                quantity_consumed=10.0,
            )
        )
    db_session.commit()

    snap = compute_network_intelligence(db_session, reference_date=ref)
    assert len(snap.feasible_transfers) == 0
    assert len(snap.infeasible_transfers) >= 1
    reasons_text = " ".join(snap.infeasible_transfers[0].rejection_reasons).lower()
    assert "expires in 2 day" in reasons_text
    assert "not before" in reasons_text


def test_9_10_procurement_calculation_and_incoming_inventory_adjustment(db_session):
    ref = date(2026, 6, 15)
    sup, med, _, receiver = _create_minimal_network(db_session, ref)

    # Lead time = 4d, safety = 5d, demand = 10/day -> Reorder Point = 10*4 + 50 = 90
    # Target stock = 10*(4+14) + 50 = 230
    db_session.add(
        InventoryBatch(
            facility_id=receiver.id,
            medicine_id=med.id,
            batch_number="REC-PROC",
            quantity=40,
            received_date=ref - timedelta(days=5),
            expiry_date=ref + timedelta(days=60),
        )
    )
    for d in range(1, 20):
        db_session.add(
            ConsumptionRecord(
                facility_id=receiver.id,
                medicine_id=med.id,
                consumption_date=ref - timedelta(days=d),
                quantity_consumed=10.0,
            )
        )
    db_session.commit()

    snap_before = compute_network_intelligence(db_session, reference_date=ref)
    proc_before = next(
        p for p in snap_before.procurement_recommendations if p.facility_id == receiver.id
    )
    assert proc_before.reorder_point == 90
    assert proc_before.recommended_order_quantity == 190  # 230 - 40

    # Add incoming PO of 40 units -> effective stock = 80 <= 90 reorder point -> drops from 190 to 150
    db_session.add(
        PurchaseOrder(
            facility_id=receiver.id,
            medicine_id=med.id,
            supplier_id=sup.id,
            quantity=40,
            expected_delivery=ref + timedelta(days=2),
            status="ordered",
        )
    )
    db_session.commit()

    snap_after = compute_network_intelligence(db_session, reference_date=ref)
    proc_after = next(
        p for p in snap_after.procurement_recommendations if p.facility_id == receiver.id
    )
    assert proc_after.incoming_po_stock == 40
    assert proc_after.recommended_order_quantity == 150

    # Add another incoming PO of 60 units -> effective = 140 > 90 -> no further PO required
    db_session.add(
        PurchaseOrder(
            facility_id=receiver.id,
            medicine_id=med.id,
            supplier_id=sup.id,
            quantity=60,
            expected_delivery=ref + timedelta(days=3),
            status="ordered",
        )
    )
    db_session.commit()

    snap_covered = compute_network_intelligence(db_session, reference_date=ref)
    assert all(
        p.facility_id != receiver.id for p in snap_covered.procurement_recommendations
    )


def test_11_12_crisis_simulation_isolation_and_reset(db_session):
    seed_database(db_session)
    baseline_batches = [
        (b.id, b.quantity)
        for b in db_session.query(InventoryBatch).order_by(InventoryBatch.id).all()
    ]

    scenario = SimulationConfig(
        scenario_type="demand_surge",
        demand_increase_pct=50.0,
    )
    simulation_store.set(scenario)
    sim_result = run_crisis_simulation(db_session, scenario=scenario)

    assert sim_result.simulation_active is True
    assert len(sim_result.affected_stockouts) > 0
    assert sim_result.simulated_summary["recommended_procurement_units"] >= sim_result.baseline_summary["recommended_procurement_units"]

    # Database inventory must be completely untouched
    after_batches = [
        (b.id, b.quantity)
        for b in db_session.query(InventoryBatch).order_by(InventoryBatch.id).all()
    ]
    assert after_batches == baseline_batches

    # Reset restores baseline
    simulation_store.reset()
    reset_result = run_crisis_simulation(db_session, scenario=None)
    assert reset_result.simulation_active is False
    assert reset_result.baseline_summary == reset_result.simulated_summary


def test_end_to_end_api_workflow(db_session):
    # 1. Load seeded data
    seed_database(db_session)
    admin_user = db_session.query(User).filter(User.role == ROLE_ADMIN).first()

    # 2. Open dashboard on seeded data
    dash = get_dashboard(db=db_session, current_user=admin_user)
    assert dash.total_facilities == 3
    assert dash.medicines_monitored == 7
    assert dash.critical_stockout_alerts >= 1
    assert dash.pending_transfer_recommendations >= 1

    # 3 & 4 & 5. Identify shortage & donor via redistribution recommendations
    rec_data = get_redistribution_recommendations(db=db_session, current_user=admin_user)
    feasible = rec_data["feasible_recommendations"]
    assert len(feasible) > 0
    top_rec = feasible[0]

    target_fac_id = top_rec.receiver_facility_id
    target_med_id = top_rec.medicine_id

    # Record receiver stockout risk before approval
    stock_before = get_stockout_predictions(
        facility_id=target_fac_id,
        medicine_id=target_med_id,
        severity=None,
        db=db_session,
        current_user=admin_user,
    )
    pred_before = stock_before["predictions"][0]
    days_before = pred_before.days_until_stockout

    # 6. Approve feasible transfer
    approve_res = approve_transfer(
        payload=RedistributionActionRequest(
            donor_facility_id=top_rec.donor_facility_id,
            receiver_facility_id=top_rec.receiver_facility_id,
            medicine_id=top_rec.medicine_id,
            batch_id=top_rec.batch_id,
            quantity=top_rec.transfer_quantity,
            rationale="Automated workflow test approval",
        ),
        db=db_session,
        current_user=admin_user,
    )
    assert approve_res["transfer"].status == "approved"

    # 7. Recalculate receiving facility's stockout risk -> must improve!
    stock_after = get_stockout_predictions(
        facility_id=target_fac_id,
        medicine_id=target_med_id,
        severity=None,
        db=db_session,
        current_user=admin_user,
    )
    pred_after = stock_after["predictions"][0]
    assert pred_after.incoming_transfer_stock >= top_rec.transfer_quantity
    assert pred_after.days_until_stockout > days_before

    # 8. Review procurement requirements
    proc_user = db_session.query(User).filter(User.role == ROLE_PROCUREMENT).first()
    proc_res = get_procurement_recommendations(db=db_session, _procurement=proc_user)
    assert len(proc_res["recommendations"]) > 0

    # 9. Run demand-surge simulation
    sim_res = run_simulation(
        config=SimulationConfig(
            scenario_type="demand_surge",
            demand_increase_pct=40,
        ),
        db=db_session,
    )
    assert sim_res.simulation_active is True

    # 10. Reset simulation
    reset_res = reset_simulation(db=db_session)
    assert reset_res.simulation_active is False


def test_authentication_register_login_and_guard(db_session):
    seed_database(db_session)

    # Unauthenticated access is rejected
    with pytest.raises(HTTPException) as exc_missing:
        get_current_user(credentials=None, db=db_session)
    assert exc_missing.value.status_code == 401

    with pytest.raises(HTTPException) as exc_bad_tok:
        get_current_user(
            credentials=HTTPAuthorizationCredentials(
                scheme="Bearer", credentials="invalid.jwt.token"
            ),
            db=db_session,
        )
    assert exc_bad_tok.value.status_code == 401

    # Public registration creates a restricted PENDING_APPROVAL account with requested role
    reg_res = register(
        payload=RegisterRequest(
            full_name="Alex Rivera",
            email="alex.rivera@avenza.health",
            password="SecurePass123",
            confirm_password="SecurePass123",
            role=ROLE_COORDINATOR,
            facility_id=1,
        ),
        db=db_session,
    )
    assert reg_res.status == "PENDING_APPROVAL"
    assert reg_res.user.role == ROLE_COORDINATOR
    assert reg_res.user.facility_id == 1
    assert reg_res.user.account_status == "PENDING_APPROVAL"
    assert reg_res.user.is_active is False

    # Pending user cannot log in before admin approval
    with pytest.raises(HTTPException) as exc_pending:
        login(
            payload=LoginRequest(
                email="alex.rivera@avenza.health", password="SecurePass123"
            ),
            db=db_session,
        )
    assert exc_pending.value.status_code == 403

    # Attempting to self-assign Network Administrator is blocked with 403
    with pytest.raises(HTTPException) as exc_admin:
        register(
            payload=RegisterRequest(
                full_name="Outsider Admin",
                email="outsider@example.com",
                password="SecurePass123",
                confirm_password="SecurePass123",
                role=ROLE_ADMIN,
            ),
            db=db_session,
        )
    assert exc_admin.value.status_code == 403

    # Password mismatch returns 400
    with pytest.raises(HTTPException) as exc_mismatch:
        register(
            payload=RegisterRequest(
                full_name="Mismatch User",
                email="mismatch@avenza.health",
                password="SecurePass123",
                confirm_password="DifferentPass123",
                role=ROLE_PROCUREMENT,
                facility_name="Central Procurement",
            ),
            db=db_session,
        )
    assert exc_mismatch.value.status_code == 400

    # Duplicate email returns 409
    with pytest.raises(HTTPException) as exc_dup:
        register(
            payload=RegisterRequest(
                full_name="Alex Rivera",
                email="alex.rivera@avenza.health",
                password="SecurePass123",
                confirm_password="SecurePass123",
                role=ROLE_COORDINATOR,
                facility_id=1,
            ),
            db=db_session,
        )
    assert exc_dup.value.status_code == 409

    # Wrong password returns 401
    with pytest.raises(HTTPException) as exc_wrong_pw:
        login(
            payload=LoginRequest(
                email="admin@avenza.health", password="WrongPassword"
            ),
            db=db_session,
        )
    assert exc_wrong_pw.value.status_code == 401

    # Admin creates a new Coordinator user -> can log in immediately
    admin_obj = db_session.query(User).filter(User.email == "admin@avenza.health").first()
    created_coord = admin_create_user(
        payload=AdminCreateUserRequest(
            full_name="Mercy Coord",
            email="mercy.coord@avenza.health",
            password="CoordPass123!",
            role=ROLE_COORDINATOR,
            facility_id=2,
        ),
        db=db_session,
        _admin=admin_obj,
    )
    assert created_coord.is_active is True
    assert created_coord.facility_id == 2
    mercy_login = login(
        payload=LoginRequest(email="mercy.coord@avenza.health", password="CoordPass123!"),
        db=db_session,
    )
    assert mercy_login.user.role == ROLE_COORDINATOR

    # Admin approves the pending Coordinator registration -> user can now log in
    approved = approve_user_registration(
        user_id=reg_res.user.id,
        db=db_session,
        _admin=admin_obj,
    )
    assert approved.is_active is True
    assert approved.account_status == "ACTIVE"
    approved_login = login(
        payload=LoginRequest(email="alex.rivera@avenza.health", password="SecurePass123"),
        db=db_session,
    )
    approved_user = get_current_user(
        credentials=HTTPAuthorizationCredentials(
            scheme="Bearer", credentials=approved_login.access_token
        ),
        db=db_session,
    )
    assert get_me(current_user=approved_user).role == ROLE_COORDINATOR
    with pytest.raises(HTTPException) as exc_a1:
        require_admin(current_user=approved_user)
    assert exc_a1.value.status_code == 403

    # Rejecting a pending Procurement Officer blocks login
    pending_proc = register(
        payload=RegisterRequest(
            full_name="Sam Procurement",
            email="sam.proc@avenza.health",
            password="ProcPass123",
            confirm_password="ProcPass123",
            role=ROLE_PROCUREMENT,
            facility_name="Central Purchasing",
        ),
        db=db_session,
    )
    rejected = reject_user_registration(
        user_id=pending_proc.user.id,
        db=db_session,
        admin=admin_obj,
    )
    assert rejected.account_status == "REJECTED"
    with pytest.raises(HTTPException) as exc_rej:
        login(
            payload=LoginRequest(email="sam.proc@avenza.health", password="ProcPass123"),
            db=db_session,
        )
    assert exc_rej.value.status_code == 403

    # Test CRUD management: facility, supplier, medicine, batch, consumption, PO receipt
    new_fac = create_facility(
        payload=CreateFacilityRequest(
            name="Northgate Medical",
            facility_type="Community Hospital",
            location="Northgate",
            contact_information="ops@northgate.health",
        ),
        db=db_session,
        _admin=admin_obj,
    )
    update_facility(
        facility_id=new_fac["facility_id"],
        payload=UpdateFacilityRequest(is_active=False),
        db=db_session,
        _admin=admin_obj,
    )
    proc_obj = db_session.query(User).filter(User.email == "procurement@avenza.health").first()
    new_sup = create_supplier(
        payload=CreateSupplierRequest(
            name="Summit BioPharma", lead_time_days=4, reliability_score=0.95
        ),
        db=db_session,
        _procurement=proc_obj,
    )
    new_med = create_medicine(
        payload=CreateMedicineRequest(
            name="Dexamethasone 4mg/mL",
            category="Critical Care",
            unit="vials",
            safety_stock_days=5,
            default_supplier_id=new_sup["supplier_id"],
        ),
        db=db_session,
        _user=admin_obj,
    )
    add_inventory_batch(
        payload=CreateBatchRequest(
            facility_id=1,
            medicine_id=new_med["medicine_id"],
            batch_number="DEX-001",
            quantity=50,
            expiry_date=date.today() + timedelta(days=90),
        ),
        db=db_session,
        current_user=admin_obj,
    )
    log_consumption(
        payload=LogConsumptionRequest(
            facility_id=1,
            medicine_id=new_med["medicine_id"],
            quantity_consumed=12.0,
        ),
        db=db_session,
        current_user=admin_obj,
    )
    po_res = create_purchase_order(
        payload=CreatePurchaseOrderRequest(
            facility_id=1,
            medicine_id=new_med["medicine_id"],
            supplier_id=new_sup["supplier_id"],
            quantity=100,
        ),
        db=db_session,
        _procurement=proc_obj,
    )
    rec_po = update_purchase_order_status(
        po_id=po_res["purchase_order"].id,
        payload=UpdatePurchaseOrderStatusRequest(status="received"),
        db=db_session,
        _procurement=proc_obj,
    )
    assert rec_po["purchase_order"].status == "received"
    assert (
        db_session.query(InventoryBatch)
        .filter(InventoryBatch.batch_number == f"AVZ-PO-{po_res['purchase_order'].id}")
        .count()
        == 1
    )
