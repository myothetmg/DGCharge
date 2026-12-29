
# DGCharge – API Design
## 07. Charging Session & Reservation API Specification

**Document ID:** DGCH-API-07  
**Project:** DGCharge EV Charging Application  
**Version:** 1.0  
**Status:** Design Baseline  
**Date:** 2026-12-23

---

## 1. Purpose

This document defines the REST APIs and business rules for managing charging sessions and reservations in DGCharge.

The module coordinates:

- Driver App
- Site Attendant Application
- Station and Charger Management
- OCPP CSMS
- Wallet & Payment Service
- Fleet & Driver Service
- Notification Service

The Charging Session module is responsible for the business lifecycle of charging sessions.

OCPP communication and protocol-specific operations are handled by the OCPP / CSMS module.

## 2. Architecture

```text
                 Driver App
                     |
                     v
                API Gateway
                     |
          +----------+-----------+
          |                      |
          v                      v
    Session Service       Reservation Service
          |                      |
          +----------+-----------+
                     |
          +----------+-----------+
          |          |           |
          v          v           v
       Payment    OCPP CSMS   Attendant
       Service    Service     Approval
          |          |           |
          +----------+-----------+
                     |
                     v
                 PostgreSQL
```

## 3. Base Paths

```text
/api/v1/charging-sessions
/api/v1/reservations
/api/v1/charging-approvals
/api/v1/charging-meters
/api/v1/charging-receipts
```

## 4. Charging Session Lifecycle

### 4.1 Session Statuses

| Status | Description |
|---|---|
| PENDING_APPROVAL | Waiting for Site Attendant approval |
| PENDING_PAYMENT | Payment authorization is being completed |
| STARTING | Start command submitted to charger |
| PREPARING | Charger preparing the vehicle |
| CHARGING | Energy transfer is in progress |
| SUSPENDED | Charging temporarily suspended |
| FINISHING | Charging stop/finalization in progress |
| COMPLETED | Charging completed successfully |
| INTERRUPTED | Charging ended unexpectedly |
| FAILED | Charging could not be started or completed |
| CANCELLED | Session cancelled before charging |

### 4.2 Typical Lifecycle

```text
Driver selects connector
          |
          v
Create charging request
          |
          v
Attendant approval
          |
          v
Payment authorization
          |
          v
OCPP Start Command
          |
          v
Charger accepts start
          |
          v
Preparing
          |
          v
Charging
          |
          v
Stop requested
          |
          v
OCPP Stop Confirmation
          |
          v
Final meter calculation
          |
          v
Payment capture / release
          |
          v
Completed
          |
          v
Receipt generated
```

### 4.3 Important Session Rules

1. Only one active charging session may exist per physical connector.
2. A charger with multiple connectors may operate multiple simultaneous sessions if supported by its hardware and power capacity.
3. A session must reference one connector.
4. A session must reference the driver and vehicle used.
5. Fleet Driver must use a valid vehicle assignment.
6. Charging cannot start if the station, charger, or connector is unavailable.
7. Manual maintenance/fault status overrides OCPP Available status.
8. Payment authorization must succeed before charging starts.
9. Attendant approval is mandatory for every charging start.
10. All session state changes must be auditable.

## 5. Session Eligibility API

### 5.1 Check Charging Eligibility

Endpoint:

```http
POST /api/v1/charging-sessions/eligibility
```

Authentication required.

Request:

```json
{
  "station_id": "station-uuid",
  "charger_id": "charger-uuid",
  "evse_id": "evse-uuid",
  "connector_id": "connector-uuid",
  "vehicle_id": "vehicle-uuid"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "eligible": true,
    "driver_id": "driver-uuid",
    "vehicle_id": "vehicle-uuid",
    "connector_id": "connector-uuid",
    "payment_policy": "COMPANY_PAYS",
    "allowance_available": true,
    "attendant_approval_required": true,
    "payment_authorization_required": true
  }
}
```

Validation:

- Driver account must be active.
- Fleet account must be active for Fleet Drivers.
- Vehicle must belong to the driver or be assigned to the Fleet Driver.
- Vehicle must be active.
- Connector must be available.
- Connector must not have another active session.
- Station must be operational.
- Charger must be online and operational.
- Manual fault/maintenance state must not block charging.
- Applicable tariff must be available.
- Applicable payment policy must be determined.

The eligibility endpoint is an informational check. The actual session creation must repeat all critical validations to prevent race conditions.

## 6. Create Charging Session

### 6.1 Create Session Request

Endpoint:

```http
POST /api/v1/charging-sessions
```

Permission:

`charging.session.create`

Request:

```json
{
  "station_id": "station-uuid",
  "charger_id": "charger-uuid",
  "evse_id": "evse-uuid",
  "connector_id": "connector-uuid",
  "vehicle_id": "vehicle-uuid",
  "reservation_id": null,
  "payment_source": "FLEET_WALLET"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "session_id": "session-uuid",
    "session_number": "DGCH-20261223-000001",
    "status": "PENDING_APPROVAL",
    "station_id": "station-uuid",
    "connector_id": "connector-uuid",
    "attendant_approval_required": true,
    "created_at": "2026-12-23T07:30:00Z"
  }
}
```

Business Rules:

- One session must belong to one driver.
- One session must use one vehicle.
- One session must use one connector.
- One connector cannot have multiple active sessions.
- The applicable tariff must be snapshotted.
- The fleet payment policy must be snapshotted where applicable.
- The session must not start before attendant approval and payment authorization.
- Session creation must be idempotent where duplicate requests could create duplicate sessions.

## 7. Attendant Charging Approval APIs

Every charging start requires Site Attendant approval.

The Attendant checks:

- Driver account status.
- Vehicle plate number.
- Session and connector information.

NRC verification and Start Code are not required.

### 7.1 List Pending Approvals

```http
GET /api/v1/charging-approvals
```

Permission:

`attendant.charging.approval.view`

Query Parameters:

- station_id
- status
- page
- limit

Business Rules:

- Attendant can access assigned stations only.
- Attendant must select an assigned active station.
- The API must not expose approvals for unauthorized stations.

### 7.2 Get Approval Details

```http
GET /api/v1/charging-approvals/{approval_id}
```

### 7.3 Approve Charging Start

```http
POST /api/v1/charging-approvals/{approval_id}/approve
```

Permission:

`attendant.charging.approve`

Request:

```json
{
  "vehicle_plate_confirmed": true,
  "driver_account_checked": true,
  "notes": "Driver and vehicle verified"
}
```

Rules:

- Attendant must be assigned to the station.
- Approval must be linked to the correct session.
- Driver account must be active.
- Vehicle plate must match the registered vehicle.
- Approval must not be duplicated.
- Approval actor and timestamp must be recorded.
- Approval does not bypass payment authorization.

### 7.4 Reject Charging Start

```http
POST /api/v1/charging-approvals/{approval_id}/reject
```

Request:

```json
{
  "reason": "Vehicle plate does not match registration"
}
```

Rules:

- Rejected session must not start.
- Any existing payment reservation must be released or cancelled.
- Rejection reason must be recorded.
- Driver must receive an in-app notification.

## 8. Payment Authorization Integration

The Charging Session module must call the Wallet & Payment module.

### 8.1 Authorization Requirements

Before sending an OCPP start command:

1. Confirm attendant approval.
2. Determine the applicable payment policy.
3. Determine payer and payment sources.
4. Check wallet and allowance availability.
5. Obtain required Driver approval for Split Payment.
6. Create required pre-authorizations.
7. Confirm authorization success.
8. Mark session ready for charging start.

### 8.2 Payment Modes

Supported:

- COMPANY_PAYS
- DRIVER_PAYS
- SPLIT_PAYMENT
- EMERGENCY_SELF_PAYMENT

### 8.3 Fleet Company Pays

- Reserve company funds.
- Validate driver allowance.
- Prevent overspending.
- Do not charge the Driver unless a valid exception applies.

### 8.4 Split Payment

- Company and Driver contribution must be recorded separately.
- Driver approval is required.
- Company contribution cannot exceed the lower of available Fleet Wallet funds and remaining driver allowance.
- The approved allocation must be stored with the session.

### 8.5 Emergency Self-Payment

When the fleet's normal policy is COMPANY_PAYS, an eligible Fleet Driver may personally pay for one urgent session.

Allowed methods:

- DRIVER_PERSONAL_WALLET
- KBZPAY
- CASH_VIA_SITE_ATTENDANT
- MPU where supported

The emergency exception:

- Applies to one session only.
- Does not modify the fleet's standing payment policy.
- Must record the reason and actual payer.
- Must retain company and driver contribution details.

### 8.6 Payment Authorization Failure

If authorization fails:

- Session must not start.
- Session should transition to FAILED or remain in a controlled payment-pending state for retry.
- Connector must be released when the request is definitively cancelled or expired.
- The failure reason must be recorded.
- Driver must receive an appropriate notification.

## 9. Start Charging API

### 9.1 Request Charging Start

```http
POST /api/v1/charging-sessions/{session_id}/start
```

Permission:

`charging.session.start`

Request:

```json
{
  "start_source": "DRIVER_APP"
}
```

Allowed sources:

- DRIVER_APP
- SITE_ATTENDANT
- AUTHORIZED_OPERATIONS

Business Rules:

- Session must exist.
- Session must be in an eligible state.
- Attendant approval must be completed.
- Payment authorization must be successful.
- Connector must not have another active session.
- Charger must be online.
- Charger protocol and connector mapping must be valid.
- Send the appropriate OCPP start command through CSMS.
- Do not mark session as CHARGING merely because the REST request was accepted.

OCPP mapping:

| Protocol | Start Operation |
|---|---|
| OCPP 1.6J | RemoteStartTransaction |
| OCPP 2.0.1 | RequestStartTransaction |

### 9.2 Start Command Result

The session service must receive the CSMS command result and subsequent charger transaction/status events.

Possible states:

- COMMAND_PENDING
- ACCEPTED
- REJECTED
- TIMEOUT
- START_CONFIRMED
- FAILED

A charger accepting the command does not necessarily mean energy transfer has started.

### 9.3 Start Timeout

Proposed baseline:

- Start command timeout: 30 seconds.
- Perform one status recheck.
- If no confirmed start is received, mark the start attempt as failed or unresolved according to the CSMS result.
- Release or safely retain payment authorization according to the actual session state.
- Do not create a second active session on the connector while the first start outcome remains unresolved.

The timeout value must be configurable.

## 10. Live Charging Session APIs

### 10.1 Get Session Details

```http
GET /api/v1/charging-sessions/{session_id}
```

Response:

```json
{
  "success": true,
  "data": {
    "session_id": "session-uuid",
    "session_number": "DGCH-20261223-000001",
    "status": "CHARGING",
    "driver_id": "driver-uuid",
    "vehicle_id": "vehicle-uuid",
    "station_id": "station-uuid",
    "charger_id": "charger-uuid",
    "connector_id": "connector-uuid",
    "energy_kwh": 8.4,
    "current_power_kw": 22.0,
    "estimated_cost": 42000,
    "started_at": "2026-12-23T07:35:00Z"
  }
}
```

### 10.2 List My Charging Sessions

```http
GET /api/v1/charging-sessions/me
```

Query Parameters:

- page
- limit
- status
- from_date
- to_date
- station_id
- vehicle_id

### 10.3 Get Active Session

```http
GET /api/v1/charging-sessions/me/active
```

A driver can have only the number of simultaneous sessions permitted by the configured account/session policy. Each physical connector remains limited to one active session.

### 10.4 Get Live Metrics

```http
GET /api/v1/charging-sessions/{session_id}/live
```

Response:

```json
{
  "success": true,
  "data": {
    "status": "CHARGING",
    "energy_kwh": 8.4,
    "power_kw": 22.0,
    "voltage_v": 400,
    "current_a": 32,
    "estimated_cost": 42000,
    "started_at": "2026-12-23T07:35:00Z",
    "last_meter_update": "2026-12-23T07:40:00Z"
  }
}
```

Unavailable measurements must be returned as `null`, not fabricated values.

### 10.5 Live Update Delivery

REST provides session snapshots.

For real-time updates, the application may use an authenticated WebSocket or Server-Sent Events channel.

Example event:

```json
{
  "event": "charging_session.updated",
  "data": {
    "session_id": "session-uuid",
    "status": "CHARGING",
    "energy_kwh": 8.5,
    "power_kw": 21.8,
    "estimated_cost": 42500
  }
}
```

The event delivery mechanism must enforce session ownership and role-based access.

## 11. Charging Meter APIs

### 11.1 List Meter Values

```http
GET /api/v1/charging-meters/{session_id}
```

Query Parameters:

- from_time
- to_time
- measurand
- page
- limit

### 11.2 Meter Value Structure

```json
{
  "session_id": "session-uuid",
  "measurand": "Energy.Active.Import.Register",
  "value": 12008.9,
  "unit": "Wh",
  "measured_at": "2026-12-23T07:40:00Z",
  "source": "OCPP"
}
```

### 11.3 Meter Data Rules

- OCPP meter readings must retain their source.
- Attendant meter readings are stored separately.
- Each reading must include a timestamp.
- Preserve original meter values.
- Do not silently overwrite conflicting measurements.
- Meter reconciliation must be auditable.
- Final energy calculation must follow the configured meter interpretation rules.

### 11.4 Attendant Meter Photo Integration

Meter photos are managed by the Site Attendant module.

The Charging Session module may reference:

- Before-charge meter reading.
- After-charge meter reading.
- Photo record IDs.
- Meter reconciliation result.

Do not duplicate the actual photo-management records.

## 12. Stop Charging APIs

A charging session may be stopped by:

- Driver App
- Authorized Site Attendant

### 12.1 Request Stop

```http
POST /api/v1/charging-sessions/{session_id}/stop
```

Permission:

`charging.session.stop`

Request:

```json
{
  "stop_source": "DRIVER_APP",
  "reason": "Driver requested charging stop"
}
```

Allowed sources:

- DRIVER_APP
- SITE_ATTENDANT
- AUTHORIZED_OPERATIONS

Business Rules:

- Validate session ownership or operational permission.
- Session must be active or in a stoppable state.
- Send the appropriate OCPP stop command.
- Do not mark the session completed before final stop confirmation and required finalization.
- Record stop actor and timestamp.

OCPP mapping:

| Protocol | Stop Operation |
|---|---|
| OCPP 1.6J | RemoteStopTransaction |
| OCPP 2.0.1 | RequestStopTransaction |

### 12.2 Stop Command Result

Possible states:

- STOP_COMMAND_PENDING
- STOP_ACCEPTED
- STOP_REJECTED
- STOP_TIMEOUT
- STOP_CONFIRMED
- FINALIZING

A stop command acceptance is not equivalent to confirmed transaction termination.

### 12.3 Get Stop Status

```http
GET /api/v1/charging-sessions/{session_id}/stop-status
```

## 13. Session Finalization

After the charger reports transaction completion:

1. Receive final transaction information.
2. Receive final meter reading where available.
3. Calculate final energy.
4. Determine applicable tariff snapshot.
5. Calculate final charging amount.
6. Reconcile meter data when required.
7. Capture actual payment.
8. Release unused authorization.
9. Update wallet and payment allocation records.
10. Generate receipt.
11. Mark session completed or unresolved according to finalization outcome.
12. Notify Driver.

### 13.1 Finalize Session API

Internal service endpoint:

```http
POST /api/v1/charging-sessions/{session_id}/finalize
```

This endpoint is intended for authorized internal service-to-service operations.

It must not be exposed as an unrestricted Driver API.

Request:

```json
{
  "final_meter_value": 12008.9,
  "meter_unit": "kWh",
  "stop_reason": "Remote",
  "ocpp_transaction_reference": "transaction-reference"
}
```

The final energy calculation must account for meter units, scaling, register interpretation, and configured measurement rules.

### 13.2 Final Cost Calculation

For fixed MMK/kWh tariffs:

```text
Energy Used = Final Meter - Start Meter

Charging Cost = Energy Used × Tariff Rate
```

Example:

```text
Start Meter:       12000.5 kWh
Final Meter:       12008.9 kWh

Energy Used:           8.4 kWh
Tariff Rate:       5,000 MMK/kWh

Charging Cost:    42,000 MMK
```

The actual production calculation must use validated meter readings and the tariff snapshot stored with the session.

Rounding rules must be consistent across the charging and payment services.

### 13.3 Finalization Failure

If final meter or payment processing fails:

- Do not discard the session.
- Preserve the raw OCPP transaction events.
- Record finalization error.
- Mark the session for recovery or financial reconciliation.
- Prevent duplicate capture.
- Allow authorized background recovery.
- Preserve the original payment authorization and capture references.

## 14. Reservation APIs

Reservations allow Drivers to reserve an eligible charging resource according to the configured reservation policy.

### 14.1 List Available Reservation Resources

```http
GET /api/v1/reservations/availability
```

Query Parameters:

- station_id
- connector_type
- start_time
- end_time

The response must show only resources eligible under the configured reservation rules.

Availability must be revalidated when the reservation is created.

### 14.2 Create Reservation

```http
POST /api/v1/reservations
```

Permission:

`reservation.create`

Request:

```json
{
  "station_id": "station-uuid",
  "charger_id": "charger-uuid",
  "connector_id": "connector-uuid",
  "vehicle_id": "vehicle-uuid",
  "reserved_start": "2026-12-24T03:00:00Z",
  "reserved_end": "2026-12-24T03:30:00Z"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "reservation_id": "reservation-uuid",
    "status": "CONFIRMED",
    "station_id": "station-uuid",
    "connector_id": "connector-uuid",
    "reserved_start": "2026-12-24T03:00:00Z",
    "reserved_end": "2026-12-24T03:30:00Z"
  }
}
```

Business Rules:

- Driver must be active.
- Vehicle must belong to or be assigned to the Driver.
- Connector must be eligible.
- Reservation time must be valid.
- Conflicting reservations must be rejected.
- Reservation must not overlap an active charging session.
- Reservation policy must be applied consistently.
- A reservation does not guarantee a charger can operate if it subsequently becomes faulty or offline.
- Any reservation fee or payment requirement must follow the configured reservation policy.

### 14.3 Get Reservation Details

```http
GET /api/v1/reservations/{reservation_id}
```

### 14.4 List My Reservations

```http
GET /api/v1/reservations/me
```

Query Parameters:

- page
- limit
- status
- from_date
- to_date

### 14.5 Cancel Reservation

```http
POST /api/v1/reservations/{reservation_id}/cancel
```

Request:

```json
{
  "reason": "Driver no longer needs the reservation"
}
```

Rules:

- Only authorized owner or administrator may cancel.
- Active or completed charging sessions cannot be cancelled as reservations.
- Any refundable reservation payment must follow the refund policy.
- Preserve reservation history.

### 14.6 Reservation Expiration

The reservation service must expire reservations according to the configured grace period and no-show policy.

Expired reservations must release their reserved resource.

Grace period, no-show behavior, reservation duration, and any reservation fee must be finalized as system configuration before implementation.

## 15. Start Charging from Reservation

```http
POST /api/v1/reservations/{reservation_id}/start-session
```

Request:

```json
{
  "payment_source": "DRIVER_PERSONAL_WALLET"
}
```

Business Rules:

- Reservation must belong to the authenticated Driver.
- Reservation must be within its valid start window.
- Reserved connector must remain eligible.
- Vehicle and driver assignment must be valid.
- Attendant approval is still mandatory.
- Payment authorization is still mandatory.
- Successful conversion must link the reservation and charging session.
- A reservation may be converted into only one charging session.

## 16. Session History APIs

### 16.1 List My Charging History

```http
GET /api/v1/charging-sessions/me/history
```

Query Parameters:

- page
- limit
- from_date
- to_date
- station_id
- vehicle_id
- status

### 16.2 Get Session History Details

```http
GET /api/v1/charging-sessions/{session_id}/history
```

The response may include:

- Session number
- Station
- Charger
- Connector
- Vehicle
- Start and stop timestamps
- Energy consumption
- Tariff snapshot
- Final charging cost
- Payment breakdown
- Session status
- Receipt reference

Fleet Drivers may access only sessions they are authorized to view.

Fleet Managers may access fleet driver session history within their fleet according to permissions.

## 17. Charging Receipt APIs

One receipt is generated for each completed charging session.

The receipt belongs to the Driver who used the charging session.

Fleet charging sessions also generate one Driver receipt. No separate company receipt is generated by this workflow.

### 17.1 Get Receipt

```http
GET /api/v1/charging-receipts/{receipt_id}
```

### 17.2 Get Receipt by Session

```http
GET /api/v1/charging-sessions/{session_id}/receipt
```

### 17.3 Download Receipt PDF

```http
GET /api/v1/charging-receipts/{receipt_id}/download
```

Receipt fields:

- DGCharge name and logo
- Receipt number
- Session number
- Driver information
- Vehicle plate number
- Station information
- Charger and connector
- Charging date/time
- Energy consumed
- Tariff rate
- Total charging cost
- Company contribution
- Driver contribution
- Payment method
- Payment status

Rules:

- Receipt must reflect final captured payment allocations.
- Receipt must be available in the application.
- PDF download must be supported.
- Receipt must not be emailed automatically.
- Historical receipt data must remain unchanged unless a formally issued correction is recorded.

## 18. Interrupted and Failed Sessions

### 18.1 Interrupted Session

A session may become INTERRUPTED due to:

- Charger disconnection.
- Power failure.
- Unexpected transaction termination.
- Communication failure.
- Hardware fault.
- Other verified operational causes.

### 18.2 Failed Session

A session may become FAILED when:

- Charging cannot start.
- OCPP start is rejected.
- Payment authorization fails.
- Attendant rejects the request.
- Required eligibility checks fail.

### 18.3 Recovery Rules

- Preserve original session and OCPP references.
- Do not create duplicate active sessions.
- Release unused payment authorization where safe.
- Capture only verified actual charging cost.
- Notify the Driver.
- Flag uncertain financial outcomes for reconciliation.
- Record recovery actor and timestamp.

## 19. Session Timeout and Background Jobs

The session service must support background processing for:

- Pending approval expiration.
- Pending payment authorization expiration.
- OCPP start timeout.
- Unconfirmed stop recovery.
- Reservation expiration.
- No-show processing.
- Finalization retry.
- Payment capture retry.
- Payment release retry.
- Receipt generation retry.

All background jobs must be idempotent and auditable.

## 20. Authorization Matrix

| Action | Driver | Fleet Manager | Attendant | Operations | Root Admin |
|---|---|---|---|---|---|
| Create own session | Yes | No | Authorized workflow | Authorized | Yes |
| View own session | Yes | No | Assigned station | Authorized scope | Yes |
| View fleet sessions | No | Own fleet | Assigned station scope | Authorized scope | Yes |
| Approve charging start | No | No | Assigned station | Authorized if configured | Yes |
| Start approved session | Own session | No | Authorized workflow | Authorized workflow | Yes |
| Stop own session | Yes | No | Assigned station | Authorized | Yes |
| Create reservation | Yes | No | No | Authorized if configured | Yes |
| Cancel own reservation | Yes | No | Authorized workflow | Authorized | Yes |
| View own receipt | Yes | No | Authorized scope | Authorized scope | Yes |

Final permissions must be enforced by the centralized RBAC module and resource ownership checks.

## 21. Standard Error Codes

| Error Code | Description |
|---|---|
| SESSION_NOT_FOUND | Charging session does not exist |
| SESSION_NOT_ACTIVE | Session is not active |
| SESSION_ALREADY_EXISTS | Duplicate active session |
| CONNECTOR_NOT_AVAILABLE | Connector unavailable |
| CONNECTOR_ALREADY_IN_USE | Connector has an active session |
| CHARGER_OFFLINE | Charger is offline |
| CHARGER_UNAVAILABLE | Charger unavailable |
| STATION_UNAVAILABLE | Station unavailable |
| VEHICLE_NOT_FOUND | Vehicle does not exist |
| VEHICLE_NOT_ASSIGNED | Vehicle is not assigned to Fleet Driver |
| DRIVER_INACTIVE | Driver account inactive |
| ATTENDANT_APPROVAL_REQUIRED | Attendant approval required |
| ATTENDANT_APPROVAL_REJECTED | Attendant rejected charging |
| PAYMENT_AUTHORIZATION_FAILED | Payment authorization failed |
| PAYMENT_NOT_AUTHORIZED | Payment is not authorized |
| SPLIT_PAYMENT_APPROVAL_REQUIRED | Driver approval required |
| ALLOWANCE_EXCEEDED | Driver allowance exceeded |
| OCPP_START_FAILED | Charger start operation failed |
| OCPP_STOP_FAILED | Charger stop operation failed |
| OCPP_TIMEOUT | OCPP operation timed out |
| SESSION_FINALIZATION_FAILED | Session finalization failed |
| METER_DATA_INVALID | Meter readings invalid |
| METER_RECONCILIATION_REQUIRED | Meter reconciliation required |
| RESERVATION_NOT_FOUND | Reservation not found |
| RESERVATION_CONFLICT | Reservation time conflicts |
| RESERVATION_EXPIRED | Reservation expired |
| RESERVATION_NOT_CANCELLABLE | Reservation cannot be cancelled |
| RECEIPT_NOT_FOUND | Receipt does not exist |
| PERMISSION_DENIED | Access denied |
| IDEMPOTENCY_CONFLICT | Duplicate request conflict |

## 22. API Endpoint Summary

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /charging-sessions/eligibility | Check eligibility |
| POST | /charging-sessions | Create session |
| GET | /charging-sessions/{id} | Session details |
| GET | /charging-sessions/me | List own sessions |
| GET | /charging-sessions/me/active | Active session |
| POST | /charging-sessions/{id}/start | Start charging |
| POST | /charging-sessions/{id}/stop | Stop charging |
| GET | /charging-sessions/{id}/live | Live metrics |
| GET | /charging-sessions/{id}/stop-status | Stop status |
| POST | /charging-sessions/{id}/finalize | Internal finalization |
| GET | /charging-sessions/me/history | Charging history |
| GET | /charging-sessions/{id}/history | Session history details |
| GET | /charging-approvals | Pending approvals |
| GET | /charging-approvals/{id} | Approval details |
| POST | /charging-approvals/{id}/approve | Approve start |
| POST | /charging-approvals/{id}/reject | Reject start |
| GET | /charging-meters/{session_id} | Meter history |
| GET | /reservations/availability | Reservation availability |
| POST | /reservations | Create reservation |
| GET | /reservations/{id} | Reservation details |
| GET | /reservations/me | My reservations |
| POST | /reservations/{id}/cancel | Cancel reservation |
| POST | /reservations/{id}/start-session | Start from reservation |
| GET | /charging-receipts/{id} | Get receipt |
| GET | /charging-receipts/{id}/download | Download receipt PDF |
| GET | /charging-sessions/{id}/receipt | Get session receipt |

## 23. Implementation Requirements

### Session Integrity

- Enforce one active session per connector.
- Use database transactions for session creation and connector reservation.
- Prevent concurrent session creation on the same connector.
- Keep session status transitions controlled.
- Preserve historical tariff and payment policy snapshots.

### OCPP Integration

- Do not directly implement OCPP protocol messages in REST controllers.
- Use the CSMS service as the protocol boundary.
- Handle asynchronous charger events.
- Correlate OCPP transaction references with DGCharge session IDs.
- Support OCPP 1.6J and 2.0.1 through the CSMS layer.

### Payment Integration

- Payment authorization must succeed before charging starts.
- Capture only the verified final amount.
- Release unused authorization.
- Do not duplicate wallet or payment ledger logic.
- Preserve actual payer and payment allocation.

### Security

- Verify Driver ownership.
- Enforce Attendant station assignments.
- Enforce Fleet Manager fleet scope.
- Restrict internal finalization endpoints.
- Secure live session channels.
- Audit all start, stop, approval, cancellation, and recovery actions.

## 24. Items Requiring Final Configuration

1. Reservation grace period.
2. Reservation duration and advance booking limit.
3. Reservation fee policy, if any.
4. No-show policy.
5. Session pending approval timeout.
6. Payment authorization expiration.
7. OCPP start timeout and retry policy.
8. Stop command recovery timeout.
9. Meter sampling frequency.
10. Meter reconciliation tolerance.
11. Final energy rounding precision.
12. Maximum simultaneous sessions per driver.
13. Session recovery and payment retry limits.

## 25. Next Document

**DGCH-API-08: OCPP / CSMS API Specification**

The next document will define:

- OCPP WebSocket Connection
- Charger Registration and Identity
- OCPP 1.6J Adapter
- OCPP 2.0.1 Adapter
- BootNotification
- Heartbeat
- Authorize
- StatusNotification
- StartTransaction
- StopTransaction
- TransactionEvent
- MeterValues
- RemoteStartTransaction
- RemoteStopTransaction
- RequestStartTransaction
- RequestStopTransaction
- NotifyEvent
- Device Model and Variable Operations
- Security Events
- Charger Offline and Reconnection
- OCPP Message Logging
- CSMS Monitoring and Diagnostics
