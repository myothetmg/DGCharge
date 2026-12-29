
# DGCharge Database Design
## Module 04 – Wallet & Payment Management

**Document Status:** Draft  
**Module:** 04 of 07  
**Project:** DGCharge – New Project from Scratch  
**Database:** PostgreSQL 18 + PostGIS  
**Review Status:** Design Review – Passed with Refinements

> This document is for the new DGCharge project only. It does not reuse the existing ev-charging-backend codebase or database schema. This is a logical design document. No SQL migrations or database creation have been performed.

---

# 1. Module Overview

Module 04 manages all financial balances and payment processing within DGCharge.

It covers:

- Driver Personal Wallet
- Fleet / Company Wallet
- Wallet Account Balances
- Wallet Transaction Ledger
- Wallet Holds and Releases
- Wallet Top-up Requests
- KBZPay Payment Gateway
- MPU POS Transactions
- Cash Collections
- Payment Reconciliation
- Refund Management
- Charging Payment Allocations

The wallet ledger is the financial source of truth. Cached wallet balances may be maintained for performance, but every balance change must be supported by an immutable ledger transaction.

## 1.1 Main Responsibilities

1. Manage Driver Personal Wallets.
2. Manage Fleet / Company Wallets.
3. Record all wallet credits and debits.
4. Reserve wallet funds before charging.
5. Capture actual charging costs.
6. Release unused prepaid amounts.
7. Process KBZPay payments.
8. Record MPU POS payments where supported.
9. Manage cash payment collections.
10. Manage manual top-up approval.
11. Manage payment reconciliation.
12. Manage manual refund requests and approvals.
13. Record company and driver payment contributions.

---

# 2. Table Inventory

| No. | Table | Responsibility |
|---:|---|---|
| 1 | `wallets` | Wallet owner and identity |
| 2 | `wallet_accounts` | Wallet balance accounts |
| 3 | `wallet_transactions` | Immutable wallet ledger |
| 4 | `wallet_holds` | Reserved wallet funds |
| 5 | `wallet_hold_transactions` | Hold lifecycle history |
| 6 | `wallet_adjustments` | Authorized manual adjustments |
| 7 | `wallet_topup_requests` | Wallet top-up requests |
| 8 | `wallet_topup_approvals` | Top-up approval history |
| 9 | `wallet_topup_receipts` | Top-up receipt metadata |
| 10 | `payments` | Main payment records |
| 11 | `payment_methods` | Supported payment methods |
| 12 | `payment_gateway_transactions` | Gateway transaction records |
| 13 | `payment_gateway_webhooks` | Gateway callback records |
| 14 | `mpu_terminal_transactions` | MPU POS transactions |
| 15 | `cash_collections` | Cash collection batches |
| 16 | `cash_collection_records` | Individual cash records |
| 17 | `payment_reconciliations` | Payment reconciliation |
| 18 | `payment_status_history` | Payment status history |
| 19 | `refund_requests` | Refund requests |
| 20 | `refund_approvals` | Refund approvals |
| 21 | `refund_transactions` | Actual refund transactions |
| 22 | `refund_status_history` | Refund status history |
| 23 | `charging_payment_allocations` | Session payer allocations |

**Total Draft Tables: 23**

---

# 3. Database Table Design

## 3.1 wallets

**Purpose:** Represent a wallet owned by exactly one Driver or one Fleet.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `wallet_code` | VARCHAR(50) | Unique wallet code |
| `wallet_type` | VARCHAR(20) | personal / fleet |
| `owner_driver_id` | UUID | FK to drivers |
| `owner_fleet_id` | UUID | FK to fleets |
| `currency_code` | CHAR(3) | Default MMK |
| `status` | VARCHAR(20) | active / frozen / closed |
| `created_at` | TIMESTAMPTZ | Created date |
| `updated_at` | TIMESTAMPTZ | Updated date |
| `closed_at` | TIMESTAMPTZ | Optional closure date |

### Business Rules

- Each wallet belongs to exactly one owner.
- A Driver has a Personal Wallet.
- A Fleet has a separate Company Wallet.
- Personal and Fleet Wallet balances must never be combined.
- A Fleet Manager cannot access another Fleet's wallet.
- A Driver cannot access another Driver's wallet.
- Wallet closure must preserve all financial history.
- Frozen wallets cannot be used for new payments.

The database must enforce exactly one owner reference and ensure that `wallet_type` matches the owner reference.

## 3.2 wallet_accounts

**Purpose:** Maintain wallet balance accounts.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `wallet_id` | UUID | FK to wallets |
| `account_code` | VARCHAR(30) | Account code |
| `available_balance` | NUMERIC(14,2) | Available amount |
| `held_balance` | NUMERIC(14,2) | Reserved amount |
| `ledger_balance` | NUMERIC(14,2) | Posted ledger balance |
| `currency_code` | CHAR(3) | MMK |
| `status` | VARCHAR(20) | active / frozen / closed |
| `updated_at` | TIMESTAMPTZ | Last update |

### Business Rules

- Initial design may use one primary account per wallet.
- Available balance must never become negative.
- Balance updates must be atomic with ledger transactions.
- Use database transactions and row-level locking.
- Cached balances are not the financial source of truth.

## 3.3 wallet_transactions

**Purpose:** Immutable financial ledger.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `wallet_id` | UUID | FK to wallets |
| `wallet_account_id` | UUID | FK to wallet_accounts |
| `transaction_type` | VARCHAR(30) | Transaction category |
| `direction` | VARCHAR(10) | credit / debit |
| `amount` | NUMERIC(14,2) | Transaction amount |
| `balance_before` | NUMERIC(14,2) | Previous balance snapshot |
| `balance_after` | NUMERIC(14,2) | Updated balance snapshot |
| `reference_type` | VARCHAR(50) | Related object type |
| `reference_id` | UUID | Related object ID |
| `idempotency_key` | VARCHAR(120) | Duplicate prevention |
| `description` | TEXT | Description |
| `created_by` | UUID | User/system actor |
| `created_at` | TIMESTAMPTZ | Transaction time |

### Business Rules

- Posted ledger entries are immutable.
- Never directly edit or delete posted transactions.
- Corrections require compensating transactions.
- Every financial event requires a unique idempotency key where applicable.
- Use `NUMERIC`, never floating-point, for financial amounts.

## 3.4 wallet_holds

**Purpose:** Reserve funds before charging.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `wallet_id` | UUID | FK to wallets |
| `wallet_account_id` | UUID | FK to wallet_accounts |
| `session_id` | UUID | FK to charging_sessions |
| `payment_id` | UUID | FK to payments |
| `hold_amount` | NUMERIC(14,2) | Reserved amount |
| `captured_amount` | NUMERIC(14,2) | Actual captured amount |
| `released_amount` | NUMERIC(14,2) | Unused amount |
| `status` | VARCHAR(20) | Hold status |
| `expires_at` | TIMESTAMPTZ | Hold expiry |
| `created_at` | TIMESTAMPTZ | Creation time |
| `updated_at` | TIMESTAMPTZ | Update time |

### Hold Workflow

1. Check available wallet balance.
2. Reserve the required amount.
3. Reduce available balance.
4. Start charging after all required approvals.
5. Calculate actual charging cost.
6. Capture actual amount.
7. Release unused amount to the original payer wallet.

If charging fails before funds are externally settled, release the hold. If funds were already settled externally, use the appropriate refund workflow.

## 3.5 wallet_hold_transactions

**Purpose:** Record each hold lifecycle event.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `wallet_hold_id` | UUID | FK to wallet_holds |
| `event_type` | VARCHAR(30) | hold / capture / release / expiry |
| `amount` | NUMERIC(14,2) | Event amount |
| `reference_id` | UUID | Related event |
| `idempotency_key` | VARCHAR(120) | Duplicate prevention |
| `created_at` | TIMESTAMPTZ | Event time |

## 3.6 wallet_adjustments

**Purpose:** Record authorized manual wallet adjustments.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `wallet_id` | UUID | FK to wallets |
| `adjustment_type` | VARCHAR(20) | credit / debit |
| `amount` | NUMERIC(14,2) | Adjustment amount |
| `reason` | TEXT | Required reason |
| `status` | VARCHAR(20) | pending / approved / rejected / posted |
| `requested_by` | UUID | Requesting user |
| `approved_by` | UUID | Approving user |
| `approved_at` | TIMESTAMPTZ | Approval time |
| `wallet_transaction_id` | UUID | FK to wallet_transactions |
| `created_at` | TIMESTAMPTZ | Creation time |

A requester must not approve their own adjustment where segregation of duties applies.

## 3.7 wallet_topup_requests

**Purpose:** Record wallet top-up requests.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `wallet_id` | UUID | FK to wallets |
| `requested_by` | UUID | FK to users |
| `amount` | NUMERIC(14,2) | Requested amount |
| `payment_method_id` | UUID | FK to payment_methods |
| `request_channel` | VARCHAR(30) | app / fleet_manager / finance |
| `status` | VARCHAR(20) | Request status |
| `external_reference` | VARCHAR(120) | Bank/provider reference |
| `notes` | TEXT | Optional notes |
| `created_at` | TIMESTAMPTZ | Creation time |
| `updated_at` | TIMESTAMPTZ | Update time |

Fleet Wallet top-ups may be requested by the Fleet Manager or initiated by DGCharge Finance on behalf of the company.

## 3.8 wallet_topup_approvals

**Purpose:** Store manual top-up approval decisions.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `topup_request_id` | UUID | FK to wallet_topup_requests |
| `reviewed_by` | UUID | Finance Officer |
| `decision` | VARCHAR(20) | approved / rejected / returned |
| `decision_notes` | TEXT | Decision notes |
| `decided_at` | TIMESTAMPTZ | Decision time |

### Approval Workflow

- Finance Operator checks the evidence.
- Finance Officer approves or rejects.
- Wallet is credited only after approval.

## 3.9 wallet_topup_receipts

**Purpose:** Store uploaded top-up proof metadata.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `topup_request_id` | UUID | FK to wallet_topup_requests |
| `file_url` | TEXT | Secure storage reference |
| `receipt_reference` | VARCHAR(120) | Receipt reference |
| `uploaded_by` | UUID | Uploading user |
| `uploaded_at` | TIMESTAMPTZ | Upload time |
| `verification_status` | VARCHAR(20) | pending / verified / rejected |

Never store payment secrets, PINs, OTPs, or prohibited cardholder data.

## 3.10 payments

**Purpose:** Main business-level payment record.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `payment_reference` | VARCHAR(80) | Unique reference |
| `payment_type` | VARCHAR(30) | charging / wallet_topup |
| `payer_user_id` | UUID | FK to users |
| `payer_fleet_id` | UUID | FK to fleets |
| `session_id` | UUID | FK to charging_sessions |
| `topup_request_id` | UUID | FK to wallet_topup_requests |
| `amount` | NUMERIC(14,2) | Payment amount |
| `currency_code` | CHAR(3) | MMK |
| `payment_method_id` | UUID | FK to payment_methods |
| `status` | VARCHAR(20) | Payment status |
| `idempotency_key` | VARCHAR(120) | Duplicate prevention |
| `created_at` | TIMESTAMPTZ | Creation time |
| `updated_at` | TIMESTAMPTZ | Update time |

Provider details belong in gateway transaction records. Wallet movements belong in wallet ledger records. Cash evidence belongs in cash collection records.

## 3.11 payment_methods

**Purpose:** Maintain supported payment methods.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `method_code` | VARCHAR(30) | wallet / KBZPay / cash / MPU |
| `method_name` | VARCHAR(80) | Display name |
| `method_category` | VARCHAR(30) | Wallet / gateway / cash / POS |
| `is_enabled` | BOOLEAN | Enabled flag |
| `requires_online_verification` | BOOLEAN | Verification requirement |
| `supported_for_topup` | BOOLEAN | Top-up support |
| `supported_for_charging` | BOOLEAN | Charging support |
| `created_at` | TIMESTAMPTZ | Creation time |
| `updated_at` | TIMESTAMPTZ | Update time |

Supported methods:

- Wallet
- KBZPay
- Cash
- MPU where supported

## 3.12 payment_gateway_transactions

**Purpose:** Store provider transaction details.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `payment_id` | UUID | FK to payments |
| `provider_code` | VARCHAR(40) | KBZPay |
| `provider_transaction_id` | VARCHAR(150) | Provider transaction ID |
| `merchant_reference` | VARCHAR(120) | Merchant reference |
| `request_amount` | NUMERIC(14,2) | Requested amount |
| `confirmed_amount` | NUMERIC(14,2) | Confirmed amount |
| `currency_code` | CHAR(3) | Currency |
| `status` | VARCHAR(30) | Gateway status |
| `request_payload_ref` | TEXT | Secure request reference |
| `response_payload_ref` | TEXT | Secure response reference |
| `confirmed_at` | TIMESTAMPTZ | Confirmation time |
| `created_at` | TIMESTAMPTZ | Creation time |
| `updated_at` | TIMESTAMPTZ | Update time |

### KBZPay Rules

- KBZPay is the selected payment gateway.
- Test and Live modes are supported initially.
- Development uses Test mode.
- Live mode is used when real payments begin.
- Test mode should be disabled after production launch.
- A client-side success message is not sufficient to confirm payment.
- Only verified provider confirmation can establish success.
- Verify amount, currency, merchant reference, and transaction identity.
- Process callbacks idempotently.

## 3.13 payment_gateway_webhooks

**Purpose:** Store incoming gateway callback events.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `provider_code` | VARCHAR(40) | Provider |
| `provider_event_id` | VARCHAR(150) | Provider event ID |
| `provider_transaction_id` | VARCHAR(150) | Transaction reference |
| `event_type` | VARCHAR(80) | Callback event |
| `signature_valid` | BOOLEAN | Signature validation |
| `payload_reference` | TEXT | Secure payload reference |
| `processing_status` | VARCHAR(20) | received / verified / processed / rejected |
| `received_at` | TIMESTAMPTZ | Received time |
| `processed_at` | TIMESTAMPTZ | Processed time |
| `failure_reason` | TEXT | Sanitized error |

Provider callbacks must be verified, deduplicated, and safely retryable.

## 3.14 mpu_terminal_transactions

**Purpose:** Record MPU POS transactions.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `payment_id` | UUID | FK to payments |
| `terminal_id` | VARCHAR(100) | Terminal ID |
| `merchant_id` | VARCHAR(100) | Merchant ID |
| `terminal_transaction_ref` | VARCHAR(150) | POS reference |
| `amount` | NUMERIC(14,2) | Amount |
| `currency_code` | CHAR(3) | Currency |
| `status` | VARCHAR(30) | approved / declined / reversed |
| `authorization_code` | VARCHAR(80) | Optional reference |
| `processed_at` | TIMESTAMPTZ | Processed time |
| `created_at` | TIMESTAMPTZ | Creation time |

MPU integration feasibility must be verified with the merchant/acquirer and terminal provider before implementation.

Do not store full card numbers, PINs, CVV, or prohibited cardholder data.

## 3.15 cash_collections

**Purpose:** Manage cash collection queues for Finance.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `collection_reference` | VARCHAR(80) | Unique reference |
| `station_id` | UUID | FK to stations |
| `collected_by` | UUID | Site Attendant |
| `assigned_finance_operator_id` | UUID | Finance Operator |
| `total_reported_amount` | NUMERIC(14,2) | Reported amount |
| `total_verified_amount` | NUMERIC(14,2) | Verified amount |
| `status` | VARCHAR(20) | pending / under_review / verified / discrepancy / closed |
| `opened_at` | TIMESTAMPTZ | Creation time |
| `closed_at` | TIMESTAMPTZ | Closure time |

Cash collected by Site Attendants must immediately appear in the Finance Operator Cash Collection queue.

A separate Site Attendant daily cash report is not required in the current design.

## 3.16 cash_collection_records

**Purpose:** Record individual cash payments.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `cash_collection_id` | UUID | FK to cash_collections |
| `payment_id` | UUID | FK to payments |
| `session_id` | UUID | FK to charging_sessions |
| `payer_user_id` | UUID | FK to users |
| `collected_by` | UUID | Collector |
| `amount` | NUMERIC(14,2) | Cash amount |
| `currency_code` | CHAR(3) | MMK |
| `receipt_reference` | VARCHAR(100) | Receipt number |
| `status` | VARCHAR(20) | received / submitted / verified / disputed |
| `collected_at` | TIMESTAMPTZ | Collection time |
| `verified_by` | UUID | Finance reviewer |
| `verified_at` | TIMESTAMPTZ | Verification time |

## 3.17 payment_reconciliations

**Purpose:** Reconcile internal payment records with external statements.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `reconciliation_type` | VARCHAR(30) | Gateway / MPU / cash / bank / wallet |
| `provider_code` | VARCHAR(40) | Optional provider |
| `period_start` | TIMESTAMPTZ | Period start |
| `period_end` | TIMESTAMPTZ | Period end |
| `total_internal_amount` | NUMERIC(14,2) | Internal total |
| `total_external_amount` | NUMERIC(14,2) | External total |
| `difference_amount` | NUMERIC(14,2) | Difference |
| `status` | VARCHAR(20) | pending / matched / discrepancy / reviewed / closed |
| `performed_by` | UUID | User/system |
| `reviewed_by` | UUID | Reviewer |
| `performed_at` | TIMESTAMPTZ | Run time |
| `reviewed_at` | TIMESTAMPTZ | Review time |
| `notes` | TEXT | Notes |

A detailed reconciliation-item table may be considered later if line-level matching is required. It is not included in this 23-table inventory.

## 3.18 payment_status_history

**Purpose:** Preserve payment status transitions.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `payment_id` | UUID | FK to payments |
| `old_status` | VARCHAR(20) | Previous status |
| `new_status` | VARCHAR(20) | New status |
| `changed_by` | UUID | User/system |
| `reason` | TEXT | Reason |
| `changed_at` | TIMESTAMPTZ | Change time |

## 3.19 refund_requests

**Purpose:** Record manual refund requests.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `payment_id` | UUID | FK to payments |
| `requested_by` | UUID | Operations / Finance |
| `requested_amount` | NUMERIC(14,2) | Requested amount |
| `reason_code` | VARCHAR(50) | Refund reason |
| `reason_description` | TEXT | Details |
| `status` | VARCHAR(20) | pending / approved / rejected / processing / completed / failed |
| `submitted_at` | TIMESTAMPTZ | Submission time |
| `updated_at` | TIMESTAMPTZ | Update time |

### Refund Rules

- Refunds are manual-request based.
- Operations and Finance may submit requests according to permissions.
- Finance Officer alone approves refunds.
- The submitter cannot approve their own request.
- Partial refunds are allowed.
- Total successful refunds cannot exceed the original settled payment amount.
- Failed charging starts must follow the release/refund workflow.
- Do not assume every payment method supports automatic refunds.

## 3.20 refund_approvals

**Purpose:** Record refund approval decisions.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `refund_request_id` | UUID | FK to refund_requests |
| `approved_by` | UUID | Finance Officer |
| `decision` | VARCHAR(20) | approved / rejected / returned |
| `approved_amount` | NUMERIC(14,2) | Approved amount |
| `decision_notes` | TEXT | Notes |
| `decided_at` | TIMESTAMPTZ | Decision time |

## 3.21 refund_transactions

**Purpose:** Record actual refund execution.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `refund_request_id` | UUID | FK to refund_requests |
| `payment_id` | UUID | FK to payments |
| `refund_reference` | VARCHAR(100) | Unique reference |
| `refund_method` | VARCHAR(30) | Original method / wallet / approved transfer |
| `amount` | NUMERIC(14,2) | Refund amount |
| `provider_refund_id` | VARCHAR(150) | Provider reference |
| `status` | VARCHAR(20) | pending / processing / succeeded / failed |
| `executed_by` | UUID | Finance/system |
| `executed_at` | TIMESTAMPTZ | Execution time |
| `created_at` | TIMESTAMPTZ | Creation time |

Wallet refunds must create corresponding wallet ledger credit transactions.

## 3.22 refund_status_history

**Purpose:** Preserve refund status transitions.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `refund_request_id` | UUID | FK to refund_requests |
| `old_status` | VARCHAR(20) | Previous status |
| `new_status` | VARCHAR(20) | New status |
| `changed_by` | UUID | User/system |
| `reason` | TEXT | Reason |
| `changed_at` | TIMESTAMPTZ | Change time |

## 3.23 charging_payment_allocations

**Purpose:** Record who paid which portion of a charging session and through which method.

| Column | Proposed Type | Description |
|---|---|---|
| `id` | UUID | Primary Key |
| `session_id` | UUID | FK to charging_sessions |
| `payment_id` | UUID | FK to payments |
| `wallet_id` | UUID | FK to wallets, nullable for non-wallet methods |
| `payer_user_id` | UUID | FK to users |
| `payer_fleet_id` | UUID | FK to fleets |
| `payment_method_id` | UUID | FK to payment_methods |
| `payer_type` | VARCHAR(20) | driver / fleet |
| `amount_allocated` | NUMERIC(14,2) | Allocated amount |
| `amount_captured` | NUMERIC(14,2) | Captured amount |
| `amount_released` | NUMERIC(14,2) | Released amount |
| `allocation_status` | VARCHAR(20) | pending / held / captured / released / failed / refunded |
| `is_emergency_self_payment` | BOOLEAN | Emergency flag |
| `emergency_reason` | TEXT | Required emergency reason |
| `created_at` | TIMESTAMPTZ | Creation time |
| `updated_at` | TIMESTAMPTZ | Update time |

### Business Rules

- This table records detailed payer allocations.
- `wallet_id` is required only for wallet payment.
- Cash, KBZPay, and MPU allocations may have a NULL wallet ID.
- Split Payment creates separate allocations for Fleet and Driver.
- Record actual payer and payment method.
- Emergency self-payment applies only to the specific session.
- Do not change the Fleet's standing payment responsibility because of emergency self-payment.
- Module 05 `charging_session_payments` remains the session-level payment summary.

---

# 4. Relationship Design

| Parent | Child | Relationship |
|---|---|---|
| drivers | wallets | One-to-one under current policy |
| fleets | wallets | One-to-one under current policy |
| wallets | wallet_accounts | One-to-one initially |
| wallets | wallet_transactions | One-to-many |
| wallets | wallet_holds | One-to-many |
| wallet_holds | wallet_hold_transactions | One-to-many |
| wallets | wallet_adjustments | One-to-many |
| wallets | wallet_topup_requests | One-to-many |
| wallet_topup_requests | wallet_topup_approvals | One-to-many |
| wallet_topup_requests | wallet_topup_receipts | One-to-many |
| payment_methods | payments | One-to-many |
| payments | payment_gateway_transactions | One-to-many |
| payment_gateway_transactions | payment_gateway_webhooks | One-to-many |
| payments | mpu_terminal_transactions | One-to-many |
| cash_collections | cash_collection_records | One-to-many |
| payments | payment_status_history | One-to-many |
| payments | refund_requests | One-to-many |
| refund_requests | refund_approvals | One-to-many |
| refund_requests | refund_transactions | One-to-many |
| refund_requests | refund_status_history | One-to-many |
| charging_sessions | charging_payment_allocations | One-to-many |

---

# 5. ERD Diagram

```mermaid
erDiagram
    WALLETS ||--o{ WALLET_ACCOUNTS : contains
    WALLETS ||--o{ WALLET_TRANSACTIONS : posts
    WALLETS ||--o{ WALLET_HOLDS : reserves
    WALLET_HOLDS ||--o{ WALLET_HOLD_TRANSACTIONS : tracks
    WALLETS ||--o{ WALLET_ADJUSTMENTS : adjusts
    WALLETS ||--o{ WALLET_TOPUP_REQUESTS : receives
    WALLET_TOPUP_REQUESTS ||--o{ WALLET_TOPUP_APPROVALS : reviewed
    WALLET_TOPUP_REQUESTS ||--o{ WALLET_TOPUP_RECEIPTS : supports
    PAYMENT_METHODS ||--o{ PAYMENTS : uses
    PAYMENTS ||--o{ PAYMENT_GATEWAY_TRANSACTIONS : routes
    PAYMENT_GATEWAY_TRANSACTIONS ||--o{ PAYMENT_GATEWAY_WEBHOOKS : receives
    PAYMENTS ||--o{ MPU_TERMINAL_TRANSACTIONS : processes
    CASH_COLLECTIONS ||--o{ CASH_COLLECTION_RECORDS : groups
    PAYMENTS ||--o{ PAYMENT_STATUS_HISTORY : changes
    PAYMENTS ||--o{ REFUND_REQUESTS : may_refund
    REFUND_REQUESTS ||--o{ REFUND_APPROVALS : reviewed
    REFUND_REQUESTS ||--o{ REFUND_TRANSACTIONS : executes
    REFUND_REQUESTS ||--o{ REFUND_STATUS_HISTORY : tracks
    CHARGING_SESSIONS ||--o{ CHARGING_PAYMENT_ALLOCATIONS : allocates
    PAYMENTS ||--o{ CHARGING_PAYMENT_ALLOCATIONS : records
```

---

# 6. Wallet Accounting Rules

1. Wallet ledger is the financial source of truth.
2. Available balance must never become negative.
3. Holds reserve funds before charging.
4. Capture actual usage after charging.
5. Release unused amounts to the original payer.
6. Balance cache and ledger updates must be atomic.
7. Use database transactions and row-level locks.
8. Use idempotency keys to prevent duplicate payments.
9. Posted ledger entries must not be edited or deleted.
10. Corrections use compensating transactions.
11. Financial amounts use fixed-precision numeric types.
12. Every financial transaction must be auditable.

---

# 7. Payment Method Rules

## 7.1 Wallet

- Personal and Fleet Wallets are separate.
- Sufficient available balance is required.
- Create a hold before charging.
- Capture actual charging cost.
- Release unused funds to the original payer.

## 7.2 KBZPay

- KBZPay is the selected initial gateway.
- Test mode is used during development.
- Live mode is used when real payments begin.
- Verify provider callback authenticity.
- Verify payment amount and currency.
- Use idempotent callback processing.
- Do not trust client-side success assertions.
- Disable Test mode after production launch.

## 7.3 Bank Transfer and Cash Top-up

1. Finance Operator checks submitted evidence.
2. Finance Officer approves.
3. System credits the wallet.
4. Record the transaction in the wallet ledger.

## 7.4 Cash at Charging Site

- Site Attendant records cash collection.
- Finance Operator receives the collection immediately in the Cash Collection queue.
- No separate daily attendant cash report is required.
- Cash payment must be confirmed before charging starts.
- Finance performs verification and reconciliation.

## 7.5 MPU

- MPU is supported where terminal and merchant capabilities permit.
- Integration feasibility must be verified before implementation.
- Record terminal transaction references.
- Do not store prohibited cardholder information.

---

# 8. Fleet Payment Responsibility

Fleet payment policies:

- Company Pays
- Driver Pays
- Split Payment

## 8.1 Company Pays

- Company contribution is charged to Fleet Wallet.
- Company contribution cannot exceed the lower of available Company Wallet balance and Driver remaining allowance.
- Company-funded amount consumes the Driver allowance.

## 8.2 Driver Pays

- Driver pays under the configured Fleet policy.
- Driver personal contribution does not consume company allowance.

## 8.3 Split Payment

- Company and Driver portions are recorded separately.
- Company contribution is limited by Fleet Wallet availability and remaining allowance.
- Driver approval is required.
- Split calculation method remains to be finalized.

## 8.4 Emergency / Temporary Self-Payment

When the normal Fleet policy is Company Pays, a Fleet Driver may personally pay for one specific charging session when:

- Urgent charging is required.
- Company Wallet funds are insufficient.

Allowed methods:

1. Driver Personal Wallet
2. Personal KBZPay
3. Cash via Site Attendant
4. MPU where supported

Important rules:

- Applies only to the individual session.
- Does not change the Fleet's standing Company Pays policy.
- Record actual payer, payment method, company contribution, driver contribution, and emergency reason.
- The Driver cannot permanently change Fleet payment policy.

---

# 9. Refund Rules

- Refunds require manual requests.
- Operations and Finance may submit requests according to permissions.
- Finance Officer alone approves refunds.
- Request submitter cannot approve their own request.
- Partial refunds are allowed.
- Cumulative successful refunds cannot exceed the original settled amount.
- Refund to the original payment method where supported.
- Wallet refunds must create wallet ledger credit entries.
- Failed charging start must follow the correct release/refund workflow.
- Refund history must be retained.

---

# 10. Finance Access Control

| Actor | Access |
|---|---|
| Root Administrator | Global administration and oversight |
| Finance Operator | Top-up checking, cash queue, reconciliation preparation |
| Finance Officer | Top-up approval, refund approval, financial review |
| Operations | Operational payment outcome only; no financial ledger access |
| Site Attendant | Payment collection for assigned stations |
| Fleet Manager | Own Fleet Wallet and top-up requests |
| Driver | Own Personal Wallet and payment history |

**Important:** Operations must not access wallet balances, financial ledgers, revenue, or partner settlement details.

---

# 11. Recommended Indexes and Constraints

| Table | Recommended Index / Constraint |
|---|---|
| wallets | Unique wallet_code |
| wallets | Exactly one owner reference |
| wallet_accounts | Unique wallet_id + account_code |
| wallet_transactions | wallet_id + created_at |
| wallet_transactions | Unique idempotency key |
| wallet_holds | wallet_id + status |
| wallet_hold_transactions | Unique idempotency key |
| wallet_topup_requests | wallet_id + status + created_at |
| wallet_topup_approvals | topup_request_id + decided_at |
| payments | Unique payment_reference |
| payments | Unique idempotency key |
| payment_methods | Unique method_code |
| payment_gateway_transactions | Unique provider transaction ID within provider scope |
| payment_gateway_webhooks | Unique provider event ID within provider scope |
| mpu_terminal_transactions | Unique terminal transaction reference |
| cash_collections | Unique collection_reference |
| cash_collection_records | payment_id |
| payment_reconciliations | reconciliation_type + period |
| payment_status_history | payment_id + changed_at |
| refund_requests | payment_id + status |
| refund_transactions | Unique refund_reference |
| refund_status_history | refund_request_id + changed_at |
| charging_payment_allocations | session_id |

Financial constraints such as balance availability and cumulative refund limits must be enforced transactionally, not only through UI validation.

---

# 12. Cross-Module Dependencies

| Module | Dependency |
|---|---|
| Module 01 – Core System | User IDs, roles, permissions, audit actors |
| Module 02 – Station & Charger | Station references |
| Module 03 – Fleet & Driver | Wallet owners, allowances, payment responsibility |
| Module 05 – Charging Session & OCPP | Charging sessions, session payments |
| Module 06 – Operations & Maintenance | Attendant cash collection |
| Module 07 – Reports & Configuration | Gateway configuration and technical logs |

## Ownership Boundaries

- Module 04 owns wallets, payments, refunds, cash collections, and payer allocations.
- Module 03 owns Fleet allowance policy and allowance transactions.
- Module 05 owns `charging_session_payments` as the session-level summary.
- Module 04 owns `charging_payment_allocations` as detailed payer allocation.
- Module 07 owns payment gateway configuration and technical logs.
- Module 04 owns financial payment transaction facts.

---

# 13. Security and Audit Requirements

1. Encrypt gateway credentials.
2. Mask sensitive payment configuration in UI.
3. Never log payment secrets or access tokens.
4. Do not store PIN, CVV, full track data, or prohibited cardholder information.
5. Verify provider callbacks.
6. Enforce idempotency.
7. Apply least-privilege Finance permissions.
8. Enforce segregation of duties.
9. Operations must not access financial records.
10. Site Attendants can record payments only for assigned stations.
11. Fleet Managers can access only their own Fleet Wallet.
12. Drivers can access only their own Personal Wallet.
13. Preserve append-only financial ledger records.
14. Reconcile internal records against external statements.
15. Use transaction-safe locking for wallet spending and refunds.

---

# 14. Items Requiring Further Refinement

The following items require final implementation-level decisions:

1. Whether each wallet initially has one account or multiple accounting buckets.
2. Wallet hold expiry and retry policy.
3. Exact KBZPay callback verification and reversal behavior.
4. MPU POS integration capability and merchant requirements.
5. Cash collection batch grouping and verification procedure.
6. Whether reconciliation requires a separate line-item table.
7. Refund destination fallback if original payment method cannot accept refunds.
8. Wallet adjustment approval thresholds.
9. Split Payment calculation method.
10. Synchronization between wallet holds and Fleet allowance reservations.

The Split Payment calculation method is not yet confirmed. Do not implement an assumed proportional split without approval.

---

# 15. Review Status

**Module 04 – Design Review: Passed with Refinements.**

This document represents logical database design only.

The following have not yet been performed:

- SQL migrations
- Database creation
- Wallet implementation
- KBZPay integration
- MPU integration
- Payment reconciliation testing
- Financial security testing
- Load and concurrency testing

**Next Document:** Module 05 – Charging Session, Reservation & OCPP ERD Documentation.

---

**End of Module 04 Documentation**
