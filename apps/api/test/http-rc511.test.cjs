const {test}=require('node:test');
const assert=require('node:assert/strict');
const {StreamableFile}=require('@nestjs/common');
const {of,lastValueFrom}=require('rxjs');
const {ResponseEnvelope}=require('../dist/core/http');
function run(data,statusCode=200){return lastValueFrom(new ResponseEnvelope().intercept({switchToHttp:()=>({getRequest:()=>({requestId:'test'}),getResponse:()=>({statusCode})})},{handle:()=>of(data)}));}
test('RC511 binary passthrough',async()=>{const f=new StreamableFile(Buffer.from('test'));assert.equal(await run(f),f);});
test('RC511 JSON envelope preserved',async()=>assert.deepEqual(await run({a:1}),{success:true,data:{a:1},meta:null,error:null,request_id:'test'}));
test('RC511 204 preserved',async()=>assert.equal(await run({},204),undefined));
