// Run from D:\Projects\DGCharge with Node 24. PostgreSQL tools own the password prompts.
const fs=require('node:fs'), path=require('node:path'), {spawnSync}=require('node:child_process')
const {createHash}=require('node:crypto'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..')
process.chdir(root)
const recovery='D:/DGCharge-Recovery/01F-20261226-235324'
const baseline='D:/DGCharge-Recovery/batch01f-pre-migration-20261227-000010386'
const review=path.join(recovery,'01F-reviewed-main.sql')
const hash=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase()
const mode=process.argv[2]
const live=['-h','127.0.0.1','-p','5432','-U','postgres','-d','dgcharge','-W']
const checksql=path.join(root,'scripts','admin-01f-validate.sql')
const env={...process.env}
for(const k of Object.keys(env))if(/^PG/i.test(k))delete env[k]
function command(tool,args,options={}){
 const result=spawnSync(path.join('C:/Program Files/PostgreSQL/18/bin',tool+'.exe'),args,{stdio:'inherit',env,...options})
 if(result.status!==0)throw Error(tool+' failed. Check the terminal and verify database state before retrying.')
 return result.stdout
}
function canonical(p){return fs.readFileSync(p,'utf8').replace(/^\\(?:un)?restrict [a-zA-Z0-9]+\r?$/gm,'').replaceAll('\r','')}
function restore(folder,dump){
 const schema=path.join(folder,'schema.sql')
 command('pg_restore',['--schema-only','-f',schema,dump])
 if(canonical(schema)!==canonical(path.join(baseline,'schema.sql')))throw Error('Schema differs from reviewed baseline. Stop for review.')
 const pgdata=path.join(recovery,'isolated')
 const testEnv={...env,PGUSER:'postgres',PGPORT:'56183',PGHOST:'127.0.0.1',PGDATABASE:'postgres',PGPASSWORD:fs.readFileSync(path.join(recovery,'test-password'),'ascii').trim()}
 const isolated=(tool,args,stdio='inherit')=>command(tool,args,{env:testEnv,stdio})
 isolated('pg_ctl',['-D',pgdata,'-l',path.join(recovery,'postgres.log'),'-o','-p 56183 -h 127.0.0.1','-w','start'])
 try{
 const actual=String(isolated('psql',['-XAtw','-c','show data_directory'],'pipe')).trim()
 assert.equal(path.resolve(actual).toLowerCase(),path.resolve(pgdata).toLowerCase())
 const name='verify01f_'+Date.now()
 isolated('createdb',['-w',name])
 isolated('pg_restore',['-w','-e','-d',name,dump])
 isolated('psql',['-Xw','-v','ON_ERROR_STOP=1','-d',name,'-c',"select count(*) as restored_users from public.users; select count(*) as restored_permissions from public.permissions;"])
 fs.writeFileSync(path.join(folder,'restore.txt'),name+'\n'+hash(dump)+'\n'+hash(schema)+'\n')
 }finally{isolated('pg_ctl',['-D',pgdata,'-m','smart','-w','stop'])}
}
async function main(){
 if(mode==='--validate'){command('psql',['-X','-v','ON_ERROR_STOP=1',...live,'-f',checksql]);return}
 assert.ok(['--apply','--rehearse'].includes(mode))
 assert.equal(hash(review),'8F33CDB911237884AF1DBD0B67A205A02816D7E284B4D3D4B65E607C614C6950')
 assert.equal(hash(path.join(baseline,'schema.sql')),'4189EC51925B0AC86658393D7BB7E9F0DFBE074EFD2EB484BBF8526ED9220462')
 const folder='D:/DGCharge-Recovery/01F-'+mode.slice(2)+'-'+Date.now()
 fs.mkdirSync(folder)
 console.log('Recovery folder',folder)
 if(mode==='--rehearse'){restore(folder,path.join(baseline,'database.dump'));return}
 process.loadEnvFile('.env')
 const {Client}=require('pg')
 const client=new Client({host:'127.0.0.1',port:5432,database:'dgcharge',user:process.env.DB_USER,password:process.env.DB_PASSWORD})
 await client.connect()
 let snapshot
 try{
 const result=await client.query("select system_identifier::text as cluster,pg_current_snapshot()::text as snap,pg_is_in_recovery() as standby from pg_control_system()")
 const info=result.rows[0]
 assert.equal(info.cluster,'7721773128836526484')
 assert.equal(info.standby,false)
 if(!/^[0-9]+:[0-9]+:$/.test(info.snap))throw Error('Pending writes. Pause writers and retry.')
 snapshot=info.snap
 }finally{await client.end()}
 console.log('Keep writers paused. Prompt 1 of 2: fresh full backup. Enter the local PostgreSQL administrator password here only.')
 const dump=path.join(folder,'database.dump')
 command('pg_dump',[...live,'-Fc','-f',dump])
 const checksum=hash(dump)
 restore(folder,dump)
 assert.equal(hash(dump),checksum)
 const sql=fs.readFileSync(review,'utf8')
 assert.equal(hash(review),'8F33CDB911237884AF1DBD0B67A205A02816D7E284B4D3D4B65E607C614C6950')
 const guard="DO $guard$ BEGIN IF (SELECT system_identifier::text FROM pg_control_system()) <> '7721773128836526484' OR pg_is_in_recovery() OR pg_current_snapshot()::text <> '"+snapshot+"' THEN RAISE EXCEPTION 'Cluster changed or intervening transaction. Verify and refresh backup.'; END IF; END $guard$;"
 const input=path.join(folder,'guarded.sql')
 if(!/^BEGIN;$/m.test(sql))throw Error('Missing transaction')
 fs.writeFileSync(input,sql.replace(/^BEGIN;$/m,()=> 'BEGIN;\n'+guard))
 console.log('Full restore succeeded. Prompt 2 of 2: transactional migration and verification.')
 command('psql',['-X','-v','ON_ERROR_STOP=1',...live,'-f',input,'-f',checksql])
 fs.writeFileSync(path.join(folder,'validated.txt'),new Date().toISOString())
 console.log('Migration committed and validated. Return to Codex for backend restart.')
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
