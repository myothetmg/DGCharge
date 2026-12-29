
# DGCharge – API Design
## 04. Station & Charger Management API Specification

**Document ID:** DGCH-API-04  
**Project:** DGCharge EV Charging Application  
**Version:** 1.0  
**Status:** Design Baseline  
**Date:** 2026-12-23

---

## 1. Purpose

This document defines the APIs for managing DGCharge charging stations, chargers, EVSEs, connectors, tariffs, station assignments, and operational availability.

It covers:

- Station Listing and Details
- Station Creation and Updates
- Station Status Management
- Station Map and Nearby Search
- Station Ownership
- Station Partner References
- Station Operator Assignments
- Charger Registration and Configuration
- EVSE Management
- Connector Management
- Tariff Management
- Charger and Connector Availability
- OCPP Status Integration

## 2. Architecture

```text
Admin / Operations / Driver / Attendant
                  |
                  v
              API Gateway
                  |
          +-------+-------+
          |               |
          v               v
    Station Service   Charger Service
          |               |
          +-------+-------+
                  |
                  v
              PostgreSQL
                  |
                  v
             OCPP CSMS
                  |
                  v
              Chargers
```

Station and charger management APIs use REST/JSON. Charger protocol communication is handled separately by the OCPP CSMS.

## 3. Base Paths

```text
/api/v1/stations
/api/v1/chargers
/api/v1/evses
/api/v1/connectors
/api/v1/tariffs
```

All endpoints require authentication unless explicitly marked public.

## 4. Authorization Rules

| Role | Station Access | Charger Access |
|---|---|---|
| ROOT_ADMIN | All stations | All chargers |
| OPERATIONS | Assigned or authorized stations | Assigned or authorized chargers |
| FINANCE_OPERATOR | Financially relevant station data only | No configuration access |
| FINANCE_OFFICER | Financially relevant station data only | No configuration access |
| SITE_ATTENDANT | Assigned stations only | Assigned station chargers |
| FLEET_MANAGER | Public station information | Public charger availability |
| FLEET_DRIVER | Public station information | Public charger availability |
| INDIVIDUAL_DRIVER | Public station information | Public charger availability |

### Important Governance Rules

1. Only Root Admin or authorized Operations users may create stations.
2. Site Attendants and other Operators cannot create stations.
3. Operators can access only stations assigned to them.
4. Only Root Admin or authorized Operations users may register or edit chargers.
5. Operators cannot edit charger configuration.
6. Partner-owned stations remain managed by authorized DGCharge personnel.
7. Station ownership and revenue-share agreements must follow the Station Partner Management rules.

## 5. List Stations API

### Endpoint

```http
GET /api/v1/stations
```

### Permission

`station.view`

### Query Parameters

| Parameter | Description |
|---|---|
| page | Page number |
| limit | Records per page |
| search | Station name or address |
| city | City filter |
| status | active / inactive / maintenance |
| ownership_type | dg_owned / partner_owned |
| sort_by | Allowed field |
| sort_order | asc / desc |

### Example

```http
GET /api/v1/stations?page=1&limit=20&city=Yangon&status=active
```

### Successful Response

```json
{
  "success": true,
  "data": [
    {
      "id": "station-uuid",
      "station_code": "DGC-YGN-001",
      "station_name": "Downtown Charging Station",
      "address": "Yangon, Myanmar",
      "city": "Yangon",
      "latitude": 16.8409,
      "longitude": 96.1735,
      "ownership_type": "dg_owned",
      "status": "active",
      "available_connectors": 4,
      "total_connectors": 6
    }
  ],
  "meta": {
    "pagination": {
      "page": 1,
      "limit": 20,
      "total_items": 1,
      "total_pages": 1
    }
  }
}
```

### Business Rules

- Results must respect station assignment scope for Operators.
- Driver-facing responses must expose only approved public fields.
- Internal partner and financial details must not be exposed to Drivers.
- Connector availability must reflect both OCPP and manual operational status.

## 6. Station Details API

### Endpoint

```http
GET /api/v1/stations/{station_id}
```

### Permission

`station.view`

### Successful Response

```json
{
  "success": true,
  "data": {
    "id": "station-uuid",
    "station_code": "DGC-YGN-001",
    "station_name": "Downtown Charging Station",
    "description": "Public EV charging station",
    "address": "Yangon, Myanmar",
    "city": "Yangon",
    "latitude": 16.8409,
    "longitude": 96.1735,
    "ownership_type": "dg_owned",
    "status": "active",
    "chargers": [
      {
        "id": "charger-uuid",
        "charger_code": "DGC-CH-001",
        "charger_name": "DC Fast Charger",
        "ocpp_version": "2.0.1",
        "status": "online",
        "connectors": [
          {
            "id": "connector-uuid",
            "connector_number": 1,
            "ocpp_status": "Available",
            "manual_status": "normal",
            "availability": "available"
          }
        ]
      }
    ]
  }
}
```

## 7. Create Station API

### Endpoint

```http
POST /api/v1/stations
```

### Permission

`station.create`

### Request Body

```json
{
  "station_code": "DGC-YGN-001",
  "station_name": "Downtown Charging Station",
  "description": "Public EV charging station",
  "address": "Downtown Yangon",
  "city": "Yangon",
  "region": "Yangon Region",
  "latitude": 16.8409,
  "longitude": 96.1735,
  "ownership_type": "dg_owned",
  "partner_id": null
}
```

### Validation Rules

- Station code must be unique.
- Station name is required.
- Address and city are required.
- Latitude must be between -90 and 90.
- Longitude must be between -180 and 180.
- Ownership type must be `dg_owned` or `partner_owned`.
- A partner-owned station must reference a valid partner.
- A DGCharge-owned station must not reference a partner.

### Successful Response

HTTP 201

```json
{
  "success": true,
  "data": {
    "id": "new-station-uuid",
    "station_code": "DGC-YGN-001",
    "station_name": "Downtown Charging Station",
    "ownership_type": "dg_owned",
    "status": "active"
  }
}
```

### Business Rules

- Only Root Admin or explicitly authorized Operations users may create stations.
- Station creation must be audited.
- Station creation must not automatically create a charger.
- Station ownership changes must use a controlled workflow.

## 8. Update Station API

### Endpoint

```http
PATCH /api/v1/stations/{station_id}
```

### Permission

`station.update`

### Request Body

```json
{
  "station_name": "Updated Charging Station",
  "address": "Updated Address",
  "city": "Yangon",
  "description": "Updated station description"
}
```

### Business Rules

- Only authorized administrators may update station configuration.
- Operators and Site Attendants cannot edit station master data.
- Ownership changes require a controlled administrative process.
- All changes must be audited.
- Historical charging transactions must remain unchanged.

## 9. Station Status Management API

### Activate Station

```http
POST /api/v1/stations/{station_id}/activate
```

### Deactivate Station

```http
POST /api/v1/stations/{station_id}/deactivate
```

### Maintenance Status

```http
POST /api/v1/stations/{station_id}/maintenance
```

Example:

```json
{
  "reason": "Scheduled maintenance"
}
```

### Business Rules

- Station status changes must be audited.
- Inactive or maintenance stations must not accept new charging sessions.
- Active sessions require a controlled stop or continuation decision.
- Station operational status must reflect relevant charger and connector states.

## 10. Nearby Stations API

### Endpoint

```http
GET /api/v1/stations/nearby
```

### Query Parameters

| Parameter | Description |
|---|---|
| latitude | User latitude |
| longitude | User longitude |
| radius_km | Search radius |
| connector_type | Connector type |
| availability | Availability filter |
| page | Page number |
| limit | Result limit |

### Example

```http
GET /api/v1/stations/nearby?latitude=16.8409&longitude=96.1735&radius_km=10
```

### Successful Response

```json
{
  "success": true,
  "data": [
    {
      "id": "station-uuid",
      "station_name": "Downtown Charging Station",
      "distance_km": 1.25,
      "latitude": 16.8409,
      "longitude": 96.1735,
      "available_connectors": 3,
      "total_connectors": 4
    }
  ]
}
```

### Business Rules

- Use PostGIS spatial queries.
- Validate coordinates and radius.
- Return only publicly discoverable stations.
- Sort by distance when distance sorting is requested.
- Do not expose internal station assignments.

## 11. Station Assignment APIs

Operators and Site Attendants must be assigned to stations by authorized administrators.

### List Station Assignments

```http
GET /api/v1/stations/{station_id}/assignments
```

Permission: `station.assignment.view`

### Assign User

```http
POST /api/v1/stations/{station_id}/assignments
```

Request:

```json
{
  "user_id": "user-uuid",
  "assignment_type": "SITE_ATTENDANT"
}
```

### Remove Assignment

```http
DELETE /api/v1/stations/{station_id}/assignments/{assignment_id}
```

Permission: `station.assignment.manage`

### Business Rules

- Only authorized administrators may assign users.
- One user may be assigned to multiple stations.
- One station may have multiple assigned users.
- Operators must not access unassigned stations unless another explicit permission scope allows it.
- Assignment changes must be audited.

## 12. List Chargers API

### Endpoint

```http
GET /api/v1/chargers
```

### Permission

`charger.view`

### Query Parameters

| Parameter | Description |
|---|---|
| station_id | Station filter |
| search | Charger code or name |
| status | online / offline |
| ocpp_version | 1.6J / 2.0.1 |
| page | Page number |
| limit | Result limit |

### Example

```http
GET /api/v1/chargers?station_id=station-uuid&page=1&limit=20
```

### Successful Response

```json
{
  "success": true,
  "data": [
    {
      "id": "charger-uuid",
      "station_id": "station-uuid",
      "charger_code": "DGC-CH-001",
      "charger_name": "DC Fast Charger",
      "vendor": "Example Vendor",
      "model": "Example Model",
      "ocpp_version": "2.0.1",
      "connection_status": "online",
      "manual_status": "normal",
      "last_heartbeat_at": "2026-12-23T07:30:00Z"
    }
  ]
}
```

## 13. Charger Details API

### Endpoint

```http
GET /api/v1/chargers/{charger_id}
```

### Permission

`charger.view`

### Response

```json
{
  "success": true,
  "data": {
    "id": "charger-uuid",
    "station_id": "station-uuid",
    "charger_code": "DGC-CH-001",
    "charger_name": "DC Fast Charger",
    "vendor": "Example Vendor",
    "model": "Example Model",
    "serial_number": "SN-000001",
    "ocpp_version": "2.0.1",
    "connection_status": "online",
    "manual_status": "normal",
    "evses": [],
    "last_heartbeat_at": "2026-12-23T07:30:00Z"
  }
}
```

## 14. Create Charger API

### Endpoint

```http
POST /api/v1/chargers
```

### Permission

`charger.create`

### Request Body

```json
{
  "station_id": "station-uuid",
  "charger_code": "DGC-CH-001",
  "charger_name": "DC Fast Charger",
  "vendor": "Example Vendor",
  "model": "Example Model",
  "serial_number": "SN-000001",
  "ocpp_version": "2.0.1"
}
```

### Validation Rules

- Station must exist and be eligible.
- Charger code must be unique.
- Serial number uniqueness must be enforced where provided.
- OCPP version must be supported.
- Charger identity must follow the configured CSMS identity policy.

### Business Rules

- Only Root Admin or authorized Operations users may create chargers.
- Operators cannot create or edit chargers.
- Charger registration must be audited.
- OCPP connection credentials must not be returned in normal API responses.

## 15. Update Charger API

### Endpoint

```http
PATCH /api/v1/chargers/{charger_id}
```

### Permission

`charger.update`

### Request Body

```json
{
  "charger_name": "Updated DC Fast Charger",
  "vendor": "Updated Vendor",
  "model": "Updated Model"
}
```

### Business Rules

- Only authorized administrators may update charger configuration.
- Charger identity and protocol changes require a controlled process.
- Historical charging data must remain unchanged.
- Configuration changes must be audited.

## 16. EVSE Management APIs

DGCharge includes EVSE support in the initial architecture for OCPP 2.0.1 compatibility.

### List EVSEs

```http
GET /api/v1/chargers/{charger_id}/evses
```

### Get EVSE Details

```http
GET /api/v1/evses/{evse_id}
```

### Create EVSE

```http
POST /api/v1/chargers/{charger_id}/evses
```

Request:

```json
{
  "evse_number": 1,
  "evse_name": "EVSE 1"
}
```

### Update EVSE

```http
PATCH /api/v1/evses/{evse_id}
```

### Business Rules

- EVSE belongs to one physical charger.
- EVSE identifiers must follow the OCPP mapping rules.
- An EVSE may contain one or more connectors according to equipment capability.
- EVSE configuration changes must be audited.

## 17. Connector Management APIs

### List Connectors

```http
GET /api/v1/chargers/{charger_id}/connectors
```

### Connector Details

```http
GET /api/v1/connectors/{connector_id}
```

### Create Connector

```http
POST /api/v1/evses/{evse_id}/connectors
```

Request:

```json
{
  "connector_number": 1,
  "connector_type": "CCS2",
  "power_type": "DC",
  "max_power_kw": 120
}
```

### Update Connector

```http
PATCH /api/v1/connectors/{connector_id}
```

### Business Rules

- Connector must belong to a valid EVSE.
- Connector number must be unique within its applicable equipment scope.
- Connector type and power type must be validated.
- One physical connector can have only one active charging session at a time.
- A multi-connector charger may support simultaneous sessions subject to its capacity.
- Connector status must distinguish OCPP status from manual status.

## 18. Tariff Management APIs

DGCharge uses:

- Station Default Tariff
- Optional Connector Override Tariff

### List Tariffs

```http
GET /api/v1/tariffs
```

### Get Tariff Details

```http
GET /api/v1/tariffs/{tariff_id}
```

### Create Tariff

```http
POST /api/v1/tariffs
```

Request:

```json
{
  "tariff_name": "Standard DC Charging",
  "currency": "MMK",
  "pricing_model": "PER_KWH",
  "price_per_kwh": 800,
  "effective_from": "2026-12-23T00:00:00Z"
}
```

### Assign Station Default Tariff

```http
PUT /api/v1/stations/{station_id}/default-tariff
```

Request:

```json
{
  "tariff_id": "tariff-uuid"
}
```

### Assign Connector Override Tariff

```http
PUT /api/v1/connectors/{connector_id}/tariff
```

Request:

```json
{
  "tariff_id": "tariff-uuid"
}
```

### Business Rules

- Currency is MMK.
- Pricing model is fixed MMK/kWh.
- Time-of-day pricing is not included.
- Promotions and coupon discounts are not included.
- Connector override tariff takes precedence over station default tariff.
- Tariff changes must preserve historical transaction prices.
- Charging sessions must snapshot the applicable tariff at session start.

## 19. Charger and Connector Status APIs

### Get Charger Status

```http
GET /api/v1/chargers/{charger_id}/status
```

### Get Connector Status

```http
GET /api/v1/connectors/{connector_id}/status
```

### Set Manual Charger Status

```http
POST /api/v1/chargers/{charger_id}/manual-status
```

Request:

```json
{
  "manual_status": "maintenance",
  "reason": "Scheduled inspection"
}
```

### Set Manual Connector Status

```http
POST /api/v1/connectors/{connector_id}/manual-status
```

Request:

```json
{
  "manual_status": "out_of_service",
  "reason": "Connector damage"
}
```

### Business Rules

OCPP status and manual status must remain separate.

Example:

| OCPP Status | Manual Status | Effective Availability |
|---|---|---|
| Available | Normal | Available |
| Available | Maintenance | Unavailable |
| Charging | Normal | Occupied |
| Faulted | Normal | Unavailable |
| Unavailable | Normal | Unavailable |

Manual maintenance or fault status must prevent new charging sessions even if OCPP reports Available.

Status changes must be audited with actor, timestamp, reason, and previous/new state.

## 20. Station Availability API

### Endpoint

```http
GET /api/v1/stations/{station_id}/availability
```

### Purpose

Return real-time operational availability for Drivers and authorized users.

### Response

```json
{
  "success": true,
  "data": {
    "station_id": "station-uuid",
    "station_status": "active",
    "total_connectors": 6,
    "available_connectors": 3,
    "occupied_connectors": 2,
    "unavailable_connectors": 1,
    "connectors": [
      {
        "connector_id": "connector-uuid",
        "connector_number": 1,
        "availability": "available",
        "power_kw": 120,
        "connector_type": "CCS2"
      }
    ],
    "last_updated_at": "2026-12-23T07:30:00Z"
  }
}
```

Availability must use the effective state derived from OCPP status, manual status, station status, and active session state.

## 21. OCPP Integration References

OCPP CSMS owns charger communication and protocol processing.

Station and Charger APIs may expose operational information such as:

- OCPP version
- Connection status
- Last heartbeat
- Last status update
- Charger registration status
- EVSE and connector mapping

REST endpoints must not directly simulate OCPP messages.

Remote Start and Remote Stop commands are defined in the Charging Session and OCPP API specifications.

## 22. Standard Error Codes

| Error Code | Description |
|---|---|
| STATION_NOT_FOUND | Station does not exist |
| STATION_CODE_EXISTS | Station code already exists |
| STATION_NOT_ACTIVE | Station is not active |
| STATION_ACCESS_DENIED | User cannot access station |
| PARTNER_NOT_FOUND | Partner does not exist |
| INVALID_OWNERSHIP_TYPE | Invalid ownership configuration |
| CHARGER_NOT_FOUND | Charger does not exist |
| CHARGER_CODE_EXISTS | Charger code already exists |
| CHARGER_NOT_REGISTERED | Charger not registered with CSMS |
| EVSE_NOT_FOUND | EVSE does not exist |
| CONNECTOR_NOT_FOUND | Connector does not exist |
| CONNECTOR_BUSY | Connector has an active session |
| INVALID_CONNECTOR_TYPE | Invalid connector type |
| INVALID_OCPP_VERSION | Unsupported OCPP version |
| TARIFF_NOT_FOUND | Tariff does not exist |
| INVALID_TARIFF | Invalid tariff configuration |
| STATION_ASSIGNMENT_REQUIRED | User is not assigned to station |
| MANUAL_STATUS_BLOCKED | Manual status prevents operation |
| VALIDATION_ERROR | Request validation failed |

## 23. API Endpoint Summary

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /stations | List stations |
| GET | /stations/{id} | Station details |
| POST | /stations | Create station |
| PATCH | /stations/{id} | Update station |
| POST | /stations/{id}/activate | Activate station |
| POST | /stations/{id}/deactivate | Deactivate station |
| POST | /stations/{id}/maintenance | Set maintenance |
| GET | /stations/nearby | Nearby stations |
| GET | /stations/{id}/assignments | List assignments |
| POST | /stations/{id}/assignments | Assign user |
| DELETE | /stations/{id}/assignments/{assignment_id} | Remove assignment |
| GET | /chargers | List chargers |
| GET | /chargers/{id} | Charger details |
| POST | /chargers | Create charger |
| PATCH | /chargers/{id} | Update charger |
| GET | /chargers/{id}/evses | List EVSEs |
| GET | /evses/{id} | EVSE details |
| POST | /chargers/{id}/evses | Create EVSE |
| PATCH | /evses/{id} | Update EVSE |
| GET | /chargers/{id}/connectors | List connectors |
| GET | /connectors/{id} | Connector details |
| POST | /evses/{id}/connectors | Create connector |
| PATCH | /connectors/{id} | Update connector |
| GET | /tariffs | List tariffs |
| POST | /tariffs | Create tariff |
| PUT | /stations/{id}/default-tariff | Set station tariff |
| PUT | /connectors/{id}/tariff | Set connector override |
| GET | /chargers/{id}/status | Charger status |
| GET | /connectors/{id}/status | Connector status |
| POST | /chargers/{id}/manual-status | Set manual charger status |
| POST | /connectors/{id}/manual-status | Set manual connector status |
| GET | /stations/{id}/availability | Station availability |

## 24. Implementation Notes

- Use PostGIS for nearby station searches.
- Enforce station assignment scope in every relevant query.
- Separate public station information from internal operational information.
- Enforce admin-only station and charger configuration.
- Keep OCPP and manual statuses separate.
- Use effective availability for Driver-facing responses.
- Snapshot tariff details for every charging session.
- Use audit logging for all administrative changes.
- Use database transactions for multi-resource configuration changes.
- Validate station, charger, EVSE, and connector relationships.
- Protect against duplicate charger registration.

## 25. Next Document

**DGCH-API-05: Fleet & Driver Management API Specification**

The next document will define:

- Fleet Management
- Fleet Company Profile
- Fleet Manager Assignment
- Fleet Driver Management
- Driver Vehicle Management
- Fleet Vehicle Management
- Vehicle Assignment History
- Driver Allowance Management
- Fleet Payment Responsibility
- Driver Account Status
- Driver Profile and Account Closure
