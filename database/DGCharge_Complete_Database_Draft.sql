-- DGCharge draft schema generated from seven source dictionaries.

BEGIN;

CREATE EXTENSION IF NOT EXISTS postgis;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE public."users" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "username" VARCHAR(100) UNIQUE,
  "phone" VARCHAR(30) UNIQUE,
  "email" VARCHAR(255) UNIQUE,
  "password_hash" TEXT,
  "status" VARCHAR(20),
  "phone_verified_at" TIMESTAMPTZ,
  "email_verified_at" TIMESTAMPTZ,
  "last_login_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now(),
  "deleted_at" TIMESTAMPTZ
);

CREATE TABLE public."user_profiles" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID UNIQUE,
  "full_name" VARCHAR(200) NOT NULL,
  "profile_photo" TEXT,
  "date_of_birth" DATE,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."user_preferences" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID UNIQUE,
  "language" VARCHAR(10),
  "timezone" VARCHAR(50),
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."user_status_history" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID,
  "old_status" VARCHAR(20),
  "new_status" VARCHAR(20),
  "reason" TEXT,
  "changed_by" UUID,
  "changed_at" TIMESTAMPTZ
);

CREATE TABLE public."roles" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "role_code" VARCHAR(50) UNIQUE,
  "role_name" VARCHAR(100) NOT NULL,
  "description" TEXT,
  "is_system_role" BOOLEAN,
  "status" VARCHAR(20),
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."permissions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "permission_code" VARCHAR(100) UNIQUE,
  "module_code" VARCHAR(50),
  "action_code" VARCHAR(50),
  "description" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."role_permissions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "role_id" UUID,
  "permission_id" UUID,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."user_roles" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID,
  "role_id" UUID,
  "assigned_by" UUID,
  "assigned_at" TIMESTAMPTZ,
  "expires_at" TIMESTAMPTZ
);

CREATE TABLE public."user_permission_overrides" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID,
  "permission_id" UUID,
  "effect" VARCHAR(10),
  "reason" TEXT NOT NULL,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "expires_at" TIMESTAMPTZ
);

CREATE TABLE public."user_station_assignments" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID,
  "station_id" UUID,
  "assigned_by" UUID,
  "assigned_at" TIMESTAMPTZ,
  "revoked_at" TIMESTAMPTZ
);

CREATE TABLE public."user_fleet_assignments" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID,
  "fleet_id" UUID,
  "assigned_by" UUID,
  "assigned_at" TIMESTAMPTZ,
  "revoked_at" TIMESTAMPTZ
);

CREATE TABLE public."user_sessions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID,
  "device_id" UUID,
  "refresh_token_hash" TEXT,
  "ip_address" INET,
  "user_agent" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "expires_at" TIMESTAMPTZ,
  "revoked_at" TIMESTAMPTZ,
  "last_used_at" TIMESTAMPTZ
);

CREATE TABLE public."user_devices" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID,
  "device_identifier" VARCHAR(255) UNIQUE,
  "device_name" VARCHAR(150),
  "platform" VARCHAR(30),
  "trusted_at" TIMESTAMPTZ,
  "trust_expires_at" TIMESTAMPTZ,
  "revoked_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."device_credentials" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "device_id" UUID,
  "public_key" TEXT,
  "key_algorithm" VARCHAR(50),
  "key_fingerprint" VARCHAR(255) UNIQUE,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "revoked_at" TIMESTAMPTZ
);

CREATE TABLE public."otp_verifications" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID,
  "phone" VARCHAR(30),
  "otp_hash" TEXT,
  "purpose" VARCHAR(50),
  "expires_at" TIMESTAMPTZ,
  "verified_at" TIMESTAMPTZ,
  "attempt_count" INTEGER,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."login_history" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID,
  "device_id" UUID,
  "event_type" VARCHAR(30),
  "ip_address" INET,
  "user_agent" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."security_events" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID,
  "device_id" UUID,
  "event_type" VARCHAR(60),
  "severity" VARCHAR(20),
  "description" TEXT,
  "ip_address" INET,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."password_reset_tokens" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID,
  "token_hash" TEXT,
  "expires_at" TIMESTAMPTZ,
  "used_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."audit_logs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "actor_user_id" UUID,
  "action" VARCHAR(100),
  "entity_type" VARCHAR(100),
  "entity_id" UUID,
  "old_values" JSONB,
  "new_values" JSONB,
  "ip_address" INET,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."stations" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "station_code" VARCHAR(50) UNIQUE,
  "station_name" VARCHAR(200) NOT NULL,
  "ownership_type" VARCHAR(20),
  "partner_id" UUID,
  "status" VARCHAR(20),
  "location" GEOGRAPHY(Point, 4326),
  "description" TEXT,
  "created_by" UUID,
  "updated_by" UUID,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now(),
  "deleted_at" TIMESTAMPTZ
);

CREATE TABLE public."station_addresses" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "station_id" UUID,
  "address_line" TEXT,
  "city" VARCHAR(100),
  "region" VARCHAR(100),
  "postal_code" VARCHAR(30),
  "country_code" CHAR(2),
  "latitude" NUMERIC(10,7),
  "longitude" NUMERIC(10,7),
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."station_photos" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "station_id" UUID,
  "file_url" TEXT,
  "caption" VARCHAR(255),
  "display_order" INTEGER,
  "is_primary" BOOLEAN,
  "uploaded_by" UUID,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."station_operating_hours" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "station_id" UUID,
  "day_of_week" SMALLINT,
  "opens_at" TIME,
  "closes_at" TIME,
  "is_closed" BOOLEAN,
  "valid_from" DATE,
  "valid_to" DATE,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."station_partners" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "partner_code" VARCHAR(50) UNIQUE,
  "partner_name" VARCHAR(200) NOT NULL,
  "contact_person" VARCHAR(150),
  "phone" VARCHAR(30),
  "email" VARCHAR(255),
  "address" TEXT,
  "status" VARCHAR(20),
  "notes" TEXT,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."station_ownership_history" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "station_id" UUID,
  "old_ownership_type" VARCHAR(20),
  "old_partner_id" UUID,
  "new_ownership_type" VARCHAR(20),
  "new_partner_id" UUID,
  "effective_from" TIMESTAMPTZ,
  "effective_to" TIMESTAMPTZ,
  "changed_by" UUID,
  "change_reason" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."chargers" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "station_id" UUID,
  "charger_code" VARCHAR(100) UNIQUE,
  "charger_name" VARCHAR(150),
  "vendor" VARCHAR(150),
  "model" VARCHAR(150),
  "serial_number" VARCHAR(150) UNIQUE,
  "ocpp_version" VARCHAR(20),
  "max_power_kw" NUMERIC(10,3),
  "manual_status" VARCHAR(30),
  "installed_at" DATE,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now(),
  "deleted_at" TIMESTAMPTZ
);

CREATE TABLE public."connectors" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "charger_id" UUID,
  "connector_number" INTEGER,
  "connector_type" VARCHAR(50),
  "power_type" VARCHAR(20),
  "max_power_kw" NUMERIC(10,3),
  "ocpp_connector_id" INTEGER,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."evses" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "charger_id" UUID,
  "evse_number" INTEGER,
  "status" VARCHAR(30),
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."evse_connector_mappings" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "evse_id" UUID,
  "connector_id" UUID,
  "evse_connector_number" INTEGER,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."charger_status_history" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "charger_id" UUID,
  "status" VARCHAR(30),
  "error_code" VARCHAR(100),
  "info" TEXT,
  "source_protocol" VARCHAR(20),
  "reported_at" TIMESTAMPTZ,
  "received_at" TIMESTAMPTZ
);

CREATE TABLE public."connector_status_history" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "connector_id" UUID,
  "status" VARCHAR(30),
  "error_code" VARCHAR(100),
  "source_protocol" VARCHAR(20),
  "reported_at" TIMESTAMPTZ,
  "received_at" TIMESTAMPTZ
);

CREATE TABLE public."tariffs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tariff_code" VARCHAR(50) UNIQUE,
  "tariff_name" VARCHAR(150) NOT NULL,
  "currency_code" CHAR(3) DEFAULT 'MMK' CHECK (currency_code = 'MMK'),
  "price_per_kwh" NUMERIC(14,4),
  "status" VARCHAR(20),
  "description" TEXT,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."station_tariffs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "station_id" UUID,
  "tariff_id" UUID,
  "effective_from" TIMESTAMPTZ,
  "effective_to" TIMESTAMPTZ,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."connector_tariffs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "connector_id" UUID,
  "tariff_id" UUID,
  "effective_from" TIMESTAMPTZ,
  "effective_to" TIMESTAMPTZ,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."station_revenue_share_agreements" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "station_id" UUID,
  "partner_id" UUID,
  "agreement_code" VARCHAR(80) UNIQUE,
  "partner_share_percent" NUMERIC(7,4),
  "dgcharge_share_percent" NUMERIC(7,4),
  "effective_from" TIMESTAMPTZ,
  "effective_to" TIMESTAMPTZ,
  "status" VARCHAR(20),
  "created_by" UUID,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."station_revenue_share_transactions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "agreement_id" UUID,
  "session_id" UUID,
  "station_id" UUID,
  "partner_id" UUID,
  "gross_charging_amount" BIGINT,
  "partner_share_percent_snapshot" NUMERIC(7,4),
  "dgcharge_share_percent_snapshot" NUMERIC(7,4),
  "partner_share_amount" BIGINT,
  "dgcharge_share_amount" BIGINT,
  "currency_code" CHAR(3) DEFAULT 'MMK' CHECK (currency_code = 'MMK'),
  "calculated_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."fleets" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "fleet_code" VARCHAR(50) UNIQUE,
  "company_name" VARCHAR(200) NOT NULL,
  "company_phone" VARCHAR(30),
  "company_email" VARCHAR(255),
  "company_address" TEXT,
  "status" VARCHAR(20),
  "notes" TEXT,
  "created_by" UUID,
  "updated_by" UUID,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now(),
  "deleted_at" TIMESTAMPTZ
);

CREATE TABLE public."fleet_managers" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "fleet_id" UUID UNIQUE,
  "user_id" UUID,
  "assigned_by" UUID,
  "effective_from" TIMESTAMPTZ,
  "effective_to" TIMESTAMPTZ,
  "is_active" BOOLEAN,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."drivers" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID UNIQUE,
  "driver_type" VARCHAR(20),
  "driver_status" VARCHAR(20),
  "registered_at" TIMESTAMPTZ,
  "deactivated_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."driver_profiles" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "driver_id" UUID UNIQUE,
  "date_of_birth" DATE,
  "profile_photo_url" TEXT,
  "emergency_contact_name" VARCHAR(150),
  "emergency_contact_phone" VARCHAR(30),
  "address" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."fleet_driver_memberships" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "fleet_id" UUID,
  "driver_id" UUID,
  "membership_status" VARCHAR(20),
  "effective_from" TIMESTAMPTZ,
  "effective_to" TIMESTAMPTZ,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."driver_closure_requests" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "driver_id" UUID,
  "requested_at" TIMESTAMPTZ,
  "reason" TEXT,
  "status" VARCHAR(20),
  "reviewed_by" UUID,
  "reviewed_at" TIMESTAMPTZ,
  "review_notes" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."driver_reactivation_requests" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "driver_id" UUID,
  "requested_at" TIMESTAMPTZ,
  "reason" TEXT,
  "status" VARCHAR(20),
  "reviewed_by" UUID,
  "reviewed_at" TIMESTAMPTZ,
  "review_notes" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."vehicles" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "plate_number" VARCHAR(50) NOT NULL UNIQUE,
  "brand" VARCHAR(100),
  "model" VARCHAR(100),
  "owner_type" VARCHAR(20),
  "owner_driver_id" UUID,
  "owner_fleet_id" UUID,
  "status" VARCHAR(20),
  "created_by" UUID,
  "updated_by" UUID,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now(),
  "deleted_at" TIMESTAMPTZ
);

CREATE TABLE public."vehicle_ownership_history" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "vehicle_id" UUID,
  "old_owner_type" VARCHAR(20),
  "old_owner_driver_id" UUID,
  "old_owner_fleet_id" UUID,
  "new_owner_type" VARCHAR(20),
  "new_owner_driver_id" UUID,
  "new_owner_fleet_id" UUID,
  "effective_from" TIMESTAMPTZ,
  "changed_by" UUID,
  "change_reason" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."vehicle_driver_assignments" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "vehicle_id" UUID,
  "driver_id" UUID,
  "assigned_by" UUID,
  "effective_from" TIMESTAMPTZ,
  "effective_to" TIMESTAMPTZ,
  "is_active" BOOLEAN,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."vehicle_status_history" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "vehicle_id" UUID,
  "old_status" VARCHAR(20),
  "new_status" VARCHAR(20),
  "changed_by" UUID,
  "change_reason" TEXT,
  "changed_at" TIMESTAMPTZ
);

CREATE TABLE public."fleet_allowances" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "fleet_id" UUID,
  "driver_id" UUID,
  "allowance_name" VARCHAR(120),
  "period_type" VARCHAR(20),
  "allowance_amount" BIGINT,
  "currency_code" CHAR(3) DEFAULT 'MMK' CHECK (currency_code = 'MMK'),
  "carryover_policy" VARCHAR(20),
  "effective_from" TIMESTAMPTZ,
  "effective_to" TIMESTAMPTZ,
  "status" VARCHAR(20),
  "created_by" UUID,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."fleet_allowance_periods" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "allowance_id" UUID,
  "period_start" TIMESTAMPTZ,
  "period_end" TIMESTAMPTZ,
  "opening_amount" BIGINT,
  "carried_in_amount" BIGINT,
  "used_amount" BIGINT,
  "adjustment_amount" BIGINT,
  "closing_amount" BIGINT,
  "status" VARCHAR(20),
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."fleet_allowance_transactions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "allowance_id" UUID,
  "allowance_period_id" UUID,
  "driver_id" UUID,
  "session_id" UUID,
  "transaction_type" VARCHAR(30),
  "amount" BIGINT,
  "reference_type" VARCHAR(50),
  "reference_id" UUID,
  "description" TEXT,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."fleet_allowance_carryovers" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "allowance_id" UUID,
  "source_period_id" UUID,
  "target_period_id" UUID,
  "carryover_amount" BIGINT,
  "policy_snapshot" VARCHAR(20),
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."wallets" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "wallet_code" VARCHAR(50) UNIQUE,
  "wallet_type" VARCHAR(20),
  "owner_driver_id" UUID,
  "owner_fleet_id" UUID,
  "currency_code" CHAR(3) DEFAULT 'MMK' CHECK (currency_code = 'MMK'),
  "status" VARCHAR(20),
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now(),
  "closed_at" TIMESTAMPTZ
);

CREATE TABLE public."wallet_accounts" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "wallet_id" UUID,
  "account_code" VARCHAR(30),
  "available_balance" BIGINT,
  "held_balance" BIGINT,
  "ledger_balance" BIGINT,
  "currency_code" CHAR(3) DEFAULT 'MMK' CHECK (currency_code = 'MMK'),
  "status" VARCHAR(20),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."wallet_transactions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "wallet_id" UUID,
  "wallet_account_id" UUID,
  "transaction_type" VARCHAR(30),
  "direction" VARCHAR(10),
  "amount" BIGINT,
  "balance_before" BIGINT,
  "balance_after" BIGINT,
  "reference_type" VARCHAR(50),
  "reference_id" UUID,
  "idempotency_key" VARCHAR(120),
  "description" TEXT,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."wallet_holds" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "wallet_id" UUID,
  "wallet_account_id" UUID,
  "session_id" UUID,
  "payment_id" UUID,
  "hold_amount" BIGINT,
  "captured_amount" BIGINT,
  "released_amount" BIGINT,
  "status" VARCHAR(20),
  "expires_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."wallet_hold_transactions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "wallet_hold_id" UUID,
  "event_type" VARCHAR(30),
  "amount" BIGINT,
  "reference_id" UUID,
  "idempotency_key" VARCHAR(120),
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."wallet_adjustments" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "wallet_id" UUID,
  "adjustment_type" VARCHAR(20),
  "amount" BIGINT,
  "reason" TEXT NOT NULL,
  "status" VARCHAR(20),
  "requested_by" UUID,
  "approved_by" UUID,
  "approved_at" TIMESTAMPTZ,
  "wallet_transaction_id" UUID,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."wallet_topup_requests" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "wallet_id" UUID,
  "requested_by" UUID,
  "amount" BIGINT,
  "payment_method_id" UUID,
  "request_channel" VARCHAR(30),
  "status" VARCHAR(20),
  "external_reference" VARCHAR(120),
  "notes" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."wallet_topup_approvals" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "topup_request_id" UUID,
  "reviewed_by" UUID,
  "decision" VARCHAR(20),
  "decision_notes" TEXT,
  "decided_at" TIMESTAMPTZ
);

CREATE TABLE public."wallet_topup_receipts" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "topup_request_id" UUID,
  "file_url" TEXT,
  "receipt_reference" VARCHAR(120),
  "uploaded_by" UUID,
  "uploaded_at" TIMESTAMPTZ,
  "verification_status" VARCHAR(20)
);

CREATE TABLE public."payments" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "payment_reference" VARCHAR(80) UNIQUE,
  "payment_type" VARCHAR(30),
  "payer_user_id" UUID,
  "payer_fleet_id" UUID,
  "session_id" UUID,
  "topup_request_id" UUID,
  "amount" BIGINT,
  "currency_code" CHAR(3) DEFAULT 'MMK' CHECK (currency_code = 'MMK'),
  "payment_method_id" UUID,
  "status" VARCHAR(20),
  "idempotency_key" VARCHAR(120),
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."payment_methods" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "method_code" VARCHAR(30),
  "method_name" VARCHAR(80),
  "method_category" VARCHAR(30),
  "is_enabled" BOOLEAN,
  "requires_online_verification" BOOLEAN,
  "supported_for_topup" BOOLEAN,
  "supported_for_charging" BOOLEAN,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."payment_gateway_transactions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "payment_id" UUID,
  "provider_code" VARCHAR(40),
  "provider_transaction_id" VARCHAR(150),
  "merchant_reference" VARCHAR(120),
  "request_amount" BIGINT,
  "confirmed_amount" BIGINT,
  "currency_code" CHAR(3) DEFAULT 'MMK' CHECK (currency_code = 'MMK'),
  "status" VARCHAR(30),
  "request_payload_ref" TEXT,
  "response_payload_ref" TEXT,
  "confirmed_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."payment_gateway_webhooks" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "provider_code" VARCHAR(40),
  "provider_event_id" VARCHAR(150),
  "provider_transaction_id" VARCHAR(150),
  "event_type" VARCHAR(80),
  "signature_valid" BOOLEAN,
  "payload_reference" TEXT,
  "processing_status" VARCHAR(20),
  "received_at" TIMESTAMPTZ,
  "processed_at" TIMESTAMPTZ,
  "failure_reason" TEXT
);

CREATE TABLE public."mpu_terminal_transactions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "payment_id" UUID,
  "terminal_id" VARCHAR(100),
  "merchant_id" VARCHAR(100),
  "terminal_transaction_ref" VARCHAR(150),
  "amount" BIGINT,
  "currency_code" CHAR(3) DEFAULT 'MMK' CHECK (currency_code = 'MMK'),
  "status" VARCHAR(30),
  "authorization_code" VARCHAR(80),
  "processed_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."cash_collections" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "collection_reference" VARCHAR(80) UNIQUE,
  "station_id" UUID,
  "collected_by" UUID,
  "assigned_finance_operator_id" UUID,
  "total_reported_amount" BIGINT,
  "total_verified_amount" BIGINT,
  "status" VARCHAR(20),
  "opened_at" TIMESTAMPTZ,
  "closed_at" TIMESTAMPTZ
);

CREATE TABLE public."cash_collection_records" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "cash_collection_id" UUID,
  "payment_id" UUID,
  "session_id" UUID,
  "payer_user_id" UUID,
  "collected_by" UUID,
  "amount" BIGINT,
  "currency_code" CHAR(3) DEFAULT 'MMK' CHECK (currency_code = 'MMK'),
  "receipt_reference" VARCHAR(100),
  "status" VARCHAR(20),
  "collected_at" TIMESTAMPTZ,
  "verified_by" UUID,
  "verified_at" TIMESTAMPTZ
);

CREATE TABLE public."payment_reconciliations" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "reconciliation_type" VARCHAR(30),
  "provider_code" VARCHAR(40),
  "period_start" TIMESTAMPTZ,
  "period_end" TIMESTAMPTZ,
  "total_internal_amount" BIGINT,
  "total_external_amount" BIGINT,
  "difference_amount" BIGINT,
  "status" VARCHAR(20),
  "performed_by" UUID,
  "reviewed_by" UUID,
  "performed_at" TIMESTAMPTZ,
  "reviewed_at" TIMESTAMPTZ,
  "notes" TEXT
);

CREATE TABLE public."payment_status_history" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "payment_id" UUID,
  "old_status" VARCHAR(20),
  "new_status" VARCHAR(20),
  "changed_by" UUID,
  "reason" TEXT,
  "changed_at" TIMESTAMPTZ
);

CREATE TABLE public."refund_requests" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "payment_id" UUID,
  "requested_by" UUID,
  "requested_amount" BIGINT,
  "reason_code" VARCHAR(50),
  "reason_description" TEXT,
  "status" VARCHAR(20),
  "submitted_at" TIMESTAMPTZ,
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."refund_approvals" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "refund_request_id" UUID,
  "approved_by" UUID,
  "decision" VARCHAR(20),
  "approved_amount" BIGINT,
  "decision_notes" TEXT,
  "decided_at" TIMESTAMPTZ
);

CREATE TABLE public."refund_transactions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "refund_request_id" UUID,
  "payment_id" UUID,
  "refund_reference" VARCHAR(100) UNIQUE,
  "refund_method" VARCHAR(30),
  "amount" BIGINT,
  "provider_refund_id" VARCHAR(150),
  "status" VARCHAR(20),
  "executed_by" UUID,
  "executed_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."refund_status_history" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "refund_request_id" UUID,
  "old_status" VARCHAR(20),
  "new_status" VARCHAR(20),
  "changed_by" UUID,
  "reason" TEXT,
  "changed_at" TIMESTAMPTZ
);

CREATE TABLE public."charging_payment_allocations" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "session_id" UUID,
  "payment_id" UUID,
  "wallet_id" UUID,
  "payer_user_id" UUID,
  "payer_fleet_id" UUID,
  "payment_method_id" UUID,
  "payer_type" VARCHAR(20),
  "amount_allocated" BIGINT,
  "amount_captured" BIGINT,
  "amount_released" BIGINT,
  "allocation_status" VARCHAR(20),
  "is_emergency_self_payment" BOOLEAN,
  "emergency_reason" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."charging_sessions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "session_reference" VARCHAR(80) UNIQUE,
  "driver_id" UUID,
  "vehicle_id" UUID,
  "station_id" UUID,
  "charger_id" UUID,
  "connector_id" UUID,
  "reservation_id" UUID,
  "started_by" UUID,
  "start_type" VARCHAR(20),
  "session_status" VARCHAR(20),
  "target_type" VARCHAR(20),
  "target_amount" BIGINT,
  "target_energy_kwh" NUMERIC(12,3),
  "start_meter_kwh" NUMERIC(14,3),
  "end_meter_kwh" NUMERIC(14,3),
  "energy_consumed_kwh" NUMERIC(14,3),
  "estimated_cost" BIGINT,
  "final_cost" BIGINT,
  "currency_code" CHAR(3) DEFAULT 'MMK' CHECK (currency_code = 'MMK'),
  "started_at" TIMESTAMPTZ,
  "ended_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."charging_session_status_history" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "session_id" UUID,
  "old_status" VARCHAR(20),
  "new_status" VARCHAR(20),
  "changed_by" UUID,
  "source" VARCHAR(30),
  "reason" TEXT,
  "changed_at" TIMESTAMPTZ
);

CREATE TABLE public."charging_session_tariffs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "session_id" UUID,
  "station_tariff_id" UUID,
  "connector_tariff_id" UUID,
  "tariff_name_snapshot" VARCHAR(120),
  "price_per_kwh" BIGINT,
  "currency_code" CHAR(3) DEFAULT 'MMK' CHECK (currency_code = 'MMK'),
  "effective_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."charging_session_payments" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "session_id" UUID,
  "total_prepaid_amount" BIGINT,
  "total_captured_amount" BIGINT,
  "total_released_amount" BIGINT,
  "currency_code" CHAR(3) DEFAULT 'MMK' CHECK (currency_code = 'MMK'),
  "payment_status" VARCHAR(20),
  "settled_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."charging_meter_values" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "session_id" UUID,
  "connector_id" UUID,
  "measurand" VARCHAR(60),
  "value" NUMERIC(18,6),
  "unit" VARCHAR(20),
  "phase" VARCHAR(10),
  "context" VARCHAR(40),
  "source_protocol" VARCHAR(10),
  "source_timestamp" TIMESTAMPTZ,
  "received_at" TIMESTAMPTZ
);

CREATE TABLE public."charging_session_events" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "session_id" UUID,
  "event_type" VARCHAR(60),
  "event_source" VARCHAR(30),
  "event_payload" JSONB,
  "description" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."charging_session_receipts" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "receipt_reference" VARCHAR(80) UNIQUE,
  "session_id" UUID UNIQUE,
  "driver_id" UUID,
  "file_reference" TEXT,
  "energy_consumed_kwh" NUMERIC(14,3),
  "total_amount" BIGINT,
  "currency_code" CHAR(3) DEFAULT 'MMK' CHECK (currency_code = 'MMK'),
  "issued_at" TIMESTAMPTZ
);

CREATE TABLE public."reservations" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "reservation_reference" VARCHAR(80) UNIQUE,
  "driver_id" UUID,
  "vehicle_id" UUID,
  "station_id" UUID,
  "charger_id" UUID,
  "connector_id" UUID,
  "reservation_status" VARCHAR(20),
  "reserved_for" TIMESTAMPTZ,
  "arrived_at" TIMESTAMPTZ,
  "session_id" UUID,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."reservation_status_history" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "reservation_id" UUID,
  "old_status" VARCHAR(20),
  "new_status" VARCHAR(20),
  "changed_by" UUID,
  "reason" TEXT,
  "changed_at" TIMESTAMPTZ
);

CREATE TABLE public."ocpp_chargers" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "charger_id" UUID UNIQUE,
  "identity" VARCHAR(150),
  "protocol_version_id" UUID,
  "connection_status" VARCHAR(20),
  "registration_status" VARCHAR(20),
  "last_connected_at" TIMESTAMPTZ,
  "last_disconnected_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."ocpp_connections" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "ocpp_charger_id" UUID,
  "connection_id" VARCHAR(120) UNIQUE,
  "remote_address" INET,
  "connection_status" VARCHAR(20),
  "connected_at" TIMESTAMPTZ,
  "disconnected_at" TIMESTAMPTZ,
  "disconnect_reason" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."ocpp_messages" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "ocpp_charger_id" UUID,
  "connection_id" UUID,
  "message_id" VARCHAR(120),
  "message_type" VARCHAR(20),
  "action" VARCHAR(80),
  "direction" VARCHAR(10),
  "protocol_version" VARCHAR(10),
  "payload_reference" TEXT,
  "processing_status" VARCHAR(20),
  "received_at" TIMESTAMPTZ,
  "processed_at" TIMESTAMPTZ
);

CREATE TABLE public."ocpp_command_queue" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "ocpp_charger_id" UUID,
  "session_id" UUID,
  "command_type" VARCHAR(80),
  "command_payload" JSONB,
  "priority" SMALLINT,
  "status" VARCHAR(20),
  "idempotency_key" VARCHAR(120),
  "expires_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "sent_at" TIMESTAMPTZ
);

CREATE TABLE public."ocpp_command_results" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "command_id" UUID,
  "message_id" VARCHAR(120),
  "result_status" VARCHAR(30),
  "response_payload" JSONB,
  "error_code" VARCHAR(80),
  "error_description" TEXT,
  "received_at" TIMESTAMPTZ
);

CREATE TABLE public."ocpp_protocol_versions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "protocol_code" VARCHAR(20),
  "protocol_name" VARCHAR(80),
  "is_enabled" BOOLEAN,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."ocpp_fault_events" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "ocpp_charger_id" UUID,
  "session_id" UUID,
  "fault_code" VARCHAR(100),
  "fault_category" VARCHAR(50),
  "severity" VARCHAR(20),
  "description" TEXT,
  "source_message_id" UUID,
  "occurred_at" TIMESTAMPTZ,
  "resolved_at" TIMESTAMPTZ
);

CREATE TABLE public."ocpp16_transactions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "ocpp_charger_id" UUID,
  "session_id" UUID,
  "connector_id" UUID,
  "protocol_transaction_id" BIGINT,
  "id_tag_reference" VARCHAR(100),
  "start_meter_wh" NUMERIC(18,3),
  "stop_meter_wh" NUMERIC(18,3),
  "started_at" TIMESTAMPTZ,
  "stopped_at" TIMESTAMPTZ,
  "stop_reason" VARCHAR(50)
);

CREATE TABLE public."ocpp16_meter_values" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "ocpp_charger_id" UUID,
  "transaction_id" UUID,
  "connector_id" UUID,
  "meter_timestamp" TIMESTAMPTZ,
  "sampled_values" JSONB,
  "received_at" TIMESTAMPTZ
);

CREATE TABLE public."ocpp16_status_notifications" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "ocpp_charger_id" UUID,
  "connector_id" UUID,
  "connector_status" VARCHAR(40),
  "error_code" VARCHAR(80),
  "info" TEXT,
  "status_timestamp" TIMESTAMPTZ,
  "received_at" TIMESTAMPTZ
);

CREATE TABLE public."ocpp16_boot_notifications" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "ocpp_charger_id" UUID,
  "charge_point_vendor" VARCHAR(100),
  "charge_point_model" VARCHAR(100),
  "firmware_version" VARCHAR(100),
  "serial_number" VARCHAR(120),
  "registration_status" VARCHAR(20),
  "interval_seconds" INTEGER,
  "booted_at" TIMESTAMPTZ
);

CREATE TABLE public."ocpp16_heartbeats" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "ocpp_charger_id" UUID,
  "received_at" TIMESTAMPTZ,
  "charger_timestamp" TIMESTAMPTZ,
  "server_timestamp" TIMESTAMPTZ
);

CREATE TABLE public."ocpp16_authorization_events" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "ocpp_charger_id" UUID,
  "session_id" UUID,
  "id_tag_reference" VARCHAR(100),
  "authorization_status" VARCHAR(30),
  "event_timestamp" TIMESTAMPTZ
);

CREATE TABLE public."ocpp201_transactions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "ocpp_charger_id" UUID,
  "session_id" UUID,
  "evse_id" INTEGER,
  "connector_id" UUID,
  "protocol_transaction_id" VARCHAR(150),
  "started_at" TIMESTAMPTZ,
  "ended_at" TIMESTAMPTZ,
  "transaction_state" VARCHAR(30),
  "stopped_reason" VARCHAR(50)
);

CREATE TABLE public."ocpp201_transaction_events" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "transaction_id" UUID,
  "event_sequence" INTEGER,
  "event_type" VARCHAR(50),
  "trigger_reason" VARCHAR(50),
  "event_timestamp" TIMESTAMPTZ,
  "event_payload" JSONB
);

CREATE TABLE public."ocpp201_meter_values" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "ocpp_charger_id" UUID,
  "transaction_id" UUID,
  "evse_id" INTEGER,
  "connector_id" UUID,
  "meter_timestamp" TIMESTAMPTZ,
  "sampled_values" JSONB,
  "received_at" TIMESTAMPTZ
);

CREATE TABLE public."ocpp201_status_notifications" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "ocpp_charger_id" UUID,
  "evse_id" INTEGER,
  "connector_id" UUID,
  "connector_status" VARCHAR(40),
  "timestamp" TIMESTAMPTZ,
  "received_at" TIMESTAMPTZ
);

CREATE TABLE public."ocpp201_notify_events" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "ocpp_charger_id" UUID,
  "component_name" VARCHAR(120),
  "event_name" VARCHAR(120),
  "event_type" VARCHAR(50),
  "severity" VARCHAR(30),
  "actual_value" TEXT,
  "event_timestamp" TIMESTAMPTZ,
  "event_payload" JSONB
);

CREATE TABLE public."ocpp201_device_models" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "ocpp_charger_id" UUID,
  "model_version" VARCHAR(50),
  "retrieved_at" TIMESTAMPTZ,
  "model_reference" TEXT
);

CREATE TABLE public."ocpp201_variables" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "ocpp_charger_id" UUID,
  "component_name" VARCHAR(120),
  "variable_name" VARCHAR(120),
  "variable_instance" VARCHAR(120),
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."ocpp201_variable_attributes" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "variable_id" UUID,
  "attribute_type" VARCHAR(30),
  "attribute_value" TEXT,
  "mutability" VARCHAR(30),
  "persistent" BOOLEAN,
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."ocpp201_security_events" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "ocpp_charger_id" UUID,
  "event_type" VARCHAR(80),
  "criticality" VARCHAR(30),
  "description" TEXT,
  "event_timestamp" TIMESTAMPTZ,
  "received_at" TIMESTAMPTZ
);

CREATE TABLE public."site_attendants" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID UNIQUE,
  "employee_code" VARCHAR(50),
  "employment_status" VARCHAR(20),
  "joined_at" DATE,
  "notes" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."attendant_station_assignments" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "attendant_id" UUID,
  "station_id" UUID,
  "assigned_by" UUID,
  "assigned_at" TIMESTAMPTZ,
  "is_active" BOOLEAN,
  "ended_at" TIMESTAMPTZ,
  "notes" TEXT
);

CREATE TABLE public."attendant_approval_logs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "session_id" UUID,
  "attendant_id" UUID,
  "station_id" UUID,
  "approval_status" VARCHAR(20),
  "driver_verified" BOOLEAN,
  "vehicle_plate_verified" BOOLEAN,
  "connector_checked" BOOLEAN,
  "payment_checked" BOOLEAN,
  "rejection_reason" TEXT,
  "approved_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."attendant_session_actions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "session_id" UUID,
  "attendant_id" UUID,
  "station_id" UUID,
  "action_type" VARCHAR(40),
  "action_result" VARCHAR(30),
  "action_reason" TEXT,
  "related_reference" VARCHAR(120),
  "performed_at" TIMESTAMPTZ
);

CREATE TABLE public."attendant_meter_readings" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "session_id" UUID,
  "attendant_id" UUID,
  "station_id" UUID,
  "charger_id" UUID,
  "connector_id" UUID,
  "reading_type" VARCHAR(20),
  "meter_value_kwh" NUMERIC(14,3),
  "reading_timestamp" TIMESTAMPTZ,
  "notes" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."attendant_meter_photos" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "meter_reading_id" UUID,
  "file_reference" TEXT,
  "original_filename" VARCHAR(255),
  "mime_type" VARCHAR(100),
  "file_size_bytes" BIGINT,
  "uploaded_by" UUID,
  "uploaded_at" TIMESTAMPTZ
);

CREATE TABLE public."operational_alerts" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "alert_reference" VARCHAR(80) UNIQUE,
  "station_id" UUID,
  "charger_id" UUID,
  "connector_id" UUID,
  "session_id" UUID,
  "alert_type" VARCHAR(50),
  "severity" VARCHAR(20),
  "title" VARCHAR(150),
  "description" TEXT,
  "alert_status" VARCHAR(20),
  "detected_at" TIMESTAMPTZ,
  "resolved_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."alert_status_history" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "alert_id" UUID,
  "old_status" VARCHAR(20),
  "new_status" VARCHAR(20),
  "changed_by" UUID,
  "resolution_notes" TEXT,
  "changed_at" TIMESTAMPTZ
);

CREATE TABLE public."station_operational_status" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "station_id" UUID UNIQUE,
  "operational_status" VARCHAR(30),
  "total_chargers" INTEGER,
  "online_chargers" INTEGER,
  "available_connectors" INTEGER,
  "faulted_connectors" INTEGER,
  "active_sessions" INTEGER,
  "last_calculated_at" TIMESTAMPTZ,
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."charger_manual_status" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "charger_id" UUID,
  "connector_id" UUID,
  "manual_status" VARCHAR(30),
  "reason" TEXT NOT NULL,
  "set_by" UUID,
  "set_at" TIMESTAMPTZ,
  "expires_at" TIMESTAMPTZ,
  "cleared_by" UUID,
  "cleared_at" TIMESTAMPTZ,
  "is_active" BOOLEAN
);

CREATE TABLE public."fault_reports" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "fault_reference" VARCHAR(80) UNIQUE,
  "station_id" UUID,
  "charger_id" UUID,
  "connector_id" UUID,
  "reported_by" UUID,
  "fault_category" VARCHAR(50),
  "severity" VARCHAR(20),
  "title" VARCHAR(150),
  "description" TEXT,
  "fault_status" VARCHAR(20),
  "reported_at" TIMESTAMPTZ,
  "resolved_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."fault_report_photos" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "fault_report_id" UUID,
  "file_reference" TEXT,
  "original_filename" VARCHAR(255),
  "mime_type" VARCHAR(100),
  "file_size_bytes" BIGINT,
  "uploaded_by" UUID,
  "uploaded_at" TIMESTAMPTZ
);

CREATE TABLE public."maintenance_tasks" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "task_reference" VARCHAR(80) UNIQUE,
  "station_id" UUID,
  "charger_id" UUID,
  "connector_id" UUID,
  "fault_report_id" UUID,
  "task_type" VARCHAR(40),
  "priority" VARCHAR(20),
  "task_status" VARCHAR(30),
  "description" TEXT,
  "assigned_provider_id" UUID,
  "created_by" UUID,
  "started_at" TIMESTAMPTZ,
  "completed_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."maintenance_task_history" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "maintenance_task_id" UUID,
  "old_status" VARCHAR(30),
  "new_status" VARCHAR(30),
  "changed_by" UUID,
  "change_notes" TEXT,
  "changed_at" TIMESTAMPTZ
);

CREATE TABLE public."maintenance_work_logs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "maintenance_task_id" UUID,
  "performed_by_user_id" UUID,
  "service_provider_id" UUID,
  "work_description" TEXT,
  "work_result" TEXT,
  "started_at" TIMESTAMPTZ,
  "ended_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."maintenance_spare_parts" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "part_code" VARCHAR(80) UNIQUE,
  "part_name" VARCHAR(150),
  "description" TEXT,
  "unit_of_measure" VARCHAR(30),
  "is_active" BOOLEAN,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."maintenance_task_spare_parts" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "maintenance_task_id" UUID,
  "spare_part_id" UUID,
  "quantity_used" NUMERIC(12,3),
  "notes" TEXT,
  "recorded_by" UUID,
  "recorded_at" TIMESTAMPTZ
);

CREATE TABLE public."maintenance_service_providers" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "provider_name" VARCHAR(150),
  "contact_person" VARCHAR(120),
  "phone" VARCHAR(30),
  "email" VARCHAR(150),
  "address" TEXT,
  "service_description" TEXT,
  "is_active" BOOLEAN,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."maintenance_verifications" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "maintenance_task_id" UUID,
  "verified_by" UUID,
  "verification_status" VARCHAR(20),
  "functional_test_result" TEXT,
  "verification_notes" TEXT,
  "verified_at" TIMESTAMPTZ
);

CREATE TABLE public."report_definitions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "report_code" VARCHAR(80) UNIQUE,
  "report_name" VARCHAR(150),
  "report_category" VARCHAR(40),
  "description" TEXT,
  "required_permission" VARCHAR(100) NOT NULL,
  "supported_formats" JSONB,
  "is_active" BOOLEAN,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."report_jobs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "report_definition_id" UUID,
  "requested_by" UUID,
  "filter_parameters" JSONB,
  "output_format" VARCHAR(20),
  "job_status" VARCHAR(20),
  "started_at" TIMESTAMPTZ,
  "completed_at" TIMESTAMPTZ,
  "failure_reason" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."report_exports" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "report_job_id" UUID,
  "file_reference" TEXT,
  "file_name" VARCHAR(255),
  "mime_type" VARCHAR(100),
  "file_size_bytes" BIGINT,
  "expires_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."dashboard_metrics" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "metric_code" VARCHAR(80) UNIQUE,
  "metric_name" VARCHAR(150),
  "metric_category" VARCHAR(40),
  "description" TEXT,
  "unit" VARCHAR(30),
  "required_permission" VARCHAR(100),
  "is_active" BOOLEAN,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."station_performance_daily" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "station_id" UUID,
  "report_date" DATE,
  "total_sessions" INTEGER,
  "completed_sessions" INTEGER,
  "failed_sessions" INTEGER,
  "interrupted_sessions" INTEGER,
  "active_minutes" INTEGER,
  "available_minutes" INTEGER,
  "uptime_percentage" NUMERIC(7,3),
  "calculated_at" TIMESTAMPTZ
);

CREATE TABLE public."charger_utilization_daily" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "charger_id" UUID,
  "station_id" UUID,
  "report_date" DATE,
  "total_sessions" INTEGER,
  "active_minutes" INTEGER,
  "available_minutes" INTEGER,
  "utilization_percentage" NUMERIC(7,3),
  "calculated_at" TIMESTAMPTZ
);

CREATE TABLE public."energy_consumption_daily" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "station_id" UUID,
  "charger_id" UUID,
  "report_date" DATE,
  "total_energy_kwh" NUMERIC(16,3),
  "session_count" INTEGER,
  "calculated_at" TIMESTAMPTZ
);

CREATE TABLE public."revenue_summary_daily" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "station_id" UUID,
  "report_date" DATE,
  "gross_charging_amount" BIGINT,
  "refund_amount" BIGINT,
  "gateway_fee_amount" BIGINT,
  "net_collected_amount" BIGINT,
  "currency_code" VARCHAR(3) DEFAULT 'MMK' CHECK (currency_code = 'MMK'),
  "calculated_at" TIMESTAMPTZ
);

CREATE TABLE public."notification_types" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "type_code" VARCHAR(80) UNIQUE,
  "type_name" VARCHAR(150),
  "category" VARCHAR(40),
  "description" TEXT,
  "is_active" BOOLEAN,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."notification_templates" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "notification_type_id" UUID,
  "language_code" VARCHAR(10),
  "title_template" VARCHAR(255),
  "body_template" TEXT,
  "template_version" INTEGER,
  "is_active" BOOLEAN,
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."notifications" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID,
  "notification_type_id" UUID,
  "title" VARCHAR(255),
  "body" TEXT,
  "reference_type" VARCHAR(50),
  "reference_id" UUID,
  "deep_link" TEXT,
  "language_code" VARCHAR(10),
  "created_at" TIMESTAMPTZ DEFAULT now(),
  "expires_at" TIMESTAMPTZ
);

CREATE TABLE public."notification_reads" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "notification_id" UUID,
  "user_id" UUID,
  "read_at" TIMESTAMPTZ
);

CREATE TABLE public."system_announcements" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "announcement_code" VARCHAR(80) UNIQUE,
  "title_en" VARCHAR(255),
  "body_en" TEXT,
  "title_my" VARCHAR(255),
  "body_my" TEXT,
  "target_roles" JSONB,
  "starts_at" TIMESTAMPTZ,
  "ends_at" TIMESTAMPTZ,
  "status" VARCHAR(20),
  "created_by" UUID,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."notification_preferences" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID,
  "notification_type_id" UUID,
  "in_app_enabled" BOOLEAN,
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."system_settings" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "setting_key" VARCHAR(120) UNIQUE,
  "setting_value" JSONB,
  "description" TEXT,
  "is_sensitive" BOOLEAN,
  "updated_by" UUID,
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."language_settings" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "language_code" VARCHAR(10) UNIQUE,
  "language_name" VARCHAR(80),
  "native_name" VARCHAR(80),
  "is_default" BOOLEAN,
  "is_enabled" BOOLEAN,
  "created_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."payment_gateway_configs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "provider_code" VARCHAR(50),
  "environment" VARCHAR(20),
  "merchant_reference" VARCHAR(150),
  "credential_secret_reference" TEXT,
  "callback_url" TEXT,
  "webhook_enabled" BOOLEAN,
  "is_active" BOOLEAN,
  "last_tested_at" TIMESTAMPTZ,
  "last_test_status" VARCHAR(30),
  "updated_by" UUID,
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."payment_method_configs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "payment_method_id" UUID,
  "environment" VARCHAR(20),
  "is_enabled" BOOLEAN,
  "supports_topup" BOOLEAN,
  "supports_charging" BOOLEAN,
  "configuration" JSONB,
  "updated_by" UUID,
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."ocpp_system_configs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "config_key" VARCHAR(120) UNIQUE,
  "config_value" JSONB,
  "protocol_version" VARCHAR(20),
  "description" TEXT,
  "is_active" BOOLEAN,
  "updated_by" UUID,
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."security_settings" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "setting_key" VARCHAR(120) UNIQUE,
  "setting_value" JSONB,
  "description" TEXT,
  "updated_by" UUID,
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."notification_settings" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "setting_key" VARCHAR(120) UNIQUE,
  "setting_value" JSONB,
  "description" TEXT,
  "updated_by" UUID,
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."maintenance_mode_settings" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "is_enabled" BOOLEAN,
  "maintenance_message_en" TEXT,
  "maintenance_message_my" TEXT,
  "allowed_roles" JSONB,
  "starts_at" TIMESTAMPTZ,
  "ends_at" TIMESTAMPTZ,
  "enabled_by" UUID,
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."system_log_settings" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "log_category" VARCHAR(50),
  "minimum_level" VARCHAR(20),
  "retention_days" INTEGER,
  "is_enabled" BOOLEAN,
  "updated_by" UUID,
  "updated_at" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public."application_logs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "log_level" VARCHAR(20),
  "service_name" VARCHAR(100),
  "event_code" VARCHAR(100),
  "message" TEXT,
  "context_data" JSONB,
  "occurred_at" TIMESTAMPTZ
);

CREATE TABLE public."api_logs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "request_id" UUID,
  "user_id" UUID,
  "http_method" VARCHAR(10),
  "endpoint" TEXT,
  "http_status" INTEGER,
  "duration_ms" INTEGER,
  "client_ip_reference" TEXT,
  "user_agent" TEXT,
  "occurred_at" TIMESTAMPTZ
);

CREATE TABLE public."ocpp_system_logs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "charger_id" UUID,
  "protocol_version" VARCHAR(20),
  "connection_id" UUID,
  "message_type" VARCHAR(50),
  "direction" VARCHAR(20),
  "log_level" VARCHAR(20),
  "message_summary" TEXT,
  "correlation_id" VARCHAR(120),
  "occurred_at" TIMESTAMPTZ
);

CREATE TABLE public."payment_gateway_logs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "provider_code" VARCHAR(50),
  "payment_id" UUID,
  "gateway_transaction_id" UUID,
  "event_type" VARCHAR(50),
  "log_level" VARCHAR(20),
  "message" TEXT,
  "correlation_id" VARCHAR(120),
  "occurred_at" TIMESTAMPTZ
);

CREATE TABLE public."database_health_logs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "database_name" VARCHAR(120),
  "metric_name" VARCHAR(100),
  "metric_value" NUMERIC(18,4),
  "metric_unit" VARCHAR(30),
  "health_status" VARCHAR(20),
  "observed_at" TIMESTAMPTZ
);

CREATE TABLE public."system_health_checks" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "component_name" VARCHAR(100),
  "check_type" VARCHAR(50),
  "health_status" VARCHAR(20),
  "response_time_ms" INTEGER,
  "details" JSONB,
  "checked_at" TIMESTAMPTZ
);

ALTER TABLE public."user_profiles" ADD FOREIGN KEY ("user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."user_profiles" ("user_id");

ALTER TABLE public."user_preferences" ADD FOREIGN KEY ("user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."user_preferences" ("user_id");

ALTER TABLE public."user_status_history" ADD FOREIGN KEY ("user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."user_status_history" ("user_id");

ALTER TABLE public."user_status_history" ADD FOREIGN KEY ("changed_by") REFERENCES public."users" (id);

CREATE INDEX ON public."user_status_history" ("changed_by");

ALTER TABLE public."role_permissions" ADD FOREIGN KEY ("role_id") REFERENCES public."roles" (id);

CREATE INDEX ON public."role_permissions" ("role_id");

ALTER TABLE public."role_permissions" ADD FOREIGN KEY ("permission_id") REFERENCES public."permissions" (id);

CREATE INDEX ON public."role_permissions" ("permission_id");

ALTER TABLE public."user_roles" ADD FOREIGN KEY ("user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."user_roles" ("user_id");

ALTER TABLE public."user_roles" ADD FOREIGN KEY ("role_id") REFERENCES public."roles" (id);

CREATE INDEX ON public."user_roles" ("role_id");

ALTER TABLE public."user_roles" ADD FOREIGN KEY ("assigned_by") REFERENCES public."users" (id);

CREATE INDEX ON public."user_roles" ("assigned_by");

ALTER TABLE public."user_permission_overrides" ADD FOREIGN KEY ("user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."user_permission_overrides" ("user_id");

ALTER TABLE public."user_permission_overrides" ADD FOREIGN KEY ("permission_id") REFERENCES public."permissions" (id);

CREATE INDEX ON public."user_permission_overrides" ("permission_id");

ALTER TABLE public."user_permission_overrides" ADD FOREIGN KEY ("created_by") REFERENCES public."users" (id);

CREATE INDEX ON public."user_permission_overrides" ("created_by");

ALTER TABLE public."user_station_assignments" ADD FOREIGN KEY ("user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."user_station_assignments" ("user_id");

ALTER TABLE public."user_station_assignments" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."user_station_assignments" ("station_id");

ALTER TABLE public."user_station_assignments" ADD FOREIGN KEY ("assigned_by") REFERENCES public."users" (id);

CREATE INDEX ON public."user_station_assignments" ("assigned_by");

ALTER TABLE public."user_fleet_assignments" ADD FOREIGN KEY ("user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."user_fleet_assignments" ("user_id");

ALTER TABLE public."user_fleet_assignments" ADD FOREIGN KEY ("fleet_id") REFERENCES public."fleets" (id);

CREATE INDEX ON public."user_fleet_assignments" ("fleet_id");

ALTER TABLE public."user_fleet_assignments" ADD FOREIGN KEY ("assigned_by") REFERENCES public."users" (id);

CREATE INDEX ON public."user_fleet_assignments" ("assigned_by");

ALTER TABLE public."user_sessions" ADD FOREIGN KEY ("user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."user_sessions" ("user_id");

ALTER TABLE public."user_sessions" ADD FOREIGN KEY ("device_id") REFERENCES public."user_devices" (id);

CREATE INDEX ON public."user_sessions" ("device_id");

ALTER TABLE public."user_devices" ADD FOREIGN KEY ("user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."user_devices" ("user_id");

ALTER TABLE public."device_credentials" ADD FOREIGN KEY ("device_id") REFERENCES public."user_devices" (id);

CREATE INDEX ON public."device_credentials" ("device_id");

ALTER TABLE public."otp_verifications" ADD FOREIGN KEY ("user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."otp_verifications" ("user_id");

ALTER TABLE public."login_history" ADD FOREIGN KEY ("user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."login_history" ("user_id");

ALTER TABLE public."login_history" ADD FOREIGN KEY ("device_id") REFERENCES public."user_devices" (id);

CREATE INDEX ON public."login_history" ("device_id");

ALTER TABLE public."security_events" ADD FOREIGN KEY ("user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."security_events" ("user_id");

ALTER TABLE public."security_events" ADD FOREIGN KEY ("device_id") REFERENCES public."user_devices" (id);

CREATE INDEX ON public."security_events" ("device_id");

ALTER TABLE public."password_reset_tokens" ADD FOREIGN KEY ("user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."password_reset_tokens" ("user_id");

ALTER TABLE public."audit_logs" ADD FOREIGN KEY ("actor_user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."audit_logs" ("actor_user_id");

ALTER TABLE public."stations" ADD FOREIGN KEY ("partner_id") REFERENCES public."station_partners" (id);

CREATE INDEX ON public."stations" ("partner_id");

ALTER TABLE public."stations" ADD FOREIGN KEY ("created_by") REFERENCES public."users" (id);

CREATE INDEX ON public."stations" ("created_by");

ALTER TABLE public."stations" ADD FOREIGN KEY ("updated_by") REFERENCES public."users" (id);

CREATE INDEX ON public."stations" ("updated_by");

ALTER TABLE public."station_addresses" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."station_addresses" ("station_id");

ALTER TABLE public."station_photos" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."station_photos" ("station_id");

ALTER TABLE public."station_photos" ADD FOREIGN KEY ("uploaded_by") REFERENCES public."users" (id);

CREATE INDEX ON public."station_photos" ("uploaded_by");

ALTER TABLE public."station_operating_hours" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."station_operating_hours" ("station_id");

ALTER TABLE public."station_partners" ADD FOREIGN KEY ("created_by") REFERENCES public."users" (id);

CREATE INDEX ON public."station_partners" ("created_by");

ALTER TABLE public."station_ownership_history" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."station_ownership_history" ("station_id");

ALTER TABLE public."station_ownership_history" ADD FOREIGN KEY ("changed_by") REFERENCES public."users" (id);

CREATE INDEX ON public."station_ownership_history" ("changed_by");

ALTER TABLE public."chargers" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."chargers" ("station_id");

ALTER TABLE public."connectors" ADD FOREIGN KEY ("charger_id") REFERENCES public."chargers" (id);

CREATE INDEX ON public."connectors" ("charger_id");

ALTER TABLE public."evses" ADD FOREIGN KEY ("charger_id") REFERENCES public."chargers" (id);

CREATE INDEX ON public."evses" ("charger_id");

ALTER TABLE public."evse_connector_mappings" ADD FOREIGN KEY ("evse_id") REFERENCES public."evses" (id);

CREATE INDEX ON public."evse_connector_mappings" ("evse_id");

ALTER TABLE public."evse_connector_mappings" ADD FOREIGN KEY ("connector_id") REFERENCES public."connectors" (id);

CREATE INDEX ON public."evse_connector_mappings" ("connector_id");

ALTER TABLE public."charger_status_history" ADD FOREIGN KEY ("charger_id") REFERENCES public."chargers" (id);

CREATE INDEX ON public."charger_status_history" ("charger_id");

ALTER TABLE public."connector_status_history" ADD FOREIGN KEY ("connector_id") REFERENCES public."connectors" (id);

CREATE INDEX ON public."connector_status_history" ("connector_id");

ALTER TABLE public."tariffs" ADD FOREIGN KEY ("created_by") REFERENCES public."users" (id);

CREATE INDEX ON public."tariffs" ("created_by");

ALTER TABLE public."station_tariffs" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."station_tariffs" ("station_id");

ALTER TABLE public."station_tariffs" ADD FOREIGN KEY ("tariff_id") REFERENCES public."tariffs" (id);

CREATE INDEX ON public."station_tariffs" ("tariff_id");

ALTER TABLE public."station_tariffs" ADD FOREIGN KEY ("created_by") REFERENCES public."users" (id);

CREATE INDEX ON public."station_tariffs" ("created_by");

ALTER TABLE public."connector_tariffs" ADD FOREIGN KEY ("connector_id") REFERENCES public."connectors" (id);

CREATE INDEX ON public."connector_tariffs" ("connector_id");

ALTER TABLE public."connector_tariffs" ADD FOREIGN KEY ("tariff_id") REFERENCES public."tariffs" (id);

CREATE INDEX ON public."connector_tariffs" ("tariff_id");

ALTER TABLE public."connector_tariffs" ADD FOREIGN KEY ("created_by") REFERENCES public."users" (id);

CREATE INDEX ON public."connector_tariffs" ("created_by");

ALTER TABLE public."station_revenue_share_agreements" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."station_revenue_share_agreements" ("station_id");

ALTER TABLE public."station_revenue_share_agreements" ADD FOREIGN KEY ("partner_id") REFERENCES public."station_partners" (id);

CREATE INDEX ON public."station_revenue_share_agreements" ("partner_id");

ALTER TABLE public."station_revenue_share_agreements" ADD FOREIGN KEY ("created_by") REFERENCES public."users" (id);

CREATE INDEX ON public."station_revenue_share_agreements" ("created_by");

ALTER TABLE public."station_revenue_share_transactions" ADD FOREIGN KEY ("agreement_id") REFERENCES public."station_revenue_share_agreements" (id);

CREATE INDEX ON public."station_revenue_share_transactions" ("agreement_id");

ALTER TABLE public."station_revenue_share_transactions" ADD FOREIGN KEY ("session_id") REFERENCES public."charging_sessions" (id);

CREATE INDEX ON public."station_revenue_share_transactions" ("session_id");

ALTER TABLE public."station_revenue_share_transactions" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."station_revenue_share_transactions" ("station_id");

ALTER TABLE public."station_revenue_share_transactions" ADD FOREIGN KEY ("partner_id") REFERENCES public."station_partners" (id);

CREATE INDEX ON public."station_revenue_share_transactions" ("partner_id");

ALTER TABLE public."fleets" ADD FOREIGN KEY ("created_by") REFERENCES public."users" (id);

CREATE INDEX ON public."fleets" ("created_by");

ALTER TABLE public."fleets" ADD FOREIGN KEY ("updated_by") REFERENCES public."users" (id);

CREATE INDEX ON public."fleets" ("updated_by");

ALTER TABLE public."fleet_managers" ADD FOREIGN KEY ("fleet_id") REFERENCES public."fleets" (id);

CREATE INDEX ON public."fleet_managers" ("fleet_id");

ALTER TABLE public."fleet_managers" ADD FOREIGN KEY ("user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."fleet_managers" ("user_id");

ALTER TABLE public."fleet_managers" ADD FOREIGN KEY ("assigned_by") REFERENCES public."users" (id);

CREATE INDEX ON public."fleet_managers" ("assigned_by");

ALTER TABLE public."drivers" ADD FOREIGN KEY ("user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."drivers" ("user_id");

ALTER TABLE public."driver_profiles" ADD FOREIGN KEY ("driver_id") REFERENCES public."drivers" (id);

CREATE INDEX ON public."driver_profiles" ("driver_id");

ALTER TABLE public."fleet_driver_memberships" ADD FOREIGN KEY ("fleet_id") REFERENCES public."fleets" (id);

CREATE INDEX ON public."fleet_driver_memberships" ("fleet_id");

ALTER TABLE public."fleet_driver_memberships" ADD FOREIGN KEY ("driver_id") REFERENCES public."drivers" (id);

CREATE INDEX ON public."fleet_driver_memberships" ("driver_id");

ALTER TABLE public."fleet_driver_memberships" ADD FOREIGN KEY ("created_by") REFERENCES public."users" (id);

CREATE INDEX ON public."fleet_driver_memberships" ("created_by");

ALTER TABLE public."driver_closure_requests" ADD FOREIGN KEY ("driver_id") REFERENCES public."drivers" (id);

CREATE INDEX ON public."driver_closure_requests" ("driver_id");

ALTER TABLE public."driver_closure_requests" ADD FOREIGN KEY ("reviewed_by") REFERENCES public."users" (id);

CREATE INDEX ON public."driver_closure_requests" ("reviewed_by");

ALTER TABLE public."driver_reactivation_requests" ADD FOREIGN KEY ("driver_id") REFERENCES public."drivers" (id);

CREATE INDEX ON public."driver_reactivation_requests" ("driver_id");

ALTER TABLE public."driver_reactivation_requests" ADD FOREIGN KEY ("reviewed_by") REFERENCES public."users" (id);

CREATE INDEX ON public."driver_reactivation_requests" ("reviewed_by");

ALTER TABLE public."vehicles" ADD FOREIGN KEY ("owner_driver_id") REFERENCES public."drivers" (id);

CREATE INDEX ON public."vehicles" ("owner_driver_id");

ALTER TABLE public."vehicles" ADD FOREIGN KEY ("owner_fleet_id") REFERENCES public."fleets" (id);

CREATE INDEX ON public."vehicles" ("owner_fleet_id");

ALTER TABLE public."vehicles" ADD FOREIGN KEY ("created_by") REFERENCES public."users" (id);

CREATE INDEX ON public."vehicles" ("created_by");

ALTER TABLE public."vehicles" ADD FOREIGN KEY ("updated_by") REFERENCES public."users" (id);

CREATE INDEX ON public."vehicles" ("updated_by");

ALTER TABLE public."vehicle_ownership_history" ADD FOREIGN KEY ("vehicle_id") REFERENCES public."vehicles" (id);

CREATE INDEX ON public."vehicle_ownership_history" ("vehicle_id");

ALTER TABLE public."vehicle_ownership_history" ADD FOREIGN KEY ("changed_by") REFERENCES public."users" (id);

CREATE INDEX ON public."vehicle_ownership_history" ("changed_by");

ALTER TABLE public."vehicle_driver_assignments" ADD FOREIGN KEY ("vehicle_id") REFERENCES public."vehicles" (id);

CREATE INDEX ON public."vehicle_driver_assignments" ("vehicle_id");

ALTER TABLE public."vehicle_driver_assignments" ADD FOREIGN KEY ("driver_id") REFERENCES public."drivers" (id);

CREATE INDEX ON public."vehicle_driver_assignments" ("driver_id");

ALTER TABLE public."vehicle_driver_assignments" ADD FOREIGN KEY ("assigned_by") REFERENCES public."users" (id);

CREATE INDEX ON public."vehicle_driver_assignments" ("assigned_by");

ALTER TABLE public."vehicle_status_history" ADD FOREIGN KEY ("vehicle_id") REFERENCES public."vehicles" (id);

CREATE INDEX ON public."vehicle_status_history" ("vehicle_id");

ALTER TABLE public."vehicle_status_history" ADD FOREIGN KEY ("changed_by") REFERENCES public."users" (id);

CREATE INDEX ON public."vehicle_status_history" ("changed_by");

ALTER TABLE public."fleet_allowances" ADD FOREIGN KEY ("fleet_id") REFERENCES public."fleets" (id);

CREATE INDEX ON public."fleet_allowances" ("fleet_id");

ALTER TABLE public."fleet_allowances" ADD FOREIGN KEY ("driver_id") REFERENCES public."drivers" (id);

CREATE INDEX ON public."fleet_allowances" ("driver_id");

ALTER TABLE public."fleet_allowance_periods" ADD FOREIGN KEY ("allowance_id") REFERENCES public."fleet_allowances" (id);

CREATE INDEX ON public."fleet_allowance_periods" ("allowance_id");

ALTER TABLE public."fleet_allowance_transactions" ADD FOREIGN KEY ("allowance_id") REFERENCES public."fleet_allowances" (id);

CREATE INDEX ON public."fleet_allowance_transactions" ("allowance_id");

ALTER TABLE public."fleet_allowance_transactions" ADD FOREIGN KEY ("allowance_period_id") REFERENCES public."fleet_allowance_periods" (id);

CREATE INDEX ON public."fleet_allowance_transactions" ("allowance_period_id");

ALTER TABLE public."fleet_allowance_transactions" ADD FOREIGN KEY ("driver_id") REFERENCES public."drivers" (id);

CREATE INDEX ON public."fleet_allowance_transactions" ("driver_id");

ALTER TABLE public."fleet_allowance_transactions" ADD FOREIGN KEY ("session_id") REFERENCES public."charging_sessions" (id);

CREATE INDEX ON public."fleet_allowance_transactions" ("session_id");

ALTER TABLE public."fleet_allowance_carryovers" ADD FOREIGN KEY ("allowance_id") REFERENCES public."fleet_allowances" (id);

CREATE INDEX ON public."fleet_allowance_carryovers" ("allowance_id");

ALTER TABLE public."fleet_allowance_carryovers" ADD FOREIGN KEY ("source_period_id") REFERENCES public."fleet_allowance_periods" (id);

CREATE INDEX ON public."fleet_allowance_carryovers" ("source_period_id");

ALTER TABLE public."fleet_allowance_carryovers" ADD FOREIGN KEY ("target_period_id") REFERENCES public."fleet_allowance_periods" (id);

CREATE INDEX ON public."fleet_allowance_carryovers" ("target_period_id");

ALTER TABLE public."wallets" ADD FOREIGN KEY ("owner_driver_id") REFERENCES public."drivers" (id);

CREATE INDEX ON public."wallets" ("owner_driver_id");

ALTER TABLE public."wallets" ADD FOREIGN KEY ("owner_fleet_id") REFERENCES public."fleets" (id);

CREATE INDEX ON public."wallets" ("owner_fleet_id");

ALTER TABLE public."wallet_accounts" ADD FOREIGN KEY ("wallet_id") REFERENCES public."wallets" (id);

CREATE INDEX ON public."wallet_accounts" ("wallet_id");

ALTER TABLE public."wallet_transactions" ADD FOREIGN KEY ("wallet_id") REFERENCES public."wallets" (id);

CREATE INDEX ON public."wallet_transactions" ("wallet_id");

ALTER TABLE public."wallet_transactions" ADD FOREIGN KEY ("wallet_account_id") REFERENCES public."wallet_accounts" (id);

CREATE INDEX ON public."wallet_transactions" ("wallet_account_id");

ALTER TABLE public."wallet_holds" ADD FOREIGN KEY ("wallet_id") REFERENCES public."wallets" (id);

CREATE INDEX ON public."wallet_holds" ("wallet_id");

ALTER TABLE public."wallet_holds" ADD FOREIGN KEY ("wallet_account_id") REFERENCES public."wallet_accounts" (id);

CREATE INDEX ON public."wallet_holds" ("wallet_account_id");

ALTER TABLE public."wallet_holds" ADD FOREIGN KEY ("session_id") REFERENCES public."charging_sessions" (id);

CREATE INDEX ON public."wallet_holds" ("session_id");

ALTER TABLE public."wallet_holds" ADD FOREIGN KEY ("payment_id") REFERENCES public."payments" (id);

CREATE INDEX ON public."wallet_holds" ("payment_id");

ALTER TABLE public."wallet_hold_transactions" ADD FOREIGN KEY ("wallet_hold_id") REFERENCES public."wallet_holds" (id);

CREATE INDEX ON public."wallet_hold_transactions" ("wallet_hold_id");

ALTER TABLE public."wallet_adjustments" ADD FOREIGN KEY ("wallet_id") REFERENCES public."wallets" (id);

CREATE INDEX ON public."wallet_adjustments" ("wallet_id");

ALTER TABLE public."wallet_adjustments" ADD FOREIGN KEY ("wallet_transaction_id") REFERENCES public."wallet_transactions" (id);

CREATE INDEX ON public."wallet_adjustments" ("wallet_transaction_id");

ALTER TABLE public."wallet_topup_requests" ADD FOREIGN KEY ("wallet_id") REFERENCES public."wallets" (id);

CREATE INDEX ON public."wallet_topup_requests" ("wallet_id");

ALTER TABLE public."wallet_topup_requests" ADD FOREIGN KEY ("requested_by") REFERENCES public."users" (id);

CREATE INDEX ON public."wallet_topup_requests" ("requested_by");

ALTER TABLE public."wallet_topup_requests" ADD FOREIGN KEY ("payment_method_id") REFERENCES public."payment_methods" (id);

CREATE INDEX ON public."wallet_topup_requests" ("payment_method_id");

ALTER TABLE public."wallet_topup_approvals" ADD FOREIGN KEY ("topup_request_id") REFERENCES public."wallet_topup_requests" (id);

CREATE INDEX ON public."wallet_topup_approvals" ("topup_request_id");

ALTER TABLE public."wallet_topup_receipts" ADD FOREIGN KEY ("topup_request_id") REFERENCES public."wallet_topup_requests" (id);

CREATE INDEX ON public."wallet_topup_receipts" ("topup_request_id");

ALTER TABLE public."payments" ADD FOREIGN KEY ("payer_user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."payments" ("payer_user_id");

ALTER TABLE public."payments" ADD FOREIGN KEY ("payer_fleet_id") REFERENCES public."fleets" (id);

CREATE INDEX ON public."payments" ("payer_fleet_id");

ALTER TABLE public."payments" ADD FOREIGN KEY ("session_id") REFERENCES public."charging_sessions" (id);

CREATE INDEX ON public."payments" ("session_id");

ALTER TABLE public."payments" ADD FOREIGN KEY ("topup_request_id") REFERENCES public."wallet_topup_requests" (id);

CREATE INDEX ON public."payments" ("topup_request_id");

ALTER TABLE public."payments" ADD FOREIGN KEY ("payment_method_id") REFERENCES public."payment_methods" (id);

CREATE INDEX ON public."payments" ("payment_method_id");

ALTER TABLE public."payment_gateway_transactions" ADD FOREIGN KEY ("payment_id") REFERENCES public."payments" (id);

CREATE INDEX ON public."payment_gateway_transactions" ("payment_id");

ALTER TABLE public."mpu_terminal_transactions" ADD FOREIGN KEY ("payment_id") REFERENCES public."payments" (id);

CREATE INDEX ON public."mpu_terminal_transactions" ("payment_id");

ALTER TABLE public."cash_collections" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."cash_collections" ("station_id");

ALTER TABLE public."cash_collection_records" ADD FOREIGN KEY ("cash_collection_id") REFERENCES public."cash_collections" (id);

CREATE INDEX ON public."cash_collection_records" ("cash_collection_id");

ALTER TABLE public."cash_collection_records" ADD FOREIGN KEY ("payment_id") REFERENCES public."payments" (id);

CREATE INDEX ON public."cash_collection_records" ("payment_id");

ALTER TABLE public."cash_collection_records" ADD FOREIGN KEY ("session_id") REFERENCES public."charging_sessions" (id);

CREATE INDEX ON public."cash_collection_records" ("session_id");

ALTER TABLE public."cash_collection_records" ADD FOREIGN KEY ("payer_user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."cash_collection_records" ("payer_user_id");

ALTER TABLE public."payment_status_history" ADD FOREIGN KEY ("payment_id") REFERENCES public."payments" (id);

CREATE INDEX ON public."payment_status_history" ("payment_id");

ALTER TABLE public."refund_requests" ADD FOREIGN KEY ("payment_id") REFERENCES public."payments" (id);

CREATE INDEX ON public."refund_requests" ("payment_id");

ALTER TABLE public."refund_approvals" ADD FOREIGN KEY ("refund_request_id") REFERENCES public."refund_requests" (id);

CREATE INDEX ON public."refund_approvals" ("refund_request_id");

ALTER TABLE public."refund_transactions" ADD FOREIGN KEY ("refund_request_id") REFERENCES public."refund_requests" (id);

CREATE INDEX ON public."refund_transactions" ("refund_request_id");

ALTER TABLE public."refund_transactions" ADD FOREIGN KEY ("payment_id") REFERENCES public."payments" (id);

CREATE INDEX ON public."refund_transactions" ("payment_id");

ALTER TABLE public."refund_status_history" ADD FOREIGN KEY ("refund_request_id") REFERENCES public."refund_requests" (id);

CREATE INDEX ON public."refund_status_history" ("refund_request_id");

ALTER TABLE public."charging_payment_allocations" ADD FOREIGN KEY ("session_id") REFERENCES public."charging_sessions" (id);

CREATE INDEX ON public."charging_payment_allocations" ("session_id");

ALTER TABLE public."charging_payment_allocations" ADD FOREIGN KEY ("payment_id") REFERENCES public."payments" (id);

CREATE INDEX ON public."charging_payment_allocations" ("payment_id");

ALTER TABLE public."charging_payment_allocations" ADD FOREIGN KEY ("wallet_id") REFERENCES public."wallets" (id);

CREATE INDEX ON public."charging_payment_allocations" ("wallet_id");

ALTER TABLE public."charging_payment_allocations" ADD FOREIGN KEY ("payer_user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."charging_payment_allocations" ("payer_user_id");

ALTER TABLE public."charging_payment_allocations" ADD FOREIGN KEY ("payer_fleet_id") REFERENCES public."fleets" (id);

CREATE INDEX ON public."charging_payment_allocations" ("payer_fleet_id");

ALTER TABLE public."charging_payment_allocations" ADD FOREIGN KEY ("payment_method_id") REFERENCES public."payment_methods" (id);

CREATE INDEX ON public."charging_payment_allocations" ("payment_method_id");

ALTER TABLE public."charging_sessions" ADD FOREIGN KEY ("driver_id") REFERENCES public."drivers" (id);

CREATE INDEX ON public."charging_sessions" ("driver_id");

ALTER TABLE public."charging_sessions" ADD FOREIGN KEY ("vehicle_id") REFERENCES public."vehicles" (id);

CREATE INDEX ON public."charging_sessions" ("vehicle_id");

ALTER TABLE public."charging_sessions" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."charging_sessions" ("station_id");

ALTER TABLE public."charging_sessions" ADD FOREIGN KEY ("charger_id") REFERENCES public."chargers" (id);

CREATE INDEX ON public."charging_sessions" ("charger_id");

ALTER TABLE public."charging_sessions" ADD FOREIGN KEY ("connector_id") REFERENCES public."connectors" (id);

CREATE INDEX ON public."charging_sessions" ("connector_id");

ALTER TABLE public."charging_sessions" ADD FOREIGN KEY ("reservation_id") REFERENCES public."reservations" (id);

CREATE INDEX ON public."charging_sessions" ("reservation_id");

ALTER TABLE public."charging_session_status_history" ADD FOREIGN KEY ("session_id") REFERENCES public."charging_sessions" (id);

CREATE INDEX ON public."charging_session_status_history" ("session_id");

ALTER TABLE public."charging_session_tariffs" ADD FOREIGN KEY ("session_id") REFERENCES public."charging_sessions" (id);

CREATE INDEX ON public."charging_session_tariffs" ("session_id");

ALTER TABLE public."charging_session_payments" ADD FOREIGN KEY ("session_id") REFERENCES public."charging_sessions" (id);

CREATE INDEX ON public."charging_session_payments" ("session_id");

ALTER TABLE public."charging_meter_values" ADD FOREIGN KEY ("session_id") REFERENCES public."charging_sessions" (id);

CREATE INDEX ON public."charging_meter_values" ("session_id");

ALTER TABLE public."charging_meter_values" ADD FOREIGN KEY ("connector_id") REFERENCES public."connectors" (id);

CREATE INDEX ON public."charging_meter_values" ("connector_id");

ALTER TABLE public."charging_session_events" ADD FOREIGN KEY ("session_id") REFERENCES public."charging_sessions" (id);

CREATE INDEX ON public."charging_session_events" ("session_id");

ALTER TABLE public."charging_session_receipts" ADD FOREIGN KEY ("session_id") REFERENCES public."charging_sessions" (id);

CREATE INDEX ON public."charging_session_receipts" ("session_id");

ALTER TABLE public."charging_session_receipts" ADD FOREIGN KEY ("driver_id") REFERENCES public."drivers" (id);

CREATE INDEX ON public."charging_session_receipts" ("driver_id");

ALTER TABLE public."reservations" ADD FOREIGN KEY ("driver_id") REFERENCES public."drivers" (id);

CREATE INDEX ON public."reservations" ("driver_id");

ALTER TABLE public."reservations" ADD FOREIGN KEY ("vehicle_id") REFERENCES public."vehicles" (id);

CREATE INDEX ON public."reservations" ("vehicle_id");

ALTER TABLE public."reservations" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."reservations" ("station_id");

ALTER TABLE public."reservations" ADD FOREIGN KEY ("charger_id") REFERENCES public."chargers" (id);

CREATE INDEX ON public."reservations" ("charger_id");

ALTER TABLE public."reservations" ADD FOREIGN KEY ("connector_id") REFERENCES public."connectors" (id);

CREATE INDEX ON public."reservations" ("connector_id");

ALTER TABLE public."reservation_status_history" ADD FOREIGN KEY ("reservation_id") REFERENCES public."reservations" (id);

CREATE INDEX ON public."reservation_status_history" ("reservation_id");

ALTER TABLE public."ocpp_chargers" ADD FOREIGN KEY ("charger_id") REFERENCES public."chargers" (id);

CREATE INDEX ON public."ocpp_chargers" ("charger_id");

ALTER TABLE public."ocpp_chargers" ADD FOREIGN KEY ("protocol_version_id") REFERENCES public."ocpp_protocol_versions" (id);

CREATE INDEX ON public."ocpp_chargers" ("protocol_version_id");

ALTER TABLE public."ocpp_connections" ADD FOREIGN KEY ("ocpp_charger_id") REFERENCES public."ocpp_chargers" (id);

CREATE INDEX ON public."ocpp_connections" ("ocpp_charger_id");

ALTER TABLE public."ocpp_messages" ADD FOREIGN KEY ("ocpp_charger_id") REFERENCES public."ocpp_chargers" (id);

CREATE INDEX ON public."ocpp_messages" ("ocpp_charger_id");

ALTER TABLE public."ocpp_messages" ADD FOREIGN KEY ("connection_id") REFERENCES public."ocpp_connections" (id);

CREATE INDEX ON public."ocpp_messages" ("connection_id");

ALTER TABLE public."ocpp_command_queue" ADD FOREIGN KEY ("ocpp_charger_id") REFERENCES public."ocpp_chargers" (id);

CREATE INDEX ON public."ocpp_command_queue" ("ocpp_charger_id");

ALTER TABLE public."ocpp_command_queue" ADD FOREIGN KEY ("session_id") REFERENCES public."charging_sessions" (id);

CREATE INDEX ON public."ocpp_command_queue" ("session_id");

ALTER TABLE public."ocpp_command_results" ADD FOREIGN KEY ("command_id") REFERENCES public."ocpp_command_queue" (id);

CREATE INDEX ON public."ocpp_command_results" ("command_id");

ALTER TABLE public."ocpp_fault_events" ADD FOREIGN KEY ("ocpp_charger_id") REFERENCES public."ocpp_chargers" (id);

CREATE INDEX ON public."ocpp_fault_events" ("ocpp_charger_id");

ALTER TABLE public."ocpp_fault_events" ADD FOREIGN KEY ("session_id") REFERENCES public."charging_sessions" (id);

CREATE INDEX ON public."ocpp_fault_events" ("session_id");

ALTER TABLE public."ocpp_fault_events" ADD FOREIGN KEY ("source_message_id") REFERENCES public."ocpp_messages" (id);

CREATE INDEX ON public."ocpp_fault_events" ("source_message_id");

ALTER TABLE public."ocpp16_transactions" ADD FOREIGN KEY ("ocpp_charger_id") REFERENCES public."ocpp_chargers" (id);

CREATE INDEX ON public."ocpp16_transactions" ("ocpp_charger_id");

ALTER TABLE public."ocpp16_transactions" ADD FOREIGN KEY ("session_id") REFERENCES public."charging_sessions" (id);

CREATE INDEX ON public."ocpp16_transactions" ("session_id");

ALTER TABLE public."ocpp16_transactions" ADD FOREIGN KEY ("connector_id") REFERENCES public."connectors" (id);

CREATE INDEX ON public."ocpp16_transactions" ("connector_id");

ALTER TABLE public."ocpp16_meter_values" ADD FOREIGN KEY ("ocpp_charger_id") REFERENCES public."ocpp_chargers" (id);

CREATE INDEX ON public."ocpp16_meter_values" ("ocpp_charger_id");

ALTER TABLE public."ocpp16_meter_values" ADD FOREIGN KEY ("transaction_id") REFERENCES public."ocpp16_transactions" (id);

CREATE INDEX ON public."ocpp16_meter_values" ("transaction_id");

ALTER TABLE public."ocpp16_status_notifications" ADD FOREIGN KEY ("ocpp_charger_id") REFERENCES public."ocpp_chargers" (id);

CREATE INDEX ON public."ocpp16_status_notifications" ("ocpp_charger_id");

ALTER TABLE public."ocpp16_boot_notifications" ADD FOREIGN KEY ("ocpp_charger_id") REFERENCES public."ocpp_chargers" (id);

CREATE INDEX ON public."ocpp16_boot_notifications" ("ocpp_charger_id");

ALTER TABLE public."ocpp16_heartbeats" ADD FOREIGN KEY ("ocpp_charger_id") REFERENCES public."ocpp_chargers" (id);

CREATE INDEX ON public."ocpp16_heartbeats" ("ocpp_charger_id");

ALTER TABLE public."ocpp16_authorization_events" ADD FOREIGN KEY ("ocpp_charger_id") REFERENCES public."ocpp_chargers" (id);

CREATE INDEX ON public."ocpp16_authorization_events" ("ocpp_charger_id");

ALTER TABLE public."ocpp201_transactions" ADD FOREIGN KEY ("ocpp_charger_id") REFERENCES public."ocpp_chargers" (id);

CREATE INDEX ON public."ocpp201_transactions" ("ocpp_charger_id");

ALTER TABLE public."ocpp201_transactions" ADD FOREIGN KEY ("session_id") REFERENCES public."charging_sessions" (id);

CREATE INDEX ON public."ocpp201_transactions" ("session_id");

ALTER TABLE public."ocpp201_transaction_events" ADD FOREIGN KEY ("transaction_id") REFERENCES public."ocpp201_transactions" (id);

CREATE INDEX ON public."ocpp201_transaction_events" ("transaction_id");

ALTER TABLE public."ocpp201_meter_values" ADD FOREIGN KEY ("ocpp_charger_id") REFERENCES public."ocpp_chargers" (id);

CREATE INDEX ON public."ocpp201_meter_values" ("ocpp_charger_id");

ALTER TABLE public."ocpp201_meter_values" ADD FOREIGN KEY ("transaction_id") REFERENCES public."ocpp201_transactions" (id);

CREATE INDEX ON public."ocpp201_meter_values" ("transaction_id");

ALTER TABLE public."ocpp201_status_notifications" ADD FOREIGN KEY ("ocpp_charger_id") REFERENCES public."ocpp_chargers" (id);

CREATE INDEX ON public."ocpp201_status_notifications" ("ocpp_charger_id");

ALTER TABLE public."ocpp201_notify_events" ADD FOREIGN KEY ("ocpp_charger_id") REFERENCES public."ocpp_chargers" (id);

CREATE INDEX ON public."ocpp201_notify_events" ("ocpp_charger_id");

ALTER TABLE public."ocpp201_device_models" ADD FOREIGN KEY ("ocpp_charger_id") REFERENCES public."ocpp_chargers" (id);

CREATE INDEX ON public."ocpp201_device_models" ("ocpp_charger_id");

ALTER TABLE public."ocpp201_variables" ADD FOREIGN KEY ("ocpp_charger_id") REFERENCES public."ocpp_chargers" (id);

CREATE INDEX ON public."ocpp201_variables" ("ocpp_charger_id");

ALTER TABLE public."ocpp201_variable_attributes" ADD FOREIGN KEY ("variable_id") REFERENCES public."ocpp201_variables" (id);

CREATE INDEX ON public."ocpp201_variable_attributes" ("variable_id");

ALTER TABLE public."ocpp201_security_events" ADD FOREIGN KEY ("ocpp_charger_id") REFERENCES public."ocpp_chargers" (id);

CREATE INDEX ON public."ocpp201_security_events" ("ocpp_charger_id");

ALTER TABLE public."site_attendants" ADD FOREIGN KEY ("user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."site_attendants" ("user_id");

ALTER TABLE public."attendant_station_assignments" ADD FOREIGN KEY ("attendant_id") REFERENCES public."site_attendants" (id);

CREATE INDEX ON public."attendant_station_assignments" ("attendant_id");

ALTER TABLE public."attendant_station_assignments" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."attendant_station_assignments" ("station_id");

ALTER TABLE public."attendant_approval_logs" ADD FOREIGN KEY ("session_id") REFERENCES public."charging_sessions" (id);

CREATE INDEX ON public."attendant_approval_logs" ("session_id");

ALTER TABLE public."attendant_approval_logs" ADD FOREIGN KEY ("attendant_id") REFERENCES public."site_attendants" (id);

CREATE INDEX ON public."attendant_approval_logs" ("attendant_id");

ALTER TABLE public."attendant_approval_logs" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."attendant_approval_logs" ("station_id");

ALTER TABLE public."attendant_session_actions" ADD FOREIGN KEY ("session_id") REFERENCES public."charging_sessions" (id);

CREATE INDEX ON public."attendant_session_actions" ("session_id");

ALTER TABLE public."attendant_session_actions" ADD FOREIGN KEY ("attendant_id") REFERENCES public."site_attendants" (id);

CREATE INDEX ON public."attendant_session_actions" ("attendant_id");

ALTER TABLE public."attendant_session_actions" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."attendant_session_actions" ("station_id");

ALTER TABLE public."attendant_meter_readings" ADD FOREIGN KEY ("session_id") REFERENCES public."charging_sessions" (id);

CREATE INDEX ON public."attendant_meter_readings" ("session_id");

ALTER TABLE public."attendant_meter_readings" ADD FOREIGN KEY ("attendant_id") REFERENCES public."site_attendants" (id);

CREATE INDEX ON public."attendant_meter_readings" ("attendant_id");

ALTER TABLE public."attendant_meter_readings" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."attendant_meter_readings" ("station_id");

ALTER TABLE public."attendant_meter_readings" ADD FOREIGN KEY ("charger_id") REFERENCES public."chargers" (id);

CREATE INDEX ON public."attendant_meter_readings" ("charger_id");

ALTER TABLE public."attendant_meter_readings" ADD FOREIGN KEY ("connector_id") REFERENCES public."connectors" (id);

CREATE INDEX ON public."attendant_meter_readings" ("connector_id");

ALTER TABLE public."attendant_meter_photos" ADD FOREIGN KEY ("meter_reading_id") REFERENCES public."attendant_meter_readings" (id);

CREATE INDEX ON public."attendant_meter_photos" ("meter_reading_id");

ALTER TABLE public."operational_alerts" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."operational_alerts" ("station_id");

ALTER TABLE public."operational_alerts" ADD FOREIGN KEY ("charger_id") REFERENCES public."chargers" (id);

CREATE INDEX ON public."operational_alerts" ("charger_id");

ALTER TABLE public."operational_alerts" ADD FOREIGN KEY ("connector_id") REFERENCES public."connectors" (id);

CREATE INDEX ON public."operational_alerts" ("connector_id");

ALTER TABLE public."operational_alerts" ADD FOREIGN KEY ("session_id") REFERENCES public."charging_sessions" (id);

CREATE INDEX ON public."operational_alerts" ("session_id");

ALTER TABLE public."alert_status_history" ADD FOREIGN KEY ("alert_id") REFERENCES public."operational_alerts" (id);

CREATE INDEX ON public."alert_status_history" ("alert_id");

ALTER TABLE public."station_operational_status" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."station_operational_status" ("station_id");

ALTER TABLE public."charger_manual_status" ADD FOREIGN KEY ("charger_id") REFERENCES public."chargers" (id);

CREATE INDEX ON public."charger_manual_status" ("charger_id");

ALTER TABLE public."charger_manual_status" ADD FOREIGN KEY ("connector_id") REFERENCES public."connectors" (id);

CREATE INDEX ON public."charger_manual_status" ("connector_id");

ALTER TABLE public."fault_reports" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."fault_reports" ("station_id");

ALTER TABLE public."fault_reports" ADD FOREIGN KEY ("charger_id") REFERENCES public."chargers" (id);

CREATE INDEX ON public."fault_reports" ("charger_id");

ALTER TABLE public."fault_reports" ADD FOREIGN KEY ("connector_id") REFERENCES public."connectors" (id);

CREATE INDEX ON public."fault_reports" ("connector_id");

ALTER TABLE public."fault_report_photos" ADD FOREIGN KEY ("fault_report_id") REFERENCES public."fault_reports" (id);

CREATE INDEX ON public."fault_report_photos" ("fault_report_id");

ALTER TABLE public."maintenance_tasks" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."maintenance_tasks" ("station_id");

ALTER TABLE public."maintenance_tasks" ADD FOREIGN KEY ("charger_id") REFERENCES public."chargers" (id);

CREATE INDEX ON public."maintenance_tasks" ("charger_id");

ALTER TABLE public."maintenance_tasks" ADD FOREIGN KEY ("connector_id") REFERENCES public."connectors" (id);

CREATE INDEX ON public."maintenance_tasks" ("connector_id");

ALTER TABLE public."maintenance_tasks" ADD FOREIGN KEY ("fault_report_id") REFERENCES public."fault_reports" (id);

CREATE INDEX ON public."maintenance_tasks" ("fault_report_id");

ALTER TABLE public."maintenance_tasks" ADD FOREIGN KEY ("assigned_provider_id") REFERENCES public."maintenance_service_providers" (id);

CREATE INDEX ON public."maintenance_tasks" ("assigned_provider_id");

ALTER TABLE public."maintenance_task_history" ADD FOREIGN KEY ("maintenance_task_id") REFERENCES public."maintenance_tasks" (id);

CREATE INDEX ON public."maintenance_task_history" ("maintenance_task_id");

ALTER TABLE public."maintenance_work_logs" ADD FOREIGN KEY ("maintenance_task_id") REFERENCES public."maintenance_tasks" (id);

CREATE INDEX ON public."maintenance_work_logs" ("maintenance_task_id");

ALTER TABLE public."maintenance_task_spare_parts" ADD FOREIGN KEY ("maintenance_task_id") REFERENCES public."maintenance_tasks" (id);

CREATE INDEX ON public."maintenance_task_spare_parts" ("maintenance_task_id");

ALTER TABLE public."maintenance_task_spare_parts" ADD FOREIGN KEY ("spare_part_id") REFERENCES public."maintenance_spare_parts" (id);

CREATE INDEX ON public."maintenance_task_spare_parts" ("spare_part_id");

ALTER TABLE public."maintenance_verifications" ADD FOREIGN KEY ("maintenance_task_id") REFERENCES public."maintenance_tasks" (id);

CREATE INDEX ON public."maintenance_verifications" ("maintenance_task_id");

ALTER TABLE public."report_jobs" ADD FOREIGN KEY ("report_definition_id") REFERENCES public."report_definitions" (id);

CREATE INDEX ON public."report_jobs" ("report_definition_id");

ALTER TABLE public."report_exports" ADD FOREIGN KEY ("report_job_id") REFERENCES public."report_jobs" (id);

CREATE INDEX ON public."report_exports" ("report_job_id");

ALTER TABLE public."station_performance_daily" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."station_performance_daily" ("station_id");

ALTER TABLE public."charger_utilization_daily" ADD FOREIGN KEY ("charger_id") REFERENCES public."chargers" (id);

CREATE INDEX ON public."charger_utilization_daily" ("charger_id");

ALTER TABLE public."charger_utilization_daily" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."charger_utilization_daily" ("station_id");

ALTER TABLE public."energy_consumption_daily" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."energy_consumption_daily" ("station_id");

ALTER TABLE public."energy_consumption_daily" ADD FOREIGN KEY ("charger_id") REFERENCES public."chargers" (id);

CREATE INDEX ON public."energy_consumption_daily" ("charger_id");

ALTER TABLE public."revenue_summary_daily" ADD FOREIGN KEY ("station_id") REFERENCES public."stations" (id);

CREATE INDEX ON public."revenue_summary_daily" ("station_id");

ALTER TABLE public."notification_templates" ADD FOREIGN KEY ("notification_type_id") REFERENCES public."notification_types" (id);

CREATE INDEX ON public."notification_templates" ("notification_type_id");

ALTER TABLE public."notifications" ADD FOREIGN KEY ("user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."notifications" ("user_id");

ALTER TABLE public."notifications" ADD FOREIGN KEY ("notification_type_id") REFERENCES public."notification_types" (id);

CREATE INDEX ON public."notifications" ("notification_type_id");

ALTER TABLE public."notification_reads" ADD FOREIGN KEY ("notification_id") REFERENCES public."notifications" (id);

CREATE INDEX ON public."notification_reads" ("notification_id");

ALTER TABLE public."notification_reads" ADD FOREIGN KEY ("user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."notification_reads" ("user_id");

ALTER TABLE public."notification_preferences" ADD FOREIGN KEY ("user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."notification_preferences" ("user_id");

ALTER TABLE public."notification_preferences" ADD FOREIGN KEY ("notification_type_id") REFERENCES public."notification_types" (id);

CREATE INDEX ON public."notification_preferences" ("notification_type_id");

ALTER TABLE public."payment_method_configs" ADD FOREIGN KEY ("payment_method_id") REFERENCES public."payment_methods" (id);

CREATE INDEX ON public."payment_method_configs" ("payment_method_id");

ALTER TABLE public."api_logs" ADD FOREIGN KEY ("user_id") REFERENCES public."users" (id);

CREATE INDEX ON public."api_logs" ("user_id");

ALTER TABLE public."ocpp_system_logs" ADD FOREIGN KEY ("charger_id") REFERENCES public."chargers" (id);

CREATE INDEX ON public."ocpp_system_logs" ("charger_id");

ALTER TABLE public."payment_gateway_logs" ADD FOREIGN KEY ("payment_id") REFERENCES public."payments" (id);

CREATE INDEX ON public."payment_gateway_logs" ("payment_id");

COMMIT;
