import {BadRequestException,ForbiddenException,NotFoundException,Controller,Get,Injectable,Param,Query,Req,UseGuards} from '@nestjs/common';
import {AuthenticationGuard,PermissionGuard,RequirePermissions} from '../auth/guards';
import {Database} from '../../core/database';
import {columns} from './imports';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const projection='h.id,h.import_type,h.fleet_id,h.total_records,h.actor_id,h.created_at';
export function historyFilter(u:any,q:any){
 if(!['application_user','fleet_manager'].includes(u.account_type)||!u.id)throw new ForbiddenException();
 const values:unknown[]=[];const where:string[]=[];
 const add=(sql:string,v:unknown)=>{values.push(v);where.push(sql.replace('?', '$'+values.length));};
 if(u.account_type!=='application_user')add('EXISTS (SELECT 1 FROM user_fleet_assignments a WHERE a.user_id=? AND a.fleet_id=h.fleet_id AND a.revoked_at IS NULL)',u.id);
 for(const k of Object.keys(q))if(!['type','fleet_id','actor_id','from','to','page','limit'].includes(k))throw new BadRequestException('Unknown filter');
 if(q.type!==undefined){if(typeof q.type!=='string'||!Object.hasOwn(columns,q.type))throw new BadRequestException('Invalid type');add('h.import_type=?',q.type);}
 for(const k of ['fleet_id','actor_id'])if(q[k]!==undefined){if(typeof q[k]!=='string'||!uuid.test(q[k]))throw new BadRequestException('Invalid '+k);add('h.'+k+'=?',q[k]);}
 for(const k of ['from','to'])if(q[k]!==undefined){if(typeof q[k]!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(q[k])||!Number.isFinite(Date.parse(q[k])))throw new BadRequestException('Invalid '+k);add('h.created_at'+(k==='from'?'>=':'<')+'?',q[k]);}
 if(q.from&&q.to&&Date.parse(q.from)>=Date.parse(q.to))throw new BadRequestException('Invalid date range');
 const integer=(v:any,d:number,max:number)=>{if(v===undefined)return d;if(typeof v!=='string'||!/^\d+$/.test(v)||Number(v)<1||Number(v)>max)throw new BadRequestException('Invalid pagination');return Number(v);};
 return {values,where:where.length?' WHERE '+where.join(' AND '):'',page:integer(q.page,1,1000000),limit:integer(q.limit,20,100)};
}
@Injectable() export class ImportHistoryService {
 constructor(private readonly db:Database){}
 async list(u:any,q:any){const f=historyFilter(u,q);const n=f.values.length;const r=await this.db.query(`SELECT ${projection},count(*) OVER()::int AS matched FROM dg_import_commits h${f.where} ORDER BY h.created_at DESC,h.id DESC LIMIT $${n+1} OFFSET $${n+2}`,[...f.values,f.limit,(f.page-1)*f.limit]);const total=r.rows.length?r.rows[0].matched:Number((await this.db.query('SELECT count(*) FROM dg_import_commits h'+f.where,f.values)).rows[0].count);return {items:r.rows.map(({matched,...row})=>row),page:f.page,limit:f.limit,total,total_pages:Math.ceil(total/f.limit)};}
 async detail(u:any,id:string,kind:string){if(!uuid.test(id))throw new BadRequestException('Invalid history ID');const f=historyFilter(u,{});f.values.push(id);const where=f.where+(f.where?' AND ':' WHERE ')+'h.id=$'+f.values.length;
 const sql=kind==='records'?`SELECT ${projection},h.result->'record_ids' AS record_ids FROM dg_import_commits h${where}`:`SELECT ${projection} FROM dg_import_commits h${where}`;
 if(kind==='audit'){const r=await this.db.query(`SELECT h.id,COALESCE((SELECT jsonb_agg(jsonb_build_object('id',a.id,'action',a.action,'entity_type',a.entity_type,'entity_id',a.entity_id,'created_at',a.created_at) ORDER BY a.created_at,a.id) FROM dg_import_audit_links l JOIN audit_logs a ON a.id=l.audit_id WHERE l.batch_id=h.id),'[]'::jsonb) AS items FROM dg_import_commits h${where}`,f.values);if(!r.rows.length)throw new NotFoundException();return {...r.rows[0],correlation_available:r.rows[0].items.length>0};}
 const r=await this.db.query(sql,f.values);if(!r.rows.length)throw new NotFoundException();return r.rows[0];}
}
@Controller('imports/history') @UseGuards(AuthenticationGuard,PermissionGuard) export class ImportHistoryController {
 constructor(private readonly s:ImportHistoryService){}
 @Get() @RequirePermissions('import.history.view') list(@Req() r:any,@Query() q:any){return this.s.list(r.identity,q);}
 @Get(':id') @RequirePermissions('import.history.detail') detail(@Req() r:any,@Param('id') id:string){return this.s.detail(r.identity,id,'detail');}
 @Get(':id/records') @RequirePermissions('import.history.detail') records(@Req() r:any,@Param('id') id:string){return this.s.detail(r.identity,id,'records');}
 @Get(':id/audit') @RequirePermissions('import.history.audit') audit(@Req() r:any,@Param('id') id:string){return this.s.detail(r.identity,id,'audit');}
}
