# DGCharge Database Design

## Module 03 -- Fleet & Driver Management

**Document status:** Draft\
**Module:** 03 of 07\
**Project:** DGCharge -- New Project from Scratch\
**Database target:** PostgreSQL 18 + PostGIS\
**Review status:** Design Review -- Passed with Refinements

> This document is for the new DGCharge project only. It does not reuse
> the existing `ev-charging-backend` codebase or database schema. This
> is a logical database design document; no SQL migrations or database
> creation have been performed.

## 1. Module Overview

Module 03 manages fleet companies, fleet managers, fleet drivers,
individual drivers, vehicles, driver-to-vehicle assignments, driver
account lifecycle requests, and company charging allowances.

The module supports two driver categories: - **Individual Driver:**
Registers and manages their own vehicles and pays using their personal
wallet or other supported payment methods. - **Fleet Driver:** Belongs
to a fleet, uses fleet-assigned vehicles, and may receive company
charging allowance according to the fleet's payment policy.

Module responsibilities: - Fleet company profile management - Fleet
Manager assignment and replacement - Fleet Driver creation, membership,
and deactivation/reactivation - Individual Driver profile and account
closure/reactivation workflow - Fleet-owned and individually owned
vehicle registration - Vehicle assignment history - Driver-specific
charging allowances and carryover/expiry - Fleet payment responsibility
policy references used by the charging/payment modules

## 2. Table Inventory

  -------------------------------------------------------------------------------------------
                           No. Table                            Responsibility
  ---------------------------- -------------------------------- -----------------------------
                             1 `fleets`                         Fleet company profile

                             2 `fleet_managers`                 Fleet Manager-to-fleet
                                                                relationship

                             3 `drivers`                        Driver classification and
                                                                driver account linkage

                             4 `driver_profiles`                Driver-specific profile data

                             5 `fleet_driver_memberships`       Driver membership in a fleet

                             6 `driver_closure_requests`        Individual Driver account
                                                                closure requests

                             7 `driver_reactivation_requests`   Individual Driver
                                                                reactivation requests

                             8 `vehicles`                       Fleet-owned and individually
                                                                owned vehicles

                             9 `vehicle_ownership_history`      Vehicle ownership change
                                                                history

                            10 `vehicle_driver_assignments`     Effective-dated
                                                                driver/vehicle assignment

                            11 `vehicle_status_history`         Vehicle status history

                            12 `fleet_allowances`               Driver-specific allowance
                                                                policy

                            13 `fleet_allowance_periods`        Daily/weekly/monthly/custom
                                                                allowance periods

                            14 `fleet_allowance_transactions`   Allowance usage, adjustment,
                                                                and release ledger

                            15 `fleet_allowance_carryovers`     Allowance balance carried
                                                                into later periods
  -------------------------------------------------------------------------------------------

**Draft table count: 15.**

## 3. Table Dictionary

The fields below are proposed logical fields. Exact SQL types,
nullability, checks, indexes, and delete behavior will be finalized
during schema implementation.

### 3.1 `fleets`

**Purpose:** Store the company profile for each fleet participating in
DGCharge.

  Column              Proposed type   Constraint / description
  ------------------- --------------- -----------------------------------
  `id`                UUID            Primary key
  `fleet_code`        VARCHAR(50)     Required; unique fleet identifier
  `company_name`      VARCHAR(200)    Required
  `company_phone`     VARCHAR(30)     Optional
  `company_email`     VARCHAR(255)    Optional
  `company_address`   TEXT            Optional
  `status`            VARCHAR(20)     Active / inactive / suspended
  `notes`             TEXT            Internal notes
  `created_by`        UUID            FK to Module 01 `users.id`
  `updated_by`        UUID            FK to Module 01 `users.id`
  `created_at`        TIMESTAMPTZ     Creation timestamp
  `updated_at`        TIMESTAMPTZ     Last update timestamp
  `deleted_at`        TIMESTAMPTZ     Optional soft-delete timestamp

**Rules** - Fleet company profiles are created by Root Administrator or
authorized Operations staff. - Company registration documents are not
mandatory in the current scope. - This is an operational profile, not a
separate partner portal or self-service company onboarding workflow. - A
fleet with drivers, vehicles, charging, or financial history must not be
hard-deleted.

### 3.2 `fleet_managers`

**Purpose:** Record the manager assigned to each fleet.

  -----------------------------------------------------------------------
  Column                  Proposed type           Constraint /
                                                  description
  ----------------------- ----------------------- -----------------------
  `id`                    UUID                    Primary key

  `fleet_id`              UUID                    FK to `fleets.id`;
                                                  unique for current
                                                  manager assignment

  `user_id`               UUID                    FK to Module 01
                                                  `users.id`

  `assigned_by`           UUID                    FK to Module 01
                                                  `users.id`

  `effective_from`        TIMESTAMPTZ             Assignment start

  `effective_to`          TIMESTAMPTZ             Optional assignment end

  `is_active`             BOOLEAN                 Current assignment
                                                  indicator

  `created_at`            TIMESTAMPTZ             Creation timestamp
  -----------------------------------------------------------------------

**Rules** - Each fleet has exactly one active Fleet Manager. - A Fleet
Manager manages exactly one fleet. - Root Administrator creates the
Fleet Manager account and assigns the fleet. - Fleet Manager replacement
is performed by Root Administrator. - When replaced, the former
manager's fleet access is revoked; history is retained. - Enforce one
active manager per fleet and one active fleet per manager using database
constraints/transactional validation.

### 3.3 `drivers`

**Purpose:** Link a DGCharge user account to the driver domain and
classify the driver.

  -----------------------------------------------------------------------
  Column                  Proposed type           Constraint /
                                                  description
  ----------------------- ----------------------- -----------------------
  `id`                    UUID                    Primary key

  `user_id`               UUID                    FK to Module 01
                                                  `users.id`; unique

  `driver_type`           VARCHAR(20)             `individual` or `fleet`

  `driver_status`         VARCHAR(20)             Active / inactive /
                                                  suspended /
                                                  closure_pending

  `registered_at`         TIMESTAMPTZ             Driver registration
                                                  time

  `deactivated_at`        TIMESTAMPTZ             Optional deactivation
                                                  time

  `created_at`            TIMESTAMPTZ             Creation timestamp

  `updated_at`            TIMESTAMPTZ             Last update timestamp
  -----------------------------------------------------------------------

The common account identity, authentication, roles, and permissions are
owned by Module 01. This table stores driver-specific classification and
lifecycle state. Driver status and general user account status must be
kept consistent through a defined service workflow.

### 3.4 `driver_profiles`

**Purpose:** Store driver-specific profile information.

  Column                      Proposed type   Constraint / description
  --------------------------- --------------- -----------------------------------------
  `id`                        UUID            Primary key
  `driver_id`                 UUID            FK to `drivers.id`; unique
  `date_of_birth`             DATE            Optional, subject to product/legal need
  `profile_photo_url`         TEXT            Optional
  `emergency_contact_name`    VARCHAR(150)    Optional
  `emergency_contact_phone`   VARCHAR(30)     Optional
  `address`                   TEXT            Optional
  `created_at`                TIMESTAMPTZ     Creation timestamp
  `updated_at`                TIMESTAMPTZ     Last update timestamp

Avoid collecting identity-document numbers or other unnecessary personal
data. Driver profile updates may be made by the driver or authorized
staff. A phone-number change requires SMS OTP verification. Profile
changes must be audited.

### 3.5 `fleet_driver_memberships`

**Purpose:** Preserve the relationship between a Fleet Driver and their
fleet.

  Column                Proposed type   Constraint / description
  --------------------- --------------- ----------------------------
  `id`                  UUID            Primary key
  `fleet_id`            UUID            FK to `fleets.id`
  `driver_id`           UUID            FK to `drivers.id`
  `membership_status`   VARCHAR(20)     Active / inactive / ended
  `effective_from`      TIMESTAMPTZ     Membership start
  `effective_to`        TIMESTAMPTZ     Optional membership end
  `created_by`          UUID            FK to Module 01 `users.id`
  `created_at`          TIMESTAMPTZ     Creation timestamp
  `updated_at`          TIMESTAMPTZ     Last update timestamp

**Rules** - Fleet Drivers are created by their Fleet Manager through the
Admin Panel. - Fleet Manager can manage only drivers belonging to their
own fleet. - A driver should not have more than one active fleet
membership unless a future business rule explicitly permits it. -
Membership history must be retained when a driver leaves a fleet. -
Excel bulk import is supported; passwords must not be imported from
spreadsheets. - The Fleet Manager sets an initial password through the
approved account workflow, and the driver must change it at first login.

### 3.6 `driver_closure_requests`

**Purpose:** Track Individual Driver requests to close their DGCharge
account.

  -----------------------------------------------------------------------
  Column                  Proposed type           Constraint /
                                                  description
  ----------------------- ----------------------- -----------------------
  `id`                    UUID                    Primary key

  `driver_id`             UUID                    FK to `drivers.id`

  `requested_at`          TIMESTAMPTZ             Request timestamp

  `reason`                TEXT                    Optional reason

  `status`                VARCHAR(20)             Pending / approved /
                                                  rejected / cancelled

  `reviewed_by`           UUID                    FK to Module 01
                                                  `users.id`; Root Admin
                                                  reviewer

  `reviewed_at`           TIMESTAMPTZ             Review timestamp

  `review_notes`          TEXT                    Optional

  `created_at`            TIMESTAMPTZ             Record timestamp
  -----------------------------------------------------------------------

**Rules** - Individual Driver initiates the closure request. - Root
Administrator reviews and approves/rejects the request. - Wallet balance
and refund handling must be referred to Finance under Module 04. -
Account closure must not delete charging, wallet, payment, receipt, or
audit history. - The final closure workflow must coordinate user access,
device sessions, vehicle records, and financial review.

### 3.7 `driver_reactivation_requests`

**Purpose:** Track Individual Driver requests to reactivate a previously
deactivated account.

  -----------------------------------------------------------------------
  Column                  Proposed type           Constraint /
                                                  description
  ----------------------- ----------------------- -----------------------
  `id`                    UUID                    Primary key

  `driver_id`             UUID                    FK to `drivers.id`

  `requested_at`          TIMESTAMPTZ             Request timestamp

  `reason`                TEXT                    Optional

  `status`                VARCHAR(20)             Pending / approved /
                                                  rejected / cancelled

  `reviewed_by`           UUID                    FK to Module 01
                                                  `users.id`; Root Admin
                                                  reviewer

  `reviewed_at`           TIMESTAMPTZ             Review timestamp

  `review_notes`          TEXT                    Optional

  `created_at`            TIMESTAMPTZ             Record timestamp
  -----------------------------------------------------------------------

Individual Drivers may request reactivation, or Root Administrator may
reactivate directly. A request does not restore access until approved
and the account state has been updated through the controlled workflow.

### 3.8 `vehicles`

**Purpose:** Maintain vehicle records used for DGCharge charging
sessions.

  -----------------------------------------------------------------------
  Column                  Proposed type           Constraint /
                                                  description
  ----------------------- ----------------------- -----------------------
  `id`                    UUID                    Primary key

  `plate_number`          VARCHAR(50)             Required; globally
                                                  unique across DGCharge

  `brand`                 VARCHAR(100)            Optional

  `model`                 VARCHAR(100)            Optional

  `owner_type`            VARCHAR(20)             `individual_driver` or
                                                  `fleet`

  `owner_driver_id`       UUID                    FK to `drivers.id`,
                                                  nullable

  `owner_fleet_id`        UUID                    FK to `fleets.id`,
                                                  nullable

  `status`                VARCHAR(20)             Active / inactive /
                                                  suspended

  `created_by`            UUID                    FK to Module 01
                                                  `users.id`

  `updated_by`            UUID                    FK to Module 01
                                                  `users.id`

  `created_at`            TIMESTAMPTZ             Creation timestamp

  `updated_at`            TIMESTAMPTZ             Update timestamp

  `deleted_at`            TIMESTAMPTZ             Optional soft-delete
                                                  timestamp
  -----------------------------------------------------------------------

**Ownership rules** - A vehicle has exactly one owner: either an
Individual Driver or a Fleet. - Fleet vehicles are Fleet-Owned Only;
Fleet Managers and Root Administrator can register/update them. -
Individual Drivers register and manage their own vehicles. - Plate
number is mandatory; brand and model are optional. - Vehicle documents,
photos, and color are not required in the current scope. - Plate number
must be globally unique across DGCharge, regardless of owner type. -
Enforce exactly one of `owner_driver_id` and `owner_fleet_id` being
populated, using a database check constraint or equivalent robust
integrity mechanism.

**Deletion rules** - If a vehicle has no charging history, deletion may
be allowed after confirmation and authorization. - If a vehicle has
charging history, do not hard-delete it. Deactivate it, transfer
ownership through a controlled process, or otherwise preserve its
history. - Charging records must retain the vehicle identity as it
existed at the time of the session.

### 3.9 `vehicle_ownership_history`

**Purpose:** Record changes to the registered owner of a vehicle.

  Column                  Proposed type   Constraint / description
  ----------------------- --------------- -------------------------------------
  `id`                    UUID            Primary key
  `vehicle_id`            UUID            FK to `vehicles.id`
  `old_owner_type`        VARCHAR(20)     Previous owner category
  `old_owner_driver_id`   UUID            Previous individual owner, nullable
  `old_owner_fleet_id`    UUID            Previous fleet owner, nullable
  `new_owner_type`        VARCHAR(20)     New owner category
  `new_owner_driver_id`   UUID            New individual owner, nullable
  `new_owner_fleet_id`    UUID            New fleet owner, nullable
  `effective_from`        TIMESTAMPTZ     Change effective time
  `changed_by`            UUID            FK to Module 01 `users.id`
  `change_reason`         TEXT            Reason for ownership change
  `created_at`            TIMESTAMPTZ     Record timestamp

Ownership transfer must be authorized and audited. The history must
preserve previous ownership and must not rewrite historical charging
sessions.

### 3.10 `vehicle_driver_assignments`

**Purpose:** Assign vehicles to drivers with effective dates and
preserve assignment history.

  Column             Proposed type   Constraint / description
  ------------------ --------------- ------------------------------
  `id`               UUID            Primary key
  `vehicle_id`       UUID            FK to `vehicles.id`
  `driver_id`        UUID            FK to `drivers.id`
  `assigned_by`      UUID            FK to Module 01 `users.id`
  `effective_from`   TIMESTAMPTZ     Assignment start
  `effective_to`     TIMESTAMPTZ     Optional assignment end
  `is_active`        BOOLEAN         Current assignment indicator
  `created_at`       TIMESTAMPTZ     Record timestamp

**Rules** - A driver may have multiple assigned vehicles. - A vehicle
may be assigned to different drivers over time. - A vehicle may have
only one active driver assignment at a time. - Fleet Manager manages
assignments for vehicles and drivers within their own fleet. -
Individual Driver may manage their own vehicle association under the
approved app workflow. - Validate that the driver is permitted to use
the vehicle under its ownership and fleet membership rules. - Assignment
history must be retained.

### 3.11 `vehicle_status_history`

**Purpose:** Preserve changes to a vehicle's operational status.

  Column            Proposed type   Constraint / description
  ----------------- --------------- ----------------------------
  `id`              UUID            Primary key
  `vehicle_id`      UUID            FK to `vehicles.id`
  `old_status`      VARCHAR(20)     Previous status
  `new_status`      VARCHAR(20)     New status
  `changed_by`      UUID            FK to Module 01 `users.id`
  `change_reason`   TEXT            Optional reason
  `changed_at`      TIMESTAMPTZ     Change timestamp

This history is distinct from ownership and driver-assignment history.

### 3.12 `fleet_allowances`

**Purpose:** Define the charging allowance policy for an individual
Fleet Driver.

  Column               Proposed type   Constraint / description
  -------------------- --------------- -------------------------------------------
  `id`                 UUID            Primary key
  `fleet_id`           UUID            FK to `fleets.id`
  `driver_id`          UUID            FK to `drivers.id`
  `allowance_name`     VARCHAR(120)    Optional label
  `period_type`        VARCHAR(20)     Daily / weekly / monthly / custom
  `allowance_amount`   NUMERIC(14,2)   Configured amount
  `currency_code`      CHAR(3)         Default `MMK`
  `carryover_policy`   VARCHAR(20)     Carry over / expire
  `effective_from`     TIMESTAMPTZ     Policy start
  `effective_to`       TIMESTAMPTZ     Optional policy end
  `status`             VARCHAR(20)     Active / inactive
  `created_by`         UUID            Fleet Manager or authorized administrator
  `created_at`         TIMESTAMPTZ     Creation timestamp
  `updated_at`         TIMESTAMPTZ     Update timestamp

**Rules** - Fleet Manager configures allowances per driver. - Supported
periods: Daily, Weekly, Monthly, and Custom. - The system tracks
configured allowance, used amount, remaining amount, and history. -
Carryover or expiry is selected by the Fleet Manager according to the
available policy options. - Allowance is not itself a wallet balance; it
is a company contribution limit/policy. - Only the company-funded
portion of a charging payment consumes the company allowance. A driver's
personal contribution does not consume the company allowance.

### 3.13 `fleet_allowance_periods`

**Purpose:** Store each generated allowance period and its balance
summary.

  -----------------------------------------------------------------------
  Column                  Proposed type           Constraint /
                                                  description
  ----------------------- ----------------------- -----------------------
  `id`                    UUID                    Primary key

  `allowance_id`          UUID                    FK to
                                                  `fleet_allowances.id`

  `period_start`          TIMESTAMPTZ             Period start

  `period_end`            TIMESTAMPTZ             Period end

  `opening_amount`        NUMERIC(14,2)           Starting allowance

  `carried_in_amount`     NUMERIC(14,2)           Amount carried from
                                                  prior period

  `used_amount`           NUMERIC(14,2)           Company-funded amount
                                                  consumed

  `adjustment_amount`     NUMERIC(14,2)           Approved adjustments

  `closing_amount`        NUMERIC(14,2)           Closing amount

  `status`                VARCHAR(20)             Open / closed /
                                                  finalized

  `created_at`            TIMESTAMPTZ             Creation timestamp

  `updated_at`            TIMESTAMPTZ             Update timestamp
  -----------------------------------------------------------------------

One allowance may generate many periods. Period boundaries must be
calculated consistently using the configured timezone, currently
Asia/Yangon for the project. Period generation and closing must be
idempotent.

### 3.14 `fleet_allowance_transactions`

**Purpose:** Maintain an auditable ledger of allowance usage and
adjustments.

  ------------------------------------------------------------------------------
  Column                  Proposed type           Constraint / description
  ----------------------- ----------------------- ------------------------------
  `id`                    UUID                    Primary key

  `allowance_id`          UUID                    FK to `fleet_allowances.id`

  `allowance_period_id`   UUID                    FK to
                                                  `fleet_allowance_periods.id`

  `driver_id`             UUID                    FK to `drivers.id`

  `session_id`            UUID                    FK to Module 05
                                                  `charging_sessions.id`,
                                                  nullable for non-session
                                                  adjustments

  `transaction_type`      VARCHAR(30)             Usage / release / adjustment /
                                                  carryover

  `amount`                NUMERIC(14,2)           Signed or direction-coded
                                                  amount; convention to be
                                                  finalized

  `reference_type`        VARCHAR(50)             Source reference category

  `reference_id`          UUID                    Source reference identifier
                                                  where applicable

  `description`           TEXT                    Explanation

  `created_by`            UUID                    Actor or system user

  `created_at`            TIMESTAMPTZ             Ledger timestamp
  ------------------------------------------------------------------------------

The allowance ledger must preserve the history of usage, release, and
adjustment. Do not directly overwrite used/remaining totals without a
corresponding ledger transaction. A charging payment allocation in
Module 04 is the financial source for company-funded usage; Module 03
records the corresponding allowance consumption reference.

### 3.15 `fleet_allowance_carryovers`

**Purpose:** Track allowance amounts carried from one period to another.

  ------------------------------------------------------------------------------
  Column                  Proposed type           Constraint / description
  ----------------------- ----------------------- ------------------------------
  `id`                    UUID                    Primary key

  `allowance_id`          UUID                    FK to `fleet_allowances.id`

  `source_period_id`      UUID                    FK to
                                                  `fleet_allowance_periods.id`

  `target_period_id`      UUID                    FK to
                                                  `fleet_allowance_periods.id`

  `carryover_amount`      NUMERIC(14,2)           Amount carried

  `policy_snapshot`       VARCHAR(20)             Carryover / expire policy at
                                                  closing

  `created_at`            TIMESTAMPTZ             Record timestamp
  ------------------------------------------------------------------------------

Carryover is generated only when the policy for that allowance permits
it. The system must prevent the same source-period balance from being
carried more than once.

## 4. Relationships

  ------------------------------------------------------------------------------------
  Parent                      Child                            Relationship
  --------------------------- -------------------------------- -----------------------
  Module 01 `users`           `fleets`                         User creates/updates
                                                               fleet profile

  `fleets`                    `fleet_managers`                 One fleet to one active
                                                               manager; history
                                                               retained

  Module 01 `users`           `fleet_managers`                 User account assigned
                                                               as manager

  Module 01 `users`           `drivers`                        One user account to one
                                                               driver record

  `drivers`                   `driver_profiles`                One to one

  `fleets`                    `fleet_driver_memberships`       One to many over time

  `drivers`                   `fleet_driver_memberships`       One to many over time;
                                                               at most one active
                                                               membership under
                                                               current rule

  `drivers`                   `driver_closure_requests`        One to many requests

  `drivers`                   `driver_reactivation_requests`   One to many requests

  `drivers`                   `vehicles`                       One to many
                                                               individually owned
                                                               vehicles

  `fleets`                    `vehicles`                       One to many fleet-owned
                                                               vehicles

  `vehicles`                  `vehicle_ownership_history`      One to many

  `vehicles`                  `vehicle_driver_assignments`     One to many over time

  `drivers`                   `vehicle_driver_assignments`     One to many

  `vehicles`                  `vehicle_status_history`         One to many

  `fleets`                    `fleet_allowances`               One to many

  `drivers`                   `fleet_allowances`               One to many over time

  `fleet_allowances`          `fleet_allowance_periods`        One to many

  `fleet_allowances`          `fleet_allowance_transactions`   One to many

  `fleet_allowance_periods`   `fleet_allowance_transactions`   One to many

  `fleet_allowance_periods`   `fleet_allowance_carryovers`     Source and target
                                                               period references
  ------------------------------------------------------------------------------------

## 5. ERD Diagram

``` mermaid
erDiagram
    FLEETS ||--o{ FLEET_MANAGERS : assigned
    FLEETS ||--o{ FLEET_DRIVER_MEMBERSHIPS : includes
    DRIVERS ||--o{ FLEET_DRIVER_MEMBERSHIPS : joins
    DRIVERS ||--|| DRIVER_PROFILES : has
    DRIVERS ||--o{ DRIVER_CLOSURE_REQUESTS : requests
    DRIVERS ||--o{ DRIVER_REACTIVATION_REQUESTS : requests
    DRIVERS ||--o{ VEHICLES : owns
    FLEETS ||--o{ VEHICLES : owns
    VEHICLES ||--o{ VEHICLE_OWNERSHIP_HISTORY : records
    VEHICLES ||--o{ VEHICLE_DRIVER_ASSIGNMENTS : assigned
    DRIVERS ||--o{ VEHICLE_DRIVER_ASSIGNMENTS : receives
    VEHICLES ||--o{ VEHICLE_STATUS_HISTORY : tracks
    FLEETS ||--o{ FLEET_ALLOWANCES : configures
    DRIVERS ||--o{ FLEET_ALLOWANCES : receives
    FLEET_ALLOWANCES ||--o{ FLEET_ALLOWANCE_PERIODS : generates
    FLEET_ALLOWANCES ||--o{ FLEET_ALLOWANCE_TRANSACTIONS : records
    FLEET_ALLOWANCE_PERIODS ||--o{ FLEET_ALLOWANCE_TRANSACTIONS : contains
    FLEET_ALLOWANCE_PERIODS ||--o{ FLEET_ALLOWANCE_CARRYOVERS : source
    FLEET_ALLOWANCE_PERIODS ||--o{ FLEET_ALLOWANCE_CARRYOVERS : target
```

Module 01 `users` is the common account source for Fleet Managers and
Drivers. Module 05 `charging_sessions` and Module 04 payment allocations
are cross-module references and are not repeated as Module 03-owned
tables.

## 6. Fleet Manager Access and Interface Rules

Fleet Manager has access only to their own fleet. The backend must
enforce this scope for every API request; hiding another fleet's data in
the UI is not sufficient.

Expected Fleet Manager interface sections: 1. Fleet Dashboard 2. Fleet
Company Profile (view; controlled update permissions) 3. Fleet Drivers
4. Add Driver 5. Bulk Import Drivers (Excel) 6. Driver Status and
Membership 7. Fleet Vehicles 8. Vehicle Registration 9.
Vehicle-to-Driver Assignment 10. Driver Allowance Management 11. Fleet
Wallet overview and top-up request (financial details subject to Finance
permission model) 12. Charging and usage reports for the manager's own
fleet 13. Profile and Security

Fleet Manager cannot: - View or manage another fleet. - Create or
replace their own Fleet Manager account. - Change DGCharge-wide payment
configuration. - Approve their own finance transactions where
segregation of duties applies. - Permanently change the fleet's charging
payment responsibility policy outside authorized configuration.

## 7. Driver Account Lifecycle

### 7.1 Fleet Driver deactivation

When a Fleet Driver is deactivated: - Disable the driver's ability to
initiate new fleet charging. - End or safely stop active charging
sessions through the charging workflow; do not simply delete session
data. - End the active fleet membership and vehicle assignments as
applicable. - Prevent use of company allowance while inactive. - Retain
driver, vehicle, charging, payment, and audit history. - Personal wallet
treatment is handled by Finance: it may be refunded or preserved
according to the approved financial decision. - If preserved, the
personal wallet may remain available if the driver is later reactivated,
subject to account and security checks.

### 7.2 Fleet Driver reactivation

-   Root Administrator or the driver's own Fleet Manager may reactivate
    the Fleet Driver.
-   Fleet Manager may act only within their own fleet.
-   Reactivation must not restore access to another fleet or
    automatically recreate expired vehicle assignments.
-   Recheck membership, account status, and security state before
    enabling charging.

### 7.3 Individual Driver closure and reactivation

-   Individual Driver submits an account closure request.
-   Root Administrator reviews the request.
-   Finance reviews wallet balance and any refund request under Module
    04.
-   Do not hard-delete the user, driver, vehicle, session, wallet,
    payment, or receipt records.
-   Root Administrator may reactivate directly, or review a
    driver-submitted reactivation request.

## 8. Vehicle Management Rules

-   Plate number is required and globally unique.
-   Brand and model are optional.
-   Fleet vehicles are owned by the fleet, not by individual fleet
    drivers.
-   Individual Drivers own their own registered vehicles.
-   A Fleet Driver may be assigned multiple vehicles.
-   A vehicle can be assigned to different drivers over time but only
    one active driver at once.
-   A vehicle ownership transfer and a driver assignment are different
    events and must use separate history records.
-   Historical charging sessions must preserve the vehicle used at the
    time of charging.
-   Hard deletion is allowed only when there is no charging history and
    the action is authorized; otherwise deactivate or transfer while
    retaining history.

## 9. Fleet Allowance and Payment Policy

### 9.1 Allowance calculation

For each driver and allowance period, the system tracks: - Configured
allowance - Carried-in amount, if allowed - Company-funded amount used -
Approved adjustments - Remaining allowance - Closing amount

The allowance is a limit on company contribution, not a separate
spendable wallet. Actual funds are held and charged through Module 04
wallet/payment processing.

### 9.2 Company Pays

When the fleet policy is **Company Pays**, the company wallet funds the
eligible charging cost, subject to: - Available Company/Fleet Wallet
balance. - Driver's remaining allowance. - Other payment and session
eligibility rules.

The maximum company contribution must not exceed the lower of available
Company Wallet funds and the driver's remaining allowance.

### 9.3 Driver Pays

When the policy is **Driver Pays**, the driver is responsible for the
charging payment under the configured policy. This does not consume
company allowance.

### 9.4 Split Payment

When the policy is **Split Payment**: - Company and driver portions are
recorded separately. - The company portion cannot exceed the lower of
available Company Wallet balance and remaining allowance. - Driver
approval is required for the split payment. - Payment holds and final
capture/release are handled by Module 04. - Detailed payer allocations
are recorded in Module 04 `charging_payment_allocations`.

The precise method for calculating the split ratio is not yet confirmed;
do not assume a fixed percentage or proportional-to-prepayment
calculation without an approved rule.

### 9.5 Emergency / Temporary Self-Payment

The normal Fleet Driver payment responsibility may be **Company Pays**.
However, a Fleet Driver may use an emergency/temporary self-payment
option for one individual charging session when urgent charging is
needed or the Company Wallet has insufficient funds.

Allowed personal payment methods: - Driver Personal Wallet - Personal
KBZPay - Cash via Site Attendant - MPU, where supported

This exception: - Applies only to the specific charging session. - Does
not change the fleet's standing Company Pays policy. - Does not grant
the driver permission to permanently change fleet payment policy. - Must
record the actual payer, payment method, company contribution (if any),
driver contribution, emergency flag, and reason/context. - Is processed
using Module 04 payment allocation and wallet/payment records.

## 10. Cross-Module Dependencies

  -----------------------------------------------------------------------
  Module                              Dependency
  ----------------------------------- -----------------------------------
  Module 01 -- Core System & User     Common user accounts, roles,
  Management                          permissions, authentication, audit
                                      logs

  Module 02 -- Station & Charger      Drivers use stations and
  Management                          connectors; this module does not
                                      own station inventory

  Module 04 -- Wallet & Payment       Fleet Wallet, personal wallet,
  Management                          charging payment allocations,
                                      refunds, top-ups

  Module 05 -- Charging Session,      Charging sessions reference driver,
  Reservation & OCPP                  vehicle, fleet, and allowance usage

  Module 06 -- Site Attendant,        Attendant approval and operational
  Operations & Maintenance            session controls

  Module 07 -- Reports, Notifications Fleet reports, in-app
  & Configuration                     notifications, language and system
                                      configuration
  -----------------------------------------------------------------------

Key ownership boundaries: - Module 03 owns allowance policy and
allowance ledger. - Module 04 owns money, wallet balances, payment
transactions, refunds, and payer allocation. - Module 05 owns charging
session lifecycle and session records. - Module 01 owns authentication
and common user accounts.

## 11. Recommended Indexes and Constraints

  -----------------------------------------------------------------------
  Table                               Recommended index / constraint
  ----------------------------------- -----------------------------------
  `fleets`                            Unique `fleet_code`; index `status`

  `fleet_managers`                    One active manager per fleet; one
                                      active fleet per manager

  `drivers`                           Unique `user_id`; index
                                      (`driver_type`, `driver_status`)

  `driver_profiles`                   Unique `driver_id`

  `fleet_driver_memberships`          Index (`fleet_id`,
                                      `membership_status`); at most one
                                      active membership per driver

  `driver_closure_requests`           Index (`driver_id`, `status`,
                                      `requested_at` DESC)

  `driver_reactivation_requests`      Index (`driver_id`, `status`,
                                      `requested_at` DESC)

  `vehicles`                          Unique normalized `plate_number`

  `vehicles`                          Check exactly one owner FK is
                                      populated

  `vehicle_ownership_history`         Index (`vehicle_id`,
                                      `effective_from` DESC)

  `vehicle_driver_assignments`        At most one active assignment per
                                      vehicle

  `vehicle_driver_assignments`        Index (`driver_id`, `is_active`)

  `vehicle_status_history`            Index (`vehicle_id`, `changed_at`
                                      DESC)

  `fleet_allowances`                  Index (`fleet_id`, `driver_id`,
                                      `status`)

  `fleet_allowance_periods`           Unique (`allowance_id`,
                                      `period_start`, `period_end`)

  `fleet_allowance_transactions`      Index (`allowance_period_id`,
                                      `created_at`); idempotency key for
                                      source event

  `fleet_allowance_carryovers`        Unique source/target period pair
                                      per allowance
  -----------------------------------------------------------------------

Use partial unique indexes for active-only constraints where suitable.
Normalize plate numbers consistently (for example, trim whitespace and
apply a defined case/character normalization policy) before uniqueness
validation.

## 12. Security, Privacy, and Audit Requirements

-   Fleet Manager APIs must enforce own-fleet scope on the server.
-   Driver APIs must enforce self-access for personal profile, vehicles,
    wallet summary, and charging history.
-   Root Administrator has global administrative access subject to
    audit.
-   Operations access is limited to operational responsibilities;
    Operations must not see revenue, wallet balances, payments,
    financial transactions, partner settlements, or payouts.
-   Finance access is restricted to relevant financial records and
    workflows.
-   Fleet Manager must not see another fleet's drivers, vehicles,
    allowances, wallet, or reports.
-   Driver phone-number changes require SMS OTP verification.
-   Passwords, OTP secrets, tokens, and payment credentials must not be
    stored in plaintext in this module.
-   Closure, reactivation, ownership transfer, assignment, allowance
    adjustment, and deactivation actions must be audited.
-   Retain records required for financial, operational, and audit
    history; use controlled deactivation rather than destructive
    deletion.

## 13. Design Decisions and Items to Refine

Confirmed design principles: - One Fleet has exactly one active Fleet
Manager; each Fleet Manager manages one fleet. - Root Administrator
creates/replaces Fleet Managers. - Fleet Drivers are managed by their
own Fleet Manager; Excel bulk import is supported without importing
passwords. - A Fleet Driver may have multiple assigned vehicles. - Fleet
vehicles are Fleet-Owned Only. - Individual Drivers self-register their
vehicles. - Plate number is mandatory and globally unique; brand/model
optional. - A vehicle has exactly one owner: a driver or a fleet. - One
vehicle has at most one active driver assignment at a time. - Vehicle
deletion preserves charging history. - Driver-specific
Daily/Weekly/Monthly/Custom allowances are supported. - Allowance
carryover or expiry is selected by Fleet Manager. - Company Pays, Driver
Pays, Split Payment, and the one-session Emergency Self-Payment
exception are supported. - Company contribution is capped by the lower
of available Company Wallet funds and remaining allowance. - Split
Payment requires Driver approval. - Fleet Manager scope is restricted to
their own fleet. - Individual Driver closure requires Root Admin review;
wallet/refund handling is Finance-controlled.

Implementation refinements: - Decide whether the driver record's
lifecycle status is authoritative or derived from Module 01 user status,
and define synchronization. - Define whether Fleet Manager may update
company contact details or only view them. - Finalize custom allowance
period boundaries and timezone handling. - Define how allowance usage is
reserved/held while a charging session is in progress and released after
a failed/partial session; coordinate with Module 04 and 05. - Define
whether multiple historical Fleet Manager records are stored in this
table or in a separate assignment-history structure; current proposal
uses effective-dated rows. - Finalize the vehicle plate normalization
rules for Myanmar and any future international formats. - Finalize
driver data retention and closure behavior according to applicable legal
requirements. - The split-payment ratio calculation remains
unconfirmed. - Wallet preservation/refund after Fleet Driver
deactivation remains a Finance decision for each applicable case.

## 14. Review Status

**Module 03: Design Review -- Passed with Refinements.**

This is a logical design document only. No SQL migrations, database
creation, API implementation, wallet integration, fleet import
implementation, or functional/security testing has been completed.

**Next document:** Module 04 -- Wallet & Payment Management ERD
Documentation.
