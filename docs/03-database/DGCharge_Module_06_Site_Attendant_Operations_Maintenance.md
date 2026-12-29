
# DGCharge Database Design
## Module 06 – Site Attendant, Operations & Maintenance

**Document Status:** Draft  
**Module:** 06 of 07  
**Project:** DGCharge – New Project from Scratch  
**Database:** PostgreSQL 18 + PostGIS  
**Review Status:** Design Review – Passed with Refinements

> This document defines the logical database design for Site Attendant, Operations and Maintenance. It belongs to the new DGCharge project and does not reuse the previous ev-charging-backend database or code. No SQL migrations or database creation have been performed.

---

# 1. Module Overview

Module 06 manages day-to-day charging station operations, Site Attendant activities, operational alerts, fault reporting and maintenance workflows.

Main responsibilities:

- Site Attendant management
- Attendant station assignments
- Charging start approval
- Attendant session actions
- Before and after charging meter readings
- Meter reading photo evidence
- Operational alerts
- Station operational status
- Charger manual maintenance status
- Fault reporting
- Fault report photos
- Maintenance task management
- Maintenance history
- Maintenance work logs
- Spare parts management
- External technician and service provider records
- Maintenance verification

## 1.1 Module Objectives

1. Ensure every charging start receives Site Attendant approval.
2. Ensure attendants can operate only assigned stations.
3. Maintain accurate meter reading evidence.
4. Detect and report charger and connector faults.
5. Prevent unavailable equipment from being selected.
6. Give Operations the tools to manage station performance.
7. Maintain maintenance and repair history.
8. Keep operational permissions separate from financial permissions.

---

# 2. Table Inventory

| No. | Table | Responsibility |
|---:|---|---|
| 1 | `site_attendants` | Attendant profile and operational information |
| 2 | `attendant_station_assignments` | Attendant-to-station assignments |
| 3 | `attendant_approval_logs` | Charging start approval history |
| 4 | `attendant_session_actions` | Attendant session actions |
| 5 | `attendant_meter_readings` | Before/after meter readings |
| 6 | `attendant_meter_photos` | Meter photo evidence |
| 7 | `operational_alerts` | Operational alerts |
| 8 | `alert_status_history` | Alert status history |
| 9 | `station_operational_status` | Current station operational summary |
| 10 | `charger_manual_status` | Manual maintenance/fault status |
| 11 | `fault_reports` | Equipment fault reports |
| 12 | `fault_report_photos` | Fault photo evidence |
| 13 | `maintenance_tasks` | Maintenance work orders |
| 14 | `maintenance_task_history` | Maintenance status history |
| 15 | `maintenance_work_logs` | Maintenance work records |
| 16 | `maintenance_spare_parts` | Spare parts inventory/reference |
| 17 | `maintenance_task_spare_parts` | Spare parts used in tasks |
| 18 | `maintenance_service_providers` | External service provider records |
| 19 | `maintenance_verifications` | Maintenance completion verification |

**Total Draft Tables: 19**

---

# 3. Site Attendant Management

## 3.1 site_attendants

**Purpose:** Store Site Attendant operational profile information.

Attendants use the common account system from Module 01. This table stores only the Site Attendant-specific information.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `user_id` | UUID | Unique FK to users |
| `employee_code` | VARCHAR(50) | Attendant employee code |
| `employment_status` | VARCHAR(20) | active / inactive / suspended |
| `joined_at` | DATE | Joining date |
| `notes` | TEXT | Optional operational notes |
| `created_at` | TIMESTAMPTZ | Creation time |
| `updated_at` | TIMESTAMPTZ | Update time |

### Business Rules

- Site Attendant login uses the common DGCharge user account.
- An attendant must have an active account.
- An inactive or suspended attendant cannot approve new charging sessions.
- Root Admin or authorized Operations can manage attendant records.
- Attendant access must be restricted to assigned stations.
- Personal account and authentication information remain in Module 01.

## 3.2 attendant_station_assignments

**Purpose:** Assign attendants to stations.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `attendant_id` | UUID | FK to site_attendants |
| `station_id` | UUID | FK to stations |
| `assigned_by` | UUID | User who assigned |
| `assigned_at` | TIMESTAMPTZ | Assignment time |
| `is_active` | BOOLEAN | Current assignment |
| `ended_at` | TIMESTAMPTZ | Optional end time |
| `notes` | TEXT | Optional notes |

### Business Rules

- One station can have multiple attendants.
- One attendant can be assigned to multiple stations.
- Root Admin or authorized Operations manages assignments.
- An attendant can select an active station only from assigned stations.
- Historical assignments must be retained.
- Do not create shift schedules, duty rosters or handover workflows in the current scope.

---

# 4. Charging Start Approval

## 4.1 attendant_approval_logs

**Purpose:** Record every charging start approval decision.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `session_id` | UUID | FK to charging_sessions |
| `attendant_id` | UUID | FK to site_attendants |
| `station_id` | UUID | FK to stations |
| `approval_status` | VARCHAR(20) | approved / rejected |
| `driver_verified` | BOOLEAN | Driver account checked |
| `vehicle_plate_verified` | BOOLEAN | Vehicle plate checked |
| `connector_checked` | BOOLEAN | Connector checked |
| `payment_checked` | BOOLEAN | Payment result checked |
| `rejection_reason` | TEXT | Required if rejected |
| `approved_at` | TIMESTAMPTZ | Approval time |
| `created_at` | TIMESTAMPTZ | Record time |

### Mandatory Approval Rules

Every charging start requires Attendant approval.

The attendant checks:

1. Driver account.
2. Vehicle plate number.
3. Selected Connector.
4. Charging payment status.
5. Basic equipment availability.

The current design does not require:

- NRC verification.
- Charging Start Code.
- Separate manual customer registration.

Payment must be successful or appropriately secured before the session proceeds to OCPP start processing.

The attendant must not approve a session belonging to an unassigned station.

---

# 5. Attendant Session Actions

## 5.1 attendant_session_actions

**Purpose:** Record actions performed by Site Attendants on charging sessions.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `session_id` | UUID | FK to charging_sessions |
| `attendant_id` | UUID | FK to site_attendants |
| `station_id` | UUID | FK to stations |
| `action_type` | VARCHAR(40) | approve_start / stop_session / payment_collection / other |
| `action_result` | VARCHAR(30) | success / failed / rejected |
| `action_reason` | TEXT | Reason or explanation |
| `related_reference` | VARCHAR(120) | Related operation reference |
| `performed_at` | TIMESTAMPTZ | Action time |

### Rules

- Attendants can approve charging starts.
- Attendants can stop active sessions.
- Every action must be auditable.
- Session stopping must use the Module 05 CSMS/OCPP workflow.
- A stop request is not proof that the charger physically stopped.
- The final charging state must be confirmed by charger/session evidence.

---

# 6. Meter Reading and Photo Evidence

## 6.1 attendant_meter_readings

**Purpose:** Store meter readings taken by Site Attendants before and after charging.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `session_id` | UUID | FK to charging_sessions |
| `attendant_id` | UUID | FK to site_attendants |
| `station_id` | UUID | FK to stations |
| `charger_id` | UUID | FK to chargers |
| `connector_id` | UUID | FK to connectors |
| `reading_type` | VARCHAR(20) | before / after |
| `meter_value_kwh` | NUMERIC(14,3) | Observed meter reading |
| `reading_timestamp` | TIMESTAMPTZ | Reading time |
| `notes` | TEXT | Optional notes |
| `created_at` | TIMESTAMPTZ | Creation time |

### Rules

- Before and after readings are required under the current operating procedure.
- Readings must be associated with the relevant session and equipment.
- The system should compare manual readings with OCPP meter values.
- Differences must be available for operational investigation.
- A manual reading must not silently overwrite an OCPP meter value.
- Store the original readings for audit purposes.

## 6.2 attendant_meter_photos

**Purpose:** Store meter photo evidence.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `meter_reading_id` | UUID | FK to attendant_meter_readings |
| `file_reference` | TEXT | Secure image storage reference |
| `original_filename` | VARCHAR(255) | Original filename |
| `mime_type` | VARCHAR(100) | Image MIME type |
| `file_size_bytes` | BIGINT | File size |
| `uploaded_by` | UUID | Uploading user |
| `uploaded_at` | TIMESTAMPTZ | Upload time |

### Photo Rules

- Meter photo is required for before and after readings.
- Photos must be linked to a specific meter reading.
- Support multiple photos if required for clear evidence.
- Validate file type and size.
- Store files in secure object/file storage.
- Database stores file references and metadata, not image binaries by default.
- Do not allow unauthorized replacement of historical evidence.

---

# 7. Operational Alerts

## 7.1 operational_alerts

**Purpose:** Record operational alerts generated by station equipment or system monitoring.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `alert_reference` | VARCHAR(80) | Unique alert reference |
| `station_id` | UUID | FK to stations |
| `charger_id` | UUID | Optional FK to chargers |
| `connector_id` | UUID | Optional FK to connectors |
| `session_id` | UUID | Optional FK to charging_sessions |
| `alert_type` | VARCHAR(50) | offline / fault / communication / other |
| `severity` | VARCHAR(20) | low / medium / high / critical |
| `title` | VARCHAR(150) | Alert title |
| `description` | TEXT | Alert details |
| `alert_status` | VARCHAR(20) | open / acknowledged / in_progress / resolved |
| `detected_at` | TIMESTAMPTZ | Detection time |
| `resolved_at` | TIMESTAMPTZ | Resolution time |
| `created_at` | TIMESTAMPTZ | Creation time |

### Alert Rules

- Alerts are displayed on the Operations Dashboard.
- No email or push notification is required in the current design.
- Operators assigned to a station can view and resolve its alerts.
- All-station Operators can view alerts across all stations.
- Root Admin can view all alerts.
- Every resolution must record actor, time and solution.
- Alert creation and alert resolution are operational events, not financial transactions.

## 7.2 alert_status_history

**Purpose:** Record alert status transitions.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `alert_id` | UUID | FK to operational_alerts |
| `old_status` | VARCHAR(20) | Previous status |
| `new_status` | VARCHAR(20) | New status |
| `changed_by` | UUID | User/system |
| `resolution_notes` | TEXT | Resolution details |
| `changed_at` | TIMESTAMPTZ | Change time |

---

# 8. Station Operational Status

## 8.1 station_operational_status

**Purpose:** Maintain a current operational summary for each station.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `station_id` | UUID | Unique FK to stations |
| `operational_status` | VARCHAR(30) | normal / degraded / unavailable |
| `total_chargers` | INTEGER | Total chargers |
| `online_chargers` | INTEGER | Online chargers |
| `available_connectors` | INTEGER | Available connectors |
| `faulted_connectors` | INTEGER | Faulted connectors |
| `active_sessions` | INTEGER | Active sessions |
| `last_calculated_at` | TIMESTAMPTZ | Calculation time |
| `updated_at` | TIMESTAMPTZ | Update time |

### Rules

- This table is a current operational summary.
- It does not replace charger and connector master records.
- Counts should be calculated from authoritative equipment/session records.
- A cached summary may be refreshed after status events or by scheduled reconciliation.
- Operations can see operational statistics.
- Revenue and financial amounts are excluded.

---

# 9. Charger Manual Status

## 9.1 charger_manual_status

**Purpose:** Store manual operational overrides applied by authorized Operations staff.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `charger_id` | UUID | FK to chargers |
| `connector_id` | UUID | Optional FK to connectors |
| `manual_status` | VARCHAR(30) | normal / maintenance / fault / disabled |
| `reason` | TEXT | Required reason |
| `set_by` | UUID | Operations user |
| `set_at` | TIMESTAMPTZ | Override time |
| `expires_at` | TIMESTAMPTZ | Optional expiry |
| `cleared_by` | UUID | User who cleared it |
| `cleared_at` | TIMESTAMPTZ | Clear time |
| `is_active` | BOOLEAN | Current override |

### Important Status Separation

DGCharge must distinguish:

1. OCPP-reported status.
2. Manual operational status.
3. Effective status shown to Drivers.

Example:

- Charger reports OCPP Available.
- Operations sets manual status to Maintenance.
- Effective status becomes Unavailable.
- Driver cannot start a new charging session.

### Rules

- Only authorized Operations can set or clear manual status.
- A maintenance/fault override takes precedence over OCPP Available.
- Clearing an override requires appropriate authorization.
- OCPP status history remains owned by Module 02.
- Module 06 must not duplicate `charger_status_history` or `connector_status_history`.
- Current override and its historical changes must remain auditable.

The final SQL design must decide whether this table is maintained as a current-state record with history columns or as an append-only override history with a separate current-state view. Do not create duplicate history storage.

---

# 10. Fault Reporting

## 10.1 fault_reports

**Purpose:** Record equipment faults reported by attendants or Operations.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `fault_reference` | VARCHAR(80) | Unique fault reference |
| `station_id` | UUID | FK to stations |
| `charger_id` | UUID | Optional FK to chargers |
| `connector_id` | UUID | Optional FK to connectors |
| `reported_by` | UUID | Reporting user |
| `fault_category` | VARCHAR(50) | Hardware / electrical / communication / other |
| `severity` | VARCHAR(20) | low / medium / high / critical |
| `title` | VARCHAR(150) | Fault title |
| `description` | TEXT | Fault details |
| `fault_status` | VARCHAR(20) | reported / investigating / assigned / resolved / closed |
| `reported_at` | TIMESTAMPTZ | Report time |
| `resolved_at` | TIMESTAMPTZ | Resolution time |
| `created_at` | TIMESTAMPTZ | Creation time |

### Rules

- Attendants can report faults for assigned stations.
- Operations can review and manage fault reports.
- Fault reports may originate from OCPP alerts or manual reports.
- An alert is an operational event; a fault report is an investigation record.
- Do not treat `operational_alerts` and `fault_reports` as duplicate tables.
- Faults that affect availability must cause the relevant equipment to become unavailable.

## 10.2 fault_report_photos

**Purpose:** Store evidence for fault reports.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `fault_report_id` | UUID | FK to fault_reports |
| `file_reference` | TEXT | Secure file reference |
| `original_filename` | VARCHAR(255) | Original filename |
| `mime_type` | VARCHAR(100) | MIME type |
| `file_size_bytes` | BIGINT | File size |
| `uploaded_by` | UUID | Uploading user |
| `uploaded_at` | TIMESTAMPTZ | Upload time |

---

# 11. Maintenance Management

## 11.1 maintenance_tasks

**Purpose:** Manage maintenance work orders.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `task_reference` | VARCHAR(80) | Unique task reference |
| `station_id` | UUID | FK to stations |
| `charger_id` | UUID | Optional FK to chargers |
| `connector_id` | UUID | Optional FK to connectors |
| `fault_report_id` | UUID | Optional FK to fault_reports |
| `task_type` | VARCHAR(40) | preventive / corrective / inspection |
| `priority` | VARCHAR(20) | low / medium / high / urgent |
| `task_status` | VARCHAR(30) | pending / in_progress / waiting_parts / completed / cancelled |
| `description` | TEXT | Work description |
| `assigned_provider_id` | UUID | Optional FK to maintenance_service_providers |
| `created_by` | UUID | Task creator |
| `started_at` | TIMESTAMPTZ | Work start |
| `completed_at` | TIMESTAMPTZ | Work completion |
| `created_at` | TIMESTAMPTZ | Creation time |
| `updated_at` | TIMESTAMPTZ | Update time |

### Maintenance Rules

- Operations creates and manages maintenance tasks.
- Tasks may be preventive or corrective.
- A fault report can generate a maintenance task.
- Equipment under maintenance must not accept new charging sessions.
- A maintenance task cannot be considered operationally complete until required verification is performed.
- Maintenance history must be retained.

## 11.2 maintenance_task_history

**Purpose:** Record task status changes.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `maintenance_task_id` | UUID | FK to maintenance_tasks |
| `old_status` | VARCHAR(30) | Previous status |
| `new_status` | VARCHAR(30) | New status |
| `changed_by` | UUID | User |
| `change_notes` | TEXT | Notes |
| `changed_at` | TIMESTAMPTZ | Change time |

## 11.3 maintenance_work_logs

**Purpose:** Record work performed by internal Operations or external service providers.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `maintenance_task_id` | UUID | FK to maintenance_tasks |
| `performed_by_user_id` | UUID | Optional internal user |
| `service_provider_id` | UUID | Optional external provider |
| `work_description` | TEXT | Work details |
| `work_result` | TEXT | Result |
| `started_at` | TIMESTAMPTZ | Work start |
| `ended_at` | TIMESTAMPTZ | Work end |
| `created_at` | TIMESTAMPTZ | Record time |

External technicians do not require separate DGCharge login accounts under the current scope.

---

# 12. Spare Parts Management

## 12.1 maintenance_spare_parts

**Purpose:** Maintain reference records for spare parts used in maintenance.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `part_code` | VARCHAR(80) | Unique part code |
| `part_name` | VARCHAR(150) | Part name |
| `description` | TEXT | Description |
| `unit_of_measure` | VARCHAR(30) | piece / unit / set |
| `is_active` | BOOLEAN | Active flag |
| `created_at` | TIMESTAMPTZ | Creation time |
| `updated_at` | TIMESTAMPTZ | Update time |

This table is a spare-parts reference and usage record. Full warehouse inventory, purchasing and stock accounting are not included in the current module scope.

## 12.2 maintenance_task_spare_parts

**Purpose:** Record spare parts consumed by a maintenance task.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `maintenance_task_id` | UUID | FK to maintenance_tasks |
| `spare_part_id` | UUID | FK to maintenance_spare_parts |
| `quantity_used` | NUMERIC(12,3) | Quantity |
| `notes` | TEXT | Optional notes |
| `recorded_by` | UUID | User |
| `recorded_at` | TIMESTAMPTZ | Record time |

---

# 13. External Service Providers

## 13.1 maintenance_service_providers

**Purpose:** Maintain records of external maintenance service providers.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `provider_name` | VARCHAR(150) | Company/provider name |
| `contact_person` | VARCHAR(120) | Contact person |
| `phone` | VARCHAR(30) | Contact phone |
| `email` | VARCHAR(150) | Contact email |
| `address` | TEXT | Address |
| `service_description` | TEXT | Service capability |
| `is_active` | BOOLEAN | Active status |
| `created_at` | TIMESTAMPTZ | Creation time |
| `updated_at` | TIMESTAMPTZ | Update time |

### Rules

- Providers are managed internally by authorized staff.
- No separate Technician Portal is required.
- No permanent technician account or station assignment is required.
- Operations may assign a maintenance task to an external provider.
- Work details and completion evidence must be recorded.

---

# 14. Maintenance Verification

## 14.1 maintenance_verifications

**Purpose:** Record verification after maintenance work.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `maintenance_task_id` | UUID | FK to maintenance_tasks |
| `verified_by` | UUID | Operations verifier |
| `verification_status` | VARCHAR(20) | passed / failed / needs_rework |
| `functional_test_result` | TEXT | Functional test details |
| `verification_notes` | TEXT | Notes |
| `verified_at` | TIMESTAMPTZ | Verification time |

### Rules

- Maintenance completion requires verification where applicable.
- Verification must be performed by an authorized Operations user.
- Failed verification returns the task to an appropriate work state.
- Equipment must not return to Available until its operational state has been checked.
- Clearing a manual maintenance override requires appropriate authorization.

---

# 15. Charger Offline Workflow

When a charger becomes offline:

1. CSMS detects lost connection or missed heartbeat.
2. OCPP connection state is updated.
3. Operational alert is generated.
4. Effective charger/connector availability becomes unavailable.
5. Driver App displays Offline or Unavailable.
6. New charging sessions are blocked.
7. Operations reviews the alert.
8. Operations investigates the problem.
9. After reconnection, OCPP status is checked.
10. If necessary, a maintenance task is created.
11. Operations verifies the charger before restoring normal availability.

An offline charger must not be shown as available merely because its last reported connector status was Available.

---

# 16. Site Attendant UI Requirements

The Site Attendant interface includes:

1. Dashboard
2. Assigned Station Selection
3. Charging Start Approval
4. Active Charging Sessions
5. Stop Charging
6. Payment Collection
   - KBZPay QR
   - MPU POS where supported
   - Cash
7. Before Charging Meter Photo
8. After Charging Meter Photo
9. Fault Reporting
10. Session History
11. Profile & Security

### Attendant Restrictions

- Can access assigned stations only.
- Cannot create stations.
- Cannot create or edit chargers.
- Cannot change tariffs.
- Cannot manage Fleet accounts.
- Cannot access financial ledger or revenue reports.
- Can record authorized cash/payment collection actions.
- Cannot approve refunds.
- Cannot change charger OCPP configuration.

---

# 17. Operations Dashboard

The Operations Dashboard should provide:

- Station operational status
- Online/offline chargers
- Available/unavailable connectors
- Active charging sessions
- Operational alerts
- Open fault reports
- Maintenance task status
- Station performance statistics
- Charger utilization
- Energy consumption statistics
- Attendant activity

### Finance Separation

Operations Dashboard must not display:

- Wallet balances
- Payment ledger
- Revenue
- Partner settlement
- Financial reconciliation details
- Refund approval controls

Operational performance data and financial reporting are separate responsibilities.

---

# 18. Database Relationships

| Parent | Child | Relationship |
|---|---|---|
| users | site_attendants | One-to-one |
| site_attendants | attendant_station_assignments | One-to-many |
| stations | attendant_station_assignments | One-to-many |
| charging_sessions | attendant_approval_logs | One-to-many |
| site_attendants | attendant_approval_logs | One-to-many |
| charging_sessions | attendant_session_actions | One-to-many |
| charging_sessions | attendant_meter_readings | One-to-many |
| attendant_meter_readings | attendant_meter_photos | One-to-many |
| stations | operational_alerts | One-to-many |
| operational_alerts | alert_status_history | One-to-many |
| stations | station_operational_status | One-to-one |
| chargers | charger_manual_status | One-to-many over history, subject to final model |
| stations | fault_reports | One-to-many |
| fault_reports | fault_report_photos | One-to-many |
| fault_reports | maintenance_tasks | One-to-many |
| maintenance_tasks | maintenance_task_history | One-to-many |
| maintenance_tasks | maintenance_work_logs | One-to-many |
| maintenance_tasks | maintenance_task_spare_parts | One-to-many |
| maintenance_spare_parts | maintenance_task_spare_parts | One-to-many |
| maintenance_service_providers | maintenance_tasks | One-to-many |
| maintenance_tasks | maintenance_verifications | One-to-many |

---

# 19. ERD Overview

```mermaid id="m06erd"
erDiagram
    USERS ||--o| SITE_ATTENDANTS : profile
    SITE_ATTENDANTS ||--o{ ATTENDANT_STATION_ASSIGNMENTS : assigned
    STATIONS ||--o{ ATTENDANT_STATION_ASSIGNMENTS : receives

    CHARGING_SESSIONS ||--o{ ATTENDANT_APPROVAL_LOGS : approved
    SITE_ATTENDANTS ||--o{ ATTENDANT_APPROVAL_LOGS : performs

    CHARGING_SESSIONS ||--o{ ATTENDANT_SESSION_ACTIONS : actions
    CHARGING_SESSIONS ||--o{ ATTENDANT_METER_READINGS : measures
    ATTENDANT_METER_READINGS ||--o{ ATTENDANT_METER_PHOTOS : evidence

    STATIONS ||--o{ OPERATIONAL_ALERTS : generates
    OPERATIONAL_ALERTS ||--o{ ALERT_STATUS_HISTORY : tracks
    STATIONS ||--o| STATION_OPERATIONAL_STATUS : summarizes

    STATIONS ||--o{ FAULT_REPORTS : reports
    FAULT_REPORTS ||--o{ FAULT_REPORT_PHOTOS : evidence
    FAULT_REPORTS ||--o{ MAINTENANCE_TASKS : creates

    MAINTENANCE_TASKS ||--o{ MAINTENANCE_TASK_HISTORY : tracks
    MAINTENANCE_TASKS ||--o{ MAINTENANCE_WORK_LOGS : records
    MAINTENANCE_TASKS ||--o{ MAINTENANCE_TASK_SPARE_PARTS : consumes
    MAINTENANCE_SPARE_PARTS ||--o{ MAINTENANCE_TASK_SPARE_PARTS : used
    MAINTENANCE_TASKS ||--o{ MAINTENANCE_VERIFICATIONS : verifies
    MAINTENANCE_SERVICE_PROVIDERS ||--o{ MAINTENANCE_TASKS : assigned
```

This is a high-level relationship diagram. Some operational state tables require final decisions about current-state versus historical storage before SQL implementation.

---

# 20. Recommended Indexes and Constraints

| Table | Recommended Index / Constraint |
|---|---|
| site_attendants | Unique user_id |
| site_attendants | Unique employee_code |
| attendant_station_assignments | attendant_id + station_id + is_active |
| attendant_approval_logs | session_id + approved_at |
| attendant_session_actions | session_id + performed_at |
| attendant_meter_readings | session_id + reading_type |
| attendant_meter_photos | meter_reading_id |
| operational_alerts | Unique alert_reference |
| operational_alerts | station_id + alert_status + severity |
| operational_alerts | detected_at |
| alert_status_history | alert_id + changed_at |
| station_operational_status | Unique station_id |
| charger_manual_status | charger_id + is_active |
| fault_reports | Unique fault_reference |
| fault_reports | station_id + fault_status + reported_at |
| fault_report_photos | fault_report_id |
| maintenance_tasks | Unique task_reference |
| maintenance_tasks | station_id + task_status + priority |
| maintenance_task_history | maintenance_task_id + changed_at |
| maintenance_work_logs | maintenance_task_id + started_at |
| maintenance_spare_parts | Unique part_code |
| maintenance_task_spare_parts | maintenance_task_id + spare_part_id |
| maintenance_service_providers | provider_name |
| maintenance_verifications | maintenance_task_id + verified_at |

### Important Constraints

- Attendant must be actively assigned to the station.
- Only one effective active manual override should apply to a given equipment target at a time.
- Attendant approval must reference the relevant session and station.
- Before/after readings must be linked to the same session.
- Meter photo evidence must reference an existing meter reading.
- Maintenance task completion requires appropriate verification.
- Equipment under maintenance must be unavailable for new sessions.

---

# 21. Cross-Module Dependencies

| Module | Dependency |
|---|---|
| Module 01 – Core System | Users, roles, permissions, audit actors |
| Module 02 – Station & Charger | Stations, chargers, connectors, OCPP status history |
| Module 03 – Fleet & Driver | Driver and vehicle references |
| Module 04 – Wallet & Payment | Payment result and cash collection |
| Module 05 – Charging Session & OCPP | Charging sessions, meter values, CSMS, charger communication |
| Module 07 – Reports & Configuration | Dashboard, notification and monitoring configuration |

## Ownership Boundaries

- Module 06 owns Site Attendant operational profiles and assignments.
- Module 06 owns Attendant approvals and session actions.
- Module 06 owns manual meter reading and photo evidence.
- Module 06 owns operational alerts and fault reports.
- Module 06 owns maintenance task and verification records.
- Module 02 owns charger and connector OCPP status history.
- Module 05 owns charging session lifecycle and OCPP processing.
- Module 04 owns cash collection financial records.
- Module 07 owns system monitoring and technical logs.

### Cash Collection Boundary

Module 04 owns:

- `cash_collections`
- `cash_collection_records`

Module 06 records the Attendant's operational collection action and links to the relevant Module 04 payment/collection record.

Do not create a duplicate financial cash collection table in Module 06.

---

# 22. Security and Access Control

| Actor | Permission |
|---|---|
| Root Administrator | Full system access |
| Assigned-station Operator | Manage assigned station operations |
| All-station Operator | Manage operations across all authorized stations |
| Site Attendant | Assigned station charging approval and operational actions |
| Finance Operator | Financial cash collection verification |
| Finance Officer | Financial approval and reconciliation |
| Driver | Own charging session information |

### Security Rules

1. Enforce station-level authorization on the backend.
2. Do not rely only on hiding UI controls.
3. Attendants cannot access unassigned stations.
4. Attendants cannot change charger master records.
5. Attendants cannot change tariffs.
6. Attendants cannot approve refunds.
7. Operations cannot access wallet ledgers.
8. Every approval and operational change must be auditable.
9. Uploaded photos must be validated and securely stored.
10. External technicians do not receive system accounts under the current design.
11. Manual maintenance overrides must record actor and reason.
12. Only authorized Operations can restore equipment availability.

---

# 23. Items Requiring Further Refinement

The following items require final decisions before SQL implementation:

1. Whether `charger_manual_status` stores current state only or append-only override history.
2. Exact manual meter reading tolerance compared with OCPP meter values.
3. Whether a discrepancy automatically creates an operational alert.
4. Meter photo file-size and retention limits.
5. Maintenance task priority and escalation rules.
6. Spare-parts inventory scope beyond usage records.
7. Exact charger recovery verification procedure after offline incidents.
8. How long resolved operational alerts should be retained.
9. Whether attendant approval can be revoked before OCPP start.
10. How multiple simultaneous manual overrides are resolved.
11. Whether station performance summaries are calculated synchronously or periodically.

Do not assume these implementation-level details are confirmed.

---

# 24. Testing Strategy

Testing will be performed after implementation begins.

## 24.1 Attendant Tests

- Login as assigned attendant.
- Select assigned station.
- Attempt to access unassigned station.
- Approve charging start.
- Reject charging start.
- Verify driver and vehicle plate.
- Stop active session.
- Upload before meter photo.
- Upload after meter photo.
- Report equipment fault.
- Record cash collection action.

## 24.2 Operational Alert Tests

- Charger offline.
- Charger reconnect.
- Connector fault.
- OCPP communication fault.
- Alert acknowledgment.
- Alert assignment/resolution.
- Assigned-station access.
- All-station Operator access.
- Root Admin access.

## 24.3 Maintenance Tests

- Create fault report.
- Upload fault photo.
- Create maintenance task.
- Assign external provider.
- Record work log.
- Record spare parts.
- Verify completed maintenance.
- Reject failed verification.
- Restore equipment availability.
- Confirm new sessions are blocked during maintenance.

## 24.4 Permission Tests

- Attendant cannot create stations.
- Attendant cannot edit chargers.
- Attendant cannot change tariffs.
- Attendant cannot access financial ledgers.
- Operations cannot access wallet balances.
- Finance cannot change equipment status without appropriate permission.
- All actions are recorded in audit history.

---

# 25. Review Status

**Module 06 – Design Review: Passed with Refinements.**

This document is a logical database and business-process design only.

Not yet performed:

- SQL migrations
- Database creation
- Attendant module implementation
- Operations dashboard implementation
- Maintenance workflow implementation
- OCPP integration testing
- File upload security testing
- Permission testing
- Load testing

**Next Document:** Module 07 – Reports, Notifications & System Configuration ERD Documentation.

---

**End of Module 06 Documentation**
