import { Controller, Get, Param, ParseUUIDPipe, NotFoundException, Patch, Body, Header, Headers, BadRequestException, ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { Database } from '../../core/database';
import { DriverAuthService } from '../auth/driver-auth';

async function availabilityJoin(client: PoolClient): Promise<string> {
 const result = await client.query<{ can_resolve: boolean | null }>(`
  SELECT pg_catalog.has_function_privilege(
   pg_catalog.to_regprocedure('public.dg_resolve_connector_availability(uuid)'),
   'EXECUTE'
  ) AS can_resolve
 `);
 if (result.rows[0]?.can_resolve === true) {
  return 'LEFT JOIN LATERAL public.dg_resolve_connector_availability(c.id) a ON true';
 }
 return 'CROSS JOIN (SELECT NULL::boolean AS is_available, NULL::text AS price_per_kwh, NULL::text AS currency_code) a';
}

@Controller('driver')
export class DriverHomeController {
 constructor(private readonly db: Database, private readonly auth: DriverAuthService) {}
 @Get('profile') @Header('Cache-Control','no-store')
 async profile(@Headers('authorization') h:string) { const p=await this.auth.profile(h); return {id:p.id,full_name:p.full_name,phone:p.phone,driver_type:p.driver_type,driver_status:p.driver_status}; }
 @Patch('profile') @Header('Cache-Control','no-store')
 async updateProfile(@Headers('authorization') h:string,@Body() b:any) {
  const p=await this.auth.profile(h);
  if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==1||typeof b.full_name!=='string'||!b.full_name.trim()||b.full_name.trim().length>200||/[\x00-\x1f\x7f]/.test(b.full_name))throw new BadRequestException('Invalid name');
  const name=b.full_name.trim();
  return this.db.transaction(async c=>{
   const old=(await c.query(`SELECT p.user_id,p.full_name FROM public.user_profiles p JOIN public.drivers d ON d.user_id=p.user_id JOIN public.users u ON u.id=d.user_id WHERE d.id=$1 AND d.driver_status='active' AND u.status='active' AND u.deleted_at IS NULL AND u.phone_verified_at IS NOT NULL AND p.account_type='driver' FOR UPDATE OF p`,[p.id])).rows[0];
   if(!old)throw new ForbiddenException();
   await c.query('UPDATE public.user_profiles SET full_name=$2,updated_at=now() WHERE user_id=$1',[old.user_id,name]);
   await c.query('INSERT INTO public.audit_logs(actor_user_id,action,entity_type,entity_id,old_values,new_values) VALUES($1,$2,$3,$4,$5,$6)',[old.user_id,'drivers.self_update','drivers',p.id,JSON.stringify({full_name:old.full_name}),JSON.stringify({full_name:name})]);
   return {...p,full_name:name};
  });
 }
 @Get('vehicles') @Header('Cache-Control','no-store')
 async vehicles(@Headers('authorization') h:string) { const data=await this.home(h); return data.vehicles; }
 @Get('stations') @Header('Cache-Control','no-store')
 async discover(@Headers('authorization') h:string) {
  await this.auth.profile(h);
  return this.db.transaction(async c=>{
   await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
   const s=await c.query(`SELECT id,station_name,station_code,city,address_line,ST_Y(location::geometry) AS latitude,ST_X(location::geometry) AS longitude FROM public.stations WHERE status='active' AND deleted_at IS NULL ORDER BY station_name,id LIMIT 501`);
   if(s.rows.length>500)throw new ServiceUnavailableException('Station discovery capacity exceeded');
   const availability = await availabilityJoin(c);
   const rows=await c.query(`SELECT ch.station_id,ch.charger_code,ch.max_power_kw::text AS charger_power,c.id,c.connector_type,c.max_power_kw::text AS power,a.is_available,a.price_per_kwh::text,a.currency_code FROM public.chargers ch JOIN public.connectors c ON c.charger_id=ch.id ${availability} WHERE ch.deleted_at IS NULL AND ch.station_id=ANY($1::uuid[]) ORDER BY ch.station_id,ch.id,c.id LIMIT 10001`,[s.rows.map(x=>x.id)]);
   if(rows.rows.length>10000)throw new ServiceUnavailableException('Connector discovery capacity exceeded');
   return s.rows.map(x=>({...x,connectors:rows.rows.filter(y=>y.station_id===x.id).map(({station_id,...v})=>v)}));
  });
 }

 @Get('stations/:id') @Header('Cache-Control','no-store')
 async stationDetail(@Headers('authorization') h:string,@Param('id',ParseUUIDPipe) id:string) {
  await this.auth.profile(h);
  return this.db.transaction(async c=>{
   await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
   const s=(await c.query(`SELECT id,station_name,station_code,city,address_line FROM public.stations WHERE id=$1 AND status='active' AND deleted_at IS NULL`,[id])).rows[0];
   if(!s)throw new NotFoundException();
   const availability = await availabilityJoin(c);
   const rows=await c.query(`SELECT ch.id AS charger_id,ch.charger_code,ch.ocpp_version,e.id AS evse_id,e.evse_number,c.id,c.connector_number,c.connector_type,c.max_power_kw::text AS power,a.is_available,a.price_per_kwh::text,a.currency_code FROM public.chargers ch JOIN public.connectors c ON c.charger_id=ch.id LEFT JOIN public.evse_connector_mappings m ON m.connector_id=c.id AND m.charger_id=ch.id LEFT JOIN public.evses e ON e.id=m.evse_id AND e.charger_id=ch.id ${availability} WHERE ch.station_id=$1 AND ch.deleted_at IS NULL ORDER BY ch.charger_code,ch.id,e.evse_number,c.connector_number,c.id LIMIT 10001`,[id]);
   if(rows.rows.length>10000)throw new ServiceUnavailableException('Connector capacity exceeded');
   return {...s,connectors:rows.rows};
  });
 }
 @Get('home') @Header('Cache-Control','no-store')
 async home(@Headers('authorization') h:string) {
  const p=await this.auth.profile(h);
  return this.db.transaction(async c=>{
   await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
   const id=p.id;
   const w=await c.query(`SELECT w.status AS wallet_status,a.status AS account_status,a.available_balance::text,a.held_balance::text FROM public.wallets w LEFT JOIN public.wallet_accounts a ON a.wallet_id=w.id AND a.account_code='MAIN' WHERE w.owner_driver_id=$1 AND w.wallet_type='personal' AND w.status<>'closed' AND w.currency_code='MMK' LIMIT 2`,[id]);
   if(w.rows.length>1)throw new ServiceUnavailableException('Ambiguous wallet');
   const f=await c.query(`SELECT DISTINCT f.id,f.company_name FROM public.fleet_driver_memberships m JOIN public.fleets f ON f.id=m.fleet_id WHERE m.driver_id=$1 AND m.membership_status='active' AND m.effective_from<=now() AND (m.effective_to IS NULL OR m.effective_to>now()) AND f.status='active' AND f.deleted_at IS NULL LIMIT 2`,[id]);
   const fleet=p.driver_type==='fleet'&&f.rows.length===1?f.rows[0]:null;
   const v=await c.query(`SELECT v.id,v.plate_number,v.brand,v.model,v.owner_type FROM public.vehicles v WHERE v.deleted_at IS NULL AND v.status='active' AND (($3::boolean AND v.owner_type='individual_driver' AND v.owner_driver_id=$1) OR ($2::uuid IS NOT NULL AND v.owner_type='fleet' AND v.owner_fleet_id=$2 AND EXISTS(SELECT 1 FROM public.vehicle_driver_assignments a WHERE a.vehicle_id=v.id AND a.driver_id=$1 AND a.is_active AND a.effective_from<=now() AND (a.effective_to IS NULL OR a.effective_to>now())))) ORDER BY v.plate_number LIMIT 20`,[id,fleet?.id??null,p.driver_type==='individual']);
   const s=await c.query(`SELECT id,station_id,session_status,energy_consumed_kwh::text,started_at FROM public.charging_sessions WHERE driver_id=$1 AND session_status IN ('starting','preparing','charging','stopping') AND ended_at IS NULL ORDER BY created_at DESC NULLS LAST LIMIT 10`,[id]);
   const stations=await c.query(`SELECT id,station_name,city,address_line FROM public.stations WHERE status='active' AND deleted_at IS NULL ORDER BY station_name,id LIMIT 5`);
   return {driver:{id,full_name:p.full_name,driver_type:p.driver_type},wallet:w.rows[0]??null,fleet:fleet?{company_name:fleet.company_name}:null,vehicles:v.rows,active_sessions:s.rows,stations:stations.rows,spending_limit:null,payment_policy:null,availability:null};
  });
 }
}
