# DGCharge Version Control and Runtime

Version: 1.0

## Runtime

- Observed Node.js: v26.15.1
- Observed npm: 11.21.3
- Declared Node.js engine: >=24 <25
- Node 24 compatibility: False
- Intended development Node.js major version: 24

The runtime was not upgraded or replaced by this stage.

Resolve any engine mismatch before installing new
frontend dependencies.

## Version Control

- Existing Git repository preserved.
- Sensitive file exclusions checked.
- No automatic Git staging performed.
- No automatic Git commit performed.
- No remote push performed.

Git ignore rules do not remove previously tracked files
or secrets from historical commits.

Review all intended source files before the initial
comprehensive source commit.

## Database Baseline

- Database: dgcharge
- Port: 5432
- Public tables: 160
- Schema SHA-256: A4E875AE0699AAF7CD09A6FB25ADFE3A1AA8F125FB9A5BB0D3DD61ACA270C4CD

The schema snapshot requires security review before
Git inclusion.

## Outstanding Tasks

- Review tracked and untracked source files.
- Review historical Git contents for secrets.
- Create the approved source baseline commit.
- Resolve Node.js engine compatibility.
- Complete reproducible database initialization.
- Implement future ordered incremental migrations.