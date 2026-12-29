
# DGCharge – Master ERD Documentation
## Modules 01–07

**Project:** DGCharge  
**Database:** PostgreSQL 18 + PostGIS  
**Backend:** Node.js  
**OCPP:** 1.6J and 2.0.1  
**Status:** Draft for Final Design Review

> This is a database design document only.
> No SQL migration or database creation is authorized by this document.
> DGCharge is a completely new independent project.
> Do not reuse the old ev-charging-backend codebase or database.

---

# 1. MASTER DATABASE OVERVIEW

| Module | Module Name | Tables |
|---|---|---:|
| 01 | Core System & User Management | 19 |
| 02 | Station & Charger Management | 17 |
| 03 | Fleet & Driver Management | 15 |
| 04 | Wallet & Payment Management | 23 |
| 05 | Charging Session, Reservation & OCPP | 31 |
| 06 | Site Attendant, Operations & Maintenance | 19 |
| 07 | Reports, Notifications & System Configuration | 29 |
| | TOTAL | 153 |

# 2. MODULE 01 – CORE SYSTEM & USER MANAGEMENT

## 2.1 Tables

1. users
2. user_profiles
3. user_preferences
4. user_status_history
5. roles
6. permissions
7. role_permissions
8. user_roles
9. user_permission_overrides
10. user_station_assignments
11. user_fleet_assignments
12. user_sessions
13. user_devices
14. device_credentials
15. otp_verifications
16. login_history
17. security_events
18. password_reset_tokens
19. audit_logs

## 2.2 ERD

```mermaid
erDiagram
    USERS ||--o| USER_PROFILES : has
    USERS ||--o| USER_PREFERENCES : configures
    USERS ||--o{ USER_STATUS_HISTORY : tracks

    USERS ||--o{ USER_ROLES : assigned
    ROLES ||--o{ USER_ROLES : contains

    ROLES ||--o{ ROLE_PERMISSIONS : grants
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : included

    USERS ||--o{ USER_PERMISSION_OVERRIDES : overrides

    USERS ||--o{ USER_STATION_ASSIGNMENTS : assigned
    USERS ||--o{ USER_FLEET_ASSIGNMENTS : assigned

    USERS ||--o{ USER_SESSIONS : creates
    USERS ||--o{ USER_DEVICES : registers
    USER_DEVICES ||--o{ DEVICE_CREDENTIALS : authenticates

    USERS ||--o{ OTP_VERIFICATIONS : verifies
    USERS ||--o{ LOGIN_HISTORY : logs
    USERS ||--o{ SECURITY_EVENTS : generates
    USERS ||--o{ PASSWORD_RESET_TOKENS : requests
    USERS ||--o{ AUDIT_LOGS : performs
```

## 2.3 Important Fields

### users
- id UUID PK
- email VARCHAR UNIQUE
- phone VARCHAR UNIQUE nullable
- password_hash TEXT
- display_name VARCHAR
- status VARCHAR
- created_at TIMESTAMPTZ
- updated_at TIMESTAMPTZ

### user_profiles
- id UUID PK
- user_id UUID FK UNIQUE
- first_name VARCHAR
- last_name VARCHAR
- profile_photo_url TEXT
- created_at TIMESTAMPTZ

### user_preferences
- id UUID PK
- user_id UUID FK UNIQUE
- language_code VARCHAR
- timezone VARCHAR
- notification_preferences JSONB

### roles
- id UUID PK
- role_code VARCHAR UNIQUE
- role_name VARCHAR
- description TEXT

### permissions
- id UUID PK
- permission_code VARCHAR UNIQUE
- permission_name VARCHAR
- module_code VARCHAR

### role_permissions
- id UUID PK
- role_id UUID FK
- permission_id UUID FK
- UNIQUE(role_id, permission_id)

### user_roles
- id UUID PK
- user_id UUID FK
- role_id UUID FK
- assigned_by UUID FK users
- assigned_at TIMESTAMPTZ

### user_permission_overrides
- id UUID PK
- user_id UUID FK
- permission_id UUID FK
- effect VARCHAR
- reason TEXT
- created_by UUID FK users

### user_station_assignments
- id UUID PK
- user_id UUID FK
- station_id UUID FK stations
- assigned_by UUID FK users
- assigned_at TIMESTAMPTZ
- ended_at TIMESTAMPTZ

### user_fleet_assignments
- id UUID PK
- user_id UUID FK
- fleet_id UUID FK fleets
- assigned_by UUID FK users
- assigned_at TIMESTAMPTZ
- ended_at TIMESTAMPTZ

### user_sessions
- id UUID PK
- user_id UUID FK
- refresh_token_hash TEXT
- device_id UUID FK
- expires_at TIMESTAMPTZ
- revoked_at TIMESTAMPTZ

### user_devices
- id UUID PK
- user_id UUID FK
- device_identifier VARCHAR
- device_name VARCHAR
- trusted_status VARCHAR
- last_used_at TIMESTAMPTZ

### device_credentials
- id UUID PK
- device_id UUID FK
- public_key TEXT
- credential_type VARCHAR
- status VARCHAR

### otp_verifications
- id UUID PK
- user_id UUID FK
- otp_hash TEXT
- purpose VARCHAR
- expires_at TIMESTAMPTZ
- verified_at TIMESTAMPTZ

### login_history
- id UUID PK
- user_id UUID FK nullable
- login_result VARCHAR
- ip_address INET
- user_agent TEXT
- created_at TIMESTAMPTZ

### security_events
- id UUID PK
- user_id UUID FK nullable
- event_type VARCHAR
- severity VARCHAR
- event_data JSONB
- created_at TIMESTAMPTZ

### password_reset_tokens
- id UUID PK
- user_id UUID FK
- token_hash TEXT
- expires_at TIMESTAMPTZ
- used_at TIMESTAMPTZ

### audit_logs
- id UUID PK
- user_id UUID FK nullable
- action VARCHAR
- entity_type VARCHAR
- entity_id UUID
- old_values JSONB
- new_values JSONB
- created_at TIMESTAMPTZ

## 2.4 Rules

- One user may have multiple roles.
- Permissions are assigned through roles.
- User-specific permission overrides are allowed only within security policy.
- Finance separation cannot be bypassed by permission overrides.
- Staff and Drivers use central user accounts.
- OTP and reset tokens are stored as hashes.
- Refresh tokens must rotate.
- Audit logs are append-only for normal application users.

---

# 3. MODULE 02 – STATION & CHARGER MANAGEMENT

## 3.1 Tables

1. stations
2. station_addresses
3. station_photos
4. station_operating_hours
5. station_partners
6. station_ownership_history
7. chargers
8. connectors
9. evses
10. evse_connector_mappings
11. charger_status_history
12. connector_status_history
13. tariffs
14. station_tariffs
15. connector_tariffs
16. station_revenue_share_agreements
17. station_revenue_share_transactions

## 3.2 ERD

```mermaid
erDiagram
    STATION_PARTNERS ||--o{ STATIONS : owns
    STATIONS ||--o{ STATION_ADDRESSES : has
    STATIONS ||--o{ STATION_PHOTOS : has
    STATIONS ||--o{ STATION_OPERATING_HOURS : defines
    STATIONS ||--o{ STATION_OWNERSHIP_HISTORY : tracks
    STATIONS ||--o{ CHARGERS : contains

    CHARGERS ||--o{ CONNECTORS : has
    CHARGERS ||--o{ EVSES : has
    EVSES ||--o{ EVSE_CONNECTOR_MAPPINGS : maps
    CONNECTORS ||--o{ EVSE_CONNECTOR_MAPPINGS : maps

    CHARGERS ||--o{ CHARGER_STATUS_HISTORY : tracks
    CONNECTORS ||--o{ CONNECTOR_STATUS_HISTORY : tracks

    STATIONS ||--o{ STATION_TARIFFS : assigned
    TARIFFS ||--o{ STATION_TARIFFS : used

    CONNECTORS ||--o{ CONNECTOR_TARIFFS : overrides
    TARIFFS ||--o{ CONNECTOR_TARIFFS : used

    STATIONS ||--o{ STATION_REVENUE_SHARE_AGREEMENTS : governed
    STATION_REVENUE_SHARE_AGREEMENTS ||--o{ STATION_REVENUE_SHARE_TRANSACTIONS : generates
```

## 3.3 Important Fields

### stations
- id UUID PK
- station_code VARCHAR UNIQUE
- station_name VARCHAR
- ownership_type VARCHAR
- partner_id UUID FK nullable
- latitude DECIMAL
- longitude DECIMAL
- location GEOGRAPHY(POINT,4326)
- status VARCHAR
- created_at TIMESTAMPTZ

### station_partners
- id UUID PK
- partner_code VARCHAR UNIQUE
- partner_name VARCHAR
- contact_person VARCHAR
- phone VARCHAR
- email VARCHAR
- status VARCHAR

### chargers
- id UUID PK
- station_id UUID FK
- charger_code VARCHAR UNIQUE
- vendor VARCHAR
- model VARCHAR
- serial_number VARCHAR UNIQUE
- ocpp_version VARCHAR
- max_power_kw DECIMAL
- status VARCHAR

### connectors
- id UUID PK
- charger_id UUID FK
- connector_number INTEGER
- connector_type VARCHAR
- max_power_kw DECIMAL
- ocpp_status VARCHAR
- UNIQUE(charger_id, connector_number)

### evses
- id UUID PK
- charger_id UUID FK
- evse_identifier INTEGER
- status VARCHAR

### evse_connector_mappings
- id UUID PK
- evse_id UUID FK
- connector_id UUID FK

### tariffs
- id UUID PK
- tariff_code VARCHAR UNIQUE
- tariff_name VARCHAR
- price_per_kwh DECIMAL
- currency_code VARCHAR
- status VARCHAR

### station_revenue_share_agreements
- id UUID PK
- station_id UUID FK
- partner_id UUID FK
- agreement_reference VARCHAR UNIQUE
- partner_share_percent DECIMAL
- dgcharge_share_percent DECIMAL
- effective_from DATE
- effective_to DATE
- status VARCHAR

### station_revenue_share_transactions
- id UUID PK
- agreement_id UUID FK
- session_id UUID FK charging_sessions
- gross_charging_amount DECIMAL
- partner_share_percent_snapshot DECIMAL
- partner_share_amount DECIMAL
- dgcharge_share_amount DECIMAL
- currency_code VARCHAR

Other station address, photo, operating hour, ownership history, status history and tariff assignment tables must use UUID PK and their corresponding parent FK.

## 3.4 Rules

- One station has multiple chargers.
- One charger has multiple connectors.
- One partner may own multiple stations.
- A station has at most one partner owner.
- DG-owned station has no partner owner.
- Only Root Admin or authorized Operations creates stations.
- Operators access only assigned stations.
- Operators cannot edit charger configuration.
- OCPP status and manual operational status remain separate.
- Connector tariff overrides station default tariff.
- Revenue share is calculated from gross charging revenue.
- Historical revenue share amounts and percentages are immutable snapshots.

---

# 4. MODULE 03 – FLEET & DRIVER MANAGEMENT

## 4.1 Tables

1. fleets
2. fleet_managers
3. drivers
4. driver_profiles
5. fleet_driver_memberships
6. driver_closure_requests
7. driver_reactivation_requests
8. vehicles
9. vehicle_ownership_history
10. vehicle_driver_assignments
11. vehicle_status_history
12. fleet_allowances
13. fleet_allowance_periods
14. fleet_allowance_transactions
15. fleet_allowance_carryovers

## 4.2 ERD

```mermaid
erDiagram
    FLEETS ||--o{ FLEET_MANAGERS : has
    FLEETS ||--o{ FLEET_DRIVER_MEMBERSHIPS : contains
    DRIVERS ||--o{ FLEET_DRIVER_MEMBERSHIPS : joins

    DRIVERS ||--o| DRIVER_PROFILES : has
    DRIVERS ||--o{ DRIVER_CLOSURE_REQUESTS : requests
    DRIVERS ||--o{ DRIVER_REACTIVATION_REQUESTS : requests

    FLEETS ||--o{ VEHICLES : owns
    DRIVERS ||--o{ VEHICLES : owns

    VEHICLES ||--o{ VEHICLE_OWNERSHIP_HISTORY : tracks
    VEHICLES ||--o{ VEHICLE_DRIVER_ASSIGNMENTS : assigned
    DRIVERS ||--o{ VEHICLE_DRIVER_ASSIGNMENTS : drives

    VEHICLES ||--o{ VEHICLE_STATUS_HISTORY : tracks

    FLEETS ||--o{ FLEET_ALLOWANCES : configures
    DRIVERS ||--o{ FLEET_ALLOWANCES : receives
    FLEET_ALLOWANCES ||--o{ FLEET_ALLOWANCE_PERIODS : creates
    FLEET_ALLOWANCE_PERIODS ||--o{ FLEET_ALLOWANCE_TRANSACTIONS : records
    FLEET_ALLOWANCE_PERIODS ||--o{ FLEET_ALLOWANCE_CARRYOVERS : carries
```

## 4.3 Important Fields

### fleets
- id UUID PK
- fleet_code VARCHAR UNIQUE
- fleet_name VARCHAR
- contact_person VARCHAR
- phone VARCHAR
- email VARCHAR
- address TEXT
- status VARCHAR

### fleet_managers
- id UUID PK
- fleet_id UUID FK
- user_id UUID FK users
- effective_from TIMESTAMPTZ
- effective_to TIMESTAMPTZ
- is_active BOOLEAN

### drivers
- id UUID PK
- user_id UUID FK users
- driver_type VARCHAR
- status VARCHAR

### fleet_driver_memberships
- id UUID PK
- fleet_id UUID FK
- driver_id UUID FK
- joined_at TIMESTAMPTZ
- ended_at TIMESTAMPTZ
- status VARCHAR

### vehicles
- id UUID PK
- vehicle_code VARCHAR UNIQUE
- plate_number VARCHAR UNIQUE
- brand VARCHAR nullable
- model VARCHAR nullable
- fleet_id UUID FK nullable
- owner_driver_id UUID FK nullable
- status VARCHAR

### vehicle_driver_assignments
- id UUID PK
- vehicle_id UUID FK
- driver_id UUID FK
- assigned_from TIMESTAMPTZ
- assigned_to TIMESTAMPTZ
- is_active BOOLEAN

### fleet_allowances
- id UUID PK
- fleet_id UUID FK
- driver_id UUID FK
- allowance_type VARCHAR
- allowance_amount DECIMAL
- carryover_policy VARCHAR
- effective_from DATE
- effective_to DATE
- status VARCHAR

### fleet_allowance_periods
- id UUID PK
- allowance_id UUID FK
- period_start DATE
- period_end DATE
- allocated_amount DECIMAL
- used_amount DECIMAL
- remaining_amount DECIMAL

### fleet_allowance_transactions
- id UUID PK
- allowance_period_id UUID FK
- session_id UUID FK charging_sessions nullable
- transaction_type VARCHAR
- amount DECIMAL

### fleet_allowance_carryovers
- id UUID PK
- source_period_id UUID FK
- target_period_id UUID FK
- amount DECIMAL

Other driver profile, closure, reactivation, ownership history and vehicle status history tables must retain their corresponding parent FK and audit fields.

## 4.4 Rules

- One Fleet has one active Fleet Manager.
- One Fleet Manager manages one Fleet.
- Fleet Driver membership is historical.
- Fleet vehicles are owned by Fleet.
- Individual vehicles are owned by individual Drivers.
- Exactly one vehicle owner must be populated.
- Vehicle plate number is globally unique.
- One vehicle has only one active driver assignment at a time.
- Allowance is configured per driver.
- Company Pays, Driver Pays and Split Payment are supported.
- Driver deactivation prevents new fleet charging sessions.

---

# 5. MODULE 04 – WALLET & PAYMENT MANAGEMENT

## 5.1 Tables

1. wallets
2. wallet_accounts
3. wallet_transactions
4. wallet_holds
5. wallet_hold_transactions
6. wallet_adjustments
7. wallet_topup_requests
8. wallet_topup_approvals
9. wallet_topup_receipts
10. payments
11. payment_methods
12. payment_gateway_transactions
13. payment_gateway_webhooks
14. mpu_terminal_transactions
15. cash_collections
16. cash_collection_records
17. payment_reconciliations
18. payment_status_history
19. refund_requests
20. refund_approvals
21. refund_transactions
22. refund_status_history
23. charging_payment_allocations

## 5.2 ERD

```mermaid
erDiagram
    WALLETS ||--o{ WALLET_ACCOUNTS : contains
    WALLET_ACCOUNTS ||--o{ WALLET_TRANSACTIONS : records
    WALLET_ACCOUNTS ||--o{ WALLET_HOLDS : reserves
    WALLET_HOLDS ||--o{ WALLET_HOLD_TRANSACTIONS : records

    WALLETS ||--o{ WALLET_ADJUSTMENTS : adjusts
    WALLETS ||--o{ WALLET_TOPUP_REQUESTS : receives
    WALLET_TOPUP_REQUESTS ||--o{ WALLET_TOPUP_APPROVALS : reviewed
    WALLET_TOPUP_REQUESTS ||--o{ WALLET_TOPUP_RECEIPTS : supports

    PAYMENT_METHODS ||--o{ PAYMENTS : used
    PAYMENTS ||--o{ PAYMENT_GATEWAY_TRANSACTIONS : processes
    PAYMENTS ||--o{ PAYMENT_GATEWAY_WEBHOOKS : receives
    PAYMENTS ||--o{ MPU_TERMINAL_TRANSACTIONS : processes
    PAYMENTS ||--o{ PAYMENT_STATUS_HISTORY : tracks

    CASH_COLLECTIONS ||--o{ CASH_COLLECTION_RECORDS : contains
    PAYMENTS ||--o{ CASH_COLLECTION_RECORDS : records

    PAYMENTS ||--o{ REFUND_REQUESTS : requests
    REFUND_REQUESTS ||--o{ REFUND_APPROVALS : reviewed
    REFUND_REQUESTS ||--o{ REFUND_TRANSACTIONS : executes
    REFUND_REQUESTS ||--o{ REFUND_STATUS_HISTORY : tracks

    CHARGING_SESSIONS ||--o{ CHARGING_PAYMENT_ALLOCATIONS : allocated
    PAYMENTS ||--o{ CHARGING_PAYMENT_ALLOCATIONS : funds
    WALLETS ||--o{ CHARGING_PAYMENT_ALLOCATIONS : funds
```

## 5.3 Important Fields

### wallets
- id UUID PK
- wallet_code VARCHAR UNIQUE
- wallet_type VARCHAR
- owner_driver_id UUID FK nullable
- owner_fleet_id UUID FK nullable
- currency_code VARCHAR
- status VARCHAR

### wallet_accounts
- id UUID PK
- wallet_id UUID FK
- account_code VARCHAR
- available_balance DECIMAL
- held_balance DECIMAL
- ledger_balance DECIMAL
- currency_code VARCHAR

### wallet_transactions
- id UUID PK
- wallet_id UUID FK
- wallet_account_id UUID FK
- transaction_type VARCHAR
- direction VARCHAR
- amount DECIMAL
- balance_before DECIMAL
- balance_after DECIMAL
- reference_type VARCHAR
- reference_id UUID
- idempotency_key VARCHAR UNIQUE

### wallet_holds
- id UUID PK
- wallet_id UUID FK
- wallet_account_id UUID FK
- session_id UUID FK charging_sessions
- payment_id UUID FK nullable
- hold_amount DECIMAL
- captured_amount DECIMAL
- released_amount DECIMAL
- status VARCHAR
- expires_at TIMESTAMPTZ

### payments
- id UUID PK
- payment_reference VARCHAR UNIQUE
- payment_type VARCHAR
- payer_user_id UUID FK nullable
- payer_fleet_id UUID FK nullable
- session_id UUID FK nullable
- topup_request_id UUID FK nullable
- amount DECIMAL
- currency_code VARCHAR
- payment_method_id UUID FK
- status VARCHAR
- idempotency_key VARCHAR UNIQUE

### payment_methods
- id UUID PK
- method_code VARCHAR UNIQUE
- method_name VARCHAR
- method_category VARCHAR
- is_enabled BOOLEAN
- supported_for_topup BOOLEAN
- supported_for_charging BOOLEAN

### payment_gateway_transactions
- id UUID PK
- payment_id UUID FK
- provider_code VARCHAR
- provider_transaction_id VARCHAR
- merchant_reference VARCHAR
- request_amount DECIMAL
- confirmed_amount DECIMAL
- status VARCHAR
- confirmed_at TIMESTAMPTZ

### payment_gateway_webhooks
- id UUID PK
- provider_code VARCHAR
- provider_event_id VARCHAR
- provider_transaction_id VARCHAR
- signature_valid BOOLEAN
- processing_status VARCHAR
- received_at TIMESTAMPTZ
- processed_at TIMESTAMPTZ

### cash_collections
- id UUID PK
- collection_reference VARCHAR UNIQUE
- station_id UUID FK stations
- collected_by UUID FK users
- assigned_finance_operator_id UUID FK users
- total_reported_amount DECIMAL
- total_verified_amount DECIMAL
- status VARCHAR

### refund_requests
- id UUID PK
- payment_id UUID FK
- requested_by UUID FK users
- requested_amount DECIMAL
- reason_code VARCHAR
- status VARCHAR

### refund_approvals
- id UUID PK
- refund_request_id UUID FK
- approved_by UUID FK users
- decision VARCHAR
- approved_amount DECIMAL
- decided_at TIMESTAMPTZ

### refund_transactions
- id UUID PK
- refund_request_id UUID FK
- payment_id UUID FK
- refund_reference VARCHAR UNIQUE
- refund_method VARCHAR
- amount DECIMAL
- status VARCHAR

### charging_payment_allocations
- id UUID PK
- session_id UUID FK charging_sessions
- payment_id UUID FK
- wallet_id UUID FK nullable
- payer_user_id UUID FK nullable
- payer_fleet_id UUID FK nullable
- payment_method_id UUID FK
- payer_type VARCHAR
- amount_allocated DECIMAL
- amount_captured DECIMAL
- amount_released DECIMAL
- is_emergency_self_payment BOOLEAN
- emergency_reason TEXT

Other top-up, hold, adjustment, MPU, cash record, reconciliation and status history tables retain their corresponding transaction FK and timestamps.

## 5.4 Rules

- Fleet Wallet and Driver Personal Wallet are separate.
- Wallet owner must be exactly one of Driver or Fleet.
- Wallet ledger is the financial source of truth.
- Wallet updates must be atomic and concurrency-safe.
- Negative available balance is prohibited.
- Charging uses payment holds and later capture/release.
- KBZPay success requires verified provider callback.
- MPU and Cash are separate payment methods.
- Finance Operator verifies manual top-ups.
- Finance Officer approves refunds.
- Refund submitter cannot approve their own request.
- Partial refunds are allowed.
- Total refund cannot exceed original payment.
- Emergency Self-Payment is an exception for one charging session only.
- Emergency methods: Driver Personal Wallet, personal KBZPay, Cash via Site Attendant, MPU where supported.
- Gateway fees are separate expenses and are not deducted before gross revenue share calculation.

---

# 6. MODULE 05 – CHARGING SESSION, RESERVATION & OCPP

## 6.1 Tables

1. charging_sessions
2. charging_session_status_history
3. charging_session_tariffs
4. charging_session_payments
5. charging_meter_values
6. charging_session_events
7. charging_session_receipts
8. reservations
9. reservation_status_history
10. ocpp_chargers
11. ocpp_connections
12. ocpp_messages
13. ocpp_command_queue
14. ocpp_command_results
15. ocpp_protocol_versions
16. ocpp_fault_events
17. ocpp16_transactions
18. ocpp16_meter_values
19. ocpp16_status_notifications
20. ocpp16_boot_notifications
21. ocpp16_heartbeats
22. ocpp16_authorization_events
23. ocpp201_transactions
24. ocpp201_transaction_events
25. ocpp201_meter_values
26. ocpp201_status_notifications
27. ocpp201_notify_events
28. ocpp201_device_models
29. ocpp201_variables
30. ocpp201_variable_attributes
31. ocpp201_security_events

## 6.2 ERD

```mermaid
erDiagram
    STATIONS ||--o{ CHARGING_SESSIONS : hosts
    CHARGERS ||--o{ CHARGING_SESSIONS : serves
    CONNECTORS ||--o{ CHARGING_SESSIONS : uses
    DRIVERS ||--o{ CHARGING_SESSIONS : starts
    VEHICLES ||--o{ CHARGING_SESSIONS : uses

    CHARGING_SESSIONS ||--o{ CHARGING_SESSION_STATUS_HISTORY : tracks
    CHARGING_SESSIONS ||--o{ CHARGING_SESSION_TARIFFS : snapshots
    CHARGING_SESSIONS ||--o{ CHARGING_SESSION_PAYMENTS : summarizes
    CHARGING_SESSIONS ||--o{ CHARGING_METER_VALUES : measures
    CHARGING_SESSIONS ||--o{ CHARGING_SESSION_EVENTS : records
    CHARGING_SESSIONS ||--o| CHARGING_SESSION_RECEIPTS : issues

    DRIVERS ||--o{ RESERVATIONS : creates
    CONNECTORS ||--o{ RESERVATIONS : reserves
    RESERVATIONS ||--o| CHARGING_SESSIONS : results_in

    CHARGERS ||--o| OCPP_CHARGERS : registered
    OCPP_CHARGERS ||--o{ OCPP_CONNECTIONS : connects
    OCPP_CHARGERS ||--o{ OCPP_MESSAGES : exchanges
    OCPP_CHARGERS ||--o{ OCPP_COMMAND_QUEUE : receives
    OCPP_COMMAND_QUEUE ||--o{ OCPP_COMMAND_RESULTS : returns
    OCPP_CHARGERS ||--o{ OCPP_FAULT_EVENTS : reports

    OCPP_CHARGERS ||--o{ OCPP16_TRANSACTIONS : supports
    OCPP16_TRANSACTIONS ||--o{ OCPP16_METER_VALUES : records

    OCPP_CHARGERS ||--o{ OCPP201_TRANSACTIONS : supports
    OCPP201_TRANSACTIONS ||--o{ OCPP201_TRANSACTION_EVENTS : records
    OCPP201_TRANSACTIONS ||--o{ OCPP201_METER_VALUES : records

    OCPP_CHARGERS ||--o{ OCPP201_DEVICE_MODELS : exposes
    OCPP201_DEVICE_MODELS ||--o{ OCPP201_VARIABLES : contains
    OCPP201_VARIABLES ||--o{ OCPP201_VARIABLE_ATTRIBUTES : has
```

## 6.3 Important Fields

### charging_sessions
- id UUID PK
- session_reference VARCHAR UNIQUE
- station_id UUID FK stations
- charger_id UUID FK chargers
- connector_id UUID FK connectors
- driver_id UUID FK drivers
- vehicle_id UUID FK vehicles
- reservation_id UUID FK nullable
- target_type VARCHAR
- target_amount DECIMAL
- target_energy_kwh DECIMAL
- start_meter_kwh DECIMAL
- end_meter_kwh DECIMAL
- energy_consumed_kwh DECIMAL
- estimated_cost DECIMAL
- actual_cost DECIMAL
- currency_code VARCHAR
- status VARCHAR
- started_at TIMESTAMPTZ
- ended_at TIMESTAMPTZ

### charging_session_tariffs
- id UUID PK
- session_id UUID FK
- tariff_id UUID FK tariffs
- tariff_name_snapshot VARCHAR
- price_per_kwh_snapshot DECIMAL
- currency_code VARCHAR

### charging_meter_values
- id UUID PK
- session_id UUID FK
- measurand VARCHAR
- value DECIMAL
- unit VARCHAR
- source_protocol VARCHAR
- measured_at TIMESTAMPTZ

### reservations
- id UUID PK
- reservation_reference VARCHAR UNIQUE
- driver_id UUID FK
- vehicle_id UUID FK
- station_id UUID FK
- connector_id UUID FK
- scheduled_at TIMESTAMPTZ
- status VARCHAR

### ocpp_chargers
- id UUID PK
- charger_id UUID FK chargers UNIQUE
- registration_status VARCHAR
- connection_status VARCHAR
- registered_at TIMESTAMPTZ
- last_connected_at TIMESTAMPTZ

### ocpp_connections
- id UUID PK
- ocpp_charger_id UUID FK
- connection_id VARCHAR
- remote_address INET
- connected_at TIMESTAMPTZ
- disconnected_at TIMESTAMPTZ

### ocpp_messages
- id UUID PK
- ocpp_charger_id UUID FK
- connection_id UUID FK nullable
- message_id VARCHAR
- action VARCHAR
- message_type VARCHAR
- payload JSONB
- direction VARCHAR
- processing_status VARCHAR
- received_at TIMESTAMPTZ

### ocpp_command_queue
- id UUID PK
- ocpp_charger_id UUID FK
- command_type VARCHAR
- command_payload JSONB
- command_status VARCHAR
- priority SMALLINT
- queued_at TIMESTAMPTZ
- expires_at TIMESTAMPTZ

### ocpp16_transactions
- id UUID PK
- ocpp_charger_id UUID FK
- protocol_transaction_id BIGINT
- connector_id UUID FK
- session_id UUID FK nullable
- started_at TIMESTAMPTZ
- stopped_at TIMESTAMPTZ
- status VARCHAR

### ocpp201_transactions
- id UUID PK
- ocpp_charger_id UUID FK
- protocol_transaction_id VARCHAR
- session_id UUID FK nullable
- started_at TIMESTAMPTZ
- ended_at TIMESTAMPTZ
- status VARCHAR

### ocpp201_transaction_events
- id UUID PK
- transaction_id UUID FK
- event_sequence BIGINT
- event_type VARCHAR
- trigger_reason VARCHAR
- event_timestamp TIMESTAMPTZ
- event_payload JSONB

Other protocol-specific tables retain their protocol parent FK, payload/event fields and timestamps.

## 6.4 Rules

- One active charging session per physical connector.
- A multi-connector charger may run multiple sessions within its capacity.
- Charger capacity must be enforced with concurrency-safe service logic.
- Payment success, attendant approval, connector availability and OCPP start confirmation are all required.
- Session tariff is snapshotted at start.
- Actual charging cost is reconciled after charging.
- Unused prepaid amounts return to original payer allocations.
- One receipt per driver/session.
- Reservation expires if the Driver does not arrive at its scheduled time.
- No reservation grace period or no-show fee.
- OCPP 1.6J and 2.0.1 use separate protocol adapters and a common CSMS core.
- During development, use OCPP simulators; real chargers are connected later.
- OCPP 1.6J transaction IDs retain protocol-native integer identity.
- OCPP 2.0.1 transaction IDs retain opaque string identity.

---

# 7. MODULE 06 – SITE ATTENDANT, OPERATIONS & MAINTENANCE

## 7.1 Tables

1. site_attendants
2. attendant_station_assignments
3. attendant_approval_logs
4. attendant_session_actions
5. attendant_meter_readings
6. attendant_meter_photos
7. operational_alerts
8. alert_status_history
9. station_operational_status
10. charger_manual_status
11. fault_reports
12. fault_report_photos
13. maintenance_tasks
14. maintenance_task_history
15. maintenance_work_logs
16. maintenance_spare_parts
17. maintenance_task_spare_parts
18. maintenance_service_providers
19. maintenance_verifications

## 7.2 ERD

```mermaid
erDiagram
    USERS ||--o{ SITE_ATTENDANTS : identifies
    SITE_ATTENDANTS ||--o{ ATTENDANT_STATION_ASSIGNMENTS : assigned
    STATIONS ||--o{ ATTENDANT_STATION_ASSIGNMENTS : receives

    CHARGING_SESSIONS ||--o{ ATTENDANT_APPROVAL_LOGS : approved
    CHARGING_SESSIONS ||--o{ ATTENDANT_SESSION_ACTIONS : operated
    CHARGING_SESSIONS ||--o{ ATTENDANT_METER_READINGS : measured
    ATTENDANT_METER_READINGS ||--o{ ATTENDANT_METER_PHOTOS : evidenced

    STATIONS ||--o{ OPERATIONAL_ALERTS : raises
    OPERATIONAL_ALERTS ||--o{ ALERT_STATUS_HISTORY : tracks
    STATIONS ||--o| STATION_OPERATIONAL_STATUS : summarizes
    CHARGERS ||--o{ CHARGER_MANUAL_STATUS : overrides

    STATIONS ||--o{ FAULT_REPORTS : reports
    CHARGERS ||--o{ FAULT_REPORTS : concerns
    FAULT_REPORTS ||--o{ FAULT_REPORT_PHOTOS : evidenced
    FAULT_REPORTS ||--o{ MAINTENANCE_TASKS : generates

    MAINTENANCE_TASKS ||--o{ MAINTENANCE_TASK_HISTORY : tracks
    MAINTENANCE_TASKS ||--o{ MAINTENANCE_WORK_LOGS : records
    MAINTENANCE_TASKS ||--o{ MAINTENANCE_TASK_SPARE_PARTS : consumes
    MAINTENANCE_SPARE_PARTS ||--o{ MAINTENANCE_TASK_SPARE_PARTS : used
    MAINTENANCE_TASKS ||--o{ MAINTENANCE_VERIFICATIONS : verifies
    MAINTENANCE_SERVICE_PROVIDERS ||--o{ MAINTENANCE_TASKS : performs
```

## 7.3 Important Fields

### site_attendants
- id UUID PK
- user_id UUID FK users UNIQUE
- attendant_code VARCHAR UNIQUE
- status VARCHAR

### attendant_station_assignments
- id UUID PK
- attendant_id UUID FK
- station_id UUID FK stations
- assigned_by UUID FK users
- assigned_at TIMESTAMPTZ
- ended_at TIMESTAMPTZ
- is_active BOOLEAN

### attendant_approval_logs
- id UUID PK
- session_id UUID FK charging_sessions
- attendant_id UUID FK
- driver_id UUID FK drivers
- vehicle_id UUID FK vehicles
- approval_status VARCHAR
- approved_at TIMESTAMPTZ

### attendant_session_actions
- id UUID PK
- session_id UUID FK
- attendant_id UUID FK
- action_type VARCHAR
- action_reason TEXT
- created_at TIMESTAMPTZ

### attendant_meter_readings
- id UUID PK
- session_id UUID FK
- station_id UUID FK
- charger_id UUID FK
- connector_id UUID FK
- reading_type VARCHAR
- meter_value DECIMAL
- unit VARCHAR
- recorded_by UUID FK users
- recorded_at TIMESTAMPTZ

### operational_alerts
- id UUID PK
- station_id UUID FK
- charger_id UUID FK nullable
- connector_id UUID FK nullable
- alert_type VARCHAR
- severity VARCHAR
- description TEXT
- status VARCHAR
- resolved_by UUID FK users nullable
- resolved_at TIMESTAMPTZ

### station_operational_status
- id UUID PK
- station_id UUID FK UNIQUE
- operational_status VARCHAR
- available_chargers INTEGER
- unavailable_chargers INTEGER
- active_sessions INTEGER
- last_updated_at TIMESTAMPTZ

### charger_manual_status
- id UUID PK
- charger_id UUID FK
- manual_status VARCHAR
- reason TEXT
- set_by UUID FK users
- set_at TIMESTAMPTZ
- cleared_by UUID FK users nullable
- cleared_at TIMESTAMPTZ nullable
- is_active BOOLEAN

### fault_reports
- id UUID PK
- station_id UUID FK
- charger_id UUID FK nullable
- connector_id UUID FK nullable
- reported_by UUID FK users
- fault_category VARCHAR
- description TEXT
- severity VARCHAR
- status VARCHAR

### maintenance_tasks
- id UUID PK
- fault_report_id UUID FK nullable
- station_id UUID FK
- charger_id UUID FK nullable
- task_reference VARCHAR UNIQUE
- task_type VARCHAR
- description TEXT
- priority VARCHAR
- status VARCHAR
- assigned_provider_id UUID FK nullable
- scheduled_at TIMESTAMPTZ
- completed_at TIMESTAMPTZ

### maintenance_work_logs
- id UUID PK
- task_id UUID FK
- provider_id UUID FK nullable
- work_description TEXT
- work_start TIMESTAMPTZ
- work_end TIMESTAMPTZ
- recorded_by UUID FK users

### maintenance_spare_parts
- id UUID PK
- part_code VARCHAR UNIQUE
- part_name VARCHAR
- unit_of_measure VARCHAR
- status VARCHAR

### maintenance_task_spare_parts
- id UUID PK
- task_id UUID FK
- spare_part_id UUID FK
- quantity DECIMAL

### maintenance_verifications
- id UUID PK
- task_id UUID FK
- verified_by UUID FK users
- verification_status VARCHAR
- verification_notes TEXT
- verified_at TIMESTAMPTZ

Other photo, alert history, maintenance history and service provider tables retain their parent FK and timestamps.

## 7.4 Rules

- One attendant may be assigned to multiple stations.
- One station may have multiple attendants.
- Admin assigns attendants to stations.
- Attendant can operate only assigned stations.
- Every charging start requires attendant approval.
- Meter photos before and after charging are required.
- Attendant may stop a charging session.
- Manual maintenance/fault status overrides OCPP Available.
- Operations verifies repair before charger reactivation.
- Operations users cannot access financial records.
- External maintenance providers do not require permanent DGCharge login accounts.

---

# 8. MODULE 07 – REPORTS, NOTIFICATIONS & SYSTEM CONFIGURATION

## 8.1 Tables

### Reporting – 12 tables

1. report_definitions
2. report_jobs
3. report_exports
4. dashboard_metrics
5. station_performance_daily
6. charger_utilization_daily
7. energy_consumption_daily
8. revenue_summary_daily

### Notifications – 6 tables

9. notification_types
10. notification_templates
11. notifications
12. notification_reads
13. system_announcements
14. notification_preferences

### System Configuration – 9 tables

15. system_settings
16. language_settings
17. payment_gateway_configs
18. payment_method_configs
19. ocpp_system_configs
20. security_settings
21. notification_settings
22. maintenance_mode_settings
23. system_log_settings

### Logs and Monitoring – 6 tables

24. application_logs
25. api_logs
26. ocpp_system_logs
27. payment_gateway_logs
28. database_health_logs
29. system_health_checks

## 8.2 ERD

```mermaid
erDiagram
    REPORT_DEFINITIONS ||--o{ REPORT_JOBS : defines
    REPORT_JOBS ||--o{ REPORT_EXPORTS : generates
    USERS ||--o{ REPORT_JOBS : requests

    STATIONS ||--o{ STATION_PERFORMANCE_DAILY : summarizes
    CHARGERS ||--o{ CHARGER_UTILIZATION_DAILY : summarizes

    NOTIFICATION_TYPES ||--o{ NOTIFICATION_TEMPLATES : defines
    NOTIFICATION_TYPES ||--o{ NOTIFICATIONS : classifies
    USERS ||--o{ NOTIFICATIONS : receives
    NOTIFICATIONS ||--o{ NOTIFICATION_READS : tracks
    USERS ||--o{ NOTIFICATION_READS : reads
    USERS ||--o{ NOTIFICATION_PREFERENCES : configures

    USERS ||--o{ SYSTEM_ANNOUNCEMENTS : creates

    USERS ||--o{ APPLICATION_LOGS : generates
    USERS ||--o{ API_LOGS : generates

    SYSTEM_SETTINGS ||--o{ SYSTEM_HEALTH_CHECKS : monitors
```

## 8.3 Important Fields

### report_definitions
- id UUID PK
- report_code VARCHAR UNIQUE
- report_name VARCHAR
- description TEXT
- report_category VARCHAR
- required_permission VARCHAR
- is_active BOOLEAN

### report_jobs
- id UUID PK
- report_definition_id UUID FK
- requested_by UUID FK users
- parameters JSONB
- status VARCHAR
- started_at TIMESTAMPTZ
- completed_at TIMESTAMPTZ
- failure_reason TEXT

### report_exports
- id UUID PK
- report_job_id UUID FK
- file_url TEXT
- file_format VARCHAR
- file_size BIGINT
- expires_at TIMESTAMPTZ
- created_at TIMESTAMPTZ

### dashboard_metrics
- id UUID PK
- metric_code VARCHAR UNIQUE
- metric_name VARCHAR
- metric_category VARCHAR
- calculation_definition JSONB
- refresh_interval_seconds INTEGER
- is_active BOOLEAN

### station_performance_daily
- id UUID PK
- station_id UUID FK stations
- report_date DATE
- total_sessions INTEGER
- completed_sessions INTEGER
- energy_consumed_kwh DECIMAL
- availability_percent DECIMAL

### charger_utilization_daily
- id UUID PK
- charger_id UUID FK chargers
- report_date DATE
- active_minutes INTEGER
- available_minutes INTEGER
- utilization_percent DECIMAL

### energy_consumption_daily
- id UUID PK
- station_id UUID FK stations
- report_date DATE
- total_energy_kwh DECIMAL
- session_count INTEGER

### revenue_summary_daily
- id UUID PK
- station_id UUID FK stations
- report_date DATE
- gross_revenue DECIMAL
- refund_amount DECIMAL
- currency_code VARCHAR

### notification_types
- id UUID PK
- type_code VARCHAR UNIQUE
- type_name VARCHAR
- category VARCHAR

### notification_templates
- id UUID PK
- notification_type_id UUID FK
- language_code VARCHAR
- title_template TEXT
- body_template TEXT
- is_active BOOLEAN

### notifications
- id UUID PK
- notification_type_id UUID FK
- user_id UUID FK users
- title VARCHAR
- message TEXT
- deep_link TEXT
- language_code VARCHAR
- created_at TIMESTAMPTZ
- expires_at TIMESTAMPTZ

### notification_reads
- id UUID PK
- notification_id UUID FK
- user_id UUID FK
- read_at TIMESTAMPTZ
- UNIQUE(notification_id, user_id)

### system_announcements
- id UUID PK
- title VARCHAR
- message TEXT
- language_code VARCHAR
- published_by UUID FK users
- published_at TIMESTAMPTZ
- expires_at TIMESTAMPTZ
- status VARCHAR

### notification_preferences
- id UUID PK
- user_id UUID FK users
- notification_type_id UUID FK
- in_app_enabled BOOLEAN
- updated_at TIMESTAMPTZ

### system_settings
- id UUID PK
- setting_key VARCHAR UNIQUE
- setting_value JSONB
- description TEXT
- updated_by UUID FK users
- updated_at TIMESTAMPTZ

### language_settings
- id UUID PK
- language_code VARCHAR UNIQUE
- language_name VARCHAR
- is_default BOOLEAN
- is_enabled BOOLEAN

### payment_gateway_configs
- id UUID PK
- provider_code VARCHAR
- environment VARCHAR
- merchant_reference VARCHAR
- encrypted_credentials JSONB
- callback_url TEXT
- is_enabled BOOLEAN
- updated_at TIMESTAMPTZ

### payment_method_configs
- id UUID PK
- payment_method_id UUID FK payment_methods
- configuration JSONB
- is_enabled BOOLEAN
- updated_at TIMESTAMPTZ

### ocpp_system_configs
- id UUID PK
- protocol_version VARCHAR
- configuration JSONB
- is_enabled BOOLEAN
- updated_at TIMESTAMPTZ

### security_settings
- id UUID PK
- setting_key VARCHAR UNIQUE
- setting_value JSONB
- updated_by UUID FK users
- updated_at TIMESTAMPTZ

### notification_settings
- id UUID PK
- setting_key VARCHAR UNIQUE
- setting_value JSONB
- updated_by UUID FK users
- updated_at TIMESTAMPTZ

### maintenance_mode_settings
- id UUID PK
- is_enabled BOOLEAN
- message_en TEXT
- message_mm TEXT
- enabled_by UUID FK users
- enabled_at TIMESTAMPTZ
- disabled_at TIMESTAMPTZ

### system_log_settings
- id UUID PK
- log_category VARCHAR
- retention_days INTEGER
- is_enabled BOOLEAN
- updated_at TIMESTAMPTZ

### application_logs
- id UUID PK
- log_level VARCHAR
- service_name VARCHAR
- message TEXT
- context JSONB
- created_at TIMESTAMPTZ

### api_logs
- id UUID PK
- request_id VARCHAR
- user_id UUID FK users nullable
- http_method VARCHAR
- endpoint TEXT
- response_status INTEGER
- duration_ms INTEGER
- created_at TIMESTAMPTZ

### ocpp_system_logs
- id UUID PK
- charger_id UUID FK chargers nullable
- log_level VARCHAR
- message TEXT
- context JSONB
- created_at TIMESTAMPTZ

### payment_gateway_logs
- id UUID PK
- provider_code VARCHAR
- payment_id UUID FK payments nullable
- log_level VARCHAR
- message TEXT
- context JSONB
- created_at TIMESTAMPTZ

### database_health_logs
- id UUID PK
- database_name VARCHAR
- metric_name VARCHAR
- metric_value DECIMAL
- recorded_at TIMESTAMPTZ

### system_health_checks
- id UUID PK
- component_name VARCHAR
- health_status VARCHAR
- response_time_ms INTEGER
- details JSONB
- checked_at TIMESTAMPTZ

## 8.4 Rules

- Reports must enforce role-based access.
- Operations reports exclude financial data.
- Finance reports are restricted to Finance permissions.
- Driver notifications are in-app only.
- Operations alerts appear in dashboards.
- Notification retention target is 180 days.
- English is the default language.
- Myanmar is selectable.
- Default currency is MMK.
- Default timezone is Asia/Yangon.
- Payment gateway credentials must be encrypted and masked.
- Logs must not contain passwords, tokens or sensitive payment credentials.
- Health checks cover API, Database, OCPP and Payment Gateway.

---

# 9. MASTER MODULE DEPENDENCIES

```mermaid
flowchart TD
    M1["Module 01<br/>Core System & Users"]
    M2["Module 02<br/>Stations & Chargers"]
    M3["Module 03<br/>Fleet & Drivers"]
    M4["Module 04<br/>Wallet & Payments"]
    M5["Module 05<br/>Charging & OCPP"]
    M6["Module 06<br/>Operations & Maintenance"]
    M7["Module 07<br/>Reports & Configuration"]

    M1 --> M2
    M1 --> M3
    M1 --> M4
    M1 --> M5
    M1 --> M6
    M1 --> M7

    M2 --> M5
    M3 --> M5
    M4 --> M5
    M5 --> M6
    M2 --> M6

    M1 --> M7
    M2 --> M7
    M3 --> M7
    M4 --> M7
    M5 --> M7
    M6 --> M7
```

# 10. CROSS-MODULE FOREIGN KEY SUMMARY

| Source Module | Source Table | Target Module | Target Table |
|---|---|---|---|
| 01 | user_station_assignments | 02 | stations |
| 01 | user_fleet_assignments | 03 | fleets |
| 02 | stations | 01 | users (audit references) |
| 02 | chargers | 02 | stations |
| 02 | connectors | 02 | chargers |
| 03 | drivers | 01 | users |
| 03 | fleet_managers | 01 | users |
| 03 | vehicles | 03 | fleets / drivers |
| 04 | wallets | 03 | fleets / drivers |
| 04 | payments | 05 | charging_sessions |
| 04 | cash_collections | 02 | stations |
| 04 | charging_payment_allocations | 05 | charging_sessions |
| 05 | charging_sessions | 02 | stations / chargers / connectors |
| 05 | charging_sessions | 03 | drivers / vehicles |
| 05 | charging_session_tariffs | 02 | tariffs |
| 05 | ocpp_chargers | 02 | chargers |
| 06 | attendant_station_assignments | 02 | stations |
| 06 | attendant_approval_logs | 05 | charging_sessions |
| 06 | maintenance_tasks | 02 | stations / chargers |
| 07 | report_jobs | 01 | users |
| 07 | notifications | 01 | users |
| 07 | daily aggregates | 02 | stations / chargers |
| 07 | payment_method_configs | 04 | payment_methods |

---

# 11. MASTER DATABASE INTEGRITY RULES

## 11.1 Primary Keys
- UUID primary keys for business entities.
- UUID values generated securely by the database/application.
- Protocol-native identifiers are retained separately.

## 11.2 Foreign Keys
- All internal relationships must use explicit foreign keys.
- Cross-module references must point to the canonical owning table.
- Avoid duplicated ownership of the same entity.
- Avoid reciprocal foreign keys unless a documented business requirement exists.

## 11.3 Unique Constraints
- User email and normalized phone.
- Station code.
- Charger code and serial number.
- Connector number within charger.
- Vehicle plate number.
- Payment reference.
- Receipt number.
- Reservation reference.
- OCPP transaction identity within the relevant charger/protocol.

## 11.4 Financial Integrity
- Wallet transactions are immutable.
- Wallet balance changes must be atomic.
- No negative available balance.
- Payment callbacks are idempotent.
- Refunds cannot exceed original payment.
- Revenue share uses immutable historical snapshots.

## 11.5 Charging Integrity
- One active session per connector.
- Charger capacity cannot be exceeded.
- Session must have a valid driver, vehicle, station, charger and connector.
- Only Available connectors can be selected.
- Manual maintenance status overrides OCPP availability.

## 11.6 Access Control
- Root Admin: full authorized system access.
- Finance: financial operations and reports.
- Operations: station and operational data.
- Site Attendant: assigned station operations.
- Fleet Manager: own fleet only.
- Driver: own profile, wallet, vehicles and charging history.

Finance separation must be enforced server-side and cannot be bypassed by user permission overrides.

## 11.7 Delete and Retention Policy
- Core users and business records: RESTRICT where historical references exist.
- Charging and payment history: retain.
- Wallet ledger: never hard-delete.
- OCPP and technical logs: configurable retention and archival.
- Notifications: target retention 180 days.
- Temporary report exports: expire after configured period.
- Audit logs: append-only.

---

# 12. DESIGN DECISIONS STILL TO FINALIZE

The following decisions remain open and must be resolved before final SQL migration design.

1. Partner settlement and payout table ownership.
2. Whether charger_manual_status needs a separate history table.
3. Exact purpose of dashboard_metrics.
4. Meter data separation between OCPP and attendant observations.
5. Canonical reservation-to-session FK direction.
6. Final relationship between charging_session_payments and charging_payment_allocations.
7. Revenue share transaction cardinality.
8. Split-payment actual-cost allocation formula.
9. Partner refund adjustments in subsequent settlement periods.
10. Configurable OCPP start timeout and charger recheck behavior.
11. Backup RPO, RTO, retention and restore-test frequency.

---

# 13. REVIEW STATUS

| Review Area | Status |
|---|---|
| Table ownership | Passed with Refinements |
| Duplicate table review | Passed with Refinements |
| PK/FK relationship review | Passed with Refinements |
| Business logic validation | Passed with Refinements |
| Security review | Passed with Refinements |
| Performance design review | Passed with Refinements |

Important:

This is a design-level review only.

It does NOT mean:
- SQL migration has been tested.
- Database has been created.
- Foreign key constraints have been executed.
- Application integration has been tested.
- Security penetration testing has been completed.
- Load testing has been completed.
- Backup restoration has been tested.

---

# 14. NEXT STEP

After approval of this Master ERD:

1. Resolve the 11 outstanding design decisions.
2. Produce the final consolidated ERD.
3. Finalize every table's column types, nullability, defaults and constraints.
4. Prepare database naming standards.
5. Prepare database migration sequence.
6. Conduct final database design review.
7. Obtain explicit approval before creating the DGCharge database.

**No database creation or SQL migration execution is authorized at this stage.**
