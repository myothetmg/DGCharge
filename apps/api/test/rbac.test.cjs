require('reflect-metadata');
const {test}=require('node:test'); const assert=require('node:assert/strict');
const {PermissionGuard,ScopeService,AuthenticationGuard}=require('../dist/modules/auth/guards');
const ctx=u=>({switchToHttp:()=>({getRequest:()=>({identity:u})}),getHandler:()=>null,getClass:()=>null});
test('permission guard fails closed and checks all permissions',()=>{const g=new PermissionGuard({getAllAndOverride:()=>['finance.view','station.view']}); assert.throws(()=>g.canActivate(ctx(undefined)),e=>e.getStatus()===403); assert.throws(()=>g.canActivate(ctx({permissions:['station.view']})),e=>e.getStatus()===403); assert.equal(g.canActivate(ctx({permissions:['station.view','finance.view']})),true);});
test('scope denies missing assignment',async()=>{const s=new ScopeService({query:async()=>({rows:[]})}); await assert.rejects(s.assertAssigned({id:'u',roles:['operator']},'station','00000000-0000-0000-0000-000000000001'),e=>e.getStatus()===403);});
