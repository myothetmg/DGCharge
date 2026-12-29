# DGCharge Admin Portal Foundation

Version: 0.1.0

## Workspace

apps/admin

## Technology

- React 19
- TypeScript
- Vite 7
- React Router 7
- Lucide React
- Centralized CSS design tokens

## Development URL

http://127.0.0.1:5173

## API Proxy

/api requests are forwarded to:

http://127.0.0.1:3000

## Implemented

- Welcome page
- Login interface
- Responsive layout
- Centralized theme
- API client foundation
- Backend reachability indicator

## Verification

- Frontend dependency resolution
- esbuild runtime
- Frontend production build
- Backend TypeScript compatibility
- Backend Argon2 compatibility
- Existing API health
- Frontend source integrity

## Dependency Correction

The initial workspace installation did not resolve all
required frontend dependencies.

Dependencies were explicitly declared in the Admin
package manifest and installed from the monorepo root.

Existing frontend source files were preserved.

## Pending

- Staff authentication integration
- Access and refresh token lifecycle
- Protected routes
- Permission-aware navigation
- Dashboard
- English and Myanmar localization
- Browser integration testing

Login submission remains intentionally disabled.

## Development Command

    npm.cmd run dev --workspace @dgcharge/admin

## Build Command

    npm.cmd run build --workspace @dgcharge/admin
