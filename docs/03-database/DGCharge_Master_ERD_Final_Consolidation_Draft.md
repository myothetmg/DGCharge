
# DGCharge Master ERD – Final Consolidation (Draft)

**Project:** DGCharge  
**Document:** Master ERD Consolidation  
**Status:** Draft for Design Review  
**Database:** PostgreSQL 18 + PostGIS  
**Backend:** Node.js  

> **Important:** This document is for database design and review only.
> It does not create SQL, migrations, or a database.
> DGCharge is a completely new independent project.
> Do not reuse, migrate, reset, or modify the existing ev-charging-backend database or codebase.

---

# 1. Purpose and Scope

This document consolidates the seven DGCharge database modules into one logical database architecture.

The objectives are:

1. Establish database table ownership.
2. Define relationships between all modules.
3. Identify cross-module foreign keys.
4. Define primary key and foreign key standards.
5. Prevent duplicate data ownership.
6. Establish data integrity and deletion policies.
7. Identify unresolved design decisions before SQL development.

The current draft inventory contains **153 tables**.

This is a preliminary planning count, not the final immutable SQL table count. The final count may change after detailed ERD review and consolidation.

# 2. Master Module Architecture

DGCharge consists of seven database modules.

| Module | Name | Draft Tables |
|---|---|---:|
| 01 | Core System & User Management | 19 |
| 02 | Station & Charger Management | 17 |
| 03 | Fleet & Driver Management | 15 |
| 04 | Wallet & Payment Management | 23 |
| 05 | Charging Session, Reservation & OCPP | 31 |
| 06 | Site Attendant, Operations & Maintenance | 19 |
| 07 | Reports, Notifications & System Configuration | 29 |
| | **Total** | **153** |

## 2.1 Module Dependency Diagram

```mermaid
flowchart TB
    M1["01 Core System<br/>19 Tables"]
    M2["02 Station & Charger<br/>17 Tables"]
    M3["03 Fleet & Driver<br/>15 Tables"]
    M4["04 Wallet & Payment<br/>23 Tables"]
    M5["05 Charging & OCPP<br/>31 Tables"]
    M6["06 Operations & Maintenance<br/>19 Tables"]
    M7["07 Reports & Configuration<br/>29 Tables"]

    M1 --> M2
    M1 --> M3
    M1 --> M4
    M1 --> M5
    M1 --> M6
    M1 --> M7

    M2 --> M5
    M2 --> M6
    M2 --> M7

    M3 --> M4
    M3 --> M5

    M4 --> M5
    M4 --> M6
    M4 --> M7

    M5 --> M6
    M5 --> M7

    M6 --> M7
```

Note: Arrows indicate logical dependencies. They do not necessarily mean that every pair of modules has a direct foreign key.

---

# 3. Module 01 – Core System & User Management

**Draft Table Count: 19**

| No. | Table Name | Purpose |
|---:|---|---|
| 1 | `users` | Central user accounts |
| 2 | `user_profiles` | General user profile |
| 3 | `user_preferences` | User language and preferences |
| 4 | `user_status_history` | Account status history |
| 5 | `roles` | System roles |
| 6 | `permissions` | Permission definitions |
| 7 | `role_permissions` | Role-to-permission mapping |
| 8 | `user_roles` | User-to-role mapping |
| 9 | `user_permission_overrides` | Individual allow/deny permissions |
| 10 | `user_station_assignments` | User station assignments |
| 11 | `user_fleet_assignments` | User fleet assignments |
| 12 | `user_sessions` | Authentication sessions |
| 13 | `user_devices` | Trusted devices |
| 14 | `device_credentials` | Device public credentials |
| 15 | `otp_verifications` | OTP verification records |
| 16 | `login_history` | Login history |
| 17 | `security_events` | Security event records |
| 18 | `password_reset_tokens` | Password reset verification |
| 19 | `audit_logs` | System audit records |

## 3.1 Core Rules

- All application users use the central `users` account model.
- A user may have multiple roles.
- Role permissions and individual permission overrides are separate.
- Finance separation cannot be bypassed through user permission overrides.
- Staff, Fleet Drivers, Individual Drivers, and Site Attendants use appropriate profiles and assignments.
- Private device keys and biometric information must remain on the user's device.
- OTP and password reset tokens must be hashed.
- Audit logs must be append-only for normal application users.

---

# 4. Module 02 – Station & Charger Management

**Draft Table Count: 17**

| No. | Table Name | Purpose |
|---:|---|---|
| 1 | `stations` | Charging station master |
| 2 | `station_addresses` | Station addresses |
| 3 | `station_photos` | Station photos |
| 4 | `station_operating_hours` | Operating schedules |
| 5 | `station_partners` | Station partner records |
| 6 | `station_ownership_history` | Ownership history |
| 7 | `chargers` | Physical charger records |
| 8 | `connectors` | Physical connector records |
| 9 | `evses` | OCPP 2.0.1 EVSE records |
| 10 | `evse_connector_mappings` | EVSE and connector mappings |
| 11 | `charger_status_history` | OCPP charger status history |
| 12 | `connector_status_history` | OCPP connector status history |
| 13 | `tariffs` | Tariff master |
| 14 | `station_tariffs` | Station default tariff |
| 15 | `connector_tariffs` | Connector tariff overrides |
| 16 | `station_revenue_share_agreements` | Partner revenue share agreements |
| 17 | `station_revenue_share_transactions` | Revenue share transactions |

## 4.1 Station Ownership

Supported ownership types:

- `dg_owned`
- `partner_owned`

Rules:

- DGCharge-owned stations do not require a partner owner.
- Partner-owned stations must reference a registered station partner.
- One partner may own multiple stations.
- Each station has only one partner owner at a time.
- Partner records and revenue share agreements are managed internally by DGCharge.
- No separate Station Partner Portal is included.

## 4.2 Station and Charger Management

- Root Admin or authorized Operations users manage station master records.
- Only authorized users can create or edit chargers.
- Operators can only access their assigned stations.
- OCPP status and manual operational status must remain separate.
- Manual maintenance or fault status must prevent charging even when OCPP reports Available.
- Station default tariff and optional connector override tariff are supported.
- Tariff is fixed MMK/kWh for the current design.
- No promotional pricing, coupons, or time-of-day tariffs.

## 4.3 Revenue Sharing

- Gross Revenue Sharing is used.
- Partner share is calculated before gateway fees and operating expenses.
- Gateway fees are recorded separately as financial expenses.
- Revenue share percentages may differ by partner and agreement.
- Agreement effective dates and historical versions must be retained.
- Historical revenue transactions must preserve the applicable percentage and amount snapshots.

---

# 5. Module 03 – Fleet & Driver Management

**Draft Table Count: 15**

| No. | Table Name | Purpose |
|---:|---|---|
| 1 | `fleets` | Fleet company records |
| 2 | `fleet_managers` | Fleet Manager relationships |
| 3 | `drivers` | Driver records |
| 4 | `driver_profiles` | Driver profile details |
| 5 | `fleet_driver_memberships` | Fleet driver memberships |
| 6 | `driver_closure_requests` | Account closure requests |
| 7 | `driver_reactivation_requests` | Account reactivation requests |
| 8 | `vehicles` | Vehicle master records |
| 9 | `vehicle_ownership_history` | Vehicle ownership history |
| 10 | `vehicle_driver_assignments` | Driver vehicle assignments |
| 11 | `vehicle_status_history` | Vehicle status history |
| 12 | `fleet_allowances` | Driver allowance configuration |
| 13 | `fleet_allowance_periods` | Allowance periods |
| 14 | `fleet_allowance_transactions` | Allowance transactions |
| 15 | `fleet_allowance_carryovers` | Allowance carryovers |

## 5.1 Fleet Rules

- Each Fleet has one active Fleet Manager at a time.
- Root Admin creates Fleet Manager accounts.
- Root Admin manages Fleet Manager replacement.
- A Fleet Manager can only manage their own Fleet.
- Fleet Drivers are created by their Fleet Manager through the Admin Panel.
- Excel bulk import is supported.
- Imported drivers do not receive imported passwords.
- Fleet Manager sets initial passwords; drivers must change them at first login.

## 5.2 Vehicle Rules

- Fleet vehicles are Fleet-Owned Only.
- Individual Drivers may register their own vehicles.
- Vehicle plate number is mandatory.
- Brand and model are optional.
- Vehicle plate number must be globally unique within DGCharge.
- One vehicle has exactly one owner: either a Fleet or an Individual Driver.
- Multiple historical driver assignments are allowed.
- Only one active driver assignment is allowed at a time.
- Vehicles with charging history must not be hard-deleted.

## 5.3 Fleet Allowance and Payment Policies

Supported policies:

- Company Pays
- Driver Pays
- Split Payment

Rules:

- Company contribution cannot exceed the lower of available Company Wallet balance and remaining Driver allowance.
- Split Payment requires Driver approval.
- Driver Personal Wallet contribution does not consume Company allowance.
- Allowance carryover or expiry is configured by Fleet Manager.

### Emergency Self-Payment

A Fleet may normally use Company Pays while allowing an individual Driver to pay personally for a specific emergency charging session.

Permitted personal payment methods:

- Driver Personal Wallet
- Personal KBZPay
- Cash through Site Attendant
- MPU where supported

This exception:

- Applies only to the individual charging session.
- Does not change the Fleet's standing Company Pays policy.
- Must record the actual payer and payment method.
- Must record Company and Driver contributions separately.
- Must record the emergency flag and reason/context.

---

# 6. Module 04 – Wallet & Payment Management

**Draft Table Count: 23**

| No. | Table Name | Purpose |
|---:|---|---|
| 1 | `wallets` | Wallet master |
| 2 | `wallet_accounts` | Wallet account buckets |
| 3 | `wallet_transactions` | Immutable wallet ledger |
| 4 | `wallet_holds` | Reserved wallet funds |
| 5 | `wallet_hold_transactions` | Hold, capture, release events |
| 6 | `wallet_adjustments` | Wallet adjustment requests |
| 7 | `wallet_topup_requests` | Wallet top-up requests |
| 8 | `wallet_topup_approvals` | Top-up approval records |
| 9 | `wallet_topup_receipts` | Top-up proof documents |
| 10 | `payments` | Payment master |
| 11 | `payment_methods` | Payment methods |
| 12 | `payment_gateway_transactions` | Gateway transaction records |
| 13 | `payment_gateway_webhooks` | Provider callback records |
| 14 | `mpu_terminal_transactions` | MPU terminal transactions |
| 15 | `cash_collections` | Cash collection batches |
| 16 | `cash_collection_records` | Individual cash collection records |
| 17 | `payment_reconciliations` | Payment reconciliation |
| 18 | `payment_status_history` | Payment status history |
| 19 | `refund_requests` | Refund requests |
| 20 | `refund_approvals` | Refund approval records |
| 21 | `refund_transactions` | Refund execution records |
| 22 | `refund_status_history` | Refund status history |
| 23 | `charging_payment_allocations` | Session payer allocations |

## 6.1 Wallet Architecture

Wallet types:

- Driver Personal Wallet
- Fleet Company Wallet

Rules:

- A wallet must have exactly one owner.
- A wallet cannot simultaneously belong to a Driver and a Fleet.
- Wallet ledger is the financial source of truth.
- Cached balances may be maintained for performance.
- Ledger and cached balance updates must be atomic.
- Available balance must never become negative.
- Wallet transactions must not be hard-deleted.

## 6.2 Payment Methods

Current payment methods:

- Wallet
- KBZPay
- Bank Transfer
- Cash
- MPU where supported

KBZPay:

- Test mode during development.
- Live mode when real payment processing begins.
- Payment success must be verified through provider callbacks.
- Client-side payment assertions are not sufficient.
- Duplicate callbacks must be handled idempotently.

MPU:

- Terminal/API integration capability must be verified before implementation.

Cash:

- Site Attendant collections appear in the Finance Operator collection queue.
- Finance Operator verifies collection records.

## 6.3 Wallet Holds

Before charging:

1. Calculate the required prepayment.
2. Hold the relevant amount in the payer wallet(s).
3. Start charging only after required payment and approval checks.
4. Capture actual charging cost.
5. Release unused funds to the original payer(s).

Hold, capture, and release operations must be atomic and idempotent.

## 6.4 Refund Rules

- Refunds are manual, not automatic.
- Operations or Finance may submit refund requests.
- Finance Officer alone approves refunds.
- Submitter cannot approve their own request.
- Partial refunds are allowed.
- Cumulative refunds cannot exceed the original payment amount.
- Failed charging start may create a refund request; it does not automatically issue a refund.

## 6.5 Partner Settlement and Payout

The following finance entities are proposed but not included in the current 23-table inventory:

- `partner_settlement_periods`
- `partner_settlement_items`
- `partner_payouts`
- `partner_payout_adjustments`

Recommended ownership is Module 04 – Wallet & Payment Management.

This must be confirmed before final SQL schema preparation.

---

# 7. Module 05 – Charging Session, Reservation & OCPP

**Draft Table Count: 31**

| No. | Table Name | Purpose |
|---:|---|---|
| 1 | `charging_sessions` | Charging session master |
| 2 | `charging_session_status_history` | Session status history |
| 3 | `charging_session_tariffs` | Session tariff snapshots |
| 4 | `charging_session_payments` | Session payment summary |
| 5 | `charging_meter_values` | Normalized session meter values |
| 6 | `charging_session_events` | Session events |
| 7 | `charging_session_receipts` | Driver receipts |
| 8 | `reservations` | Connector reservations |
| 9 | `reservation_status_history` | Reservation status history |
| 10 | `ocpp_chargers` | CSMS charger profiles |
| 11 | `ocpp_connections` | Charger WebSocket connections |
| 12 | `ocpp_messages` | OCPP messages |
| 13 | `ocpp_command_queue` | Outbound OCPP command queue |
| 14 | `ocpp_command_results` | OCPP command results |
| 15 | `ocpp_protocol_versions` | Protocol versions |
| 16 | `ocpp_fault_events` | OCPP fault events |
| 17 | `ocpp16_transactions` | OCPP 1.6J transactions |
| 18 | `ocpp16_meter_values` | OCPP 1.6J meter values |
| 19 | `ocpp16_status_notifications` | OCPP 1.6J status notifications |
| 20 | `ocpp16_boot_notifications` | OCPP 1.6J boot notifications |
| 21 | `ocpp16_heartbeats` | OCPP 1.6J heartbeat records |
| 22 | `ocpp16_authorization_events` | OCPP 1.6J authorization events |
| 23 | `ocpp201_transactions` | OCPP 2.0.1 transactions |
| 24 | `ocpp201_transaction_events` | OCPP 2.0.1 transaction events |
| 25 | `ocpp201_meter_values` | OCPP 2.0.1 meter values |
| 26 | `ocpp201_status_notifications` | OCPP 2.0.1 status notifications |
| 27 | `ocpp201_notify_events` | OCPP 2.0.1 NotifyEvent records |
| 28 | `ocpp201_device_models` | OCPP 2.0.1 device models |
| 29 | `ocpp201_variables` | OCPP 2.0.1 variables |
| 30 | `ocpp201_variable_attributes` | OCPP 2.0.1 variable attributes |
| 31 | `ocpp201_security_events` | OCPP 2.0.1 security events |

## 7.1 Charging Session Status

Supported states:

- Preparing
- Charging
- Suspended
- Finishing
- Completed
- Interrupted
- Failed

## 7.2 Charging Start Requirements

Charging must not start until all required checks pass:

1. Payment is successful or required funds are secured.
2. Site Attendant approval is recorded.
3. Connector is available.
4. Charger capacity is sufficient.
5. OCPP start confirmation is received.

## 7.3 Charging Targets

Supported target types:

- Amount Based – e.g. MMK 20,000
- Energy Based – e.g. 20 kWh

The system calculates expected cost using the current tariff.

The session tariff must be snapshotted so that tariff changes do not rewrite historical charging costs.

## 7.4 Charging Stop and Settlement

- Driver may stop charging from the Mobile App.
- Site Attendant may stop charging.
- OCPP RemoteStopTransaction or RequestStopTransaction is used according to protocol.
- Final meter values and actual charging cost are reconciled.
- Unused prepaid funds are released to the original payer(s).
- One receipt is issued per Driver/Session.
- No separate Company receipt is required.
- Receipts are available in the application and as PDF downloads.
- Email receipt delivery is not required.

## 7.5 Reservation Rules

- No maximum advance booking window is currently required.
- No grace period is currently required.
- If the Driver has not arrived by reservation arrival time, the reservation expires and the connector is released.
- No no-show fee is charged.
- Reservation history is retained.
- One reservation may create at most one charging session.

## 7.6 OCPP Architecture

Supported protocols from initial design:

- OCPP 1.6J
- OCPP 2.0.1

Architecture:

- Separate protocol adapters.
- Common CSMS core.
- WebSocket communication.
- OCPP simulator for development and testing.
- Real charger integration later when hardware is ready.

OCPP 1.6J functional coverage:

- BootNotification
- Heartbeat
- Authorize
- StatusNotification
- StartTransaction
- StopTransaction
- MeterValues
- RemoteStartTransaction
- RemoteStopTransaction

OCPP 2.0.1 functional coverage:

- BootNotification
- Heartbeat
- Authorize
- StatusNotification
- TransactionEvent
- MeterValues
- RequestStartTransaction
- RequestStopTransaction
- NotifyEvent
- Device Model and Variable operations
- Security events

## 7.7 Charging Concurrency

- Only one active session per physical connector.
- A charger with multiple connectors may run multiple sessions.
- Total concurrent power must not exceed charger capacity.
- Dynamic power sharing may be used if supported by the charger.
- Database partial unique indexes and service-level locking are required.

---

# 8. Module 06 – Site Attendant, Operations & Maintenance

**Draft Table Count: 19**

| No. | Table Name | Purpose |
|---:|---|---|
| 1 | `site_attendants` | Site Attendant records |
| 2 | `attendant_station_assignments` | Attendant station assignments |
| 3 | `attendant_approval_logs` | Charging approval records |
| 4 | `attendant_session_actions` | Attendant session actions |
| 5 | `attendant_meter_readings` | Physical meter readings |
| 6 | `attendant_meter_photos` | Meter evidence photos |
| 7 | `operational_alerts` | Operational alerts |
| 8 | `alert_status_history` | Alert status history |
| 9 | `station_operational_status` | Station operational summary |
| 10 | `charger_manual_status` | Manual charger status/override |
| 11 | `fault_reports` | Fault investigation records |
| 12 | `fault_report_photos` | Fault evidence photos |
| 13 | `maintenance_tasks` | Maintenance tasks |
| 14 | `maintenance_task_history` | Maintenance task history |
| 15 | `maintenance_work_logs` | Maintenance work logs |
| 16 | `maintenance_spare_parts` | Spare part master |
| 17 | `maintenance_task_spare_parts` | Task spare part usage |
| 18 | `maintenance_service_providers` | External service providers |
| 19 | `maintenance_verifications` | Maintenance verification |

## 8.1 Site Attendant Rules

- One station may have multiple Site Attendants.
- One Site Attendant may be assigned to multiple stations.
- Admin assigns stations.
- Attendant selects an active station from assigned stations.
- No shift scheduling, shift handover, or technician login is required in the current design.
- Attendant approval is mandatory for every charging start.
- Attendant checks Driver account and vehicle plate.
- NRC verification and Start Code are not required.

## 8.2 Meter Evidence

- Physical meter photo before charging.
- Physical meter photo after charging.
- Record station, charger, connector, session, meter value, and timestamp.
- Compare manual readings with OCPP meter values.
- Preserve evidence for operational review.

## 8.3 Operations and Maintenance

- Operations manages faults and maintenance.
- External technicians/service providers are handled as ad-hoc providers.
- No separate technician login or permanent technician assignment is required.
- OCPP charger/connector status history remains owned by Module 02.
- Manual maintenance override remains owned by Module 06.
- Operations verification is required before returning equipment to service.

## 8.4 Operational Alerts

- Alerts are displayed on the Operations Dashboard.
- No email or push notification is required for Operations alerts in the current design.
- Assigned-station Operators see and resolve alerts for assigned stations.
- All-station Operators can access all stations.
- Root Admin has system-wide access.
- Alert resolution must record actor, timestamp, and resolution notes.

---

# 9. Module 07 – Reports, Notifications & System Configuration

**Draft Table Count: 29**

| No. | Table Name | Purpose |
|---:|---|---|
| 1 | `report_definitions` | Report definitions |
| 2 | `report_jobs` | Report generation jobs |
| 3 | `report_exports` | Generated report files |
| 4 | `dashboard_metrics` | Dashboard metric definitions or cache (to finalize) |
| 5 | `station_performance_daily` | Daily station performance |
| 6 | `charger_utilization_daily` | Daily charger utilization |
| 7 | `energy_consumption_daily` | Daily energy consumption |
| 8 | `revenue_summary_daily` | Daily revenue summary |
| 9 | `notification_types` | Notification types |
| 10 | `notification_templates` | Notification templates |
| 11 | `notifications` | User notifications |
| 12 | `notification_reads` | Notification read status |
| 13 | `system_announcements` | System announcements |
| 14 | `notification_preferences` | Notification preferences |
| 15 | `system_settings` | General system settings |
| 16 | `language_settings` | Language settings |
| 17 | `payment_gateway_configs` | Payment gateway configuration |
| 18 | `payment_method_configs` | Payment method configuration |
| 19 | `ocpp_system_configs` | OCPP system configuration |
| 20 | `security_settings` | Security settings |
| 21 | `notification_settings` | Notification system settings |
| 22 | `maintenance_mode_settings` | Maintenance mode settings |
| 23 | `system_log_settings` | Log settings |
| 24 | `application_logs` | Application logs |
| 25 | `api_logs` | API logs |
| 26 | `ocpp_system_logs` | OCPP diagnostic logs |
| 27 | `payment_gateway_logs` | Payment gateway technical logs |
| 28 | `database_health_logs` | Database health logs |
| 29 | `system_health_checks` | System health checks |

## 9.1 General Configuration

- Application name: DGCharge
- Default language: English
- Available languages: English and Myanmar
- Default currency: MMK
- Default timezone: Asia/Yangon
- Character encoding: UTF-8
- Configurable company information and logo.
- Configurable maintenance mode.

## 9.2 Notifications

- Driver notifications are in-app only.
- No Driver push notification or SMS is required in the current design.
- Operations alerts appear on the Operations Dashboard.
- Notifications support read/unread status.
- English and Myanmar templates are supported.
- Notification retention target: 180 days.

## 9.3 Security Configuration

- Password minimum 8 characters.
- Uppercase, lowercase, number, and special character required.
- No forced password expiry.
- Five failed login attempts trigger a 15-minute lockout.
- OTP lifetime: 10 minutes.
- Access token lifetime: 15 minutes.
- Refresh token lifetime: 30 days with rotation and reuse detection.
- Driver trusted devices: maximum 3.
- Driver active login session: one at a time.

## 9.4 Logging and Monitoring

Monitor:

- Application Errors
- API
- OCPP
- Payment Gateway
- Authentication
- Security
- Database
- Audit

Never write secrets, passwords, access tokens, private keys, or sensitive payment credentials into logs.

---

# 10. Master Logical Relationship Diagram

The following diagram shows the principal relationships across all modules.

```mermaid
flowchart LR
    U["users"] --> UP["user_profiles"]
    U --> UR["user_roles"]
    R["roles"] --> UR
    R --> RP["role_permissions"]
    P["permissions"] --> RP

    S["stations"] --> C["chargers"]
    C --> CN["connectors"]
    C --> E["evses"]
    E --> ECM["evse_connector_mappings"]
    CN --> ECM

    S --> ST["station_tariffs"]
    T["tariffs"] --> ST
    S --> RSA["station_revenue_share_agreements"]
    RSA --> RST["station_revenue_share_transactions"]

    F["fleets"] --> FDM["fleet_driver_memberships"]
    D["drivers"] --> FDM
    V["vehicles"] --> VDA["vehicle_driver_assignments"]
    D --> VDA
    F --> FA["fleet_allowances"]

    D --> W["wallets"]
    F --> W
    W --> WA["wallet_accounts"]
    WA --> WT["wallet_transactions"]
    W --> WH["wallet_holds"]

    PAY["payments"] --> REF["refund_requests"]
    PAY --> PGA["payment_gateway_transactions"]
    PAY --> CPA["charging_payment_allocations"]

    S --> CS["charging_sessions"]
    C --> CS
    CN --> CS
    D --> CS
    V --> CS

    CS --> MV["charging_meter_values"]
    CS --> REC["charging_session_receipts"]
    RES["reservations"] --> CS
    CS --> CPA
    CS --> RST

    U --> ASA["attendant_station_assignments"]
    S --> ASA
    CS --> AAL["attendant_approval_logs"]

    FR["fault_reports"] --> MT["maintenance_tasks"]
    MT --> MWL["maintenance_work_logs"]

    CS --> RD["reports and daily aggregates"]
    U --> NOTI["notifications"]
    NT["notification_types"] --> NOTI
```

This is a logical diagram. The final physical ERD must show exact FK columns, nullability, unique constraints, and ON DELETE / ON UPDATE behavior.

---

# 11. Cross-Module Foreign Key Summary

| Parent Entity | Child Entity | Relationship | Child Owner |
|---|---|---|---|
| `users` | `user_profiles` | 1:1 | Module 01 |
| `users` | `user_roles` | 1:M | Module 01 |
| `roles` | `role_permissions` | 1:M | Module 01 |
| `stations` | `chargers` | 1:M | Module 02 |
| `chargers` | `connectors` | 1:M | Module 02 |
| `chargers` | `evses` | 1:M | Module 02 |
| `stations` | `charging_sessions` | 1:M | Module 05 |
| `connectors` | `charging_sessions` | 1:M over history; one active | Module 05 |
| `drivers` | `charging_sessions` | 1:M | Module 05 |
| `vehicles` | `charging_sessions` | 1:M | Module 05 |
| `fleets` | `fleet_driver_memberships` | 1:M over time | Module 03 |
| `drivers` | `fleet_driver_memberships` | 1:M over time | Module 03 |
| `wallets` | `wallet_accounts` | 1:M | Module 04 |
| `wallet_accounts` | `wallet_transactions` | 1:M | Module 04 |
| `payments` | `charging_payment_allocations` | 1:M | Module 04 |
| `charging_sessions` | `charging_payment_allocations` | 1:M | Module 04 |
| `charging_sessions` | `charging_session_receipts` | 1:0..1 | Module 05 |
| `charging_sessions` | `charging_meter_values` | 1:M | Module 05 |
| `charging_sessions` | `attendant_approval_logs` | 1:M | Module 06 |
| `stations` | `attendant_station_assignments` | 1:M | Module 06 |
| `fault_reports` | `maintenance_tasks` | 1:M or optional; finalize | Module 06 |
| `charging_sessions` | `station_revenue_share_transactions` | Cardinality to finalize | Module 02 |

---

# 12. Primary Key and Foreign Key Standards

## 12.1 Primary Key

All main entity tables should use:

- Primary key column: `id`
- Data type: UUID

## 12.2 Common Audit Columns

Where appropriate:

- `created_at`
- `updated_at`
- `created_by`
- `updated_by`

Not every table needs all four columns. Append-only event and transaction tables may use only creation/event timestamps and actor references.

## 12.3 Business Identifiers

Use separate unique business identifiers where appropriate:

- `user_code`
- `station_code`
- `charger_code`
- `fleet_code`
- `vehicle_plate_number`
- `session_reference`
- `payment_reference`
- `receipt_number`

UUID primary keys and business identifiers serve different purposes.

## 12.4 Foreign Key Rules

- Use explicit foreign keys wherever entities have a direct relationship.
- Add indexes to frequently queried FK columns.
- Use RESTRICT for important historical relationships.
- Use CASCADE only for dependent records where deletion is genuinely safe.
- Use SET NULL only where the relationship is optional and historical records remain meaningful without the reference.
- Avoid unchecked polymorphic foreign keys.
- Use database constraints and application-level validation together.

---

# 13. Critical Data Integrity Rules

## 13.1 User and Role Integrity

- A user may have multiple roles.
- Role permissions are many-to-many through `role_permissions`.
- User-specific overrides must not bypass Finance separation.
- Avoid duplicate login identities for the same person.

## 13.2 Station and Charger Integrity

- One station has many chargers.
- One charger has many connectors.
- EVSE and connector mapping is explicit for OCPP 2.0.1.
- OCPP status and manual status remain separate.
- Only authorized users manage station and charger master data.
- Operators see only assigned stations unless explicitly assigned all-station access.

## 13.3 Vehicle Integrity

A vehicle must have exactly one owner:

- Fleet-owned: `fleet_id` populated, `driver_id` null.
- Individual-owned: `driver_id` populated, `fleet_id` null.

A database CHECK constraint or an equivalent robust integrity mechanism must enforce this exclusive ownership rule.

Only one active driver assignment is allowed per vehicle at a time.

## 13.4 Wallet Integrity

A wallet must have exactly one owner:

- Driver owner, or
- Fleet owner.

Never both.

Wallet balances must be protected using atomic transactions and row-level locking.

The ledger remains the financial source of truth.

## 13.5 Charging Integrity

- Only one active charging session per physical connector.
- Multiple connectors on one charger may operate concurrently within charger capacity.
- Capacity checks must be concurrency-safe.
- Session tariff values must be snapshotted.
- Session payment allocations must preserve actual payer and payment method.
- Unused prepaid funds must return to their original payer(s).

## 13.6 Reservation Integrity

One reservation may create at most one charging session.

Use one canonical FK direction. Do not create two unnecessary reciprocal foreign keys.

## 13.7 Financial Integrity

- Wallet ledger transactions are immutable.
- Payment and refund records are retained.
- Duplicate payment callbacks are prevented through idempotency.
- Cumulative refunds cannot exceed the original payment amount.
- Finance approval and submission roles remain separated.
- Company and Driver contributions remain separately identifiable.

---

# 14. Duplicate Table Ownership Review

The following pairs have different responsibilities and must remain conceptually separate.

| Table A | Table B | Difference |
|---|---|---|
| `charging_session_payments` | `charging_payment_allocations` | Session payment summary vs detailed payer allocations |
| `charger_status_history` | `charger_manual_status` | OCPP status history vs Operations manual override |
| `operational_alerts` | `fault_reports` | Operational alert vs fault investigation |
| `payment_gateway_transactions` | `payment_gateway_logs` | Financial transaction vs technical log |
| `ocpp_messages` | `ocpp_system_logs` | Raw protocol messages vs diagnostic logs |
| `revenue_summary_daily` | `wallet_transactions` | Reporting aggregate vs financial ledger |
| `attendant_meter_readings` | OCPP meter values | Physical observation vs charger-reported meter data |

The final physical schema must make these responsibilities explicit and avoid storing identical information without a clear business or audit purpose.

---

# 15. Delete and Data Retention Policy

| Data Type | Policy |
|---|---|
| Users with history | Deactivate; no hard delete |
| Stations with charging history | Restrict hard delete |
| Chargers with charging history | Restrict hard delete |
| Vehicles with charging history | Preserve history; controlled transfer/removal |
| Wallet transactions | Immutable; no hard delete |
| Payments and refunds | Immutable historical records |
| Charging sessions | Preserve historical records |
| Receipts | Preserve historical records |
| Audit/security records | Append-only or tightly controlled retention |
| Notifications | 180-day retention target |
| OCPP technical logs | Configurable retention and archiving |
| API/application logs | Configurable retention and archiving |
| Temporary report exports | Expiry and cleanup policy |

---

# 16. Unresolved Design Decisions

The following decisions must be finalized before SQL schema preparation.

## 16.1 Partner Settlement and Payout Ownership

Module 02 owns:

- Revenue share agreements.
- Revenue share transaction records.

The following proposed entities are not included in the current Module 04 inventory:

- `partner_settlement_periods`
- `partner_settlement_items`
- `partner_payouts`
- `partner_payout_adjustments`

Recommended owner: Module 04 – Wallet & Payment Management.

**Status:** Pending final approval and table inventory update.

## 16.2 Manual Charger Status

Current draft table:

- `charger_manual_status`

Decision required:

- Store only current manual override state and add a separate history table; or
- Make this table append-only history and derive current state.

Do not mix current state and history responsibilities.

## 16.3 Dashboard Metrics

Current draft table:

- `dashboard_metrics`

Decision required:

- Metric definition/configuration only;
- Cached metric values; or
- Remove if daily aggregate tables already meet requirements.

## 16.4 Meter Data

Keep separate:

- OCPP-reported meter values.
- Attendant-observed physical meter readings.
- Meter evidence photos.

Define reconciliation fields and avoid unnecessary duplicate storage.

## 16.5 Reservation and Session Relationship

Choose one canonical FK direction.

Enforce one reservation to at most one charging session.

## 16.6 Charging Payment Summary

Define the exact purpose of `charging_session_payments`.

Detailed payer-level allocations remain owned by Module 04:

- `charging_payment_allocations`

## 16.7 Revenue Share Transaction Cardinality

Confirm whether one charging session creates:

- One aggregate revenue-share transaction per station/partner; or
- Multiple revenue-share line items.

## 16.8 Split Payment Actual Cost Allocation

Recommendation only:

Actual charging cost could be allocated according to the original prepayment ratio.

**Status:** Not confirmed.

## 16.9 Partner Refund Adjustment

Recommendation only:

Partner share corrections could be recorded as adjustments in the next settlement period.

**Status:** Not confirmed.

## 16.10 OCPP Start Timeout

Recommendation only:

OCPP start timeout could be configurable, followed by charger status recheck before final failure handling.

**Status:** Not confirmed.

## 16.11 Backup and Recovery Objectives

Define:

- Recovery Point Objective (RPO).
- Recovery Time Objective (RTO).
- Backup retention period.
- Restore test frequency.
- Backup storage and encryption requirements.

**Status:** To be finalized in deployment and operations documentation.

---

# 17. Master ERD Validation Status

The following four preliminary design reviews have passed with refinements.

| Stage | Validation | Result |
|---|---|---|
| 1 | Table Ownership & Duplicate Check | Passed with Refinements |
| 2 | PK, FK & Relationship Validation | Passed with Refinements |
| 3 | Business Logic & Workflow Validation | Passed with Refinements |
| 4 | Security, Performance & Data Integrity | Passed with Refinements |

**Important:** These are design-level reviews only.

The following tests have not yet been performed:

- SQL migration testing.
- Database constraint testing.
- Integration testing.
- Automated business rule testing.
- Load and concurrency testing.
- Penetration testing.
- Backup restoration testing.

---

# 18. Next Steps

The proposed sequence is:

1. Review this Master ERD draft.
2. Resolve all outstanding decisions in Section 16.
3. Prepare individual ERD documents for Modules 01–07.
4. Consolidate the final physical ERD.
5. Confirm the final table inventory and count.
6. Prepare SQL schema modules.
7. Prepare seed data.
8. Prepare `full_database.sql`.
9. Review all SQL and database documentation.
10. Obtain explicit approval.
11. Only then create the new DGCharge database.

No existing database will be deleted, reset, or modified.

---

**Document Status:** Draft for Final Design Review  
**Project:** DGCharge  
**Database:** PostgreSQL 18 + PostGIS  
**Implementation Status:** Not Started  
**Database Creation Status:** Not Approved Yet
