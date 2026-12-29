"""Build a schema and non-personal reference-data migration from reviewed pg_restore output."""

import argparse
import re
from pathlib import Path


REFERENCE_TABLES = (
    "roles",
    "permissions",
    "role_account_types",
    "role_permissions",
    "ocpp_protocol_versions",
)

EXTENSION_OBJECTS = (
    "digest",
    "hmac",
    "geography",
    "geometry",
    "geography_columns",
    "geometry_columns",
    "spatial_ref_sys",
)


def prepare_schema(source: str) -> str:
    for pattern in (r"^CREATE TABLE public\.users \(", r"^CREATE TRIGGER ",
                    r"ADD CONSTRAINT .* PRIMARY KEY", r"ADD CONSTRAINT .* FOREIGN KEY",
                    r"^CREATE (?:UNIQUE )?INDEX "):
        if not re.search(pattern, source, re.MULTILINE):
            raise ValueError(f"Required full-schema object missing: {pattern}")

    # Supabase provisions the extensions separately; its managed role may own them.
    source = re.sub(r"^\\(?:un)?restrict [^\n]*\n", "", source, flags=re.MULTILINE)
    source = re.sub(r"^(?:CREATE EXTENSION IF NOT EXISTS|COMMENT ON EXTENSION) "
                    r"(?:btree_gist|pgcrypto|postgis)\b[^\n]*\n", "", source, flags=re.MULTILINE)
    source = re.sub(r"^GRANT (?:ALL ON FUNCTION|SELECT ON TABLE) public\."
                    r"(?:digest|hmac|geography_columns|geometry_columns|spatial_ref_sys)\b[^\n]*\n",
                    "", source, flags=re.MULTILINE)
    names = "|".join(EXTENSION_OBJECTS)
    source = re.sub(r"\bpublic\.(" + names + r")\b", r"extensions.\1", source)

    # PostgreSQL 17's non-superuser CREATE FUNCTION cannot attach a SET clause
    # for an unregistered custom parameter. Only the import audit trigger reads
    # this setting in the source. Preserve its isolation by allowing linkage
    # solely for the app role that actually performs the direct import writes.
    setting = r'^    SET "dgcharge\.import_batch" TO \'\'\n'
    source, setting_count = re.subn(setting, "", source, flags=re.MULTILINE)
    old_guard = " IF batch IS NOT NULL AND batch <> '' THEN"
    new_guard = " IF current_user = 'dgcharge_app' AND batch IS NOT NULL AND batch <> '' THEN"
    if setting_count != 18 or source.count(old_guard) != 1 or source.count("current_setting('dgcharge.import_batch',true)") != 1:
        raise ValueError("Import audit guard differs from the reviewed full backup")
    source = source.replace(old_guard, new_guard)
    return source


def prepare_reference_data(source: str) -> str:
    blocks = {}
    current_table = None
    current_lines = []
    for line in source.splitlines():
        if current_table is None:
            match = re.fullmatch(r"COPY public\.([a-z_]+) \(.*\) FROM stdin;", line)
            if match and match.group(1) in REFERENCE_TABLES:
                current_table = match.group(1)
                if current_table in blocks:
                    raise ValueError(f"Duplicate reference table: {current_table}")
                current_lines = [line]
        else:
            current_lines.append(line)
            if line == r"\.":
                blocks[current_table] = "\n".join(current_lines)
                current_table = None

    if set(blocks) != set(REFERENCE_TABLES) or current_table is not None:
        raise ValueError("Reference-data export is incomplete")

    return "-- Reference data only; no account or operational records.\n" + "\n\n".join(
        blocks[table] for table in REFERENCE_TABLES
    ) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("schema", type=Path)
    parser.add_argument("reference_data", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    schema = prepare_schema(args.schema.read_text(encoding="utf-8-sig"))
    data = prepare_reference_data(args.reference_data.read_text(encoding="utf-8-sig"))
    args.output.mkdir(parents=True, exist_ok=True)
    (args.output / "02_schema.sql").write_text(schema, encoding="utf-8", newline="\n")
    (args.output / "03_reference_data.sql").write_text(data, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
