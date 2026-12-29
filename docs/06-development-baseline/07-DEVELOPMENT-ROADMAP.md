# DGCharge Development Roadmap

Version: 1.0
Baseline date: 2026-12-26

## Completed Foundation

- Database consolidation
- Permanent IAM and financial integration
- Selected backend API verification
- Authentication and session security verification
- Concurrent wallet verification
- Database backup and restore verification
- Test database cleanup
- Isolated PostgreSQL cluster archive
- Development environment closeout

## Stage 06: Development Baseline

- Establish baseline documentation.
- Preserve permanent migration artifacts.
- Establish safe Git version control.
- Resolve Node.js engine compatibility.
- Maintain an accurate API implementation inventory.

## Stage 07: Core Application Development

### 07.01: Admin Portal Foundation

- Application shell
- Login page
- Authenticated routing
- Session management
- Sidebar navigation
- Shared design system
- Permission-aware interface
- Dashboard foundation

### 07.02: Administration and Operations

- User management
- Role and permission management
- Fleet management
- Driver and vehicle management
- Station management
- Charger and connector management
- Tariff management

### 07.03: Financial Integration

- Wallet hold HTTP API
- Payment simulator configuration
- Payment HTTP API
- Cash settlement HTTP API
- Refund workflows
- Financial administration interfaces

### 07.04: Charging Infrastructure

- OCPP 1.6J
- OCPP 2.0.1
- OCPP development simulator
- Charger connectivity
- Connector availability
- Charging session lifecycle
- Reservation lifecycle
- Meter values and billing

### 07.05: Fleet Portal

- Company wallet
- Driver management
- Vehicle management
- Approved charging stations
- Spending limits
- Company Pays
- Driver Pays
- Split Payment
- Emergency driver-paid charging

### 07.06: Station Partner Portal

- Partner-owned stations
- Charging activity
- Revenue share
- Settlement records
- Partner payouts

### 07.07: Driver Mobile Application

- Phone registration and verification
- Hybrid authentication
- Vehicle management
- Nearby station discovery
- Map and list views
- Station and charger search
- Connector selection
- Reservation
- Charging status
- Wallet and payment
- Charging receipts

### 07.08: Production Preparation

- KBZPay QR integration
- MPU integration
- Production OCPP connectivity
- Security verification
- Operational monitoring
- Deployment and recovery procedures
- User acceptance testing

## Implementation Policy

All application groups are in scope.
The sequence is an implementation order, not a reduction
of scope or a separate commercial release phase.
