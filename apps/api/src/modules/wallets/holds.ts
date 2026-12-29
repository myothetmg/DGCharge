import { createHmac } from 'node:crypto';
import { ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import { Injectable, BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Database } from '../../core/database';
import type { PoolClient } from 'pg';
export interface HoldRequest { operation:'reserve'|'capture'|'release'|'expire'; wallet_id:string; hold_id?:string; amount?:string; expires_at?:string; session_id?:string; payment_id?:string; idempotency_key:string; actor_id:string; }
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function holdArgs(r:HoldRequest):(string|null)[]{
 const bad=()=>{throw new BadRequestException('Invalid hold request');};
 if(!r||!['reserve','capture','release','expire'].includes(r.operation)||![r.wallet_id,r.actor_id].every(x=>typeof x==='string'&&uuid.test(x))||typeof r.idempotency_key!=='string'||!/^[A-Za-z0-9:_-]{16,100}$/.test(r.idempotency_key))return bad();
 for(const x of [r.hold_id,r.session_id,r.payment_id])if(x!==undefined&&(typeof x!=='string'||!uuid.test(x)))return bad();
 if(r.operation==='expire'){if(r.amount!==undefined)return bad();}else if(typeof r.amount!=='string'||!/^[1-9][0-9]{0,18}$/.test(r.amount)||BigInt(r.amount)>9223372036854775807n)return bad();
 if(r.operation==='reserve'){if(r.hold_id!==undefined||typeof r.expires_at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(r.expires_at)||!Number.isFinite(Date.parse(r.expires_at)))return bad();}else if(!r.hold_id||r.expires_at!==undefined||r.session_id!==undefined||r.payment_id!==undefined)return bad();
 return [r.operation,r.wallet_id,r.hold_id??null,r.amount??null,r.expires_at??null,r.session_id??null,r.payment_id??null,r.idempotency_key,r.actor_id];
}
@Injectable() export class HoldService {
 constructor(private readonly db:Database){}
 async execute(request:HoldRequest,identity:{id:string;sid:string},client?:PoolClient){const args=holdArgs(request);if(!identity||!uuid.test(identity.id)||!uuid.test(identity.sid)||identity.id.toLowerCase()!==request.actor_id.toLowerCase())throw new ForbiddenException();try{return await this.db.withClient(client,async c=>{const payload=JSON.stringify(args.slice(0,8));const digest=(await c.query("SELECT encode(sha256(convert_to($1::jsonb::text,'UTF8')),'hex') AS digest",[payload])).rows[0].digest;const exp=Math.floor(Date.now()/1000)+30;const a=identity.id.toLowerCase(),sid=identity.sid.toLowerCase();const configured=process.env.IAM_SIGNING_KEY_HEX;if(!configured||!/^[0-9a-fA-F]{64}$/.test(configured))throw new ServiceUnavailableException('Signing configuration unavailable');const key=Buffer.from(configured,'hex');let sig:string;try{sig=createHmac('sha256',key).update(`wallet.hold|${a}|${sid}|${exp}|${digest}`).digest('hex');}finally{key.fill(0);}return (await c.query('SELECT public.dg_wallet_hold_signed($1::uuid,$2::uuid,$3::bigint,$4::text,$5::jsonb) AS result',[a,sid,exp,sig,payload])).rows[0].result;});}catch(e){const code=(e as {code?:string}).code;if(code==='42501')throw new ForbiddenException();if(code==='22023'||code==='22007'||code==='22008')throw new BadRequestException('Invalid hold request');if(['23505','55000','22003','23503'].includes(code??''))throw new ConflictException('Hold operation rejected');if(code==='P0002')throw new NotFoundException('Wallet or hold missing');throw e;}}
}
