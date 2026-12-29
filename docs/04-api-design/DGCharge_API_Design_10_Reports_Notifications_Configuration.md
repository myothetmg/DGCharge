
# DGCharge API Design 10 – Reports, Notifications & Configuration API Specification

**Document ID:** DGCH-API-010  
**Project:** DGCharge EV Charging Application  
**Module:** Reports, Notifications & System Configuration  
**Status:** Design Specification  
**API Base:** `/api/v1`

---

## 1. Purpose

ဤစာတမ်းသည် DGCharge အတွင်းရှိ Reports, Notifications နှင့် System Configuration API များကို သတ်မှတ်ထားသည်။

အဓိကရည်ရွယ်ချက်များ -

- Management Reports များ ထုတ်ပေးရန်။
- Financial Reports များကို သက်ဆိုင်ရာ Finance Role များသာ ကြည့်ရှုနိုင်ရန်။
- Driver Notification Center ကို စီမံခန့်ခွဲရန်။
- System Configuration များကို Centralized အဖြစ် ထိန်းသိမ်းရန်။
- English / Myanmar Language Settings ကို Support လုပ်ရန်။
- KBZPay Gateway Configuration ကို စီမံရန်။
- Security Configuration များကို စီမံရန်။
- System Health နှင့် Monitoring ကို စောင့်ကြည့်ရန်။

## 2. API Architecture

Base Path:

`/api/v1`

Modules:

```text
Reports
   |
   +-- Operational Reports
   +-- Financial Reports
   +-- Fleet Reports
   +-- Charging Reports

Notifications
   |
   +-- Driver Notification Center
   +-- Notification Preferences
   +-- Notification Templates

Configuration
   |
   +-- General Settings
   +-- Language Settings
   +-- Payment Gateway Settings
   +-- Security Settings
   +-- System Maintenance

Monitoring
   |
   +-- Application Health
   +-- Database Health
   +-- OCPP Health
   +-- Payment Gateway Health
   +-- System Logs
```

## 3. Reports API

Base Path:

`/api/v1/reports`

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/dashboard` | Main Dashboard Report |
| GET | `/charging-sessions` | Charging Session Report |
| GET | `/station-performance` | Station Performance Report |
| GET | `/charger-utilization` | Charger Utilization Report |
| GET | `/energy-consumption` | Energy Consumption Report |
| GET | `/fleet-usage` | Fleet Usage Report |
| GET | `/driver-activity` | Driver Activity Report |
| GET | `/revenue` | Revenue Report |
| GET | `/payments` | Payment Report |
| GET | `/wallet-transactions` | Wallet Transaction Report |
| GET | `/refunds` | Refund Report |
| GET | `/partner-settlements` | Partner Settlement Report |
| POST | `/exports` | Create Report Export |
| GET | `/exports/{export_id}` | Export Status |
| GET | `/exports/{export_id}/download` | Download Report |

### 3.1 Common Report Filters

Report API များတွင် လိုအပ်သလို အောက်ပါ Filter များ အသုံးပြုနိုင်ရမည်။

| Parameter | Description |
|---|---|
| date_from | Start Date |
| date_to | End Date |
| station_id | Station Filter |
| charger_id | Charger Filter |
| connector_id | Connector Filter |
| fleet_id | Fleet Filter |
| driver_id | Driver Filter |
| status | Status Filter |
| payment_method | Payment Method |
| group_by | Aggregation Group |
| page | Page Number |
| limit | Records Per Page |

Date Filter များသည် Asia/Yangon Business Timezone အတိုင်း အဓိပ္ပာယ်သတ်မှတ်ပြီး Database တွင် UTC Timestamp များဖြင့် သိမ်းဆည်းရမည်။

### 3.2 Dashboard Report

`GET /api/v1/reports/dashboard`

ပါဝင်မည့် Data များ -

- Total Charging Sessions
- Active Charging Sessions
- Completed Sessions
- Failed Sessions
- Total Energy Delivered
- Active Stations
- Online Chargers
- Offline Chargers
- Available Connectors
- Total Registered Drivers
- Total Registered Fleets

Financial Summary ကို Finance Permission ရှိသူများအတွက်သာ ပြသရမည်။

### 3.3 Charging Session Report

`GET /api/v1/reports/charging-sessions`

Fields:

- Session ID
- Driver
- Vehicle Plate
- Fleet (ရှိပါက)
- Station
- Charger
- Connector
- Started At
- Ended At
- Energy Consumed
- Total Charging Cost
- Session Status
- Payment Status

### 3.4 Station Performance Report

`GET /api/v1/reports/station-performance`

Fields:

- Station Name
- Total Sessions
- Completed Sessions
- Interrupted Sessions
- Failed Sessions
- Energy Delivered
- Connector Utilization
- Charger Availability
- Offline Duration

### 3.5 Fleet Usage Report

`GET /api/v1/reports/fleet-usage`

Fields:

- Fleet Name
- Fleet Driver
- Vehicle Plate
- Allowance Period
- Allowance Amount
- Used Amount
- Remaining Amount
- Company Contribution
- Driver Contribution
- Charging Sessions

Fleet Manager သည် မိမိ Fleet Data ကိုသာ ကြည့်ရှုနိုင်ရမည်။

### 3.6 Financial Reports

Financial Report များကို Finance Role များသာ Access လုပ်နိုင်ရမည်။

ပါဝင်မည့် Report များ -

- Gross Charging Revenue
- Gateway Fees
- Cash Collections
- Wallet Transactions
- Refund Transactions
- Fleet Wallet Transactions
- Company / Driver Payment Breakdown
- Partner Revenue Share
- Partner Settlement
- Partner Payout
- Financial Adjustments

Gross Revenue Sharing သည် Customer Charging Amount ကို အခြေခံရမည်။

Gateway Fees နှင့် Operating Expenses များကို သီးခြားဖော်ပြရမည်။

### 3.7 Report Export

Report Format များ -

- CSV
- XLSX
- PDF

Export လုပ်ရာတွင် -

- User Permission စစ်ဆေးရမည်။
- Filter Parameters ကို ထိန်းသိမ်းရမည်။
- Export Job Status မှတ်တမ်းတင်ရမည်။
- Large Report များကို Background Job ဖြင့် Generate လုပ်ရမည်။
- Download Link ကို Secure ဖြစ်စေရမည်။
- Export လုပ်သူနှင့် Download Event ကို Audit လုပ်နိုင်ရမည်။

## 4. Notification APIs

Base Path:

`/api/v1/notifications`

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/` | Notification List |
| GET | `/{notification_id}` | Notification Details |
| PATCH | `/{notification_id}/read` | Mark as Read |
| PATCH | `/read-all` | Mark All as Read |
| DELETE | `/{notification_id}` | Delete / Hide Notification |
| GET | `/unread-count` | Unread Count |
| GET | `/preferences` | Notification Preferences |
| PUT | `/preferences` | Update Preferences |

### 4.1 Notification Channels

DGCharge သည် လက်ရှိ Design အရ အောက်ပါ Channel များကို အသုံးပြုမည်။

| Channel | Driver | Operations |
|---|---|---|
| In-App Notification Center | Yes | Dashboard Alerts |
| Push Notification | No | No |
| SMS Notification | No | No |
| Email Notification | No | No |

Driver Notification များကို Driver App အတွင်း Notification Center တွင်သာ ပြသရမည်။

Operations Alert များကို Operations Dashboard တွင်သာ ပြသရမည်။

### 4.2 Notification Categories

Driver Notification Categories:

- CHARGING_SESSION
- PAYMENT
- WALLET
- RESERVATION
- FLEET_ALLOWANCE
- ACCOUNT
- SYSTEM

Operations Alert Categories:

- CHARGER_OFFLINE
- CHARGER_FAULT
- CONNECTOR_UNAVAILABLE
- OCPP_ERROR
- METER_MISMATCH
- MAINTENANCE
- OPERATIONAL_WARNING

### 4.3 Notification Structure

```json
{
  "notification_id": "uuid",
  "category": "CHARGING_SESSION",
  "title": {
    "en": "Charging Completed",
    "my": "အားသွင်းမှု ပြီးဆုံးပါပြီ"
  },
  "message": {
    "en": "Your charging session has been completed.",
    "my": "သင့်အားသွင်းမှု ပြီးဆုံးသွားပါပြီ။"
  },
  "reference_type": "charging_session",
  "reference_id": "uuid",
  "is_read": false,
  "created_at": "2026-12-23T10:00:00Z"
}
```

### 4.4 Notification Rules

1. Notification များကို English / Myanmar နှစ်ဘာသာ Support လုပ်ရမည်။
2. User Language Preference အတိုင်း ပြသရမည်။
3. Notification တွင် Deep Link ပါဝင်နိုင်ရမည်။
4. Read / Unread Status ထိန်းသိမ်းရမည်။
5. Driver Notification များကို 180 Days ထိန်းသိမ်းရမည်။
6. Retention ပြည့်ပါက Cleanup Job ဖြင့် ဖယ်ရှားနိုင်ရမည်။
7. Financial Transaction Records များကို Notification Retention နှင့် မရောထွေးရ။
8. Notification များတွင် Sensitive Payment Information မထည့်ရ။

### 4.5 Notification Preferences

Driver သည် Notification Category အလိုက် In-App Notification ကို ဖွင့် / ပိတ်နိုင်သည်။

External Push / SMS Preference မလိုအပ်ပါ။

## 5. Notification Template APIs

Base Path:

`/api/v1/admin/notification-templates`

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/` | Template List |
| GET | `/{template_id}` | Template Details |
| POST | `/` | Create Template |
| PUT | `/{template_id}` | Update Template |
| PATCH | `/{template_id}/status` | Enable / Disable |

Template တွင် -

- Template Code
- Category
- English Title
- Myanmar Title
- English Message
- Myanmar Message
- Deep Link Pattern
- Status

တို့ ပါဝင်ရမည်။

Notification Template ကို Authorized Admin သာ ပြင်ဆင်နိုင်ရမည်။

## 6. General System Configuration APIs

Base Path:

`/api/v1/admin/configurations`

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/general` | General Settings |
| PUT | `/general` | Update General Settings |
| GET | `/branding` | Branding Settings |
| PUT | `/branding` | Update Branding |
| GET | `/localization` | Localization Settings |
| PUT | `/localization` | Update Localization |
| GET | `/maintenance-mode` | Maintenance Mode Status |
| PUT | `/maintenance-mode` | Update Maintenance Mode |

### 6.1 General Settings

System General Settings -

| Setting | Default |
|---|---|
| Application Name | DGCharge |
| Default Language | English |
| Supported Languages | English, Myanmar |
| Currency | MMK |
| Timezone | Asia/Yangon |
| Encoding | UTF-8 |
| Date Format | Configurable |
| Time Format | Configurable |

### 6.2 Branding Settings

- Application Logo
- Company Name
- Company Address
- Company Contact Information
- Receipt Branding
- Report Branding

Logo နှင့် Branding Assets များကို Secure File Storage တွင် ထိန်းသိမ်းရမည်။

### 6.3 Localization

Language Support သည် -

- Web Application
- Mobile Application
- Admin Dashboard
- Attendant Interface
- Operations Interface
- Notifications
- Reports
- Receipts
- User Manuals

အားလုံးတွင် တစ်ပြေးညီ အသုံးပြုနိုင်ရမည်။

### 6.4 Maintenance Mode

Maintenance Mode ဖွင့်ထားပါက -

- Public Driver Functions များကို သတ်မှတ်ထားသော Policy အတိုင်း ကန့်သတ်ရမည်။
- Charging Session အသစ် စတင်ခြင်းကို ပိတ်နိုင်ရမည်။
- Active Charging Session များကို မထိခိုက်စေရ။
- Root Admin နှင့် Authorized Maintenance Users များ Access လုပ်နိုင်ရမည်။
- Maintenance Message ကို English / Myanmar ဖြင့် ပြသနိုင်ရမည်။

Maintenance Mode ဖွင့်ခြင်းသည် Active Session များကို အလိုအလျောက် Stop မလုပ်ရ။

## 7. Payment Gateway Configuration APIs

Base Path:

`/api/v1/admin/payment-gateways`

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/` | Gateway List |
| GET | `/{gateway_id}` | Gateway Details |
| PUT | `/{gateway_id}` | Update Gateway Config |
| POST | `/{gateway_id}/test-connection` | Test Connection |
| PATCH | `/{gateway_id}/mode` | Switch Test / Live |
| GET | `/{gateway_id}/health` | Gateway Health |

### 7.1 Supported Payment Configuration

| Payment Method | Integration |
|---|---|
| Wallet | Internal DGCharge Wallet |
| KBZPay | Payment Gateway |
| Cash | Manual Collection |
| MPU | POS Capability Dependent |

### 7.2 KBZPay Configuration

KBZPay Configuration တွင် -

- Merchant ID
- API Endpoint
- API Credentials
- Callback URL
- Webhook Configuration
- Test / Live Mode
- Connection Status

တို့ ပါဝင်ရမည်။

### 7.3 Test / Live Mode

Development နှင့် Testing အဆင့်တွင် Test Mode ကို အသုံးပြုမည်။

Real Payment စတင်သည့်အခါ Live Mode သို့ ပြောင်းလဲမည်။

Live Mode ပြောင်းလဲခြင်းသည် Authorized Admin မှသာ ပြုလုပ်နိုင်ရမည်။

Live Mode အသုံးပြုရန် Merchant Credentials နှင့် Gateway Approval လိုအပ်သည်။

Development Test Mode ကို Production Release အပြီးတွင် အသုံးမပြုတော့ရန် သတ်မှတ်ထားသည်။

### 7.4 Gateway Security

- API Credentials များကို Encrypted Storage ဖြင့် သိမ်းဆည်းရမည်။
- API Response တွင် Secret များကို Mask လုပ်ရမည်။
- Credentials များကို Audit Log ထဲ မထည့်ရ။
- Webhook Signature / Authenticity ကို Verify လုပ်ရမည်။
- Duplicate Callback များကို Idempotency ဖြင့် ကာကွယ်ရမည်။

### 7.5 MPU Capability

MPU POS Integration သည် Merchant / Acquirer / Terminal API Capability ရရှိမှုအပေါ်မူတည်သည်။

Integration အတည်ပြုခြင်းမပြုမီ MPU ကို Fully Supported ဟု မသတ်မှတ်ရ။

## 8. Security Configuration APIs

Base Path:

`/api/v1/admin/security-settings`

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/password-policy` | Password Policy |
| PUT | `/password-policy` | Update Password Policy |
| GET | `/login-policy` | Login Policy |
| PUT | `/login-policy` | Update Login Policy |
| GET | `/session-policy` | Session Policy |
| PUT | `/session-policy` | Update Session Policy |
| GET | `/trusted-device-policy` | Trusted Device Policy |
| PUT | `/trusted-device-policy` | Update Trusted Device Policy |

### 8.1 Password Policy

Default Baseline:

- Minimum 8 Characters
- Uppercase Letter
- Lowercase Letter
- Number
- Special Character
- No Forced Password Expiry

### 8.2 Login Policy

- Maximum 5 Failed Attempts
- 15 Minutes Lockout
- OTP Validity 10 Minutes
- Generic Authentication Error Messages

### 8.3 Token Policy

| Item | Baseline |
|---|---|
| Access Token | 15 Minutes |
| Refresh Token | 30 Days |
| Refresh Token Rotation | Enabled |
| Refresh Token Reuse Detection | Enabled |

### 8.4 Trusted Device Policy

Driver အတွက် Maximum Trusted Devices:

`3 Devices`

Trusted Device Management ကို User Security API နှင့် ချိတ်ဆက်ရမည်။

### 8.5 Security Rules

Security Policy ပြောင်းလဲမှုများကို -

- Root Admin Authorization
- Before / After Values
- Actor ID
- Timestamp
- Audit Record

တို့ဖြင့် မှတ်တမ်းတင်ရမည်။

Password Hashing အတွက် Argon2id ကို အသုံးပြုရမည်။

## 9. System Monitoring APIs

Base Path:

`/api/v1/admin/system`

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Overall System Health |
| GET | `/health/application` | Application Health |
| GET | `/health/database` | Database Health |
| GET | `/health/ocpp` | CSMS Health |
| GET | `/health/payment-gateway` | Gateway Health |
| GET | `/metrics` | System Metrics |
| GET | `/logs` | System Logs |
| GET | `/logs/{log_id}` | Log Details |

### 9.1 Health Monitoring

စောင့်ကြည့်ရမည့် Service များ -

- Node.js Application
- PostgreSQL 18
- PostGIS
- WebSocket / OCPP CSMS
- Payment Gateway
- File Storage
- Background Job Workers

### 9.2 Log Categories

- APPLICATION_ERROR
- API
- OCPP
- PAYMENT_GATEWAY
- AUTHENTICATION
- SECURITY
- DATABASE
- AUDIT

### 9.3 Log Security

Log များတွင် အောက်ပါ Information များ မထည့်ရ။

- Password
- Access Token
- Refresh Token
- Payment Secret
- API Secret
- Full Sensitive Payment Data

Audit Log သည် Immutable ဖြစ်ရမည်။

## 10. Log Retention and Cleanup

Log များအတွက် Retention Policy သီးခြားသတ်မှတ်ရမည်။

| Log Type | Policy |
|---|---|
| Driver Notifications | 180 Days |
| Application Logs | Configurable |
| API Logs | Configurable |
| OCPP Logs | Configurable |
| Payment Gateway Logs | Configurable |
| Authentication Logs | Configurable |
| Security Logs | Configurable |
| Audit Logs | Financial / Legal Policy အတိုင်း |

Cleanup Job များသည် Financial Records နှင့် Audit Records များကို မထိခိုက်စေရ။

## 11. Backup and Recovery Configuration

အောက်ပါအချက်များသည် အကြံပြုထားသော Initial Baseline ဖြစ်ပြီး Final Operational Approval မဟုတ်သေးပါ။

| Item | Recommended Baseline |
|---|---|
| Full Backup | Daily |
| WAL Archiving | Continuous |
| Point-in-Time Recovery | Enabled |
| Backup Encryption | Required |
| Separate Backup Storage | Required |
| Backup Retention | 35 Days |
| Restore Test | Monthly |
| RPO | 15 Minutes |
| RTO | 4 Hours |

### 11.1 Backup Rules

- Database Backup ကို Encrypted Storage တွင် သိမ်းဆည်းရမည်။
- Backup Access ကို Authorized Admin သာ ရရှိရမည်။
- Backup Success / Failure ကို Monitoring ပြုလုပ်ရမည်။
- Restore Test များကို ပုံမှန်ဆောင်ရွက်ရမည်။
- Production Database ကို စမ်းသပ်ရန်အတွက် Reset / Delete မလုပ်ရ။

## 12. Background Jobs

အောက်ပါ Background Jobs များ လိုအပ်သည်။

| Job | Purpose |
|---|---|
| Notification Cleanup | 180-Day Notification Retention |
| Report Generation | Export Reports |
| Report Cleanup | Expired Export Files |
| Log Cleanup | Log Retention |
| Backup Monitoring | Backup Status |
| Health Monitoring | Service Health |
| Metrics Aggregation | Dashboard Metrics |
| Gateway Health Check | Payment Gateway Status |

Background Jobs များတွင် Retry နှင့် Failure Logging ရှိရမည်။

## 13. Authorization Matrix

| Function | Root Admin | Operations | Finance | Fleet Manager | Driver |
|---|---|---|---|---|---|
| Dashboard Reports | All | Operational | Financial | Own Fleet | Personal |
| Charging Reports | All | Authorized | Authorized | Own Fleet | Own Sessions |
| Financial Reports | Authorized | No | Yes | Limited Own Fleet | Personal |
| Partner Settlement Reports | Authorized | No | Yes | No | No |
| Driver Notifications | Admin Policy | No | No | No | Own |
| Notification Templates | Yes | No | No | No | No |
| General Configuration | Yes | No | No | No | No |
| Payment Gateway Configuration | Yes | No | Authorized Policy | No | No |
| Security Configuration | Yes | No | No | No | No |
| System Health | Yes | Limited | Limited | No | No |
| System Logs | Authorized | Limited | Limited | No | No |

Access Scope ကို Backend တွင် စစ်ဆေးရမည်။

## 14. Error Codes

| Error Code | Description |
|---|---|
| REPORT_ACCESS_DENIED | Report Permission Denied |
| REPORT_INVALID_FILTER | Invalid Report Filter |
| REPORT_EXPORT_FAILED | Report Export Failed |
| REPORT_EXPORT_NOT_FOUND | Export Job Not Found |
| NOTIFICATION_NOT_FOUND | Notification Not Found |
| NOTIFICATION_ACCESS_DENIED | Notification Access Denied |
| TEMPLATE_NOT_FOUND | Notification Template Not Found |
| CONFIGURATION_ACCESS_DENIED | Configuration Access Denied |
| CONFIGURATION_INVALID_VALUE | Invalid Configuration Value |
| PAYMENT_GATEWAY_NOT_FOUND | Gateway Not Found |
| PAYMENT_GATEWAY_CONNECTION_FAILED | Gateway Connection Failed |
| PAYMENT_GATEWAY_CREDENTIAL_INVALID | Invalid Gateway Credentials |
| SECURITY_POLICY_INVALID | Invalid Security Policy |
| SYSTEM_HEALTH_CHECK_FAILED | Health Check Failed |
| SYSTEM_MAINTENANCE_MODE | System Under Maintenance |
| LOG_ACCESS_DENIED | Log Access Denied |

## 15. Implementation Requirements

1. Reports များသည် Source Module များမှ Data ကို ဖတ်ရှုရမည်။
2. Dashboard Metrics များကို Cached / Rebuildable Data အဖြစ်သာ သတ်မှတ်ရမည်။
3. Financial Data ၏ Source of Truth သည် Module 04 ဖြစ်ရမည်။
4. Charging Session Data ၏ Source of Truth သည် Module 05 ဖြစ်ရမည်။
5. Station / Charger Status Data သည် Module 02 မှ ရယူရမည်။
6. Fleet Data သည် Module 03 မှ ရယူရမည်။
7. Notifications သည် Centralized Notification Service ကို အသုံးပြုရမည်။
8. System Configuration များကို Centralized Configuration Service ဖြင့် ထိန်းသိမ်းရမည်။
9. Secret Configuration များကို Encrypted Storage ဖြင့် သိမ်းဆည်းရမည်။
10. Large Report Export များကို Background Job ဖြင့် ဆောင်ရွက်ရမည်။
11. System Logs များတွင် Sensitive Information မပါဝင်ရ။
12. Configuration Changes များကို Audit လုပ်နိုင်ရမည်။

## 16. Acceptance Criteria

- [ ] Charging Session Reports ရရှိရမည်။
- [ ] Station Performance Reports ရရှိရမည်။
- [ ] Fleet Usage Reports ရရှိရမည်။
- [ ] Financial Reports ကို Authorized Finance Role သာ ကြည့်နိုင်ရမည်။
- [ ] CSV / XLSX / PDF Export ပြုလုပ်နိုင်ရမည်။
- [ ] Driver Notification Center အလုပ်လုပ်ရမည်။
- [ ] English / Myanmar Notification များ ပြသနိုင်ရမည်။
- [ ] Notification Retention 180 Days ရှိရမည်။
- [ ] General Configuration ကို Centralized ထိန်းသိမ်းနိုင်ရမည်။
- [ ] KBZPay Test / Live Configuration အလုပ်လုပ်ရမည်။
- [ ] MPU Capability ကို Verify ပြုလုပ်နိုင်ရမည်။
- [ ] Security Policy များကို စီမံနိုင်ရမည်။
- [ ] System Health Monitoring ရရှိရမည်။
- [ ] Log Retention / Cleanup အလုပ်လုပ်ရမည်။
- [ ] Backup Monitoring နှင့် Recovery Policy ရှိရမည်။
- [ ] Configuration Changes များ Audit လုပ်နိုင်ရမည်။

---

## 17. Document Status

**Status:** Reports, Notifications & Configuration API Design Draft Completed

ဤစာတမ်းသည် API Design Specification ဖြစ်ပြီး Implementation Code မဟုတ်သေးပါ။

Backup RPO / RTO, Retention, Gateway Credentials နှင့် Security Policy များကို Implementation / Operations Review အဆင့်တွင် Finalize ပြုလုပ်မည်။

**Next Document:**

`DGCharge_API_Design_11_Error_Handling_Security.md`

**Document Title:** 11. API Error Handling & Security Specification
