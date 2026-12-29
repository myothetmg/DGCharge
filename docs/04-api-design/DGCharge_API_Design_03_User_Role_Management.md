
# DGCharge – API Design
## 03. User & Role Management API Specification

**Document ID:** DGCH-API-03  
**Project:** DGCharge EV Charging Application  
**Version:** 1.0  
**Status:** Design Baseline  
**Date:** 2026-12-23

---

## 1. Purpose

This document defines the APIs used to manage DGCharge user accounts, roles, permissions, and account status.

The module supports:

- User Listing
- User Details
- User Creation
- User Profile Updates
- User Activation and Deactivation
- User Suspension and Reactivation
- Role Management
- Permission Management
- User Role Assignment
- Administrative Account Management
- User Audit History

Authentication and token management are defined in DGCH-API-02.

## 2. User Management Architecture

```text
Admin / Authorized Operations
            |
            v
       API Gateway
            |
            v
   User Management API
            |
     +------+------+
     |             |
     v             v
 User Service   RBAC Service
     |             |
     +------+------+
            |
            v
        PostgreSQL
```

## 3. Base Path

```text
/api/v1/users
/api/v1/roles
/api/v1/permissions
```

All endpoints require authentication unless explicitly stated otherwise.

## 4. User Management Permissions

| Permission | Description |
|---|---|
| user.view | View permitted user records |
| user.create | Create user accounts |
| user.update | Update permitted user profiles |
| user.activate | Activate inactive accounts |
| user.deactivate | Deactivate accounts |
| user.suspend | Suspend accounts |
| user.reactivate | Reactivate suspended accounts |
| user.assign_role | Assign roles |
| user.view_audit | View user audit history |
| role.view | View roles |
| role.manage | Manage roles |
| permission.view | View permissions |
| permission.manage | Manage permissions |

Root Admin has system-wide administrative access subject to security controls. Other roles must have explicitly assigned permissions and scope.

## 5. List Users API

### Endpoint

```http
GET /api/v1/users
```

### Permission

`user.view`

### Query Parameters

| Parameter | Description |
|---|---|
| page | Page number |
| limit | Records per page |
| search | Search name, email, or phone |
| role | Filter by role |
| status | Filter by account status |
| sort_by | Allowed sorting field |
| sort_order | asc / desc |

### Example

```http
GET /api/v1/users?page=1&limit=20&role=INDIVIDUAL_DRIVER&status=active
```

### Successful Response

```json
{
  "success": true,
  "data": [
    {
      "id": "user-uuid",
      "full_name": "Example User",
      "email": "user@example.com",
      "phone": "+959123456789",
      "account_status": "active",
      "roles": [
        "INDIVIDUAL_DRIVER"
      ],
      "created_at": "2026-12-23T07:30:00Z"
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

- Results must respect the caller's authorization scope.
- Password hashes and authentication secrets must never be returned.
- Search must use safe parameterized queries.
- Default ordering should be newest first.

## 6. Get User Details API

### Endpoint

```http
GET /api/v1/users/{user_id}
```

### Permission

`user.view`

### Successful Response

```json
{
  "success": true,
  "data": {
    "id": "user-uuid",
    "full_name": "Example User",
    "email": "user@example.com",
    "phone": "+959123456789",
    "account_status": "active",
    "roles": [
      "INDIVIDUAL_DRIVER"
    ],
    "created_at": "2026-12-23T07:30:00Z",
    "updated_at": "2026-12-23T07:30:00Z"
  }
}
```

### Error Responses

| HTTP | Error Code |
|---|---|
| 401 | UNAUTHORIZED |
| 403 | PERMISSION_DENIED |
| 404 | USER_NOT_FOUND |

## 7. Create User API

### Endpoint

```http
POST /api/v1/users
```

### Permission

`user.create`

### Request Body

```json
{
  "full_name": "Example User",
  "email": "user@example.com",
  "phone": "+959123456789",
  "initial_password": "TemporaryPassword123!",
  "roles": [
    "SITE_ATTENDANT"
  ]
}
```

### Validation Rules

- Full name is required.
- Email is required and must be valid.
- Email must be unique.
- Phone must follow the configured phone format.
- Phone uniqueness must follow the identity policy.
- Password must satisfy DGCharge password policy.
- Role must exist and be assignable by the caller.
- User creation must be recorded in the audit log.

### Successful Response

HTTP 201

```json
{
  "success": true,
  "data": {
    "id": "new-user-uuid",
    "full_name": "Example User",
    "email": "user@example.com",
    "account_status": "active",
    "roles": [
      "SITE_ATTENDANT"
    ]
  }
}
```

### Business Rules

- Administrative staff accounts are created only by authorized administrators.
- Fleet Driver accounts follow the Fleet Driver creation workflow.
- Individual Driver self-registration follows the Driver registration workflow.
- The general user creation endpoint must not bypass specialized workflows.
- Initial credentials must be delivered through a secure process.
- Temporary passwords must be changed according to the applicable first-login policy.

## 8. Update User API

### Endpoint

```http
PATCH /api/v1/users/{user_id}
```

### Permission

`user.update`

### Request Body

```json
{
  "full_name": "Updated User Name",
  "phone": "+959987654321"
}
```

### Business Rules

- Only permitted fields may be updated.
- Email changes require the defined verification workflow.
- Phone changes require SMS OTP verification.
- Users cannot change their own administrative roles.
- Account status must be changed through dedicated endpoints.
- Every update must be audited.

## 9. Activate User API

### Endpoint

```http
POST /api/v1/users/{user_id}/activate
```

### Permission

`user.activate`

### Request Body

```json
{
  "reason": "Account activation approved"
}
```

### Successful Response

```json
{
  "success": true,
  "data": {
    "id": "user-uuid",
    "account_status": "active"
  }
}
```

### Business Rules

- Only inactive accounts can be activated through this endpoint.
- Activation must not bypass role-specific approval requirements.
- Existing security restrictions must still be checked.
- Record actor, timestamp, and reason.

## 10. Deactivate User API

### Endpoint

```http
POST /api/v1/users/{user_id}/deactivate
```

### Permission

`user.deactivate`

### Request Body

```json
{
  "reason": "Account no longer required"
}
```

### Business Rules

- Account must become inactive.
- New login must be denied.
- Active sessions must be revoked according to the account lifecycle policy.
- Related operational or financial records must be retained.
- Deactivation must not hard-delete the user or historical transactions.

## 11. Suspend User API

### Endpoint

```http
POST /api/v1/users/{user_id}/suspend
```

### Permission

`user.suspend`

### Request Body

```json
{
  "reason": "Security investigation"
}
```

### Business Rules

- Suspension immediately blocks protected access.
- Existing sessions must be revoked.
- Suspension reason must be recorded.
- Only authorized users may remove the suspension.

## 12. Reactivate User API

### Endpoint

```http
POST /api/v1/users/{user_id}/reactivate
```

### Permission

`user.reactivate`

### Request Body

```json
{
  "reason": "Investigation completed"
}
```

### Business Rules

- Only suspended accounts can be reactivated through this endpoint.
- Reactivation must be audited.
- Previous tokens must not become valid again.
- User must authenticate again.

## 13. Delete User API

### Endpoint

```http
DELETE /api/v1/users/{user_id}
```

### Permission

`user.delete`

### Policy

DGCharge should generally avoid hard deletion of user accounts.

If the user has financial, charging, reservation, audit, or ownership history:

- Do not hard-delete the account.
- Use deactivation or approved account closure workflow.
- Preserve historical references.
- Apply privacy and retention policies to personal data.

Hard deletion may be allowed only for eligible records with no dependent history and where legally and operationally permitted.

## 14. Role Management APIs

### 14.1 List Roles

```http
GET /api/v1/roles
```

Permission: `role.view`

Response:

```json
{
  "success": true,
  "data": [
    {
      "id": "role-uuid",
      "role_code": "OPERATIONS",
      "role_name": "Operations",
      "is_system_role": true
    }
  ]
}
```

### 14.2 Get Role Details

```http
GET /api/v1/roles/{role_id}
```

Permission: `role.view`

### 14.3 Create Role

```http
POST /api/v1/roles
```

Permission: `role.manage`

Request:

```json
{
  "role_code": "CUSTOM_SUPPORT",
  "role_name": "Customer Support",
  "description": "Customer support access role"
}
```

### 14.4 Update Role

```http
PATCH /api/v1/roles/{role_id}
```

Permission: `role.manage`

### 14.5 Delete Role

```http
DELETE /api/v1/roles/{role_id}
```

Permission: `role.manage`

### Role Rules

- System-defined roles must be protected from unsafe deletion.
- Roles currently assigned to users cannot be deleted without a controlled reassignment process.
- Role changes must be audited.
- Role codes must be unique.
- Custom roles must not grant permissions beyond the caller's authority.

## 15. Permission Management APIs

### 15.1 List Permissions

```http
GET /api/v1/permissions
```

Permission: `permission.view`

Response:

```json
{
  "success": true,
  "data": [
    {
      "id": "permission-uuid",
      "permission_code": "station.view",
      "module": "STATION",
      "description": "View permitted stations"
    }
  ]
}
```

### 15.2 Assign Permission to Role

```http
POST /api/v1/roles/{role_id}/permissions
```

Permission: `permission.manage`

Request:

```json
{
  "permission_ids": [
    "permission-uuid-1",
    "permission-uuid-2"
  ]
}
```

### 15.3 Remove Permission from Role

```http
DELETE /api/v1/roles/{role_id}/permissions/{permission_id}
```

Permission: `permission.manage`

### Business Rules

- Only authorized administrators may manage permissions.
- Permission assignment must be validated against the administrator's own authority.
- Permission changes must take effect according to the configured authorization cache policy.
- Every permission change must be audited.

## 16. Assign Role to User API

### Endpoint

```http
POST /api/v1/users/{user_id}/roles
```

### Permission

`user.assign_role`

### Request Body

```json
{
  "role_codes": [
    "OPERATIONS"
  ],
  "reason": "Approved role assignment"
}
```

### Business Rules

- User and role must exist.
- Caller must be authorized to assign the requested role.
- Duplicate assignments must not be created.
- Role changes must be audited.
- Sensitive role changes may require additional approval.
- Fleet-specific assignments must follow Fleet Management rules.

## 17. Remove Role from User API

### Endpoint

```http
DELETE /api/v1/users/{user_id}/roles/{role_code}
```

### Permission

`user.assign_role`

### Business Rules

- Verify that the user currently has the role.
- Prevent removal of mandatory system access where it would violate security or operational safeguards.
- Revoke or refresh authorization state as required.
- Audit the action.

## 18. User Audit History API

### Endpoint

```http
GET /api/v1/users/{user_id}/audit-logs
```

### Permission

`user.view_audit`

### Query Parameters

- `page`
- `limit`
- `event_type`
- `from_date`
- `to_date`

### Response

```json
{
  "success": true,
  "data": [
    {
      "id": "audit-uuid",
      "event_type": "USER_ROLE_ASSIGNED",
      "actor_user_id": "admin-uuid",
      "description": "OPERATIONS role assigned",
      "created_at": "2026-12-23T07:30:00Z"
    }
  ]
}
```

Audit records must be immutable to ordinary application users.

## 19. Standard Error Codes

| Error Code | Description |
|---|---|
| USER_NOT_FOUND | User does not exist |
| USER_EMAIL_EXISTS | Email already registered |
| USER_PHONE_EXISTS | Phone already registered where uniqueness applies |
| INVALID_USER_STATUS | Requested status transition is invalid |
| ROLE_NOT_FOUND | Role does not exist |
| ROLE_ALREADY_ASSIGNED | Role already assigned |
| ROLE_NOT_ASSIGNABLE | Caller cannot assign requested role |
| PERMISSION_NOT_FOUND | Permission does not exist |
| PERMISSION_DENIED | Caller lacks permission |
| SYSTEM_ROLE_PROTECTED | Protected system role |
| USER_HAS_DEPENDENCIES | User has dependent historical records |
| VALIDATION_ERROR | Request validation failed |

## 20. Security and Audit Requirements

- Enforce RBAC on every protected endpoint.
- Enforce resource scope on every relevant query.
- Prevent privilege escalation.
- Protect system roles and critical permissions.
- Use transactions for multi-step role and permission updates.
- Record all administrative account changes.
- Never return password hashes or token secrets.
- Prevent unauthorized access to other users' audit history.
- Use consistent error responses.

## 21. API Endpoint Summary

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /users | List users |
| GET | /users/{id} | User details |
| POST | /users | Create user |
| PATCH | /users/{id} | Update user |
| POST | /users/{id}/activate | Activate |
| POST | /users/{id}/deactivate | Deactivate |
| POST | /users/{id}/suspend | Suspend |
| POST | /users/{id}/reactivate | Reactivate |
| DELETE | /users/{id} | Controlled deletion |
| GET | /roles | List roles |
| GET | /roles/{id} | Role details |
| POST | /roles | Create role |
| PATCH | /roles/{id} | Update role |
| DELETE | /roles/{id} | Delete role |
| GET | /permissions | List permissions |
| POST | /roles/{id}/permissions | Assign permissions |
| DELETE | /roles/{id}/permissions/{permission_id} | Remove permission |
| POST | /users/{id}/roles | Assign role |
| DELETE | /users/{id}/roles/{role_code} | Remove role |
| GET | /users/{id}/audit-logs | User audit history |

## 22. Next Document

**DGCH-API-04: Station & Charger Management API Specification**

The next document will define:

- Station Listing
- Station Details
- Create Station
- Update Station
- Station Status Management
- Station Map and Nearby Search
- Station Assignment
- Charger Listing
- Charger Details
- Charger Registration
- Charger Configuration
- Connector Management
- EVSE Management
- Tariff Management
- Charger Status and Availability
- OCPP Integration References
