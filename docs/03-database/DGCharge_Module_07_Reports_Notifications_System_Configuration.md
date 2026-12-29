
# DGCharge Database Design
## Module 07 – Reports, Notifications & System Configuration

**Document Status:** Draft  
**Module:** 07 of 07  
**Project:** DGCharge – New Project from Scratch  
**Database:** PostgreSQL 18 + PostGIS  
**Review Status:** Design Review – Pending Final Cross-Module Validation

> This document defines the logical database design for Reports, Notifications, System Configuration and System Monitoring. It belongs to the new DGCharge project. No existing database or code is reused. No SQL migrations or database creation have been performed.

---

# 1. Module Overview

Module 07 provides reporting, dashboards, in-app notifications, system-wide configuration and technical monitoring.

Main responsibilities:

- Report definitions
- Report generation jobs
- Report exports
- Dashboard metrics
- Daily station performance summaries
- Daily charger utilization summaries
- Daily energy consumption summaries
- Daily revenue summaries
- Notification types
- Notification templates
- User notifications
- Notification read status
- System announcements
- Notification preferences
- System settings
- Language settings
- Payment gateway configuration
- Payment method configuration
- OCPP system configuration
- Security settings
- Notification settings
- Maintenance mode settings
- System log settings
- Application logs
- API logs
- OCPP system logs
- Payment gateway technical logs
- Database health logs
- System health checks

## 1.1 Design Objectives

1. Provide reliable operational and financial reports.
2. Keep financial reports separate from operational reports.
3. Support English and Myanmar languages.
4. Provide in-app notifications without push or SMS.
5. Centralize system configuration.
6. Secure payment gateway credentials.
7. Support OCPP 1.6J and 2.0.1.
8. Monitor API, database, OCPP and payment gateway health.
9. Maintain auditability and controlled configuration changes.
10. Support development and testing before production release.

---

# 2. Table Inventory

| No. | Table | Responsibility |
|---:|---|---|
| 1 | `report_definitions` | Report definitions |
| 2 | `report_jobs` | Report generation jobs |
| 3 | `report_exports` | Generated report files |
| 4 | `dashboard_metrics` | Dashboard metric definitions/values |
| 5 | `station_performance_daily` | Daily station performance |
| 6 | `charger_utilization_daily` | Daily charger utilization |
| 7 | `energy_consumption_daily` | Daily energy consumption |
| 8 | `revenue_summary_daily` | Daily revenue summaries |
| 9 | `notification_types` | Notification type definitions |
| 10 | `notification_templates` | Notification templates |
| 11 | `notifications` | User notifications |
| 12 | `notification_reads` | Notification read records |
| 13 | `system_announcements` | System announcements |
| 14 | `notification_preferences` | User notification preferences |
| 15 | `system_settings` | General application settings |
| 16 | `language_settings` | Supported language configuration |
| 17 | `payment_gateway_configs` | Payment gateway configuration |
| 18 | `payment_method_configs` | Payment method configuration |
| 19 | `ocpp_system_configs` | OCPP system configuration |
| 20 | `security_settings` | Security policies |
| 21 | `notification_settings` | Notification system settings |
| 22 | `maintenance_mode_settings` | Maintenance mode settings |
| 23 | `system_log_settings` | Log retention and configuration |
| 24 | `application_logs` | Application technical logs |
| 25 | `api_logs` | API request/response metadata logs |
| 26 | `ocpp_system_logs` | OCPP technical logs |
| 27 | `payment_gateway_logs` | Payment gateway technical logs |
| 28 | `database_health_logs` | Database health monitoring |
| 29 | `system_health_checks` | System component health checks |

**Total Draft Tables: 29**

---

# 3. Reporting Management

## 3.1 report_definitions

**Purpose:** Define available reports and their access requirements.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `report_code` | VARCHAR(80) | Unique report code |
| `report_name` | VARCHAR(150) | Report name |
| `report_category` | VARCHAR(40) | operational / financial / fleet / system |
| `description` | TEXT | Report description |
| `required_permission` | VARCHAR(100) | Required permission |
| `supported_formats` | JSONB | PDF / XLSX / CSV |
| `is_active` | BOOLEAN | Availability |
| `created_at` | TIMESTAMPTZ | Creation time |
| `updated_at` | TIMESTAMPTZ | Update time |

### Business Rules

- Report access is permission-based.
- Operational and financial reports must be separated.
- Fleet Managers can access only their own fleet reports.
- Drivers can access only their own charging history and receipts.
- Site Attendants cannot access financial reports.
- Operators cannot access financial reports unless separately authorized by an explicit Finance permission.
- Root Admin can access all reports.

## 3.2 report_jobs

**Purpose:** Track report generation requests.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `report_definition_id` | UUID | FK to report_definitions |
| `requested_by` | UUID | Requesting user |
| `filter_parameters` | JSONB | Report filters |
| `output_format` | VARCHAR(20) | pdf / xlsx / csv |
| `job_status` | VARCHAR(20) | queued / processing / completed / failed |
| `started_at` | TIMESTAMPTZ | Processing start |
| `completed_at` | TIMESTAMPTZ | Completion time |
| `failure_reason` | TEXT | Failure information |
| `created_at` | TIMESTAMPTZ | Request time |

### Rules

- Report generation may be asynchronous.
- A user can download only reports they are authorized to access.
- Filter parameters must be validated by the backend.
- A report job must retain its requesting user and permission context.
- Long-running reports must not block normal API operations.

## 3.3 report_exports

**Purpose:** Store generated report file references.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `report_job_id` | UUID | FK to report_jobs |
| `file_reference` | TEXT | Secure file reference |
| `file_name` | VARCHAR(255) | Generated filename |
| `mime_type` | VARCHAR(100) | File MIME type |
| `file_size_bytes` | BIGINT | File size |
| `expires_at` | TIMESTAMPTZ | Download expiry |
| `created_at` | TIMESTAMPTZ | Creation time |

### Rules

- Generated files must use secure storage.
- Downloads require authorization.
- Temporary exports may expire automatically.
- Financial report files require Finance permissions.
- Do not expose direct public storage URLs.

## 3.4 dashboard_metrics

**Purpose:** Define metrics used by system dashboards.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `metric_code` | VARCHAR(80) | Unique metric code |
| `metric_name` | VARCHAR(150) | Metric name |
| `metric_category` | VARCHAR(40) | operational / financial / system |
| `description` | TEXT | Metric explanation |
| `unit` | VARCHAR(30) | count / kWh / MMK / percentage |
| `required_permission` | VARCHAR(100) | Access permission |
| `is_active` | BOOLEAN | Active status |
| `created_at` | TIMESTAMPTZ | Creation time |

### Rules

- Dashboard values must respect role and station/fleet scope.
- Financial metrics must not appear in Operations dashboards.
- Metric definitions do not replace source transaction records.
- Dashboard values may be calculated or cached.

---

# 4. Daily Summary Tables

Daily aggregate tables are for reporting and dashboard performance. They do not replace original sessions, payments or meter values.

## 4.1 station_performance_daily

**Purpose:** Store daily station operational performance.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `station_id` | UUID | FK to stations |
| `report_date` | DATE | Reporting date |
| `total_sessions` | INTEGER | Total sessions |
| `completed_sessions` | INTEGER | Completed sessions |
| `failed_sessions` | INTEGER | Failed sessions |
| `interrupted_sessions` | INTEGER | Interrupted sessions |
| `active_minutes` | INTEGER | Total active charging minutes |
| `available_minutes` | INTEGER | Available time |
| `uptime_percentage` | NUMERIC(7,3) | Uptime percentage |
| `calculated_at` | TIMESTAMPTZ | Calculation time |

Recommended unique constraint:

`UNIQUE (station_id, report_date)`

## 4.2 charger_utilization_daily

**Purpose:** Store daily charger utilization.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `charger_id` | UUID | FK to chargers |
| `station_id` | UUID | FK to stations |
| `report_date` | DATE | Reporting date |
| `total_sessions` | INTEGER | Session count |
| `active_minutes` | INTEGER | Charging minutes |
| `available_minutes` | INTEGER | Available minutes |
| `utilization_percentage` | NUMERIC(7,3) | Utilization |
| `calculated_at` | TIMESTAMPTZ | Calculation time |

Recommended unique constraint:

`UNIQUE (charger_id, report_date)`

## 4.3 energy_consumption_daily

**Purpose:** Store daily energy consumption aggregates.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `station_id` | UUID | FK to stations |
| `charger_id` | UUID | Optional FK to chargers |
| `report_date` | DATE | Reporting date |
| `total_energy_kwh` | NUMERIC(16,3) | Energy consumed |
| `session_count` | INTEGER | Number of sessions |
| `calculated_at` | TIMESTAMPTZ | Calculation time |

Recommended unique constraint:

`UNIQUE (station_id, charger_id, report_date)`

Final SQL must handle the optional charger ID correctly when enforcing uniqueness.

## 4.4 revenue_summary_daily

**Purpose:** Store daily financial summary data.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `station_id` | UUID | FK to stations |
| `report_date` | DATE | Reporting date |
| `gross_charging_amount` | NUMERIC(16,2) | Gross charging amount |
| `refund_amount` | NUMERIC(16,2) | Refund amount |
| `gateway_fee_amount` | NUMERIC(16,2) | Gateway fees |
| `net_collected_amount` | NUMERIC(16,2) | Net collected amount |
| `currency_code` | VARCHAR(3) | MMK |
| `calculated_at` | TIMESTAMPTZ | Calculation time |

### Financial Reporting Rules

- Only Finance-authorized users can access this table.
- Operations and Site Attendants cannot access financial summaries.
- Gross revenue and gateway fees must be separately identifiable.
- Partner revenue share is managed by Module 02 agreement/transaction records and related Finance settlement records.
- Daily summaries are derived data and must be reproducible from source financial records.
- Corrections must be traceable; do not silently overwrite source financial transactions.

---

# 5. Notification Management

## 5.1 notification_types

**Purpose:** Define supported notification categories.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `type_code` | VARCHAR(80) | Unique notification code |
| `type_name` | VARCHAR(150) | Display name |
| `category` | VARCHAR(40) | charging / payment / account / system |
| `description` | TEXT | Description |
| `is_active` | BOOLEAN | Active status |
| `created_at` | TIMESTAMPTZ | Creation time |

## 5.2 notification_templates

**Purpose:** Store bilingual notification message templates.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `notification_type_id` | UUID | FK to notification_types |
| `language_code` | VARCHAR(10) | en / my |
| `title_template` | VARCHAR(255) | Notification title |
| `body_template` | TEXT | Notification body |
| `template_version` | INTEGER | Version |
| `is_active` | BOOLEAN | Active status |
| `created_at` | TIMESTAMPTZ | Creation time |
| `updated_at` | TIMESTAMPTZ | Update time |

### Rules

- English is the default language.
- Myanmar is selectable.
- Templates must support variable placeholders.
- Template rendering must safely escape user-provided content.
- Template changes must not rewrite notifications already sent.

## 5.3 notifications

**Purpose:** Store in-app notifications for users.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `user_id` | UUID | FK to users |
| `notification_type_id` | UUID | FK to notification_types |
| `title` | VARCHAR(255) | Rendered title |
| `body` | TEXT | Rendered message |
| `reference_type` | VARCHAR(50) | Related entity type |
| `reference_id` | UUID | Related entity ID |
| `deep_link` | TEXT | Application navigation target |
| `language_code` | VARCHAR(10) | en / my |
| `created_at` | TIMESTAMPTZ | Creation time |
| `expires_at` | TIMESTAMPTZ | Retention expiry |

### Rules

- Driver notifications appear only in the in-app Notification Center.
- No push notification or SMS is included in the current scope.
- Notifications may link to charging sessions, reservations, payments or account pages.
- User must only access their own notifications.
- Notifications are retained for 180 days under the current requirement.
- The notification content should remain understandable even if the referenced record later becomes unavailable.

## 5.4 notification_reads

**Purpose:** Record notification read status.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `notification_id` | UUID | FK to notifications |
| `user_id` | UUID | FK to users |
| `read_at` | TIMESTAMPTZ | Read time |

Recommended unique constraint:

`UNIQUE (notification_id, user_id)`

## 5.5 system_announcements

**Purpose:** Publish system-wide or targeted announcements.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `announcement_code` | VARCHAR(80) | Unique reference |
| `title_en` | VARCHAR(255) | English title |
| `body_en` | TEXT | English content |
| `title_my` | VARCHAR(255) | Myanmar title |
| `body_my` | TEXT | Myanmar content |
| `target_roles` | JSONB | Target roles |
| `starts_at` | TIMESTAMPTZ | Publication start |
| `ends_at` | TIMESTAMPTZ | Publication end |
| `status` | VARCHAR(20) | draft / published / archived |
| `created_by` | UUID | Creator |
| `created_at` | TIMESTAMPTZ | Creation time |

## 5.6 notification_preferences

**Purpose:** Store user notification preferences.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `user_id` | UUID | FK to users |
| `notification_type_id` | UUID | FK to notification_types |
| `in_app_enabled` | BOOLEAN | In-app preference |
| `updated_at` | TIMESTAMPTZ | Update time |

Recommended unique constraint:

`UNIQUE (user_id, notification_type_id)`

### Important Policy

Notification preferences cannot disable mandatory security or critical account notifications where policy requires delivery.

No push or SMS channel is implemented under the current scope.

---

# 6. System Configuration

## 6.1 system_settings

**Purpose:** Store general application configuration.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `setting_key` | VARCHAR(120) | Unique setting key |
| `setting_value` | JSONB | Configuration value |
| `description` | TEXT | Explanation |
| `is_sensitive` | BOOLEAN | Sensitive value flag |
| `updated_by` | UUID | Updating user |
| `updated_at` | TIMESTAMPTZ | Update time |

### Initial Configuration

| Setting | Default |
|---|---|
| Application Name | DGCharge |
| Default Language | English |
| Supported Languages | English, Myanmar |
| Currency | MMK |
| Timezone | Asia/Yangon |
| Character Encoding | UTF-8 |
| Date Format | Configurable |
| Company Information | Configurable |
| Application Logo | Configurable |
| Maintenance Mode | Disabled |

Do not store secrets as plain text in general settings.

## 6.2 language_settings

**Purpose:** Define supported application languages.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `language_code` | VARCHAR(10) | Unique language code |
| `language_name` | VARCHAR(80) | Language name |
| `native_name` | VARCHAR(80) | Native language name |
| `is_default` | BOOLEAN | Default language |
| `is_enabled` | BOOLEAN | Enabled status |
| `created_at` | TIMESTAMPTZ | Creation time |

Initial language configuration:

- `en` – English, default.
- `my` – Myanmar.

Only one language may be the system default.

## 6.3 payment_gateway_configs

**Purpose:** Store payment gateway configuration references.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `provider_code` | VARCHAR(50) | Gateway provider |
| `environment` | VARCHAR(20) | test / live |
| `merchant_reference` | VARCHAR(150) | Merchant reference |
| `credential_secret_reference` | TEXT | Reference to encrypted secret store |
| `callback_url` | TEXT | Callback endpoint |
| `webhook_enabled` | BOOLEAN | Webhook status |
| `is_active` | BOOLEAN | Active status |
| `last_tested_at` | TIMESTAMPTZ | Last connection test |
| `last_test_status` | VARCHAR(30) | Connection test result |
| `updated_by` | UUID | Updating user |
| `updated_at` | TIMESTAMPTZ | Update time |

### KBZPay Rules

- KBZPay is the selected gateway.
- Test and Live modes are supported initially.
- Development and testing use Test mode.
- Live mode is enabled only when real payment processing begins.
- Test mode is removed after launch as a separate configuration/operational task.
- Gateway credentials must be encrypted and masked.
- Never expose credentials through API responses or logs.
- Callback/webhook signatures must be verified.
- A successful callback must be processed idempotently.
- Do not trust client-side payment success claims.

The exact KBZPay API, merchant onboarding and callback requirements must be verified during integration.

## 6.4 payment_method_configs

**Purpose:** Configure supported payment methods.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `payment_method_id` | UUID | FK to Module 04 payment_methods |
| `environment` | VARCHAR(20) | test / live / all |
| `is_enabled` | BOOLEAN | Enabled status |
| `supports_topup` | BOOLEAN | Top-up support |
| `supports_charging` | BOOLEAN | Charging support |
| `configuration` | JSONB | Non-secret method configuration |
| `updated_by` | UUID | Updating user |
| `updated_at` | TIMESTAMPTZ | Update time |

### Payment Method Policy

- Wallet: enabled according to wallet availability.
- KBZPay: gateway integration.
- MPU: POS/terminal integration, subject to provider capability verification.
- Cash: manually recorded and verified.
- Do not assume MPU supports an API workflow until merchant/terminal integration is confirmed.

## 6.5 ocpp_system_configs

**Purpose:** Configure CSMS/OCPP system-wide behavior.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `config_key` | VARCHAR(120) | Unique configuration key |
| `config_value` | JSONB | Configuration value |
| `protocol_version` | VARCHAR(20) | Optional protocol scope |
| `description` | TEXT | Explanation |
| `is_active` | BOOLEAN | Active status |
| `updated_by` | UUID | Updating user |
| `updated_at` | TIMESTAMPTZ | Update time |

### OCPP Configuration

- OCPP 1.6J supported.
- OCPP 2.0.1 supported.
- Separate protocol adapters.
- Shared CSMS core.
- WebSocket communication.
- Simulator testing during development.
- Real charger integration later.
- No simulator vendor selected yet.

Charger-specific OCPP identity and protocol details remain primarily in Module 02 and Module 05. Avoid duplicate authoritative charger records in this configuration table.

## 6.6 security_settings

**Purpose:** Store centrally managed security policies.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `setting_key` | VARCHAR(120) | Unique security setting |
| `setting_value` | JSONB | Security value |
| `description` | TEXT | Explanation |
| `updated_by` | UUID | Updating user |
| `updated_at` | TIMESTAMPTZ | Update time |

### Initial Security Policy

| Policy | Requirement |
|---|---|
| Minimum Password Length | 8 characters |
| Password Complexity | Uppercase, lowercase, number, special character |
| Forced Password Expiry | Not required |
| Failed Login Attempts | 5 |
| Lockout Duration | 15 minutes |
| OTP Lifetime | 10 minutes |
| OTP Use | One-time |
| Access Token Lifetime | 15 minutes |
| Refresh Token Lifetime | 30 days |
| Refresh Token Rotation | Required |
| Driver Trusted Devices | Maximum 3 |
| Driver Active Sessions | One active session |

These values must remain consistent with Module 01 security design.

## 6.7 notification_settings

**Purpose:** Configure global notification behavior.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `setting_key` | VARCHAR(120) | Unique setting |
| `setting_value` | JSONB | Setting value |
| `description` | TEXT | Explanation |
| `updated_by` | UUID | Updating user |
| `updated_at` | TIMESTAMPTZ | Update time |

Initial settings:

- In-app notifications enabled.
- Driver notification retention: 180 days.
- English default template.
- Myanmar translation available.
- Push notifications disabled/not in scope.
- SMS notifications disabled/not in scope.

## 6.8 maintenance_mode_settings

**Purpose:** Control application maintenance mode.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `is_enabled` | BOOLEAN | Maintenance mode |
| `maintenance_message_en` | TEXT | English message |
| `maintenance_message_my` | TEXT | Myanmar message |
| `allowed_roles` | JSONB | Roles allowed during maintenance |
| `starts_at` | TIMESTAMPTZ | Optional start |
| `ends_at` | TIMESTAMPTZ | Optional end |
| `enabled_by` | UUID | Enabling user |
| `updated_at` | TIMESTAMPTZ | Update time |

### Rules

- Only authorized administrators can enable maintenance mode.
- The application must show the configured message.
- Authorized administration and monitoring access may remain available.
- Charging start operations should be safely restricted during maintenance mode.
- Existing charging sessions must not be stopped blindly by enabling maintenance mode.
- Maintenance mode changes must be audited.

## 6.9 system_log_settings

**Purpose:** Configure system log behavior and retention.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `log_category` | VARCHAR(50) | Log category |
| `minimum_level` | VARCHAR(20) | Minimum level |
| `retention_days` | INTEGER | Retention period |
| `is_enabled` | BOOLEAN | Enabled status |
| `updated_by` | UUID | Updating user |
| `updated_at` | TIMESTAMPTZ | Update time |

Log categories include:

- Application Error
- API
- OCPP
- Payment Gateway
- Authentication
- Security
- Database
- Audit

### Rules

- Never log passwords, access tokens, refresh tokens, private keys or full payment credentials.
- Mask sensitive identifiers where necessary.
- Audit logs remain governed by Module 01.
- Technical log retention must be configurable.
- Cleanup must not delete records subject to legal, financial or security retention requirements.

---

# 7. System Logs and Monitoring

Technical logs and financial transaction records must remain separate.

## 7.1 application_logs

**Purpose:** Store application-level technical events.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `log_level` | VARCHAR(20) | debug / info / warning / error / critical |
| `service_name` | VARCHAR(100) | Service |
| `event_code` | VARCHAR(100) | Event code |
| `message` | TEXT | Log message |
| `context_data` | JSONB | Sanitized context |
| `occurred_at` | TIMESTAMPTZ | Event time |

## 7.2 api_logs

**Purpose:** Record API request and response metadata.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `request_id` | UUID | Request correlation ID |
| `user_id` | UUID | Optional FK to users |
| `http_method` | VARCHAR(10) | GET / POST / PUT / DELETE |
| `endpoint` | TEXT | API endpoint |
| `http_status` | INTEGER | Response status |
| `duration_ms` | INTEGER | Request duration |
| `client_ip_reference` | TEXT | Controlled IP reference |
| `user_agent` | TEXT | Client information |
| `occurred_at` | TIMESTAMPTZ | Request time |

### Rules

- Do not store authorization headers.
- Do not store request passwords or OTP values.
- Do not store full sensitive payment payloads.
- Avoid logging unnecessary personal information.
- Apply appropriate access and retention restrictions.

## 7.3 ocpp_system_logs

**Purpose:** Store OCPP/CSMS technical logs.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `charger_id` | UUID | Optional FK to chargers |
| `protocol_version` | VARCHAR(20) | OCPP 1.6J / 2.0.1 |
| `connection_id` | UUID | Optional connection reference |
| `message_type` | VARCHAR(50) | OCPP message type |
| `direction` | VARCHAR(20) | inbound / outbound |
| `log_level` | VARCHAR(20) | Log level |
| `message_summary` | TEXT | Sanitized summary |
| `correlation_id` | VARCHAR(120) | Correlation reference |
| `occurred_at` | TIMESTAMPTZ | Event time |

### Rules

- OCPP protocol messages and CSMS logs must have traceable correlation references.
- Avoid duplicating full raw OCPP messages unnecessarily.
- Raw protocol message storage remains governed by Module 05 `ocpp_messages`.
- This table is for technical monitoring and diagnostic summaries.

## 7.4 payment_gateway_logs

**Purpose:** Store payment gateway technical integration logs.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `provider_code` | VARCHAR(50) | Provider |
| `payment_id` | UUID | Optional FK to payments |
| `gateway_transaction_id` | UUID | Optional FK to gateway transaction |
| `event_type` | VARCHAR(50) | Request / callback / error |
| `log_level` | VARCHAR(20) | Log level |
| `message` | TEXT | Sanitized message |
| `correlation_id` | VARCHAR(120) | Trace reference |
| `occurred_at` | TIMESTAMPTZ | Event time |

### Rules

- This table contains technical integration logs only.
- Module 04 owns actual payment and gateway transaction records.
- Never store secret credentials or unmasked sensitive payment data.
- Callback processing must be traceable without duplicating the authoritative transaction record.

## 7.5 database_health_logs

**Purpose:** Store database health and performance observations.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `database_name` | VARCHAR(120) | Database identifier |
| `metric_name` | VARCHAR(100) | Health metric |
| `metric_value` | NUMERIC(18,4) | Metric value |
| `metric_unit` | VARCHAR(30) | Unit |
| `health_status` | VARCHAR(20) | healthy / warning / critical |
| `observed_at` | TIMESTAMPTZ | Observation time |

Possible metrics:

- Database connection count
- Connection pool utilization
- Query duration
- Database size
- Replication health, if configured
- Backup job status, if integrated

## 7.6 system_health_checks

**Purpose:** Store service and infrastructure health check results.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `component_name` | VARCHAR(100) | API / Database / OCPP / Payment Gateway |
| `check_type` | VARCHAR(50) | health / connectivity / readiness |
| `health_status` | VARCHAR(20) | healthy / degraded / unavailable |
| `response_time_ms` | INTEGER | Check duration |
| `details` | JSONB | Sanitized health details |
| `checked_at` | TIMESTAMPTZ | Check time |

### Monitoring Scope

- API service health
- PostgreSQL health
- OCPP CSMS health
- Payment gateway connectivity
- Background job health
- Storage availability where applicable

A health check must not expose secrets or internal infrastructure details to unauthorized users.

---

# 8. Report Categories

## 8.1 Operational Reports

- Station Performance Report
- Charger Utilization Report
- Energy Consumption Report
- Charging Session Report
- Charger Offline Report
- Fault Report
- Maintenance Report
- Attendant Activity Report

## 8.2 Financial Reports

- Charging Revenue Report
- Wallet Transaction Report
- Payment Collection Report
- Gateway Transaction Report
- Refund Report
- Cash Collection Report
- Fleet Wallet Report
- Partner Revenue Share Report

Financial reports require Finance permissions.

## 8.3 Fleet Reports

- Fleet Charging Summary
- Driver Charging History
- Fleet Allowance Usage
- Company Wallet Usage
- Vehicle Charging Summary

Fleet Managers can view only their own fleet information.

## 8.4 System Reports

- User Activity Report
- Authentication Events
- API Error Summary
- OCPP Communication Summary
- Payment Gateway Error Summary
- Database Health Summary

Sensitive security logs require explicit permissions.

---

# 9. Dashboard Access Matrix

| Dashboard | Root Admin | Operations | Finance | Fleet Manager | Site Attendant | Driver |
|---|---|---|---|---|---|---|
| System Overview | Yes | Authorized | No | No | No | No |
| Station Operations | All | Assigned scope | No | No | Assigned station | No |
| Charger Status | All | Assigned scope | No | No | Assigned station | Public availability only |
| Maintenance | All | Authorized scope | No | No | Report fault only | No |
| Financial Dashboard | Yes | No | Authorized | Own fleet financial scope | No | Own wallet only |
| Fleet Dashboard | All | Authorized if needed | Authorized financial scope | Own fleet | No | Own information |
| Personal Dashboard | All | Authorized | Authorized | Own account | Own account | Own account |
| System Health | All | Authorized technical scope | Payment health as authorized | No | No | No |

All access must be enforced through backend permissions and data-scope checks.

---

# 10. Data Retention

| Data | Proposed Policy |
|---|---|
| Driver in-app notifications | 180 days |
| Temporary report exports | Configurable expiry |
| Application logs | Configurable |
| API logs | Configurable |
| OCPP technical logs | Configurable |
| Payment gateway logs | Configurable |
| Database health logs | Configurable |
| System health checks | Configurable |
| Audit logs | Module 01 policy |
| Financial transaction records | Module 04 financial retention policy |
| Charging session history | Module 05 retention policy |

Retention periods for financial, audit and security records must be finalized according to applicable business and legal requirements. Do not apply ordinary log cleanup to immutable financial/audit records.

---

# 11. Recommended Indexes and Constraints

| Table | Recommended Index / Constraint |
|---|---|
| report_definitions | Unique report_code |
| report_jobs | requested_by + created_at |
| report_jobs | job_status + created_at |
| report_exports | report_job_id |
| dashboard_metrics | Unique metric_code |
| station_performance_daily | Unique station_id + report_date |
| charger_utilization_daily | Unique charger_id + report_date |
| energy_consumption_daily | station_id + report_date |
| revenue_summary_daily | station_id + report_date |
| notification_types | Unique type_code |
| notification_templates | notification_type_id + language_code + template_version |
| notifications | user_id + created_at |
| notifications | user_id + expires_at |
| notification_reads | Unique notification_id + user_id |
| system_announcements | status + starts_at + ends_at |
| notification_preferences | Unique user_id + notification_type_id |
| system_settings | Unique setting_key |
| language_settings | Unique language_code |
| payment_gateway_configs | provider_code + environment |
| payment_method_configs | payment_method_id + environment |
| ocpp_system_configs | config_key |
| security_settings | Unique setting_key |
| notification_settings | Unique setting_key |
| maintenance_mode_settings | updated_at |
| system_log_settings | Unique log_category |
| application_logs | occurred_at + log_level |
| api_logs | occurred_at + http_status |
| ocpp_system_logs | charger_id + occurred_at |
| payment_gateway_logs | payment_id + occurred_at |
| database_health_logs | database_name + observed_at |
| system_health_checks | component_name + checked_at |

### Additional Considerations

- Large log tables may require time-based partitioning.
- Daily aggregate tables should have unique business keys.
- Report access must be validated at download time.
- Avoid duplicate report generation for identical requests where practical.
- Configuration changes should be audited.
- Sensitive settings must use encrypted secret storage references.
- All timestamps should use `TIMESTAMPTZ` and be stored consistently in UTC; application displays Asia/Yangon time.

---

# 12. Cross-Module Dependencies

| Module | Dependency |
|---|---|
| Module 01 – Core System | Users, roles, permissions, audit logs, security events |
| Module 02 – Station & Charger | Stations, chargers, connectors, tariffs, revenue share |
| Module 03 – Fleet & Driver | Fleets, drivers, vehicles, allowances |
| Module 04 – Wallet & Payment | Wallets, payments, gateway transactions, refunds, cash collections |
| Module 05 – Charging Session & OCPP | Sessions, reservations, receipts, meter values, OCPP messages |
| Module 06 – Operations & Maintenance | Alerts, fault reports, maintenance, attendant actions |

### Ownership Rules

- Module 07 owns report definitions, report jobs and exports.
- Module 07 owns dashboard metric definitions and daily reporting aggregates.
- Module 07 owns notifications, templates and preferences.
- Module 07 owns system-wide configuration.
- Module 07 owns technical monitoring log structures defined here.
- Module 01 remains the owner of immutable audit logs and security events.
- Module 04 remains the owner of financial transaction records.
- Module 05 remains the owner of raw OCPP messages and charging meter data.
- Module 06 remains the owner of operational alerts and maintenance records.

### Important Duplicate Prevention

`payment_gateway_logs` is a technical diagnostic record. It must not duplicate `payment_gateway_transactions`.

`ocpp_system_logs` is a diagnostic summary. It must not replace `ocpp_messages`.

`revenue_summary_daily` is a reporting aggregate. It must not replace wallet or payment ledger records.

---

# 13. Security Requirements

1. Enforce report permissions on the backend.
2. Enforce station and fleet data scope.
3. Restrict financial reports to Finance-authorized roles.
4. Restrict security logs to authorized administrators.
5. Encrypt gateway credentials.
6. Mask secrets in all configuration screens.
7. Validate gateway callbacks and signatures.
8. Do not log passwords, OTPs, access tokens or refresh tokens.
9. Do not expose report files through public URLs.
10. Apply file expiry and access checks.
11. Audit system configuration changes.
12. Restrict maintenance mode changes.
13. Prevent unauthorized changes to security policies.
14. Retain audit and financial records according to their own policies.
15. Protect log records from unauthorized modification.
16. Ensure notification ownership is checked before read/download actions.

---

# 14. Testing Strategy

Testing will be performed after implementation begins.

## 14.1 Reporting Tests

- Create report definition.
- Generate PDF report.
- Generate XLSX report.
- Generate CSV report.
- Validate report filters.
- Validate report permissions.
- Validate fleet data scope.
- Validate financial report restrictions.
- Validate temporary export expiry.

## 14.2 Notification Tests

- Create notification template.
- Send English notification.
- Send Myanmar notification.
- Open Notification Center.
- Mark notification as read.
- Check unread count.
- Check deep link.
- Verify 180-day retention.
- Verify unauthorized users cannot access another user's notification.

## 14.3 Configuration Tests

- Change default language.
- Change supported language settings.
- Update general settings.
- Update KBZPay Test configuration.
- Verify secret masking.
- Test gateway connectivity.
- Verify Live mode access restrictions.
- Update OCPP configuration.
- Enable and disable maintenance mode.
- Verify audit trail for changes.

## 14.4 Monitoring Tests

- API unavailable.
- Database unavailable.
- OCPP CSMS unavailable.
- Gateway connection failure.
- Slow API response.
- Database connection pool saturation.
- Background job failure.
- Log retention cleanup.

## 14.5 Security Tests

- Unauthorized report access.
- Unauthorized financial dashboard access.
- Cross-fleet data access.
- Cross-station data access.
- Sensitive configuration exposure.
- Log secret leakage.
- Unauthorized maintenance mode changes.
- Unauthorized security setting changes.

---

# 15. Items Requiring Final Refinement

The following items are not yet final implementation decisions:

1. Exact report catalog and report filters.
2. PDF/XLSX/CSV formatting standards.
3. Report export retention period.
4. Daily aggregation schedule and timezone boundaries.
5. Dashboard metric calculation rules.
6. Exact financial summary formulas and refund treatment.
7. Technical log retention periods.
8. Log partitioning and archival strategy.
9. Health-check intervals and alert thresholds.
10. Secret manager/encryption implementation.
11. Exact KBZPay integration configuration.
12. MPU terminal integration capability.
13. Maintenance mode behavior for existing active sessions.
14. System announcement targeting rules.
15. Notification template version management.
16. Whether `dashboard_metrics` stores only definitions or also cached values.
17. Whether daily aggregates require a processing status or reconciliation table.

These items must be resolved during final consolidation and implementation planning.

---

# 16. Review Status

**Module 07 – Initial Design Draft Completed.**

Pending:

- Final cross-module ownership validation.
- Foreign key validation.
- Business logic validation.
- Security and performance validation.
- Master ERD consolidation.

Not yet performed:

- SQL migrations
- Database creation
- Report implementation
- Notification implementation
- Gateway integration
- OCPP configuration implementation
- Monitoring implementation
- Security testing
- Load testing

---

**End of Module 07 Documentation**
