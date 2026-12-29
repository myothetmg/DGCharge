
# DGCharge API Design 12 – OpenAPI / Swagger Documentation Specification

**Document ID:** DGCH-API-012  
**Project:** DGCharge EV Charging Application  
**Module:** API Documentation  
**Status:** Design Specification  
**API Version:** v1  
**Base Path:** `/api/v1`

---

## 1. Purpose

ဤစာတမ်းသည် DGCharge REST API များအတွက် OpenAPI Documentation Standard ကို သတ်မှတ်ထားသည်။

အဓိကရည်ရွယ်ချက်များ -

- API Documentation တစ်နေရာတည်းတွင် စုစည်းရန်။
- Frontend နှင့် Backend Developer များအကြား API Contract တစ်ပြေးညီဖြစ်စေရန်။
- API Request / Response Structure များကို တိကျစွာဖော်ပြရန်။
- Swagger UI မှ API များကို စမ်းသပ်နိုင်ရန်။
- API Versioning နှင့် Change Management ကို စနစ်တကျ ထိန်းသိမ်းရန်။
- API Testing နှင့် Integration Testing အတွက် အခြေခံတည်ဆောက်ရန်။

## 2. Documentation Standards

| Item | Standard |
|---|---|
| Specification | OpenAPI 3.x |
| Format | YAML |
| API Style | REST |
| Data Format | JSON |
| Encoding | UTF-8 |
| API Base Path | `/api/v1` |
| Authentication | Bearer JWT |
| Naming Convention | snake_case |
| URL Convention | kebab-case |
| Timestamp | ISO 8601 UTC |
| Documentation UI | Swagger UI |

OpenAPI Specification Version ကို Implementation စတင်ချိန်တွင် လက်ရှိအသုံးပြုမည့် Stable Version အဖြစ် သတ်မှတ်ရမည်။

## 3. Documentation Architecture

DGCharge API Documentation ကို အောက်ပါအတိုင်း စီမံမည်။

```text
DGCharge/
└── docs/
    └── 04-api-design/
        ├── DGCharge_API_Design_01_API_Architecture_Standards.md
        ├── DGCharge_API_Design_02_Authentication_Authorization.md
        ├── DGCharge_API_Design_03_User_Role_Management.md
        ├── DGCharge_API_Design_04_Station_Charger_Management.md
        ├── DGCharge_API_Design_05_Fleet_Driver_Management.md
        ├── DGCharge_API_Design_06_Wallet_Payment.md
        ├── DGCharge_API_Design_07_Charging_Session_Reservation.md
        ├── DGCharge_API_Design_08_OCPP_CSMS.md
        ├── DGCharge_API_Design_09_Attendant_Operations.md
        ├── DGCharge_API_Design_10_Reports_Notifications_Configuration.md
        ├── DGCharge_API_Design_11_Error_Handling_Security.md
        ├── DGCharge_API_Design_12_OpenAPI_Swagger.md
        └── openapi/
            ├── openapi.yaml
            ├── paths/
            ├── schemas/
            ├── examples/
            └── README.md
```

OpenAPI Specification ကို Implementation အဆင့်တွင် Modular YAML Files များဖြင့် စီမံနိုင်သည်။

Final Build အချိန်တွင် Single OpenAPI Document အဖြစ် Bundle လုပ်နိုင်ရမည်။

## 4. API Documentation Groups

Swagger UI တွင် API များကို Functional Group အလိုက် ခွဲပြရမည်။

| Group | API Scope |
|---|---|
| Authentication | Login, Logout, Token, OTP |
| User Management | Users, Roles, Permissions |
| Station Management | Stations, Ownership |
| Charger Management | Chargers, EVSEs, Connectors |
| Tariff Management | Tariffs |
| Fleet Management | Fleets, Fleet Managers |
| Driver Management | Drivers, Vehicles |
| Wallet Management | Wallets, Transactions |
| Payment Management | Payments, Refunds |
| Partner Finance | Revenue Share, Settlement, Payout |
| Charging Sessions | Start, Stop, Session History |
| Reservation | Availability, Booking, Cancellation |
| Charging Approval | Attendant Approval |
| OCPP / CSMS | OCPP-related Management APIs |
| Attendant | Attendant Operations |
| Operations | Faults, Maintenance, Alerts |
| Reports | Operational and Financial Reports |
| Notifications | In-app Notifications |
| Configuration | System Settings |
| Security | Security Settings, Sessions |

OCPP WebSocket Protocol Messages များကို REST API Documentation နှင့် မရောထွေးစေရ။ သီးခြား OCPP Protocol Documentation အဖြစ် ထိန်းသိမ်းရမည်။

## 5. OpenAPI Root Document

OpenAPI Root Document တွင် အောက်ပါ Information များ ပါဝင်ရမည်။

- API Title
- API Description
- API Version
- Server URLs
- Authentication Scheme
- Tags
- Paths
- Schemas
- Common Responses
- Security Requirements

### 5.1 Root YAML Example

```yaml
openapi: 3.1.0

info:
  title: DGCharge API
  version: 1.0.0
  description: |
    DGCharge EV Charging Application REST API.

servers:
  - url: https://api.example.com/api/v1
    description: Production API

  - url: https://staging-api.example.com/api/v1
    description: Staging API

  - url: http://localhost:3000/api/v1
    description: Local Development API

tags:
  - name: Authentication
  - name: Users
  - name: Stations
  - name: Chargers
  - name: Fleets
  - name: Drivers
  - name: Wallets
  - name: Payments
  - name: Charging Sessions
  - name: Reservations
  - name: Attendant
  - name: Operations
  - name: Reports
  - name: Notifications
  - name: Configuration

components:
  securitySchemes:
    BearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT

security:
  - BearerAuth: []

paths: {}
```

မှတ်ချက် - `example.com` နှင့် Staging Domain များသည် Placeholder များသာဖြစ်ပြီး Deployment အဆင့်တွင် အမှန်တကယ် Domain များဖြင့် အစားထိုးရမည်။

## 6. Endpoint Documentation Rules

API Endpoint တစ်ခုစီတွင် အောက်ပါအချက်များကို ဖော်ပြရမည်။

| Field | Requirement |
|---|---|
| Summary | Endpoint အကျဉ်းချုပ် |
| Description | အသေးစိတ်ရှင်းလင်းချက် |
| Operation ID | Unique Identifier |
| Tags | Functional Group |
| Authentication | Required / Optional |
| Permission | Required Permission |
| Parameters | Path / Query / Header |
| Request Body | Request Schema |
| Responses | Success / Error |
| Examples | Request / Response Examples |

### 6.1 Endpoint Example

```yaml
paths:
  /stations:
    get:
      tags:
        - Stations

      summary: Get station list

      description: |
        Retrieve stations accessible to the authenticated user.

      operationId: getStations

      parameters:
        - name: page
          in: query
          schema:
            type: integer
            minimum: 1
            default: 1

        - name: limit
          in: query
          schema:
            type: integer
            minimum: 1
            maximum: 100
            default: 20

      responses:
        "200":
          description: Station list retrieved successfully

        "401":
          description: Authentication required

        "403":
          description: Permission denied

        "422":
          description: Validation failed

        "500":
          description: Internal server error
```

## 7. Common Schema Definitions

Reusable Schema များကို `components/schemas` အောက်တွင် စုစည်းထားရမည်။

### 7.1 UUID

```yaml
UUID:
  type: string
  format: uuid
  example: "550e8400-e29b-41d4-a716-446655440000"
```

### 7.2 Timestamp

```yaml
Timestamp:
  type: string
  format: date-time
  example: "2026-12-23T08:30:00Z"
```

### 7.3 Money

```yaml
Money:
  type: object
  required:
    - amount
    - currency
  properties:
    amount:
      type: number
      minimum: 0
      example: 15000

    currency:
      type: string
      enum:
        - MMK
      example: MMK
```

Financial API များတွင် Floating-point Arithmetic ကြောင့် ငွေပမာဏ မမှန်ကန်ခြင်း မဖြစ်စေရန် Backend မှ သင့်လျော်သော Decimal / Integer Representation ကို အသုံးပြုရမည်။

### 7.4 Pagination Metadata

```yaml
PaginationMeta:
  type: object
  properties:
    page:
      type: integer

    limit:
      type: integer

    total:
      type: integer

    total_pages:
      type: integer
```

### 7.5 Success Response

```yaml
SuccessResponse:
  type: object
  required:
    - success
    - data
    - request_id
  properties:
    success:
      type: boolean
      enum:
        - true

    data:
      nullable: true

    meta:
      nullable: true

    error:
      nullable: true

    request_id:
      type: string
```

### 7.6 Error Response

```yaml
ErrorResponse:
  type: object
  required:
    - success
    - error
    - request_id
  properties:
    success:
      type: boolean
      enum:
        - false

    data:
      nullable: true

    meta:
      nullable: true

    error:
      type: object
      required:
        - code
        - message
      properties:
        code:
          type: string

        message:
          type: string

        details:
          type: array
          items:
            type: object
            properties:
              field:
                type: string

              reason:
                type: string

    request_id:
      type: string
```

## 8. Authentication Documentation

Authentication API များတွင် -

- Login
- Refresh Token
- Logout
- Logout All
- OTP Verification
- Forgot Password
- Reset Password
- Change Password
- Current User
- Trusted Devices
- Active Sessions

တို့ကို သီးခြား Endpoint အဖြစ် Document ပြုလုပ်ရမည်။

### 8.1 Protected Endpoint

```yaml
security:
  - BearerAuth: []
```

### 8.2 Public Endpoint

Login ကဲ့သို့ Authentication မလိုအပ်သော Endpoint များတွင် -

```yaml
security: []
```

အသုံးပြုရမည်။

### 8.3 Permission Documentation

Endpoint တစ်ခုစီတွင် Required Permission ကို Description ထဲတွင် ဖော်ပြရမည်။

ဥပမာ -

```yaml
description: |
  Required Permission:
  - station.read
```

OpenAPI ၏ JWT Security Scheme သည် Authentication ကို ဖော်ပြခြင်းသာဖြစ်ပြီး DGCharge ၏ RBAC / Resource Scope Enforcement ကို အစားမထိုးရ။

## 9. Request and Response Examples

API အရေးကြီးသော Endpoint များတွင် Example များ မဖြစ်မနေ ပါဝင်ရမည်။

အထူးသဖြင့် -

- Login
- User Creation
- Station Creation
- Charger Configuration
- Fleet Driver Registration
- Wallet Top-up
- Payment
- Refund
- Charging Start
- Charging Stop
- Reservation
- Attendant Approval
- Fault Reporting
- Partner Settlement
- Partner Payout

Example Data များသည် Development / Testing အတွက်သာဖြစ်ပြီး Production Credentials သို့မဟုတ် Personal Information အစစ်များ မပါဝင်ရ။

## 10. Error Response Documentation

Common HTTP Error များကို Reusable Response အဖြစ် သတ်မှတ်ရမည်။

```yaml
components:
  responses:
    Unauthorized:
      description: Authentication required
      content:
        application/json:
          schema:
            $ref: "#/components/schemas/ErrorResponse"

    Forbidden:
      description: Permission denied
      content:
        application/json:
          schema:
            $ref: "#/components/schemas/ErrorResponse"

    NotFound:
      description: Resource not found
      content:
        application/json:
          schema:
            $ref: "#/components/schemas/ErrorResponse"

    Conflict:
      description: Resource conflict
      content:
        application/json:
          schema:
            $ref: "#/components/schemas/ErrorResponse"

    ValidationError:
      description: Validation failed
      content:
        application/json:
          schema:
            $ref: "#/components/schemas/ErrorResponse"

    InternalServerError:
      description: Internal server error
      content:
        application/json:
          schema:
            $ref: "#/components/schemas/ErrorResponse"
```

Financial API များတွင် Payment Failure, Insufficient Balance, Duplicate Request, Refund Limit Exceeded စသည့် Business Error များကို သီးခြားဖော်ပြရမည်။

## 11. Idempotency Documentation

Idempotency အသုံးပြုသော API များတွင် Header ကို Document ပြုလုပ်ရမည်။

```yaml
parameters:
  - name: Idempotency-Key
    in: header
    required: true
    description: Unique key used to prevent duplicate processing.
    schema:
      type: string
      minLength: 16
      maxLength: 255
```

သက်ဆိုင်သော API များ -

- Payment Initiation
- Payment Capture
- Refund
- Wallet Top-up
- Cash Collection
- Partner Payout
- Charging Session Start
- Charging Session Stop
- Reservation Creation

Idempotency Key Format နှင့် Retention Period ကို Implementation အဆင့်တွင် Finalize ပြုလုပ်ရမည်။

## 12. File Upload Documentation

Meter Photo နှင့် Fault Photo ကဲ့သို့ File Upload Endpoint များတွင် Multipart Form Data ကို Document ပြုလုပ်ရမည်။

```yaml
requestBody:
  required: true
  content:
    multipart/form-data:
      schema:
        type: object
        properties:
          file:
            type: string
            format: binary
```

File Size, MIME Type နှင့် File Signature Validation များကို API Design 11 အတိုင်း ဆောင်ရွက်ရမည်။

## 13. Pagination, Filtering and Sorting

List API များတွင် လိုအပ်သည့်အတိုင်း အောက်ပါ Parameters များကို အသုံးပြုနိုင်သည်။

| Parameter | Description |
|---|---|
| page | Page Number |
| limit | Records Per Page |
| search | Search Keyword |
| status | Status Filter |
| start_date | Start Date |
| end_date | End Date |
| sort_by | Sort Field |
| sort_order | asc / desc |

Rules:

- Default Page = 1
- Default Limit = 20
- Maximum Limit = 100
- Invalid Sort Field များကို Reject လုပ်ရမည်။
- Resource Scope ကို Filtering မတိုင်မီ Enforce လုပ်ရမည်။

## 14. API Versioning

DGCharge API တွင် URL-based Versioning အသုံးပြုမည်။

ဥပမာ -

- `/api/v1/stations`
- `/api/v1/charging-sessions`

Breaking Change ဖြစ်ပါက Version အသစ်ကို စီစဉ်ရမည်။

Non-breaking Change များကို လက်ရှိ Version တွင် ထည့်သွင်းနိုင်သည်။

API Version အသစ်ထွက်ပါက -

1. Migration Guide ရေးသားရမည်။
2. Deprecated Endpoint များကို ဖော်ပြရမည်။
3. Consumer များကို အသိပေးရမည်။
4. Old Version Shutdown Schedule သတ်မှတ်ရမည်။

## 15. Swagger UI Access Policy

Swagger UI ကို Development / Testing အဆင့်တွင် အသုံးပြုနိုင်ရမည်။

### Development

- Swagger UI Enabled
- API Try It Out Enabled
- Local / Development Server အသုံးပြုနိုင်ခြင်း

### Testing

- Staging API ကို အသုံးပြုနိုင်ခြင်း
- Test Credentials အသုံးပြုခြင်း
- Test Payment Gateway အသုံးပြုခြင်း
- OCPP Simulator နှင့် သီးခြား Integration Testing ပြုလုပ်ခြင်း

### Production

Production တွင် Swagger UI ကို Public အဖြစ် ဖွင့်မထားရ။

လိုအပ်ပါက Authorized Admin / Developer များသာ ဝင်ရောက်နိုင်သည့် Protected Documentation Access ပြုလုပ်ရမည်။

Production API Credentials နှင့် Secrets များကို Documentation ထဲ မထည့်ရ။

## 16. OpenAPI Validation

OpenAPI YAML များကို Automated Validation ပြုလုပ်ရမည်။

စစ်ဆေးရမည့်အချက်များ -

- YAML Syntax
- OpenAPI Specification Compliance
- Duplicate Operation ID
- Missing Schema Reference
- Invalid Parameter Reference
- Missing Response Definition
- Invalid Security Scheme
- Broken `$ref`
- Request / Response Schema Consistency

Documentation Build သည် Validation မအောင်မြင်ပါက Error ပြသရမည်။

## 17. API Documentation Testing

API Documentation နှင့် Implementation ကို တိုက်ဆိုင်စစ်ဆေးရမည်။

### Testing Requirements

- Endpoint Exists
- HTTP Method Correct
- Request Schema Correct
- Response Schema Correct
- Status Code Correct
- Authentication Requirement Correct
- Permission Description Correct
- Error Response Correct
- Example Correct
- Pagination Metadata Correct

OpenAPI Contract Testing ကို CI Pipeline တွင် ထည့်သွင်းရန် အကြံပြုသည်။

## 18. Developer Documentation

Developer များအတွက် အောက်ပါ Documentation များလည်း ရှိရမည်။

- API Overview
- Authentication Guide
- Error Code Reference
- Pagination Guide
- Idempotency Guide
- Payment Integration Guide
- Charging Session Workflow
- OCPP Integration Guide
- Webhook Integration Guide
- API Versioning Guide

## 19. API Documentation Ownership

| Area | Owner |
|---|---|
| OpenAPI Root Specification | Backend Team |
| Authentication Documentation | Backend Team |
| Business API Documentation | Respective Module Developer |
| Error Code Reference | Backend Team |
| Payment API Documentation | Payment Module Developer |
| OCPP Protocol Documentation | CSMS Developer |
| Swagger UI Configuration | Backend Team |
| Contract Validation | Backend / QA Team |

API Implementation ပြောင်းလဲပါက သက်ဆိုင်ရာ OpenAPI Documentation ကိုလည်း Update လုပ်ရမည်။

## 20. Documentation Acceptance Criteria

- [ ] OpenAPI Specification ရှိရမည်။
- [ ] API Group များ စနစ်တကျ ခွဲထားရမည်။
- [ ] Endpoint အားလုံး Document ပြုလုပ်ထားရမည်။
- [ ] Request Schema ပြည့်စုံရမည်။
- [ ] Response Schema ပြည့်စုံရမည်။
- [ ] Authentication Requirements ဖော်ပြထားရမည်။
- [ ] Permission Requirements ဖော်ပြထားရမည်။
- [ ] Error Responses ပြည့်စုံရမည်။
- [ ] Financial API များတွင် Idempotency ဖော်ပြထားရမည်။
- [ ] Swagger UI မှ API များကို စမ်းသပ်နိုင်ရမည်။
- [ ] OpenAPI Validation အောင်မြင်ရမည်။
- [ ] API Contract Testing ပြုလုပ်နိုင်ရမည်။
- [ ] Production Documentation Access ကို ကာကွယ်ထားရမည်။
- [ ] OCPP Documentation ကို REST API Documentation နှင့် ခွဲထားရမည်။

---

## 21. Document Status

**Status:** API Design Documentation Completed

ဤစာတမ်းသည် OpenAPI / Swagger Documentation Specification ဖြစ်သည်။

ဤအဆင့်တွင် OpenAPI YAML အပြည့်အစုံ၊ Backend Route Code သို့မဟုတ် Swagger UI Implementation ကို မရေးသားသေးပါ။

၎င်းတို့ကို Implementation အဆင့်တွင် API Design 01–12 ကို အခြေခံ၍ တည်ဆောက်မည်။

**API Design Documents:** 01–12 Completed

**Next Stage:** API Design Consolidation & Implementation Readiness Review
