"""Predictive stockout and demand forecasting intelligence for AVENZA.

Uses a transparent Weighted Moving Average (WMA) baseline with recent-spike
sensitivity and an honest 7-day rolling holdout MAE evaluation. Handles missing
history, zero consumption, zero inventory, expired batches, and incoming stock.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta
import math
from typing import Optional

import numpy as np
import pandas as pd

from app.schemas import RiskLevel, SimulationConfig, StockoutPrediction


def classify_risk(days_until_stockout: Optional[float]) -> RiskLevel:
    """Classify shortage severity using AVENZA's risk thresholds."""
    if days_until_stockout is None:
        return "Low"
    if days_until_stockout <= 3.0:
        return "Critical"
    if days_until_stockout <= 7.0:
        return "High"
    if days_until_stockout <= 14.0:
        return "Moderate"
    return "Low"


@dataclass
class DemandForecast:
    average_daily_demand: float
    predicted_daily_demand: float
    method: str
    holdout_mae: Optional[float]
    spike_detected: bool


def compute_demand_forecast(
    consumption_records: list,
    reference_date: date,
    demand_multiplier: float = 1.0,
) -> DemandForecast:
    """Compute weighted moving average demand and honest 7-day holdout MAE."""
    if not consumption_records:
        return DemandForecast(
            average_daily_demand=0.0,
            predicted_daily_demand=0.0,
            method="Weighted Moving Average (No history)",
            holdout_mae=None,
            spike_detected=False,
        )

    # Build contiguous daily series up to reference_date
    records = [
        (r.consumption_date, float(r.quantity_consumed))
        for r in consumption_records
        if r.consumption_date <= reference_date
    ]
    if not records:
        return DemandForecast(
            average_daily_demand=0.0,
            predicted_daily_demand=0.0,
            method="Weighted Moving Average (No history)",
            holdout_mae=None,
            spike_detected=False,
        )

    df = pd.DataFrame(records, columns=["date", "qty"]).sort_values("date")
    df = df.groupby("date", as_index=False)["qty"].sum()

    min_date = df["date"].min()
    max_date = max(df["date"].max(), reference_date - timedelta(days=1))
    all_dates = pd.date_range(start=min_date, end=max_date, freq="D").date
    series_df = pd.DataFrame({"date": all_dates}).merge(df, on="date", how="left")
    series_df["qty"] = series_df["qty"].fillna(0.0)

    values = series_df["qty"].to_numpy(dtype=float)
    n = len(values)
    simple_avg = float(np.mean(values[-30:])) if n > 0 else 0.0

    def _wma(arr: np.ndarray) -> float:
        m = len(arr)
        if m == 0:
            return 0.0
        if m <= 7:
            return float(np.mean(arr))
        if m <= 14:
            recent_7 = float(np.mean(arr[-7:]))
            prior = float(np.mean(arr[:-7]))
            return 0.65 * recent_7 + 0.35 * prior
        recent_7 = float(np.mean(arr[-7:]))
        mid_7 = float(np.mean(arr[-14:-7]))
        older = float(np.mean(arr[-30:-14])) if m > 14 else mid_7
        return 0.50 * recent_7 + 0.30 * mid_7 + 0.20 * older

    base_wma = _wma(values)

    # Detect unusual recent demand spikes (last 3 days >= 1.35x baseline)
    spike_detected = False
    if n >= 10:
        last_3 = float(np.mean(values[-3:]))
        prior_base = float(np.mean(values[:-3]))
        if prior_base > 0 and last_3 >= 1.35 * prior_base:
            spike_detected = True
            # Blend recent 3-day surge so predictions adapt rapidly
            base_wma = 0.60 * base_wma + 0.40 * last_3

    # Honest 7-day holdout MAE backtest when at least 14 days of history exist
    holdout_mae: Optional[float] = None
    if n >= 14:
        train = values[:-7]
        test = values[-7:]
        pred = _wma(train)
        holdout_mae = round(float(np.mean(np.abs(test - pred))), 2)

    predicted = round(max(0.0, base_wma * demand_multiplier), 2)
    method_label = "Weighted Moving Average (30d/14d/7d)"
    if spike_detected:
        method_label += " + Spike Adaptation"

    return DemandForecast(
        average_daily_demand=round(simple_avg, 2),
        predicted_daily_demand=predicted,
        method=method_label,
        holdout_mae=holdout_mae,
        spike_detected=spike_detected,
    )


def simulate_days_until_stockout(
    usable_stock: int,
    predicted_daily_demand: float,
    incoming_events: list[tuple[date, int]],
    reference_date: date,
    horizon_days: int = 120,
) -> Optional[float]:
    """Simulate day-by-day inventory depletion accounting for scheduled arrivals."""
    if predicted_daily_demand <= 0:
        return None
    if usable_stock <= 0:
        # Check if an arrival happens today (day 0)
        today_arrivals = sum(qty for dt, qty in incoming_events if dt <= reference_date)
        if today_arrivals <= 0:
            return 0.0
        stock = float(today_arrivals)
    else:
        today_arrivals = sum(qty for dt, qty in incoming_events if dt <= reference_date)
        stock = float(usable_stock + today_arrivals)

    arrivals_by_day: dict[int, int] = {}
    for arrival_date, qty in incoming_events:
        day_offset = (arrival_date - reference_date).days
        if day_offset >= 1:
            arrivals_by_day[day_offset] = arrivals_by_day.get(day_offset, 0) + qty

    for day in range(1, horizon_days + 1):
        stock += arrivals_by_day.get(day, 0)
        if stock < predicted_daily_demand:
            # Fractional day depletion
            fraction = max(0.0, stock / predicted_daily_demand)
            return round((day - 1) + fraction, 1)
        stock -= predicted_daily_demand

    # Beyond horizon_days: extrapolate remaining stock linearly
    return round(horizon_days + (stock / predicted_daily_demand), 1)


def _scenario_applies(
    scenario: Optional[SimulationConfig],
    facility_id: int,
    medicine_id: int,
) -> tuple[float, int, bool]:
    """Return (demand_multiplier, supplier_delay_days, is_disrupted_facility)."""
    if scenario is None:
        return 1.0, 0, False

    demand_mult = 1.0
    if scenario.scenario_type in ("demand_surge", "combined_crisis"):
        fac_match = scenario.facility_id is None or scenario.facility_id == facility_id
        med_match = scenario.medicine_id is None or scenario.medicine_id == medicine_id
        if fac_match and med_match and scenario.demand_increase_pct > 0:
            demand_mult = 1.0 + (scenario.demand_increase_pct / 100.0)

    supplier_delay = 0
    if scenario.scenario_type in ("supplier_delay", "combined_crisis"):
        supplier_delay = scenario.supplier_delay_days

    is_disrupted = (
        scenario.scenario_type in ("facility_disruption", "combined_crisis")
        and scenario.disrupted_facility_id == facility_id
    )

    return demand_mult, supplier_delay, is_disrupted


def build_stockout_predictions(
    facilities: list,
    medicines: list,
    batches: list,
    consumption_records: list,
    purchase_orders: list,
    transfers: list,
    reference_date: date,
    scenario: Optional[SimulationConfig] = None,
) -> list[StockoutPrediction]:
    """Compute stockout predictions for every (facility, medicine) pair in the network."""
    facility_map = {f.id: f for f in facilities}
    medicine_map = {m.id: m for m in medicines}

    # Index records by (facility_id, medicine_id)
    batch_index: dict[tuple[int, int], list] = {}
    for b in batches:
        batch_index.setdefault((b.facility_id, b.medicine_id), []).append(b)

    cons_index: dict[tuple[int, int], list] = {}
    for c in consumption_records:
        cons_index.setdefault((c.facility_id, c.medicine_id), []).append(c)

    po_index: dict[tuple[int, int], list] = {}
    for po in purchase_orders:
        if po.status in ("ordered", "in_transit"):
            po_index.setdefault((po.facility_id, po.medicine_id), []).append(po)

    tr_in_index: dict[tuple[int, int], list] = {}
    for tr in transfers:
        if tr.status in ("approved", "in_transit"):
            tr_in_index.setdefault((tr.receiver_facility_id, tr.medicine_id), []).append(tr)

    predictions: list[StockoutPrediction] = []

    for fac in facilities:
        for med in medicines:
            key = (fac.id, med.id)
            med_batches = batch_index.get(key, [])
            med_cons = cons_index.get(key, [])
            med_pos = po_index.get(key, [])
            med_trs = tr_in_index.get(key, [])

            # Skip pairs that have never had stock or consumption
            if not med_batches and not med_cons and not med_pos and not med_trs:
                continue

            demand_mult, supplier_delay, is_disrupted = _scenario_applies(
                scenario, fac.id, med.id
            )

            usable_stock = sum(
                b.quantity for b in med_batches if b.expiry_date > reference_date and b.quantity > 0
            )
            expired_stock = sum(
                b.quantity for b in med_batches if b.expiry_date <= reference_date and b.quantity > 0
            )

            # During a facility disruption scenario, 30% of on-hand stock is quarantined/unavailable
            if is_disrupted:
                usable_stock = int(math.floor(usable_stock * 0.70))

            forecast = compute_demand_forecast(
                med_cons, reference_date=reference_date, demand_multiplier=demand_mult
            )

            incoming_events: list[tuple[date, int]] = []
            incoming_po_stock = 0
            for po in med_pos:
                effective_delivery = po.expected_delivery + timedelta(days=supplier_delay)
                incoming_events.append((effective_delivery, po.quantity))
                incoming_po_stock += po.quantity

            transport_delay = (
                scenario.transport_delay_days
                if scenario and scenario.scenario_type in ("transport_delay", "combined_crisis")
                else 0
            )
            incoming_transfer_stock = 0
            for tr in med_trs:
                effective_arrival = tr.estimated_arrival + timedelta(days=transport_delay)
                incoming_events.append((effective_arrival, tr.quantity))
                incoming_transfer_stock += tr.quantity

            days_until = simulate_days_until_stockout(
                usable_stock=usable_stock,
                predicted_daily_demand=forecast.predicted_daily_demand,
                incoming_events=incoming_events,
                reference_date=reference_date,
            )

            expected_date = (
                reference_date + timedelta(days=math.floor(days_until))
                if days_until is not None
                else None
            )
            risk_level = classify_risk(days_until)

            lead_time = med.default_supplier.lead_time_days + supplier_delay
            target_days = lead_time + med.safety_stock_days + 14
            target_stock = math.ceil(forecast.predicted_daily_demand * target_days)
            effective_total = usable_stock + incoming_po_stock + incoming_transfer_stock
            required_replenishment = max(0, target_stock - effective_total)

            if forecast.predicted_daily_demand == 0:
                suggested_action = "Monitor (no active consumption)"
                explanation = (
                    f"{usable_stock} {med.unit} usable on hand ({expired_stock} expired excluded). "
                    f"Zero daily consumption recorded; no stockout projected."
                )
            else:
                if risk_level == "Critical":
                    suggested_action = "Urgent Redistribution or Emergency PO"
                elif risk_level == "High":
                    suggested_action = "Initiate Redistribution / Replenishment"
                elif risk_level == "Moderate":
                    suggested_action = "Schedule Preventive Procurement"
                else:
                    suggested_action = "Maintain Routine Monitoring"

                parts = [
                    f"Usable stock: {usable_stock} {med.unit}",
                ]
                if expired_stock > 0:
                    parts.append(f"({expired_stock} expired units excluded)")
                if incoming_transfer_stock > 0 or incoming_po_stock > 0:
                    parts.append(
                        f"+ {incoming_transfer_stock} incoming transfer & {incoming_po_stock} incoming PO units"
                    )
                parts.append(
                    f"against predicted demand of {forecast.predicted_daily_demand:.1f} {med.unit}/day "
                    f"({forecast.method})."
                )
                if demand_mult > 1.0:
                    pct = int(round((demand_mult - 1.0) * 100))
                    parts.append(f"Simulated +{pct}% demand surge applied.")
                if is_disrupted:
                    parts.append("Facility disruption simulated (30% local stock quarantined, outbound transfers suspended).")
                if forecast.spike_detected:
                    parts.append("Recent 3-day consumption surge detected.")
                if days_until is not None:
                    parts.append(
                        f"Projected stockout in {days_until:.1f} days ({expected_date.isoformat()})."
                    )
                explanation = " ".join(parts)

            predictions.append(
                StockoutPrediction(
                    facility_id=fac.id,
                    facility_name=fac.name,
                    medicine_id=med.id,
                    medicine_name=med.name,
                    category=med.category,
                    unit=med.unit,
                    usable_stock=usable_stock,
                    expired_stock=expired_stock,
                    incoming_po_stock=incoming_po_stock,
                    incoming_transfer_stock=incoming_transfer_stock,
                    average_daily_demand=forecast.average_daily_demand,
                    predicted_daily_demand=forecast.predicted_daily_demand,
                    forecast_method=forecast.method,
                    holdout_mae=forecast.holdout_mae,
                    days_until_stockout=days_until,
                    expected_stockout_date=expected_date,
                    risk_level=risk_level,
                    required_replenishment_qty=required_replenishment,
                    suggested_action=suggested_action,
                    explanation=explanation,
                )
            )

    # Sort critical/earliest stockouts first; zero-demand items at bottom
    predictions.sort(
        key=lambda p: (
            p.days_until_stockout is None,
            p.days_until_stockout if p.days_until_stockout is not None else 9999.0,
            p.facility_name,
        )
    )
    return predictions
