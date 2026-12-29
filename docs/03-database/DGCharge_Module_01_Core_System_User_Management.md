# DGCharge Database Design

## Module 01 -- Core System & User Management

**Document status:** Draft\
**Module:** 01 of 07\
**Project:** DGCharge -- New Project from Scratch\
**Database target:** PostgreSQL 18\
**Review status:** Design Review -- Passed with Refinements

> This document belongs exclusively to the new DGCharge project. It does
> not reuse the codebase or database schema of `ev-charging-backend`. No
> SQL implementation or database creation is included in this document.

## 1. Module Overview

Module 01 provides the shared identity, authentication, authorization,
security, and audit foundation for the DGCharge Web and Mobile
Applications.

It covers:

-   Common user accounts and profile information
-   Role-Based Access Control (RBAC)
-   User-specific permission overrides
-   Station and fleet access assignments
-   Login sessions and trusted devices
-   Device-based authentication support
-   SMS OTP verification and password recovery
-   Login history, security events, and audit logs

## 2. Table Inventory

    No. Table                         Responsibility
  ----- ----------------------------- ---------------------------------
      1 `users`                       Common user account
      2 `user_profiles`               Personal profile
      3 `user_preferences`            Language and timezone
      4 `user_status_history`         Account status history
      5 `roles`                       Role definitions
      6 `permissions`                 Permission definitions
      7 `role_permissions`            Role-to-permission mapping
      8 `user_roles`                  User role assignments
      9 `user_permission_overrides`   Individual allow/deny overrides
     10 `user_station_assignments`    Station access assignments
     11 `user_fleet_assignments`      Fleet access assignments
     12 `user_sessions`               Authenticated sessions
     13 `user_devices`                Registered and trusted devices
     14 `device_credentials`          Device public credentials
     15 `otp_verifications`           SMS OTP records
     16 `login_history`               Login activity
     17 `security_events`             Security event records
     18 `password_reset_tokens`       Password reset records
     19 `audit_logs`                  System audit trail

**Draft table count: 19.**

## 3. Table Dictionary

The following definitions are logical design proposals. Exact SQL types,
constraints, indexes, and migration order will be finalized during SQL
schema development.

### 3.1 `users`

**Purpose:** Central login account for DGCharge users.

  -----------------------------------------------------------------------
  Column                  Proposed type           Constraint /
                                                  description
  ----------------------- ----------------------- -----------------------
  `id`                    UUID                    Primary key

  `username`              VARCHAR(100)            Optional; unique when
                                                  present

  `phone`                 VARCHAR(30)             Required; unique login
                                                  identifier

  `email`                 VARCHAR(255)            Optional; unique when
                                                  present

  `password_hash`         TEXT                    Password hash only

  `status`                VARCHAR(20)             `pending`, `active`,
                                                  `inactive`, `suspended`

  `phone_verified_at`     TIMESTAMPTZ             Phone verification time

  `email_verified_at`     TIMESTAMPTZ             Email verification time

  `last_login_at`         TIMESTAMPTZ             Last successful login

  `created_at`            TIMESTAMPTZ             Creation timestamp

  `updated_at`            TIMESTAMPTZ             Last update timestamp

  `deleted_at`            TIMESTAMPTZ             Optional soft-delete
                                                  timestamp
  -----------------------------------------------------------------------

**Rules** - This is the common account table for staff, drivers, fleet
managers, and site attendants. - A user may have multiple staff roles
where permitted. - Passwords must never be stored in plaintext. -
Account deactivation and suspension are distinct states. - Phone number
is the primary login identifier under the current design.

### 3.2 `user_profiles`

**Purpose:** Personal information kept separate from authentication
credentials.

  Column            Proposed type   Constraint / description
  ----------------- --------------- --------------------------
  `id`              UUID            Primary key
  `user_id`         UUID            FK to `users.id`; unique
  `full_name`       VARCHAR(200)    Required
  `profile_photo`   TEXT            Optional
  `date_of_birth`   DATE            Optional
  `created_at`      TIMESTAMPTZ     Creation timestamp
  `updated_at`      TIMESTAMPTZ     Last update timestamp

Relationship: `users` 1:0..1 `user_profiles`.

### 3.3 `user_preferences`

**Purpose:** User-specific display and localization preferences.

  Column         Proposed type   Constraint / description
  -------------- --------------- -----------------------------------
  `id`           UUID            Primary key
  `user_id`      UUID            FK to `users.id`; unique
  `language`     VARCHAR(10)     Default `en`; supports `en`, `my`
  `timezone`     VARCHAR(50)     Default `Asia/Yangon`
  `created_at`   TIMESTAMPTZ     Creation timestamp
  `updated_at`   TIMESTAMPTZ     Last update timestamp

English is the application default. Users may select Myanmar.

### 3.4 `user_status_history`

**Purpose:** Preserve account status changes and their reasons.

  Column         Proposed type   Constraint / description
  -------------- --------------- --------------------------
  `id`           UUID            Primary key
  `user_id`      UUID            FK to `users.id`
  `old_status`   VARCHAR(20)     Previous status
  `new_status`   VARCHAR(20)     New status
  `reason`       TEXT            Reason for change
  `changed_by`   UUID            FK to `users.id`
  `changed_at`   TIMESTAMPTZ     Change timestamp

### 3.5 `roles`

**Purpose:** Define assignable staff roles.

  Column             Proposed type   Constraint / description
  ------------------ --------------- --------------------------
  `id`               UUID            Primary key
  `role_code`        VARCHAR(50)     Unique code
  `role_name`        VARCHAR(100)    Required display name
  `description`      TEXT            Optional
  `is_system_role`   BOOLEAN         Default true
  `status`           VARCHAR(20)     Active/inactive
  `created_at`       TIMESTAMPTZ     Creation timestamp
  `updated_at`       TIMESTAMPTZ     Last update timestamp

Initial staff roles: - `admin` -- Root Administrator - `operator` --
Operations - `finance_operator` - `finance_officer` - `site_attendant`

Fleet Manager and Driver are represented through their account/profile
and membership relationships, not automatically as DGCharge staff roles.

### 3.6 `permissions`

**Purpose:** Define module-level and action-level permissions.

  ------------------------------------------------------------------------------------------
  Column                  Proposed type           Constraint / description
  ----------------------- ----------------------- ------------------------------------------
  `id`                    UUID                    Primary key

  `permission_code`       VARCHAR(100)            Unique permission code

  `module_code`           VARCHAR(50)             Owning module

  `action_code`           VARCHAR(50)             For example
                                                  view/create/update/delete/approve/export

  `description`           TEXT                    Optional description

  `created_at`            TIMESTAMPTZ             Creation timestamp
  ------------------------------------------------------------------------------------------

Examples: `station.view`, `station.create`, `charger.update`,
`finance.view`, `finance.topup.approve`, `finance.refund.approve`.

### 3.7 `role_permissions`

**Purpose:** Map default permissions to roles.

  Column            Proposed type   Constraint / description
  ----------------- --------------- --------------------------
  `id`              UUID            Primary key
  `role_id`         UUID            FK to `roles.id`
  `permission_id`   UUID            FK to `permissions.id`
  `created_at`      TIMESTAMPTZ     Creation timestamp

Unique constraint: (`role_id`, `permission_id`).

### 3.8 `user_roles`

**Purpose:** Assign one or more roles to a user.

  Column          Proposed type   Constraint / description
  --------------- --------------- --------------------------
  `id`            UUID            Primary key
  `user_id`       UUID            FK to `users.id`
  `role_id`       UUID            FK to `roles.id`
  `assigned_by`   UUID            FK to `users.id`
  `assigned_at`   TIMESTAMPTZ     Assignment timestamp
  `expires_at`    TIMESTAMPTZ     Optional expiry

The design supports multiple roles. Active duplicate assignments must be
prevented. Revocation/history handling will be finalized in the SQL
design.

### 3.9 `user_permission_overrides`

**Purpose:** Allow Root Administrator to apply individual allow/deny
overrides.

  Column            Proposed type   Constraint / description
  ----------------- --------------- --------------------------
  `id`              UUID            Primary key
  `user_id`         UUID            FK to `users.id`
  `permission_id`   UUID            FK to `permissions.id`
  `effect`          VARCHAR(10)     `allow` or `deny`
  `reason`          TEXT            Required reason
  `created_by`      UUID            FK to `users.id`
  `created_at`      TIMESTAMPTZ     Creation timestamp
  `expires_at`      TIMESTAMPTZ     Optional expiry

**Non-overridable rule:** Operations users must not access Finance data.
A user-specific override must never bypass the mandatory
Operations/Finance separation.

### 3.10 `user_station_assignments`

**Purpose:** Assign staff users to stations.

  Column          Proposed type   Constraint / description
  --------------- --------------- -------------------------------
  `id`            UUID            Primary key
  `user_id`       UUID            FK to `users.id`
  `station_id`    UUID            FK to Module 02 `stations.id`
  `assigned_by`   UUID            FK to `users.id`
  `assigned_at`   TIMESTAMPTZ     Assignment timestamp
  `revoked_at`    TIMESTAMPTZ     Optional revocation timestamp

Operations and Finance station scope may be `all` or `assigned`,
according to their authorized configuration. Site Attendants are
restricted to assigned stations.

### 3.11 `user_fleet_assignments`

**Purpose:** Scope authorized staff access to fleets.

  Column          Proposed type   Constraint / description
  --------------- --------------- -------------------------------
  `id`            UUID            Primary key
  `user_id`       UUID            FK to `users.id`
  `fleet_id`      UUID            FK to Module 03 `fleets.id`
  `assigned_by`   UUID            FK to `users.id`
  `assigned_at`   TIMESTAMPTZ     Assignment timestamp
  `revoked_at`    TIMESTAMPTZ     Optional revocation timestamp

Finance may have an independent fleet scope. Backend authorization must
enforce the scope on every applicable request.

### 3.12 `user_sessions`

**Purpose:** Track authenticated sessions and refresh-token lifecycle.

  Column                 Proposed type   Constraint / description
  ---------------------- --------------- -----------------------------------
  `id`                   UUID            Primary key
  `user_id`              UUID            FK to `users.id`
  `device_id`            UUID            FK to `user_devices.id`; nullable
  `refresh_token_hash`   TEXT            Hashed refresh token
  `ip_address`           INET            Client IP address
  `user_agent`           TEXT            Client/device information
  `created_at`           TIMESTAMPTZ     Session creation
  `expires_at`           TIMESTAMPTZ     Expiry timestamp
  `revoked_at`           TIMESTAMPTZ     Optional revocation
  `last_used_at`         TIMESTAMPTZ     Last activity

Current security settings: - Access token lifetime: 15 minutes. -
Refresh token lifetime: 30 days, with rotation and reuse detection. -
One active login session per Driver account. A new login closes the
previous active session. - These settings should be configurable where
the system security policy permits.

### 3.13 `user_devices`

**Purpose:** Register and manage trusted devices.

  Column                Proposed type   Constraint / description
  --------------------- --------------- --------------------------
  `id`                  UUID            Primary key
  `user_id`             UUID            FK to `users.id`
  `device_identifier`   VARCHAR(255)    Unique device reference
  `device_name`         VARCHAR(150)    Device display name
  `platform`            VARCHAR(30)     Android/iOS/Web
  `trusted_at`          TIMESTAMPTZ     Trust registration time
  `trust_expires_at`    TIMESTAMPTZ     Trust expiry
  `revoked_at`          TIMESTAMPTZ     Optional revocation
  `created_at`          TIMESTAMPTZ     Creation timestamp

A Driver account may register up to three trusted devices. Only one
active login session is permitted at a time under the current policy.

### 3.14 `device_credentials`

**Purpose:** Store public-key credentials used for device-based
authentication.

  Column              Proposed type   Constraint / description
  ------------------- --------------- --------------------------
  `id`                UUID            Primary key
  `device_id`         UUID            FK to `user_devices.id`
  `public_key`        TEXT            Public key only
  `key_algorithm`     VARCHAR(50)     Key algorithm
  `key_fingerprint`   VARCHAR(255)    Unique key fingerprint
  `created_at`        TIMESTAMPTZ     Creation timestamp
  `revoked_at`        TIMESTAMPTZ     Optional revocation

Private keys and biometric data must remain on the device, protected by
Android Keystore or iOS Keychain. They must not be uploaded to or stored
in the DGCharge database.

### 3.15 `otp_verifications`

**Purpose:** Track SMS OTP verification requests.

  ------------------------------------------------------------------------------------------
  Column                  Proposed type           Constraint / description
  ----------------------- ----------------------- ------------------------------------------
  `id`                    UUID                    Primary key

  `user_id`               UUID                    FK to `users.id`; nullable for
                                                  registration

  `phone`                 VARCHAR(30)             Target phone number

  `otp_hash`              TEXT                    Hashed OTP

  `purpose`               VARCHAR(50)             Registration/device/phone/reset/security
                                                  purpose

  `expires_at`            TIMESTAMPTZ             Expiry timestamp

  `verified_at`           TIMESTAMPTZ             Verification timestamp

  `attempt_count`         INTEGER                 Verification attempts

  `created_at`            TIMESTAMPTZ             Creation timestamp
  ------------------------------------------------------------------------------------------

OTP policy: 10-minute lifetime, one-time use, and rate limiting. OTP is
used for password reset, new-device registration when required,
phone-number change, and suspicious-login verification.

### 3.16 `login_history`

**Purpose:** Keep a history of login and logout outcomes.

  ------------------------------------------------------------------------
  Column                  Proposed type           Constraint / description
  ----------------------- ----------------------- ------------------------
  `id`                    UUID                    Primary key

  `user_id`               UUID                    FK to `users.id`;
                                                  nullable for unknown
                                                  account attempts

  `device_id`             UUID                    FK to `user_devices.id`;
                                                  nullable

  `event_type`            VARCHAR(30)             Login
                                                  success/failure/logout

  `ip_address`            INET                    Source IP

  `user_agent`            TEXT                    Client details

  `created_at`            TIMESTAMPTZ             Event timestamp
  ------------------------------------------------------------------------

### 3.17 `security_events`

**Purpose:** Record security-relevant events for monitoring and
investigation.

  Column          Proposed type   Constraint / description
  --------------- --------------- -----------------------------------
  `id`            UUID            Primary key
  `user_id`       UUID            FK to `users.id`; nullable
  `device_id`     UUID            FK to `user_devices.id`; nullable
  `event_type`    VARCHAR(60)     Event identifier
  `severity`      VARCHAR(20)     Low/medium/high/critical
  `description`   TEXT            Event details
  `ip_address`    INET            Source IP
  `created_at`    TIMESTAMPTZ     Event timestamp

Examples include suspicious login, account lockout, new-device
registration, and device revocation.

### 3.18 `password_reset_tokens`

**Purpose:** Track password reset requests securely.

  Column         Proposed type   Constraint / description
  -------------- --------------- --------------------------
  `id`           UUID            Primary key
  `user_id`      UUID            FK to `users.id`
  `token_hash`   TEXT            Hashed reset token
  `expires_at`   TIMESTAMPTZ     Expiry timestamp
  `used_at`      TIMESTAMPTZ     Consumption timestamp
  `created_at`   TIMESTAMPTZ     Creation timestamp

After a password reset, other active sessions must be revoked according
to the confirmed security policy. Root Administrator may also reset
staff passwords.

### 3.19 `audit_logs`

**Purpose:** Provide an audit trail for important system changes and
administrative actions.

  -----------------------------------------------------------------------
  Column                  Proposed type           Constraint /
                                                  description
  ----------------------- ----------------------- -----------------------
  `id`                    UUID                    Primary key

  `actor_user_id`         UUID                    FK to `users.id`;
                                                  nullable for system
                                                  actions

  `action`                VARCHAR(100)            Action performed

  `entity_type`           VARCHAR(100)            Entity/table category

  `entity_id`             UUID                    Related record
                                                  identifier

  `old_values`            JSONB                   Previous values, with
                                                  sensitive data excluded

  `new_values`            JSONB                   New values, with
                                                  sensitive data excluded

  `ip_address`            INET                    Source IP

  `created_at`            TIMESTAMPTZ             Audit timestamp
  -----------------------------------------------------------------------

Audit records must be append-only for normal application users.
Passwords, secrets, tokens, and sensitive payment information must never
be written into audit payloads.

## 4. Relationships

  Parent           Child                         Relationship
  ---------------- ----------------------------- --------------
  `users`          `user_profiles`               1 to 0..1
  `users`          `user_preferences`            1 to 0..1
  `users`          `user_status_history`         1 to many
  `users`          `user_roles`                  1 to many
  `roles`          `user_roles`                  1 to many
  `roles`          `role_permissions`            1 to many
  `permissions`    `role_permissions`            1 to many
  `users`          `user_permission_overrides`   1 to many
  `permissions`    `user_permission_overrides`   1 to many
  `users`          `user_station_assignments`    1 to many
  `users`          `user_fleet_assignments`      1 to many
  `users`          `user_sessions`               1 to many
  `users`          `user_devices`                1 to many
  `user_devices`   `device_credentials`          1 to many
  `users`          `otp_verifications`           1 to many
  `users`          `login_history`               1 to many
  `users`          `security_events`             1 to many
  `users`          `password_reset_tokens`       1 to many
  `users`          `audit_logs`                  1 to many

Cross-module references: - `user_station_assignments.station_id`
references Module 02 `stations.id`. - `user_fleet_assignments.fleet_id`
references Module 03 `fleets.id`. - `user_sessions.device_id` references
Module 01 `user_devices.id`.

## 5. ERD Diagram

``` mermaid
erDiagram
    USERS ||--o| USER_PROFILES : has
    USERS ||--o| USER_PREFERENCES : has
    USERS ||--o{ USER_STATUS_HISTORY : changes
    USERS ||--o{ USER_ROLES : assigned
    ROLES ||--o{ USER_ROLES : contains
    ROLES ||--o{ ROLE_PERMISSIONS : grants
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : maps
    USERS ||--o{ USER_PERMISSION_OVERRIDES : overrides
    PERMISSIONS ||--o{ USER_PERMISSION_OVERRIDES : controls
    USERS ||--o{ USER_STATION_ASSIGNMENTS : assigned
    USERS ||--o{ USER_FLEET_ASSIGNMENTS : assigned
    USERS ||--o{ USER_SESSIONS : creates
    USERS ||--o{ USER_DEVICES : registers
    USER_DEVICES ||--o{ DEVICE_CREDENTIALS : owns
    USERS ||--o{ OTP_VERIFICATIONS : verifies
    USERS ||--o{ LOGIN_HISTORY : logs
    USERS ||--o{ SECURITY_EVENTS : generates
    USERS ||--o{ PASSWORD_RESET_TOKENS : requests
    USERS ||--o{ AUDIT_LOGS : performs
```

## 6. Access Control and Security Rules

  -----------------------------------------------------------------------
  Account / Role                      Access scope
  ----------------------------------- -----------------------------------
  Root Administrator                  All application resources

  Operations                          Operational data within assigned or
                                      all-station scope; no Finance data

  Finance Operator                    Authorized finance functions and
                                      assigned finance scope

  Finance Officer                     Finance review and approval
                                      functions within scope

  Site Attendant                      Assigned stations and explicitly
                                      permitted attendant actions

  Fleet Manager                       Own fleet only

  Driver                              Own account, vehicles, sessions,
                                      and permitted personal data
  -----------------------------------------------------------------------

Mandatory rules: 1. Every protected backend API must enforce
authentication and authorization. 2. Hiding a frontend menu is not a
security control. 3. Finance separation cannot be bypassed by
user-specific permission overrides. 4. Revoked sessions and devices must
no longer authenticate. 5. OTP and password-reset secrets must be stored
as hashes. 6. Audit logs must not be editable by ordinary application
users. 7. Authorization must evaluate account status, session validity,
role permissions, user overrides, data scope, and action permission. 8.
Biometric matching is performed locally by the device; DGCharge stores
no biometric template.

## 7. Recommended Indexes and Constraints

  Table                 Recommended index / constraint
  --------------------- --------------------------------------------------
  `users`               Unique phone
  `users`               Partial unique email when not null
  `users`               Partial unique username when not null
  `user_roles`          Index and active uniqueness on user/role
  `role_permissions`    Unique (`role_id`, `permission_id`)
  `user_sessions`       Index (`user_id`, `expires_at`)
  `user_devices`        Index (`user_id`, `revoked_at`)
  `otp_verifications`   Index (`phone`, `purpose`, `expires_at`)
  `login_history`       Index (`user_id`, `created_at`)
  `security_events`     Index (`severity`, `created_at`)
  `audit_logs`          Index (`entity_type`, `entity_id`, `created_at`)

Further indexes, partial indexes, check constraints, retention rules,
and concurrency protections will be finalized during SQL implementation.

## 8. Cross-Module Dependencies

  -----------------------------------------------------------------------
  Module                              Dependency
  ----------------------------------- -----------------------------------
  Module 02 -- Station & Charger      Station assignment references

  Module 03 -- Fleet & Driver         Fleet assignment and driver account
                                      references

  Module 04 -- Wallet & Payment       Finance role and permission
                                      enforcement

  Module 05 -- Charging & OCPP        User/session identity references

  Module 06 -- Operations &           Site Attendant account and audit
  Maintenance                         references

  Module 07 -- Reports &              Audit and security reporting
  Configuration                       
  -----------------------------------------------------------------------

## 9. Design Decisions and Items to Refine

Confirmed design principles: - Common user account model. - Multi-role
assignment support. - Role permissions plus user-specific allow/deny
overrides. - Mandatory Finance/Operations separation. - Trusted-device
and device-public-key authentication design. - OTP and reset-token
hashing. - Append-only audit trail for normal application users. -
English default and Myanmar selectable.

Implementation refinements: - Decide whether staff and driver session
limits differ; the one-active-session rule is currently explicitly
confirmed for Driver accounts. - Define exact role-assignment
revocation/history columns and partial unique indexes. - Confirm
account-specific requirements for email/username uniqueness and
phone-number change workflow. - Define retention periods for login
history, security events, and audit logs. - Define the exact permission
catalogue and role-permission matrix before seed data is finalized.

## 10. Review Status

**Module 01: Design Review -- Passed with Refinements.**

This is a design document, not evidence of completed implementation. SQL
migrations, database creation, API integration, authentication tests,
security tests, and performance tests have not yet been performed.

**Next document:** Module 02 -- Station & Charger Management ERD
Documentation.
