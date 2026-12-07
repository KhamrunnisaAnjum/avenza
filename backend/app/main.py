"""AVENZA FastAPI application entrypoint."""

from __future__ import annotations

from contextlib import asynccontextmanager
import os

from dotenv import load_dotenv
from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from app.database import Base, SessionLocal, engine, get_db
from app.models import User
from app.routes import (
    auth,
    dashboard,
    facilities,
    intelligence,
    inventory,
    procurement,
    redistribution,
    simulation,
)
from app.seed import seed_database
from app.services.auth import get_current_user, require_admin
from app.services.simulation import simulation_store

load_dotenv()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize database schema and ensure deterministic demo data is seeded."""
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="AVENZA — Healthcare Supply Chain Intelligence API",
    description=(
        "Smarter Supply. Healthier Futures. Intelligent healthcare medicine supply network "
        "predicting stockouts, identifying batch expiry risks, recommending safe medicine "
        "redistribution, planning procurement, and running supply-chain crisis simulations."
    ),
    version="1.1.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

raw_origins = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173",
)
allowed_origins = [origin.strip() for origin in raw_origins.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

auth_required = [Depends(get_current_user)]

app.include_router(auth.router)
app.include_router(dashboard.router, dependencies=auth_required)
app.include_router(facilities.router, dependencies=auth_required)
app.include_router(inventory.router, dependencies=auth_required)
app.include_router(intelligence.router, dependencies=auth_required)
app.include_router(redistribution.router, dependencies=auth_required)
app.include_router(procurement.router, dependencies=auth_required)
app.include_router(simulation.router, dependencies=auth_required)


@app.get("/api/health", tags=["System"])
def health_check():
    """Public service health endpoint."""
    return {
        "status": "healthy",
        "service": "AVENZA",
        "tagline": "Smarter Supply. Healthier Futures.",
        "simulation_active": simulation_store.get() is not None,
    }


@app.post("/api/system/reset-demo", tags=["System"])
def reset_demo_dataset(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Restore the simulated demonstration dataset to its initial seeded state."""
    simulation_store.reset()
    result = seed_database(db, force_reset=True)
    return {
        "message": "Simulated demonstration dataset restored to baseline.",
        "details": result,
    }
