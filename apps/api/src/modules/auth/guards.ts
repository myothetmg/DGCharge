import { Injectable, CanActivate, ExecutionContext, ForbiddenException, SetMetadata, Controller, Get, UseGuards, Param, ParseUUIDPipe, Req } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthService } from './auth';
import { Database } from '../../core/database';
export const RequirePermissions = (...codes: string[]) => SetMetadata('dg.permissions', codes);
@Injectable()
export class AuthenticationGuard implements CanActivate {
 constructor(private readonly auth: AuthService) {}
 async canActivate(ctx: ExecutionContext) { const req=ctx.switchToHttp().getRequest(); req.identity=await this.auth.identity(req.headers.authorization); return true; }
}
@Injectable()
export class PermissionGuard implements CanActivate {
 constructor(private readonly reflector: Reflector) {}
 canActivate(ctx: ExecutionContext) { const u=ctx.switchToHttp().getRequest().identity; const codes=this.reflector.getAllAndOverride<string[]>('dg.permissions',[ctx.getHandler(),ctx.getClass()]); if(!u || !codes?.length || !codes.every(c=>u.permissions.includes(c))) throw new ForbiddenException(); return true; }
}
@Injectable()
export class ScopeService {
 constructor(private readonly db: Database) {}
 async assertAssigned(u: {id:string;roles:string[]}, kind:'station'|'fleet', id:string) {
  if(u.roles.includes('root_admin')) return;
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new ForbiddenException();
  const sql=kind==='station'?"SELECT 1 FROM users u JOIN stations s ON s.id=$2 AND s.deleted_at IS NULL WHERE u.id=$1 AND u.deleted_at IS NULL AND u.status='active' AND ((u.station_scope='selected' AND EXISTS(SELECT FROM user_station_assignments WHERE user_id=$1 AND station_id=$2 AND revoked_at IS NULL)) OR (u.station_scope='all' AND NOT EXISTS(SELECT FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=$1 AND r.role_code='site_attendant' AND (ur.expires_at IS NULL OR ur.expires_at>now()))))":'SELECT 1 FROM user_fleet_assignments WHERE user_id=$1 AND fleet_id=$2 AND revoked_at IS NULL';
  if(!(await this.db.query(sql,[u.id,id])).rows.length) throw new ForbiddenException();
 }
}
@Controller('auth/access-check')
@UseGuards(AuthenticationGuard, PermissionGuard)
export class AccessCheckController {
 constructor(private readonly scope:ScopeService){}
 @Get('station/:id') @RequirePermissions('station.view')
 async stationAt(@Req() req:any,@Param('id',ParseUUIDPipe) id:string){
   await this.scope.assertAssigned(req.identity,'station',id);
   return {allowed:true};
 }
 @Get('finance/:id') @RequirePermissions('finance.view')
 async financeAt(@Req() req:any,@Param('id',ParseUUIDPipe) id:string){
   await this.scope.assertAssigned(req.identity,'station',id);
   return {allowed:true};
 }
 @Get('finance') @RequirePermissions('finance.view') finance(@Req() req:any) { return {allowed:true}; }
 @Get('station') @RequirePermissions('station.view') station() { return {allowed:true}; }
}
