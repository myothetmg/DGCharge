-- Read-only inventory for a newly created DGCharge demo project.
BEGIN READ ONLY;

SELECT current_database() AS database_name,
       current_setting('server_version') AS postgres_version,
       current_user AS connected_role;

SELECT a.name, a.default_version, a.installed_version,
       n.nspname AS installed_schema
FROM pg_available_extensions AS a
LEFT JOIN pg_extension AS e ON e.extname = a.name
LEFT JOIN pg_namespace AS n ON n.oid = e.extnamespace
WHERE a.name IN ('btree_gist', 'pgcrypto', 'postgis')
ORDER BY a.name;

SELECT n.nspname AS schema_name, c.relkind AS object_type, count(*) AS objects
FROM pg_class AS c
JOIN pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname IN ('public', 'dg_financial_private')
  AND c.relkind IN ('r', 'p', 'S', 'v', 'm')
  AND NOT EXISTS (
    SELECT 1 FROM pg_depend AS d
    WHERE d.classid = 'pg_class'::regclass
      AND d.objid = c.oid AND d.deptype = 'e'
  )
GROUP BY n.nspname, c.relkind
ORDER BY n.nspname, c.relkind;

SELECT rolname, rolcanlogin, rolsuper, rolcreaterole
FROM pg_roles
WHERE rolname = current_user OR rolname LIKE 'dgcharge\_%' ESCAPE '\'
ORDER BY rolname;

SELECT pg_size_pretty(pg_database_size(current_database())) AS database_size;

COMMIT;
