
# DGCharge API Design 13 – Implementation Readiness

**Document ID:** DGCH-API-013
**Project:** DGCharge EV Charging Application
**Version:** 1.0
**Status:** Proposed Implementation Baseline
**Date:** 2026-12-23

---

## 1. Purpose

This document consolidates the DGCharge API Design
Specifications 01–12 and establishes the implementation
rules for backend development.

Objectives:

- Resolve cross-module inconsistencies.
- Establish canonical API ownership.
- Prevent duplicate business logic.
- Define module dependencies.
- Establish implementation sequence.
- Identify external integration dependencies.
- Define implementation readiness requirements.

## 2. Project Baseline

DGCharge is a new standalone project.

The previous ev-charging-backend project and its
database must not be reused as the implementation
foundation.

| Item | Baseline |
|---|---|
| Project Name | DGCharge |
| Backend Runtime | Node.js |
| Database | PostgreSQL 18 |
| Geographic Extension | PostGIS |
| API Architecture | REST |
| API Version | v1 |
| Authentication | JWT / Hybrid Driver Login |
| Authorization | RBAC + Resource Scope |
| OCPP | 1.6J and 2.0.1 |
| Development Charger | OCPP Simulator |
| Currency | MMK |
| Default Language | English |
| Supported Languages | English, Myanmar |
| Business Timezone | Asia/Yangon |
| Database Timezone | UTC |
| API Documentation | OpenAPI / Swagger |

## 3. API Documentation Register

| ID | Document |
|---|---|
| API-01 | API Architecture & Standards |
| API-02 | Authentication & Authorization |
| API-03 | User & Role Management |
| API-04 | Station & Charger Management |
| API-05 | Fleet & Driver Management |
| API-06 | Wallet & Payment |
| API-07 | Charging Session & Reservation |
| API-08 | OCPP / CSMS |
| API-09 | Attendant & Operations |
| API-10 | Reports, Notifications & Configuration |
| API-11 | Error Handling & Security |
| API-12 | OpenAPI / Swagger |
| API-13 | Implementation Readiness |

## 4. Application Scope

DGCharge includes:

- Root Administrator Dashboard
- Administrator Dashboard
- Operations Dashboard
- Finance Operator Dashboard
- Finance Officer Dashboard
- Fleet Manager Portal
- Site Attendant Interface
- Driver Mobile Application
- Backend REST API
- OCPP Central System Management System
- Payment Gateway Integration
- Reporting System
- Notification System

No separate Station Partner Portal is included
in the current application scope.

Partner profiles, revenue sharing and settlements
are managed internally by authorized DGCharge staff.

## 5. Canonical Module Ownership

Each business domain must have one authoritative
service and one authoritative data model.

| Domain | Owning Module |
|---|---|
| Authentication | Auth |
| Users | Users |
| Roles | RBAC |
| Permissions | RBAC |
| Staff Resource Scope | RBAC |
| Stations | Stations |
| Chargers | Chargers |
| EVSEs | Chargers |
| Connectors | Chargers |
| Tariffs | Tariffs |
| Station Partners | Partners |
| Fleets | Fleets |
| Drivers | Drivers |
| Vehicles | Vehicles |
| Fleet Allowances | Fleets |
| Wallets | Wallets |
| Wallet Ledger | Wallets |
| Payments | Payments |
| Refunds | Payments / Finance |
| Cash Collections | Payments |
| Charging Sessions | Charging |
| Reservations | Reservations |
| Charging Approvals | Charging |
| OCPP Connections | CSMS |
| OCPP Commands | CSMS |
| OCPP Transactions | CSMS |
| Raw Meter Values | CSMS |
| Attendant Meter Photos | Attendant |
| Fault Reports | Operations |
| Maintenance | Operations |
| Revenue Share | Finance |
| Partner Settlements | Finance |
| Partner Payouts | Finance |
| Notifications | Notifications |
| Reports | Reports |
| System Settings | Configuration |
| Audit Logs | Audit |

Modules must not create duplicate tables or
independent financial records for the same domain.

## 6. Cross-Module Consistency Rules

### 6.1 Charging Approval Sequence

API-07 and API-09 contain different ordering
for attendant approval and payment authorization.

The proposed canonical sequence is:

1. Driver selects vehicle and connector.
2. Backend checks charging eligibility.
3. Backend calculates estimated charging cost.
4. Driver confirms target and payment allocation.
5. Backend creates pending charging session.
6. Site Attendant verifies driver and vehicle plate.
7. Required before-charging meter evidence is recorded.
8. Site Attendant approves charging.
9. Payment authorization is completed.
10. Backend revalidates connector availability.
11. CSMS sends OCPP start command.
12. Charger confirms transaction start.
13. Charging begins.

Both attendant approval and payment authorization
must be successful before the remote start command.

### 6.2 Canonical Charging Approval API

The authoritative approval endpoints are:

POST /api/v1/charging-approvals/{id}/approve
POST /api/v1/charging-approvals/{id}/reject

Attendant-specific endpoints may act as interface
facades but must use the same Charging Service.

They must not implement separate approval logic.

### 6.3 Canonical Cash Collection API

The authoritative endpoint is:

POST /api/v1/cash-collections

Attendant payment collection endpoints must delegate
to the same Payment Service.

Cash collection must generate only one financial
collection record.

### 6.4 Canonical Gateway Configuration

The authoritative configuration endpoints are:

GET /api/v1/payment-methods/configurations
PUT /api/v1/payment-methods/configurations/{provider}
POST /api/v1/payment-methods/configurations/{provider}/test

Admin interface endpoints may delegate to these
operations through the Configuration Service.

There must be one gateway configuration source.

### 6.5 Idempotency Standard

The canonical idempotency mechanism is:

Idempotency-Key: unique-request-key

Financial mutation endpoints must require this header.

Earlier request-body idempotency_key examples
must be aligned with the header-based standard.

Provider transaction references must additionally
have database-level duplicate protection.

### 6.6 Standard Response

All JSON REST endpoints must follow API-11.

Success response:

{
  "success": true,
  "data": {},
  "meta": null,
  "error": null,
  "request_id": "request-uuid"
}

Exceptions include:

- HTTP 204 responses
- Binary file downloads
- Streaming endpoints
- Provider-specific webhook responses
- OCPP protocol messages

### 6.7 Status Naming

API status enum values use UPPER_SNAKE_CASE.

Examples:

- ACTIVE
- INACTIVE
- PENDING_APPROVAL
- PENDING_PAYMENT
- CHARGING
- COMPLETED
- FAILED
- CANCELLED

Database status values must follow the approved
database schema.

Explicit mapping must be used where database
and API enum representations differ.

### 6.8 Error Code Registry

All modules must use one centralized error registry.

Duplicate error codes with equivalent meanings
must be consolidated.

Canonical examples:

- INSUFFICIENT_BALANCE
- ALLOWANCE_EXCEEDED
- CONNECTOR_UNAVAILABLE
- CONNECTOR_ALREADY_IN_USE
- ATTENDANT_APPROVAL_REQUIRED
- PAYMENT_NOT_AUTHORIZED
- PERMISSION_DENIED
- IDEMPOTENCY_CONFLICT

### 6.9 OpenAPI Version

Proposed implementation version:

OpenAPI 3.1.0

OpenAPI 3.1 schemas must use JSON Schema-compatible
null types instead of the OpenAPI 3.0 nullable keyword.

Example:

type:
  - object
  - "null"

All schema examples must pass OpenAPI validation.

## 7. Charging Resource Integrity

### 7.1 Physical Connector

Only one active charging session is permitted
per physical connector.

### 7.2 EVSE

An EVSE must not serve multiple vehicles
simultaneously.

Multiple connectors belonging to the same EVSE
may represent alternative connector types.

They must not automatically be treated as
independent simultaneous charging resources.

### 7.3 Multi-Connector Charger

A charger may support multiple simultaneous
charging sessions when:

- Independent charging resources exist.
- Hardware supports simultaneous operation.
- Charger power capacity is sufficient.
- Station power limits are respected.
- No connector or EVSE conflict exists.

### 7.4 Resource Locking

Charging and Reservation services must coordinate
resource allocation through database transactions.

The system must prevent:

- Duplicate connector reservations.
- Duplicate active connector sessions.
- Conflicting EVSE sessions.
- Unauthorized reservation conversion.
- Concurrent charging starts exceeding capacity.

## 8. OCPP State Consistency

Connection status, charger operational status
and charging transaction status are separate.

### 8.1 Connection Status

- CONNECTED
- DISCONNECTED

### 8.2 Registration Status

- PENDING
- ACCEPTED
- REJECTED

### 8.3 Operational Availability

- AVAILABLE
- OCCUPIED
- RESERVED
- UNAVAILABLE
- FAULTED

### 8.4 Charging Session State

- PENDING_APPROVAL
- PENDING_PAYMENT
- STARTING
- PREPARING
- CHARGING
- SUSPENDED
- FINISHING
- COMPLETED
- INTERRUPTED
- FAILED
- CANCELLED

### 8.5 Protocol Mapping

OCPP 1.6J:

- StartTransaction confirms transaction creation.
- StopTransaction confirms transaction termination.
- StatusNotification provides connector status.

OCPP 2.0.1:

- TransactionEvent Started confirms transaction creation.
- TransactionEvent Updated provides transaction updates.
- TransactionEvent Ended confirms transaction termination.
- StatusNotification provides connector availability.
- Transaction chargingState and meter evidence provide
  charging activity information.

Transaction creation alone does not prove that
electrical energy transfer has started.

### 8.6 Offline Recovery

Loss of WebSocket connection does not necessarily
mean charging has stopped.

When a charger disconnects during charging:

- Preserve the active transaction.
- Mark live telemetry as stale.
- Block conflicting new sessions.
- Wait for transaction recovery or verified termination.
- Reconcile buffered events after reconnection.
- Do not finalize payment from connection loss alone.

## 9. Financial Integrity

### 9.1 Monetary Representation

Proposed baseline:

- Final payable amounts: integer MMK.
- Wallet balances: integer MMK.
- Tariff rates: exact decimal representation.
- Meter values: exact decimal representation.
- Intermediate calculations: decimal arithmetic.
- Floating-point arithmetic must not be used for
  authoritative financial calculations.

Final rounding policy requires approval.

### 9.2 Wallet Integrity

Wallet Total Balance =
Available Balance + Reserved Balance

Rules:

- Available balance cannot be negative.
- Reserved balance cannot be negative.
- Posted ledger entries are immutable.
- Corrections require reversal or adjustment entries.
- Financial operations must be atomic.

### 9.3 Fleet Payment Allocation

Supported payment modes:

- COMPANY_PAYS
- DRIVER_PAYS
- SPLIT_PAYMENT

Emergency self-payment is a session-level exception,
not a permanent fleet payment policy.

Maximum Company Contribution =
Minimum of available company wallet balance
and remaining driver allowance.

Split Payment requires driver approval.

### 9.4 Payment Authorization Strategy

Internal wallets support reservation, capture
and release through the Wallet Service.

External gateways must use their verified capabilities.

If a provider does not support pre-authorization:

- Use an approved prepaid payment workflow.
- Verify receipt of funds before charging.
- Record actual captured amount.
- Process excess payment through the approved
  refund workflow.

Do not assume KBZPay or MPU supports native
authorization, capture and void operations.

### 9.5 Charging Target Protection

Charging must operate within authorized funding.

The Charging Service must monitor:

- Authorized monetary amount.
- Estimated running cost.
- Energy target.
- Remaining authorized amount.
- Charger stop response delay.

A configurable safety margin must be considered
before the authorized limit is reached.

If additional authorization is required,
the system must obtain it before extending charging.

Unexpected excess consumption must be recorded
as an exception and must not create a negative wallet.

### 9.6 Cash Collection

Cash receipt and Finance reconciliation are
separate states.

Proposed states:

Collection:

- PENDING
- COLLECTED
- CANCELLED

Reconciliation:

- PENDING_REVIEW
- CONFIRMED
- DISCREPANCY

Cash collected by an authorized attendant must
enter the Finance Operator queue immediately.

No separate daily cash report is required.

### 9.7 Refund

- Refunds require manual approval.
- Finance Officer approves refund requests.
- Submitter cannot approve their own request.
- Refunds cannot exceed captured payment.
- Split-payment refunds must preserve payer allocation.
- Refund execution must be idempotent.

### 9.8 Partner Revenue Share

Partner revenue share is based on eligible gross
charging revenue before gateway fees.

The applicable agreement must be snapshotted
for each eligible session.

Wallet top-up is not charging revenue.

Refund adjustments must reference the original
revenue-share transaction.

## 10. Authorization Integrity

### 10.1 Root Administrator

Root Administrator has system-wide administrative
access subject to mandatory financial and security
integrity controls.

### 10.2 Delegated Administrator

Administrator permissions must be configurable.

An administrator may manage application resources
without receiving Finance permissions.

### 10.3 Operations

Operations may have:

- All-station scope.
- Assigned-station scope.

Operations must not receive financial reports,
wallet balances or revenue information without
an explicitly authorized Finance role.

### 10.4 Finance Operator

Responsibilities:

- Review cash collections.
- Process reconciliation records.
- Prepare refund requests.
- Prepare settlement records.
- Perform authorized financial operations.

### 10.5 Finance Officer

Responsibilities:

- Approve refunds.
- Approve authorized financial adjustments.
- Review settlement records.
- Approve financial transactions according
  to configured permissions.

### 10.6 Fleet Manager

Fleet Manager may access:

- Own fleet.
- Own fleet drivers.
- Own fleet vehicles.
- Own fleet wallet.
- Own fleet spending limits.
- Own fleet charging reports.

### 10.7 Site Attendant

Site Attendant may access assigned stations only.

No unrestricted financial reporting access.

### 10.8 Driver

Driver may access:

- Own account.
- Own authorized vehicles.
- Own personal wallet.
- Own charging sessions.
- Own reservations.
- Own receipts.
- Permitted fleet allowance information.

## 11. Authentication Baseline

Driver authentication uses a hybrid model.

Individual Driver:

- Phone number registration.
- SMS OTP verification.
- Password-based subsequent login.
- Secure refresh token.
- Trusted device management.

Fleet Driver:

- Created by authorized Fleet Manager or staff.
- Bulk import support.
- Account activation workflow.
- Secure login credentials.

Staff:

- Administrator-created account.
- Password-based authentication.
- Role and permission assignment.
- Resource scope assignment.

SMS OTP must not be required for every normal login.

OTP provider integration remains configurable.

Password policy, privileged-account MFA and
session revocation rules require security review.

## 12. Reservation Integrity

Reservations must:

- Validate driver and vehicle.
- Validate reservation time.
- Prevent overlapping resource allocation.
- Respect charger and EVSE capacity.
- Expire automatically after the configured
  no-show grace period.
- Release resources after expiration.
- Preserve historical reservation records.

Expired reservations must disappear from the
active reservation list.

Historical reservation records must remain
available for audit and troubleshooting.

## 13. Data Deletion Rules

Hard deletion may be supported for eligible
administrative master data.

Before hard deletion:

- Confirm user authorization.
- Require explicit confirmation.
- Check dependent records.
- Prevent deletion of referenced historical data.
- Record the deletion action.

The following records must not be hard-deleted
through ordinary administrative workflows:

- Posted financial ledger entries.
- Captured payments.
- Refund records.
- Charging transaction history.
- Partner settlement history.
- Financial audit records.
- Security audit records.

Referenced master data should be deactivated
instead of deleted.

## 14. Notification Baseline

Driver notifications:

- In-app notification center.
- English and Myanmar support.
- Read / unread status.
- Resource reference and deep link.

Operations:

- Dashboard alerts.
- Charger offline alerts.
- Fault alerts.
- Maintenance alerts.
- Meter reconciliation alerts.

SMS OTP is a security delivery mechanism,
not a general notification channel.

## 15. Security Baseline

Required controls:

- HTTPS and WSS.
- JWT authentication.
- Refresh token rotation.
- Password hashing with Argon2id.
- RBAC and resource scope enforcement.
- Rate limiting.
- Request validation.
- SQL parameterization.
- Secure file storage.
- Financial idempotency.
- Audit logging.
- Secret management.
- Environment isolation.
- Backup and recovery.
- Gateway callback verification.
- Charger authentication.

Production secrets must not be stored in Git.

Test and Live payment environments must be isolated.

Existing payment intents must retain their original
gateway environment even after configuration changes.

## 16. Backend Module Dependencies

Core Infrastructure
    |
    +-- Configuration
    +-- Database
    +-- Logging
    +-- Audit
    |
    v
Authentication / RBAC
    |
    v
Users / Staff
    |
    +-- Stations / Chargers / Tariffs
    |
    +-- Partners
    |
    +-- Fleets / Drivers / Vehicles
    |
    v
Wallets / Payments
    |
    v
Charging / Reservations
    |
    v
OCPP / CSMS
    |
    v
Attendant / Operations
    |
    v
Finance / Settlements
    |
    v
Reports / Notifications

This sequence represents implementation order.

Runtime dependencies must use service interfaces
and domain events where appropriate.

Circular service dependencies must be avoided.

## 17. Backend Implementation Sequence

### Stage 01 – Project Foundation

- Create DGCharge project.
- Initialize package management.
- Configure TypeScript.
- Configure environment variables.
- Configure application startup.
- Configure linting and formatting.
- Configure development scripts.
- Configure basic health endpoint.

### Stage 02 – Database Infrastructure

- Configure PostgreSQL 18.
- Configure PostGIS.
- Configure database connection.
- Configure migration execution.
- Configure transaction management.
- Prepare development seed data.
- Verify approved database schema.

### Stage 03 – Shared API Infrastructure

- Standard response handler.
- Global error handler.
- Request validation.
- Request ID middleware.
- Logging.
- Pagination.
- Audit service.
- OpenAPI infrastructure.

### Stage 04 – Authentication & RBAC

- Login.
- JWT.
- Refresh token.
- OTP abstraction.
- Password management.
- Trusted devices.
- Roles.
- Permissions.
- Resource scopes.
- Root Administrator initialization.

### Stage 05 – User & Staff Management

- Staff accounts.
- Administrator accounts.
- Role assignment.
- Permission assignment.
- Account status.
- Station assignment.
- Fleet assignment.

### Stage 06 – Station Infrastructure

- Stations.
- Partners.
- Chargers.
- EVSEs.
- Connectors.
- Tariffs.
- Operational status.
- Geographic search.

### Stage 07 – Fleet & Driver

- Fleets.
- Fleet Managers.
- Fleet Drivers.
- Individual Drivers.
- Vehicles.
- Vehicle assignments.
- Bulk import.
- Fleet spending limits.
- Fleet payment policies.

### Stage 08 – Wallet & Payment

- Personal wallets.
- Company wallets.
- Financial ledger.
- Wallet reservation.
- Payment capture.
- Payment release.
- Test payment gateway.
- Cash collection.
- Refund workflow.

### Stage 09 – Charging & Reservation

- Charging eligibility.
- Charging target.
- Cost estimation.
- Charging session lifecycle.
- Resource locking.
- Reservation lifecycle.
- Payment authorization integration.
- Session finalization.
- Receipt generation.

### Stage 10 – OCPP / CSMS

- WebSocket server.
- Charger authentication.
- OCPP 1.6J adapter.
- OCPP 2.0.1 adapter.
- Charger connection manager.
- Transaction processing.
- Meter values.
- Remote start / stop.
- Simulator integration.
- Reconnection handling.

### Stage 11 – Attendant & Operations

- Attendant dashboard APIs.
- Charging approval.
- Meter photo upload.
- Cash collection interface.
- Fault reports.
- Maintenance.
- Operations dashboard.

### Stage 12 – Finance

- Fleet wallet funding.
- Financial reconciliation.
- Refund approval.
- Revenue share.
- Partner settlements.
- Partner payouts.
- Financial audit.

### Stage 13 – Reports & Configuration

- Operational reports.
- Financial reports.
- Fleet reports.
- Notification center.
- Report export.
- System configuration.
- Health monitoring.

### Stage 14 – External Integration

- KBZPay merchant integration.
- MPU integration.
- SMS OTP provider.
- Real charger integration.
- Production storage.
- Production monitoring.

### Stage 15 – Testing & Release

- Unit tests.
- Integration tests.
- API contract tests.
- OCPP simulator tests.
- Financial concurrency tests.
- Security tests.
- Performance tests.
- Backup restore tests.
- User acceptance tests.

## 18. External Integration Dependencies

| Dependency | Development Strategy |
|---|---|
| KBZPay | Test gateway adapter |
| MPU | Mock adapter / capability verification |
| SMS OTP | Development OTP provider |
| OCPP 1.6J | Simulator |
| OCPP 2.0.1 | Simulator |
| File Storage | Private development storage |
| Production Database | Separate deployment |
| Production Domain | Configure during deployment |
| TLS Certificates | Configure during deployment |

External merchant credentials are not required
to begin core backend development.

They are required before enabling corresponding
production integrations.

## 19. Implementation Readiness Checklist

### Design Baseline

- [x] Application scope defined.
- [x] User role requirements defined.
- [x] API Design 01–12 drafted.
- [x] OCPP version requirements defined.
- [x] Wallet and payment requirements defined.
- [x] Fleet payment policies defined.
- [x] Emergency self-payment defined.
- [x] Partner revenue-sharing requirements defined.
- [x] Development simulator strategy defined.

### Implementation Verification

- [ ] Approved database schema loaded.
- [ ] API fields matched against database columns.
- [ ] Database constraints verified.
- [ ] Module dependency graph verified.
- [ ] Canonical endpoint registry generated.
- [ ] Permission registry generated.
- [ ] Error code registry generated.
- [ ] OpenAPI specification validated.
- [ ] Development environment initialized.
- [ ] Automated test environment initialized.

### Production Integration

- [ ] KBZPay merchant credentials verified.
- [ ] MPU integration capability verified.
- [ ] SMS OTP provider configured.
- [ ] Real charger compatibility verified.
- [ ] Security review completed.
- [ ] Production infrastructure configured.
- [ ] Backup and recovery tested.

## 20. Outstanding Decisions

The following items remain configurable or
require implementation-stage verification:

1. Reservation grace period.
2. Reservation advance booking limit.
3. Charging target safety margin.
4. Final MMK rounding policy.
5. Meter reconciliation tolerance.
6. Split payment allocation method.
7. Refund allocation policy.
8. Partner settlement adjustment policy.
9. Payment gateway timeout and retry policy.
10. OCPP timeout and retry policy.
11. OCPP log retention.
12. File upload limits.
13. SMS OTP provider.
14. Privileged-account MFA policy.
15. Production backup retention.
16. KBZPay merchant API capabilities.
17. MPU terminal integration capabilities.
18. Cash prepayment and excess-payment refund rules.

These items must not be silently treated as
approved production configuration.

## 21. Readiness Conclusion

API Design documentation is sufficiently developed
to begin project foundation implementation.

This does not constitute verification of the
actual database schema, running API implementation,
external integrations or production readiness.

Implementation may proceed incrementally with
automated verification at each stage.

---

## 22. Next Documentation Stage

Folder:

DGCharge/docs/05-backend-implementation/

Next Document:

DGCharge_Backend_Implementation_01_Project_Foundation.md

Next Stage:

Backend Implementation 01 – Project Foundation
