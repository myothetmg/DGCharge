import {ServiceUnavailableException,BadRequestException,ConflictException,ForbiddenException,NotFoundException,Controller,Get,Post,Patch,Body,Param,Req,UseGuards,Injectable,ParseUUIDPipe} from '@nestjs/common';
import {createHmac} from 'node:crypto';
import {Database} from '../../core/database';
import {AuthenticationGuard,PermissionGuard,RequirePermissions} from '../auth/guards';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function owner(b:any){if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==2||!['personal','fleet'].includes(b.wallet_type)||typeof b.owner_id!=='string'||!uuid.test(b.owner_id))throw new BadRequestException('Invalid wallet owner');return {type:b.wallet_type as 'personal'|'fleet',id:b.owner_id as string};}
export function status(b:any){if(!b||Object.keys(b).length!==1||!['active','frozen'].includes(b.status))throw new BadRequestException('Invalid status');return b.status as string;}
export function staff(u:any){if(u.account_type!=='application_user'||!u.id)throw new ForbiddenException();}
export function driver(u:any){if(u.account_type!=='driver'||!u.id||!u.roles.some((r:string)=>['individual_driver','fleet_driver'].includes(r)))throw new ForbiddenException();}
export function manager(u:any){if(!u.id||!['fleet_manager','application_user'].includes(u.account_type))throw new ForbiddenException();}
const select=`SELECT w.id AS wallet_id,w.wallet_code,CASE w.wallet_type WHEN 'personal' THEN 'DRIVER_PERSONAL' ELSE 'FLEET_COMPANY' END AS wallet_type,w.owner_driver_id,w.owner_fleet_id,w.currency_code AS currency,w.status,a.id AS account_id,a.status AS account_status,a.available_balance::text AS available_balance,a.held_balance::text AS reserved_balance,a.ledger_balance::text AS total_balance,a.updated_at FROM wallets w JOIN wallet_accounts a ON a.wallet_id=w.id AND a.account_code='MAIN'`;
@Injectable() export class WalletService {
 constructor(private readonly db:Database){}
 async me(u:any){driver(u);return (await this.db.query(select+' JOIN drivers d ON d.id=w.owner_driver_id WHERE d.user_id=$1',[u.id])).rows;}
 async fleet(u:any,id:string){manager(u);const r=await this.db.query(select+` WHERE w.owner_fleet_id=$1 AND ($2::boolean OR EXISTS(SELECT 1 FROM user_fleet_assignments f WHERE f.fleet_id=w.owner_fleet_id AND f.user_id=$3 AND f.revoked_at IS NULL))`,[id,u.account_type==='application_user',u.id]);if(!r.rowCount)throw new NotFoundException();return r.rows[0];}
 async detail(u:any,id:string){staff(u);const r=await this.db.query(select+' WHERE w.id=$1',[id]);if(!r.rowCount)throw new NotFoundException();return r.rows[0];}
 private proof(u:any,op:string,tail:string){staff(u);if(!uuid.test(u.id)||!uuid.test(u.sid))throw new ForbiddenException();const a=u.id.toLowerCase(),sid=u.sid.toLowerCase(),exp=Math.floor(Date.now()/1000)+30;const hex=process.env.IAM_SIGNING_KEY_HEX;if(!hex||! /^[0-9a-f]{64}$/i.test(hex))throw new ServiceUnavailableException('Signing configuration unavailable');const key=Buffer.from(hex,'hex');try{return [a,sid,exp,createHmac('sha256',key).update(`${op}|${a}|${sid}|${exp}|${tail}`).digest('hex')];}finally{key.fill(0);}}
 async create(u:any,b:any){const o=owner(b);const id=o.id.toLowerCase();try{return await this.db.transaction(async c=>{const r=await c.query('SELECT public.dg_wallet_create_signed($1::uuid,$2::uuid,$3::bigint,$4::text,$5::text,$6::uuid) AS id',[...this.proof(u,'wallet.create',`${o.type}|${id}`),o.type,id]);return (await c.query(select+' WHERE w.id=$1',[r.rows[0].id])).rows[0];});}catch(e){const code=(e as any).code;if(code==='23505')throw new ConflictException('Wallet already exists');if(code==='P0002')throw new NotFoundException('Active owner not found');if(code==='42501')throw new ForbiddenException();throw e;}}
 async change(u:any,id:string,b:any){const next=status(b);id=id.toLowerCase();try{return await this.db.transaction(async c=>{await c.query('SELECT public.dg_wallet_status_signed($1::uuid,$2::uuid,$3::bigint,$4::text,$5::uuid,$6::text)',[...this.proof(u,'wallet.status',`${id}|${next}`),id,next]);return (await c.query(select+' WHERE w.id=$1',[id])).rows[0];});}catch(e){const code=(e as any).code;if(code==='P0002')throw new NotFoundException();if(code==='23514')throw new ConflictException('Invalid wallet state');if(code==='42501')throw new ForbiddenException();throw e;}}

}
@Controller('wallets') @UseGuards(AuthenticationGuard,PermissionGuard) export class WalletController {
 constructor(private readonly s:WalletService){}
 @Get('me') @RequirePermissions('wallet.view.own') me(@Req() r:any){return this.s.me(r.identity);}
 @Get(':id') @RequirePermissions('wallet.view') detail(@Req() r:any,@Param('id',ParseUUIDPipe) id:string){return this.s.detail(r.identity,id);}
 @Get(':id/balance') @RequirePermissions('wallet.view') balance(@Req() r:any,@Param('id',ParseUUIDPipe) id:string){return this.s.detail(r.identity,id);}
 @Post() @RequirePermissions('wallet.create') create(@Req() r:any,@Body() b:any){return this.s.create(r.identity,b);}
 @Patch(':id/status') @RequirePermissions('wallet.status.update') change(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){return this.s.change(r.identity,id,b);}
}
@Controller('fleets/:fleetId/wallet') @UseGuards(AuthenticationGuard,PermissionGuard) export class FleetWalletController {
 constructor(private readonly s:WalletService){}
 @Get() @RequirePermissions('fleet.wallet.view') detail(@Req() r:any,@Param('fleetId',ParseUUIDPipe) id:string){return this.s.fleet(r.identity,id);}
}
