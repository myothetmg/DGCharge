
# DGCharge – API Design
## 05. Fleet & Driver Management API Specification

**Document ID:** DGCH-API-05  
**Project:** DGCharge EV Charging Application  
**Version:** 1.0  
**Status:** Design Baseline  
**Date:** 2026-12-23

---

## 1. Purpose

This document defines the APIs for managing DGCharge fleets, fleet managers, fleet drivers, individual drivers, vehicles, vehicle assignments, driver allowances, and fleet charging policies.

The module covers:

- Fleet Company Profile
- Fleet Management
- Fleet Manager Assignment
- Fleet Driver Management
- Individual Driver Management
- Fleet Vehicle Management
- Individual Driver Vehicle Management
- Vehicle Assignment History
- Driver Charging Allowances
- Fleet Payment Responsibility
- Driver Account Lifecycle
- Driver Profile Management
- Driver Account Closure Requests
- Fleet and Driver Audit History

## 2. Architecture

```text
       Root Admin / Fleet Manager
                   |
                   v
               API Gateway
                   |
          +--------+--------+
          |                 |
          v                 v
     Fleet Service     Driver Service
          |                 |
          +--------+--------+
                   |
                   v
             Vehicle Service
                   |
                   v
           Allowance Service
                   |
                   v
               PostgreSQL
```

Fleet and Driver APIs use REST/JSON.

Wallet and financial transaction processing are handled by the Wallet & Payment module. This module stores and manages fleet policies and driver allowance rules and integrates with the Finance module when charging payments are processed.

## 3. Base Paths

```text
/api/v1/fleets
/api/v1/fleet-managers
/api/v1/fleet-drivers
/api/v1/drivers
/api/v1/vehicles
/api/v1/allowances
```

All protected endpoints require authentication.

## 4. Authorization Rules

| Role | Access Scope |
|---|---|
| ROOT_ADMIN | All fleets and drivers |
| OPERATIONS | Authorized fleet and driver operations |
| FLEET_MANAGER | Own fleet only |
| FLEET_DRIVER | Own profile, assigned vehicles and permitted fleet information |
| INDIVIDUAL_DRIVER | Own profile, vehicles, wallet and sessions |
| FINANCE_OPERATOR | Authorized fleet financial information |
| FINANCE_OFFICER | Authorized financial approval functions |

### 4.1 Important Rules

1. One Fleet Manager can manage exactly one fleet.
2. One fleet has exactly one active Fleet Manager.
3. Root Admin creates and assigns Fleet Manager accounts.
4. Fleet Managers cannot create another Fleet Manager.
5. Fleet Managers can create and manage drivers within their own fleet.
6. Fleet Managers cannot access another fleet.
7. Fleet Driver accounts cannot be created outside the authorized Fleet workflow.
8. Individual Drivers use the individual registration workflow.
9. Vehicle ownership must be exactly one of Fleet or Individual Driver.
10. A vehicle may have multiple driver assignments over time, but only one active driver at a time.

## 5. Fleet Management APIs

### 5.1 List Fleets

Endpoint:

```http
GET /api/v1/fleets
```

Permission:

`fleet.view`

Query Parameters:

| Parameter | Description |
|---|---|
| page | Page number |
| limit | Records per page |
| search | Fleet name or company information |
| status | Fleet status |
| sort_by | Allowed sorting field |
| sort_order | asc / desc |

Example:

```http
GET /api/v1/fleets?page=1&limit=20&status=active
```

Response:

```json
{
  "success": true,
  "data": [
    {
      "id": "fleet-uuid",
      "fleet_code": "FLEET-001",
      "fleet_name": "Example Transport Co.",
      "status": "active",
      "fleet_manager": {
        "user_id": "manager-uuid",
        "full_name": "Fleet Manager"
      },
      "driver_count": 25,
      "vehicle_count": 18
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

Business Rules:

- Root Admin can view all fleets.
- Fleet Manager can view only their own fleet.
- Other roles require explicit permissions.
- Financial information must not be included unless authorized.

### 5.2 Get Fleet Details

Endpoint:

```http
GET /api/v1/fleets/{fleet_id}
```

Permission:

`fleet.view`

Response:

```json
{
  "success": true,
  "data": {
    "id": "fleet-uuid",
    "fleet_code": "FLEET-001",
    "fleet_name": "Example Transport Co.",
    "company_phone": "+959123456789",
    "company_email": "fleet@example.com",
    "address": "Yangon, Myanmar",
    "status": "active",
    "fleet_manager_id": "manager-uuid",
    "driver_count": 25,
    "vehicle_count": 18,
    "created_at": "2026-12-23T07:30:00Z"
  }
}
```

### 5.3 Create Fleet

Endpoint:

```http
POST /api/v1/fleets
```

Permission:

`fleet.create`

Request:

```json
{
  "fleet_code": "FLEET-001",
  "fleet_name": "Example Transport Co.",
  "company_phone": "+959123456789",
  "company_email": "fleet@example.com",
  "address": "Yangon, Myanmar"
}
```

Validation:

- Fleet name is required.
- Fleet code must be unique.
- Company phone and email must follow configured validation.
- Company registration documents are not mandatory.
- Fleet profile is an operational company profile.

Business Rules:

- Only Root Admin or explicitly authorized Operations users can create fleets.
- Creating a fleet does not automatically create a Fleet Manager.
- Fleet creation must be audited.

### 5.4 Update Fleet

Endpoint:

```http
PATCH /api/v1/fleets/{fleet_id}
```

Permission:

`fleet.update`

Request:

```json
{
  "fleet_name": "Updated Transport Company",
  "company_phone": "+959987654321",
  "address": "Mandalay, Myanmar"
}
```

Business Rules:

- Fleet Manager may update only fields explicitly permitted for self-service.
- Root Admin or authorized Operations users can update administrative fields.
- Fleet ownership and manager relationships cannot be changed through general profile updates.
- All changes must be audited.

### 5.5 Activate Fleet

```http
POST /api/v1/fleets/{fleet_id}/activate
```

### 5.6 Deactivate Fleet

```http
POST /api/v1/fleets/{fleet_id}/deactivate
```

Request:

```json
{
  "reason": "Fleet service temporarily suspended"
}
```

Business Rules:

- Only authorized administrators may change fleet status.
- Deactivation must follow the fleet operational lifecycle.
- Existing financial and charging history must be retained.
- New fleet charging must be blocked according to the applicable fleet status policy.

## 6. Fleet Manager Assignment APIs

### 6.1 Assign Fleet Manager

Endpoint:

```http
POST /api/v1/fleets/{fleet_id}/manager
```

Permission:

`fleet.manager.assign`

Request:

```json
{
  "user_id": "manager-user-uuid",
  "effective_from": "2026-12-23T00:00:00Z",
  "reason": "Initial fleet manager assignment"
}
```

Business Rules:

- Only Root Admin can create and assign Fleet Manager accounts.
- A Fleet Manager may be assigned to exactly one fleet.
- A fleet may have only one active Fleet Manager.
- The user must have the Fleet Manager role.
- Assignment history must be retained.
- A manager replacement must revoke the previous manager's fleet access.
- Previous manager actions and audit history must remain available.

### 6.2 Replace Fleet Manager

Endpoint:

```http
POST /api/v1/fleets/{fleet_id}/manager/replace
```

Permission:

`fleet.manager.replace`

Request:

```json
{
  "new_manager_user_id": "new-manager-uuid",
  "effective_at": "2026-12-23T00:00:00Z",
  "reason": "Fleet manager replacement"
}
```

Business Rules:

1. Validate the current Fleet Manager assignment.
2. Validate the new manager account.
3. Ensure the new manager is not assigned to another fleet.
4. End the previous manager assignment.
5. Create the new assignment.
6. Revoke the previous manager's access to the fleet.
7. Apply all changes in one database transaction.
8. Record the replacement in the audit log.

## 7. Fleet Driver Management APIs

### 7.1 List Fleet Drivers

Endpoint:

```http
GET /api/v1/fleets/{fleet_id}/drivers
```

Permission:

`fleet.driver.view`

Query Parameters:

- page
- limit
- search
- status
- sort_by
- sort_order

Business Rules:

- Fleet Manager can access only their own fleet.
- Root Admin can access all fleets.
- Drivers belonging to other fleets must not be exposed.

### 7.2 Get Fleet Driver Details

```http
GET /api/v1/fleet-drivers/{driver_id}
```

Permission:

`fleet.driver.view`

Response:

```json
{
  "success": true,
  "data": {
    "id": "fleet-driver-uuid",
    "user_id": "user-uuid",
    "fleet_id": "fleet-uuid",
    "full_name": "Example Driver",
    "email": "driver@example.com",
    "phone": "+959123456789",
    "status": "active",
    "assigned_vehicles": [],
    "allowance_summary": {
      "period_type": "monthly",
      "limit_amount": 300000,
      "used_amount": 80000,
      "remaining_amount": 220000
    }
  }
}
```

### 7.3 Create Fleet Driver

Endpoint:

```http
POST /api/v1/fleets/{fleet_id}/drivers
```

Permission:

`fleet.driver.create`

Request:

```json
{
  "full_name": "Example Driver",
  "email": "driver@example.com",
  "phone": "+959123456789",
  "initial_password": "TemporaryPassword123!"
}
```

Business Rules:

- Fleet Manager may create drivers only within their own fleet.
- Root Admin may create drivers for any fleet.
- Email must be unique.
- Password must meet DGCharge security requirements.
- Fleet Driver must change the initial password on first login.
- Driver creation must be audited.

### 7.4 Update Fleet Driver

```http
PATCH /api/v1/fleet-drivers/{driver_id}
```

Permission:

`fleet.driver.update`

Request:

```json
{
  "full_name": "Updated Driver Name",
  "phone": "+959987654321"
}
```

Business Rules:

- Fleet Manager may update permitted driver information in their own fleet.
- Phone number changes require SMS OTP verification.
- Sensitive identity and authorization fields cannot be changed through this endpoint.
- All changes must be audited.

### 7.5 Import Fleet Drivers

Endpoint:

```http
POST /api/v1/fleets/{fleet_id}/drivers/import
```

Permission:

`fleet.driver.import`

Content-Type:

`multipart/form-data`

Fields:

- `file`: Excel file
- `validate_only`: true / false

Supported format:

- `.xlsx`

Business Rules:

- Password columns are not accepted.
- The import process must validate required fields.
- Duplicate emails must be detected.
- Invalid rows must be reported.
- A preview/validation-only mode should be supported.
- The response must include success and failure counts.
- Large imports should use asynchronous processing.
- Import results must be downloadable or viewable through an authorized result endpoint.

Example response:

```json
{
  "success": true,
  "data": {
    "job_id": "import-job-uuid",
    "total_rows": 100,
    "valid_rows": 95,
    "invalid_rows": 5,
    "status": "validation_completed"
  }
}
```

### 7.6 Get Import Job Status

```http
GET /api/v1/fleets/{fleet_id}/drivers/import-jobs/{job_id}
```

### 7.7 Deactivate Fleet Driver

```http
POST /api/v1/fleet-drivers/{driver_id}/deactivate
```

Permission:

`fleet.driver.deactivate`

Request:

```json
{
  "reason": "Employment ended"
}
```

Business Rules:

- Block new fleet charging.
- Revoke or restrict the driver's fleet access.
- End active vehicle assignments.
- Disable use of fleet allowance.
- Handle active charging sessions through the controlled session-stop workflow.
- Preserve charging and financial history.
- Personal wallet handling must follow Finance policy.

### 7.8 Reactivate Fleet Driver

```http
POST /api/v1/fleet-drivers/{driver_id}/reactivate
```

Permission:

`fleet.driver.reactivate`

Business Rules:

- Root Admin or the driver's own Fleet Manager may reactivate.
- Fleet Manager cannot reactivate a driver belonging to another fleet.
- Previous assignments must not automatically become active without validation.
- Previous tokens must not become valid again.
- New login is required.

## 8. Individual Driver APIs

Individual Driver registration and self-service are separate from Fleet Driver management.

### 8.1 List Individual Drivers

```http
GET /api/v1/drivers
```

Permission:

`driver.view`

### 8.2 Get Individual Driver

```http
GET /api/v1/drivers/{driver_id}
```

### 8.3 Individual Driver Registration

```http
POST /api/v1/drivers/register
```

Public endpoint.

Request:

```json
{
  "full_name": "Example Driver",
  "email": "driver@example.com",
  "phone": "+959123456789",
  "password": "SecurePassword123!",
  "preferred_language": "en"
}
```

Business Rules:

- Email must be unique.
- Phone number must follow verification policy.
- Password must meet security policy.
- Registration must follow OTP verification where required.
- New account must follow the configured account activation workflow.

### 8.4 Update Own Driver Profile

```http
PATCH /api/v1/drivers/me
```

Authentication required.

Request:

```json
{
  "full_name": "Updated Name",
  "preferred_language": "my"
}
```

Business Rules:

- Drivers may update permitted personal profile fields.
- Phone changes require OTP verification.
- Drivers cannot update account status or administrative permissions.

### 8.5 Driver Account Closure Request

```http
POST /api/v1/drivers/me/closure-requests
```

Request:

```json
{
  "reason": "I no longer need the DGCharge service"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "request_id": "closure-request-uuid",
    "status": "pending_review"
  }
}
```

Business Rules:

- Individual Driver initiates the closure request.
- Root Admin reviews the request.
- Wallet balance must be referred to Finance.
- Refund approval is required before any eligible refund.
- Financial and charging history must be retained according to retention policy.
- Closure must not be treated as immediate hard deletion.

### 8.6 Review Account Closure Request

```http
POST /api/v1/drivers/{driver_id}/closure-requests/{request_id}/review
```

Permission:

`driver.closure.review`

Request:

```json
{
  "decision": "approved",
  "reason": "Account closure approved"
}
```

Allowed decisions:

- approved
- rejected

Business Rules:

- Only Root Admin or authorized reviewers may approve/reject.
- Finance must review wallet balance separately.
- Approval must not bypass refund controls.
- Preserve historical references and audit records.

### 8.7 Reactivate Individual Driver

```http
POST /api/v1/drivers/{driver_id}/reactivate
```

Permission:

`driver.reactivate`

Business Rules:

- Root Admin may reactivate directly.
- Driver may submit a reactivation request where configured.
- Request-based reactivation requires Root Admin review.
- Security and account status must be validated before reactivation.

## 9. Vehicle Management APIs

DGCharge supports two vehicle ownership types:

- Fleet-owned vehicles
- Individual Driver-owned vehicles

Every vehicle must have exactly one owner.

### 9.1 List Vehicles

```http
GET /api/v1/vehicles
```

Permission:

`vehicle.view`

Query Parameters:

- page
- limit
- search
- owner_type
- fleet_id
- driver_id
- status

Business Rules:

- Fleet Managers can access only their fleet vehicles.
- Individual Drivers can access only their own vehicles.
- Root Admin can access all vehicles.
- Plate numbers must be globally unique within DGCharge.

### 9.2 Get Vehicle Details

```http
GET /api/v1/vehicles/{vehicle_id}
```

Response:

```json
{
  "success": true,
  "data": {
    "id": "vehicle-uuid",
    "plate_number": "YGN-1A-1234",
    "brand": "Toyota",
    "model": "Example Model",
    "owner_type": "fleet",
    "fleet_id": "fleet-uuid",
    "status": "active",
    "active_driver_id": "driver-uuid"
  }
}
```

### 9.3 Create Fleet Vehicle

```http
POST /api/v1/fleets/{fleet_id}/vehicles
```

Permission:

`fleet.vehicle.create`

Request:

```json
{
  "plate_number": "YGN-1A-1234",
  "brand": "Toyota",
  "model": "Example Model"
}
```

Business Rules:

- Fleet Manager can register vehicles only for their own fleet.
- Root Admin can register vehicles for any fleet.
- Plate number is required.
- Brand and model are optional.
- Vehicle owner must be the specified fleet.
- Duplicate plate numbers must be rejected.

### 9.4 Update Fleet Vehicle

```http
PATCH /api/v1/vehicles/{vehicle_id}
```

Permission:

`vehicle.update`

Business Rules:

- Only authorized Fleet Manager or Root Admin may update fleet vehicle information.
- Ownership cannot be changed through a normal profile update.
- Historical assignments and charging records must remain unchanged.

### 9.5 Register Individual Driver Vehicle

```http
POST /api/v1/drivers/me/vehicles
```

Authentication required.

Request:

```json
{
  "plate_number": "YGN-2B-5678",
  "brand": "Nissan",
  "model": "Leaf"
}
```

Business Rules:

- Individual Driver may register multiple vehicles.
- Plate number is required.
- Brand and model are optional.
- Vehicle owner must be the authenticated Individual Driver.
- Plate number must be globally unique.

### 9.6 List My Vehicles

```http
GET /api/v1/drivers/me/vehicles
```

### 9.7 Update My Vehicle

```http
PATCH /api/v1/drivers/me/vehicles/{vehicle_id}
```

The authenticated user must own the vehicle.

### 9.8 Delete Vehicle

```http
DELETE /api/v1/vehicles/{vehicle_id}
```

Permission:

`vehicle.delete`

Business Rules:

- If no charging history or dependent records exist, hard deletion may be allowed after confirmation.
- If charging history exists, hard deletion is prohibited.
- Historical vehicles must be preserved.
- Authorized ownership transfer or deactivation workflows must be used where applicable.
- Fleet Manager cannot delete another fleet's vehicle.
- Individual Driver cannot delete another driver's vehicle.

## 10. Vehicle Assignment APIs

A fleet vehicle may be assigned to different Fleet Drivers over time.

Only one active driver may be assigned to a vehicle at a time.

### 10.1 Assign Vehicle to Driver

```http
POST /api/v1/fleet-drivers/{driver_id}/vehicles
```

Permission:

`fleet.vehicle.assign`

Request:

```json
{
  "vehicle_id": "vehicle-uuid",
  "effective_from": "2026-12-23T00:00:00Z"
}
```

Business Rules:

- Driver and vehicle must belong to the same fleet.
- Driver must be active.
- Vehicle must be active.
- Vehicle must not have another active driver assignment.
- Assignment must be recorded with effective date.
- Assignment must be audited.

### 10.2 List Driver Vehicles

```http
GET /api/v1/fleet-drivers/{driver_id}/vehicles
```

### 10.3 Remove Vehicle Assignment

```http
DELETE /api/v1/fleet-drivers/{driver_id}/vehicles/{vehicle_id}
```

Business Rules:

- End the active assignment.
- Do not delete assignment history.
- Record end timestamp and actor.
- Prevent future sessions from using an ended assignment.

### 10.4 Vehicle Assignment History

```http
GET /api/v1/vehicles/{vehicle_id}/assignment-history
```

Response:

```json
{
  "success": true,
  "data": [
    {
      "driver_id": "driver-uuid",
      "driver_name": "Example Driver",
      "effective_from": "2026-12-01T00:00:00Z",
      "effective_to": "2026-12-23T00:00:00Z",
      "status": "ended"
    }
  ]
}
```

## 11. Driver Charging Allowance APIs

Fleet Managers configure charging allowances for each Fleet Driver.

Supported allowance periods:

- Daily
- Weekly
- Monthly
- Custom

### 11.1 Get Driver Allowance

```http
GET /api/v1/fleet-drivers/{driver_id}/allowance
```

Permission:

`allowance.view`

Response:

```json
{
  "success": true,
  "data": {
    "driver_id": "driver-uuid",
    "period_type": "monthly",
    "limit_amount": 300000,
    "used_amount": 80000,
    "remaining_amount": 220000,
    "carryover_policy": "expire",
    "period_start": "2026-12-01T00:00:00Z",
    "period_end": "2026-12-31T23:59:59Z"
  }
}
```

### 11.2 Configure Driver Allowance

```http
PUT /api/v1/fleet-drivers/{driver_id}/allowance
```

Permission:

`allowance.manage`

Request:

```json
{
  "period_type": "monthly",
  "limit_amount": 300000,
  "carryover_policy": "expire",
  "effective_from": "2027-01-01T00:00:00Z"
}
```

### 11.3 Allowance Rules

- Fleet Manager configures allowances for drivers in their own fleet.
- Root Admin can manage all fleets.
- Allowance limit must be a non-negative amount.
- Period type must be supported.
- Carryover policy must be selected.
- Supported carryover policies:
  - carry_forward
  - expire
- Allowance history must be retained.
- Previous periods must not be rewritten.
- Allowance usage must be based on authoritative financial/session allocation records.
- Concurrent charging requests must not exceed available allowance.

### 11.4 Allowance History

```http
GET /api/v1/fleet-drivers/{driver_id}/allowance/history
```

Query Parameters:

- page
- limit
- from_date
- to_date

### 11.5 Allowance Usage

```http
GET /api/v1/fleet-drivers/{driver_id}/allowance/transactions
```

This endpoint returns allowance usage records linked to charging sessions and financial allocations.

## 12. Fleet Payment Responsibility APIs

Supported fleet payment responsibility modes:

- COMPANY_PAYS
- DRIVER_PAYS
- SPLIT_PAYMENT

### 12.1 Get Fleet Payment Policy

```http
GET /api/v1/fleets/{fleet_id}/payment-policy
```

Permission:

`fleet.payment_policy.view`

Response:

```json
{
  "success": true,
  "data": {
    "fleet_id": "fleet-uuid",
    "payment_responsibility": "COMPANY_PAYS",
    "split_payment_enabled": true,
    "updated_at": "2026-12-23T07:30:00Z"
  }
}
```

### 12.2 Update Fleet Payment Policy

```http
PUT /api/v1/fleets/{fleet_id}/payment-policy
```

Permission:

`fleet.payment_policy.manage`

Request:

```json
{
  "payment_responsibility": "COMPANY_PAYS",
  "split_payment_enabled": true
}
```

Business Rules:

- Fleet Manager can manage policy only for their own fleet where authorized.
- Root Admin can manage all fleets.
- Policy changes apply according to their effective time.
- Historical charging sessions must preserve the policy applicable at that time.
- Split Payment requires Driver approval for the driver's contribution.

## 13. Emergency / Temporary Self-Payment API

Normal fleet policy may be COMPANY_PAYS.

For an urgent individual charging session, the Fleet Driver may use Emergency / Temporary Self-Payment if:

- Urgent charging is required; or
- Company Wallet has insufficient funds.

This exception applies only to the current charging session. It does not change the fleet's standing payment policy.

### 13.1 Request Emergency Self-Payment

```http
POST /api/v1/fleet-drivers/me/emergency-payment-requests
```

Request:

```json
{
  "vehicle_id": "vehicle-uuid",
  "station_id": "station-uuid",
  "reason": "Urgent charging required",
  "preferred_payment_method": "DRIVER_PERSONAL_WALLET"
}
```

Allowed personal payment methods:

- DRIVER_PERSONAL_WALLET
- KBZPAY
- CASH_VIA_SITE_ATTENDANT
- MPU where supported

### 13.2 Emergency Payment Rules

- Must be linked to one charging session.
- Must not modify the fleet's default payment responsibility.
- Must record the emergency flag and reason.
- Must record actual payer and payment method.
- Must record company contribution and driver contribution separately.
- The payment service must verify the actual payable amount and payment result.
- A request alone does not authorize charging until all required payment and operational checks succeed.

### 13.3 Get Emergency Payment Request

```http
GET /api/v1/fleet-drivers/me/emergency-payment-requests/{request_id}
```

Final payment allocation is recorded by the Wallet & Payment module.

## 14. Fleet Driver Account Lifecycle

### Account Deactivation

When a Fleet Driver is deactivated:

- New fleet charging must be blocked.
- Existing active sessions must be handled through the controlled stop workflow.
- Active vehicle assignments must be ended.
- Allowance must become unusable.
- Historical sessions and transactions must remain available.
- Personal wallet balance must be preserved or refunded according to Finance review.

### Account Reactivation

- Root Admin or the driver's own Fleet Manager may reactivate.
- Fleet Manager scope must be enforced.
- Previous assignments require validation.
- New authentication is required.
- Previously revoked tokens must remain invalid.

## 15. Driver Profile and Security APIs

Some profile and security endpoints are defined in DGCH-API-02.

This document covers Driver-specific profile and vehicle relationships.

### Get My Driver Profile

```http
GET /api/v1/drivers/me
```

### Update My Driver Profile

```http
PATCH /api/v1/drivers/me
```

### Get My Account Status

```http
GET /api/v1/drivers/me/account-status
```

### Get My Assigned Vehicles

```http
GET /api/v1/drivers/me/vehicles
```

### Get My Fleet Information

For Fleet Drivers:

```http
GET /api/v1/fleet-drivers/me/fleet
```

The response must expose only permitted fleet information.

## 16. Driver Account Closure and Wallet Handling

Individual Driver account closure requires Root Admin review.

Wallet handling must be processed by the Finance module.

Rules:

- Closure request must be recorded.
- Finance reviews remaining wallet balance.
- Refund requires authorized Finance approval.
- Closure must not automatically transfer or delete wallet funds.
- Financial history must remain available.
- Personal data retention and deletion must follow the applicable policy.

## 17. Standard Error Codes

| Error Code | Description |
|---|---|
| FLEET_NOT_FOUND | Fleet does not exist |
| FLEET_CODE_EXISTS | Fleet code already exists |
| FLEET_INACTIVE | Fleet is inactive |
| FLEET_ACCESS_DENIED | User cannot access fleet |
| FLEET_MANAGER_ALREADY_ASSIGNED | Fleet already has an active manager |
| MANAGER_ASSIGNED_TO_OTHER_FLEET | Manager belongs to another fleet |
| DRIVER_NOT_FOUND | Driver does not exist |
| DRIVER_ALREADY_EXISTS | Driver account already exists |
| DRIVER_INACTIVE | Driver account is inactive |
| DRIVER_NOT_IN_FLEET | Driver does not belong to fleet |
| VEHICLE_NOT_FOUND | Vehicle does not exist |
| VEHICLE_PLATE_EXISTS | Plate number already registered |
| VEHICLE_ALREADY_ASSIGNED | Vehicle has an active driver |
| VEHICLE_ASSIGNMENT_NOT_FOUND | Assignment does not exist |
| VEHICLE_HAS_CHARGING_HISTORY | Vehicle cannot be hard-deleted |
| ALLOWANCE_LIMIT_INVALID | Invalid allowance amount |
| ALLOWANCE_EXCEEDED | Insufficient remaining allowance |
| INVALID_ALLOWANCE_PERIOD | Unsupported allowance period |
| INVALID_PAYMENT_POLICY | Invalid fleet payment policy |
| EMERGENCY_PAYMENT_NOT_ALLOWED | Emergency exception not eligible |
| CLOSURE_REQUEST_PENDING | Closure request already pending |
| PERMISSION_DENIED | User lacks required permission |
| VALIDATION_ERROR | Request validation failed |

## 18. API Endpoint Summary

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /fleets | List fleets |
| GET | /fleets/{id} | Fleet details |
| POST | /fleets | Create fleet |
| PATCH | /fleets/{id} | Update fleet |
| POST | /fleets/{id}/activate | Activate fleet |
| POST | /fleets/{id}/deactivate | Deactivate fleet |
| POST | /fleets/{id}/manager | Assign manager |
| POST | /fleets/{id}/manager/replace | Replace manager |
| GET | /fleets/{id}/drivers | List fleet drivers |
| POST | /fleets/{id}/drivers | Create fleet driver |
| POST | /fleets/{id}/drivers/import | Import drivers |
| GET | /fleets/{id}/drivers/import-jobs/{job_id} | Import job status |
| GET | /fleet-drivers/{id} | Fleet driver details |
| PATCH | /fleet-drivers/{id} | Update fleet driver |
| POST | /fleet-drivers/{id}/deactivate | Deactivate driver |
| POST | /fleet-drivers/{id}/reactivate | Reactivate driver |
| POST | /drivers/register | Individual registration |
| GET | /drivers/me | Own profile |
| PATCH | /drivers/me | Update own profile |
| POST | /drivers/me/closure-requests | Request account closure |
| POST | /drivers/{id}/closure-requests/{request_id}/review | Review closure |
| GET | /vehicles | List vehicles |
| GET | /vehicles/{id} | Vehicle details |
| POST | /fleets/{id}/vehicles | Create fleet vehicle |
| POST | /drivers/me/vehicles | Register personal vehicle |
| PATCH | /vehicles/{id} | Update vehicle |
| DELETE | /vehicles/{id} | Controlled vehicle deletion |
| POST | /fleet-drivers/{id}/vehicles | Assign vehicle |
| DELETE | /fleet-drivers/{id}/vehicles/{vehicle_id} | End assignment |
| GET | /vehicles/{id}/assignment-history | Assignment history |
| GET | /fleet-drivers/{id}/allowance | Get allowance |
| PUT | /fleet-drivers/{id}/allowance | Configure allowance |
| GET | /fleet-drivers/{id}/allowance/history | Allowance history |
| GET | /fleet-drivers/{id}/allowance/transactions | Allowance usage |
| GET | /fleets/{id}/payment-policy | Get payment policy |
| PUT | /fleets/{id}/payment-policy | Update payment policy |
| POST | /fleet-drivers/me/emergency-payment-requests | Emergency self-payment |

## 19. Implementation Notes

- Enforce fleet-level data isolation on the backend.
- Use database transactions for Fleet Manager replacement.
- Enforce one active Fleet Manager per fleet.
- Enforce one active Fleet assignment per manager.
- Enforce global vehicle plate uniqueness.
- Enforce one active driver assignment per vehicle.
- Preserve vehicle assignment history.
- Use atomic operations for allowance reservation and usage.
- Prevent concurrent requests from overspending allowance.
- Do not duplicate payment ledger logic in the Fleet module.
- Integrate with Wallet & Payment services for all actual payment processing.
- Record policy snapshots for charging sessions.
- Apply audit logging to administrative changes.

## 20. Items Requiring Detailed Integration Design

The following implementation details must be finalized with the relevant modules:

1. Exact fleet account deactivation behavior for active sessions.
2. Allowance reservation and release timing during charging.
3. Emergency self-payment approval and payment sequencing.
4. Driver closure workflow and Finance review integration.
5. Excel import file size and asynchronous job limits.
6. Effective-date handling for fleet policy changes.

## 21. Next Document

**DGCH-API-06: Wallet & Payment API Specification**

The next document will define:

- Wallet Balance
- Wallet Transactions
- Wallet Top-up
- Fleet Wallet
- Driver Personal Wallet
- Payment Gateway
- KBZPay Integration
- MPU Integration
- Cash Collection
- Charging Pre-authorization
- Payment Capture
- Payment Release
- Split Payment
- Emergency Self-Payment Processing
- Refund Requests and Approval
- Financial Reconciliation
- Partner Revenue Share and Settlement Integration
