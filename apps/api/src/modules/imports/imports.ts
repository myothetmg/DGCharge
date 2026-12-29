import {PoolClient} from 'pg';
import {createHash,createHmac,timingSafeEqual,randomUUID} from 'node:crypto';
import {FleetService} from '../fleets/fleet';
import {DriverService} from '../fleets/drivers';
import {VehicleService} from '../fleets/vehicles';
import {ConflictException} from '@nestjs/common';
import {FileInterceptor} from '@nestjs/platform-express';
import {parseWorkbook,MAX_UPLOAD} from './workbook';
import {Controller,Post,Get,Body,Param,Req,UseGuards,Injectable,BadRequestException,ForbiddenException,NotFoundException,Header,StreamableFile,UseInterceptors,UploadedFile} from '@nestjs/common';
import {AuthenticationGuard,PermissionGuard,RequirePermissions} from '../auth/guards';
import {Database} from '../../core/database';
import {normalizePhone,nameOf} from '../fleets/drivers';
import {plate,fields} from '../fleets/vehicles';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const importTemplates:Record<string,()=>Buffer> = {
  'fleet-companies': () => readFileSync(resolve(__dirname,'../../../../../templates/Fleet_Companies.xlsx')),
  'individual-drivers': () => readFileSync(resolve(__dirname,'../../../../../templates/Individual_Drivers.xlsx')),
  'fleet-drivers': () => readFileSync(resolve(__dirname,'../../../../../templates/Fleet_Drivers.xlsx')),
  'fleet-vehicles': () => readFileSync(resolve(__dirname,'../../../../../templates/Fleet_Vehicles.xlsx')),
  'vehicle-assignments': () => readFileSync(resolve(__dirname,'../../../../../templates/Vehicle_Assignments.xlsx'))
};
export const columns:Record<string,string[]> = {"fleet-companies": ["fleet_code", "company_name", "company_phone", "company_email", "company_address", "notes"], "individual-drivers": ["phone", "full_name"], "fleet-drivers": ["phone", "full_name"], "fleet-vehicles": ["plate_number", "brand", "model"], "vehicle-assignments": ["driver_phone", "plate_number"]};
const perms:Record<string,string>={'fleet-companies':'fleet.create','individual-drivers':'driver.create','fleet-drivers':'driver.create','fleet-vehicles':'fleet.vehicle.create','vehicle-assignments':'fleet.vehicle.assign'};
export function validateRow(type:string,b:any){
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).some(k=>!columns[type].includes(k)))throw new BadRequestException('Invalid columns');
 if(type.endsWith('drivers'))return {phone:normalizePhone(b.phone),full_name:nameOf(b,true)};
 if(type==='fleet-vehicles')return fields(b,true);
 if(type==='vehicle-assignments')return {driver_phone:normalizePhone(b.driver_phone),plate_number:plate(b.plate_number)};
 const out:Record<string,string|null>={};const limits=[50,200,30,255,2000,2000];
 columns[type].forEach((k,i)=>{const v=b[k];if((v===null||v===undefined||v==='')&&i>1){out[k]=null;return;}if(typeof v!=='string'||!v.trim()||v.trim().length>limits[i])throw new BadRequestException('Invalid '+k);out[k]=v.trim();});
 out.fleet_code=out.fleet_code!.toUpperCase();if(!/^[A-Z0-9][A-Z0-9_-]*$/.test(out.fleet_code))throw new BadRequestException('Invalid fleet code');if(out.company_email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.company_email))throw new BadRequestException('Invalid email');return out;
}
@Injectable() export class ImportsService {
 constructor(private readonly db:Database,private readonly fleets:FleetService,private readonly drivers:DriverService,private readonly vehicles:VehicleService){}
 authorize(u:any,t:string){if(!Object.hasOwn(columns,t))throw new BadRequestException('Unknown import type');if(!u.permissions.includes(perms[t])||(u.account_type!=='application_user'&&(u.account_type!=='fleet_manager'||['fleet-companies','individual-drivers'].includes(t))))throw new ForbiddenException();}
 async preview(u:any,b:any,client?:PoolClient){const t=b?.type;this.authorize(u,t);const f=b.fleet_id??null;const scoped=!['fleet-companies','individual-drivers'].includes(t);if(scoped?(typeof f!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(f)):f!==null)throw new BadRequestException('Invalid fleet_id');if(!Array.isArray(b.rows)||!b.rows.length||b.rows.length>1000)throw new BadRequestException('1 to 1000 rows required');
 return (client ? (work:(c:PoolClient)=>Promise<any>)=>work(client) : this.db.transaction.bind(this.db))(async c=>{if(scoped){if(u.account_type!=='application_user'&&!(await c.query('SELECT id FROM user_fleet_assignments WHERE user_id=$1 AND fleet_id=$2 AND revoked_at IS NULL FOR SHARE',[u.id,f])).rowCount)throw new ForbiddenException();if(!(await c.query('SELECT id FROM fleets WHERE id=$1 AND deleted_at IS NULL',[f])).rowCount)throw new NotFoundException();}
 const seen=new Set<string>();const errors:{row:number;message:string}[]=[];let valid=0;
 for(let i=0;i<b.rows.length;i++){let v:any;try{v=validateRow(t,b.rows[i]);}catch(e){errors.push({row:i+2,message:(e as Error).message});continue;}const key=v.fleet_code??v.phone??v.plate_number;if(seen.has(key)){errors.push({row:i+2,message:'Duplicate in file'});continue;}seen.add(key);let conflict=false;
 if(t==='fleet-companies')conflict=!!(await c.query('SELECT 1 FROM fleets WHERE upper(fleet_code)=$1',[key])).rowCount;
 else if(t.endsWith('drivers'))conflict=!!(await c.query("SELECT 1 FROM users WHERE regexp_replace(phone,'[ -]','','g') IN ($1,$2,$3)",[key,key.slice(1),'0'+key.slice(3)])).rowCount;
 else if(t==='fleet-vehicles')conflict=!!(await c.query("SELECT 1 FROM vehicles WHERE upper(regexp_replace(plate_number,'[[:space:]]','','g'))=$1",[key])).rowCount;
 else {const vehicle=await c.query("SELECT id FROM vehicles WHERE owner_type='fleet' AND owner_fleet_id=$1 AND status='active' AND deleted_at IS NULL AND upper(regexp_replace(plate_number,'[[:space:]]','','g'))=$2",[f,key]);const ph=v.driver_phone;const driver=await c.query("SELECT d.id FROM drivers d JOIN users u ON u.id=d.user_id JOIN fleet_driver_memberships m ON m.driver_id=d.id WHERE m.fleet_id=$1 AND m.membership_status='active' AND m.effective_from<=now() AND (m.effective_to IS NULL OR m.effective_to>now()) AND d.driver_type='fleet' AND d.driver_status='active' AND u.status='active' AND u.deleted_at IS NULL AND regexp_replace(u.phone,'[ -]','','g') IN ($2,$3,$4)",[f,ph,ph.slice(1),'0'+ph.slice(3)]);conflict=vehicle.rows.length!==1||driver.rows.length!==1;if(!conflict)conflict=!!(await c.query("SELECT 1 FROM vehicle_driver_assignments WHERE vehicle_id=$1 AND is_active UNION ALL SELECT 1 FROM charging_sessions WHERE vehicle_id=$1 AND lower(session_status) IN ('starting','preparing','charging','suspended','finishing') UNION ALL SELECT 1 FROM reservations WHERE vehicle_id=$1 AND lower(reservation_status) IN ('pending','confirmed','arrived','charging') LIMIT 1",[vehicle.rows[0].id])).rowCount;}
 if(conflict)errors.push({row:i+2,message:'Existing record or unavailable assignment'});else valid++;
 }return {type:t,fleet_id:f,total:b.rows.length,valid,invalid:errors.length,errors,ready:errors.length===0,committed:false};});}
 private digest(b:any){return createHash('sha256').update(JSON.stringify([b.type,b.fleet_id??null,b.rows.map((r:any)=>validateRow(b.type,r))])).digest('hex');}
 private sign(value:string){const secret=process.env.AUTH_JWT_SECRET;if(!secret)throw new Error('Missing signing secret');return createHmac('sha256',secret).update('dgcharge-import-v1:'+value).digest('hex');}
 async prepare(u:any,b:any){const result=await this.preview(u,b);if(!result.ready)return result;const rows=b.rows.map((r:any)=>validateRow(b.type,r));const payload={type:b.type,fleet_id:b.fleet_id??null,rows};const value=Buffer.from(JSON.stringify({actor:u.id,digest:this.digest(payload),expires:Date.now()+900000})).toString('base64url');return {...result,rows,preview_reference:value+'.'+this.sign(value)};}
 async commit(u:any,b:any){
  if(!b||Object.keys(b).some(k=>!['type','fleet_id','rows','preview_reference','idempotency_key','confirm'].includes(k))||b.confirm!==true||typeof b.idempotency_key!=='string'||!/^[A-Za-z0-9_-]{16,100}$/.test(b.idempotency_key)||typeof b.preview_reference!=='string'||b.preview_reference.length>2048||!Array.isArray(b.rows)||!b.rows.length||b.rows.length>1000)throw new BadRequestException('Invalid commit request');
  this.authorize(u,b.type);const digest=this.digest(b);const [value,sig,...extra]=b.preview_reference.split('.');if(extra.length||!value||!sig||!/^[a-f0-9]{64}$/.test(sig)||!timingSafeEqual(Buffer.from(sig,'hex'),Buffer.from(this.sign(value),'hex')))throw new BadRequestException('Invalid preview reference');
  let token:any;try{token=JSON.parse(Buffer.from(value,'base64url').toString());}catch{throw new BadRequestException('Invalid preview reference');}if(token.actor!==u.id||token.digest!==digest)throw new ForbiddenException();
  return this.db.transaction(async c=>{
   await c.query('SELECT pg_advisory_xact_lock(632053)');
   const f=b.fleet_id??null;
   if(f&&u.account_type!=='application_user'&&!(await c.query('SELECT id FROM user_fleet_assignments WHERE user_id=$1 AND fleet_id=$2 AND revoked_at IS NULL FOR SHARE',[u.id,f])).rowCount)throw new ForbiddenException();
   const prior=(await c.query('SELECT request_hash,result FROM dg_import_commits WHERE actor_id=$1 AND idempotency_key=$2',[u.id,b.idempotency_key])).rows[0];if(prior){if(prior.request_hash!==digest)throw new ConflictException('Idempotency key already used');return prior.result;}
   if(token.expires<Date.now())throw new BadRequestException('Preview expired');
   // Revalidate inside the shared import transaction.
   // RC5.3 Hotfix 02: Use existing advisory lock and service-level concurrency controls.
   const preview=await this.preview(u,b,c);if(!preview.ready)throw new ConflictException({message:'Import validation failed',errors:preview.errors});
   const batchId=randomUUID();
   await c.query("SELECT set_config('dgcharge.import_batch',$1,true)",[batchId]);
   const ids:string[]=[];const actor={id:u.id,global:u.account_type==='application_user'};
   for(const raw of b.rows){const v:any=validateRow(b.type,raw);let row:any;
    if(b.type==='fleet-companies')row=await this.fleets.create(u.id,v,c);
    else if(b.type.endsWith('drivers'))row=await this.drivers.create(actor,f,v,c);
    else if(b.type==='fleet-vehicles')row=await this.vehicles.create(u,v,f,c);
    else {const vehicle=(await c.query("SELECT id FROM vehicles WHERE owner_fleet_id=$1 AND upper(regexp_replace(plate_number,'[[:space:]]','','g'))=$2",[f,v.plate_number])).rows[0];const ph=v.driver_phone;const driver=(await c.query("SELECT d.id FROM drivers d JOIN users u ON u.id=d.user_id JOIN fleet_driver_memberships m ON m.driver_id=d.id WHERE m.fleet_id=$1 AND m.membership_status='active' AND m.effective_from<=now() AND (m.effective_to IS NULL OR m.effective_to>now()) AND regexp_replace(u.phone,'[ -]','','g') IN ($2,$3,$4)",[f,ph,ph.slice(1),'0'+ph.slice(3)])).rows[0];row=await this.vehicles.assign(u,driver.id,{vehicle_id:vehicle.id},c);}
    ids.push(row.id);
   }
   const result={type:b.type,fleet_id:f,total:ids.length,committed:true,record_ids:ids};await c.query('INSERT INTO dg_import_commits(actor_id,idempotency_key,request_hash,result,id,import_type,fleet_id,total_records) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[u.id,b.idempotency_key,digest,JSON.stringify(result),batchId,b.type,f,ids.length]);return result;
  });
 }

}
@Controller('imports') @UseGuards(AuthenticationGuard,PermissionGuard) export class ImportsController {
 constructor(private readonly s:ImportsService){}
 @Get('templates/:type') @RequirePermissions('import.preview') @Header('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') template(@Req() r:any,@Param('type') t:string){this.s.authorize(r.identity,t);const n=t.split('-').map(x=>x[0].toUpperCase()+x.slice(1)).join('_')+'.xlsx';return new StreamableFile(importTemplates[t](),{disposition:'attachment; filename="'+n+'"'});}
 @Post('upload') @RequirePermissions('import.preview') @UseInterceptors(FileInterceptor('file',{limits:{fileSize:MAX_UPLOAD,files:1,fields:2,parts:3,fieldSize:256}})) async upload(@Req() r:any,@Body() b:any,@UploadedFile() file:any){this.s.authorize(r.identity,b?.type);if(Object.keys(b).some(k=>!['type','fleet_id'].includes(k)))throw new BadRequestException('Invalid upload fields');const parsed=await parseWorkbook(file,columns[b.type]);const result=await this.s.prepare(r.identity,{type:b.type,fleet_id:b.fleet_id,rows:parsed.rows});return {...result,errors:result.errors.map((e: { row: number; message: string })=>({...e,row:parsed.numbers[e.row-2]}))};}
 @Post('commit') @RequirePermissions('import.preview','import.commit') commit(@Req() r:any,@Body() b:any){return this.s.commit(r.identity,b);}
 @Post('preview') @RequirePermissions('import.preview') preview(@Req() r:any,@Body() b:any){return this.s.prepare(r.identity,b);}
}
