// Generate one reviewable, transactional psql input. Never connects to a database.
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {createHash}=require('node:crypto')
const files={
 '001_administration.sql':'43398AABDAAEC01B2118A6057974364CBF76E1B390CC834EF02741DD13DBA81A',
 '002_cash_permissions.sql':'5CFB1A412EAAAE278F178964A9F955FDBF03CBB50714687FAB7FA0FFE54075C4',
 '003_signed_replay_and_scope.sql':'4AAD9A72AEC7838A2FC1B74BE51A45924648C220EC56B27A121F345F27F55FC9'
}
const migrations=Object.entries(files).map(([file,checksum])=>{
 const data=readFileSync(join(__dirname,'../database/migrations',file))
 if(createHash('sha256').update(data).digest('hex').toUpperCase()!==checksum)throw Error('Unexpected migration checksum: '+file)
 const text=data.toString('utf8').trim()
 if(!text.startsWith('BEGIN;')||!text.endsWith('COMMIT;'))throw Error('Unexpected SQL boundaries')
 return '-- '+file+' '+checksum+'\n'+text.slice(6,-7)
})
const targets={'--dry-run':'ROLLBACK','--apply':'COMMIT'}
const mode=process.argv[2],db=process.argv[3]
if(!Object.hasOwn(targets,mode)||!['dgcharge','isolated01f_acceptance'].includes(db))throw Error('Specify --dry-run or --apply and target database')
const port=db==='dgcharge'?5432:56183
console.log(String.raw`\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';
SET LOCAL search_path=pg_catalog,public;
DO $preflight$
BEGIN
 IF current_database()<>'${db}' OR inet_server_port() IS DISTINCT FROM ${port} OR inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet
 OR current_setting('server_version_num')::int/10000<>18 THEN RAISE EXCEPTION 'Unexpected target'; END IF;
 IF (SELECT count(*) FROM pg_proc WHERE pronamespace='public'::regnamespace AND (proname,md5(prosrc)) IN (
 ('dg_cash_actor','3af946c1ae2238e82ab4f844d0edf2bd'),
 ('dg_cash_report','4a0e5866cbaaa330b0b8f3f75c5bfa38'),
 ('dg_iam_change_signed','bb535b9bcfe70a5c3b55f605d37b2f54'),
 ('dg_iam_credential_signed','4ddd046ef5a7dee189fdeaa67a50a574'),
 ('dg_iam_manage_json_signed','2b84c84aac03a61136cbd3c54b4709d5'),
 ('dg_iam_revoke_sessions_signed','97a06af683b998518a3f8b4eb90bcc41')))<>6
 THEN RAISE EXCEPTION 'Signed or cash routine drift'; END IF;
 IF EXISTS(SELECT FROM public.permissions WHERE permission_code IN ('cash.report','cash.verify'))
 THEN RAISE EXCEPTION 'Review existing cash permissions'; END IF;
END $preflight$;
${migrations.join('\n')}
DO $verify$
BEGIN
 IF EXISTS(SELECT 1 FROM public.permissions p JOIN public.role_permissions rp ON rp.permission_id=p.id WHERE p.permission_code IN ('cash.report','cash.verify'))
 OR (SELECT count(*) FROM public.permissions WHERE permission_code IN ('cash.report','cash.verify'))<>2
 OR EXISTS(SELECT FROM public.users u WHERE station_scope IS DISTINCT FROM CASE WHEN EXISTS(SELECT FROM public.user_station_assignments a WHERE a.user_id=u.id AND a.revoked_at IS NULL) THEN 'selected' ELSE 'none' END)
 THEN RAISE EXCEPTION 'Unexpected grants or station scope'; END IF;
END $verify$;
${targets[mode]};`)

