# DGCharge Database Design

## Module 02 -- Station & Charger Management

**Document status:** Draft\
**Module:** 02 of 07\
**Project:** DGCharge -- New Project from Scratch\
**Database target:** PostgreSQL 18 + PostGIS\
**Review status:** Design Review -- Passed with Refinements

> This document is exclusively for the new DGCharge project. It does not
> reuse the codebase or database schema of `ev-charging-backend`. It is
> a logical design document; SQL migrations and database creation have
> not yet been performed.

## 1. Module Overview

Module 02 manages the physical charging network: stations, ownership,
addresses, photos, operating hours, chargers, connectors, OCPP 2.0.1
EVSE mapping, charger and connector status history, tariffs, and partner
revenue-sharing agreements.

Responsibilities: - Station registration and lifecycle management -
DGCharge-owned and partner-owned station records - Station address,
location, photos, and operating hours - Charger and connector
inventory - OCPP 2.0.1 EVSE structure and connector mapping -
OCPP-reported status history - Tariff configuration and effective
dates - Gross revenue-sharing agreements and transaction snapshots -
Operational availability data for Driver and Operations interfaces

Station creation is restricted to Root Administrator and authorized
Operations users. Operators can access only stations within their
assigned scope. Operators do not edit charger configuration unless
explicitly granted the relevant authorized permission; the current
project rule is that charger editing is restricted to Root Administrator
/ authorized administrators.

## 2. Table Inventory

  -----------------------------------------------------------------------------------------
                           No. Table                                  Responsibility
  ---------------------------- -------------------------------------- ---------------------
                             1 `stations`                             Main station record

                             2 `station_addresses`                    Station address
                                                                      details

                             3 `station_photos`                       Station photo gallery

                             4 `station_operating_hours`              Opening hours

                             5 `station_partners`                     Internal station
                                                                      partner / owner
                                                                      records

                             6 `station_ownership_history`            Ownership history

                             7 `chargers`                             Physical charger
                                                                      inventory

                             8 `connectors`                           Physical connector
                                                                      inventory

                             9 `evses`                                OCPP 2.0.1 EVSE
                                                                      entities

                            10 `evse_connector_mappings`              EVSE-to-connector
                                                                      mapping

                            11 `charger_status_history`               OCPP-reported charger
                                                                      status history

                            12 `connector_status_history`             OCPP-reported
                                                                      connector status
                                                                      history

                            13 `tariffs`                              Tariff definitions

                            14 `station_tariffs`                      Station default
                                                                      tariff assignments

                            15 `connector_tariffs`                    Optional connector
                                                                      tariff overrides

                            16 `station_revenue_share_agreements`     Partner revenue-share
                                                                      agreements

                            17 `station_revenue_share_transactions`   Session-level
                                                                      revenue-share
                                                                      snapshots
  -----------------------------------------------------------------------------------------

**Draft table count: 17.**

## 3. Table Dictionary

The columns below are proposed logical fields. Exact SQL types, checks,
indexes, nullability, and delete rules will be finalized during schema
implementation.

### 3.1 `stations`

**Purpose:** Main record for each DGCharge network charging station.

  ------------------------------------------------------------------------
  Column                  Proposed type           Constraint / description
  ----------------------- ----------------------- ------------------------
  `id`                    UUID                    Primary key

  `station_code`          VARCHAR(50)             Required; unique station
                                                  identifier

  `station_name`          VARCHAR(200)            Required

  `ownership_type`        VARCHAR(20)             `dg_owned` or
                                                  `partner_owned`

  `partner_id`            UUID                    FK to
                                                  `station_partners.id`;
                                                  required for
                                                  partner-owned station,
                                                  null for DG-owned

  `status`                VARCHAR(20)             Active / inactive /
                                                  maintenance / planned,
                                                  subject to final status
                                                  catalogue

  `location`              GEOGRAPHY(Point, 4326)  PostGIS geographic point

  `description`           TEXT                    Optional

  `created_by`            UUID                    FK to Module 01
                                                  `users.id`

  `updated_by`            UUID                    FK to Module 01
                                                  `users.id`

  `created_at`            TIMESTAMPTZ             Creation timestamp

  `updated_at`            TIMESTAMPTZ             Last update timestamp

  `deleted_at`            TIMESTAMPTZ             Optional soft-delete
                                                  timestamp
  ------------------------------------------------------------------------

**Rules** - A station is either DGCharge-owned or partner-owned. - A
DGCharge-owned station must not reference a partner owner. - A
partner-owned station must reference one partner owner. - One partner
may own multiple stations. - Only Root Administrator or authorized
Operations users may create station records. - Station records with
charging or financial history must not be hard-deleted. - Store
geographic coordinates in PostGIS for nearby-station search and spatial
queries.

### 3.2 `station_addresses`

**Purpose:** Store the structured postal and display address of a
station.

  Column           Proposed type   Constraint / description
  ---------------- --------------- ---------------------------
  `id`             UUID            Primary key
  `station_id`     UUID            FK to `stations.id`
  `address_line`   TEXT            Street / building address
  `city`           VARCHAR(100)    City
  `region`         VARCHAR(100)    State / region
  `postal_code`    VARCHAR(30)     Optional
  `country_code`   CHAR(2)         Country code
  `latitude`       NUMERIC(10,7)   Latitude
  `longitude`      NUMERIC(10,7)   Longitude
  `created_at`     TIMESTAMPTZ     Creation timestamp
  `updated_at`     TIMESTAMPTZ     Last update timestamp

The design should define whether one current address or multiple
historical addresses are supported. The station's searchable geographic
point should remain synchronized with the authoritative coordinates.

### 3.3 `station_photos`

**Purpose:** Store metadata for optional station photos.

  Column            Proposed type   Constraint / description
  ----------------- --------------- ----------------------------
  `id`              UUID            Primary key
  `station_id`      UUID            FK to `stations.id`
  `file_url`        TEXT            Stored media reference
  `caption`         VARCHAR(255)    Optional
  `display_order`   INTEGER         Gallery order
  `is_primary`      BOOLEAN         Primary gallery photo
  `uploaded_by`     UUID            FK to Module 01 `users.id`
  `created_at`      TIMESTAMPTZ     Upload timestamp

Photos are optional. If no photo has been uploaded, the Driver App
should not display a fabricated placeholder photo. Multiple station
photos may be shown as a gallery. Charger photos are not required in the
current design.

### 3.4 `station_operating_hours`

**Purpose:** Configure normal operating hours for each station.

  Column          Proposed type   Constraint / description
  --------------- --------------- -----------------------------------
  `id`            UUID            Primary key
  `station_id`    UUID            FK to `stations.id`
  `day_of_week`   SMALLINT        0--6 or agreed weekday convention
  `opens_at`      TIME            Opening time
  `closes_at`     TIME            Closing time
  `is_closed`     BOOLEAN         Closed all day
  `valid_from`    DATE            Optional effective start
  `valid_to`      DATE            Optional effective end
  `created_at`    TIMESTAMPTZ     Creation timestamp
  `updated_at`    TIMESTAMPTZ     Last update timestamp

The implementation must define handling for overnight hours and
public-holiday exceptions if those become required. Do not assume a
station is open now solely from a weekly schedule without applying the
station timezone and any exception rules.

### 3.5 `station_partners`

**Purpose:** Internal records for partner organizations or station
owners.

  Column             Proposed type   Constraint / description
  ------------------ --------------- ----------------------------
  `id`               UUID            Primary key
  `partner_code`     VARCHAR(50)     Unique partner code
  `partner_name`     VARCHAR(200)    Required
  `contact_person`   VARCHAR(150)    Optional
  `phone`            VARCHAR(30)     Optional
  `email`            VARCHAR(255)    Optional
  `address`          TEXT            Optional
  `status`           VARCHAR(20)     Active / inactive
  `notes`            TEXT            Internal notes
  `created_by`       UUID            FK to Module 01 `users.id`
  `created_at`       TIMESTAMPTZ     Creation timestamp
  `updated_at`       TIMESTAMPTZ     Last update timestamp

There is no separate Station Partner Portal in the current scope.
Partner records, ownership agreements, revenue share, settlements, and
payouts are managed internally by DGCharge authorized staff. Partners do
not create, edit, or delete station records through a partner portal.

### 3.6 `station_ownership_history`

**Purpose:** Preserve changes to station ownership and partner
association.

  Column                 Proposed type   Constraint / description
  ---------------------- --------------- ----------------------------
  `id`                   UUID            Primary key
  `station_id`           UUID            FK to `stations.id`
  `old_ownership_type`   VARCHAR(20)     Previous ownership type
  `old_partner_id`       UUID            Previous partner, nullable
  `new_ownership_type`   VARCHAR(20)     New ownership type
  `new_partner_id`       UUID            New partner, nullable
  `effective_from`       TIMESTAMPTZ     Effective start
  `effective_to`         TIMESTAMPTZ     Optional end
  `changed_by`           UUID            FK to Module 01 `users.id`
  `change_reason`        TEXT            Reason for change
  `created_at`           TIMESTAMPTZ     Record timestamp

Ownership history must be retained. Changes must not rewrite historical
revenue-share transactions.

### 3.7 `chargers`

**Purpose:** Main inventory record for each physical charging unit.

  -----------------------------------------------------------------------
  Column                  Proposed type           Constraint /
                                                  description
  ----------------------- ----------------------- -----------------------
  `id`                    UUID                    Primary key

  `station_id`            UUID                    FK to `stations.id`

  `charger_code`          VARCHAR(100)            Required; unique
                                                  network identifier

  `charger_name`          VARCHAR(150)            Optional display name

  `vendor`                VARCHAR(150)            Manufacturer

  `model`                 VARCHAR(150)            Model

  `serial_number`         VARCHAR(150)            Optional; unique when
                                                  present

  `ocpp_version`          VARCHAR(20)             OCPP 1.6J / 2.0.1

  `max_power_kw`          NUMERIC(10,3)           Maximum rated power

  `manual_status`         VARCHAR(30)             Operational override
                                                  state, refined with
                                                  Module 06

  `installed_at`          DATE                    Installation date

  `created_at`            TIMESTAMPTZ             Creation timestamp

  `updated_at`            TIMESTAMPTZ             Last update timestamp

  `deleted_at`            TIMESTAMPTZ             Optional soft-delete
                                                  timestamp
  -----------------------------------------------------------------------

**Rules** - A charger belongs to one station. - A station may have many
chargers. - Charger configuration is managed by Root Administrator /
authorized administrators under the current permission policy. -
OCPP-reported status and manual operational override must be kept
distinct. - Do not use a single charger-level active-session
restriction: simultaneous sessions may be allowed on separate
connectors, subject to charger capacity and hardware support. -
`ocpp_version` should be validated against the supported protocol
versions. - Avoid duplicating charger identity and protocol fields in
the Module 05 CSMS runtime registration table.

### 3.8 `connectors`

**Purpose:** Represent the physical charging outlets/connectors on a
charger.

  -----------------------------------------------------------------------
  Column                  Proposed type           Constraint /
                                                  description
  ----------------------- ----------------------- -----------------------
  `id`                    UUID                    Primary key

  `charger_id`            UUID                    FK to `chargers.id`

  `connector_number`      INTEGER                 Connector number on
                                                  charger

  `connector_type`        VARCHAR(50)             Connector standard/type

  `power_type`            VARCHAR(20)             AC / DC

  `max_power_kw`          NUMERIC(10,3)           Connector rated power

  `ocpp_connector_id`     INTEGER                 Protocol connector
                                                  identifier where
                                                  applicable

  `created_at`            TIMESTAMPTZ             Creation timestamp

  `updated_at`            TIMESTAMPTZ             Last update timestamp
  -----------------------------------------------------------------------

Unique constraint: (`charger_id`, `connector_number`).

A charger may have multiple connectors. At most one active charging
session may use a physical connector at a time. A charger with multiple
connectors may run multiple sessions concurrently if hardware supports
it and total allocated power does not exceed its capacity.

### 3.9 `evses`

**Purpose:** Represent OCPP 2.0.1 EVSE entities.

  Column          Proposed type   Constraint / description
  --------------- --------------- --------------------------------
  `id`            UUID            Primary key
  `charger_id`    UUID            FK to `chargers.id`
  `evse_number`   INTEGER         EVSE number within charger
  `status`        VARCHAR(30)     Current normalized EVSE status
  `created_at`    TIMESTAMPTZ     Creation timestamp
  `updated_at`    TIMESTAMPTZ     Last update timestamp

Unique constraint: (`charger_id`, `evse_number`).

The EVSE model is included from the initial DGCharge design to support
OCPP 2.0.1. The physical inventory hierarchy remains Station → Charger →
Connector, with EVSE represented as the OCPP 2.0.1 logical structure.

### 3.10 `evse_connector_mappings`

**Purpose:** Map OCPP 2.0.1 EVSE connector references to the physical
connector inventory.

  -------------------------------------------------------------------------
  Column                    Proposed type           Constraint /
                                                    description
  ------------------------- ----------------------- -----------------------
  `id`                      UUID                    Primary key

  `evse_id`                 UUID                    FK to `evses.id`

  `connector_id`            UUID                    FK to `connectors.id`

  `evse_connector_number`   INTEGER                 OCPP connector number
                                                    within EVSE

  `created_at`              TIMESTAMPTZ             Creation timestamp
  -------------------------------------------------------------------------

Mapping constraints must prevent duplicate active mappings and ensure
that the mapped physical connector belongs to the same charger as the
EVSE. The exact mapping cardinality must follow the physical charger
model and OCPP device configuration.

### 3.11 `charger_status_history`

**Purpose:** Preserve status reports received from the charger through
OCPP.

  Column              Proposed type   Constraint / description
  ------------------- --------------- ---------------------------------
  `id`                UUID            Primary key
  `charger_id`        UUID            FK to `chargers.id`
  `status`            VARCHAR(30)     Reported status
  `error_code`        VARCHAR(100)    Optional OCPP error code
  `info`              TEXT            Optional diagnostic information
  `source_protocol`   VARCHAR(20)     OCPP 1.6J / 2.0.1
  `reported_at`       TIMESTAMPTZ     Charger-reported event time
  `received_at`       TIMESTAMPTZ     CSMS receive time

This table records OCPP-reported status history. It must not be confused
with manual maintenance/fault overrides managed by Module 06.

### 3.12 `connector_status_history`

**Purpose:** Preserve OCPP-reported status changes for individual
connectors.

  Column              Proposed type   Constraint / description
  ------------------- --------------- -----------------------------
  `id`                UUID            Primary key
  `connector_id`      UUID            FK to `connectors.id`
  `status`            VARCHAR(30)     Reported connector status
  `error_code`        VARCHAR(100)    Optional
  `source_protocol`   VARCHAR(20)     OCPP protocol
  `reported_at`       TIMESTAMPTZ     Charger-reported event time
  `received_at`       TIMESTAMPTZ     CSMS receive time

Connector status is important for Driver App availability. Only
connectors normalized as Available and not blocked by manual operational
state can be selected for a new charging session.

### 3.13 `tariffs`

**Purpose:** Define charging price schedules.

  Column            Proposed type   Constraint / description
  ----------------- --------------- ----------------------------
  `id`              UUID            Primary key
  `tariff_code`     VARCHAR(50)     Unique tariff code
  `tariff_name`     VARCHAR(150)    Required
  `currency_code`   CHAR(3)         Default `MMK`
  `price_per_kwh`   NUMERIC(14,4)   Charging price per kWh
  `status`          VARCHAR(20)     Active / inactive
  `description`     TEXT            Optional
  `created_by`      UUID            FK to Module 01 `users.id`
  `created_at`      TIMESTAMPTZ     Creation timestamp
  `updated_at`      TIMESTAMPTZ     Last update timestamp

Current tariff design: - Fixed MMK per kWh. - No time-of-day pricing in
the current scope. - No promotion or discount module. - Tariff values
must be snapshotted into each charging session by Module 05 so later
tariff changes do not rewrite historical charging cost.

### 3.14 `station_tariffs`

**Purpose:** Assign the default tariff to a station over an effective
period.

  Column             Proposed type   Constraint / description
  ------------------ --------------- ----------------------------
  `id`               UUID            Primary key
  `station_id`       UUID            FK to `stations.id`
  `tariff_id`        UUID            FK to `tariffs.id`
  `effective_from`   TIMESTAMPTZ     Start of validity
  `effective_to`     TIMESTAMPTZ     Optional end of validity
  `created_by`       UUID            FK to Module 01 `users.id`
  `created_at`       TIMESTAMPTZ     Creation timestamp

The station default tariff applies unless a valid connector-specific
override exists. Overlapping effective periods for the same station must
be prevented or explicitly resolved.

### 3.15 `connector_tariffs`

**Purpose:** Optional tariff override for an individual connector.

  Column             Proposed type   Constraint / description
  ------------------ --------------- ----------------------------
  `id`               UUID            Primary key
  `connector_id`     UUID            FK to `connectors.id`
  `tariff_id`        UUID            FK to `tariffs.id`
  `effective_from`   TIMESTAMPTZ     Start of validity
  `effective_to`     TIMESTAMPTZ     Optional end of validity
  `created_by`       UUID            FK to Module 01 `users.id`
  `created_at`       TIMESTAMPTZ     Creation timestamp

Tariff selection precedence: valid connector override first; otherwise
station default tariff. If neither exists, the system must prevent a new
paid charging session and report a configuration error.

### 3.16 `station_revenue_share_agreements`

**Purpose:** Define gross revenue-sharing agreements for partner-owned
stations.

  Column                     Proposed type   Constraint / description
  -------------------------- --------------- ---------------------------------------
  `id`                       UUID            Primary key
  `station_id`               UUID            FK to `stations.id`
  `partner_id`               UUID            FK to `station_partners.id`
  `agreement_code`           VARCHAR(80)     Unique agreement/version reference
  `partner_share_percent`    NUMERIC(7,4)    Partner share percentage
  `dgcharge_share_percent`   NUMERIC(7,4)    DGCharge share percentage
  `effective_from`           TIMESTAMPTZ     Agreement start
  `effective_to`             TIMESTAMPTZ     Optional agreement end
  `status`                   VARCHAR(20)     Draft / active / expired / terminated
  `created_by`               UUID            FK to Module 01 `users.id`
  `created_at`               TIMESTAMPTZ     Creation timestamp

**Rules** - Revenue sharing is calculated on gross customer charging
amount before gateway fees and operating deductions. - Gateway fees and
operating costs are recorded separately as expenses. - Share percentages
may differ by partner and, where contractually agreed, by station. -
Agreements are versioned by effective dates. - Historical session
revenue transactions must snapshot the applicable percentages and
calculated amounts. - Agreement changes must not rewrite past
transactions. - Partner-owned stations require an applicable valid
agreement before partner revenue-share accrual is calculated. -
Refund-related partner share adjustment timing remains a pending design
recommendation and must not be silently treated as a confirmed rule.

### 3.17 `station_revenue_share_transactions`

**Purpose:** Store the revenue-share calculation snapshot associated
with a charging session.

  ---------------------------------------------------------------------------------------------------
  Column                              Proposed type           Constraint / description
  ----------------------------------- ----------------------- ---------------------------------------
  `id`                                UUID                    Primary key

  `agreement_id`                      UUID                    FK to
                                                              `station_revenue_share_agreements.id`

  `session_id`                        UUID                    FK to Module 05 `charging_sessions.id`

  `station_id`                        UUID                    FK to `stations.id`, if retained as a
                                                              deliberate queryable reference

  `partner_id`                        UUID                    FK to `station_partners.id`

  `gross_charging_amount`             NUMERIC(14,2)           Gross amount used for split

  `partner_share_percent_snapshot`    NUMERIC(7,4)            Applied partner percentage

  `dgcharge_share_percent_snapshot`   NUMERIC(7,4)            Applied DGCharge percentage

  `partner_share_amount`              NUMERIC(14,2)           Calculated partner share

  `dgcharge_share_amount`             NUMERIC(14,2)           Calculated DGCharge share

  `currency_code`                     CHAR(3)                 Default `MMK`

  `calculated_at`                     TIMESTAMPTZ             Calculation timestamp

  `created_at`                        TIMESTAMPTZ             Record creation
  ---------------------------------------------------------------------------------------------------

The session is the source of the charging event and the agreement is the
source of the applied commercial terms. If `station_id` and `partner_id`
are stored as snapshot references for reporting, consistency with the
session and agreement must be enforced. Avoid implying that a station
directly owns this transaction independently of the session/agreement
relationship.

## 4. Relationships

  ---------------------------------------------------------------------------------------------------
  Parent                               Child                                  Relationship
  ------------------------------------ -------------------------------------- -----------------------
  `station_partners`                   `stations`                             One partner to many
                                                                              stations; station has
                                                                              zero or one partner
                                                                              owner

  `stations`                           `station_addresses`                    One to one or one to
                                                                              many, to be finalized
                                                                              for address history

  `stations`                           `station_photos`                       One to many

  `stations`                           `station_operating_hours`              One to many

  `stations`                           `station_ownership_history`            One to many

  `stations`                           `chargers`                             One to many

  `chargers`                           `connectors`                           One to many

  `chargers`                           `evses`                                One to many where OCPP
                                                                              2.0.1 applies

  `evses`                              `evse_connector_mappings`              One to many

  `connectors`                         `evse_connector_mappings`              One to many only as
                                                                              allowed by finalized
                                                                              mapping cardinality

  `chargers`                           `charger_status_history`               One to many

  `connectors`                         `connector_status_history`             One to many

  `tariffs`                            `station_tariffs`                      One to many

  `stations`                           `station_tariffs`                      One to many over time

  `tariffs`                            `connector_tariffs`                    One to many

  `connectors`                         `connector_tariffs`                    One to many over time

  `stations`                           `station_revenue_share_agreements`     One to many agreement
                                                                              versions

  `station_partners`                   `station_revenue_share_agreements`     One to many

  `station_revenue_share_agreements`   `station_revenue_share_transactions`   One to many

  Module 05 `charging_sessions`        `station_revenue_share_transactions`   One session to
                                                                              applicable share
                                                                              transaction record(s)
  ---------------------------------------------------------------------------------------------------

## 5. ERD Diagram

``` mermaid
erDiagram
    STATION_PARTNERS ||--o{ STATIONS : owns
    STATIONS ||--o{ STATION_ADDRESSES : has
    STATIONS ||--o{ STATION_PHOTOS : displays
    STATIONS ||--o{ STATION_OPERATING_HOURS : schedules
    STATIONS ||--o{ STATION_OWNERSHIP_HISTORY : records
    STATIONS ||--o{ CHARGERS : contains
    CHARGERS ||--o{ CONNECTORS : contains
    CHARGERS ||--o{ EVSES : exposes
    EVSES ||--o{ EVSE_CONNECTOR_MAPPINGS : maps
    CONNECTORS ||--o{ EVSE_CONNECTOR_MAPPINGS : maps
    CHARGERS ||--o{ CHARGER_STATUS_HISTORY : reports
    CONNECTORS ||--o{ CONNECTOR_STATUS_HISTORY : reports
    STATIONS ||--o{ STATION_TARIFFS : assigned
    TARIFFS ||--o{ STATION_TARIFFS : selected
    CONNECTORS ||--o{ CONNECTOR_TARIFFS : override
    TARIFFS ||--o{ CONNECTOR_TARIFFS : selected
    STATIONS ||--o{ STATION_REVENUE_SHARE_AGREEMENTS : governed_by
    STATION_PARTNERS ||--o{ STATION_REVENUE_SHARE_AGREEMENTS : signs
    STATION_REVENUE_SHARE_AGREEMENTS ||--o{ STATION_REVENUE_SHARE_TRANSACTIONS : snapshots
```

Cross-module relationship:
`station_revenue_share_transactions.session_id` references Module 05
`charging_sessions.id`.

## 6. Status and Availability Rules

The system must distinguish: 1. OCPP-reported charger status. 2.
OCPP-reported connector status. 3. Manual operational override (for
example maintenance or fault restriction).

A connector may be offered to a Driver only when: - The station and
charger are active. - The connector's latest normalized OCPP state is
Available. - No applicable manual maintenance/fault restriction blocks
it. - No active session or conflicting reservation occupies it. -
Charger power capacity permits the requested session.

A manual maintenance/fault restriction must make the affected equipment
unavailable even if OCPP reports Available. Module 06 owns the
operational override workflow and its audit/history. Module 02 owns the
physical inventory and OCPP-reported status history.

## 7. Tariff Rules

-   Current pricing basis: fixed MMK/kWh.
-   Default tariff is assigned at station level.
-   Optional connector tariff overrides the station default.
-   The applicable tariff is selected at the time the charging session
    is prepared.
-   Module 05 stores a session tariff snapshot.
-   Tariff changes must not alter historical session prices.
-   Promotions, coupons, and discount campaigns are outside the current
    scope.

## 8. Charger Capacity and Concurrent Charging

Do not enforce a single active session per charger.

Required constraints: - At most one active charging session per physical
connector. - Multiple connectors on one charger may run concurrent
sessions if the charger hardware supports it. - Sum of active power
allocations must not exceed the charger's maximum available capacity. -
Capacity allocation must be concurrency-safe in backend transaction
logic, using appropriate row locking or equivalent coordination. -
Dynamic power sharing may be used when supported by the charger; it must
not be assumed for hardware that does not support it.

The active-session uniqueness constraint belongs to Module 05
`charging_sessions`, keyed by `connector_id` and filtered to active
statuses.

## 9. Revenue Sharing Rules

-   Gross revenue sharing is the confirmed model.
-   Partner and DGCharge shares are calculated before gateway fees and
    operating deductions.
-   Gateway fees and operating expenses are separate finance records.
-   Agreement effective dates and percentage snapshots preserve
    historical accuracy.
-   Discounts/promotions are not part of the current product scope.
-   Refund-related revenue-share adjustment timing remains pending
    confirmation.

## 10. Access Control

  -----------------------------------------------------------------------
  Actor                               Station / Charger permissions
  ----------------------------------- -----------------------------------
  Root Administrator                  Full access

  Authorized Operations               Station management within granted
                                      scope

  Operations with assigned scope      Assigned stations only

  Site Attendant                      Assigned station operations only;
                                      no station ownership/configuration
                                      administration

  Finance                             Relevant station/partner financial
                                      information only; subject to
                                      Finance scope

  Fleet Manager                       No station administration; may view
                                      network stations for charging use

  Driver                              Read station, charger, connector,
                                      tariff, and availability
                                      information
  -----------------------------------------------------------------------

Operations must not see revenue, wallet balances, payments, financial
transactions, partner settlements, or payouts. Finance permissions are
separate.

## 11. Recommended Indexes and Constraints

  --------------------------------------------------------------------------
  Table                                  Recommended index / constraint
  -------------------------------------- -----------------------------------
  `stations`                             Unique `station_code`

  `stations`                             PostGIS GiST index on `location`

  `stations`                             Index (`ownership_type`, `status`)

  `station_addresses`                    Index (`station_id`)

  `station_photos`                       Index (`station_id`,
                                         `display_order`)

  `station_operating_hours`              Index (`station_id`, `day_of_week`)

  `station_partners`                     Unique `partner_code`

  `chargers`                             Unique `charger_code`

  `chargers`                             Unique serial number when present

  `chargers`                             Index (`station_id`,
                                         `manual_status`)

  `connectors`                           Unique (`charger_id`,
                                         `connector_number`)

  `evses`                                Unique (`charger_id`,
                                         `evse_number`)

  `evse_connector_mappings`              Unique mapping keys; validate
                                         same-charger relationship

  `charger_status_history`               Index (`charger_id`, `reported_at`
                                         DESC)

  `connector_status_history`             Index (`connector_id`,
                                         `reported_at` DESC)

  `tariffs`                              Unique `tariff_code`

  `station_tariffs`                      Index (`station_id`,
                                         `effective_from`, `effective_to`)

  `connector_tariffs`                    Index (`connector_id`,
                                         `effective_from`, `effective_to`)

  `station_revenue_share_agreements`     Index (`station_id`,
                                         `effective_from`, `effective_to`)

  `station_revenue_share_transactions`   Unique or idempotent key based on
                                         session/agreement business rule;
                                         index session and partner
  --------------------------------------------------------------------------

Use PostgreSQL exclusion constraints or transactional validation where
appropriate to prevent overlapping effective tariff/agreement periods.
Exact strategy will be selected during SQL implementation.

## 12. Cross-Module Dependencies

  -----------------------------------------------------------------------
  Module                              Dependency
  ----------------------------------- -----------------------------------
  Module 01 -- Core System & User     `created_by`, `updated_by`, and
  Management                          assignment references to users

  Module 03 -- Fleet & Driver         Drivers and fleets use the station
  Management                          network; no fleet-specific station
                                      whitelist is currently required

  Module 04 -- Wallet & Payment       Revenue-share settlements and
  Management                          partner payouts consume financial
                                      records

  Module 05 -- Charging Session,      Sessions reference stations,
  Reservation & OCPP                  chargers, connectors, tariffs, and
                                      revenue-share agreements

  Module 06 -- Site Attendant,        Manual charger status, faults,
  Operations & Maintenance            maintenance, and operational
                                      availability

  Module 07 -- Reports &              Station, charger, utilization,
  Configuration                       energy, and revenue reporting
  -----------------------------------------------------------------------

## 13. Design Decisions and Items to Refine

Confirmed design principles: - Station ownership types: `dg_owned` and
`partner_owned`. - One partner may own multiple stations; each
partner-owned station has one partner owner. - No Station Partner
Portal. - Station creation is restricted to Root Administrator /
authorized Operations. - Operators are limited by assigned station
scope. - Charger editing is not permitted to ordinary Operators. -
Physical hierarchy: Station → Charger → Connector. - OCPP 2.0.1 EVSE
structure is included from the initial design. - OCPP and manual status
must remain distinct. - Tariff model: station default plus optional
connector override. - Fixed MMK/kWh pricing; no promotion module. -
Gross revenue-sharing model with effective dates and historical
percentage snapshots. - One active session per connector, not per
charger; concurrent sessions are capacity-limited.

Implementation refinements: - Finalize station address cardinality and
address history policy. - Finalize the exact OCPP 2.0.1 EVSE/connector
mapping cardinality for supported charger models. - Define the
normalized status catalogue and mapping from OCPP 1.6J / 2.0.1 status
values. - Finalize whether manual status is stored as current state in
Module 06 with a separate event history, avoiding duplicate history
ownership. - Define tariff overlap prevention and tariff selection at
session preparation. - Define revenue-share transaction idempotency and
refund adjustment policy. - Confirm station operating-hours behavior for
overnight schedules and holiday exceptions.

## 14. Review Status

**Module 02: Design Review -- Passed with Refinements.**

This is a design document only. No SQL migrations, database creation,
OCPP integration, station API implementation, or operational testing has
been completed.

**Next document:** Module 03 -- Fleet & Driver Management ERD
Documentation.
