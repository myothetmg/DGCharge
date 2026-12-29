
# DGCharge API Design 09 – Attendant & Operations API Specification

**Document ID:** DGCH-API-009  
**Project:** DGCharge EV Charging Application  
**Module:** Site Attendant & Operations  
**Status:** Design Specification  
**API Base:** `/api/v1`

---

## 1. Purpose

ဤစာတမ်းသည် DGCharge Site Attendant နှင့် Operations ဝန်ထမ်းများ အသုံးပြုမည့် REST API များကို သတ်မှတ်ထားသည်။

အဓိကရည်ရွယ်ချက်များ -

- Attendant Station Assignment ကို စီမံခန့်ခွဲရန်။
- Attendant မှ Charging Start Approval ပေးရန်။
- Active Charging Session များကို စောင့်ကြည့်ရန်။
- Charging Session ကို ရပ်တန့်ရန်။
- Meter Reading Photo များ မှတ်တမ်းတင်ရန်။
- Cash / KBZPay QR / MPU POS Payment Collection ကို ကိုင်တွယ်ရန်။
- Charger Fault နှင့် Maintenance ကို Report လုပ်ရန်။
- Operations Dashboard နှင့် Station Performance ကို ကြည့်ရှုရန်။
- Operational Alerts များကို စီမံခန့်ခွဲရန်။

## 2. Roles and Access Scope

### 2.1 Site Attendant

Site Attendant သည် သတ်မှတ်ထားသော Station များတွင်သာ လုပ်ဆောင်နိုင်ရမည်။

လုပ်ဆောင်နိုင်သည့် Function များ -

- Assigned Station ရွေးချယ်ခြင်း။
- Charging Start Approval ပေးခြင်း။
- Active Session ကြည့်ရှုခြင်း။
- Charging Stop ပြုလုပ်ခြင်း။
- Meter Reading Photo တင်ခြင်း။
- Payment Collection ပြုလုပ်ခြင်း။
- Fault Report တင်ခြင်း။
- ကိုယ်တိုင်ဆောင်ရွက်ခဲ့သော Session History ကြည့်ခြင်း။

### 2.2 Operations

Operations Role သည် သတ်မှတ်ထားသော Station Assignment အပေါ်မူတည်၍ လုပ်ဆောင်နိုင်သည်။

လုပ်ဆောင်နိုင်သည့် Function များ -

- Station Status Monitoring။
- Charger / Connector Status Monitoring။
- Fault Management။
- Maintenance Management။
- Station Operational Alerts။
- Station Performance Dashboard။
- Operational History။

Operations Role သည် Revenue နှင့် Financial Reports များကို မကြည့်ရှုနိုင်ရ။

### 2.3 Root Admin

Root Admin သည် Station နှင့် Operations Data အားလုံးကို ကြည့်ရှုစီမံနိုင်ရမည်။

## 3. Attendant Station Assignment APIs

Base Path:

`/api/v1/attendant`

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/stations` | Assigned Station List |
| GET | `/stations/active` | Current Active Station |
| PUT | `/stations/active` | Select Active Station |
| GET | `/stations/{station_id}/details` | Station Details |
| GET | `/stations/{station_id}/chargers` | Station Charger List |
| GET | `/stations/{station_id}/connectors` | Station Connector List |

### 3.1 Station Selection

Attendant သည် မိမိ Assigned Station များထဲမှ Active Station တစ်ခုကို ရွေးချယ်နိုင်ရမည်။

Rules:

1. Assigned Station မဟုတ်ပါက Select လုပ်ခွင့်မရှိရ။
2. Station တစ်ခုကို Select လုပ်ပြီးပါက Attendant Dashboard သည် ထို Station ကို အခြေခံပြသရမည်။
3. Station ပြောင်းလဲသည့်အခါ Access Scope ကို ပြန်စစ်ဆေးရမည်။
4. Attendant သည် Shift / Schedule Management မရှိဘဲ Assigned Station များကို အသုံးပြုနိုင်ရမည်။

### 3.2 Active Station Request

`PUT /api/v1/attendant/stations/active`

Request:

```json
{
  "station_id": "uuid"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "active_station_id": "uuid",
    "station_name": "DGCharge Station A"
  }
}
```

## 4. Charging Start Approval APIs

Base Path:

`/api/v1/attendant/charging-approvals`

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/pending` | Pending Approval List |
| GET | `/{approval_id}` | Approval Details |
| POST | `/{approval_id}/approve` | Approve Charging |
| POST | `/{approval_id}/reject` | Reject Charging |

### 4.1 Approval Workflow

```text
Driver Requests Charging
          |
          v
Payment Authorization
          |
          v
Pending Attendant Approval
          |
          v
Attendant Checks Driver
          |
          v
Attendant Checks Vehicle Plate
          |
          v
Approve / Reject
          |
          v
CSMS Remote Start
          |
          v
Charging Starts
```

### 4.2 Approval Checklist

Attendant သည် အောက်ပါအချက်များကို စစ်ဆေးရမည်။

- Driver Account Active ဖြစ်ခြင်း။
- Vehicle Plate Number ကို စစ်ဆေးခြင်း။
- Session နှင့် Vehicle Information ကိုက်ညီခြင်း။
- သတ်မှတ်ထားသော Connector ကို အသုံးပြုနိုင်ခြင်း။

NRC စစ်ဆေးရန် မလိုအပ်ပါ။

Start Code အသုံးပြုရန် မလိုအပ်ပါ။

Payment Authorization နှင့် Charging Permission ကို Backend က စစ်ဆေးထားရမည်။

### 4.3 Approve Request

`POST /api/v1/attendant/charging-approvals/{approval_id}/approve`

Request:

```json
{
  "notes": "Driver and vehicle verified"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "approval_id": "uuid",
    "status": "APPROVED",
    "charging_session_id": "uuid",
    "next_action": "REMOTE_START_REQUESTED"
  }
}
```

### 4.4 Reject Request

`POST /api/v1/attendant/charging-approvals/{approval_id}/reject`

Request:

```json
{
  "reason_code": "VEHICLE_MISMATCH",
  "notes": "Vehicle plate does not match"
}
```

Reject Reason များ -

- DRIVER_INACTIVE
- VEHICLE_MISMATCH
- CONNECTOR_UNAVAILABLE
- SUSPICIOUS_ACTIVITY
- OTHER

Reject ဖြစ်ပါက Payment Authorization ကို သတ်မှတ်ထားသော Workflow အတိုင်း Release ပြုလုပ်ရမည်။

### 4.5 Approval Rules

1. Charging Start တိုင်း Attendant Approval မဖြစ်မနေ လိုအပ်သည်။
2. Approval မရှိဘဲ Remote Start မပို့ရ။
3. Approval သည် သက်ဆိုင်ရာ Session တစ်ခုအတွက်သာ ဖြစ်ရမည်။
4. Approval ပြီးနောက် Session / Connector State ပြောင်းလဲသွားပါက Start မလုပ်မီ ပြန်စစ်ဆေးရမည်။
5. Approval Actor နှင့် Timestamp ကို Audit Log တွင် သိမ်းဆည်းရမည်။

## 5. Active Charging Session APIs

Base Path:

`/api/v1/attendant/charging-sessions`

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/active` | Active Sessions |
| GET | `/{session_id}` | Session Details |
| GET | `/{session_id}/status` | Live Session Status |
| GET | `/{session_id}/meter-readings` | Meter Reading History |
| POST | `/{session_id}/stop` | Stop Charging |
| GET | `/history` | Attendant Session History |

### 5.1 Active Session Information

Session Details တွင် -

- Session ID
- Driver Name
- Driver Phone (Authorized Display Only)
- Vehicle Plate
- Station Name
- Charger Name
- EVSE / Connector
- Charging Start Time
- Current Session Status
- Energy Consumption
- Current Power
- Current Cost Estimate
- Payment Method
- Payment Status

တို့ ပါဝင်ရမည်။

### 5.2 Stop Charging

`POST /api/v1/attendant/charging-sessions/{session_id}/stop`

Request:

```json
{
  "reason": "ATTENDANT_REQUEST",
  "notes": "Charging stopped by station attendant"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "session_id": "uuid",
    "status": "FINISHING",
    "stop_command_status": "PENDING"
  }
}
```

### 5.3 Stop Rules

- Attendant သည် မိမိ Assigned Station ၏ Session ကိုသာ Stop လုပ်နိုင်ရမည်။
- Remote Stop Command ကို CSMS မှတစ်ဆင့် ပေးပို့ရမည်။
- Stop Command Accepted ဖြစ်ခြင်းနှင့် Session Completed ဖြစ်ခြင်းကို ခွဲခြားရမည်။
- Final Meter Value ရရှိပြီးမှ Session Finalization ပြုလုပ်ရမည်။
- Final Cost နှင့် Payment Capture ကို Charging Session Workflow အတိုင်း ဆောင်ရွက်ရမည်။

## 6. Meter Reading Photo APIs

Base Path:

`/api/v1/attendant/meter-readings`

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/upload` | Upload Meter Photo |
| GET | `/{reading_id}` | Reading Details |
| GET | `/sessions/{session_id}` | Session Meter Readings |
| GET | `/sessions/{session_id}/comparison` | OCPP Comparison |

### 6.1 Meter Reading Types

- BEFORE_CHARGING
- AFTER_CHARGING

### 6.2 Upload Request

Meter Photo သည် Multipart Form Data ဖြင့် Upload လုပ်ရမည်။

Fields:

| Field | Description |
|---|---|
| session_id | Charging Session ID |
| charger_id | Charger ID |
| connector_id | Connector ID |
| reading_type | BEFORE_CHARGING / AFTER_CHARGING |
| meter_value | Meter Value |
| unit | Measurement Unit |
| photo | Meter Photo |
| notes | Optional Notes |

### 6.3 Upload Rules

1. Meter Photo ကို Before / After နှစ်ကြိမ် မှတ်တမ်းတင်ရမည်။
2. Photo သည် သက်ဆိုင်ရာ Session နှင့် ချိတ်ဆက်ထားရမည်။
3. Uploaded File Type နှင့် File Size ကို Validate လုပ်ရမည်။
4. Photo ကို Secure File Storage တွင် သိမ်းဆည်းရမည်။
5. Photo URL ကို Public Access မပေးရ။
6. Upload Actor နှင့် Timestamp ကို သိမ်းဆည်းရမည်။
7. Meter Reading ကို OCPP Meter Values နှင့် သီးခြားထိန်းသိမ်းရမည်။

### 6.4 Meter Comparison

OCPP Meter Data နှင့် Attendant Meter Reading များကို Comparison ပြုလုပ်နိုင်ရမည်။

Comparison Result:

- MATCHED
- DIFFERENCE_FOUND
- PENDING_REVIEW
- REVIEWED

Difference ရှိပါက Operations / Finance သက်ဆိုင်ရာ Review Workflow သို့ ပေးပို့နိုင်ရမည်။

## 7. Payment Collection APIs

Base Path:

`/api/v1/attendant/payment-collections`

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/pending` | Pending Collections |
| POST | `/cash` | Record Cash Collection |
| POST | `/kbzpay-qr` | Create / Display KBZPay QR |
| POST | `/mpu` | Initiate MPU POS Collection |
| GET | `/{collection_id}` | Collection Details |
| GET | `/{collection_id}/status` | Payment Status |

### 7.1 Supported Payment Methods

- CASH
- KBZPAY
- MPU

Wallet Payment များကို Driver App / Backend Payment Workflow မှ ဆောင်ရွက်ရမည်။

### 7.2 Cash Collection

`POST /api/v1/attendant/payment-collections/cash`

Request:

```json
{
  "session_id": "uuid",
  "amount": 15000,
  "currency": "MMK",
  "notes": "Cash received from driver"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "collection_id": "uuid",
    "status": "PENDING_FINANCE_REVIEW",
    "payment_method": "CASH"
  }
}
```

### 7.3 Cash Collection Rules

1. Attendant သည် Cash ရရှိသည့်အခါ Collection Record ချက်ချင်းဖန်တီးရမည်။
2. Collection သည် Finance Operator Queue သို့ ချက်ချင်းရောက်ရှိရမည်။
3. Attendant အတွက် Daily Cash Report / Daily Reconciliation မလိုအပ်ပါ။
4. Attendant မှ Collection Record ပြုလုပ်ခြင်းနှင့် Finance မှ Confirm ပြုလုပ်ခြင်းကို ခွဲခြားရမည်။
5. Cash Collection Status ကို Audit လုပ်နိုင်ရမည်။

### 7.4 KBZPay QR

KBZPay QR Collection ကို DGCharge Payment Gateway Integration မှတစ်ဆင့် ဆောင်ရွက်ရမည်။

Request:

```json
{
  "session_id": "uuid",
  "amount": 15000,
  "currency": "MMK"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "collection_id": "uuid",
    "payment_method": "KBZPAY",
    "payment_status": "PENDING",
    "qr_reference": "gateway_reference"
  }
}
```

QR Payload နှင့် Gateway Response ကို Gateway Integration အလိုက် သတ်မှတ်ရမည်။

Payment အောင်မြင်ကြောင်းကို Gateway Callback / Webhook မှ အတည်ပြုရမည်။

Attendant ၏ Manual Confirmation တစ်ခုတည်းဖြင့် Gateway Payment ကို Successful မသတ်မှတ်ရ။

### 7.5 MPU POS

MPU POS Integration ကို Merchant / Acquirer / Terminal API Capability ရရှိမှုအပေါ်မူတည်၍ ဆောင်ရွက်ရမည်။

Request:

```json
{
  "session_id": "uuid",
  "amount": 15000,
  "currency": "MMK",
  "terminal_reference": "terminal-reference"
}
```

MPU POS API သို့မဟုတ် Terminal Integration မရရှိပါက Payment ကို အလိုအလျောက် Successful မသတ်မှတ်ရ။

### 7.6 Payment Rules

- Payment Amount သည် Session Amount နှင့် ကိုက်ညီရမည်။
- Duplicate Payment မဖြစ်စေရန် Idempotency Key အသုံးပြုရမည်။
- Gateway Payment Status ကို Backend က အတည်ပြုရမည်။
- Payment Failure ဖြစ်ပါက Session Workflow ကို သတ်မှတ်ထားသော Rule အတိုင်း ကိုင်တွယ်ရမည်။
- Payment Collection နှင့် Wallet Ledger ကို သီးခြား Source of Truth အဖြစ် ထိန်းသိမ်းရမည်။

## 8. Fault Reporting APIs

Base Path:

`/api/v1/attendant/fault-reports`

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/` | Create Fault Report |
| GET | `/` | Fault Report List |
| GET | `/{fault_id}` | Fault Details |
| POST | `/{fault_id}/attachments` | Upload Fault Photo |
| GET | `/{fault_id}/history` | Fault History |

### 8.1 Fault Report Request

```json
{
  "station_id": "uuid",
  "charger_id": "uuid",
  "connector_id": "uuid",
  "fault_category": "CONNECTOR_DAMAGE",
  "severity": "HIGH",
  "description": "Connector appears damaged",
  "attachments": []
}
```

### 8.2 Fault Categories

- CHARGER_OFFLINE
- CONNECTOR_DAMAGE
- POWER_FAILURE
- COMMUNICATION_ERROR
- OVERHEATING
- DISPLAY_ERROR
- CABLE_DAMAGE
- OTHER

### 8.3 Severity

- LOW
- MEDIUM
- HIGH
- CRITICAL

### 8.4 Fault Report Rules

1. Attendant သည် Assigned Station အတွက်သာ Fault Report တင်နိုင်ရမည်။
2. Fault Report သည် Operations Dashboard တွင် ချက်ချင်းပြသရမည်။
3. Fault Severity အပေါ်မူတည်၍ Connector ကို Unavailable သတ်မှတ်ရန် Operations က ဆုံးဖြတ်နိုင်ရမည်။
4. Safety Risk ရှိပါက Authorized Operations / Admin မှ ချက်ချင်း Unavailable သတ်မှတ်နိုင်ရမည်။
5. Fault Report History ကို မဖျက်ရ။

## 9. Operations Dashboard APIs

Base Path:

`/api/v1/operations`

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/dashboard/summary` | Operations Summary |
| GET | `/dashboard/stations` | Station Overview |
| GET | `/dashboard/chargers` | Charger Overview |
| GET | `/dashboard/active-sessions` | Active Sessions |
| GET | `/dashboard/alerts` | Operational Alerts |
| GET | `/dashboard/performance` | Station Performance |

### 9.1 Dashboard Summary

အောက်ပါ Information များ ပါဝင်ရမည်။

- Total Assigned Stations
- Online Chargers
- Offline Chargers
- Available Connectors
- Unavailable Connectors
- Faulted Chargers
- Active Charging Sessions
- Pending Fault Reports
- Open Maintenance Records

Financial Revenue နှင့် Profit Data များကို Operations Dashboard တွင် မပြသရ။

### 9.2 Station Performance

Station Performance တွင် -

- Total Charging Sessions
- Completed Sessions
- Interrupted Sessions
- Failed Sessions
- Total Energy Delivered
- Charger Availability
- Connector Utilization
- Offline Duration

တို့ကို ပြသနိုင်ရမည်။

Date Range နှင့် Station Filter များ အသုံးပြုနိုင်ရမည်။

### 9.3 Scope Rules

- Root Admin: All Stations
- Operations: Authorized Station Scope
- Operator: Assigned Stations Only

Station Scope ကို Backend တွင် စစ်ဆေးရမည်။

## 10. Operational Alert APIs

Base Path:

`/api/v1/operations/alerts`

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/` | Alert List |
| GET | `/{alert_id}` | Alert Details |
| POST | `/{alert_id}/acknowledge` | Acknowledge Alert |
| POST | `/{alert_id}/resolve` | Resolve Alert |
| GET | `/{alert_id}/history` | Alert History |

### 10.1 Alert Categories

- CHARGER_OFFLINE
- CHARGER_FAULT
- CONNECTOR_UNAVAILABLE
- OCPP_CONNECTION_ERROR
- METER_READING_MISMATCH
- PAYMENT_COLLECTION_PENDING
- MAINTENANCE_REQUIRED

### 10.2 Alert Status

- OPEN
- ACKNOWLEDGED
- IN_PROGRESS
- RESOLVED
- CLOSED

### 10.3 Alert Resolution

Alert Resolve ပြုလုပ်ရာတွင် -

- Resolved By
- Resolved At
- Resolution Notes
- Resolution Action

တို့ကို မဖြစ်မနေ မှတ်တမ်းတင်ရမည်။

Alert ကို Resolve လုပ်ခြင်းသည် Underlying Charger Fault ကို အလိုအလျောက် ပြုပြင်ပြီးဖြစ်သည်ဟု မဆိုလိုပါ။

## 11. Maintenance Management APIs

Base Path:

`/api/v1/operations/maintenance`

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/` | Create Maintenance Record |
| GET | `/` | Maintenance List |
| GET | `/{maintenance_id}` | Maintenance Details |
| PATCH | `/{maintenance_id}` | Update Maintenance |
| POST | `/{maintenance_id}/start` | Start Maintenance |
| POST | `/{maintenance_id}/complete` | Complete Maintenance |
| POST | `/{maintenance_id}/attachments` | Upload Attachment |

### 11.1 Maintenance Record

Maintenance Record တွင် -

- Station ID
- Charger ID
- Connector ID (Optional)
- Maintenance Type
- Priority
- Description
- Reported At
- Started At
- Completed At
- Resolution
- External Service Provider Details
- Attachments

တို့ ပါဝင်ရမည်။

### 11.2 Maintenance Status

- OPEN
- IN_PROGRESS
- WAITING_FOR_PARTS
- COMPLETED
- CANCELLED

### 11.3 Maintenance Rules

1. Maintenance ကို Operations / Authorized Admin က စီမံခန့်ခွဲရမည်။
2. ပြင်ပ Technician / Service Provider များအတွက် သီးခြား Login Account မလိုအပ်ပါ။
3. Technician Information ကို Maintenance Record တွင် မှတ်တမ်းတင်နိုင်သည်။
4. Maintenance လုပ်နေသော Charger / Connector ကို Unavailable သတ်မှတ်ရမည်။
5. Maintenance ပြီးဆုံးပါက Status ကို စစ်ဆေးပြီးမှ Available ပြန်လုပ်ရမည်။
6. Maintenance History ကို မဖျက်ရ။

## 12. Charger Manual Status APIs

Base Path:

`/api/v1/operations/chargers`

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/{charger_id}/manual-status` | Current Manual Status |
| PUT | `/{charger_id}/manual-status` | Update Manual Status |
| GET | `/{charger_id}/manual-status-history` | Manual Status History |

### 12.1 Manual Status Values

- NORMAL
- MAINTENANCE
- FAULT
- DISABLED

### 12.2 Update Request

```json
{
  "manual_status": "MAINTENANCE",
  "reason": "Scheduled maintenance",
  "notes": "Charger unavailable until inspection completed"
}
```

### 12.3 Rules

- OCPP Status နှင့် Manual Status ကို သီးခြားထားရမည်။
- Manual Maintenance / Fault ဖြစ်ပါက Final Availability သည် Unavailable ဖြစ်ရမည်။
- Status Change တိုင်း History သိမ်းဆည်းရမည်။
- Actor နှင့် Timestamp ကို Audit ပြုလုပ်နိုင်ရမည်။

`charger_manual_status` နှင့် `charger_manual_status_history` ကို Module 02 က ပိုင်ဆိုင်ရမည်။ Module 06 တွင် Duplicate Table မဖန်တီးရ။

## 13. Operations History APIs

Base Path:

`/api/v1/operations/history`

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/fault-reports` | Fault History |
| GET | `/maintenance` | Maintenance History |
| GET | `/charger-status` | Charger Status History |
| GET | `/connector-status` | Connector Status History |
| GET | `/alerts` | Alert History |

History API များတွင် Date Range, Station, Charger နှင့် Status Filters များ အသုံးပြုနိုင်ရမည်။

## 14. File Upload Requirements

Meter Photos, Fault Photos နှင့် Maintenance Attachments များအတွက် -

- Multipart Form Data အသုံးပြုရမည်။
- MIME Type Validation လုပ်ရမည်။
- File Size Limit သတ်မှတ်ရမည်။
- File Extension ကို မယုံကြည်ဘဲ Content Type စစ်ဆေးရမည်။
- Secure Object Storage အသုံးပြုရမည်။
- Access ကို Authorized User များအတွက်သာ ခွင့်ပြုရမည်။
- File Access Event များကို Audit လုပ်နိုင်ရမည်။

File Size နှင့် Allowed MIME Types များကို System Configuration တွင် သတ်မှတ်မည်။

## 15. API Security

1. API အားလုံးတွင် Authentication မဖြစ်မနေ လိုအပ်သည်။
2. Role-Based Access Control အသုံးပြုရမည်။
3. Station Assignment Scope ကို Backend တွင် စစ်ဆေးရမည်။
4. Attendant သည် မိမိ Assigned Station ၏ Data ကိုသာ Access လုပ်နိုင်ရမည်။
5. Payment API များတွင် Idempotency Key အသုံးပြုရမည်။
6. File Upload များကို Security Validation ပြုလုပ်ရမည်။
7. Sensitive Driver Information ကို လိုအပ်သည့်အတိုင်းသာ ပြသရမည်။
8. API Request များတွင် Correlation ID ပါဝင်ရမည်။
9. Action အားလုံးကို Audit Log တွင် မှတ်တမ်းတင်ရမည်။

## 16. Authorization Matrix

| Function | Site Attendant | Operator | Operations | Root Admin |
|---|---|---|---|---|
| Select Assigned Station | Yes | No | Scope-based | Yes |
| View Station Details | Assigned | Assigned | Authorized | All |
| Charging Approval | Assigned | No | Policy-based | Yes |
| Stop Charging | Assigned | Policy-based | Authorized | Yes |
| Meter Photo Upload | Assigned | No | No | Yes |
| Cash Collection | Assigned | No | No | Yes |
| Fault Reporting | Assigned | Yes | Yes | Yes |
| View Fault Reports | Assigned | Assigned | Authorized | All |
| Manage Maintenance | No | No | Authorized | Yes |
| Update Manual Status | No | No | Authorized | Yes |
| View Operations Dashboard | No | Limited | Authorized | All |
| Resolve Alerts | No | Assigned Scope | Authorized | All |
| View Financial Reports | No | No | No | Finance/Admin Policy |

## 17. Error Codes

| Error Code | Description |
|---|---|
| ATTENDANT_STATION_NOT_ASSIGNED | Station Not Assigned |
| ATTENDANT_INVALID_ACTIVE_STATION | Invalid Active Station |
| APPROVAL_NOT_FOUND | Approval Not Found |
| APPROVAL_ALREADY_PROCESSED | Approval Already Processed |
| APPROVAL_REQUIRED | Attendant Approval Required |
| DRIVER_VERIFICATION_FAILED | Driver Verification Failed |
| VEHICLE_VERIFICATION_FAILED | Vehicle Verification Failed |
| SESSION_NOT_ACTIVE | Session Not Active |
| SESSION_STOP_FAILED | Session Stop Failed |
| METER_PHOTO_REQUIRED | Meter Photo Required |
| METER_READING_INVALID | Invalid Meter Reading |
| PAYMENT_COLLECTION_FAILED | Payment Collection Failed |
| PAYMENT_ALREADY_CONFIRMED | Payment Already Confirmed |
| FAULT_REPORT_NOT_FOUND | Fault Report Not Found |
| MAINTENANCE_NOT_FOUND | Maintenance Record Not Found |
| ALERT_ALREADY_RESOLVED | Alert Already Resolved |
| CHARGER_MANUAL_STATUS_INVALID | Invalid Manual Status |
| FILE_UPLOAD_FAILED | File Upload Failed |
| STATION_SCOPE_FORBIDDEN | Station Access Forbidden |

## 18. Audit Requirements

အောက်ပါ Action များကို Audit Log တွင် သိမ်းဆည်းရမည်။

- Active Station Selection
- Charging Approval
- Charging Rejection
- Charging Stop
- Meter Reading Upload
- Payment Collection
- Fault Report Creation
- Maintenance Creation / Update
- Manual Status Change
- Alert Acknowledge
- Alert Resolution

Audit Record တွင် -

- Actor ID
- Role
- Station ID
- Action
- Target Type
- Target ID
- Before Value (လိုအပ်ပါက)
- After Value (လိုအပ်ပါက)
- Timestamp
- IP Address
- Correlation ID

တို့ ပါဝင်ရမည်။

## 19. Implementation Requirements

- Node.js REST API Architecture အသုံးပြုရမည်။
- API Validation Layer သီးခြားထားရမည်။
- Business Logic ကို Service Layer တွင် ထိန်းသိမ်းရမည်။
- Station Scope Authorization ကို Middleware / Policy Layer တွင် ထိန်းသိမ်းရမည်။
- Payment Gateway Integration သည် Module 04 Payment Service ကို အသုံးပြုရမည်။
- OCPP Command များသည် Module 05 CSMS Service မှတစ်ဆင့် ဆောင်ရွက်ရမည်။
- Charging Session Logic သည် Module 05 ကို အသုံးပြုရမည်။
- Charger Status History သည် Module 02 ကို အသုံးပြုရမည်။
- Cash Collection သည် Module 04 Financial Workflow နှင့် ချိတ်ဆက်ရမည်။
- Notification နှင့် Operational Alert များသည် Module 07 ကို အသုံးပြုရမည်။
- Duplicate Business Logic နှင့် Duplicate Database Table များ မဖန်တီးရ။

## 20. Acceptance Criteria

- [ ] Attendant Assigned Station များကိုသာ ရွေးချယ်နိုင်ရမည်။
- [ ] Charging Start Approval မရှိဘဲ Charging မစတင်နိုင်ရ။
- [ ] Driver နှင့် Vehicle Plate Verification ပြုလုပ်နိုင်ရမည်။
- [ ] Attendant မှ Session Stop ပြုလုပ်နိုင်ရမည်။
- [ ] Before / After Meter Photo Upload ပြုလုပ်နိုင်ရမည်။
- [ ] OCPP Meter Data နှင့် Comparison ပြုလုပ်နိုင်ရမည်။
- [ ] Cash Collection သည် Finance Queue သို့ ချက်ချင်းရောက်ရှိရမည်။
- [ ] KBZPay QR Payment Status ကို Gateway မှ Verify လုပ်နိုင်ရမည်။
- [ ] MPU Integration ကို Supported Terminal ရှိမှသာ အသုံးပြုနိုင်ရမည်။
- [ ] Fault Report များ Operations Dashboard တွင် ပြသရမည်။
- [ ] Maintenance History ကို ထိန်းသိမ်းနိုင်ရမည်။
- [ ] Manual Status နှင့် OCPP Status သီးခြားဖြစ်ရမည်။
- [ ] Operations Dashboard တွင် Financial Revenue မပါဝင်ရ။
- [ ] Station Scope Authorization မှန်ကန်ရမည်။
- [ ] Audit Log များ ပြည့်စုံရမည်။

---

## 21. Document Status

**Status:** Attendant & Operations API Design Draft Completed

ဤစာတမ်းသည် API Design Specification ဖြစ်ပြီး Implementation Code မဟုတ်သေးပါ။

Payment Gateway, MPU POS နှင့် File Storage ဆိုင်ရာ Provider Configuration များကို Integration အဆင့်တွင် အတည်ပြုမည်။

**Next Document:**

`DGCharge_API_Design_10_Reports_Notifications_Configuration.md`

**Document Title:** 10. Reports, Notifications & Configuration API Specification
