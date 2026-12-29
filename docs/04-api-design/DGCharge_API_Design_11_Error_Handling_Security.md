
# DGCharge API Design 11 – API Error Handling & Security Specification

**Document ID:** DGCH-API-011  
**Project:** DGCharge EV Charging Application  
**Module:** API Error Handling & Security  
**Status:** Design Specification  
**API Base:** `/api/v1`

---

## 1. Purpose

ဤစာတမ်းသည် DGCharge API အားလုံးတွင် အသုံးပြုရမည့် Error Handling နှင့် Security Standards များကို သတ်မှတ်ထားသည်။

အဓိကရည်ရွယ်ချက်များ -

- API Response Format တစ်ပြေးညီဖြစ်စေရန်။
- Error Code များကို Standardize လုပ်ရန်။
- Authentication နှင့် Authorization ကို စနစ်တကျ ထိန်းချုပ်ရန်။
- Unauthorized Access များကို ကာကွယ်ရန်။
- API Abuse နှင့် Brute Force Attack များကို ကာကွယ်ရန်။
- Financial Transactions များတွင် Duplicate Processing မဖြစ်စေရန်။
- Sensitive Information များကို ကာကွယ်ရန်။
- Audit Trail နှင့် Security Monitoring ကို ပြည့်စုံစေရန်။

## 2. API Standard Rules

DGCharge REST API များသည် အောက်ပါ Standard များကို လိုက်နာရမည်။

| Item | Standard |
|---|---|
| API Style | REST |
| Data Format | JSON |
| Encoding | UTF-8 |
| API Version | `/api/v1` |
| Transport | HTTPS |
| Authentication | JWT |
| Authorization | RBAC + Resource Scope |
| Timestamp | ISO 8601 UTC |
| Database Timezone | UTC |
| Business Timezone | Asia/Yangon |
| Property Naming | snake_case |
| URL Naming | kebab-case |
| API Documentation | OpenAPI 3.x |

OCPP WebSocket API များသည် REST API Standard နှင့် သီးခြားဖြစ်ပြီး OCPP Protocol Specification အတိုင်း လိုက်နာရမည်။

## 3. Standard Success Response

API အောင်မြင်သောအခါ အောက်ပါ Response Format ကို အသုံးပြုရမည်။

```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "name": "DGCharge"
  },
  "meta": null,
  "error": null,
  "request_id": "req_123456"
}
```

### 3.1 Response Fields

| Field | Description |
|---|---|
| success | Request Success / Failure |
| data | Response Data |
| meta | Pagination / Additional Metadata |
| error | Error Information |
| request_id | Request Correlation ID |

### 3.2 List Response

```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "name": "Station A"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "total_pages": 5
  },
  "error": null,
  "request_id": "req_123456"
}
```

### 3.3 Pagination Rules

- Default Page: 1
- Default Limit: 20
- Maximum Limit: 100
- Invalid Page / Limit များကို Validation ပြုလုပ်ရမည်။
- Pagination Metadata ကို `meta` တွင် ထည့်ပေးရမည်။

## 4. Standard Error Response

API Error ဖြစ်ပေါ်သောအခါ အောက်ပါ Format ကို အသုံးပြုရမည်။

```json
{
  "success": false,
  "data": null,
  "meta": null,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request contains invalid data.",
    "details": [
      {
        "field": "phone_number",
        "reason": "Invalid phone number format"
      }
    ]
  },
  "request_id": "req_123456"
}
```

### 4.1 Error Fields

| Field | Description |
|---|---|
| code | Machine-readable Error Code |
| message | Human-readable Error Message |
| details | Field-level Error Details |
| request_id | Request Tracking ID |

### 4.2 Error Response Rules

1. Error Code သည် Unique ဖြစ်ရမည်။
2. Error Message သည် Sensitive Information မဖော်ပြရ။
3. Stack Trace ကို Production API Response တွင် မထည့်ရ။
4. Internal Database Error ကို Client ထံ တိုက်ရိုက်မပြရ။
5. Request ID ဖြင့် Server Logs တွင် ရှာဖွေနိုင်ရမည်။
6. Validation Error များတွင် သက်ဆိုင်ရာ Field ကို ပြသနိုင်ရမည်။

## 5. HTTP Status Codes

DGCharge API များတွင် အောက်ပါ HTTP Status Codes များကို အသုံးပြုရမည်။

| Status | Meaning | Usage |
|---|---|---|
| 200 | OK | Successful GET / UPDATE |
| 201 | Created | Resource Created |
| 202 | Accepted | Background / Async Request Accepted |
| 204 | No Content | Successful Delete Without Body |
| 400 | Bad Request | Invalid Request |
| 401 | Unauthorized | Missing / Invalid Authentication |
| 403 | Forbidden | Permission Denied |
| 404 | Not Found | Resource Not Found |
| 405 | Method Not Allowed | Unsupported HTTP Method |
| 409 | Conflict | Duplicate / State Conflict |
| 410 | Gone | Resource No Longer Available |
| 413 | Payload Too Large | File / Request Too Large |
| 415 | Unsupported Media Type | Invalid Content Type |
| 422 | Unprocessable Entity | Business Validation Failed |
| 423 | Locked | Account / Resource Locked |
| 429 | Too Many Requests | Rate Limit Exceeded |
| 500 | Internal Server Error | Unexpected Server Error |
| 502 | Bad Gateway | Upstream Gateway Failure |
| 503 | Service Unavailable | Temporary Service Unavailable |
| 504 | Gateway Timeout | Upstream Timeout |

## 6. Global Error Codes

### 6.1 General Errors

| Error Code | HTTP Status | Description |
|---|---:|---|
| VALIDATION_ERROR | 422 | Validation Failed |
| INVALID_REQUEST | 400 | Invalid Request |
| RESOURCE_NOT_FOUND | 404 | Resource Not Found |
| RESOURCE_CONFLICT | 409 | Resource Conflict |
| RESOURCE_LOCKED | 423 | Resource Locked |
| METHOD_NOT_ALLOWED | 405 | Method Not Allowed |
| PAYLOAD_TOO_LARGE | 413 | Payload Too Large |
| UNSUPPORTED_MEDIA_TYPE | 415 | Unsupported Media Type |
| RATE_LIMIT_EXCEEDED | 429 | Rate Limit Exceeded |
| INTERNAL_SERVER_ERROR | 500 | Internal Error |
| SERVICE_UNAVAILABLE | 503 | Service Unavailable |
| GATEWAY_TIMEOUT | 504 | Gateway Timeout |

### 6.2 Authentication Errors

| Error Code | HTTP Status | Description |
|---|---:|---|
| AUTH_REQUIRED | 401 | Authentication Required |
| INVALID_CREDENTIALS | 401 | Invalid Credentials |
| INVALID_ACCESS_TOKEN | 401 | Invalid Access Token |
| ACCESS_TOKEN_EXPIRED | 401 | Access Token Expired |
| REFRESH_TOKEN_INVALID | 401 | Invalid Refresh Token |
| REFRESH_TOKEN_REUSED | 401 | Refresh Token Reuse Detected |
| ACCOUNT_INACTIVE | 403 | Account Inactive |
| ACCOUNT_SUSPENDED | 403 | Account Suspended |
| ACCOUNT_LOCKED | 423 | Account Locked |
| OTP_INVALID | 422 | Invalid OTP |
| OTP_EXPIRED | 422 | OTP Expired |
| PASSWORD_POLICY_FAILED | 422 | Password Policy Failed |

### 6.3 Authorization Errors

| Error Code | HTTP Status | Description |
|---|---:|---|
| PERMISSION_DENIED | 403 | Permission Denied |
| ROLE_REQUIRED | 403 | Required Role Missing |
| STATION_SCOPE_FORBIDDEN | 403 | Station Scope Forbidden |
| FLEET_SCOPE_FORBIDDEN | 403 | Fleet Scope Forbidden |
| RESOURCE_ACCESS_DENIED | 403 | Resource Access Denied |

### 6.4 Business Errors

Business-specific Error Codes များကို သက်ဆိုင်ရာ API Design Documents တွင် သတ်မှတ်ထားသည့်အတိုင်း အသုံးပြုရမည်။

ဥပမာ -

- INSUFFICIENT_WALLET_BALANCE
- INSUFFICIENT_FLEET_ALLOWANCE
- PAYMENT_FAILED
- PAYMENT_ALREADY_PROCESSED
- REFUND_LIMIT_EXCEEDED
- CHARGER_OFFLINE
- CONNECTOR_UNAVAILABLE
- ACTIVE_SESSION_EXISTS
- ATTENDANT_APPROVAL_REQUIRED
- RESERVATION_EXPIRED
- VEHICLE_ALREADY_ASSIGNED

Error Code များကို Module တစ်ခုနှင့်တစ်ခု မတူညီသော အဓိပ္ပာယ်ဖြင့် ပြန်လည်အသုံးမပြုရ။

## 7. Authentication Security

### 7.1 JWT Authentication

DGCharge သည် JWT-based Authentication ကို အသုံးပြုမည်။

Token များ -

- Access Token
- Refresh Token

Baseline:

| Item | Value |
|---|---|
| Access Token Lifetime | 15 Minutes |
| Refresh Token Lifetime | 30 Days |
| Refresh Rotation | Enabled |
| Refresh Token Reuse Detection | Enabled |

### 7.2 Access Token

Access Token ကို Protected API များအတွက် အသုံးပြုရမည်။

Header:

```http
Authorization: Bearer {access_token}
```

Access Token တွင် လိုအပ်သော Claim များသာ ထည့်သွင်းရမည်။

- Subject / User ID
- Issued At
- Expiration
- Token ID
- Role / Permission Reference (သင့်လျော်ပါက)

Sensitive User Information များကို Token ထဲ မထည့်ရ။

### 7.3 Refresh Token

- Refresh Token ကို Secure Storage ဖြင့် ထိန်းသိမ်းရမည်။
- Refresh Token ကို Database တွင် Plain Text မသိမ်းရ။
- Hash ဖြင့် သိမ်းဆည်းရမည်။
- Refresh လုပ်တိုင်း Token Rotation ပြုလုပ်ရမည်။
- Reuse Detected ဖြစ်ပါက သက်ဆိုင်ရာ Token Family ကို Revoke လုပ်ရမည်။
- Logout ပြုလုပ်ပါက သက်ဆိုင်ရာ Session / Token ကို Revoke လုပ်ရမည်။

### 7.4 Token Storage

Web Application:

- Secure HttpOnly Cookie ကို ဦးစားပေးအသုံးပြုရန်။
- Secure Flag နှင့် SameSite Policy သတ်မှတ်ရန်။
- Cookie-based Authentication အတွက် CSRF Protection ထည့်သွင်းရန်။

Mobile Application:

- iOS Keychain / Android Keystore ကဲ့သို့ Secure Storage ကို အသုံးပြုရန်။
- Token များကို Plain Text ဖြင့် မသိမ်းဆည်းရ။

## 8. Password Security

### 8.1 Password Requirements

Initial Baseline:

- Minimum 8 Characters
- Uppercase Letter
- Lowercase Letter
- Number
- Special Character
- No Forced Expiration

### 8.2 Password Hashing

Argon2id ကို Password Hashing အတွက် အသုံးပြုရမည်။

Rules:

1. Password ကို Plain Text ဖြင့် မသိမ်းရ။
2. Password ကို Log မလုပ်ရ။
3. Password Reset ပြုလုပ်ပါက Token / Session Policy အတိုင်း Revoke ပြုလုပ်ရမည်။
4. Password Comparison ကို Secure Verification ဖြင့် ဆောင်ရွက်ရမည်။

### 8.3 Login Protection

Initial Baseline:

- Maximum Failed Attempts: 5
- Lockout Duration: 15 Minutes
- Generic Error Message
- Suspicious Login Monitoring

Login Attempt များကို Account နှင့် IP အလိုက် သင့်လျော်စွာ Rate Limit ပြုလုပ်ရမည်။

## 9. OTP Security

OTP ကို အောက်ပါ Workflow များတွင် အသုံးပြုနိုင်သည်။

- Account Verification
- Phone Number Change
- Password Recovery
- Sensitive Account Action

Rules:

- OTP Validity: 10 Minutes
- OTP ကို Plain Text မသိမ်းရ။
- OTP ကို တစ်ကြိမ်သာ အသုံးပြုနိုင်ရမည်။
- Expired OTP ကို Reject လုပ်ရမည်။
- OTP Request ကို Rate Limit ပြုလုပ်ရမည်။
- OTP များကို Application Logs တွင် မထည့်ရ။

OTP Delivery Provider နှင့် SMS Integration ကို သီးခြားအတည်ပြုရမည်။ Driver Notification အတွက် SMS မသုံးခြင်းနှင့် OTP Delivery Mechanism ကို မရောထွေးရ။

## 10. Role-Based Access Control

### 10.1 Roles

- ROOT_ADMIN
- OPERATIONS
- FINANCE_OPERATOR
- FINANCE_OFFICER
- FLEET_MANAGER
- FLEET_DRIVER
- INDIVIDUAL_DRIVER
- SITE_ATTENDANT

### 10.2 Authorization Rules

1. API တစ်ခုစီတွင် Required Permission သတ်မှတ်ရမည်။
2. Role တစ်ခုတည်းကို အားကိုးပြီး Resource Scope မစစ်ဆေးဘဲ ခွင့်မပြုရ။
3. Operations သည် Authorized Station Scope အတွင်းသာ Access လုပ်နိုင်ရမည်။
4. Site Attendant သည် Assigned Station အတွင်းသာ လုပ်ဆောင်နိုင်ရမည်။
5. Fleet Manager သည် မိမိ Fleet Data ကိုသာ Access လုပ်နိုင်ရမည်။
6. Fleet Driver သည် မိမိ Account နှင့် ခွင့်ပြုထားသော Fleet Information ကိုသာ Access လုပ်နိုင်ရမည်။
7. Individual Driver သည် မိမိ Account Data ကိုသာ Access လုပ်နိုင်ရမည်။
8. Finance Role များ၏ Permission ကို သီးခြားခွဲထားရမည်။

### 10.3 Separation of Duties

အရေးကြီးသော Financial Action များတွင် Separation of Duties ရှိရမည်။

ဥပမာ -

- Refund တင်သူသည် Refund ကို Approve မလုပ်နိုင်ရ။
- Refund Approval ကို Finance Officer သာ ပြုလုပ်နိုင်ရမည်။
- Partner Payout ကို သတ်မှတ်ထားသော Finance Authorization ဖြင့်သာ ဆောင်ရွက်ရမည်။

## 11. API Rate Limiting

API များကို Abuse / Brute Force မှ ကာကွယ်ရန် Rate Limiting အသုံးပြုရမည်။

### 11.1 Rate Limit Categories

| API Category | Policy |
|---|---|
| Login | Strict |
| OTP Request | Strict |
| Password Recovery | Strict |
| General Read APIs | Standard |
| Financial APIs | Strict + Idempotency |
| File Upload | Size + Request Limit |
| Admin APIs | Role / IP Policy |
| OCPP WebSocket | Connection / Message Limits |

### 11.2 Initial Rate Limit Proposal

အောက်ပါ Value များသည် Initial Proposal သာဖြစ်ပြီး Load Testing အပြီး Finalize ပြုလုပ်မည်။

| API Category | Proposed Limit |
|---|---|
| Login | 5 Requests / 15 Minutes / Account |
| OTP Request | 3 Requests / 10 Minutes / Account |
| Password Recovery | 3 Requests / 15 Minutes / Account |
| General API | 100 Requests / Minute / User |
| Financial API | 30 Requests / Minute / User |

Rate Limit ကို IP, User, Account နှင့် API Category အလိုက် သင့်လျော်စွာ စီမံရမည်။

### 11.3 Rate Limit Response

HTTP Status:

`429 Too Many Requests`

Response:

```json
{
  "success": false,
  "data": null,
  "meta": null,
  "error": {
    "code": "RATE_LIMIT_EXCEEDED",
    "message": "Too many requests. Please try again later.",
    "details": []
  },
  "request_id": "req_123456"
}
```

လိုအပ်ပါက `Retry-After` Header ထည့်ပေးရမည်။

## 12. Idempotency and Duplicate Protection

Financial နှင့် Duplicate-sensitive API များတွင် Idempotency မဖြစ်မနေ လိုအပ်သည်။

### 12.1 Idempotency Header

```http
Idempotency-Key: {unique_key}
```

### 12.2 Applicable APIs

- Wallet Top-up
- Wallet Transfer
- Payment Initiation
- Payment Capture
- Refund
- Cash Collection
- Fleet Wallet Top-up
- Partner Payout
- Charging Session Start Request
- Charging Session Stop Request
- Reservation Creation

### 12.3 Rules

1. Idempotency Key သည် သက်ဆိုင်ရာ User / Operation Scope အတွင်း Unique ဖြစ်ရမည်။
2. Request Payload Hash ကို သိမ်းဆည်းနိုင်ရမည်။
3. တူညီသော Key နှင့် တူညီသော Payload ရရှိပါက ယခင် Result ကို ပြန်ပေးရမည်။
4. တူညီသော Key နှင့် မတူညီသော Payload ရရှိပါက Conflict ပြန်ပေးရမည်။
5. Processing လုပ်နေဆဲ Request ကို Duplicate Process မလုပ်ရ။
6. Financial Ledger ကို Atomic Transaction ဖြင့် Update လုပ်ရမည်။

### 12.4 Financial Integrity

- Wallet Balance ကို Direct Manual Update မလုပ်ရ။
- Ledger Transaction ကို Source of Truth အဖြစ် ထိန်းသိမ်းရမည်။
- Balance Update သည် Database Transaction အတွင်း Atomic ဖြစ်ရမည်။
- Concurrent Request များတွင် Row Lock / Equivalent Concurrency Control အသုံးပြုရမည်။
- Available Balance သည် Negative မဖြစ်ရ။
- Duplicate Gateway Callback များကို ထပ်မံ Capture မလုပ်ရ။

## 13. Input Validation

API Request အားလုံးကို Backend တွင် Validate လုပ်ရမည်။

Validation Categories:

- Required Fields
- Data Types
- String Length
- Number Range
- UUID Format
- Date / Time Format
- Enum Values
- Currency
- File Type
- File Size
- Relationship Integrity
- Business Rules

Client-side Validation သည် User Experience အတွက်သာဖြစ်ပြီး Backend Validation ကို အစားမထိုးရ။

## 14. Data Security

### 14.1 Sensitive Data

အောက်ပါ Data များကို အထူးကာကွယ်ရမည်။

- Password Hash
- Refresh Token Hash
- OTP
- Payment Gateway Credentials
- API Secrets
- Personal Contact Information
- Financial Records
- Trusted Device Information

### 14.2 Data Storage

- Sensitive Secrets များကို Encrypted Storage ဖြင့် သိမ်းဆည်းရမည်။
- Database Connection ကို Secure Configuration ဖြင့် ထိန်းသိမ်းရမည်။
- Database User Permission ကို Least Privilege ဖြင့် သတ်မှတ်ရမည်။
- Production Secret များကို Source Code ထဲ မထည့်ရ။
- Development / Testing / Production Configuration များကို ခွဲထားရမည်။

### 14.3 Data Exposure

API Response များတွင် မလိုအပ်သော Personal Information များ မပါဝင်ရ။

User တစ်ဦးသည် မိမိနှင့် မသက်ဆိုင်သော Resource ID ကို ခန့်မှန်းသိရှိသော်လည်း Access မရစေရ။

## 15. API Transport and Browser Security

### 15.1 HTTPS

Production API များတွင် HTTPS မဖြစ်မနေ အသုံးပြုရမည်။

### 15.2 CORS

- Approved Web Application Origins များသာ ခွင့်ပြုရမည်။
- Wildcard Origin ကို Credentialed Request များနှင့် တွဲဖက်မသုံးရ။
- Allowed Methods / Headers များကို လိုအပ်သည့်အတိုင်းသာ သတ်မှတ်ရမည်။

### 15.3 CSRF

Cookie-based Authentication အသုံးပြုပါက CSRF Protection မဖြစ်မနေ ထည့်သွင်းရမည်။

### 15.4 Security Headers

သင့်လျော်သော Security Headers များ အသုံးပြုရမည်။

- Strict-Transport-Security
- X-Content-Type-Options
- Content-Security-Policy
- Referrer-Policy
- Frame Protection Policy

### 15.5 Request Size

- JSON Request Size Limit သတ်မှတ်ရမည်။
- File Upload Size Limit သတ်မှတ်ရမည်။
- Untrusted Payload များကို Validate လုပ်ရမည်။

## 16. File Upload Security

Meter Photos, Fault Photos, Maintenance Attachments များအတွက် -

- MIME Type Validation
- File Signature Validation
- File Size Limit
- Secure Storage
- Private Access
- Randomized Storage Filename
- Unauthorized File Access Protection

တို့ကို အသုံးပြုရမည်။

Uploaded File ကို Public Directory ထဲ တိုက်ရိုက်မထားရ။

## 17. OCPP Security

OCPP Connection များအတွက် -

- WSS အသုံးပြုရမည်။
- Charger Authentication ပြုလုပ်ရမည်။
- Charger Identity ကို Validate လုပ်ရမည်။
- OCPP Protocol Version ကို စစ်ဆေးရမည်။
- Invalid Message များကို Reject လုပ်ရမည်။
- Message Size Limit သတ်မှတ်ရမည်။
- Connection Limit သတ်မှတ်ရမည်။
- Duplicate Transaction များကို ကာကွယ်ရမည်။
- Charger Credentials များကို Log မလုပ်ရ။
- Security Events များကို Audit လုပ်ရမည်။

OCPP Security Profile နှင့် Certificate Management သည် Charger Hardware Capability အပေါ်မူတည်၍ Finalize ပြုလုပ်ရမည်။

## 18. Audit Logging

အရေးကြီးသော Action များအားလုံးကို Audit Log တွင် သိမ်းဆည်းရမည်။

### 18.1 Audit Events

- Login Success / Failure
- Logout
- Password Change
- Password Reset
- Role Assignment
- Permission Change
- User Activation / Deactivation
- Station Creation / Update
- Charger Configuration Change
- Charging Approval
- Charging Stop
- Payment Initiation
- Payment Capture
- Refund Request / Approval
- Wallet Transaction
- Partner Settlement
- Partner Payout
- System Configuration Change
- Security Policy Change
- OCPP Connection / Security Events

### 18.2 Audit Fields

| Field | Description |
|---|---|
| actor_id | User Performing Action |
| actor_role | User Role |
| action | Action Name |
| resource_type | Resource Type |
| resource_id | Resource ID |
| before_value | Previous Value |
| after_value | Updated Value |
| ip_address | Request IP |
| user_agent | Client Information |
| request_id | Correlation ID |
| created_at | UTC Timestamp |

### 18.3 Audit Rules

- Audit Log ကို Ordinary User မှ ပြင်ဆင်ခွင့်မရှိရ။
- Audit Record များကို Hard Delete မလုပ်ရ။
- Sensitive Secret များကို Audit Log ထဲ မထည့်ရ။
- Financial Audit Trail ကို မပျက်စီးစေရ။
- Authorized Auditor / Admin သာ ကြည့်ရှုနိုင်ရမည်။

## 19. Request ID and Correlation ID

API Request တစ်ခုစီတွင် Request ID ရှိရမည်။

Header:

```http
X-Request-ID: req_123456
```

Client မှ Request ID ပေးပို့ထားပါက Format နှင့် Length ကို Validate လုပ်ရမည်။

မရှိပါက Server မှ Generate ပြုလုပ်ရမည်။

Request ID ကို -

- Application Logs
- API Logs
- Audit Logs
- Background Jobs
- Payment Gateway Requests
- OCPP Related Events

တို့နှင့် ချိတ်ဆက်နိုင်ရမည်။

## 20. Error Logging and Monitoring

Error များကို Severity အလိုက် စီမံရမည်။

| Severity | Description |
|---|---|
| INFO | Normal Information |
| WARNING | Non-critical Issue |
| ERROR | Operation Failed |
| CRITICAL | Critical System Failure |
| SECURITY | Security-related Event |

Monitoring လုပ်ရမည့်အချက်များ -

- API Error Rate
- HTTP 5xx Rate
- HTTP 429 Rate
- Authentication Failure Rate
- Database Connection Errors
- Payment Gateway Errors
- OCPP Connection Errors
- Background Job Failures
- Duplicate Financial Request Attempts

## 21. Database Security

PostgreSQL 18 အတွက် -

1. Application Database User ကို Least Privilege ဖြင့် ဖန်တီးရမည်။
2. Migration User နှင့် Runtime User ကို သီးခြားထားရန်။
3. Database Connection ကို Private Network / Secure Connection ဖြင့် ထိန်းသိမ်းရန်။
4. Database Credentials ကို Encrypted Secret Storage တွင် သိမ်းဆည်းရန်။
5. SQL Parameterization အသုံးပြုရန်။
6. Raw SQL Injection ဖြစ်နိုင်သော Dynamic Query များကို ကာကွယ်ရန်။
7. Backup များကို Encrypt လုပ်ရန်။
8. Database Audit / Monitoring ကို လိုအပ်သလို ဖွင့်ထားရန်။

## 22. Security Testing Requirements

Testing အဆင့်တွင် အောက်ပါ Test များ ပြုလုပ်ရမည်။

### 22.1 Authentication Testing

- Invalid Login
- Expired Access Token
- Invalid Refresh Token
- Refresh Token Reuse
- Account Lockout
- OTP Expiration
- Password Policy Validation

### 22.2 Authorization Testing

- Unauthorized Role Access
- Cross-Station Access
- Cross-Fleet Access
- Cross-Driver Data Access
- Financial Permission Bypass
- Attendant Station Scope Bypass

### 22.3 API Security Testing

- SQL Injection
- Cross-Site Scripting
- CSRF (Cookie Authentication အသုံးပြုပါက)
- IDOR
- Brute Force
- Rate Limit Bypass
- Malformed JSON
- Oversized Payload
- File Upload Validation
- Sensitive Data Exposure

### 22.4 Financial Integrity Testing

- Duplicate Payment
- Duplicate Refund
- Concurrent Wallet Transactions
- Negative Wallet Balance
- Duplicate Gateway Callback
- Unauthorized Refund Approval
- Incorrect Fleet / Driver Allocation

### 22.5 OCPP Security Testing

- Unknown Charger Identity
- Invalid Credentials
- Invalid Protocol Version
- Malformed OCPP Frame
- Duplicate Transaction
- Unauthorized Remote Command
- Connection Flood
- Message Timeout

## 23. Security Incident Handling

Security Incident ဖြစ်ပေါ်ပါက -

1. Incident ကို မှတ်တမ်းတင်ရမည်။
2. သက်ဆိုင်ရာ Account / Session / Charger ကို စစ်ဆေးရမည်။
3. လိုအပ်ပါက Token / Credential ကို Revoke လုပ်ရမည်။
4. Unauthorized Access ကို ပိတ်ဆို့ရမည်။
5. Audit Logs များကို ထိန်းသိမ်းရမည်။
6. Incident Resolution ကို မှတ်တမ်းတင်ရမည်။

Critical Security Incident များကို Root Admin ထံ Alert ပြုလုပ်ရမည်။

## 24. Configuration Items To Finalize

အောက်ပါအချက်များသည် Implementation / Security Review အဆင့်တွင် အတည်ပြုရမည့် Items များဖြစ်သည်။

| Item | Status |
|---|---|
| API Rate Limit Values | Load Testing အပြီး Finalize |
| JWT Signing Algorithm / Key Rotation | Security Review |
| Refresh Token Storage / Rotation | Baseline Defined |
| CORS Allowed Origins | Deployment Configuration |
| File Upload Limits | Implementation Configuration |
| OCPP Security Profile | Charger Compatibility Review |
| Audit Retention | Operational / Legal Review |
| Security Log Retention | Operational Review |
| Backup Encryption | Required |
| Penetration Testing Scope | Pre-production Testing |

## 25. Acceptance Criteria

- [ ] API Success Response Format တစ်ပြေးညီဖြစ်ရမည်။
- [ ] API Error Response Format တစ်ပြေးညီဖြစ်ရမည်။
- [ ] HTTP Status Code မှန်ကန်ရမည်။
- [ ] JWT Authentication အလုပ်လုပ်ရမည်။
- [ ] Refresh Token Rotation အလုပ်လုပ်ရမည်။
- [ ] RBAC နှင့် Resource Scope Enforcement အလုပ်လုပ်ရမည်။
- [ ] Login / OTP Rate Limiting အလုပ်လုပ်ရမည်။
- [ ] Financial API များတွင် Idempotency ရှိရမည်။
- [ ] Wallet Ledger Atomicity ရှိရမည်။
- [ ] Sensitive Information များကို မဖော်ပြရ။
- [ ] Audit Logs ပြည့်စုံရမည်။
- [ ] Request ID / Correlation ID ရရှိရမည်။
- [ ] OCPP Security Rules အလုပ်လုပ်ရမည်။
- [ ] File Upload Security အလုပ်လုပ်ရမည်။
- [ ] Security Testing အောင်မြင်ရမည်။

---

## 26. Document Status

**Status:** API Error Handling & Security Design Draft Completed

ဤစာတမ်းသည် API Error Handling နှင့် Security Design Specification ဖြစ်ပြီး Implementation Code မဟုတ်သေးပါ။

Rate Limit Values, Token Signing / Rotation, CORS Origins, Audit Retention နှင့် OCPP Security Profile များကို Implementation / Security Review အဆင့်တွင် Finalize ပြုလုပ်မည်။

**Next Document:**

`DGCharge_API_Design_12_OpenAPI_Swagger.md`

**Document Title:** 12. OpenAPI / Swagger Documentation Specification
