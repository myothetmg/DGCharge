
# DGCharge Database Design
## Module 05 – Charging Session, Reservation & OCPP

**Document Status:** Draft  
**Module:** 05 of 07  
**Project:** DGCharge – New Project from Scratch  
**Database:** PostgreSQL 18 + PostGIS  
**OCPP Support:** OCPP 1.6J and OCPP 2.0.1  
**Review Status:** Design Review – Passed with Refinements

> This document defines the logical database design for Charging Sessions, Reservations and the OCPP Central System. It is a new DGCharge design and does not reuse the old ev-charging-backend schema. No SQL or database creation has been performed.

---

# 1. Module Overview

Module 05 manages the complete EV charging lifecycle, from session initiation to final payment settlement.

Main responsibilities:

- Charging session creation and management
- Charging start and stop workflows
- Charging target selection
- Reservation management
- Real-time charging status
- Meter value collection
- Charging session events
- Session tariff snapshots
- Charging payment summaries
- Charging receipts
- OCPP Central System (CSMS)
- OCPP WebSocket connections
- OCPP command processing
- OCPP 1.6J protocol adapter
- OCPP 2.0.1 protocol adapter
- Charger communication monitoring
- OCPP fault and error tracking

## 1.1 System Architecture

DGCharge uses a common CSMS core with separate OCPP protocol adapters.

```text
              DGCharge Mobile App
                       |
              DGCharge Backend API
                       |
             Charging Session Service
                       |
              Payment Service
                       |
             Attendant Approval
                       |
                 CSMS Core
                       |
             +---------+---------+
             |                   |
       OCPP 1.6J Adapter    OCPP 2.0.1 Adapter
             |                   |
       WebSocket Server    WebSocket Server
             |                   |
        EV Chargers          EV Chargers
```

Both protocol versions are supported from the initial design.

During development and testing, OCPP simulators will be used. Real charging stations will be connected later when hardware integration is ready.

No specific simulator has been selected yet.

---

# 2. Table Inventory

## 2.1 Charging Session Tables

| No. | Table | Responsibility |
|---:|---|---|
| 1 | `charging_sessions` | Main charging session |
| 2 | `charging_session_status_history` | Session status history |
| 3 | `charging_session_tariffs` | Session tariff snapshot |
| 4 | `charging_session_payments` | Session payment summary |
| 5 | `charging_meter_values` | Energy and electrical measurements |
| 6 | `charging_session_events` | Session event records |
| 7 | `charging_session_receipts` | Driver charging receipts |

## 2.2 Reservation Tables

| No. | Table | Responsibility |
|---:|---|---|
| 8 | `reservations` | Connector reservation |
| 9 | `reservation_status_history` | Reservation history |

## 2.3 Common OCPP / CSMS Tables

| No. | Table | Responsibility |
|---:|---|---|
| 10 | `ocpp_chargers` | CSMS charger registration |
| 11 | `ocpp_connections` | WebSocket connections |
| 12 | `ocpp_messages` | OCPP message records |
| 13 | `ocpp_command_queue` | Outgoing command queue |
| 14 | `ocpp_command_results` | Command execution results |
| 15 | `ocpp_protocol_versions` | Protocol version registry |
| 16 | `ocpp_fault_events` | OCPP fault events |

## 2.4 OCPP 1.6J Tables

| No. | Table | Responsibility |
|---:|---|---|
| 17 | `ocpp16_transactions` | OCPP 1.6J transactions |
| 18 | `ocpp16_meter_values` | OCPP 1.6J meter data |
| 19 | `ocpp16_status_notifications` | Status notifications |
| 20 | `ocpp16_boot_notifications` | Boot notifications |
| 21 | `ocpp16_heartbeats` | Heartbeat records |
| 22 | `ocpp16_authorization_events` | Authorization events |

## 2.5 OCPP 2.0.1 Tables

| No. | Table | Responsibility |
|---:|---|---|
| 23 | `ocpp201_transactions` | OCPP 2.0.1 transactions |
| 24 | `ocpp201_transaction_events` | Transaction events |
| 25 | `ocpp201_meter_values` | OCPP 2.0.1 meter data |
| 26 | `ocpp201_status_notifications` | Status notifications |
| 27 | `ocpp201_notify_events` | Device event notifications |
| 28 | `ocpp201_device_models` | Device model components |
| 29 | `ocpp201_variables` | Device variables |
| 30 | `ocpp201_variable_attributes` | Variable attributes |
| 31 | `ocpp201_security_events` | Security events |

**Total Draft Tables: 31**

---

# 3. Charging Session Database Design

## 3.1 charging_sessions

**Purpose:** Main record for every charging session.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `session_reference` | VARCHAR(80) | Unique session reference |
| `driver_id` | UUID | FK to drivers |
| `vehicle_id` | UUID | FK to vehicles |
| `station_id` | UUID | FK to stations |
| `charger_id` | UUID | FK to chargers |
| `connector_id` | UUID | FK to connectors |
| `reservation_id` | UUID | Optional FK to reservations |
| `started_by` | UUID | User or attendant |
| `start_type` | VARCHAR(20) | app / reservation / attendant |
| `session_status` | VARCHAR(20) | Current session status |
| `target_type` | VARCHAR(20) | amount / energy |
| `target_amount` | NUMERIC(14,2) | Target MMK amount |
| `target_energy_kwh` | NUMERIC(12,3) | Target energy |
| `start_meter_kwh` | NUMERIC(14,3) | Starting meter |
| `end_meter_kwh` | NUMERIC(14,3) | Ending meter |
| `energy_consumed_kwh` | NUMERIC(14,3) | Total energy |
| `estimated_cost` | NUMERIC(14,2) | Estimated cost |
| `final_cost` | NUMERIC(14,2) | Final cost |
| `currency_code` | CHAR(3) | MMK |
| `started_at` | TIMESTAMPTZ | Actual start |
| `ended_at` | TIMESTAMPTZ | Actual end |
| `created_at` | TIMESTAMPTZ | Creation time |
| `updated_at` | TIMESTAMPTZ | Update time |

### Session Status

- Preparing
- Charging
- Suspended
- Finishing
- Completed
- Interrupted
- Failed

### Business Rules

- One charging session belongs to one Driver.
- One session uses one physical Connector.
- A session must reference the selected Vehicle.
- A session must reference the Station, Charger and Connector.
- Only an Available connector can be selected.
- The system must check charger power capacity before starting.
- A reservation may be linked to a session.
- A session cannot be started without successful payment, required Attendant approval and OCPP start confirmation.
- Every session must preserve its original tariff snapshot.
- Session history must remain available after completion.

## 3.2 charging_session_status_history

**Purpose:** Preserve every session status change.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `session_id` | UUID | FK to charging_sessions |
| `old_status` | VARCHAR(20) | Previous status |
| `new_status` | VARCHAR(20) | New status |
| `changed_by` | UUID | User or system |
| `source` | VARCHAR(30) | App / OCPP / Attendant / System |
| `reason` | TEXT | Status reason |
| `changed_at` | TIMESTAMPTZ | Change time |

## 3.3 charging_session_tariffs

**Purpose:** Store the tariff applied to a session at its start.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `session_id` | UUID | FK to charging_sessions |
| `station_tariff_id` | UUID | Source station tariff |
| `connector_tariff_id` | UUID | Optional connector override |
| `tariff_name_snapshot` | VARCHAR(120) | Tariff name |
| `price_per_kwh` | NUMERIC(14,2) | MMK/kWh |
| `currency_code` | CHAR(3) | MMK |
| `effective_at` | TIMESTAMPTZ | Applied time |
| `created_at` | TIMESTAMPTZ | Creation time |

### Business Rules

- Use Station Default Tariff unless Connector Override Tariff exists.
- Snapshot the tariff at session start.
- Changes to the master tariff must not change historical sessions.
- Current pricing is fixed MMK/kWh.
- No time-of-day pricing, promotions or coupon discounts in the current scope.

## 3.4 charging_session_payments

**Purpose:** Store the session-level payment summary.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `session_id` | UUID | FK to charging_sessions |
| `total_prepaid_amount` | NUMERIC(14,2) | Total prepayment |
| `total_captured_amount` | NUMERIC(14,2) | Final captured amount |
| `total_released_amount` | NUMERIC(14,2) | Released unused amount |
| `currency_code` | CHAR(3) | MMK |
| `payment_status` | VARCHAR(20) | Payment result |
| `settled_at` | TIMESTAMPTZ | Settlement time |
| `created_at` | TIMESTAMPTZ | Creation time |

Detailed payer allocation belongs to Module 04 `charging_payment_allocations`.

This table is only the session-level summary. Do not duplicate detailed wallet and payer allocation records.

## 3.5 charging_meter_values

**Purpose:** Store normalized charging measurements.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `session_id` | UUID | FK to charging_sessions |
| `connector_id` | UUID | FK to connectors |
| `measurand` | VARCHAR(60) | Energy / Power / Voltage / Current |
| `value` | NUMERIC(18,6) | Measurement value |
| `unit` | VARCHAR(20) | Wh / kWh / W / kW / V / A |
| `phase` | VARCHAR(10) | Optional electrical phase |
| `context` | VARCHAR(40) | Measurement context |
| `source_protocol` | VARCHAR(10) | OCPP 1.6J / 2.0.1 |
| `source_timestamp` | TIMESTAMPTZ | Charger timestamp |
| `received_at` | TIMESTAMPTZ | CSMS receive time |

### Meter Value Rules

- Store energy, power, voltage and current where available.
- Preserve source timestamp and server receive timestamp.
- Store unit and measurand explicitly.
- Avoid duplicating raw OCPP payloads unnecessarily.
- Raw message archival and normalized meter data must have separate purposes.
- Final meter reading must remain available for settlement and receipt generation.
- Historical high-volume meter data may be archived under a retention policy.

## 3.6 charging_session_events

**Purpose:** Record important session events.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `session_id` | UUID | FK to charging_sessions |
| `event_type` | VARCHAR(60) | Event category |
| `event_source` | VARCHAR(30) | App / OCPP / Attendant / System |
| `event_payload` | JSONB | Structured event details |
| `description` | TEXT | Human-readable details |
| `created_at` | TIMESTAMPTZ | Event time |

Examples:

- Session requested
- Payment confirmed
- Attendant approved
- RemoteStart requested
- Charging started
- Charging suspended
- RemoteStop requested
- Meter reading received
- Charging completed
- Settlement completed

## 3.7 charging_session_receipts

**Purpose:** Store the official charging receipt for a Driver.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `receipt_reference` | VARCHAR(80) | Unique receipt number |
| `session_id` | UUID | Unique FK to charging_sessions |
| `driver_id` | UUID | FK to drivers |
| `file_reference` | TEXT | PDF storage reference |
| `energy_consumed_kwh` | NUMERIC(14,3) | Energy |
| `total_amount` | NUMERIC(14,2) | Final amount |
| `currency_code` | CHAR(3) | MMK |
| `issued_at` | TIMESTAMPTZ | Issue time |

### Receipt Rules

- One receipt per Driver per session.
- Fleet charging sessions also generate a Driver receipt.
- No separate company receipt is required in the current scope.
- Driver can view and download PDF from the App.
- Email delivery is not required.
- Receipt must include payment breakdown and charging details.

---

# 4. Reservation Database Design

## 4.1 reservations

**Purpose:** Reserve a specific Connector for a Driver.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `reservation_reference` | VARCHAR(80) | Unique reference |
| `driver_id` | UUID | FK to drivers |
| `vehicle_id` | UUID | FK to vehicles |
| `station_id` | UUID | FK to stations |
| `charger_id` | UUID | FK to chargers |
| `connector_id` | UUID | FK to connectors |
| `reservation_status` | VARCHAR(20) | Current status |
| `reserved_for` | TIMESTAMPTZ | Arrival time |
| `arrived_at` | TIMESTAMPTZ | Actual arrival |
| `session_id` | UUID | Optional session reference |
| `created_at` | TIMESTAMPTZ | Creation time |
| `updated_at` | TIMESTAMPTZ | Update time |

### Reservation Rules

- Driver selects Station, Charger and Connector.
- Only eligible Available connectors may be reserved.
- Reservation must be associated with the Driver and Vehicle.
- No maximum advance reservation window is imposed in the current design.
- No grace period is applied.
- If the Driver has not arrived at the reservation time, the reservation becomes Expired.
- The reserved Connector is released after expiration.
- No reservation or no-show fee.
- Reservation history must be retained.
- A reservation can be linked to no more than one charging session.

## 4.2 reservation_status_history

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `reservation_id` | UUID | FK to reservations |
| `old_status` | VARCHAR(20) | Previous status |
| `new_status` | VARCHAR(20) | New status |
| `changed_by` | UUID | User or system |
| `reason` | TEXT | Reason |
| `changed_at` | TIMESTAMPTZ | Change time |

Suggested reservation statuses:

- Pending
- Confirmed
- Arrived
- Charging
- Completed
- Cancelled
- Expired

### Circular Relationship Handling

`reservations` and `charging_sessions` reference each other logically.

Recommended database creation order:

1. Create `reservations` without the session FK.
2. Create `charging_sessions` with nullable `reservation_id`.
3. Add the reservation-to-session FK after both tables exist.
4. Enforce a unique constraint on the session reference in reservations.

This avoids circular table creation problems.

---

# 5. Common OCPP / CSMS Database Design

## 5.1 ocpp_chargers

**Purpose:** CSMS registration and runtime profile for physical chargers.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `charger_id` | UUID | Unique FK to Module 02 chargers |
| `identity` | VARCHAR(150) | OCPP identity |
| `protocol_version_id` | UUID | FK to ocpp_protocol_versions |
| `connection_status` | VARCHAR(20) | connected / disconnected |
| `registration_status` | VARCHAR(20) | pending / accepted / rejected |
| `last_connected_at` | TIMESTAMPTZ | Last connection |
| `last_disconnected_at` | TIMESTAMPTZ | Last disconnect |
| `created_at` | TIMESTAMPTZ | Creation time |
| `updated_at` | TIMESTAMPTZ | Update time |

### Rules

- One physical charger has one CSMS registration profile.
- Physical charger identity remains in Module 02.
- Do not duplicate vendor, model, serial number or protocol version without a clear reason.
- OCPP identity must be unique within the CSMS identity namespace.

## 5.2 ocpp_connections

**Purpose:** Track WebSocket connection lifecycle.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `ocpp_charger_id` | UUID | FK to ocpp_chargers |
| `connection_id` | VARCHAR(120) | Unique connection reference |
| `remote_address` | INET | Remote IP where permitted |
| `connection_status` | VARCHAR(20) | connected / disconnected |
| `connected_at` | TIMESTAMPTZ | Connection time |
| `disconnected_at` | TIMESTAMPTZ | Disconnect time |
| `disconnect_reason` | TEXT | Reason |
| `created_at` | TIMESTAMPTZ | Record time |

## 5.3 ocpp_messages

**Purpose:** Store OCPP communication metadata and payload references.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `ocpp_charger_id` | UUID | FK to ocpp_chargers |
| `connection_id` | UUID | FK to ocpp_connections |
| `message_id` | VARCHAR(120) | OCPP message ID |
| `message_type` | VARCHAR(20) | CALL / CALLRESULT / CALLERROR |
| `action` | VARCHAR(80) | OCPP action |
| `direction` | VARCHAR(10) | inbound / outbound |
| `protocol_version` | VARCHAR(10) | 1.6J / 2.0.1 |
| `payload_reference` | TEXT | Secure payload reference |
| `processing_status` | VARCHAR(20) | received / processed / failed |
| `received_at` | TIMESTAMPTZ | Receive time |
| `processed_at` | TIMESTAMPTZ | Process time |

### Rules

- OCPP message IDs must be handled correctly per connection.
- Message logs must not expose credentials or secrets.
- Payload retention and archival must be configurable.
- Avoid storing the same full payload repeatedly in multiple normalized tables.

## 5.4 ocpp_command_queue

**Purpose:** Queue commands sent from CSMS to chargers.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `ocpp_charger_id` | UUID | FK to ocpp_chargers |
| `session_id` | UUID | Optional FK to charging_sessions |
| `command_type` | VARCHAR(80) | RemoteStart / RemoteStop / other |
| `command_payload` | JSONB | Command data |
| `priority` | SMALLINT | Processing priority |
| `status` | VARCHAR(20) | queued / sent / completed / failed / expired |
| `idempotency_key` | VARCHAR(120) | Duplicate prevention |
| `expires_at` | TIMESTAMPTZ | Expiry time |
| `created_at` | TIMESTAMPTZ | Creation time |
| `sent_at` | TIMESTAMPTZ | Send time |

## 5.5 ocpp_command_results

**Purpose:** Record command responses.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `command_id` | UUID | FK to ocpp_command_queue |
| `message_id` | VARCHAR(120) | OCPP message ID |
| `result_status` | VARCHAR(30) | accepted / rejected / timeout / error |
| `response_payload` | JSONB | Response data |
| `error_code` | VARCHAR(80) | Optional error |
| `error_description` | TEXT | Error details |
| `received_at` | TIMESTAMPTZ | Response time |

## 5.6 ocpp_protocol_versions

**Purpose:** Maintain supported OCPP protocol versions.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `protocol_code` | VARCHAR(20) | OCPP_1_6J / OCPP_2_0_1 |
| `protocol_name` | VARCHAR(80) | Display name |
| `is_enabled` | BOOLEAN | Enabled flag |
| `created_at` | TIMESTAMPTZ | Creation time |

## 5.7 ocpp_fault_events

**Purpose:** Store OCPP communication and charger fault events.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `ocpp_charger_id` | UUID | FK to ocpp_chargers |
| `session_id` | UUID | Optional FK to charging_sessions |
| `fault_code` | VARCHAR(100) | Fault code |
| `fault_category` | VARCHAR(50) | Communication / hardware / protocol |
| `severity` | VARCHAR(20) | low / medium / high / critical |
| `description` | TEXT | Fault description |
| `source_message_id` | UUID | Optional FK to ocpp_messages |
| `occurred_at` | TIMESTAMPTZ | Fault time |
| `resolved_at` | TIMESTAMPTZ | Resolution time |

Operational investigation and maintenance work orders belong to Module 06.

---

# 6. OCPP 1.6J Database Design

## 6.1 ocpp16_transactions

**Purpose:** Record OCPP 1.6J transaction identifiers and lifecycle.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `ocpp_charger_id` | UUID | FK to ocpp_chargers |
| `session_id` | UUID | FK to charging_sessions |
| `connector_id` | UUID | FK to connectors |
| `protocol_transaction_id` | BIGINT | OCPP transaction ID |
| `id_tag_reference` | VARCHAR(100) | Authorization identity reference |
| `start_meter_wh` | NUMERIC(18,3) | Start meter |
| `stop_meter_wh` | NUMERIC(18,3) | Stop meter |
| `started_at` | TIMESTAMPTZ | Start time |
| `stopped_at` | TIMESTAMPTZ | Stop time |
| `stop_reason` | VARCHAR(50) | Stop reason |

Protocol transaction identifiers must be preserved safely according to OCPP 1.6J requirements.

## 6.2 ocpp16_meter_values

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `ocpp_charger_id` | UUID | FK to ocpp_chargers |
| `transaction_id` | UUID | Optional FK to ocpp16_transactions |
| `connector_id` | UUID | Connector |
| `meter_timestamp` | TIMESTAMPTZ | Meter timestamp |
| `sampled_values` | JSONB | Parsed sampled values |
| `received_at` | TIMESTAMPTZ | Server receive time |

## 6.3 ocpp16_status_notifications

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `ocpp_charger_id` | UUID | FK to ocpp_chargers |
| `connector_id` | UUID | Connector |
| `connector_status` | VARCHAR(40) | OCPP status |
| `error_code` | VARCHAR(80) | Error code |
| `info` | TEXT | Additional information |
| `status_timestamp` | TIMESTAMPTZ | Charger timestamp |
| `received_at` | TIMESTAMPTZ | Server timestamp |

## 6.4 ocpp16_boot_notifications

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `ocpp_charger_id` | UUID | FK to ocpp_chargers |
| `charge_point_vendor` | VARCHAR(100) | Vendor |
| `charge_point_model` | VARCHAR(100) | Model |
| `firmware_version` | VARCHAR(100) | Firmware |
| `serial_number` | VARCHAR(120) | Serial |
| `registration_status` | VARCHAR(20) | Accepted / Pending / Rejected |
| `interval_seconds` | INTEGER | Heartbeat interval |
| `booted_at` | TIMESTAMPTZ | Boot time |

## 6.5 ocpp16_heartbeats

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `ocpp_charger_id` | UUID | FK to ocpp_chargers |
| `received_at` | TIMESTAMPTZ | Receive time |
| `charger_timestamp` | TIMESTAMPTZ | Charger time |
| `server_timestamp` | TIMESTAMPTZ | Server time |

## 6.6 ocpp16_authorization_events

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `ocpp_charger_id` | UUID | FK to ocpp_chargers |
| `session_id` | UUID | Optional session |
| `id_tag_reference` | VARCHAR(100) | Authorization identity reference |
| `authorization_status` | VARCHAR(30) | Accepted / Invalid / Expired |
| `event_timestamp` | TIMESTAMPTZ | Event time |

Do not store unnecessary raw personal credentials in OCPP authorization records.

---

# 7. OCPP 2.0.1 Database Design

## 7.1 ocpp201_transactions

**Purpose:** Store OCPP 2.0.1 transaction lifecycle.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `ocpp_charger_id` | UUID | FK to ocpp_chargers |
| `session_id` | UUID | FK to charging_sessions |
| `evse_id` | INTEGER | EVSE identifier |
| `connector_id` | UUID | Physical connector reference |
| `protocol_transaction_id` | VARCHAR(150) | Opaque OCPP transaction ID |
| `started_at` | TIMESTAMPTZ | Start time |
| `ended_at` | TIMESTAMPTZ | End time |
| `transaction_state` | VARCHAR(30) | Transaction state |
| `stopped_reason` | VARCHAR(50) | Stop reason |

Unlike OCPP 1.6J, OCPP 2.0.1 transaction IDs must be handled as opaque strings.

## 7.2 ocpp201_transaction_events

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `transaction_id` | UUID | FK to ocpp201_transactions |
| `event_sequence` | INTEGER | Event sequence |
| `event_type` | VARCHAR(50) | Started / Updated / Ended |
| `trigger_reason` | VARCHAR(50) | Trigger reason |
| `event_timestamp` | TIMESTAMPTZ | Event time |
| `event_payload` | JSONB | Structured event details |

The combination of transaction and event sequence must be unique.

## 7.3 ocpp201_meter_values

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `ocpp_charger_id` | UUID | FK to ocpp_chargers |
| `transaction_id` | UUID | Optional FK to ocpp201_transactions |
| `evse_id` | INTEGER | EVSE |
| `connector_id` | UUID | Connector |
| `meter_timestamp` | TIMESTAMPTZ | Measurement time |
| `sampled_values` | JSONB | Parsed values |
| `received_at` | TIMESTAMPTZ | Server time |

## 7.4 ocpp201_status_notifications

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `ocpp_charger_id` | UUID | FK to ocpp_chargers |
| `evse_id` | INTEGER | EVSE |
| `connector_id` | UUID | Connector |
| `connector_status` | VARCHAR(40) | OCPP status |
| `timestamp` | TIMESTAMPTZ | Charger timestamp |
| `received_at` | TIMESTAMPTZ | Server timestamp |

## 7.5 ocpp201_notify_events

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `ocpp_charger_id` | UUID | FK to ocpp_chargers |
| `component_name` | VARCHAR(120) | Device component |
| `event_name` | VARCHAR(120) | Event name |
| `event_type` | VARCHAR(50) | Event category |
| `severity` | VARCHAR(30) | Severity |
| `actual_value` | TEXT | Actual value |
| `event_timestamp` | TIMESTAMPTZ | Event time |
| `event_payload` | JSONB | Structured data |

## 7.6 ocpp201_device_models

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `ocpp_charger_id` | UUID | FK to ocpp_chargers |
| `model_version` | VARCHAR(50) | Device model version |
| `retrieved_at` | TIMESTAMPTZ | Retrieval time |
| `model_reference` | TEXT | Stored model reference |

## 7.7 ocpp201_variables

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `ocpp_charger_id` | UUID | FK to ocpp_chargers |
| `component_name` | VARCHAR(120) | Component |
| `variable_name` | VARCHAR(120) | Variable |
| `variable_instance` | VARCHAR(120) | Optional instance |
| `created_at` | TIMESTAMPTZ | Creation time |

## 7.8 ocpp201_variable_attributes

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `variable_id` | UUID | FK to ocpp201_variables |
| `attribute_type` | VARCHAR(30) | Actual / Target / Min / Max |
| `attribute_value` | TEXT | Value |
| `mutability` | VARCHAR(30) | ReadOnly / ReadWrite / WriteOnly |
| `persistent` | BOOLEAN | Persistence |
| `updated_at` | TIMESTAMPTZ | Update time |

## 7.9 ocpp201_security_events

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `ocpp_charger_id` | UUID | FK to ocpp_chargers |
| `event_type` | VARCHAR(80) | Security event |
| `criticality` | VARCHAR(30) | Security criticality |
| `description` | TEXT | Event details |
| `event_timestamp` | TIMESTAMPTZ | Event time |
| `received_at` | TIMESTAMPTZ | Server time |

---

# 8. Charging Session Workflow

## 8.1 Standard Charging Start

1. Driver opens DGCharge Mobile App.
2. Driver selects Station.
3. Driver selects Charger and Connector.
4. System checks connector availability.
5. Driver selects Vehicle.
6. Driver selects charging target:
   - Amount Based, for example MMK 20,000.
   - Energy Based, for example 20 kWh.
7. System calculates estimated charging cost.
8. System checks Driver Wallet / Fleet Wallet / payment policy.
9. System reserves or collects the required payment.
10. Driver proceeds to the Site Attendant.
11. Attendant checks Driver account and Vehicle plate.
12. Attendant approves the charging start.
13. CSMS sends OCPP RemoteStart command where supported by the protocol and charger.
14. CSMS processes the charger response and confirms actual transaction start.
15. Session changes to Charging only after the required confirmation.

**Important:** Payment success alone does not mean charging has started.

Required conditions:

- Payment successful or funds successfully held.
- Attendant approval completed.
- Connector available.
- Charger operational.
- OCPP start confirmed.

## 8.2 Charging Stop

A session can be stopped by:

- Driver from Mobile App.
- Site Attendant.

Workflow:

1. Stop request is submitted.
2. CSMS sends RemoteStop command where supported.
3. Charger reports transaction stop.
4. CSMS receives final meter reading.
5. System calculates energy consumed.
6. System calculates final charging cost.
7. Actual payment is captured.
8. Unused prepayment is released to the original payer.
9. Session becomes Completed, Interrupted or Failed as appropriate.
10. Receipt is generated.

A stop request is not the same as confirmed physical charging termination. The final state must be based on charger/session evidence.

---

# 9. Charging Target and Cost Calculation

## Amount Based

Example:

- Driver selects MMK 20,000.
- System estimates available energy using the applicable tariff.
- System reserves or collects the required amount.
- Charging continues until the target or another stop condition is reached.

## Energy Based

Example:

- Driver selects 20 kWh.
- System calculates expected cost using the current tariff.
- Required payment is reserved or collected before starting.
- Charging stops when the target is reached or another stop condition occurs.

## Final Settlement

```text
Prepaid Amount
      |
      v
Actual Charging Cost
      |
      +------> Capture Actual Amount
      |
      +------> Release Unused Amount
                         |
                         v
                 Original Payer Wallet
```

The original payer must receive the unused amount. For multi-payer sessions, each allocation must be settled independently.

The precise allocation calculation for partial capture across multiple payers remains a refinement item.

---

# 10. Charging Concurrency and Power Capacity

## Connector Concurrency

- One active charging session per physical Connector.
- One Charger may run multiple sessions if it has multiple Connectors.
- Actual concurrent sessions must respect charger hardware capacity.
- Do not enforce only one active session per Charger.

## Power Capacity

Before starting a session:

1. Check the Connector state.
2. Check existing active sessions on the Charger.
3. Check charger maximum output capacity.
4. Check configured connector limits.
5. Apply dynamic power sharing if supported.
6. Reject or defer the start if capacity cannot be safely allocated.

Concurrency checks must be transaction-safe using database locking or an equivalent atomic reservation mechanism.

A partial unique index may enforce one active session per Connector. The exact active status set must be finalized during SQL design.

---

# 11. Reservation Workflow

```text
Driver selects Connector
          |
          v
Check availability
          |
          v
Create Reservation
          |
          v
Wait for Arrival
          |
     +----+----+
     |         |
  Arrives   No Arrival
     |         |
     v         v
 Confirmed   Expired
     |         |
     v         v
 Start       Release
 Charging   Connector
```

Rules:

- No maximum advance window in the current design.
- No grace period.
- No no-show fee.
- Expired reservation releases the Connector.
- Reservation must not block a Connector after expiration.
- Use locking to prevent two Drivers from reserving the same Connector for conflicting periods.

---

# 12. OCPP CSMS Processing

## 12.1 Connection Lifecycle

1. Charger establishes WebSocket connection.
2. CSMS validates charger identity and authentication.
3. CSMS identifies negotiated OCPP subprotocol.
4. Charger sends BootNotification where applicable.
5. CSMS responds with registration status and heartbeat interval.
6. Charger sends Heartbeat.
7. CSMS updates connection and heartbeat information.
8. Charger sends status and transaction events.
9. CSMS updates operational state and session records.
10. On disconnect, CSMS records disconnection and raises operational alert.

## 12.2 OCPP 1.6J Adapter

Initial functional coverage includes:

- BootNotification
- Heartbeat
- Authorize
- StatusNotification
- StartTransaction
- StopTransaction
- MeterValues
- RemoteStartTransaction
- RemoteStopTransaction
- Reset where authorized
- Configuration-related operations where supported

## 12.3 OCPP 2.0.1 Adapter

Initial functional coverage includes:

- BootNotification
- Heartbeat
- Authorize
- StatusNotification
- TransactionEvent
- MeterValues
- RequestStartTransaction
- RequestStopTransaction
- NotifyEvent
- Device model operations
- Variable operations
- Security event notifications

The exact supported message set must be validated against the selected OCPP edition, charger capabilities and implementation conformance requirements.

## 12.4 Protocol Adapter Separation

OCPP 1.6J and OCPP 2.0.1 must have separate protocol adapters.

Common services should handle:

- Charger identity
- Connection management
- Session lifecycle
- Meter normalization
- Command queue
- Status synchronization
- Fault events
- Audit and logs

Do not force both protocol versions into identical protocol-specific payload structures.

---

# 13. Session Status Mapping

| DGCharge Status | Meaning |
|---|---|
| Preparing | Payment / approval / start preparation |
| Charging | Energy is being delivered |
| Suspended | Charging temporarily suspended |
| Finishing | Stop requested or finalization underway |
| Completed | Charging ended successfully and settlement completed |
| Interrupted | Charging interrupted by external or temporary issue |
| Failed | Session failed due to a confirmed fault or unrecoverable failure |

Network disconnection alone does not automatically mean the session has Failed.

A transient communication or power interruption may result in Interrupted, depending on charger evidence and recovery behavior.

---

# 14. OCPP Status and Physical Connector Status

The system must distinguish:

- OCPP-reported charger status.
- OCPP-reported connector status.
- Manual maintenance/fault override.
- Effective availability presented to Drivers.

A connector may report Available through OCPP but still be unavailable because Operations has manually placed it under maintenance.

Module 02 owns charger and connector OCPP status histories.

Module 06 owns operational maintenance and manual override records.

Module 05 consumes these states when determining whether a session may start.

---

# 15. Database Relationships

| Parent | Child | Relationship |
|---|---|---|
| drivers | charging_sessions | One-to-many |
| vehicles | charging_sessions | One-to-many |
| stations | charging_sessions | One-to-many |
| chargers | charging_sessions | One-to-many |
| connectors | charging_sessions | One-to-many |
| charging_sessions | charging_session_status_history | One-to-many |
| charging_sessions | charging_session_tariffs | One-to-one under current design |
| charging_sessions | charging_session_payments | One-to-one under current design |
| charging_sessions | charging_meter_values | One-to-many |
| charging_sessions | charging_session_events | One-to-many |
| charging_sessions | charging_session_receipts | Zero-or-one |
| reservations | charging_sessions | Zero-or-one session per reservation |
| chargers | ocpp_chargers | One-to-one |
| ocpp_chargers | ocpp_connections | One-to-many |
| ocpp_chargers | ocpp_messages | One-to-many |
| ocpp_chargers | ocpp_command_queue | One-to-many |
| ocpp_command_queue | ocpp_command_results | One-to-many |
| ocpp_chargers | ocpp_fault_events | One-to-many |
| ocpp_chargers | OCPP protocol tables | One-to-many |

---

# 16. ERD Overview

```mermaid
erDiagram
    DRIVERS ||--o{ CHARGING_SESSIONS : starts
    VEHICLES ||--o{ CHARGING_SESSIONS : used_by
    STATIONS ||--o{ CHARGING_SESSIONS : hosts
    CHARGERS ||--o{ CHARGING_SESSIONS : provides
    CONNECTORS ||--o{ CHARGING_SESSIONS : supplies

    CHARGING_SESSIONS ||--o{ CHARGING_SESSION_STATUS_HISTORY : tracks
    CHARGING_SESSIONS ||--|| CHARGING_SESSION_TARIFFS : snapshots
    CHARGING_SESSIONS ||--o| CHARGING_SESSION_PAYMENTS : summarizes
    CHARGING_SESSIONS ||--o{ CHARGING_METER_VALUES : measures
    CHARGING_SESSIONS ||--o{ CHARGING_SESSION_EVENTS : records
    CHARGING_SESSIONS ||--o| CHARGING_SESSION_RECEIPTS : issues

    RESERVATIONS ||--o| CHARGING_SESSIONS : creates

    CHARGERS ||--|| OCPP_CHARGERS : registers
    OCPP_CHARGERS ||--o{ OCPP_CONNECTIONS : connects
    OCPP_CHARGERS ||--o{ OCPP_MESSAGES : exchanges
    OCPP_CHARGERS ||--o{ OCPP_COMMAND_QUEUE : receives
    OCPP_COMMAND_QUEUE ||--o{ OCPP_COMMAND_RESULTS : returns
    OCPP_CHARGERS ||--o{ OCPP_FAULT_EVENTS : reports
```

This is a high-level relationship diagram. Protocol-specific OCPP tables are intentionally omitted here for readability.

---

# 17. Recommended Indexes and Constraints

| Table | Recommended Index / Constraint |
|---|---|
| charging_sessions | Unique session_reference |
| charging_sessions | connector_id + session_status |
| charging_sessions | driver_id + created_at |
| charging_sessions | station_id + created_at |
| charging_sessions | Unique nullable reservation_id |
| charging_session_status_history | session_id + changed_at |
| charging_session_tariffs | Unique session_id |
| charging_session_payments | Unique session_id |
| charging_meter_values | session_id + source_timestamp |
| charging_meter_values | connector_id + received_at |
| charging_session_events | session_id + created_at |
| charging_session_receipts | Unique receipt_reference |
| charging_session_receipts | Unique session_id |
| reservations | Unique reservation_reference |
| reservations | connector_id + reserved_for |
| reservation_status_history | reservation_id + changed_at |
| ocpp_chargers | Unique charger_id |
| ocpp_chargers | Unique OCPP identity |
| ocpp_connections | connection_id |
| ocpp_messages | ocpp_charger_id + received_at |
| ocpp_command_queue | status + priority + created_at |
| ocpp_command_queue | Unique idempotency_key |
| ocpp_command_results | command_id |
| ocpp_protocol_versions | Unique protocol_code |
| ocpp_fault_events | ocpp_charger_id + occurred_at |
| ocpp16_transactions | Unique charger + protocol transaction ID |
| ocpp16_heartbeats | ocpp_charger_id + received_at |
| ocpp201_transactions | Unique charger + protocol transaction ID |
| ocpp201_transaction_events | transaction_id + event_sequence |
| ocpp201_variables | ocpp_charger_id + component + variable |
| ocpp201_security_events | ocpp_charger_id + event_timestamp |

### Important Constraints

- One active session per physical Connector.
- Multiple active sessions per Charger are allowed only within its capacity.
- A reservation can be linked to no more than one session.
- A session can have no more than one official receipt.
- OCPP transaction identity must be unique within the relevant charger/protocol scope.
- Command processing must be idempotent.
- Meter and event data must be timestamped and traceable.

---

# 18. Cross-Module Dependencies

| Module | Dependency |
|---|---|
| Module 01 – Core System | User IDs, permissions, audit actors |
| Module 02 – Station & Charger | Stations, chargers, connectors, EVSE, tariffs, OCPP status |
| Module 03 – Fleet & Driver | Drivers, vehicles, Fleet policies, allowances |
| Module 04 – Wallet & Payment | Payment confirmation, wallet holds, payer allocations, refunds |
| Module 06 – Operations & Maintenance | Attendant approval, manual maintenance status, operational faults |
| Module 07 – Reports & Configuration | OCPP configuration, logging, system monitoring |

## Ownership Boundaries

- Module 05 owns charging sessions and reservations.
- Module 05 owns CSMS and OCPP protocol-specific data.
- Module 02 owns physical station, charger and connector master records.
- Module 02 owns OCPP charger/connector status histories.
- Module 04 owns payment allocations and wallet financial records.
- Module 06 owns attendant approvals and maintenance records.
- Module 07 owns system configuration and technical monitoring logs.

---

# 19. Security Requirements

1. Use secure WebSocket connections in production.
2. Authenticate charger identities.
3. Protect charger credentials and certificate material.
4. Validate OCPP message structure.
5. Validate message correlation and transaction identity.
6. Apply command authorization and role checks.
7. Do not expose charger credentials through logs or APIs.
8. Apply rate limits and connection limits.
9. Record security events.
10. Protect OCPP endpoints from unauthorized connections.
11. Apply network segmentation where possible.
12. Keep payment data outside OCPP protocol payloads unless required by a defined integration.
13. Retain audit records for important session actions.
14. Handle reconnects and duplicate messages safely.
15. Apply idempotency to command and session transitions.

---

# 20. Items Requiring Further Refinement

The following items remain for implementation-level design:

1. Exact OCPP edition and feature profile for each protocol adapter.
2. Charger-specific capability negotiation and feature support.
3. OCPP message and raw payload retention period.
4. Meter-value sampling and archival frequency.
5. Session recovery strategy after CSMS restart.
6. Charger offline behavior during an active session.
7. Configurable OCPP command timeout and retry strategy.
8. Final partial-payment allocation algorithm.
9. Final connector reservation conflict rules.
10. Exact charger power-sharing algorithm and hardware capability mapping.
11. OCPP 2.0.1 certificate and security profile requirements.
12. Handling of charger-reported transactions not initiated by the DGCharge App.

The following recommendations are not yet confirmed:

- Configurable OCPP start timeout followed by a charger state recheck.
- Proportional allocation of actual cost based on prepayment ratio.
- Exact recovery policy for interrupted sessions after network loss.

Do not implement these assumptions without final approval.

---

# 21. Testing Strategy

Testing will be performed later, after implementation begins.

## 21.1 Charging Session Tests

- Successful session start.
- Payment failure.
- Attendant rejection.
- Connector unavailable.
- Charger offline.
- OCPP start rejection.
- Successful remote stop.
- Unexpected charger stop.
- Meter reading mismatch.
- Session interrupted.
- Session recovery.
- Final settlement.
- Unused payment release.
- Receipt generation.

## 21.2 Reservation Tests

- Successful reservation.
- Connector conflict.
- Reservation cancellation.
- Arrival confirmation.
- Reservation expiration.
- Connector release after expiration.
- Reservation-to-session linking.
- Concurrent reservation attempts.

## 21.3 OCPP Tests

- Charger WebSocket connection.
- Authentication failure.
- BootNotification.
- Heartbeat.
- StatusNotification.
- RemoteStart.
- RemoteStop.
- MeterValues.
- Transaction start and stop.
- Duplicate messages.
- Delayed responses.
- Connection loss and reconnect.
- Invalid payload.
- Unsupported protocol version.

## 21.4 Simulator Testing

Use OCPP simulators during development and testing.

Real chargers will be connected when physical hardware and production integration are ready.

No simulator product has been selected yet.

---

# 22. Review Status

**Module 05 – Design Review: Passed with Refinements.**

This is a logical database and architecture design document only.

Not yet performed:

- SQL migrations
- Database creation
- OCPP server implementation
- OCPP simulator integration
- Real charger integration
- Charging hardware testing
- Payment integration testing
- Concurrency testing
- Security penetration testing
- Load testing

**Next Document:** Module 06 – Site Attendant, Operations & Maintenance ERD Documentation.

---

**End of Module 05 Documentation**
