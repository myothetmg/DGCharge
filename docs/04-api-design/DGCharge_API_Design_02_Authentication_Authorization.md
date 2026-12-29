
# DGCharge – API Design
## 02. Authentication & Authorization API Specification

**Document ID:** DGCH-API-02  
**Project:** DGCharge EV Charging Application  
**Version:** 1.0  
**Status:** Design Baseline  
**Date:** 2026-12-23

---

## 1. Purpose

This document defines the Authentication and Authorization APIs for DGCharge.

It covers:

- User Login
- Access Token Management
- Refresh Token
- Logout
- OTP Verification
- Password Management
- Current User Profile
- Trusted Device Management
- Session Management
- Role-Based Access Control
- Permission Enforcement

## 2. Authentication Architecture

DGCharge uses JWT-based authentication.

### 2.1 Authentication Flow

```text
Client Application
       |
       v
POST /auth/login
       |
       v
Validate Credentials
       |
       v
Check Account Status
       |
       v
Validate User Access
       |
       v
Generate Access Token
and Refresh Token
       |
       v
Return Authentication Response
       |
       v
Client Accesses Protected APIs
```

### 2.2 Token Standards

| Item | Standard |
|---|---|
| Access Token | JWT |
| Access Token Lifetime | 15 minutes |
| Refresh Token Lifetime | 30 days |
| Token Rotation | Required |
| Token Transport | Bearer Token |
| Password Hashing | Argon2id |
| OTP Expiration | 10 minutes |
| Failed Login Threshold | 5 attempts |
| Lockout Duration | 15 minutes |

These values are the approved design baseline for API planning and must be verified during implementation and security testing.

## 3. API Base Path

```text
/api/v1/auth
```

All endpoints in this document use this base path.

## 4. Login API

### Endpoint

```http
POST /api/v1/auth/login
```

### Purpose

Authenticate a DGCharge user and issue authentication tokens.

### Authentication

Not required.

### Request Body

```json
{
  "email": "user@example.com",
  "password": "UserPassword123!",
  "device_name": "Windows Desktop",
  "device_type": "web"
}
```

### Validation

- Email is required.
- Password is required.
- Email format must be valid.
- Account must exist.
- Account status must be active.
- Failed login attempts must be tracked.
- Account lockout rules must be enforced.

### Successful Response

HTTP 200

```json
{
  "success": true,
  "data": {
    "access_token": "<jwt_access_token>",
    "refresh_token": "<secure_refresh_token>",
    "token_type": "Bearer",
    "expires_in": 900,
    "refresh_expires_in": 2592000,
    "user": {
      "id": "user-uuid",
      "full_name": "Example User",
      "email": "user@example.com",
      "roles": [
        "INDIVIDUAL_DRIVER"
      ],
      "permissions": [
        "profile.view",
        "profile.update"
      ]
    }
  },
  "meta": {
    "request_id": "request-uuid"
  }
}
```

### Error Responses

| HTTP | Error Code | Description |
|---|---|---|
| 400 | VALIDATION_ERROR | Invalid request |
| 401 | INVALID_CREDENTIALS | Incorrect credentials |
| 403 | ACCOUNT_INACTIVE | Account is inactive |
| 403 | ACCOUNT_SUSPENDED | Account is suspended |
| 423 | ACCOUNT_LOCKED | Too many failed attempts |

Security rule:

Login errors must not reveal whether an email address exists.

## 5. Refresh Token API

### Endpoint

```http
POST /api/v1/auth/refresh
```

### Purpose

Issue a new Access Token using a valid Refresh Token.

### Authentication

Access Token not required.

### Request Body

```json
{
  "refresh_token": "<refresh_token>"
}
```

### Successful Response

HTTP 200

```json
{
  "success": true,
  "data": {
    "access_token": "<new_access_token>",
    "refresh_token": "<new_refresh_token>",
    "token_type": "Bearer",
    "expires_in": 900,
    "refresh_expires_in": 2592000
  }
}
```

### Business Rules

1. Refresh Token must be valid.
2. Refresh Token must not be expired.
3. Refresh Token must not be revoked.
4. Refresh Token rotation is mandatory.
5. Previous token must become unusable after rotation.
6. Reuse of an already rotated token must trigger security handling.

### Error Responses

| HTTP | Error Code |
|---|---|
| 401 | INVALID_REFRESH_TOKEN |
| 401 | REFRESH_TOKEN_EXPIRED |
| 401 | REFRESH_TOKEN_REVOKED |
| 409 | REFRESH_TOKEN_REUSE_DETECTED |

## 6. Logout API

### Endpoint

```http
POST /api/v1/auth/logout
```

### Purpose

Revoke the current authenticated session.

### Authentication

Required.

### Request Body

```json
{
  "refresh_token": "<refresh_token>"
}
```

### Successful Response

HTTP 200

```json
{
  "success": true,
  "message": "Logout successful."
}
```

### Business Rules

- Current session must be revoked.
- Refresh Token must become unusable.
- Access Token must be rejected according to the configured revocation strategy.
- Logout action must be recorded in the security audit log.

## 7. Logout All Devices API

### Endpoint

```http
POST /api/v1/auth/logout-all
```

### Purpose

Revoke all active sessions belonging to the authenticated user.

### Authentication

Required.

### Successful Response

```json
{
  "success": true,
  "message": "All sessions have been revoked."
}
```

### Business Rules

- Revoke all active Refresh Tokens.
- Invalidate active sessions.
- Require login again on other devices.
- Record the event in the security audit log.

## 8. OTP Verification API

### Endpoint

```http
POST /api/v1/auth/otp/verify
```

### Purpose

Verify a one-time password for supported authentication and security workflows.

### Request Body

```json
{
  "challenge_id": "challenge-uuid",
  "otp_code": "123456"
}
```

### Successful Response

```json
{
  "success": true,
  "data": {
    "verified": true,
    "purpose": "PHONE_VERIFICATION"
  }
}
```

### OTP Rules

- OTP lifetime: 10 minutes.
- OTP must be single-use.
- OTP must be linked to its purpose and challenge.
- Maximum verification attempts must be enforced.
- Expired OTP cannot be reused.
- OTP values must not be written to logs.

Supported purposes include:

- PHONE_VERIFICATION
- PASSWORD_RESET
- SENSITIVE_ACTION_VERIFICATION

## 9. Forgot Password API

### Endpoint

```http
POST /api/v1/auth/forgot-password
```

### Purpose

Start the password recovery process.

### Request Body

```json
{
  "email": "user@example.com"
}
```

### Successful Response

HTTP 202

```json
{
  "success": true,
  "message": "If the account is eligible, password reset instructions will be provided."
}
```

### Business Rules

- Do not disclose whether the account exists.
- Create a time-limited recovery challenge.
- Apply rate limits.
- Verify the user through the configured recovery channel.
- Do not change the password until the recovery process is completed.

## 10. Reset Password API

### Endpoint

```http
POST /api/v1/auth/reset-password
```

### Request Body

```json
{
  "challenge_id": "challenge-uuid",
  "verification_code": "123456",
  "new_password": "NewPassword123!",
  "confirm_password": "NewPassword123!"
}
```

### Password Requirements

- Minimum 8 characters.
- At least one uppercase letter.
- At least one lowercase letter.
- At least one digit.
- At least one special character.

### Business Rules

- Password confirmation must match.
- Recovery challenge must be valid.
- Challenge must not be expired or already used.
- Store password using Argon2id hashing.
- Revoke existing Refresh Tokens after successful reset.
- Record password reset event.

## 11. Change Password API

### Endpoint

```http
POST /api/v1/auth/change-password
```

### Authentication

Required.

### Request Body

```json
{
  "current_password": "CurrentPassword123!",
  "new_password": "NewPassword123!",
  "confirm_password": "NewPassword123!"
}
```

### Business Rules

- Verify current password.
- Validate new password policy.
- Reject invalid password confirmation.
- Revoke other active sessions as configured.
- Record the password change event.
- Never return password hashes.

## 12. Current User Profile API

### Endpoint

```http
GET /api/v1/users/me
```

### Purpose

Retrieve the currently authenticated user's profile.

### Authentication

Required.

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
    "permissions": [
      "profile.view",
      "profile.update"
    ],
    "preferred_language": "en"
  }
}
```

### Update Current User Profile

```http
PATCH /api/v1/users/me
```

Example request:

```json
{
  "full_name": "Updated Name",
  "preferred_language": "my"
}
```

Phone number changes require OTP verification.

Users must not update their own roles, account status, or administrative permissions.

## 13. Trusted Device Management API

### Purpose

Allow users to view and manage trusted devices.

### List Trusted Devices

```http
GET /api/v1/auth/devices
```

### Response

```json
{
  "success": true,
  "data": [
    {
      "id": "device-uuid",
      "device_name": "Android Phone",
      "device_type": "mobile",
      "last_used_at": "2026-12-23T07:30:00Z",
      "is_current": true
    }
  ]
}
```

### Revoke Trusted Device

```http
DELETE /api/v1/auth/devices/{device_id}
```

### Business Rules

- Driver trusted device limit: 3 devices.
- Device registration must be authenticated.
- Device revocation must invalidate associated sessions.
- Device identifiers must not be trusted as proof of identity by themselves.
- Security events must be audited.

## 14. Session Management API

### List Sessions

```http
GET /api/v1/auth/sessions
```

### Response

```json
{
  "success": true,
  "data": [
    {
      "id": "session-uuid",
      "device_name": "Windows Desktop",
      "device_type": "web",
      "ip_address": "masked-or-authorized-value",
      "last_activity_at": "2026-12-23T07:30:00Z",
      "is_current": true
    }
  ]
}
```

### Revoke Session

```http
DELETE /api/v1/auth/sessions/{session_id}
```

### Business Rules

- Users may revoke their own sessions.
- Administrators may revoke sessions only with appropriate permissions.
- Session revocation must invalidate associated Refresh Tokens.
- Security events must be recorded.

## 15. Role and Permission API

### List My Permissions

```http
GET /api/v1/auth/permissions
```

### Response

```json
{
  "success": true,
  "data": {
    "roles": [
      "OPERATIONS"
    ],
    "permissions": [
      "station.view",
      "charger.view",
      "session.view",
      "fault.manage"
    ]
  }
}
```

### Authorization Rules

The backend must validate:

1. User authentication.
2. Account status.
3. Role permission.
4. Resource ownership or assignment scope.
5. Business workflow restrictions.

Examples:

- Operations users can only access assigned station scopes.
- Site Attendants can only operate assigned stations.
- Fleet Managers can only access their own fleet.
- Finance Officers can approve eligible refunds.
- Refund submitters cannot approve their own requests.

## 16. Account Status Handling

| Account Status | Login | Protected API |
|---|---|---|
| Active | Allowed | Permission-based |
| Inactive | Denied | Denied |
| Suspended | Denied | Denied |
| Closed | Denied | Denied |

Account status changes must take effect according to the account lifecycle rules and revoke sessions when required.

## 17. Security Audit Events

The following events must be recorded:

- Successful login
- Failed login
- Account lockout
- Logout
- Logout all devices
- Refresh token rotation
- Refresh token reuse detection
- OTP verification success/failure
- Password change
- Password reset
- Trusted device registration
- Trusted device revocation
- Session revocation
- Account access denied

Audit records must include actor, event type, timestamp, outcome, and relevant request ID.

Secrets and OTP values must never be recorded.

## 18. Standard Error Codes

| Error Code | Meaning |
|---|---|
| INVALID_CREDENTIALS | Incorrect login credentials |
| ACCOUNT_INACTIVE | Account inactive |
| ACCOUNT_SUSPENDED | Account suspended |
| ACCOUNT_LOCKED | Account temporarily locked |
| INVALID_ACCESS_TOKEN | Invalid access token |
| ACCESS_TOKEN_EXPIRED | Access token expired |
| INVALID_REFRESH_TOKEN | Invalid refresh token |
| REFRESH_TOKEN_REUSE_DETECTED | Reuse of rotated token |
| OTP_INVALID | Invalid OTP |
| OTP_EXPIRED | OTP expired |
| OTP_ATTEMPTS_EXCEEDED | OTP attempt limit exceeded |
| PASSWORD_POLICY_FAILED | Password does not meet policy |
| CURRENT_PASSWORD_INVALID | Current password is incorrect |
| SESSION_NOT_FOUND | Session not found |
| DEVICE_LIMIT_EXCEEDED | Trusted device limit exceeded |
| PERMISSION_DENIED | User lacks required permission |

## 19. Implementation Notes

- Use secure password hashing such as Argon2id.
- Store refresh tokens as hashes.
- Use database transactions for token rotation.
- Use secure, HttpOnly, SameSite cookies for browser refresh tokens where appropriate.
- For mobile clients, use platform secure storage.
- Do not store long-lived tokens in browser localStorage.
- Apply CSRF protection when cookie-based authentication is used.
- Implement rate limits for login, OTP, and recovery endpoints.
- Use generic login and recovery error messages to prevent account enumeration.
- Test token expiry, rotation, revocation, and concurrent refresh requests.

## 20. Next Document

**DGCH-API-03: User & Role Management API Specification**

The next document will define:

- User Listing
- User Details
- Create User
- Update User
- Activate / Deactivate User
- Suspend / Reactivate User
- Role Management
- Permission Management
- User Role Assignment
- Administrative Account Management
- Audit History
