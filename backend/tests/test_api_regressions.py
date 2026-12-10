from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app import seed
from app.database import Base, get_db
from app.main import app
from app.models import ConsumptionRecord, Facility, InventoryBatch, Medicine, Transfer, User
from app.routes import simulation
from app.schemas import SimulationConfig
from app.services import network_engine
from app.services.auth import ROLE_ADMIN, ROLE_COORDINATOR, ROLE_PROCUREMENT, create_access_token


@pytest.fixture
def api():
    engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})

    @event.listens_for(engine, "connect")
    def enable_foreign_keys(connection, _record):
        connection.execute("PRAGMA foreign_keys=ON")

    Base.metadata.create_all(engine)
    with Session(engine) as db:
        seed.seed_database(db)

    def test_database():
        with Session(engine) as db:
            yield db

    app.dependency_overrides[get_db] = test_database
    simulation.simulation_store.reset()
    client = TestClient(app, raise_server_exceptions=False)
    try:
        yield client, engine
    finally:
        client.close()
        simulation.simulation_store.reset()
        app.dependency_overrides.pop(get_db, None)
        engine.dispose()


def login_headers(engine, role):
    with Session(engine) as db:
        user = db.scalar(select(User).where(User.role == role))
        return {"Authorization": f"Bearer {create_access_token(user)}"}


def test_shared_simulation_requires_administrator(api):
    client, engine = api
    scenario = {"scenario_type": "demand_surge", "demand_increase_pct": 40}
    for role in (ROLE_COORDINATOR, ROLE_PROCUREMENT):
        headers = login_headers(engine, role)
        assert client.get("/api/simulation/state", headers=headers).status_code == 200
        assert client.get("/api/simulation/status", headers=headers).status_code == 403
        assert client.post("/api/simulation/run", headers=headers, json=scenario).status_code == 403
        assert client.post("/api/simulation/reset", headers=headers).status_code == 403
    admin = login_headers(engine, ROLE_ADMIN)
    assert client.get("/api/simulation/state", headers=admin).json()["simulation_active"] is False
    assert client.post("/api/simulation/run", headers=admin, json=scenario).status_code == 200
    assert client.get("/api/simulation/status", headers=admin).json()["simulation_active"] is True
    assert client.post("/api/simulation/reset", headers=admin).status_code == 200
    assert client.get("/api/simulation/state", headers=admin).json()["simulation_active"] is False


def test_failed_simulation_keeps_previous_state(api, monkeypatch):
    client, engine = api
    admin = login_headers(engine, ROLE_ADMIN)
    initial = SimulationConfig(scenario_type="demand_surge", demand_increase_pct=30)
    simulation.simulation_store.set(initial)

    def fail_calculation(*_args, **_kwargs):
        raise RuntimeError("simulation calculation failed")

    monkeypatch.setattr(simulation, "run_crisis_simulation", fail_calculation)
    assert client.post("/api/simulation/reset", headers=admin).status_code == 500
    assert client.post("/api/simulation/run", headers=admin, json={
        "scenario_type": "demand_surge", "demand_increase_pct": 60,
    }).status_code == 500
    assert simulation.simulation_store.get() == initial


def test_coordinator_facility_scope(api):
    client, engine = api
    headers = login_headers(engine, ROLE_COORDINATOR)
    me = client.get("/api/auth/me", headers=headers).json()
    facility_id = me["facility_id"]
    with Session(engine) as db:
        other = db.scalar(select(Facility.id).where(Facility.id != facility_id))
        med_id = db.scalar(select(ConsumptionRecord.medicine_id).where(ConsumptionRecord.facility_id == facility_id))

    path = f"/api/consumption?medicine_id={med_id}"
    assert client.get(f"{path}&facility_id={facility_id}").status_code == 401
    assert client.get(f"{path}&facility_id={facility_id}", headers=headers).json()["history"]
    assert client.get(f"{path}&facility_id={other}", headers=headers).status_code == 403
    assert client.get(f"/api/facilities/{other}", headers=headers).status_code == 403
    assert client.get(f"{path}&facility_id={other}", headers=login_headers(engine, ROLE_ADMIN)).status_code == 200

    response = client.get(f"/api/inventory?facility_id={other}", headers=headers)
    assert response.status_code == 200
    assert {item["facility_id"] for item in response.json()["items"]} == {facility_id}
    dashboard = client.get("/api/dashboard", headers=headers).json()
    assert dashboard["impact_summary"] == client.get("/api/dashboard/impact", headers=headers).json()

    with Session(engine) as db:
        db.get(User, me["id"]).facility_id = None
        db.commit()
    for route in (
        "/api/auth/me", "/api/dashboard", "/api/inventory", "/api/facilities",
        "/api/intelligence/stockouts", "/api/intelligence/expiry", "/api/redistribution/recommendations",
    ):
        assert client.get(route, headers=headers).status_code == 403, route


def test_demo_reset_preserves_users_and_facility_assignments(api):
    client, engine = api
    admin_headers = login_headers(engine, ROLE_ADMIN)
    coord_headers = login_headers(engine, ROLE_COORDINATOR)
    with Session(engine) as db:
        custom = Facility(
            name="Community", facility_type="Clinic", location="Community",
            latitude=0, longitude=0, contact_information="Demo desk",
        )
        db.add(custom)
        db.flush()
        db.add(User(
            full_name="Custom coordinator", email="custom@example.test", role=ROLE_COORDINATOR,
            facility_id=custom.id, facility_name=custom.name, password_hash="fixture",
        ))
        db.commit()
        assignments = {u.email: (u.facility_id, u.password_hash) for u in db.query(User)}
        custom_id = custom.id

    assert client.post("/api/system/reset-demo", headers=coord_headers).status_code == 403
    assert client.post("/api/system/reset-demo", headers=admin_headers).status_code == 200
    with Session(engine) as db:
        assert {u.email: (u.facility_id, u.password_hash) for u in db.query(User)} == assignments
        assert db.get(Facility, custom_id).name == "Community"
    for role, endpoint in [
        (ROLE_ADMIN, "/api/auth/users"),
        (ROLE_COORDINATOR, "/api/inventory"),
        (ROLE_PROCUREMENT, "/api/procurement/recommendations"),
    ]:
        assert client.get(endpoint, headers=login_headers(engine, role)).status_code == 200
    dashboard = client.get("/api/dashboard", headers=admin_headers)
    assert dashboard.status_code == 200
    assert "Community" in [row["facility"] for row in dashboard.json()["facility_stock_distribution"]]

    with Session(engine) as db:
        demo_coordinator = db.scalar(select(User).where(
            User.role == ROLE_COORDINATOR, User.facility_id != custom_id,
        ))
        demo_coordinator.facility_id = None
        db.commit()
    assert client.post("/api/system/reset-demo", headers=admin_headers).status_code == 200
    assert client.get("/api/auth/me", headers=coord_headers).json()["facility_id"] is not None


def test_failed_demo_reset_rolls_back_and_keeps_simulation(api, monkeypatch):
    client, engine = api
    headers = login_headers(engine, ROLE_ADMIN)
    with Session(engine) as db:
        medicine_ids = set(db.scalars(select(Medicine.id)))
        batch_ids = set(db.scalars(select(InventoryBatch.id)))

    def fail_during_seed(*_args, **_kwargs):
        raise RuntimeError("the demo seed failed")

    simulation.simulation_store.set(SimulationConfig(scenario_type="demand_surge", demand_increase_pct=40))
    monkeypatch.setattr(seed, "ensure_default_users", fail_during_seed)
    assert client.post("/api/system/reset-demo", headers=headers).status_code == 500
    assert client.get("/api/simulation/state", headers=headers).json()["simulation_active"] is True
    with Session(engine) as db:
        assert set(db.scalars(select(Medicine.id))) == medicine_ids
        assert set(db.scalars(select(InventoryBatch.id))) == batch_ids


def test_transfer_mutations_validate_current_recommendations(api):
    client, engine = api
    headers = login_headers(engine, ROLE_ADMIN)
    result = client.get("/api/redistribution/recommendations", headers=headers).json()
    candidate = result["feasible_recommendations"][0]
    payload = {
        key: candidate[key] for key in ("donor_facility_id", "receiver_facility_id", "medicine_id", "batch_id")
    }
    payload["quantity"] = candidate["transfer_quantity"]
    payload["estimated_arrival"] = (date.today() - timedelta(days=7)).isoformat()
    batch_id = payload["batch_id"]
    with Session(engine) as db:
        start_quantity = db.get(InventoryBatch, batch_id).quantity
        wrong_batch = db.scalar(select(InventoryBatch.id).where(
            InventoryBatch.facility_id != payload["donor_facility_id"],
        ))
        assert db.scalar(select(Transfer.id)) is None

    for action in ("approve", "reject"):
        res = client.post(f"/api/redistribution/{action}", headers=headers, json={**payload, "batch_id": wrong_batch})
        assert res.status_code == 404

    with Session(engine) as db:
        batch = db.get(InventoryBatch, batch_id)
        original_expiry = batch.expiry_date
        batch.expiry_date = date.today() + timedelta(days=1)
        db.commit()
    assert client.post("/api/redistribution/approve", headers=headers, json=payload).status_code == 400

    with Session(engine) as db:
        db.get(InventoryBatch, batch_id).expiry_date = original_expiry
        demand = db.query(ConsumptionRecord).filter_by(
            facility_id=payload["receiver_facility_id"], medicine_id=payload["medicine_id"],
        ).all()
        quantities = {record.id: record.quantity_consumed for record in demand}
        for record in demand:
            record.quantity_consumed = 0
        db.commit()
    assert client.post("/api/redistribution/approve", headers=headers, json=payload).status_code == 409
    with Session(engine) as db:
        assert db.get(InventoryBatch, batch_id).quantity == start_quantity
        assert db.scalar(select(Transfer.id)) is None
        for record_id, quantity in quantities.items():
            db.get(ConsumptionRecord, record_id).quantity_consumed = quantity
        db.commit()

    with Session(engine) as db:
        donor_demand = db.query(ConsumptionRecord).filter_by(
            facility_id=payload["donor_facility_id"], medicine_id=payload["medicine_id"],
        ).all()
        donor_quantities = {record.id: record.quantity_consumed for record in donor_demand}
        assert donor_quantities
        for record in donor_demand:
            record.quantity_consumed = start_quantity
        db.commit()
    assert client.post("/api/redistribution/approve", headers=headers, json=payload).status_code == 409
    with Session(engine) as db:
        assert db.get(InventoryBatch, batch_id).quantity == start_quantity
        for record_id, quantity in donor_quantities.items():
            db.get(ConsumptionRecord, record_id).quantity_consumed = quantity
        db.commit()

    approval = client.post("/api/redistribution/approve", headers=headers, json=payload)
    assert approval.status_code == 200, approval.text
    assert approval.json()["transfer"]["estimated_arrival"] == candidate["estimated_arrival_date"]
    with Session(engine) as db:
        assert db.get(InventoryBatch, batch_id).quantity == start_quantity - payload["quantity"]


@pytest.mark.parametrize("scenario", [None, SimulationConfig(scenario_type="demand_surge", demand_increase_pct=40)])
def test_fast_routes_preserve_forecast_and_skip_downstream_analytics(api, monkeypatch, scenario):
    client, engine = api
    headers = login_headers(engine, ROLE_ADMIN)
    with Session(engine) as db:
        expected = network_engine.compute_network_intelligence(db, scenario=scenario).stockout_predictions

    def unexpected(*_args, **_kwargs):
        pytest.fail("lightweight route ran downstream analytics")

    for name in (
        "analyze_expiry_risks", "generate_redistribution_recommendations",
        "generate_procurement_recommendations", "compute_impact_summary",
    ):
        monkeypatch.setattr(network_engine, name, unexpected)
    monkeypatch.setattr(simulation, "run_crisis_simulation", unexpected)
    if scenario is not None:
        simulation.simulation_store.set(scenario)

    assert client.get("/api/simulation/state").status_code == 401
    state = client.get("/api/simulation/state", headers=headers)
    assert state.json() == {
        "simulation_active": scenario is not None,
        "scenario": scenario.model_dump(mode="json") if scenario else None,
    }
    stockouts = client.get("/api/intelligence/stockouts", headers=headers)
    assert stockouts.json()["predictions"] == [p.model_dump(mode="json") for p in expected]
    inventory = client.get("/api/inventory", headers=headers)
    assert inventory.status_code == 200
    assert {
        (p["facility_id"], p["medicine_id"]): (p["days_until_stockout"], p["average_daily_consumption"])
        for p in inventory.json()["items"]
    } == {
        (p.facility_id, p.medicine_id): (p.days_until_stockout, p.predicted_daily_demand)
        for p in expected
    }
