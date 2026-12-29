
# DGCharge – API Design
## 01. API Architecture & Standards

**Document ID:** DGCH-API-01  
**Project:** DGCharge EV Charging Application  
**Version:** 1.0  
**Status:** Design Baseline  
**Date:** 2026-12-23

---

## 1. Purpose

This document defines the common API architecture, communication
standards, security requirements, and response conventions for DGCharge.

It applies to:

- Web Application
- Mobile Application
- Admin Panel
- Operations Panel
- Finance Panel
- Fleet Management
- Site Attendant Application
- Backend Services
- OCPP CSMS Integration

## 2. Technology Stack

| Component | Technology |
|---|---|
| Backend | Node.js |
| Database | PostgreSQL 18 |
| Geographic Data | PostGIS |
| REST API | RESTful API |
| Data Format | JSON |
| Authentication | JWT |
| Authorization | RBAC |
| Charging Protocol | OCPP 1.6J / 2.0.1 |
| Communication | HTTPS / WebSocket |
| API Documentation | OpenAPI 3.x / Swagger |

## 3. API Architecture

DGCharge uses a centralized backend API architecture.

```text
+-----------------------+
|    Web Application    |
+-----------------------+
           |
           |
+-----------------------+
|   Mobile Application  |
+-----------------------+
           |
           v
+-----------------------+
|      API Gateway      |
+-----------------------+
           |
           v
+-----------------------+
|   Node.js Backend     |
+-----------------------+
           |
    +------+------+
    |             |
    v             v
+---------+   +-------------+
| Services|   | OCPP CSMS   |
+---------+   +-------------+
    |             |
    v             v
+-----------+  +-------------+
|PostgreSQL |  | EV Chargers |
| + PostGIS |  | WebSocket   |
+-----------+  +-------------+
```

REST API and OCPP WebSocket communication
must be handled as separate interfaces.

## 4. Base URL and API Versioning

All REST APIs must use version prefix `/api/v1`.

### Development

```text
https://dev-api.example.com/api/v1
```

### Testing

```text
https://test-api.example.com/api/v1
```

### Production

```text
https://api.example.com/api/v1
```

These are example URL patterns. Actual domains
will be configured later.

### Versioning Rules

- Use `/api/v1/` for the initial API release.
- Maintain backward compatibility where possible.
- Introduce `/api/v2/` for breaking changes.
- Do not mix REST API versions with OCPP protocol versions.

## 5. HTTP Standards

| Item | Standard |
|---|---|
| Protocol | HTTPS |
| Request Format | JSON |
| Response Format | JSON |
| Character Encoding | UTF-8 |
| Property Naming | snake_case |
| URL Naming | lowercase kebab-case |
| Resource Naming | plural nouns |

Example:

```http
GET /api/v1/stations
Authorization: Bearer <access_token>
Accept: application/json
```

## 6. REST API Conventions

| Action | Method | Example |
|---|---|---|
| List | GET | /stations |
| Read | GET | /stations/{id} |
| Create | POST | /stations |
| Update | PUT | /stations/{id} |
| Partial Update | PATCH | /users/me |
| Delete | DELETE | /vehicles/{id} |

Business actions may use explicit action endpoints.

```text
POST /charging-sessions/{id}/stop
POST /reservations/{id}/cancel
POST /refunds/{id}/approve
```

## 7. Authentication

DGCharge uses JWT authentication.

### Access Token

- Token type: JWT
- Expiration: 15 minutes
- Sent through Authorization header.
- Protected endpoints require valid authentication.

Example:

```http
Authorization: Bearer <access_token>
```

### Refresh Token

- Expiration: 30 days
- Refresh token rotation required.
- Revoked tokens cannot be reused.
- Tokens must not be stored in plaintext.

Token lifetimes are design baselines and must
be verified during security testing.

## 8. Authorization

DGCharge uses Role-Based Access Control (RBAC)
combined with resource-level scope validation.

### Main Roles

- ROOT_ADMIN
- OPERATIONS
- FINANCE_OPERATOR
- FINANCE_OFFICER
- FLEET_MANAGER
- FLEET_DRIVER
- INDIVIDUAL_DRIVER
- SITE_ATTENDANT

### Access Rules

| Role | Access Scope |
|---|---|
| ROOT_ADMIN | System-wide authorized access |
| OPERATIONS | Assigned operational permissions |
| FINANCE_OPERATOR | Financial processing permissions |
| FINANCE_OFFICER | Financial approval permissions |
| FLEET_MANAGER | Own fleet only |
| FLEET_DRIVER | Own driver account and permitted fleet data |
| INDIVIDUAL_DRIVER | Own account and resources |
| SITE_ATTENDANT | Assigned stations only |

Authorization must always be checked on the backend.

Frontend menu visibility is not a security control.

### Separation of Duties

Refund submission and refund approval
must not be performed by the same user.

## 9. Pagination

All large list endpoints should support pagination.

Query parameters:

- `page`
- `limit`

Default limit: 20  
Maximum limit: 100

Example:

```http
GET /api/v1/stations?page=1&limit=20
```

## 10. Filtering and Sorting

Filtering example:

```http
GET /api/v1/charging-sessions?status=completed
```

Multiple filters:

```http
GET /api/v1/charging-sessions?station_id=<uuid>&status=completed
```

Sorting example:

```http
GET /api/v1/stations?sort_by=station_name&sort_order=asc
```

Only approved filter and sort fields
may be accepted by the backend.

## 11. Standard Success Response

Single resource:

```json
{
  "success": true,
  "data": {
    "id": "resource-uuid",
    "name": "Example"
  },
  "meta": {
    "request_id": "request-uuid"
  }
}
```

List response:

```json
{
  "success": true,
  "data": [],
  "meta": {
    "request_id": "request-uuid",
    "pagination": {
      "page": 1,
      "limit": 20,
      "total_items": 0,
      "total_pages": 0
    }
  }
}
```

## 12. Standard Error Response

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request contains invalid fields.",
    "details": [
      {
        "field": "email",
        "issue": "A valid email address is required."
      }
    ]
  },
  "meta": {
    "request_id": "request-uuid"
  }
}
```

Production errors must not expose:

- Stack traces
- SQL queries
- Internal file paths
- Passwords
- Access tokens
- Payment secrets

## 13. HTTP Status Codes

| Code | Meaning |
|---|---|
| 200 | OK |
| 201 | Created |
| 202 | Accepted |
| 204 | No Content |
| 400 | Bad Request |
| 401 | Unauthorized |
| 403 | Forbidden |
| 404 | Not Found |
| 409 | Conflict |
| 422 | Unprocessable Entity |
| 429 | Too Many Requests |
| 500 | Internal Server Error |
| 502 | Bad Gateway |
| 503 | Service Unavailable |
| 504 | Gateway Timeout |

## 14. Idempotency

Idempotency protection is mandatory for
financial and other duplicate-sensitive operations.

Applicable operations include:

- Wallet top-up
- Payment processing
- Refund processing
- Reservation creation
- Charging command requests

Example:

```http
POST /api/v1/wallet/top-ups
Idempotency-Key: <unique-key>
```

Rules:

1. Each logical operation must have a unique key.
2. Repeated requests with the same key and payload
   must not create duplicate transactions.
3. Same key with a different payload must return conflict.
4. Financial operations must use database transactions.
5. Wallet balance changes must preserve atomicity.

## 15. Request and Correlation IDs

Each API request must have a request ID.

Use:

```http
X-Correlation-ID: <correlation-id>
```

The backend must generate an ID when one is not provided.

Request IDs should be included in:

- API responses
- Application logs
- Error logs
- Payment processing logs
- OCPP-related operational logs where applicable

Sensitive values must never be logged.

## 16. Date and Time Standards

- Use ISO 8601 timestamps.
- Store timestamps in UTC.
- Use `Asia/Yangon` as DGCharge business timezone.
- Convert timestamps for local display in the application.

Example:

```json
{
  "created_at": "2026-12-23T07:30:00Z"
}
```

Date-only values must be represented separately
from timestamps.

## 17. Rate Limiting

Rate limiting must be applied to:

- Login
- OTP verification
- Password reset
- Public APIs
- Authenticated APIs
- Payment operations
- Charging commands

When a rate limit is exceeded:

```http
HTTP/1.1 429 Too Many Requests
Retry-After: 60
```

Exact thresholds will be determined during testing.

## 18. Security Standards

The backend must implement:

- HTTPS/TLS
- Server-side input validation
- Parameterized database queries
- Secure password hashing
- JWT validation
- Refresh token rotation
- RBAC authorization
- Resource scope validation
- CORS allowlist
- Security headers
- Brute-force protection
- Secret encryption
- Audit logging
- Sensitive data masking

CORS must not allow arbitrary origins
for credentialed requests.

## 19. OCPP Interface Standards

OCPP communication is separate from REST API communication.

Supported protocols:

- OCPP 1.6J
- OCPP 2.0.1

Communication:

- WebSocket
- Protocol-specific message validation
- Charger identity verification
- Connection authentication
- CSMS command management

OCPP adapters must translate protocol-specific
messages into the common CSMS service layer.

REST API requests for charger remote commands
must be handled through the CSMS command service.

## 20. API Documentation

DGCharge APIs must be documented using OpenAPI 3.x.

Each endpoint specification must include:

- HTTP method
- URL path
- Purpose
- Authentication requirement
- Required permission
- Request parameters
- Request body schema
- Response schema
- HTTP status codes
- Error codes
- Validation rules

Swagger UI may be enabled in development
and testing environments.

Production documentation access must be restricted.

## 21. API Design Baseline Summary

| Area | Standard |
|---|---|
| Backend | Node.js |
| Database | PostgreSQL 18 + PostGIS |
| API | REST |
| API Version | /api/v1 |
| Data Format | JSON |
| Authentication | JWT |
| Authorization | RBAC + resource scope |
| Access Token | 15 minutes |
| Refresh Token | 30 days |
| Pagination Default | 20 |
| Pagination Maximum | 100 |
| Timezone | Asia/Yangon |
| Timestamp | ISO 8601 UTC |
| API Documentation | OpenAPI 3.x |
| Charging Protocol | OCPP 1.6J / 2.0.1 |

## 22. Items to Finalize

The following values remain subject to implementation
and testing decisions:

1. Actual API domain names.
2. Exact rate-limit thresholds.
3. Idempotency key retention duration.
4. CORS allowed origins.
5. Swagger UI production access policy.
6. API Gateway / reverse proxy selection.
7. Final TLS and security header configuration.

## 23. Next Document

**DGCH-API-02: Authentication & Authorization API Specification**

The next document will define:

- Login API
- Refresh Token API
- Logout API
- OTP Verification API
- Forgot Password API
- Reset Password API
- Change Password API
- Current User Profile API
- Trusted Device Management API
- Session Management API
- Role and Permission Enforcement
