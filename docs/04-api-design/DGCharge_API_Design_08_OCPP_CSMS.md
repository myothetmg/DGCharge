
# DGCharge API Design 08 – OCPP / CSMS API Specification

**Document ID:** DGCH-API-008  
**Project:** DGCharge EV Charging Application  
**Module:** OCPP / Central System Management System (CSMS)  
**Status:** Design Specification  
**OCPP Versions:** 1.6J and 2.0.1  
**Transport:** WebSocket Secure (WSS)  
**Base REST API:** `/api/v1`

---

## 1. Purpose

ဤစာတမ်းသည် DGCharge CSMS နှင့် EV Charging Stations များအကြား OCPP Communication ကို သတ်မှတ်သည်။

အဓိကရည်ရွယ်ချက်များမှာ -

- OCPP 1.6J နှင့် OCPP 2.0.1 ကို Support လုပ်ရန်။
- Charger များနှင့် WebSocket Connection တည်ဆောက်ရန်။
- Charger Status နှင့် Connection Status များကို စောင့်ကြည့်ရန်။
- Charging Transaction များကို DGCharge Charging Session များနှင့် ချိတ်ဆက်ရန်။
- Remote Start / Remote Stop ကို စီမံခန့်ခွဲရန်။
- Meter Values များ လက်ခံသိမ်းဆည်းရန်။
- Charger Offline / Reconnect ဖြစ်မှုများကို စောင့်ကြည့်ရန်။
- OCPP Message များကို Audit နှင့် Troubleshooting ပြုလုပ်နိုင်ရန်။

## 2. Architecture Overview

DGCharge သည် OCPP Adapter Architecture ကို အသုံးပြုမည်။

```text
EV Charging Station
        |
        | WebSocket Secure
        |
+---------------------------+
|      DGCharge CSMS        |
|                           |
|  OCPP Connection Manager  |
|           |               |
|    +------+-------+       |
|    |              |       |
| OCPP 1.6J     OCPP 2.0.1  |
| Adapter       Adapter    |
|    |              |       |
|    +------+-------+       |
|           |               |
|     Common CSMS Core      |
|           |               |
|  +--------+----------+    |
|  |        |          |    |
| Session  Status    Meter  |
| Manager  Manager   Manager|
|  |        |          |    |
|  +--------+----------+    |
|           |               |
|     PostgreSQL 18         |
+---------------------------+
```

### 2.1 Architecture Rules

1. OCPP WebSocket Communication သည် REST API နှင့် သီးခြားဖြစ်ရမည်။
2. OCPP 1.6J နှင့် 2.0.1 အတွက် Adapter သီးခြားထားရမည်။
3. Business Logic ကို Common CSMS Core တွင် ထိန်းသိမ်းရမည်။
4. OCPP Adapter များသည် Protocol-specific Message များကို Common Internal Event များအဖြစ် ပြောင်းလဲပေးရမည်။
5. REST Controller များမှ OCPP Frame များကို တိုက်ရိုက်ကိုင်တွယ်ခြင်း မပြုရ။
6. Charger တစ်ခု၏ Active WebSocket Connection ကို စနစ်တကျ ထိန်းသိမ်းရမည်။
7. OCPP Message များကို လက်ခံရရှိသည့်အချိန်နှင့် Processing Result ကို မှတ်တမ်းတင်ရမည်။

## 3. WebSocket Endpoints

### 3.1 OCPP 1.6J

```text
wss://{domain}/ocpp/1.6/{charger_identity}
```

WebSocket Subprotocol:

```text
ocpp1.6
```

### 3.2 OCPP 2.0.1

```text
wss://{domain}/ocpp/2.0.1/{charger_identity}
```

WebSocket Subprotocol:

```text
ocpp2.0.1
```

### 3.3 Connection Requirements

- HTTPS/WSS သာ အသုံးပြုရမည်။
- Charger Identity သည် DGCharge တွင် မှတ်ပုံတင်ထားသော Identity ဖြစ်ရမည်။
- OCPP Version နှင့် WebSocket Subprotocol ကို စစ်ဆေးရမည်။
- Unauthorized Charger များကို Connection ခွင့်မပြုရ။
- Duplicate Connection များ ဖြစ်ပေါ်ပါက သတ်မှတ်ထားသော Connection Policy အတိုင်း ကိုင်တွယ်ရမည်။
- Connection ပိတ်သွားပါက Disconnect Event မှတ်တမ်းတင်ရမည်။

## 4. Charger Registration and Identity

### 4.1 Charger Identity

Charger Identity သည် CSMS နှင့် Charger အကြား အဓိက Identification ဖြစ်သည်။

လိုအပ်သော Information များ -

| Field | Description |
|---|---|
| charger_id | DGCharge Charger ID |
| charger_identity | OCPP Identity |
| station_id | သက်ဆိုင်ရာ Station |
| ocpp_version | 1.6J / 2.0.1 |
| vendor | Charger Vendor |
| model | Charger Model |
| serial_number | Hardware Serial Number |
| firmware_version | Firmware Version |
| connection_status | Connected / Disconnected |
| last_connected_at | နောက်ဆုံး Connection |
| last_seen_at | နောက်ဆုံး Message ရရှိချိန် |

### 4.2 Registration Rules

1. Charger ကို Root Admin သို့မဟုတ် Authorized Operations က Register လုပ်ရမည်။
2. Charger Identity သည် System အတွင်း Unique ဖြစ်ရမည်။
3. Charger သည် မှတ်ပုံတင်ထားသော Station နှင့် ချိတ်ဆက်ထားရမည်။
4. OCPP Version သည် Register လုပ်ထားသော Version နှင့် ကိုက်ညီရမည်။
5. Vendor / Model / Serial Number များကို ရရှိနိုင်သည့်အခါ သိမ်းဆည်းရမည်။

### 4.3 Data Ownership

Physical Charger အတွက် Identity နှင့် Protocol Version များကို `chargers` Record တွင် ရှိပြီးသားဖြစ်ပါက ထပ်မံ Duplicate မလုပ်ရ။

CSMS Runtime Connection Information သီးခြားလိုအပ်ပါက `ocpp_chargers` ကို အသုံးပြုနိုင်သည်။

```text
chargers
   |
   | 1:1
   |
ocpp_chargers
```

`ocpp_chargers` သည် Runtime Registration / Connection Profile အတွက်သာ ဖြစ်ရမည်။

## 5. Connection Lifecycle

### 5.1 Connection States

| State | Description |
|---|---|
| DISCONNECTED | Charger Connection မရှိ |
| CONNECTING | Connection တည်ဆောက်နေ |
| CONNECTED | WebSocket Connection အောင်မြင် |
| BOOT_PENDING | BootNotification စောင့်ဆိုင်းနေ |
| AVAILABLE | Charger အသုံးပြုနိုင် |
| UNAVAILABLE | Charger အသုံးမပြုနိုင် |
| FAULTED | Charger Fault ဖြစ်နေ |

Connection State နှင့် OCPP Operational Status သည် သီးခြားဖြစ်သည်။

### 5.2 Connection Events

CSMS သည် အောက်ပါ Event များကို မှတ်တမ်းတင်ရမည်။

- Charger Connected
- Charger Disconnected
- Boot Notification Received
- Heartbeat Received
- Connection Timeout
- Authentication Failed
- Charger Reconnected
- Protocol Error

### 5.3 Heartbeat

Heartbeat ကို Charger မှ ပေးပို့သော Interval အတိုင်း လက်ခံရမည်။

CSMS သည် Heartbeat Response တွင် လက်ရှိ Server Time ကို ပြန်ပေးရမည်။

Heartbeat မရရှိတော့ပါက Charger ကို Offline အဖြစ် သတ်မှတ်ရန် Configurable Timeout အသုံးပြုနိုင်သည်။

Timeout Value ကို Implementation အဆင့်တွင် သတ်မှတ်မည်။

## 6. OCPP 1.6J Message Specification

DGCharge သည် အောက်ပါ OCPP 1.6J Messages များကို Support လုပ်ရမည်။

| Message | Direction | Purpose |
|---|---|---|
| BootNotification | Charger → CSMS | Charger Registration / Boot |
| Heartbeat | Charger → CSMS | Connection Monitoring |
| Authorize | Charger → CSMS | Token Authorization |
| StatusNotification | Charger → CSMS | Connector Status |
| StartTransaction | Charger → CSMS | Charging Start |
| StopTransaction | Charger → CSMS | Charging Stop |
| MeterValues | Charger → CSMS | Meter Data |
| RemoteStartTransaction | CSMS → Charger | Remote Start |
| RemoteStopTransaction | CSMS → Charger | Remote Stop |

### 6.1 BootNotification

Charger စတင်ချိတ်ဆက်သောအခါ BootNotification ပေးပို့ရမည်။

CSMS သည် -

- Charger Identity ကို စစ်ဆေးရမည်။
- Vendor နှင့် Model ကို သိမ်းဆည်းရမည်။
- Firmware Version ကို သိမ်းဆည်းရမည်။
- Registration Status ကို စစ်ဆေးရမည်။
- Accepted / Pending / Rejected ပြန်ပေးရမည်။

### 6.2 Heartbeat

Charger မှ ပေးပို့သော Heartbeat ကို လက်ခံပြီး Server Current Time ပြန်ပေးရမည်။

### 6.3 Authorize

Charging Token ကို DGCharge Authorization Service နှင့် စစ်ဆေးရမည်။

Authorization သည် -

- Valid Driver / Token
- Active Account
- Charging Permission
- Applicable Vehicle / Fleet Rules

တို့နှင့် သက်ဆိုင်သော DGCharge Business Rules များကို လိုအပ်သလို စစ်ဆေးရမည်။

Attendant Approval နှင့် Payment Authorization ကို OCPP Token Authorization တစ်ခုတည်းနှင့် အစားထိုး၍ မရပါ။

### 6.4 StatusNotification

Connector Status ပြောင်းလဲမှုတိုင်းကို လက်ခံရမည်။

အဓိက Status များ -

- Available
- Preparing
- Charging
- SuspendedEVSE
- SuspendedEV
- Finishing
- Reserved
- Unavailable
- Faulted

Status များကို DGCharge Internal Status များအဖြစ် Mapping ပြုလုပ်ရမည်။

### 6.5 StartTransaction

Charger မှ Charging စတင်ကြောင်း Message ပေးပို့သောအခါ -

- Connector ကို စစ်ဆေးရမည်။
- သက်ဆိုင်ရာ Pending Session ကို ရှာဖွေရမည်။
- Transaction ID ကို မှတ်တမ်းတင်ရမည်။
- Meter Start Value ကို သိမ်းဆည်းရမည်။
- Transaction Timestamp ကို သိမ်းဆည်းရမည်။
- DGCharge Charging Session နှင့် ချိတ်ဆက်ရမည်။

### 6.6 StopTransaction

Charging ရပ်တန့်သောအခါ -

- Transaction ID ကို စစ်ဆေးရမည်။
- Meter Stop Value ကို သိမ်းဆည်းရမည်။
- Stop Reason ကို သိမ်းဆည်းရမည်။
- Session Finalization ကို ဆောင်ရွက်ရမည်။
- Final Cost Calculation အတွက် Meter Data ပေးပို့ရမည်။

### 6.7 MeterValues

Charger မှ Meter Values များကို လက်ခံရမည်။

အသုံးပြုမည့် Measurement များ -

- Energy.Active.Import.Register
- Energy.Active.Import.Interval
- Power.Active.Import
- Current.Import
- Voltage
- SoC (ရရှိနိုင်ပါက)

Charger မှ ပေးပို့သော Raw Value နှင့် Unit များကို မပြောင်းလဲဘဲ ထိန်းသိမ်းရမည်။

## 7. OCPP 2.0.1 Message Specification

DGCharge သည် အောက်ပါ OCPP 2.0.1 Messages များကို Support လုပ်ရမည်။

| Message | Direction | Purpose |
|---|---|---|
| BootNotification | Charger → CSMS | Charger Boot |
| Heartbeat | Charger → CSMS | Connection Monitoring |
| Authorize | Charger → CSMS | Token Authorization |
| StatusNotification | Charger → CSMS | EVSE / Connector Status |
| TransactionEvent | Charger → CSMS | Transaction Lifecycle |
| MeterValues | Charger → CSMS | Meter Data |
| RequestStartTransaction | CSMS → Charger | Remote Start |
| RequestStopTransaction | CSMS → Charger | Remote Stop |
| NotifyEvent | Charger → CSMS | Device Events |
| GetVariables | CSMS → Charger | Device Model Read |
| SetVariables | CSMS → Charger | Device Model Update |
| GetBaseReport | CSMS → Charger | Device Model Reporting |
| SecurityEventNotification | Charger → CSMS | Security Event |

### 7.1 BootNotification

Charger Boot လုပ်သည့်အခါ Device Information များ လက်ခံရမည်။

- Vendor Name
- Model
- Serial Number
- Firmware Version
- Modem Information (ရရှိနိုင်ပါက)

### 7.2 TransactionEvent

OCPP 2.0.1 တွင် Transaction Lifecycle ကို TransactionEvent ဖြင့် ကိုင်တွယ်ရမည်။

အဓိက Event Type များ -

- Started
- Updated
- Ended

DGCharge သည် Transaction ID ကို OCPP 2.0.1 Native Format အတိုင်း သိမ်းဆည်းရမည်။

OCPP 1.6J ၏ Integer Transaction ID နှင့် မတူညီသောကြောင့် Common Internal Transaction Reference ကို သီးခြားအသုံးပြုရမည်။

### 7.3 EVSE and Connector Mapping

OCPP 2.0.1 တွင် EVSE နှင့် Connector Hierarchy ကို အသုံးပြုရမည်။

```text
Station
   |
   +-- Charger
          |
          +-- EVSE 1
          |     |
          |     +-- Connector 1
          |     +-- Connector 2
          |
          +-- EVSE 2
                |
                +-- Connector 1
```

OCPP 1.6J နှင့် 2.0.1 တို့၏ Connector Identification ကို DGCharge Physical Charger Structure နှင့် Mapping ပြုလုပ်ရမည်။

### 7.4 Device Model

OCPP 2.0.1 Device Model နှင့် Variable Operations ကို Support လုပ်ရမည်။

- GetVariables
- SetVariables
- GetBaseReport
- NotifyReport

အသုံးပြုနိုင်သော Variable များကို Charger Capability အပေါ်မူတည်၍ စစ်ဆေးရမည်။

### 7.5 Security Events

SecurityEventNotification ကို လက်ခံသိမ်းဆည်းရမည်။

Security Event များကို Operations / Security Monitoring တွင် ပြသနိုင်ရမည်။

## 8. OCPP Message Processing

### 8.1 Message Envelope

OCPP 1.6J နှင့် 2.0.1 တို့သည် JSON WebSocket Message Format ကို အသုံးပြုသည်။

အဓိက Message Types -

| Type | Meaning |
|---|---|
| CALL | Request |
| CALLRESULT | Successful Response |
| CALLERROR | Error Response |

### 8.2 Message Correlation

Request တစ်ခုစီတွင် Unique Message ID ရှိရမည်။

CSMS သည် -

- Message ID
- Charger Identity
- Action Name
- Request Timestamp
- Response Timestamp
- Processing Status
- Error Code

တို့ကို မှတ်တမ်းတင်ရမည်။

### 8.3 Timeout and Duplicate Handling

- Pending Request များအတွက် Timeout သတ်မှတ်ရမည်။
- Timeout ဖြစ်သော Request များကို Command Result အဖြစ် မှတ်တမ်းတင်ရမည်။
- Duplicate Message များကြောင့် Session နှစ်ခု မဖြစ်ပေါ်စေရ။
- Message ID နှင့် Transaction Reference များကို အသုံးပြု၍ Correlation ပြုလုပ်ရမည်။
- Retry ပြုလုပ်မည့် Command များအတွက် Idempotency Rules သတ်မှတ်ရမည်။

Timeout နှင့် Retry Interval များကို Configuration ဖြင့် ထိန်းချုပ်နိုင်ရမည်။ တိကျသော Value များကို Implementation နှင့် Hardware Compatibility Testing အဆင့်တွင် သတ်မှတ်မည်။

## 9. Authorization Mapping

### 9.1 Token Mapping

OCPP Authorization Token များကို DGCharge Driver / Vehicle / Authorization Records များနှင့် Mapping ပြုလုပ်ရမည်။

```text
OCPP IdToken / IdTag
          |
          v
DGCharge Authorization Service
          |
          v
Driver Account
          |
          v
Charging Permission
```

### 9.2 Authorization Rules

- Inactive Driver ကို ခွင့်မပြုရ။
- Unauthorized Token ကို ခွင့်မပြုရ။
- Fleet Driver ဖြစ်ပါက Fleet Rules ကို စစ်ဆေးရမည်။
- Payment Authorization မအောင်မြင်ပါက Charging Start ခွင့်မပြုရ။
- Attendant Approval မရရှိပါက Charging Start ခွင့်မပြုရ။

### 9.3 RFID / Token

RFID သို့မဟုတ် OCPP Token ကို အသုံးပြုမည်ဆိုပါက DGCharge Driver Account နှင့် Mapping လုပ်ထားရမည်။

NRC ကို Charging Authorization အတွက် မသုံးပါ။

Start Code ကိုလည်း မသုံးပါ။

## 10. Charging Session Integration

OCPP Transaction များကို DGCharge `charging_sessions` နှင့် ချိတ်ဆက်ရမည်။

### 10.1 OCPP 1.6J Mapping

| OCPP Event | DGCharge Action |
|---|---|
| RemoteStartTransaction Accepted | Session Starting |
| StartTransaction | Session Charging |
| MeterValues | Session Meter Update |
| RemoteStopTransaction Accepted | Stop Command Pending |
| StopTransaction | Session Finalization |

### 10.2 OCPP 2.0.1 Mapping

| OCPP Event | DGCharge Action |
|---|---|
| RequestStartTransaction Accepted | Session Starting |
| TransactionEvent Started | Session Charging |
| TransactionEvent Updated | Session Meter / State Update |
| RequestStopTransaction Accepted | Stop Command Pending |
| TransactionEvent Ended | Session Finalization |

### 10.3 Session Integrity Rules

1. Physical Connector တစ်ခုတွင် Active Charging Session တစ်ခုသာ ရှိရမည်။
2. Charger တစ်ခုတွင် Connector များစွာရှိပါက Connector တစ်ခုစီအလိုက် Session တစ်ခုစီ ရှိနိုင်သည်။
3. Charger Capacity ကို ကျော်လွန်သော Session များကို ခွင့်မပြုရ။
4. OCPP Transaction နှင့် DGCharge Session Mapping သည် Unique ဖြစ်ရမည်။
5. Charger Reconnect ဖြစ်ပါက လက်ရှိ Transaction State ကို ပြန်လည်စစ်ဆေးရမည်။

## 11. Meter Values Management

### 11.1 Meter Data

OCPP Meter Values နှင့် Attendant Meter Reading များကို သီးခြားသိမ်းဆည်းရမည်။

```text
OCPP Meter Values
        |
        v
charging_meter_readings

Attendant Meter Photos
        |
        v
attendant_meter_readings

        |
        v
charging_meter_reconciliations
```

### 11.2 Data Requirements

- Charger ID
- EVSE ID (OCPP 2.0.1)
- Connector ID
- Charging Session ID
- Transaction ID
- Meter Value
- Unit
- Measurand
- Timestamp
- Raw Payload Reference

### 11.3 Reconciliation

OCPP Meter Reading နှင့် Attendant Meter Reading တို့ကို နှိုင်းယှဉ်နိုင်ရမည်။

- Initial Meter Reading
- Final Meter Reading
- OCPP Energy Consumption
- Attendant Energy Consumption
- Difference
- Reconciliation Status
- Reviewed By
- Review Notes

Meter Difference ရှိပါက Finance / Operations Review ပြုလုပ်နိုင်ရမည်။

Raw Meter Values များကို Audit အတွက် ထိန်းသိမ်းရမည်။

## 12. Charger Status Mapping

### 12.1 OCPP Status

OCPP Status ကို DGCharge Internal Status အဖြစ် Mapping ပြုလုပ်ရမည်။

| OCPP Status | DGCharge Status |
|---|---|
| Available | AVAILABLE |
| Preparing | PREPARING |
| Charging | CHARGING |
| SuspendedEV | SUSPENDED |
| SuspendedEVSE | SUSPENDED |
| Finishing | FINISHING |
| Reserved | RESERVED |
| Unavailable | UNAVAILABLE |
| Faulted | FAULTED |

### 12.2 Manual Status Override

OCPP Status နှင့် Manual Status ကို သီးခြားထိန်းသိမ်းရမည်။

ဥပမာ -

```text
OCPP Status: Available
Manual Status: Maintenance
Final Availability: Unavailable
```

Manual Maintenance သို့မဟုတ် Manual Fault ဖြစ်နေပါက OCPP Available ဖြစ်နေသော်လည်း Driver App တွင် အသုံးပြု၍မရကြောင်း ပြသရမည်။

### 12.3 Status History

Status Change တိုင်းကို History အဖြစ် မှတ်တမ်းတင်ရမည်။

- Previous Status
- New Status
- Source (OCPP / Manual)
- Changed At
- Reason
- Actor (ရှိပါက)

Status History Table များကို Module 02 က ပိုင်ဆိုင်ရမည်။ Module 05 / CSMS သည် Duplicate Table မဖန်တီးရ။

## 13. Remote Commands

### 13.1 Remote Start

DGCharge Charging Session Start Workflow မှတစ်ဆင့်သာ Remote Start Command ပေးပို့ရမည်။

OCPP Mapping -

| Protocol | Command |
|---|---|
| OCPP 1.6J | RemoteStartTransaction |
| OCPP 2.0.1 | RequestStartTransaction |

Remote Start မပြုလုပ်မီ -

- Driver Account Active ဖြစ်ရမည်။
- Vehicle / Connector Valid ဖြစ်ရမည်။
- Attendant Approval ရရှိရမည်။
- Payment Authorization အောင်မြင်ရမည်။
- Connector Availability ရှိရမည်။
- Active Session Conflict မရှိရ။

### 13.2 Remote Stop

OCPP Mapping -

| Protocol | Command |
|---|---|
| OCPP 1.6J | RemoteStopTransaction |
| OCPP 2.0.1 | RequestStopTransaction |

Remote Stop ကို Driver App သို့မဟုတ် Authorized Attendant မှ စတင်နိုင်သည်။

### 13.3 Command Status

Remote Command များတွင် အောက်ပါ Status များ ရှိရမည်။

- PENDING
- SENT
- ACCEPTED
- REJECTED
- TIMEOUT
- FAILED
- COMPLETED

Command Accepted ဖြစ်ခြင်းသည် Charging အမှန်တကယ် စတင်သွားပြီဟု မဆိုလိုပါ။

Charging အမှန်တကယ် စတင်မှုကို သက်ဆိုင်ရာ Transaction Event ဖြင့် အတည်ပြုရမည်။

### 13.4 Command History

Command တစ်ခုစီအတွက် -

- Charger ID
- Connector / EVSE ID
- Session ID
- Command Type
- Requested By
- Requested At
- OCPP Message ID
- Command Result
- Response Payload
- Completed At

တို့ကို မှတ်တမ်းတင်ရမည်။

## 14. Charger Offline and Reconnection

### 14.1 Offline Handling

Charger Offline ဖြစ်ပါက -

1. Connection Status ကို DISCONNECTED သတ်မှတ်ရမည်။
2. Last Seen Time ကို ထိန်းသိမ်းရမည်။
3. Operations Dashboard တွင် Alert ပြသရမည်။
4. Driver App တွင် Charger ကို Offline ဟုပြသရမည်။
5. Offline Connector အတွက် Session အသစ် စတင်ခွင့်မပြုရ။
6. Offline / Reconnect Event များကို မှတ်တမ်းတင်ရမည်။

### 14.2 Reconnection

Charger ပြန်လည်ချိတ်ဆက်လာပါက -

- Connection Authentication ပြန်စစ်ဆေးရမည်။
- BootNotification / Heartbeat ကို လက်ခံရမည်။
- Charger Status ပြန်လည်ရယူရမည်။
- Active Transaction ရှိ/မရှိ စစ်ဆေးရမည်။
- Session State ကို Reconcile ပြုလုပ်ရမည်။
- Operations Alert ကို Update ပြုလုပ်ရမည်။

Charger Reconnect ဖြစ်ခြင်းကြောင့် Session အသစ် အလိုအလျောက် မစတင်ရ။

## 15. Security Requirements

### 15.1 Transport Security

- WebSocket Secure (WSS) အသုံးပြုရမည်။
- TLS Configuration ကို လုံခြုံသော Version များဖြင့် ထိန်းသိမ်းရမည်။
- Certificate Validation ကို ဆောင်ရွက်ရမည်။

### 15.2 Charger Authentication

အသုံးပြုနိုင်သော Authentication နည်းလမ်းများ -

- Per-Charger Username / Password
- Client Certificate Authentication (Hardware Support ရှိပါက)
- Approved Charger Identity
- Credential Rotation

Charger တစ်ခုချင်းစီအတွက် Credential သီးခြားထားရမည်။

### 15.3 Security Rules

- Credentials များကို Encrypted Storage ဖြင့် ထိန်းသိမ်းရမည်။
- Logs များတွင် Password / Secret များ မထည့်ရ။
- Unauthorized Connection များကို Reject လုပ်ရမည်။
- Message Payload များကို Schema Validation ပြုလုပ်ရမည်။
- Invalid Message များကို Security Log တွင် မှတ်တမ်းတင်ရမည်။
- IP Restriction သည် လိုအပ်ပါက Optional Configuration အဖြစ် အသုံးပြုနိုင်သည်။

## 16. OCPP Logs and Monitoring

CSMS သည် အောက်ပါ Logs များကို ထိန်းသိမ်းရမည်။

| Log Type | Purpose |
|---|---|
| Connection Log | Connect / Disconnect |
| OCPP Message Log | Request / Response |
| Command Log | Remote Command History |
| Transaction Log | Charging Transaction Events |
| Meter Log | Meter Values |
| Security Log | Authentication / Security Events |
| Error Log | Protocol / Processing Errors |

### 16.1 Monitoring Metrics

- Connected Charger Count
- Disconnected Charger Count
- Active OCPP Connections
- Message Success / Failure Rate
- Average Message Processing Time
- Heartbeat Timeout Count
- Remote Command Success Rate
- OCPP Protocol Error Count
- Active Transaction Count

Sensitive Credentials နှင့် Payment Data များကို OCPP Logs ထဲတွင် မထည့်ရ။

## 17. OCPP Simulator and Testing

### 17.1 Development / Testing

Development နှင့် Testing အဆင့်တွင် OCPP Simulator ကို အသုံးပြုမည်။

Simulator Vendor / Tool ကို ယခုအချိန်တွင် မရွေးချယ်ရသေးပါ။

### 17.2 Test Scenarios

- Charger Boot Notification
- Charger Authentication
- Heartbeat
- Connector Status Update
- Remote Start
- Remote Stop
- Transaction Start
- Transaction Update
- Transaction End
- Meter Values
- Charger Disconnect
- Charger Reconnect
- Duplicate Message
- Invalid Message
- Timeout
- Command Rejection
- Multiple Connector Charging
- OCPP 1.6J Compatibility
- OCPP 2.0.1 Compatibility

### 17.3 Real Charger Integration

Real Charger များကို Hardware နှင့် Production Integration အဆင်သင့်ဖြစ်သည့်အခါ ချိတ်ဆက်မည်။

Simulator နှင့် Real Charger နှစ်မျိုးလုံးသည် Common CSMS Core ကို အသုံးပြုရမည်။

## 18. Error Handling

| Error Code | Description |
|---|---|
| OCPP_CONNECTION_FAILED | WebSocket Connection Failed |
| OCPP_AUTH_FAILED | Charger Authentication Failed |
| OCPP_UNKNOWN_CHARGER | Charger Identity Not Registered |
| OCPP_VERSION_MISMATCH | Protocol Version Mismatch |
| OCPP_INVALID_MESSAGE | Invalid OCPP Message |
| OCPP_MESSAGE_TIMEOUT | Message Timeout |
| OCPP_COMMAND_REJECTED | Remote Command Rejected |
| OCPP_TRANSACTION_NOT_FOUND | Transaction Not Found |
| OCPP_CONNECTOR_UNAVAILABLE | Connector Not Available |
| OCPP_DUPLICATE_TRANSACTION | Duplicate Transaction |
| OCPP_METER_DATA_INVALID | Invalid Meter Data |
| OCPP_SESSION_MAPPING_FAILED | Session Mapping Failed |

Error ဖြစ်ပေါ်ပါက Error Context နှင့် Correlation ID ကို မှတ်တမ်းတင်ရမည်။

## 19. Authorization Matrix

| Action | CSMS | Root Admin | Operations | Operator |
|---|---|---|---|---|
| Receive OCPP Message | Yes | No | No | No |
| Manage Charger Registration | System | Yes | Authorized | No |
| View OCPP Status | Yes | Yes | Yes | Assigned Stations |
| View OCPP Logs | Yes | Yes | Authorized | Restricted |
| Send Remote Start | Workflow | Authorized | Workflow | No |
| Send Remote Stop | Workflow | Authorized | Authorized | Policy-based |
| View Connection History | Yes | Yes | Yes | Assigned Stations |
| Change OCPP Configuration | System | Yes | Authorized | No |

OCPP Remote Start / Stop သည် API ကို တိုက်ရိုက်ခေါ်၍ Business Rules များကို ကျော်လွှားနိုင်သည့် Function မဖြစ်ရ။

## 20. REST Management Endpoints

OCPP Communication သည် WebSocket ဖြစ်သော်လည်း CSMS Monitoring နှင့် Management အတွက် REST API များ အသုံးပြုနိုင်သည်။

Base Path:

`/api/v1/ocpp`

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/chargers` | OCPP Charger List |
| GET | `/chargers/{id}` | Charger Connection Details |
| GET | `/chargers/{id}/connection-history` | Connection History |
| GET | `/chargers/{id}/messages` | OCPP Message Logs |
| GET | `/chargers/{id}/commands` | Command History |
| GET | `/commands/{id}` | Command Details |
| POST | `/chargers/{id}/reconnect` | Request Reconnection (if supported) |
| GET | `/monitoring/summary` | CSMS Monitoring Summary |
| GET | `/errors` | OCPP Error Logs |

`reconnect` Endpoint သည် Charger Hardware ကို အမှန်တကယ် Restart လုပ်နိုင်သည်ဟု မဆိုလိုပါ။ Connection Management အတွက်သာ အသုံးပြုနိုင်ပြီး Hardware Support မရှိပါက မရရှိနိုင်သော Function ဖြစ်ရမည်။

## 21. Background Processing

CSMS တွင် အောက်ပါ Background Jobs များ လိုအပ်သည်။

- Connection Health Monitoring
- Heartbeat Timeout Detection
- Offline Charger Detection
- Pending Command Timeout
- OCPP Message Processing Retry (Safe Cases Only)
- Transaction Reconciliation
- Meter Data Processing
- OCPP Log Retention
- Monitoring Metrics Aggregation

Financial Processing နှင့် Charging Session Finalization သည် Idempotent ဖြစ်ရမည်။

## 22. Implementation Requirements

Implementation ပြုလုပ်ရာတွင် -

1. Node.js WebSocket Server အသုံးပြုရမည်။
2. OCPP 1.6J နှင့် 2.0.1 Adapter သီးခြားထားရမည်။
3. Common CSMS Core ကို Protocol-independent ဖြစ်အောင် တည်ဆောက်ရမည်။
4. PostgreSQL 18 ကို Persistent Data Storage အဖြစ် အသုံးပြုရမည်။
5. Raw OCPP Message များကို Audit လုပ်နိုင်ရမည်။
6. Message Processing သည် Duplicate-safe ဖြစ်ရမည်။
7. Charging Session နှင့် OCPP Transaction Mapping သည် Consistent ဖြစ်ရမည်။
8. Connection Recovery ကို စနစ်တကျ ကိုင်တွယ်ရမည်။
9. OCPP Simulator ဖြင့် Automated Integration Testing ပြုလုပ်ရမည်။
10. Real Charger များနှင့် Integration မလုပ်မီ Compatibility Testing ပြုလုပ်ရမည်။

## 23. Configuration Items To Finalize

အောက်ပါ Value များသည် ယခုစာတမ်းတွင် Final Approval မရသေးသော Configuration များဖြစ်သည်။

| Configuration | Status |
|---|---|
| Heartbeat Timeout | To be finalized |
| OCPP Message Timeout | To be finalized |
| Remote Command Timeout | To be finalized |
| Retry Policy | To be finalized |
| Maximum WebSocket Connections | Capacity Testing အပြီး သတ်မှတ်ရန် |
| OCPP Log Retention | To be finalized |
| Charger Credential Rotation Policy | To be finalized |
| OCPP Simulator Selection | Not selected |
| Real Charger Vendor Compatibility | Hardware ရရှိပြီးမှ စစ်ဆေးရန် |

## 24. Acceptance Criteria

ဤ API Design ကို Implementation အတွက် အဆင်သင့်ဟု သတ်မှတ်ရန် -

- [ ] OCPP 1.6J Connection အောင်မြင်ရမည်။
- [ ] OCPP 2.0.1 Connection အောင်မြင်ရမည်။
- [ ] Charger Authentication အလုပ်လုပ်ရမည်။
- [ ] BootNotification / Heartbeat အလုပ်လုပ်ရမည်။
- [ ] Connector Status Update အလုပ်လုပ်ရမည်။
- [ ] Remote Start / Stop အလုပ်လုပ်ရမည်။
- [ ] Charging Transaction များ Session နှင့် Mapping မှန်ကန်ရမည်။
- [ ] Meter Values များ မှန်ကန်စွာ သိမ်းဆည်းရမည်။
- [ ] Attendant Meter Readings နှင့် Reconciliation ပြုလုပ်နိုင်ရမည်။
- [ ] Offline / Reconnection Handling အလုပ်လုပ်ရမည်။
- [ ] Duplicate Transaction မဖြစ်ပေါ်ရ။
- [ ] Manual Maintenance / Fault Status ကို လေးစားရမည်။
- [ ] Security Logs နှင့် OCPP Audit Logs ရရှိရမည်။
- [ ] Multi-Connector Charging ကို Support လုပ်ရမည်။

---

## 25. Document Status

**Status:** OCPP / CSMS API Design Draft Completed

ဤစာတမ်းသည် API Design Specification ဖြစ်ပြီး Implementation Code မဟုတ်သေးပါ။

OCPP Timeout, Retry Policy, Simulator Selection နှင့် Hardware Compatibility တို့ကို Implementation / Testing အဆင့်တွင် အတည်ပြုမည်။

**Next Document:**

`DGCharge_API_Design_09_Attendant_Operations.md`

**Document Title:** 09. Attendant & Operations API Specification
