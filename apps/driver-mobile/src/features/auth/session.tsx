import React, {createContext,useContext,useEffect,useRef,useState,type PropsWithChildren} from 'react';
import {AppState} from 'react-native';
import {apiRequest,ApiError,getRefreshToken,saveRefreshToken,setAccessToken,clearSession,getAccessToken,getApiBaseUrl} from '../../core';
type Profile={id:string;driver_type:string;driver_status:string;phone:string;full_name:string};
type State='loading'|'signed-out'|'signed-in';
function secureEndpoint(){const u=new URL(getApiBaseUrl());if(u.protocol!=='https:' && !(__DEV__ && ['localhost','127.0.0.1','10.0.2.2'].includes(u.hostname)))throw new Error('HTTPS required');}
export async function authPost(path:string,body:unknown){secureEndpoint();return apiRequest<unknown>(path,{method:'POST',body,authenticated:false});}
function record(v:unknown):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))throw new Error('Invalid response');return v as Record<string,unknown>;}
async function accept(v:unknown){const x=record(v);if(x.account_type!=='driver'||x.token_type!=='Bearer'||typeof x.access_token!=='string'||typeof x.refresh_token!=='string'||! /^[a-f0-9]{64}$/.test(x.refresh_token)||x.expires_in!==900)throw new Error('Invalid driver session');setAccessToken(x.access_token);const p=record(await apiRequest<unknown>('/auth/driver/me'));if(typeof p.id!=='string'||typeof p.phone!=='string'||typeof p.full_name!=='string'||p.driver_status!=='active'||typeof p.driver_type!=='string')throw new Error('Invalid driver profile');await saveRefreshToken(x.refresh_token);return p as Profile;}
export function authMessage(e:unknown){if(e instanceof ApiError){if(e.status===401)return 'Invalid credentials or session.';if(e.status===429)return 'Too many attempts. Try again later.';if(e.status===503)return 'SMS or authentication service unavailable.';}return 'Request failed. Check connection and try again.';}
type Context={state:State;profile:Profile|null;busy:boolean;login:(phone:string,password:string)=>Promise<void>;logout:()=>Promise<void>};
const C=createContext<Context|null>(null);
export function SessionProvider({children}:PropsWithChildren){const [state,setState]=useState<State>('loading');const [profile,setProfile]=useState<Profile|null>(null);const [busy,setBusy]=useState(false);const lock=useRef(false);const expiry=useRef(0);const current=useRef<State>('loading');
function publish(s:State,p:Profile|null){current.current=s;setState(s);setProfile(p);}
async function discard(){setAccessToken(null);publish('signed-out',null);await clearSession();}
async function run(work:()=>Promise<void>){if(lock.current)throw new Error('Authentication busy');lock.current=true;setBusy(true);try{await work();}finally{lock.current=false;setBusy(false);}}
async function restore(){await run(async()=>{try{const token=await getRefreshToken();if(!token){await discard();return;}const p=await accept(await authPost('/auth/refresh',{refresh_token:token}));expiry.current=Date.now()+840000;publish('signed-in',p);}catch{try{await discard();}catch{/* locked out */}}});}
useEffect(()=>{void restore().catch(()=>{});const timer=setInterval(()=>{if(current.current==='signed-in'&&Date.now()>=expiry.current&&!lock.current)void restore().catch(()=>{});},1000);const sub=AppState.addEventListener('change',s=>{if(s==='active'&&current.current==='signed-in'&&Date.now()>=expiry.current&&!lock.current)void restore().catch(()=>{});});return()=>{clearInterval(timer);sub.remove();};},[]);
async function login(phone:string,password:string){await run(async()=>{try{const p=await accept(await authPost('/auth/driver/login',{phone,password}));expiry.current=Date.now()+840000;publish('signed-in',p);}catch(e){try{await discard();}catch{}throw e;}});}
async function logout(){await run(async()=>{try{if(getAccessToken())await apiRequest('/auth/logout',{method:'POST'});}finally{await discard();}});}
return <C.Provider value={{state,profile,busy,login,logout}}>{children}</C.Provider>;}
export function useSession(){const c=useContext(C);if(!c)throw new Error('SessionProvider required');return c;}
