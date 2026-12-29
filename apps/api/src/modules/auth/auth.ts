import { Injectable, Controller, Post, Get, Body, Headers, HttpCode, UnauthorizedException, BadRequestException, HttpException, Req, Res, ForbiddenException } from '@nestjs/common';
import { AuthDatabase } from '../../core/auth-database';
import { Database } from '../../core/database';
import * as argon2 from 'argon2';
import * as jwt from 'jsonwebtoken';
import { randomBytes, createHash } from 'node:crypto';
const hash = (s:string) => createHash('sha256').update(s).digest('hex');
const deny = () => new UnauthorizedException('Invalid credentials or session');
@Injectable()
export class AuthService {
 private readonly secret = process.env.AUTH_JWT_SECRET ?? '';
 private readonly attempts = new Map<string,{n:number,until:number}>();
 constructor(private readonly db:Database, private readonly authDb:AuthDatabase) { if (!/^[a-f0-9]{64,}$/i.test(this.secret)) throw new Error('Set AUTH_JWT_SECRET to at least 64 random hex characters'); }
 private limit(key:string) { const now=Date.now(); for(const [k,v] of this.attempts) if(v.until<=now) this.attempts.delete(k); if(this.attempts.size>=10000 && !this.attempts.has(key)) throw new HttpException("Too many attempts",429); const v=this.attempts.get(key) ?? {n:0,until:now+900000}; if(v.n>=5) throw new HttpException("Too many attempts",429); v.n++; this.attempts.set(key,v); }
 private async permissions(id:string, accountType:string) {
  const r=await this.db.query(`SELECT DISTINCT r.role_code FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=$1 AND ur.account_type=$2 AND lower(r.status)='active' AND (ur.expires_at IS NULL OR ur.expires_at>now())`,[id,accountType]);
  const p=await this.db.query(`SELECT p.permission_code FROM permissions p WHERE (EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id JOIN role_permissions rp ON rp.role_id=r.id WHERE ur.user_id=$1 AND ur.account_type=$2 AND rp.permission_id=p.id AND lower(r.status)='active' AND (ur.expires_at IS NULL OR ur.expires_at>now())) OR EXISTS(SELECT 1 FROM user_permission_overrides o WHERE o.user_id=$1 AND o.account_type=$2 AND o.permission_id=p.id AND lower(o.effect)='allow' AND (o.expires_at IS NULL OR o.expires_at>now()))) AND NOT EXISTS(SELECT 1 FROM user_permission_overrides o WHERE o.user_id=$1 AND o.account_type=$2 AND o.permission_id=p.id AND lower(o.effect)='deny' AND (o.expires_at IS NULL OR o.expires_at>now()))`,[id,accountType]);
  return {roles:r.rows.map(x=>x.role_code),permissions:p.rows.map(x=>x.permission_code)};
 }
 async tokens(id:string,sid:string,refresh:string,expected?:string) { const r=await this.db.query(`SELECT s.account_type FROM user_sessions s JOIN account_memberships m ON m.account_id=s.user_id AND m.account_type=s.account_type JOIN account_identities i ON i.id=s.user_id WHERE s.id=$1 AND s.user_id=$2 AND s.revoked_at IS NULL AND s.expires_at>now() AND m.status='active' AND i.status='active' AND i.deleted_at IS NULL`,[sid,id]); const account_type=r.rows[0]?.account_type; if(!['application_user','fleet_manager','driver'].includes(account_type)|| (expected && expected!==account_type)) throw deny(); return {account_type,access_token:jwt.sign({sid,account_type},this.secret,{algorithm:'HS256',subject:id,issuer:'dgcharge',audience:'dgcharge-api',expiresIn:900}),refresh_token:refresh,token_type:'Bearer',expires_in:900,refresh_expires_in:2592000}; }
 async login(body:any) {
  const email=typeof body?.email==='string'?body.email.trim().toLowerCase():''; const password=body?.password;
  if(!email || email.length>255 || !email.includes('@') || typeof password!=='string' || password.length>1024 || !password) throw new BadRequestException('Email and password required');
  this.limit(email);
  const result=await this.authDb.query("SELECT * FROM public.dg_auth_lookup($1,$2)",["staff",email]); const u=result.rows[0];
  if(result.rows.length!==1 || !u.password_hash || !await argon2.verify(u.password_hash,password).catch(()=>false)) throw deny();
  const membership=await this.db.query("SELECT account_type FROM account_memberships WHERE account_id=$1 AND status='active'",[u.id]); const accountType=membership.rows[0]?.account_type; if(membership.rows.length!==1||!['application_user','fleet_manager'].includes(accountType)) throw deny(); const access=await this.permissions(u.id,accountType); if(!access.roles.length) throw deny();
  const refresh=randomBytes(32).toString('hex'); const sid=(await this.authDb.query("SELECT public.dg_auth_issue_mode($1,$2,$3,$4) AS sid",[u.id,u.password_hash,hash(refresh),'staff'])).rows[0]?.sid; if(!sid) throw deny(); this.attempts.delete(email);
  return {...await this.tokens(u.id,sid,refresh,accountType),user:{id:u.id,email:u.email,full_name:(await this.db.query('SELECT full_name FROM user_profiles WHERE user_id=$1',[u.id])).rows[0]?.full_name??null,...access}};
 }
 async refresh(body:any) { const old=body?.refresh_token; if(typeof old!=='string'||! /^[a-f0-9]{64}$/.test(old)) throw deny(); const next=randomBytes(32).toString('hex'); const result=(await this.authDb.query("SELECT public.dg_auth_rotate($1,$2) AS result",[hash(old),hash(next)])).rows[0]?.result; if(!result) throw deny(); return this.tokens(result.id,result.sid,next); }
 async identity(header:string|undefined) { if(!header?.startsWith('Bearer ')) throw deny(); let p:jwt.JwtPayload; try { const v=jwt.verify(header.slice(7),this.secret,{algorithms:['HS256'],issuer:'dgcharge',audience:'dgcharge-api'}); if(typeof v==='string'||typeof v.sub!=='string'||typeof v.sid!=='string') throw deny(); p=v; } catch {throw deny();} const r=await this.db.query(`SELECT u.id,u.email,profile.full_name,s.account_type FROM users u LEFT JOIN user_profiles profile ON profile.user_id=u.id JOIN user_sessions s ON s.user_id=u.id JOIN account_memberships m ON m.account_id=s.user_id AND m.account_type=s.account_type JOIN account_identities i ON i.id=s.user_id WHERE m.status='active' AND i.status='active' AND i.deleted_at IS NULL AND (profile.account_type=s.account_type OR profile.user_id IS NULL) AND u.id=$1 AND s.id=$2 AND s.revoked_at IS NULL AND s.expires_at>now() AND lower(u.status)='active' AND u.deleted_at IS NULL`,[p.sub,p.sid]); if(!r.rows[0]||p.account_type!==r.rows[0].account_type) throw deny(); const access=await this.permissions(r.rows[0].id,r.rows[0].account_type); if(!access.roles.length) throw deny(); return {id:String(r.rows[0].id),email:r.rows[0].email,full_name:r.rows[0].full_name,sid:p.sid,account_type:r.rows[0].account_type,...access}; }
 private logoutClaims(header:string|undefined):{id:string;sid:string} {
  if(typeof header!=='string'||!header.startsWith('Bearer ')) throw deny();
  try {
   const p=jwt.verify(header.slice(7),this.secret,{
    algorithms:['HS256'],
    issuer:'dgcharge',
    audience:'dgcharge-api'
   });
   const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
   if(typeof p==='string'
      ||typeof p.sub!=='string'
      ||typeof p.sid!=='string'
      ||!uuid.test(p.sub)
      ||!uuid.test(p.sid)
      ||typeof p.exp!=='number'
      ||!Number.isSafeInteger(p.exp)
      ||p.exp<=Math.floor(Date.now()/1000)) throw deny();
   return {id:p.sub,sid:p.sid};
  } catch {
   throw deny();
  }
 }
 async logout(header:string|undefined,all=false) {
  // Normal identity checks remain mandatory for logout-all.
  // Single logout delegates session-family authorization to SQL.
  const u=all
   ? await this.identity(header)
   : this.logoutClaims(header);
  const result=await this.authDb.query(
   'SELECT public.dg_auth_logout($1::uuid,$2::uuid,$3::boolean) AS affected',
   [u.id,u.sid,all]
  );
  const affected=Number(result.rows[0]?.affected);
  if(!Number.isSafeInteger(affected)||affected<1) throw deny();
  return {revoked:true};
 }
}
@Controller('auth')
export class AuthController {
 constructor(private readonly auth:AuthService){}
 @Post('login') @HttpCode(200) login(@Body() b:any){return this.auth.login(b);}
 @Post('refresh') @HttpCode(200) refresh(@Body() b:any){return this.auth.refresh(b);}
 @Post('logout') @HttpCode(200) logout(@Headers('authorization') h:string){return this.auth.logout(h);}
 @Post('logout-all') @HttpCode(200) logoutAll(@Headers('authorization') h:string){return this.auth.logout(h,true);}
 @Get('permissions') async permissions(@Headers('authorization') h:string){const u=await this.auth.identity(h); return {roles:u.roles,permissions:u.permissions};}
}
// Browser-only endpoints; native clients retain the existing token contract.
@Controller('auth/browser')
export class BrowserAuthController {
 constructor(private readonly auth:AuthService){}
 private check(req:any,res:any){
  res.setHeader('Cache-Control','no-store');
  const port=process.env.PORT??'3000';
  const origins=[`http://127.0.0.1:${port}`,`http://localhost:${port}`,'http://127.0.0.1:5173','http://localhost:5173',...(process.env.BROWSER_AUTH_ORIGINS??'').split(',').map(x=>x.trim()).filter(x=>x.startsWith('https://'))];
  if(!origins.includes(req.headers.origin)||req.headers['x-dgcharge-browser']!=='1')throw new ForbiddenException('Browser origin rejected');
 }
 private options(){return {httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict' as const,path:'/api/v1/auth/browser'};}
 private cookie(req:any){const values=String(req.headers.cookie??'').split(';').map(x=>x.trim()).filter(x=>x.startsWith('dg_staff_refresh='));return values.length===1?values[0].slice('dg_staff_refresh='.length):undefined;}
 private async publish(tokens:Awaited<ReturnType<AuthService['tokens']>>,res:any){
  const {refresh_token,...publicTokens}=tokens;
  const {sid,...user}=await this.auth.identity('Bearer '+tokens.access_token);
  if(user.account_type==='driver') throw deny();
  res.cookie('dg_staff_refresh',refresh_token,{...this.options(),maxAge:tokens.refresh_expires_in*1000});
  return {...publicTokens,user};
 }
 @Post('login') @HttpCode(200) async login(@Req() req:any,@Res({passthrough:true}) res:any,@Body() body:any){this.check(req,res);return this.publish(await this.auth.login(body),res);}
 @Post('refresh') @HttpCode(200) async refresh(@Req() req:any,@Res({passthrough:true}) res:any){this.check(req,res);try{return await this.publish(await this.auth.refresh({refresh_token:this.cookie(req)}),res);}catch(e){if(e instanceof UnauthorizedException)res.clearCookie('dg_staff_refresh',this.options());throw e;}}
 @Post('logout') @HttpCode(200) async logout(@Req() req:any,@Res({passthrough:true}) res:any){this.check(req,res);try{const token=this.cookie(req);if(token){const next=await this.auth.refresh({refresh_token:token});await this.auth.logout('Bearer '+next.access_token);}return {revoked:true};}catch(e){if(e instanceof UnauthorizedException)return {revoked:false};throw e;}finally{res.clearCookie('dg_staff_refresh',this.options());}}
}

