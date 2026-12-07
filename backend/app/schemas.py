"""Pydantic schemas for AVENZA API requests and responses."""

from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=140)
    email: str = Field(..., min_length=5, max_length=180)
    password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)
    role: str = Field(..., min_length=2, max_length=64)
    facility_id: Optional[int] = None
    facility_name: str = Field(default="", max_length=160)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=180)
    password: str = Field(..., min_length=1, max_length=128)


class UserResponse(BaseModel):
    id: int
    full_name: str
    email: str
    role: str
    facility_id: Optional[int] = None
    facility_name: str
    account_status: str = "ACTIVE"
    is_active: bool
    created_at: datetime


class UpdateUserRequest(BaseModel):
    role: Optional[str] = None
    facility_id: Optional[int] = None
    is_active: Optional[bool] = None


class AdminCreateUserRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=140)
    email: str = Field(..., min_length=5, max_length=180)
    password: str = Field(..., min_length=6, max_length=128)
    role: str = Field(..., min_length=2, max_length=64)
    facility_id: Optional[int] = None


class RegisterPendingResponse(BaseModel):
    status: str = "pending_approval"
    message: str
    user: UserResponse


class CreateFacilityRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=160)
    facility_type: str = Field(..., min_length=2, max_length=80)
    location: str = Field(..., min_length=2, max_length=160)
    latitude: float = Field(default=40.75)
    longitude: float = Field(default=-73.95)
    contact_information: str = Field(..., min_length=3, max_length=200)


class UpdateFacilityRequest(BaseModel):
    name: Optional[str] = None
    facility_type: Optional[str] = None
    location: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    contact_information: Optional[str] = None
    is_active: Optional[bool] = None


class CreateMedicineRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=160)
    category: str = Field(..., min_length=2, max_length=80)
    unit: str = Field(..., min_length=1, max_length=40)
    description: str = Field(default="")
    safety_stock_days: int = Field(default=6, ge=1, le=60)
    default_supplier_id: int


class UpdateMedicineRequest(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    unit: Optional[str] = None
    description: Optional[str] = None
    safety_stock_days: Optional[int] = Field(default=None, ge=1, le=60)
    default_supplier_id: Optional[int] = None


class CreateBatchRequest(BaseModel):
    facility_id: int
    medicine_id: int
    batch_number: str = Field(..., min_length=2, max_length=64)
    quantity: int = Field(..., gt=0)
    received_date: Optional[date] = None
    expiry_date: date


class UpdateBatchRequest(BaseModel):
    quantity: Optional[int] = Field(default=None, ge=0)
    received_date: Optional[date] = None
    expiry_date: Optional[date] = None


class CreateSupplierRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=160)
    lead_time_days: int = Field(..., ge=1, le=90)
    reliability_score: float = Field(..., ge=0.0, le=1.0)


class UpdateSupplierRequest(BaseModel):
    name: Optional[str] = None
    lead_time_days: Optional[int] = Field(default=None, ge=1, le=90)
    reliability_score: Optional[float] = Field(default=None, ge=0.0, le=1.0)


class UpdatePurchaseOrderStatusRequest(BaseModel):
    status: Literal["pending", "ordered", "received", "cancelled"]


class LogConsumptionRequest(BaseModel):
    facility_id: int
    medicine_id: int
    quantity_consumed: float = Field(..., ge=0.0)
    consumption_date: Optional[date] = None


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


RiskLevel = Literal["Critical", "High", "Moderate", "Low"]
ScenarioType = Literal[
    "demand_surge",
    "supplier_delay",
    "facility_disruption",
    "transport_delay",
    "combined_crisis",
]


class FacilitySummary(BaseModel):
    id: int
    name: str
    facility_type: str
    location: str
    latitude: float
    longitude: float
    contact_information: str
    is_active: bool = True
    monitored_medicines: int
    total_usable_units: int
    critical_shortages: int
    high_shortages: int
    surplus_medicines: int
    expiry_risk_batches: int
    status: Literal["Critical", "Watch", "Healthy"]


class BatchDetail(BaseModel):
    id: int
    batch_number: str
    facility_id: int
    facility_name: str
    medicine_id: int
    medicine_name: str
    unit: str
    quantity: int
    received_date: date
    expiry_date: date
    days_remaining: int
    is_expired: bool


class InventorySummaryItem(BaseModel):
    facility_id: int
    facility_name: str
    medicine_id: int
    medicine_name: str
    category: str
    unit: str
    usable_stock: int
    expired_stock: int
    incoming_po_stock: int
    incoming_transfer_stock: int
    batch_count: int
    earliest_expiry_date: Optional[date]
    average_daily_consumption: float
    days_until_stockout: Optional[float]
    stock_status: RiskLevel
    batches: list[BatchDetail]


class ConsumptionPoint(BaseModel):
    consumption_date: date
    quantity_consumed: float


class StockoutPrediction(BaseModel):
    facility_id: int
    facility_name: str
    medicine_id: int
    medicine_name: str
    category: str
    unit: str
    usable_stock: int
    expired_stock: int
    incoming_po_stock: int
    incoming_transfer_stock: int
    average_daily_demand: float
    predicted_daily_demand: float
    forecast_method: str
    holdout_mae: Optional[float]
    days_until_stockout: Optional[float]
    expected_stockout_date: Optional[date]
    risk_level: RiskLevel
    required_replenishment_qty: int
    suggested_action: str
    explanation: str


class ExpiryBatchRisk(BaseModel):
    batch_id: int
    batch_number: str
    facility_id: int
    facility_name: str
    medicine_id: int
    medicine_name: str
    unit: str
    available_quantity: int
    received_date: date
    expiry_date: date
    days_remaining: int
    is_expired: bool
    daily_demand: float
    estimated_consumed_before_expiry: int
    estimated_unused_quantity: int
    confirmed_wastage_units: int
    potential_wastage_units: int
    potentially_transferable_units: int
    potential_recovery_units: int
    rescue_opportunity: str
    risk_level: Literal["Expired", "Critical", "Warning", "Monitor"]
    explanation: str


class RedistributionRecommendation(BaseModel):
    recommendation_key: str
    medicine_id: int
    medicine_name: str
    unit: str
    donor_facility_id: int
    donor_facility_name: str
    receiver_facility_id: int
    receiver_facility_name: str
    batch_id: int
    batch_number: str
    batch_expiry_date: date
    batch_days_remaining: int
    transfer_quantity: int
    donor_usable_stock: int
    donor_safety_stock: int
    donor_remaining_stock: int
    receiver_usable_stock: int
    receiver_shortage_quantity: int
    estimated_transport_days: int
    estimated_arrival_date: date
    receiver_stockout_date: Optional[date]
    receiver_days_until_stockout: Optional[float]
    urgency_score: float
    expiry_rescue_units: int
    feasible: bool
    rejection_reasons: list[str]
    explanation: str


class RedistributionActionRequest(BaseModel):
    donor_facility_id: int
    receiver_facility_id: int
    medicine_id: int
    batch_id: int
    quantity: int = Field(..., gt=0)
    estimated_arrival: Optional[date] = None
    rationale: Optional[str] = ""


class TransferRecordResponse(BaseModel):
    id: int
    medicine_id: int
    medicine_name: str
    unit: str
    donor_facility_id: int
    donor_facility_name: str
    receiver_facility_id: int
    receiver_facility_name: str
    batch_id: int
    batch_number: str
    quantity: int
    estimated_arrival: date
    status: str
    rationale: str
    created_at: datetime


class ProcurementRecommendation(BaseModel):
    facility_id: int
    facility_name: str
    medicine_id: int
    medicine_name: str
    unit: str
    supplier_id: int
    supplier_name: str
    supplier_lead_time_days: int
    supplier_reliability_score: float
    current_usable_stock: int
    predicted_daily_demand: float
    forecast_horizon_demand: int
    safety_stock: int
    reorder_point: int
    incoming_po_stock: int
    incoming_transfer_stock: int
    feasible_redistribution_in: int
    recommended_order_quantity: int
    avoided_via_redistribution_units: int
    priority: RiskLevel
    explanation: str


class CreatePurchaseOrderRequest(BaseModel):
    facility_id: int
    medicine_id: int
    supplier_id: int
    quantity: int = Field(..., gt=0)
    rationale: Optional[str] = ""


class PurchaseOrderResponse(BaseModel):
    id: int
    facility_id: int
    facility_name: str
    medicine_id: int
    medicine_name: str
    unit: str
    supplier_id: int
    supplier_name: str
    quantity: int
    expected_delivery: date
    status: str
    rationale: str
    created_at: datetime


class SimulationConfig(BaseModel):
    scenario_type: ScenarioType
    facility_id: Optional[int] = None
    medicine_id: Optional[int] = None
    demand_increase_pct: float = Field(default=0.0, ge=0.0, le=300.0)
    supplier_delay_days: int = Field(default=0, ge=0, le=60)
    transport_delay_days: int = Field(default=0, ge=0, le=30)
    disrupted_facility_id: Optional[int] = None
    label: Optional[str] = None


class ImpactSummary(BaseModel):
    is_simulated_data: bool = True
    disclaimer: str
    potential_stockouts_addressed: int
    medicine_units_potentially_rescued_from_expiry: int
    transfer_recommendations_generated: int
    approved_transfers_count: int
    approved_units_redistributed: int
    procurement_units_reduced_via_redistribution: int
    facilities_supported: int
    confirmed_wastage_units: int
    potential_wastage_units: int


class DashboardResponse(BaseModel):
    is_simulated_data: bool = True
    simulation_active: bool = False
    active_scenario: Optional[SimulationConfig] = None
    reference_date: date
    total_facilities: int
    medicines_monitored: int
    critical_stockout_alerts: int
    high_stockout_alerts: int
    medicines_at_expiry_risk: int
    pending_transfer_recommendations: int
    procurement_requirements: int
    risk_breakdown: list[dict]
    facility_stock_distribution: list[dict]
    expiry_exposure_by_facility: list[dict]
    facility_statuses: list[FacilitySummary]
    critical_alerts: list[StockoutPrediction]
    recent_recommendations: list[RedistributionRecommendation]
    impact_summary: ImpactSummary


class SimulationMetricDelta(BaseModel):
    metric: str
    baseline: float | int
    simulated: float | int
    delta: float | int


class SimulationResultResponse(BaseModel):
    is_simulated_data: bool = True
    simulation_active: bool
    scenario: Optional[SimulationConfig]
    comparisons: list[SimulationMetricDelta]
    baseline_summary: dict
    simulated_summary: dict
    affected_stockouts: list[dict]
    affected_transfers: list[RedistributionRecommendation]
    affected_procurement: list[ProcurementRecommendation]
    narrative: str
