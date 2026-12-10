"""Supply Chain Crisis Simulator endpoints for AVENZA."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import SimulationConfig, SimulationResultResponse
from app.services.auth import require_admin
from app.services.simulation import run_crisis_simulation, simulation_store

router = APIRouter(prefix="/api/simulation", tags=["Crisis Simulator"])


@router.get("/state")
def get_simulation_state():
    """Return banner state without loading inventory or running the simulator."""
    scenario = simulation_store.get()
    return {"simulation_active": scenario is not None, "scenario": scenario}


@router.get(
    "/status", response_model=SimulationResultResponse, dependencies=[Depends(require_admin)],
)
def get_simulation_status(db: Session = Depends(get_db)) -> SimulationResultResponse:
    """Get current simulation state and baseline-vs-simulated comparison."""
    return run_crisis_simulation(db, scenario=simulation_store.get())


@router.post(
    "/run", response_model=SimulationResultResponse, dependencies=[Depends(require_admin)],
)
def run_simulation(
    config: SimulationConfig,
    db: Session = Depends(get_db),
) -> SimulationResultResponse:
    """Activate a temporary crisis scenario and calculate full network impact."""
    result = run_crisis_simulation(db, scenario=config)
    simulation_store.set(config)
    return result


@router.post(
    "/reset", response_model=SimulationResultResponse, dependencies=[Depends(require_admin)],
)
def reset_simulation(db: Session = Depends(get_db)) -> SimulationResultResponse:
    """Reset the temporary simulation state and restore baseline calculations."""
    result = run_crisis_simulation(db, scenario=None)
    simulation_store.reset()
    return result
