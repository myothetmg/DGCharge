
# DGCharge – API Design
## 06. Wallet & Payment API Specification

**Document ID:** DGCH-API-06  
**Project:** DGCharge EV Charging Application  
**Version:** 1.0  
**Status:** Design Baseline  
**Date:** 2026-12-23

---

## 1. Purpose

This document defines the APIs and business rules for DGCharge Wallet Management and Financial Processing.

The module covers:

- Individual Driver Wallet
- Fleet Company Wallet
- Wallet Top-up
- Wallet Balance
- Wallet Transaction Ledger
- Payment Gateway Integration
- KBZPay Integration
- MPU Integration
- Cash Collection
- Charging Pre-authorization
- Payment Capture
- Payment Release
- Company Pays
- Driver Pays
- Split Payment
- Emergency Self-Payment
- Refund Processing
- Financial Reconciliation
- Partner Revenue Share Integration
- Financial Audit Trail

All monetary values use MMK.

## 2. Architecture

```text
             Driver / Fleet Manager
                       |
                       v
                  API Gateway
                       |
                       v
               Payment Service
                       |
          +------------+-------------+
          |            |             |
          v            v             v
      Wallet       Gateway        Cash / POS
      Service      Adapters       Collection
          |            |             |
          +------------+-------------+
                       |
                       v
                Financial Ledger
                       |
          +------------+-------------+
          |                          |
          v                          v
   Charging Session             Finance Module
       Service                  / Settlement
```

### 2.1 Financial Source of Truth

The Wallet Ledger is the authoritative source for wallet financial transactions.

The displayed wallet balance must be consistent with the posted ledger entries and the wallet's controlled balance record.

Payment status, wallet balance, payment allocation, and refund records must be updated through controlled financial transactions.

### 2.2 Financial Integrity Requirements

1. No negative available wallet balance.
2. Every posted financial transaction must have an auditable reference.
3. Financial operations must be atomic.
4. Duplicate payment requests must be prevented through idempotency.
5. Gateway callbacks must be authenticated and verified.
6. Refund totals must not exceed the original captured payment.
7. Wallet balance changes must not bypass the ledger.
8. Financial records must not be hard-deleted.
9. Failed transactions must not be treated as successful payments.
10. Financial adjustments must have an authorized reason and audit record.

## 3. Base Paths

```text
/api/v1/wallets
/api/v1/wallet-transactions
/api/v1/top-ups
/api/v1/payments
/api/v1/refunds
/api/v1/cash-collections
/api/v1/financial-reconciliation
/api/v1/payment-methods
/api/v1/fleet-finance
```

All protected endpoints require authentication and appropriate permissions.

## 4. Wallet Types

DGCharge supports the following wallet types:

| Wallet Type | Owner | Purpose |
|---|---|---|
| DRIVER_PERSONAL | Individual Driver | Personal charging payments |
| DRIVER_PERSONAL | Fleet Driver | Emergency or personal charging payments |
| FLEET_COMPANY | Fleet | Company-funded charging payments |

A Fleet Driver may have both:

- Fleet Company Wallet payment access through their fleet policy.
- Personal Wallet for permitted individual payments.

A wallet must have one owner and one currency.

Currency:

`MMK`

## 5. Wallet Balance APIs

### 5.1 Get My Wallets

```http
GET /api/v1/wallets/me
```

Permission:

`wallet.view.own`

Response:

```json
{
  "success": true,
  "data": [
    {
      "wallet_id": "wallet-uuid",
      "wallet_type": "DRIVER_PERSONAL",
      "currency": "MMK",
      "available_balance": 150000,
      "reserved_balance": 20000,
      "total_balance": 170000,
      "status": "active"
    }
  ]
}
```

Business Rules:

- Drivers can view only their own personal wallet.
- Fleet Drivers may see permitted fleet allowance information separately.
- Fleet Managers can view their own fleet wallet according to permissions.
- Finance users can access authorized wallet records.
- Wallet balance must not be calculated from unverified gateway transactions.

### 5.2 Get Wallet Details

```http
GET /api/v1/wallets/{wallet_id}
```

Permission:

`wallet.view`

The backend must validate wallet ownership and access scope.

### 5.3 Get Wallet Balance

```http
GET /api/v1/wallets/{wallet_id}/balance
```

Response:

```json
{
  "success": true,
  "data": {
    "wallet_id": "wallet-uuid",
    "currency": "MMK",
    "available_balance": 150000,
    "reserved_balance": 20000,
    "total_balance": 170000,
    "updated_at": "2026-12-23T07:30:00Z"
  }
}
```

Definitions:

- `available_balance`: Amount available for new spending.
- `reserved_balance`: Amount held for pending charging or payment operations.
- `total_balance`: Available plus reserved balance.

## 6. Wallet Transaction APIs

### 6.1 List Wallet Transactions

```http
GET /api/v1/wallets/{wallet_id}/transactions
```

Query Parameters:

- page
- limit
- transaction_type
- status
- from_date
- to_date
- reference_type

Permission:

`wallet.transaction.view`

Response:

```json
{
  "success": true,
  "data": [
    {
      "transaction_id": "transaction-uuid",
      "transaction_type": "TOP_UP",
      "amount": 100000,
      "currency": "MMK",
      "status": "posted",
      "reference_type": "payment",
      "reference_id": "payment-uuid",
      "created_at": "2026-12-23T07:30:00Z"
    }
  ]
}
```

### 6.2 Get Wallet Transaction Details

```http
GET /api/v1/wallet-transactions/{transaction_id}
```

### 6.3 Transaction Types

Supported transaction types include:

- TOP_UP
- CHARGING_DEBIT
- CHARGING_REFUND
- PAYMENT_RESERVATION
- PAYMENT_CAPTURE
- PAYMENT_RELEASE
- REFUND
- ADMIN_ADJUSTMENT
- FLEET_TRANSFER
- REVERSAL

The exact ledger posting model must be defined in the financial database implementation.

### 6.4 Ledger Rules

- Posted ledger entries are immutable.
- Corrections use reversal or adjustment entries.
- Every transaction must have a reference.
- Financial adjustments require authorization.
- Wallet balance updates must be atomic.
- Concurrent wallet spending must use database locking or equivalent concurrency control.
- A wallet cannot spend more than its available balance.

## 7. Wallet Top-up APIs

### 7.1 Create Top-up Request

```http
POST /api/v1/top-ups
```

Permission:

`wallet.topup.create`

Request:

```json
{
  "wallet_id": "wallet-uuid",
  "amount": 100000,
  "payment_method": "KBZPAY",
  "idempotency_key": "unique-request-key"
}
```

Allowed payment methods:

- KBZPAY
- MPU

Cash wallet top-up is not available unless a separately authorized cash top-up workflow is explicitly configured.

Response:

```json
{
  "success": true,
  "data": {
    "top_up_id": "topup-uuid",
    "payment_id": "payment-uuid",
    "amount": 100000,
    "currency": "MMK",
    "payment_method": "KBZPAY",
    "status": "pending",
    "payment_url": null
  }
}
```

Business Rules:

- Validate wallet ownership.
- Validate minimum and maximum top-up amounts from system configuration.
- Create payment intent before gateway processing.
- Wallet balance must not increase merely because a top-up request was created.
- Credit wallet only after verified successful payment.
- Duplicate requests must be handled through idempotency.
- Failed or expired payments must not credit the wallet.

### 7.2 Get Top-up Details

```http
GET /api/v1/top-ups/{top_up_id}
```

### 7.3 Cancel Pending Top-up

```http
POST /api/v1/top-ups/{top_up_id}/cancel
```

Business Rules:

- Only cancellable pending top-ups may be cancelled.
- A completed payment cannot be cancelled through this endpoint.
- Gateway cancellation/refund procedures must be followed where applicable.

## 8. Fleet Wallet APIs

### 8.1 Get Fleet Wallet

```http
GET /api/v1/fleets/{fleet_id}/wallet
```

Permission:

`fleet.wallet.view`

### 8.2 Get Fleet Wallet Transactions

```http
GET /api/v1/fleets/{fleet_id}/wallet/transactions
```

### 8.3 Fleet Wallet Top-up Request

```http
POST /api/v1/fleets/{fleet_id}/wallet/top-up-requests
```

Permission:

`fleet.wallet.topup.request`

Request:

```json
{
  "amount": 1000000,
  "payment_method": "KBZPAY",
  "reason": "Monthly fleet wallet funding"
}
```

Business Rules:

- Fleet Manager may request a top-up for their own fleet.
- The request does not itself credit the wallet.
- Authorized DGCharge Finance may arrange funding on behalf of the company.
- Payment verification or authorized finance posting is required before wallet credit.
- All top-up requests must be auditable.

### 8.4 Finance Processing

```http
POST /api/v1/fleet-finance/top-up-requests/{request_id}/process
```

Permission:

`finance.fleet_wallet.topup.process`

Request:

```json
{
  "decision": "approved",
  "funding_method": "BANK_TRANSFER",
  "reference_number": "BANK-REF-001",
  "reason": "Funds received and verified"
}
```

The actual allowed funding methods must be configured according to the operational finance process.

## 9. Payment APIs

### 9.1 Create Payment Intent

```http
POST /api/v1/payments
```

Permission:

`payment.create`

Request:

```json
{
  "amount": 50000,
  "currency": "MMK",
  "payment_method": "KBZPAY",
  "reference_type": "CHARGING_SESSION",
  "reference_id": "session-uuid",
  "idempotency_key": "unique-payment-key"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "payment_id": "payment-uuid",
    "amount": 50000,
    "currency": "MMK",
    "payment_method": "KBZPAY",
    "status": "pending",
    "gateway_reference": null
  }
}
```

Business Rules:

- Validate the payment reference.
- Validate the amount and currency.
- Validate the payment method.
- Apply idempotency.
- Do not mark a payment as successful before verified confirmation.
- A payment intent is not a captured payment.

### 9.2 Get Payment Details

```http
GET /api/v1/payments/{payment_id}
```

### 9.3 List Payments

```http
GET /api/v1/payments
```

Query Parameters:

- page
- limit
- status
- payment_method
- payer_type
- from_date
- to_date
- reference_type
- reference_id

Permission:

`payment.view`

### 9.4 Payment Statuses

- CREATED
- PENDING
- PROCESSING
- AUTHORIZED
- CAPTURED
- FAILED
- CANCELLED
- EXPIRED
- PARTIALLY_REFUNDED
- REFUNDED
- REQUIRES_RECONCILIATION

Status transitions must be controlled by the payment service.

## 10. KBZPay Integration APIs

KBZPay is the selected initial payment gateway integration.

DGCharge supports separate Test and Live configurations.

### 10.1 Create KBZPay Payment

```http
POST /api/v1/payments/kbzpay
```

Request:

```json
{
  "payment_id": "payment-uuid",
  "amount": 50000,
  "currency": "MMK",
  "return_url": "https://app.example.com/payment/result"
}
```

The backend must generate and submit the provider-specific request according to the verified KBZPay merchant integration specification.

### 10.2 KBZPay Callback / Webhook

Provider callback endpoint:

```http
POST /api/v1/webhooks/kbzpay
```

Requirements:

- Verify provider signature or authentication mechanism.
- Validate merchant identity.
- Validate amount and currency.
- Validate provider transaction reference.
- Prevent duplicate callback processing.
- Record callback payload securely.
- Never trust client-side payment success.
- Process callback idempotently.
- Reconcile callback status against provider records when necessary.

The callback endpoint must not rely on a logged-in user session.

### 10.3 Verify KBZPay Payment

```http
POST /api/v1/payments/{payment_id}/verify
```

Permission:

`payment.verify`

The backend must use the supported provider verification mechanism.

### 10.4 KBZPay Environments

| Environment | Purpose |
|---|---|
| TEST | Development and testing |
| LIVE | Real customer payments |

Rules:

- Test mode is used during development.
- Live mode is enabled only after merchant integration and production readiness checks.
- Test credentials and Live credentials must be stored separately.
- Secrets must be encrypted and masked.
- Live mode must not be enabled by a normal application user.
- The test configuration can be disabled after launch when no longer required.

Actual KBZPay API fields, signature algorithm, callback protocol, and merchant requirements must be confirmed against the merchant's official integration documentation.

## 11. MPU Integration APIs

MPU integration is subject to merchant, API, POS terminal, and provider capability verification.

### 11.1 Create MPU Payment

```http
POST /api/v1/payments/mpu
```

Request:

```json
{
  "payment_id": "payment-uuid",
  "amount": 50000,
  "currency": "MMK",
  "terminal_id": "terminal-001"
}
```

### 11.2 MPU Payment Result

```http
POST /api/v1/webhooks/mpu
```

The exact endpoint and protocol depend on the selected MPU integration method.

Requirements:

- Validate terminal or provider identity.
- Verify transaction result.
- Prevent duplicate payment posting.
- Store provider reference.
- Record failed and reversed transactions.
- Reconcile terminal and provider settlement reports.

### 11.3 MPU Capability Verification

Before implementation, confirm:

1. Merchant eligibility.
2. API access.
3. POS terminal requirements.
4. Supported transaction types.
5. Callback or polling mechanism.
6. Refund and reversal support.
7. Settlement report format.
8. Test environment availability.

Do not assume that every MPU POS terminal supports direct DGCharge API integration.

## 12. Cash Collection APIs

Cash collection is handled by authorized Site Attendants.

Cash must be recorded against the relevant charging payment or session.

### 12.1 Record Cash Collection

```http
POST /api/v1/cash-collections
```

Permission:

`cash.collection.create`

Request:

```json
{
  "session_id": "session-uuid",
  "amount": 50000,
  "currency": "MMK",
  "collected_by": "attendant-user-uuid",
  "station_id": "station-uuid",
  "reference_note": "Cash received from driver"
}
```

Business Rules:

- Only authorized Site Attendant can record collection.
- Attendant must be assigned to the station.
- Amount must match the authorized payable amount or approved partial collection rules.
- The system must record collector, station, session, amount, and timestamp.
- Cash collection must be linked to the payment record.
- Cash must not be recorded as collected without an explicit confirmation action.

### 12.2 Get Cash Collection

```http
GET /api/v1/cash-collections/{collection_id}
```

### 12.3 Cash Collection Queue

```http
GET /api/v1/cash-collections/finance-queue
```

Permission:

`finance.cash_collection.view`

Rules:

- New cash collections enter the Finance Operator queue immediately.
- Site Attendants do not submit a separate daily cash report.
- Finance users process cash reconciliation through the Finance workflow.
- Every reconciliation action must be audited.

### 12.4 Confirm Cash Reconciliation

```http
POST /api/v1/cash-collections/{collection_id}/reconcile
```

Permission:

`finance.cash_collection.reconcile`

Request:

```json
{
  "decision": "confirmed",
  "reference_number": "CASH-RECON-001",
  "notes": "Cash collection verified"
}
```

## 13. Charging Pre-authorization

Pre-authorization reserves payment funds before charging starts.

The final charge is captured after charging ends.

### 13.1 Create Pre-authorization

```http
POST /api/v1/payments/pre-authorizations
```

Request:

```json
{
  "session_id": "session-uuid",
  "amount": 50000,
  "currency": "MMK",
  "payer_type": "DRIVER",
  "payer_id": "driver-uuid",
  "payment_source": "DRIVER_PERSONAL_WALLET"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "pre_authorization_id": "preauth-uuid",
    "session_id": "session-uuid",
    "authorized_amount": 50000,
    "status": "AUTHORIZED",
    "created_at": "2026-12-23T07:30:00Z"
  }
}
```

Business Rules:

- Validate the payer and payment source.
- Check available wallet funds or gateway authorization.
- Reserve funds atomically.
- Prevent duplicate reservations for the same payment allocation.
- Charging must not start until required payment authorization succeeds.
- Authorization must be linked to the charging session.

### 13.2 Get Pre-authorization

```http
GET /api/v1/payments/pre-authorizations/{preauth_id}
```

### 13.3 Cancel Pre-authorization

```http
POST /api/v1/payments/pre-authorizations/{preauth_id}/cancel
```

Rules:

- Only cancellable authorizations may be cancelled.
- Release reserved wallet funds or void the provider authorization where supported.
- Record the cancellation reason.
- A captured payment cannot be cancelled through this endpoint.

## 14. Payment Capture

Capture the actual amount after charging completes.

### 14.1 Capture Payment

```http
POST /api/v1/payments/{payment_id}/capture
```

Request:

```json
{
  "session_id": "session-uuid",
  "actual_amount": 42000,
  "currency": "MMK",
  "meter_start": 12000.5,
  "meter_stop": 12008.9,
  "energy_kwh": 8.4
}
```

Business Rules:

- Capture only the verified actual payable amount.
- Validate session and payment relationship.
- Do not capture more than the authorized amount without an additional approved authorization.
- Release unused reserved funds.
- Record final amount and meter references.
- Prevent duplicate capture.
- Apply the appropriate gateway or wallet capture procedure.

## 15. Payment Release

Unused pre-authorized funds must be released after the final amount is determined.

### 15.1 Release Payment

```http
POST /api/v1/payments/{payment_id}/release
```

Request:

```json
{
  "release_amount": 8000,
  "reason": "Unused charging authorization"
}
```

Business Rules:

- Release only the unused amount.
- Wallet funds must return to the original wallet.
- Gateway authorization must be voided or adjusted according to provider capability.
- Do not treat a release as a refund if funds were never captured.
- Record the release result and provider reference.
- Retry and reconciliation must not create duplicate releases.

## 16. Fleet Payment Allocation

DGCharge supports three fleet payment modes.

### 16.1 COMPANY_PAYS

The Fleet Company pays the full eligible charging amount.

Rules:

- Validate Fleet Wallet availability.
- Validate driver allowance.
- Reserve the required company funds.
- Capture the actual amount after charging.
- Release unused authorization.
- Block new company-funded charging if required funds cannot be secured, unless the emergency self-payment exception applies.

### 16.2 DRIVER_PAYS

The Driver pays the full charging amount.

Allowed payment sources depend on the driver account and supported payment methods.

### 16.3 SPLIT_PAYMENT

Company and Driver share the charging cost.

Rules:

- The Driver must approve the proposed contribution.
- Company contribution cannot exceed the lower of:
  - Available Fleet Wallet funds.
  - Driver's remaining company allowance.
- Driver contribution covers the remaining approved amount.
- Actual payer and amounts must be recorded separately.
- The final allocation must not exceed actual payable charging cost.
- Financial postings must be atomic.

### 16.4 Split Payment Calculation

The system must calculate actual allocations using the approved contribution ratio or approved allocation method stored for that session.

Example:

```text
Actual charging cost:       50,000 MMK
Company approved share:        60%
Driver approved share:         40%

Company contribution:       30,000 MMK
Driver contribution:        20,000 MMK
Total allocated:            50,000 MMK
```

The session must retain the approved allocation snapshot.

If the final actual cost differs from the original estimate, the payment service must recalculate the final allocations according to the approved session allocation policy.

### 16.5 Get Fleet Payment Allocation

```http
GET /api/v1/payments/{payment_id}/allocations
```

Response:

```json
{
  "success": true,
  "data": [
    {
      "payer_type": "FLEET",
      "payer_id": "fleet-uuid",
      "amount": 30000,
      "payment_source": "FLEET_WALLET",
      "status": "CAPTURED"
    },
    {
      "payer_type": "DRIVER",
      "payer_id": "driver-uuid",
      "amount": 20000,
      "payment_source": "DRIVER_PERSONAL_WALLET",
      "status": "CAPTURED"
    }
  ]
}
```

## 17. Emergency Self-Payment

Emergency Self-Payment allows a Fleet Driver to pay personally for one charging session even when the fleet's normal policy is COMPANY_PAYS.

Eligible reasons:

- Urgent charging requirement.
- Insufficient Fleet Wallet funds.

Allowed payment sources:

- Driver Personal Wallet
- Personal KBZPay
- Cash through Site Attendant
- MPU where supported

Rules:

1. Apply to one charging session only.
2. Do not modify the fleet's standing payment policy.
3. Record emergency flag.
4. Record reason/context.
5. Record actual payer.
6. Record payment method.
7. Record company contribution if any.
8. Record driver contribution.
9. Require successful payment authorization before charging.
10. Preserve the exception in financial and session audit records.

The actual charging session must reference the emergency payment decision.

## 18. Refund APIs

Refunds are manually controlled.

Only authorized Finance Officers may approve refunds.

The person who submits a refund request cannot approve their own request.

### 18.1 Create Refund Request

```http
POST /api/v1/refunds
```

Permission:

`refund.request`

Request:

```json
{
  "payment_id": "payment-uuid",
  "amount": 20000,
  "reason": "Customer charging issue"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "refund_id": "refund-uuid",
    "payment_id": "payment-uuid",
    "amount": 20000,
    "status": "PENDING_APPROVAL"
  }
}
```

### 18.2 Get Refund Request

```http
GET /api/v1/refunds/{refund_id}
```

### 18.3 List Refund Requests

```http
GET /api/v1/refunds
```

Query Parameters:

- page
- limit
- status
- payment_id
- from_date
- to_date

### 18.4 Approve Refund

```http
POST /api/v1/refunds/{refund_id}/approve
```

Permission:

`refund.approve`

Request:

```json
{
  "reason": "Refund approved after review"
}
```

Rules:

- Finance Officer only.
- Submitter cannot approve their own request.
- Validate remaining refundable amount.
- Validate original payment status.
- Validate the payment provider's refund capability.
- Approval must be audited.

### 18.5 Reject Refund

```http
POST /api/v1/refunds/{refund_id}/reject
```

Permission:

`refund.approve`

Request:

```json
{
  "reason": "Insufficient supporting information"
}
```

### 18.6 Execute Refund

```http
POST /api/v1/refunds/{refund_id}/execute
```

Permission:

`refund.execute`

Rules:

- Execute only approved refunds.
- Use the original payment method where supported.
- Wallet refunds must credit the appropriate original payer wallet.
- Gateway refunds must reference the original gateway transaction.
- Cash refunds require an authorized Finance cash process.
- Record actual refund result and reference.
- Failed refund execution must remain visible for retry/reconciliation.

### 18.7 Partial Refund Rules

- Partial refunds are allowed.
- Multiple partial refunds may be created for one payment.
- Cumulative successful refunds must not exceed the original captured amount.
- Pending refund requests must be considered when preventing over-refunding.
- All refund records must remain auditable.
- Refunds must not silently rewrite original payment records.

## 19. Refund Allocation for Split Payments

For a Split Payment session, refunds must be allocated against the original payer contributions.

Example:

```text
Original payment:
  Company: 30,000 MMK
  Driver:  20,000 MMK
  Total:   50,000 MMK

Approved refund:
  Total:   10,000 MMK

Refund allocation:
  Company: 6,000 MMK
  Driver:  4,000 MMK
```

The actual allocation must follow the original captured payment allocation and approved refund policy.

The original payment allocation must not be overwritten.

## 20. Partner Revenue Share Integration

Partner Revenue Share is calculated from gross customer charging revenue before gateway fees and operating deductions.

Example:

```text
Customer charging amount: 50,000 MMK
Partner share: 30%

Partner gross revenue share: 15,000 MMK
```

Gateway fees and other expenses must be recorded separately.

Rules:

- Partner share uses the agreement applicable to the charging session.
- Historical agreement percentage must be snapshotted.
- Later agreement changes must not rewrite historical transactions.
- One eligible partner-owned charging session generates one revenue-share transaction.
- DGCharge-owned stations do not generate partner revenue-share transactions.
- Refunds must create corresponding financial adjustments.

### 20.1 Partner Revenue Share API

```http
GET /api/v1/partner-revenue-shares
```

Permission:

`finance.partner_revenue.view`

Query Parameters:

- partner_id
- station_id
- from_date
- to_date
- status
- page
- limit

### 20.2 Partner Revenue Share Details

```http
GET /api/v1/partner-revenue-shares/{transaction_id}
```

### 20.3 Partner Settlement APIs

Settlement periods, settlement items, payouts, and payout adjustments are owned by the Finance module.

The Wallet & Payment module supplies verified payment and revenue-share financial records to the Finance settlement workflow.

No separate Station Partner Portal is included.

### 20.4 Partner Refund Adjustment

Partner refund adjustments must be linked to the original revenue-share transaction.

The proposed settlement policy is to apply adjustments in the next settlement period and carry forward negative balances where applicable.

This policy must be finalized in the Finance implementation rules.

## 21. Financial Reconciliation APIs

Reconciliation compares DGCharge financial records with payment provider and operational records.

### 21.1 Start Reconciliation

```http
POST /api/v1/financial-reconciliation/jobs
```

Permission:

`finance.reconciliation.run`

Request:

```json
{
  "provider": "KBZPAY",
  "from_date": "2026-12-01",
  "to_date": "2026-12-23"
}
```

### 21.2 Get Reconciliation Job

```http
GET /api/v1/financial-reconciliation/jobs/{job_id}
```

### 21.3 List Reconciliation Exceptions

```http
GET /api/v1/financial-reconciliation/exceptions
```

### 21.4 Resolve Reconciliation Exception

```http
POST /api/v1/financial-reconciliation/exceptions/{exception_id}/resolve
```

Permission:

`finance.reconciliation.resolve`

Request:

```json
{
  "resolution_type": "CONFIRMED_PROVIDER_SUCCESS",
  "notes": "Provider transaction verified"
}
```

Rules:

- Reconciliation must not silently alter financial ledger entries.
- Any correction must use an authorized reversal or adjustment.
- Preserve original provider and DGCharge references.
- All resolution actions must be audited.

## 22. Payment Gateway Configuration APIs

Configuration is managed by authorized administrators.

### 22.1 Get Gateway Configuration

```http
GET /api/v1/payment-methods/configurations
```

Permission:

`system.payment_config.view`

### 22.2 Update Gateway Configuration

```http
PUT /api/v1/payment-methods/configurations/{provider}
```

Permission:

`system.payment_config.manage`

Request:

```json
{
  "environment": "TEST",
  "enabled": true,
  "merchant_id": "MERCHANT-ID",
  "callback_url": "https://api.example.com/api/v1/webhooks/kbzpay"
}
```

Security Rules:

- Never return full API secrets.
- Mask secret values in responses.
- Encrypt credentials at rest.
- Separate TEST and LIVE credentials.
- Restrict LIVE configuration changes to authorized administrators.
- Record configuration changes in the audit log.
- Never expose credentials to Driver, Fleet Manager, Attendant, or Operator accounts.

### 22.3 Test Gateway Connection

```http
POST /api/v1/payment-methods/configurations/{provider}/test
```

Permission:

`system.payment_config.test`

## 23. Financial Permissions

Suggested permission codes:

| Permission | Description |
|---|---|
| wallet.view.own | View own wallet |
| wallet.view | View authorized wallets |
| wallet.transaction.view | View wallet transactions |
| wallet.topup.create | Create top-up |
| fleet.wallet.view | View fleet wallet |
| fleet.wallet.topup.request | Request fleet top-up |
| finance.fleet_wallet.topup.process | Process fleet wallet funding |
| payment.create | Create payment |
| payment.view | View payments |
| payment.verify | Verify payment |
| cash.collection.create | Record cash collection |
| finance.cash_collection.view | View cash queue |
| finance.cash_collection.reconcile | Reconcile cash |
| refund.request | Request refund |
| refund.approve | Approve or reject refund |
| refund.execute | Execute approved refund |
| finance.reconciliation.run | Run reconciliation |
| finance.reconciliation.resolve | Resolve reconciliation exceptions |
| finance.partner_revenue.view | View partner revenue |
| system.payment_config.view | View payment configuration |
| system.payment_config.manage | Manage payment configuration |
| system.payment_config.test | Test gateway connection |

Role assignments must follow the centralized RBAC module.

## 24. Standard Error Codes

| Error Code | Description |
|---|---|
| WALLET_NOT_FOUND | Wallet does not exist |
| WALLET_ACCESS_DENIED | Wallet access denied |
| WALLET_INACTIVE | Wallet is inactive |
| INSUFFICIENT_BALANCE | Insufficient available funds |
| INVALID_AMOUNT | Invalid monetary amount |
| INVALID_CURRENCY | Unsupported currency |
| TOPUP_NOT_FOUND | Top-up request not found |
| TOPUP_NOT_CANCELLABLE | Top-up cannot be cancelled |
| PAYMENT_NOT_FOUND | Payment not found |
| PAYMENT_FAILED | Payment failed |
| PAYMENT_NOT_CAPTURED | Payment has not been captured |
| PAYMENT_ALREADY_CAPTURED | Payment already captured |
| PAYMENT_ALREADY_RELEASED | Payment already released |
| IDEMPOTENCY_CONFLICT | Duplicate request conflict |
| GATEWAY_VERIFICATION_FAILED | Gateway verification failed |
| GATEWAY_UNAVAILABLE | Payment gateway unavailable |
| INVALID_GATEWAY_CALLBACK | Invalid provider callback |
| CASH_COLLECTION_NOT_FOUND | Cash collection not found |
| CASH_COLLECTION_ALREADY_RECONCILED | Cash already reconciled |
| REFUND_NOT_FOUND | Refund request not found |
| REFUND_APPROVAL_REQUIRED | Refund requires approval |
| REFUND_SELF_APPROVAL_DENIED | Submitter cannot approve own refund |
| REFUND_AMOUNT_EXCEEDED | Refund exceeds refundable amount |
| REFUND_EXECUTION_FAILED | Refund execution failed |
| SPLIT_PAYMENT_APPROVAL_REQUIRED | Driver approval required |
| ALLOCATION_MISMATCH | Payment allocation mismatch |
| RECONCILIATION_REQUIRED | Manual reconciliation required |
| PERMISSION_DENIED | Insufficient permission |

## 25. API Endpoint Summary

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /wallets/me | Get own wallets |
| GET | /wallets/{id} | Wallet details |
| GET | /wallets/{id}/balance | Wallet balance |
| GET | /wallets/{id}/transactions | Wallet transaction history |
| GET | /wallet-transactions/{id} | Transaction details |
| POST | /top-ups | Create top-up |
| GET | /top-ups/{id} | Top-up details |
| POST | /top-ups/{id}/cancel | Cancel top-up |
| GET | /fleets/{id}/wallet | Fleet wallet |
| GET | /fleets/{id}/wallet/transactions | Fleet wallet history |
| POST | /fleets/{id}/wallet/top-up-requests | Fleet top-up request |
| POST | /payments | Create payment |
| GET | /payments | List payments |
| GET | /payments/{id} | Payment details |
| POST | /payments/kbzpay | Create KBZPay payment |
| POST | /payments/mpu | Create MPU payment |
| POST | /webhooks/kbzpay | KBZPay callback |
| POST | /webhooks/mpu | MPU callback |
| POST | /payments/{id}/verify | Verify payment |
| POST | /cash-collections | Record cash collection |
| GET | /cash-collections/finance-queue | Finance cash queue |
| POST | /cash-collections/{id}/reconcile | Reconcile cash |
| POST | /payments/pre-authorizations | Create pre-authorization |
| GET | /payments/pre-authorizations/{id} | Authorization details |
| POST | /payments/pre-authorizations/{id}/cancel | Cancel authorization |
| POST | /payments/{id}/capture | Capture payment |
| POST | /payments/{id}/release | Release unused funds |
| GET | /payments/{id}/allocations | Payment allocations |
| POST | /refunds | Create refund request |
| GET | /refunds | List refunds |
| GET | /refunds/{id} | Refund details |
| POST | /refunds/{id}/approve | Approve refund |
| POST | /refunds/{id}/reject | Reject refund |
| POST | /refunds/{id}/execute | Execute refund |
| GET | /partner-revenue-shares | Partner revenue records |
| GET | /partner-revenue-shares/{id} | Revenue share details |
| POST | /financial-reconciliation/jobs | Start reconciliation |
| GET | /financial-reconciliation/jobs/{id} | Reconciliation status |
| GET | /financial-reconciliation/exceptions | Reconciliation exceptions |
| POST | /financial-reconciliation/exceptions/{id}/resolve | Resolve exception |
| GET | /payment-methods/configurations | Gateway configuration |
| PUT | /payment-methods/configurations/{provider} | Update configuration |
| POST | /payment-methods/configurations/{provider}/test | Test connection |

## 26. Implementation Requirements

### Security

- HTTPS only.
- Authenticated API access.
- RBAC and resource ownership validation.
- Secure gateway callback verification.
- Encrypted provider credentials.
- No sensitive payment data in application logs.
- Immutable financial audit history.

### Concurrency

- Use database transactions for wallet posting.
- Lock wallet balance records during spending.
- Use atomic allowance and wallet reservation operations.
- Apply idempotency to all financial mutation endpoints.
- Prevent duplicate callback and capture processing.

### Reliability

- Payment gateway failures must not create false successful payments.
- Pending payments must support controlled verification and reconciliation.
- Provider callbacks must be safely retryable.
- Failed financial operations must remain visible.
- Use an outbox or equivalent reliable event-delivery pattern for cross-module financial events.

### Financial Audit

Record:

- Actor
- Action
- Amount
- Currency
- Wallet
- Payment
- Reference
- Previous status
- New status
- Timestamp
- Reason
- Provider reference
- Correlation ID

## 27. Items Requiring Integration Verification

1. KBZPay merchant API and callback specifications.
2. MPU API/POS integration capability.
3. Gateway authorization and capture support.
4. Gateway void and refund support.
5. Minimum and maximum top-up amounts.
6. Cash reconciliation workflow details.
7. Split Payment final allocation policy.
8. Refund allocation policy for mixed payment sources.
9. Partner settlement adjustment policy.
10. Gateway reconciliation report format.
11. Payment expiration and retry limits.
12. Financial rounding and MMK amount precision rules.

## 28. Next Document

**DGCH-API-07: Charging Session & Reservation API Specification**

The next document will define:

- Station Session Eligibility
- Connector Selection
- Charging Start Approval
- Session Creation
- Reservation Creation
- Reservation Cancellation
- Reservation Expiration
- OCPP Start Integration
- Live Charging Status
- Meter Values
- Charging Stop
- Final Energy Calculation
- Final Charging Cost
- Payment Capture and Release
- Session Receipt
- Charging History
- Interrupted and Failed Sessions
- Session Timeout and Recovery
