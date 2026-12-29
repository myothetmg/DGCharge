import { randomUUID } from 'node:crypto';
import { IamIdentity, iamIdentity, rolePermissionIdentity, signedChange, signedPasswordReset, signedRevoke, signedStaffCreate, signedManageJson, signedReplaceRolePermissions } from './iam-signing';
import { Controller, Get, Post, Patch, Delete, Body, Param, Query, Req, UseGuards, Injectable, ForbiddenException, BadRequestException, NotFoundException, ConflictException, ParseUUIDPipe } from '@nestjs/common';
import { AuthenticationGuard, PermissionGuard, RequirePermissions } from '../auth/guards';
import { Database } from '../../core/database';
import * as argon2 from 'argon2';
import { PoolClient } from 'pg';
const text=(v:unknown,max:number)=>{if(typeof v!=='string'||!v.trim()||v.length>max)throw new BadRequestException('Invalid field');return v.trim();};
const codes=(v:unknown)=>{if(!Array.isArray(v)||!v.length||v.length>50)throw new BadRequestException('Invalid list');return [...new Set(v.map(x=>text(x,100).toLowerCase()))];};
const root=(r:any)=>{if(!r.identity?.roles.includes('root_admin'))throw new ForbiddenException('Root administrator required');return String(r.identity.id);};
const administrator=(r:any)=>{if(!r.identity?.roles?.some((role:string)=>role==='root_admin'||role==='admin'))throw new ForbiddenException('Administrator required');};
const fields='ARRAY(SELECT r.role_code FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=u.id AND (ur.expires_at IS NULL OR ur.expires_at>now()) ORDER BY r.role_code) AS roles,u.station_scope,u.id,u.username,u.email,u.phone,u.status,u.created_at,u.updated_at,p.full_name';
@Injectable()
export class UsersService {
 constructor(readonly db:Database){}
 async audit(c:PoolClient,actor:string,action:string,id:string,kind='user',values:object={}){await c.query('INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,new_values) VALUES($1,$2,$3,$4,$5)',[actor,action,kind,id,JSON.stringify(values)]);}
 async list(q:any){const page=Number(q.page??1),limit=Number(q.limit??20);if(!Number.isSafeInteger(page)||page<1||page>1000000||!Number.isInteger(limit)||limit<1||limit>100)throw new BadRequestException('Invalid pagination');const search=typeof q.search==='string'?q.search.slice(0,200):'';const status=q.status??null,role=typeof q.role==='string'?q.role.toLowerCase():null;const where="EXISTS (SELECT 1 FROM public.application_users_candidate au WHERE au.id=u.id) AND u.deleted_at IS NULL AND ($1='' OR concat_ws(' ',p.full_name,u.email,u.phone) ILIKE '%'||$1||'%') AND ($2::text IS NULL OR u.status=$2) AND ($3::text IS NULL OR EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=u.id AND r.role_code=$3 AND (ur.expires_at IS NULL OR ur.expires_at>now())))";const args=[search,status,role];const n=await this.db.query('SELECT count(*)::int AS total FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id WHERE '+where,args);const sort:Record<string,string>={created_at:'u.created_at',email:'u.email',full_name:'p.full_name',status:'u.status'};const order=q.sort_order==='asc'?'ASC':'DESC';const r=await this.db.query('SELECT '+fields+' FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id WHERE '+where+' ORDER BY '+(Object.prototype.hasOwnProperty.call(sort,q.sort_by)?sort[q.sort_by]:'u.created_at')+' '+order+',u.id LIMIT $4 OFFSET $5',[...args,limit,(page-1)*limit]);return {items:r.rows,page,limit,total:n.rows[0].total,total_pages:Math.ceil(n.rows[0].total/limit)};}
 async detail(id:string){const r=await this.db.query('SELECT '+fields+',ARRAY(SELECT station_id FROM user_station_assignments WHERE user_id=u.id AND revoked_at IS NULL) AS stations FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id WHERE u.id=$1 AND u.deleted_at IS NULL AND EXISTS (SELECT 1 FROM public.application_users_candidate au WHERE au.id=u.id)',[id]);if(!r.rowCount)throw new NotFoundException();return r.rows[0];}
 async create(identity:IamIdentity,b:any){const name=text(b?.full_name,150),email=text(b?.email,255).toLowerCase(),pw=b?.initial_password,roles=codes(b?.roles);if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof pw!=='string'||pw.length<12||pw.length>1024)throw new BadRequestException('Invalid email or password (minimum 12 characters)');const phone=b.phone==null||b.phone===''?null:text(b.phone,30);if(phone&&!/^\+?[0-9]{7,15}$/.test(phone))throw new BadRequestException('Invalid phone');const hash=await argon2.hash(pw,{type:argon2.argon2id});return this.db.transaction(async c=>{const id=await signedStaffCreate(c,identity,{full_name:name,email,phone,password_hash:hash,roles});if(b.username)await signedManageJson(c,identity,id,'user.identity',{username:text(b.username,100).toLowerCase(),email,phone,reason:text(b.reason,1000)});
 if(b.scope&&b.scope!=='none')await signedManageJson(c,identity,id,'user.scope',{scope:b.scope,stations:b.stations,reason:text(b.reason,1000)});
 return {id,email,status:'active',full_name:name,roles};});}
 async update(identity:IamIdentity,id:string,b:any){
   const reason=text(b?.reason,1000);
   if(Object.keys(b).some(k=>!['reason','full_name','identity','roles','scope','stations','transition'].includes(k))||(!b.full_name&&!b.identity&&!b.roles&&!b.scope&&!b.transition))throw new BadRequestException('Invalid changes');
   return this.db.transaction(async c=>{
     await c.query('SELECT pg_advisory_xact_lock(82472002)');
     if(b.full_name!==undefined)await signedManageJson(c,identity,id,'user.update',{full_name:text(b.full_name,150),reason});
     if(b.identity){
       const x=b.identity;
       await signedManageJson(c,identity,id,'user.identity',{username:x.username?text(x.username,100).toLowerCase():null,email:text(x.email,255).toLowerCase(),phone:x.phone?text(x.phone,30):null,reason});
     }
     if(b.scope!==undefined&&b.scope!=='all')await signedManageJson(c,identity,id,'user.scope',{scope:b.scope,stations:b.stations,reason});
     if(b.roles!==undefined)await signedManageJson(c,identity,id,'user.replace',{roles:codes(b.roles),reason});
     if(b.scope==='all'&&b.stations?.length)throw new BadRequestException('Unexpected station list');
     if(b.scope==='all')await signedManageJson(c,identity,id,'user.scope',{scope:b.scope,stations:[],reason});
     if(b.transition){
       if(!['activate','reactivate','deactivate','suspend'].includes(b.transition))throw new BadRequestException();
       await signedChange(c,identity,id,b.transition,'',reason);
     }
     return {id};
   });
 }
 async status(identity:IamIdentity,id:string,action:string,b:any) {
  const reason=text(b?.reason,1000);
  if(!['activate','deactivate','suspend','reactivate'].includes(action))
   throw new BadRequestException('Invalid status operation');

  const next=action==='deactivate'
   ?'inactive'
   :action==='suspend'?'suspended':'active';

  return this.db.transaction(async c=>{
   const affected=await signedChange(
    c,identity,id,action,'',reason
   );

   if(affected!==1)
    throw new ConflictException('Invalid status transition');

   return {id,status:next};
  });
 }
}
@Controller('users') @UseGuards(AuthenticationGuard,PermissionGuard)
export class UsersController {

 private async requireStaffAccount(id:string):Promise<void>{
  const result=await this.s.db.query(
   `SELECT au.id
    FROM public.application_users_candidate au
    JOIN public.account_identities i ON i.id=au.id
    WHERE au.id=$1 AND i.deleted_at IS NULL`,
   [id]
  );

  if(!result.rowCount)
   throw new NotFoundException('Application user not found');
 }

 constructor(private readonly s:UsersService){}
 @Get() @RequirePermissions('user.view') list(@Req() r:any,@Query() q:any){root(r);return this.s.list(q);}
 @Get('station-options') @RequirePermissions('user.view','station.view') async stations(@Req() r:any){
   root(r);return (await this.s.db.query('SELECT s.id,s.station_name,coalesce(s.city,s.address_line) AS city FROM stations s WHERE s.deleted_at IS NULL ORDER BY s.station_name')).rows;
 }
 @Get(':id/effective') @RequirePermissions('user.view','permission.manage','permission.view') async effective(@Req() r:any,@Param('id',ParseUUIDPipe) id:string){
  await this.requireStaffAccount(id);

   root(r);return (await this.s.db.query(`SELECT p.permission_code,
   EXISTS(SELECT FROM user_roles ur JOIN roles r ON r.id=ur.role_id JOIN role_permissions rp ON rp.role_id=r.id WHERE ur.user_id=$1 AND rp.permission_id=p.id AND lower(r.status)='active' AND (ur.expires_at IS NULL OR ur.expires_at>now())) AS inherited,
   o.id,o.effect FROM permissions p LEFT JOIN LATERAL (SELECT id,lower(effect) effect FROM user_permission_overrides WHERE user_id=$1 AND permission_id=p.id AND (expires_at IS NULL OR expires_at>now()) ORDER BY lower(effect)='deny' DESC LIMIT 1) o ON true ORDER BY p.permission_code`,[id])).rows;
 }
 @Get(':id') @RequirePermissions('user.view') async detail(@Req() r:any,@Param('id',ParseUUIDPipe) id:string){
  await this.requireStaffAccount(id);
root(r);return this.s.detail(id);}
 @Post() @RequirePermissions('user.create') create(@Req() r:any,@Body() b:any){return this.s.create(iamIdentity(r),b);}
 @Patch(':id') @RequirePermissions('user.update') async update(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){
  await this.requireStaffAccount(id);
return this.s.update(iamIdentity(r),id,b);}
 @Post(':id/activate') @RequirePermissions('user.activate') async activate(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){
  await this.requireStaffAccount(id);
return this.s.status(iamIdentity(r),id,'activate',b);}
 @Post(':id/deactivate') @RequirePermissions('user.deactivate') async deactivate(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){
  await this.requireStaffAccount(id);
return this.s.status(iamIdentity(r),id,'deactivate',b);}
 @Post(':id/suspend') @RequirePermissions('user.suspend') async suspend(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){
  await this.requireStaffAccount(id);
return this.s.status(iamIdentity(r),id,'suspend',b);}
 @Post(':id/reactivate') @RequirePermissions('user.reactivate') async reactivate(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){
  await this.requireStaffAccount(id);
return this.s.status(iamIdentity(r),id,'reactivate',b);}
 @Delete(':id') @RequirePermissions('user.delete') remove(@Req() r:any){root(r);throw new ConflictException('Hard deletion disabled in RC1; deactivate instead');}
 @Get(':id/roles') @RequirePermissions('user.view') async assigned(@Req() r:any,@Param('id',ParseUUIDPipe) id:string){
  await this.requireStaffAccount(id);
root(r);return (await this.s.db.query('SELECT r.id,r.role_code,ur.expires_at FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=$1 AND (ur.expires_at IS NULL OR ur.expires_at>now()) ORDER BY r.role_code',[id])).rows;}
 @Post(':id/roles') @RequirePermissions('user.assign_role') async assign(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){
  await this.requireStaffAccount(id);
const identity=iamIdentity(r),list=codes(b?.role_codes),reason=text(b?.reason,1000);return this.s.db.transaction(async c=>{await signedManageJson(c,identity,id,'user.assign',{roles:list,reason});return {id,roles:list};});}
 @Delete(':id/roles/:code')
 @RequirePermissions('user.assign_role')
 async unassign(
  @Req() r:any,
  @Param('id',ParseUUIDPipe) id:string,
  @Param('code') code:string
 ) {
  await this.requireStaffAccount(id);

  const identity=iamIdentity(r);
  const role=text(code,100).toLowerCase();

  return this.s.db.transaction(async c=>{
   const affected=await signedChange(
    c,identity,id,'unassign',role,
    'Administrative role removal'
   );

   if(affected<1)
    throw new NotFoundException();

   return {removed:true};
  });
 }
 @Get(':id/permission-overrides') @RequirePermissions('permission.manage') async overrides(@Req() r:any,@Param('id',ParseUUIDPipe) id:string){
  await this.requireStaffAccount(id);
root(r);return (await this.s.db.query('SELECT o.id,p.permission_code,o.effect,o.reason,o.expires_at FROM user_permission_overrides o JOIN permissions p ON p.id=o.permission_id WHERE o.user_id=$1 ORDER BY p.permission_code',[id])).rows;}
 @Post(':id/permission-overrides') @RequirePermissions('permission.manage') async override(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){
  await this.requireStaffAccount(id);
const identity=iamIdentity(r),code=text(b?.permission_code,100),reason=text(b?.reason,1000),effect=b?.effect;if(!['allow','deny'].includes(effect))throw new BadRequestException('Invalid effect');return this.s.db.transaction(async c=>{await signedManageJson(c,identity,id,'override.set',{code,reason,effect});return {id,code,effect};});}
 @Delete(':id/permission-overrides/:pid') @RequirePermissions('permission.manage') async clearOverride(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Param('pid',ParseUUIDPipe) pid:string,@Body() b:any){
  await this.requireStaffAccount(id);
return this.s.db.transaction(async c=>{await signedManageJson(c,iamIdentity(r),id,'override.clear',{override_id:pid,reason:text(b?.reason,1000)});return {removed:true};});}
 @Post(':id/password-reset')
 @RequirePermissions('user.password_reset')
 async reset(
  @Req() r:any,
  @Param('id',ParseUUIDPipe) id:string,
  @Body() b:any
 ) {
  await this.requireStaffAccount(id);

  const identity=iamIdentity(r);
  const reason=text(b?.reason,1000);
  const pw=b?.new_password;

  if(typeof pw!=='string'||pw.length<12||pw.length>1024)
   throw new BadRequestException('Invalid password');

  const hash=await argon2.hash(
   pw,{type:argon2.argon2id}
  );

  return this.s.db.transaction(async c=>{
   await signedPasswordReset(
    c,identity,id,hash,reason
   );

   return {reset:true};
  });
 }
 @Get(':id/sessions') @RequirePermissions('user.sessions_manage') async sessions(@Req() r:any,@Param('id',ParseUUIDPipe) id:string){
  await this.requireStaffAccount(id);
root(r);return (await this.s.db.query('SELECT id,created_at,expires_at,revoked_at,last_used_at FROM user_sessions WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100',[id])).rows;}
 @Post(':id/sessions/revoke-all')
 @RequirePermissions('user.sessions_manage')
 async revokeSessions(
  @Req() r:any,
  @Param('id',ParseUUIDPipe) id:string,
  @Body() b:any
 ) {
  await this.requireStaffAccount(id);

  const identity=iamIdentity(r);
  const reason=text(b?.reason,1000);

  return this.s.db.transaction(async c=>{
   const affected=await signedRevoke(
    c,identity,id
   );

   await this.s.audit(
    c,identity.actor,
    'user.sessions_revoke',
    id,'user',
    {reason,revoked_count:affected}
   );

   return {revoked:true};
  });
 }
 @Get(':id/audit-logs') @RequirePermissions('user.view_audit') async audit(@Req() r:any,@Param('id',ParseUUIDPipe) id:string){
  await this.requireStaffAccount(id);
root(r);return (await this.s.db.query("SELECT id,actor_user_id,action,entity_id,created_at,CASE WHEN action LIKE 'iam.%' OR action IN ('user.password_reset','user.sessions_revoke') THEN coalesce(new_values->>'reason',new_values#>>'{payload,reason}') END AS reason FROM audit_logs WHERE entity_type='user' AND entity_id=$1 ORDER BY created_at DESC LIMIT 100",[id])).rows;}
}
@Controller('roles') @UseGuards(AuthenticationGuard,PermissionGuard)
export class RolesController {
 constructor(private readonly s:UsersService){}
 @Get() @RequirePermissions('role.view') async list(@Req() r:any){administrator(r);
  const canManage=['role.view','permission.view','permission.manage'].every(code=>r.identity.permissions.includes(code));
  return (await this.s.db.query(`SELECT r.*, (SELECT count(DISTINCT ur.user_id)::int FROM user_roles ur JOIN users u ON u.id=ur.user_id WHERE ur.role_id=r.id AND u.deleted_at IS NULL AND (ur.expires_at IS NULL OR ur.expires_at>now())) user_count,
   (SELECT count(*)::int FROM role_permissions rp WHERE rp.role_id=r.id) permission_count,
   ($1::boolean AND r.role_code<>'root_admin' AND ($2::boolean OR (r.role_code<>'admin' AND NOT EXISTS(
      SELECT 1 FROM user_roles assigned JOIN user_roles elevated ON elevated.user_id=assigned.user_id JOIN roles privileged ON privileged.id=elevated.role_id
      WHERE assigned.role_id=r.id AND privileged.role_code IN ('root_admin','admin')
   )))) AS can_manage_permissions FROM roles r ORDER BY role_code`,[canManage,r.identity.roles.includes('root_admin')])).rows;
 }
 @Get(':id') @RequirePermissions('role.view') async detail(@Req() r:any,@Param('id',ParseUUIDPipe) id:string){administrator(r);const x=await this.s.db.query('SELECT * FROM roles WHERE id=$1',[id]);if(!x.rowCount)throw new NotFoundException();return x.rows[0];}
 @Post() @RequirePermissions('role.manage') create(@Req() r:any,@Body() b:any){const identity=iamIdentity(r),code=text(b?.role_code,50).toLowerCase(),name=text(b?.role_name,100),description=b.description==null?null:text(b.description,1000);return this.s.db.transaction(async c=>{const id=await signedManageJson(c,identity,randomUUID(),'role.create',{code,name,description});return (await c.query('SELECT * FROM roles WHERE id=$1',[id])).rows[0];});}
 @Patch(':id') @RequirePermissions('role.manage') update(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){const name=text(b?.role_name,100);return this.s.db.transaction(async c=>{await signedManageJson(c,iamIdentity(r),id,'role.update',{name});return {id,role_name:name};});}
 @Delete(':id') @RequirePermissions('role.manage') remove(@Req() r:any,@Param('id',ParseUUIDPipe) id:string){return this.s.db.transaction(async c=>{await signedManageJson(c,iamIdentity(r),id,'role.delete',{});return {removed:true};});}
 @Get(':id/permissions') @RequirePermissions('role.view') async assigned(@Req() r:any,@Param('id',ParseUUIDPipe) id:string){administrator(r);return (await this.s.db.query('SELECT p.id,p.permission_code FROM role_permissions rp JOIN permissions p ON p.id=rp.permission_id WHERE rp.role_id=$1 ORDER BY p.permission_code',[id])).rows;}
 @Patch(':id/permissions') @RequirePermissions('permission.manage','role.view','permission.view')
 async replace(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){
   const actor=rolePermissionIdentity(r);
   const parse=(ids:unknown)=>{
     if(!Array.isArray(ids)||ids.length>512||ids.some(x=>typeof x!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(x)))throw new BadRequestException();
     return [...new Set<string>(ids)].sort();
   };
   const desired=parse(b?.permission_ids),expected=parse(b?.expected_ids);
   return this.s.db.transaction(async c=>{
     await signedReplaceRolePermissions(c,actor,id,expected,desired);
     return {id};
   });
 }
 @Post(':id/permissions') @RequirePermissions('permission.manage') grant(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){const list=codes(b?.permission_ids);return this.s.db.transaction(async c=>{await signedManageJson(c,iamIdentity(r),id,'role.grant',{permission_ids:list});return {id};});}
 @Delete(':id/permissions/:pid') @RequirePermissions('permission.manage') revoke(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Param('pid',ParseUUIDPipe) pid:string){return this.s.db.transaction(async c=>{await signedManageJson(c,iamIdentity(r),id,'role.revoke',{permission_id:pid});return {removed:true};});}
}
@Controller('permissions') @UseGuards(AuthenticationGuard,PermissionGuard)
export class PermissionsController {constructor(private readonly s:UsersService){} @Get() @RequirePermissions('permission.view') async list(@Req() r:any){administrator(r);return (await this.s.db.query('SELECT p.*,ARRAY(SELECT r.role_code FROM role_permissions rp JOIN roles r ON r.id=rp.role_id WHERE rp.permission_id=p.id ORDER BY r.role_code) assigned_roles FROM permissions p ORDER BY module_code,permission_code')).rows;}}
