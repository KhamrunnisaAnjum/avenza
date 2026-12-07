# AVENZA — Architecture & Sample Crisis Scenarios

## Database Design

AVENZA uses 7 relational SQLAlchemy tables with foreign-key constraints and integrity checks:

- `facilities`: Regional healthcare nodes with geographic coordinates (`latitude`, `longitude`) used for Haversine transit-time estimation.
- `suppliers`: External pharmaceutical vendors with `lead_time_days` and `reliability_score`.
- `medicines`: Clinical catalog entries with `safety_stock_days` and `default_supplier_id`.
- `inventory_batches`: Batch-tracked stock (`batch_number`, `quantity`, `received_date`, `expiry_date`) per facility and medicine.
- `consumption_records`: 35-day daily historical consumption series per facility and medicine.
- `transfers`: Executed or rejected inter-facility redistributions (`donor_facility_id`, `receiver_facility_id`, `batch_id`, `quantity`, `estimated_arrival`, `status`, `rationale`).
- `purchase_orders`: Scheduled external replenishments (`facility_id`, `medicine_id`, `supplier_id`, `quantity`, `expected_delivery`, `status`, `rationale`).

## Key Algorithms

1. **Demand Forecasting (`services/forecasting.py`)**
   - Weighted Moving Average: `0.50 * last_7d + 0.30 * days_8_to_14 + 0.20 * older`.
   - Adapts when a 3-day spike exceeds `1.35x` historical baseline.
   - Reports honest 7-day rolling holdout MAE (`mean(|actual - predicted|)`).
   - Simulates inventory depletion day-by-day over 120 days, adding incoming transfers and POs on their exact arrival dates.

2. **FEFO Expiry Allocation (`services/expiry.py`)**
   - Sorts unexpired batches by `expiry_date ASC`.
   - Tracks a sequential `day_cursor` so local daily demand is never double-counted across multiple batches.
   - Separates already-expired batches (`confirmed_wastage_units`) from projected unused units (`potential_wastage_units`).

3. **7-Constraint Redistribution (`services/redistribution.py`)**
   - Estimates transit time via Haversine distance (`<=40km: 1d`, `<=180km: 2d`, `>180km: 3d`) + simulated transport delays.
   - Blocks any candidate that violates donor safety stock, donor 7-day shortage guard, unexpired batch rule, shelf-life survival across transit, or arrival prior to receiver stockout.

4. **Net Procurement (`services/procurement.py`)**
   - `Reorder Point = Average Daily Demand × Effective Lead Time + Safety Stock`.
   - Subtracts `usable_stock + incoming_po_stock + incoming_transfer_stock + feasible_redistribution_in` before recommending external orders.

## Sample Crisis Scenarios

- **Scenario A — ICU Vasopressor Demand Surge (`+40%` on Epinephrine):** Demonstrates how St. Jude's stockout compresses below 2 days while Mercy Regional's near-expiry surplus shrinks due to higher local retention, triggering additional procurement alerts.
- **Scenario B — Transportation Delay (`+2 days`):** Causes marginal transfers to fail arrival-before-stockout or batch-expiry-during-transit checks, shifting them into the *Blocked / Infeasible* audit list and recalculating external PO needs.
- **Scenario C — Combined Crisis (`+35%` demand, `+4d` supplier delay, `+2d` transport delay, donor facility disruption):** Demonstrates full multi-shock stress testing with isolated baseline preservation and one-click reset.
