import { Controller, Get, Post, Patch, Body, Param, Query, Req, UseGuards, ParseUUIDPipe, Injectable, ForbiddenException, BadRequestException, ConflictException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { createHmac, randomUUID } from 'node:crypto';
import { Database } from '../../core/database';
import { AuthenticationGuard, PermissionGuard, RequirePermissions, ScopeService } from '../auth/guards';
@Injectable()
export class RevenueShareService {
 constructor(private readonly db:Database, private readonly scope:ScopeService) {}
 private user(r:any) { if(r.identity?.account_type!=='application_user') throw new ForbiddenException(); return r.identity; }
 private filter = `( $2::boolean OR EXISTS(SELECT 1 FROM users u WHERE u.id=$1 AND u.status='active' AND u.deleted_at IS NULL AND ((u.station_scope='all' AND NOT EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=u.id AND r.role_code='site_attendant' AND (ur.expires_at IS NULL OR ur.expires_at>now()))) OR (u.station_scope='selected' AND EXISTS(SELECT 1 FROM user_station_assignments x WHERE x.user_id=u.id AND x.station_id=s.id AND x.revoked_at IS NULL)))))`;
 private projection = `a.*,s.station_code,s.station_name,p.partner_name,CASE WHEN a.status<>'active' THEN 'inactive' WHEN a.effective_from>now() THEN 'scheduled' WHEN a.effective_to<=now() THEN 'ended' ELSE 'active' END AS effective_status`;
 async list(r:any,q:any) { const u=this.user(r); const page=Number(q.page??1),limit=Number(q.limit??20); if(!Number.isSafeInteger(page)||page<1||page>100000||!Number.isSafeInteger(limit)||limit<1||limit>100) throw new BadRequestException(); const search=String(q.search??'').slice(0,200); const status=String(q.status??''); if(!['','active','inactive','scheduled','ended'].includes(status)) throw new BadRequestException(); const base=`FROM station_revenue_share_agreements a JOIN stations s ON s.id=a.station_id JOIN station_partners p ON p.id=a.partner_id WHERE ${this.filter} AND ($3='' OR concat_ws(' ',a.agreement_code,s.station_code,s.station_name,p.partner_name) ILIKE '%'||$3||'%') AND ($4='' OR (CASE WHEN a.status<>'active' THEN 'inactive' WHEN a.effective_from>now() THEN 'scheduled' WHEN a.effective_to<=now() THEN 'ended' ELSE 'active' END)=$4)`; const args=[u.id,u.roles.includes('root_admin'),search,status]; const total=Number((await this.db.query(`SELECT count(*) AS n ${base}`,args)).rows[0].n); const items=(await this.db.query(`SELECT ${this.projection} ${base} ORDER BY a.effective_from DESC,a.id LIMIT $5 OFFSET $6`,[...args,limit,(page-1)*limit])).rows; return {items,total,page,limit,total_pages:Math.ceil(total/limit)}; }
 async detail(r:any,id:string) { const u=this.user(r); const x=(await this.db.query(`SELECT ${this.projection} FROM station_revenue_share_agreements a JOIN stations s ON s.id=a.station_id JOIN station_partners p ON p.id=a.partner_id WHERE ${this.filter} AND a.id=$3`,[u.id,u.roles.includes('root_admin'),id])).rows[0]; if(!x) throw new NotFoundException(); return x; }
 async stations(r:any) { const u=this.user(r); return (await this.db.query(`SELECT s.id,s.station_code,s.station_name,p.id AS partner_id,p.partner_name FROM stations s JOIN station_partners p ON p.id=s.partner_id WHERE ${this.filter} AND s.deleted_at IS NULL AND s.ownership_type='partner_owned' AND p.status='active' ORDER BY s.station_code LIMIT 1000`,[u.id,u.roles.includes('root_admin')])).rows; }
 async current(r:any,id:string) { const u=this.user(r); await this.scope.assertAssigned(u,'station',id); return (await this.db.query(`SELECT ${this.projection} FROM station_revenue_share_agreements a JOIN stations s ON s.id=a.station_id JOIN station_partners p ON p.id=a.partner_id WHERE ${this.filter} AND s.id=$3 AND a.status='active' AND a.effective_from<=now() AND (a.effective_to IS NULL OR a.effective_to>now())`,[u.id,u.roles.includes('root_admin'),id])).rows[0]??null; }
 async stationList(r:any,q:any) {
 const u=this.user(r),page=Number(q.page??1),limit=Number(q.limit??20),search=String(q.search??'').slice(0,200),status=String(q.status??'');
 if(!Number.isSafeInteger(page)||page<1||page>100000||!Number.isSafeInteger(limit)||limit<1||limit>100||!['','active','scheduled','not_configured'].includes(status)) throw new BadRequestException();
 const base=`FROM stations s JOIN station_partners p ON p.id=s.partner_id LEFT JOIN LATERAL (SELECT a.* FROM station_revenue_share_agreements a WHERE a.station_id=s.id AND a.status='active' AND (a.effective_to IS NULL OR a.effective_to>now()) ORDER BY a.effective_from ASC,a.id LIMIT 1) a ON true WHERE ${this.filter} AND s.deleted_at IS NULL AND s.ownership_type='partner_owned'`;
 const state=`CASE WHEN a.id IS NULL THEN 'not_configured' WHEN a.effective_from>now() THEN 'scheduled' ELSE 'active' END`;
 const args=[u.id,u.roles.includes('root_admin')];
 const summary=(await this.db.query(`SELECT count(*)::int AS total,count(a.id)::int AS configured,count(*) FILTER(WHERE a.id IS NULL)::int AS not_configured,count(*) FILTER(WHERE ${state}='active')::int AS active,count(*) FILTER(WHERE ${state}='scheduled')::int AS scheduled ${base}`,args)).rows[0];
 const filtered=base+` AND ($3='' OR concat_ws(' ',s.station_code,s.station_name,p.partner_name) ILIKE '%'||$3||'%') AND ($4='' OR ${state}=$4)`;
 const total=Number((await this.db.query(`SELECT count(*) AS n ${filtered}`,[...args,search,status])).rows[0].n);
 const items=(await this.db.query(`SELECT s.id,s.station_code,s.station_name,p.partner_name,p.status AS partner_status,a.id AS agreement_id,a.partner_share_percent,a.dgcharge_share_percent,a.effective_from,a.effective_to,${state} AS effective_status ${filtered} ORDER BY s.station_code,s.id LIMIT $5 OFFSET $6`,[...args,search,status,limit,(page-1)*limit])).rows;
 return {items,total,page,limit,total_pages:Math.ceil(total/limit),summary};
 }
 async history(r:any,id:string,q:any) {
 const u=this.user(r),page=Number(q.page??1); if(!Number.isSafeInteger(page)||page<1||page>100000) throw new BadRequestException();
 const args=[u.id,u.roles.includes('root_admin'),id];
 const base=`FROM station_revenue_share_agreements a JOIN stations s ON s.id=a.station_id JOIN station_partners p ON p.id=a.partner_id WHERE ${this.filter} AND s.id=$3`;
 const total=Number((await this.db.query(`SELECT count(*) AS n ${base}`,args)).rows[0].n);
 return {items:(await this.db.query(`SELECT ${this.projection} ${base} ORDER BY a.effective_from DESC,a.id LIMIT 20 OFFSET $4`,[...args,(page-1)*20])).rows,total,page,total_pages:Math.ceil(total/20)};
 }
 async configure(r:any,id:string,b:any) {
 const u=this.user(r); await this.scope.assertAssigned(u,'station',id);
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).some(k=>!['partner_share_percent','effective_from','expected_agreement_id'].includes(k))||typeof b.partner_share_percent!=='number'||!Number.isFinite(b.partner_share_percent)||b.partner_share_percent<0||b.partner_share_percent>100||typeof b.effective_from!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(b.effective_from)||!(b.expected_agreement_id===null||typeof b.expected_agreement_id==='string')) throw new BadRequestException();
 const key=process.env.IAM_SIGNING_KEY_HEX; if(!key||! /^[0-9a-f]{64}$/i.test(key)) throw new ServiceUnavailableException();
 const target=randomUUID();
 try { await this.db.transaction(async c=>{
 await c.query('SELECT pg_advisory_xact_lock(82472002)');
 const rows=(await c.query(`SELECT id,effective_from,effective_to FROM station_revenue_share_agreements WHERE station_id=$1 AND status='active' AND (effective_to IS NULL OR effective_to>now()) ORDER BY effective_from,id`,[id])).rows;
 if(rows.length>1||(rows[0]?.id??null)!==b.expected_agreement_id) throw new ConflictException('Agreement changed or future agreement exists; refresh first');
 const invoke=async(op:string,tid:string,body:object)=>{const payload=JSON.stringify(body),nonce=randomUUID(),exp=Math.floor(Date.now()/1000)+30;const hash=(await c.query("SELECT encode(public.digest(convert_to($1::jsonb::text,'UTF8'),'sha256'),'hex') AS hash",[payload])).rows[0].hash;const sig=createHmac('sha256',Buffer.from(key,'hex')).update(['revenue.manage',u.id,u.sid,exp,nonce,op,tid,hash].join('|')).digest('hex');await c.query('SELECT public.dg_revenue_manage_signed($1,$2,$3,$4,$5,$6,$7,$8::jsonb)',[u.id,u.sid,exp,sig,nonce,op,tid,payload]);};
 const previous=rows[0];
 const selected=b.effective_from as string;
 const midnight=Date.parse(selected+'T00:00:00+06:30');
 if(!Number.isFinite(midnight)||new Date(midnight+23400000).toISOString().slice(0,10)!==selected) throw new BadRequestException('Invalid effective date');
 const dbNow=Number((await c.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms')).rows[0].ms);
 const today=new Date(dbNow+23400000).toISOString().slice(0,10);
 if(selected<today||(previous&&selected===today)) throw new BadRequestException('Choose an allowed effective date');
 // Keep the existing signed SQL no-backdating check; allow a short execution margin.
 const effective=selected===today?dbNow+10000:midnight;
 if(effective<=dbNow||new Date(effective+23400000).toISOString().slice(0,10)!==selected) throw new BadRequestException('Choose a later effective date');
 const effectiveFrom=new Date(effective).toISOString();
 if(previous){if(Date.parse(effectiveFrom)<=Date.parse(previous.effective_from)) throw new ConflictException('New start must follow existing start');if(!previous.effective_to||Date.parse(effectiveFrom)<Date.parse(previous.effective_to)) await invoke('end',previous.id,{effective_to:effectiveFrom});}
 await invoke('create',target,{station_id:id,agreement_code:'RSA-'+target.toUpperCase(),partner_share_percent:b.partner_share_percent,effective_from:effectiveFrom,effective_to:null});
 }); } catch(e){const code=(e as any).code;if(code==='42501') throw new ForbiddenException();if(['22023','22P02','22007','22008','22003'].includes(code)) throw new BadRequestException();if(['23505','23514','23503','23P01'].includes(code)) throw new ConflictException('Agreement conflicts with existing data');throw e;}
 return {id:target};
 }
 async mutate(r:any,op:'create'|'end',id:string,b:any) { const u=this.user(r); if(!b||typeof b!=='object'||Array.isArray(b)) throw new BadRequestException(); const keys=op==='create'?['station_id','agreement_code','partner_share_percent','effective_from','effective_to']:['effective_to']; if(Object.keys(b).some(k=>!keys.includes(k))) throw new BadRequestException(); const date=(v:any)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v)); if((op==='create'&&(!date(b.effective_from)||typeof b.agreement_code!=='string'||! /^[A-Z0-9][A-Z0-9_-]{0,79}$/.test(b.agreement_code)||typeof b.station_id!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(b.station_id)||typeof b.partner_share_percent!=='number'||!Number.isFinite(b.partner_share_percent)))||(op==='end'&&!date(b.effective_to))||(b.effective_to!=null&&!date(b.effective_to))) throw new BadRequestException('Invalid agreement fields'); const key=process.env.IAM_SIGNING_KEY_HEX; if(!key||! /^[0-9a-f]{64}$/i.test(key)) throw new ServiceUnavailableException(); const payload=JSON.stringify(b),nonce=randomUUID(); try { await this.db.transaction(async c=>{ const hash=(await c.query("SELECT encode(public.digest(convert_to($1::jsonb::text,'UTF8'),'sha256'),'hex') AS hash",[payload])).rows[0].hash; const exp=Math.floor(Date.now()/1000)+30; const sig=createHmac('sha256',Buffer.from(key,'hex')).update(['revenue.manage',u.id,u.sid,exp,nonce,op,id,hash].join('|')).digest('hex'); await c.query('SELECT public.dg_revenue_manage_signed($1,$2,$3,$4,$5,$6,$7,$8::jsonb)',[u.id,u.sid,exp,sig,nonce,op,id,payload]); }); } catch(e) { const code=(e as any).code; if(code==='42501') throw new ForbiddenException(); if(code==='P0002') throw new NotFoundException(); if(['22023','22P02','22007','22008','22003'].includes(code)) throw new BadRequestException(); if(['23505','23514','23503','23P01'].includes(code)) throw new ConflictException('Agreement conflicts with existing data'); throw e; } return {id}; }
}
@Controller('revenue-share')
@UseGuards(AuthenticationGuard,PermissionGuard)
export class RevenueShareController {
 constructor(private readonly service:RevenueShareService) {}
 @Get('agreements') @RequirePermissions('partner.revenue_share.view') list(@Req() r:any,@Query() q:any){return this.service.list(r,q);}
 @Get('agreements/:id') @RequirePermissions('partner.revenue_share.view') detail(@Req() r:any,@Param('id',ParseUUIDPipe) id:string){return this.service.detail(r,id);}
 @Get('stations') @RequirePermissions('partner.revenue_share.view') stations(@Req() r:any){return this.service.stations(r);}
 @Get('station-list') @RequirePermissions('partner.revenue_share.view') stationList(@Req() r:any,@Query() q:any){return this.service.stationList(r,q);}
 @Get('stations/:id/history') @RequirePermissions('partner.revenue_share.view') history(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Query() q:any){return this.service.history(r,id,q);}
 @Patch('stations/:id/configure') @RequirePermissions('partner.revenue_share.manage') configure(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){return this.service.configure(r,id.toLowerCase(),b);}
 @Get('stations/:id/current') @RequirePermissions('partner.revenue_share.view') current(@Req() r:any,@Param('id',ParseUUIDPipe) id:string){return this.service.current(r,id);}
 @Post('agreements') @RequirePermissions('partner.revenue_share.manage') create(@Req() r:any,@Body() b:any){return this.service.mutate(r,'create',randomUUID(),b);}
 @Patch('agreements/:id/end') @RequirePermissions('partner.revenue_share.manage') end(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){return this.service.mutate(r,'end',id.toLowerCase(),b);}
}
