'use strict';
const path = require('node:path');
const {createRequire} = require('node:module');
const {randomUUID} = require('node:crypto');
const readline = require('node:readline');
async function main(){
 const args = process.argv.slice(2);
 const once = args.at(-1) === '--once';
 if (once) args.pop();
 const [root,identity,protocol,port='3000',evse='1',connector='1']=args;
 if (args.length > 6) throw Error('Invalid arguments');
 if(!root || !/^[A-Za-z0-9._~-]{1,150}$/.test(identity||'') || ['.','..'].includes(identity) || !['ocpp1.6','ocpp2.0.1'].includes(protocol) || !/^\d+$/.test(port) || +port<1 || +port>65535 || ![evse,connector].every(x=>/^\d+$/.test(x)&&+x>0&&+x<=2147483647)) throw Error('Invalid arguments');
 const req=createRequire(path.join(root,'apps','api','package.json'));
 const WebSocket=req('ws');
 const rl=readline.createInterface({input:process.stdin,terminal:false});
 let password=await new Promise((resolve,reject)=>{rl.once('line',resolve);rl.once('close',()=>reject(Error('Password missing')));});
 rl.close();
 if(!password || /[\r\n]/.test(password)) throw Error('Invalid password');
 const ws=new WebSocket(`ws://127.0.0.1:${port}/ocpp/${identity}`,protocol,{headers:{Authorization:'Basic '+Buffer.from(identity+':'+password).toString('base64')},handshakeTimeout:10000,maxPayload:262144,perMessageDeflate:false,followRedirects:false});
 password='';
 const pending=new Map(); let timer, stopped=false;
 function stop(failed=false){if(stopped)return;stopped=true;clearTimeout(timer);if(failed)process.exitCode=1;for(const p of pending.values()){clearTimeout(p.timeout);p.reject(Error('Connection closed'));}pending.clear();if(ws.readyState===WebSocket.OPEN)ws.close(1000,'Simulator stopped');else ws.terminate();}
 function call(action,payload){return new Promise((resolve,reject)=>{if(ws.readyState!==WebSocket.OPEN)return reject(Error('Socket not open'));const id=randomUUID();const timeout=setTimeout(()=>{pending.delete(id);reject(Error(action+' timeout'));},10000);pending.set(id,{resolve,reject,timeout});ws.send(JSON.stringify([2,id,action,payload]),err=>{if(err){clearTimeout(timeout);pending.delete(id);reject(Error('Send failed'));}});});}
 ws.on('message',(raw,binary)=>{try{if(binary)throw Error();const m=JSON.parse(raw.toString());if(!Array.isArray(m))throw Error();if(m[0]===2&&typeof m[1]==='string'){ws.send(JSON.stringify([4,m[1],'NotImplemented','Simulator action disabled',{}]));return;}const p=pending.get(m[1]);if(!p||![3,4].includes(m[0]))throw Error();pending.delete(m[1]);clearTimeout(p.timeout);if(m[0]===3&&m.length===3&&m[2]&&typeof m[2]==='object'&&!Array.isArray(m[2]))p.resolve(m[2]);else p.reject(Error('OCPP call rejected'));}catch{console.error('Invalid OCPP response');stop(true);}});
 ws.on('error',error=>{console.error('WebSocket connection error: '+error.message);stop(true);});
 ws.on('close',code=>{console.log('DISCONNECTED='+code);if(!stopped)stop(true);});
 process.on('SIGINT',()=>stop());process.on('SIGTERM',()=>stop());
 ws.once('open', async () => {
  try {
   console.log('CONNECTED=' + protocol);
   const old = protocol === 'ocpp1.6';
   const boot = await call('BootNotification', old
    ? { chargePointVendor: 'DGCharge', chargePointModel: 'Simulator' }
    : { reason: 'PowerUp', chargingStation: { vendorName: 'DGCharge', model: 'Simulator' } });
   if (boot.status !== 'Accepted' || !Number.isInteger(boot.interval) || boot.interval < 1 || boot.interval > 86400) {
    throw Error('Boot not accepted or invalid interval');
   }
   console.log('BOOT_ACCEPTED=true');
   const timestamp = new Date().toISOString();
   await call('StatusNotification', old
    ? { connectorId: +connector, errorCode: 'NoError', status: 'Available', timestamp }
    : { connectorStatus: 'Available', evseId: +evse, connectorId: +connector, timestamp });
   console.log('STATUS_ACCEPTED=true');

   async function heartbeat() {
    try {
     const result = await call('Heartbeat', {});
     if (typeof result.currentTime !== 'string' || !Number.isFinite(Date.parse(result.currentTime))) {
      throw Error('Invalid heartbeat response');
     }
     console.log('HEARTBEAT_PASS=' + result.currentTime);
     if (once) stop();
     else if (!stopped) timer = setTimeout(heartbeat, boot.interval * 1000);
    } catch (error) {
     console.error(error.message);
     stop(true);
    }
   }
   await heartbeat();
  } catch (error) {
   console.error(error.message);
   stop(true);
  }
 });
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
