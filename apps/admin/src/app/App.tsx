import AdminLayout from '../layouts/AdminLayout';
import {useState,useEffect,useRef,type FormEvent} from 'react';
import {Routes,Route,Navigate,useNavigate} from 'react-router-dom';
import WelcomePage from '../features/welcome/WelcomePage';
import LoginPage from '../features/auth/LoginPage';
type Access={roles:string[];permissions:string[]};
type Tokens={access_token:string;expires_in:number};
type Session=Tokens & {user:Access & {account_type:string;id:string;email:string;full_name?:string|null}};
async function request<T>(path:string,body?:unknown,token?:string):Promise<T>{
 const r=await fetch('/api/v1'+path,{method:body===undefined?'GET':'POST',headers:{Accept:'application/json','X-DGCharge-Browser':'1',...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',credentials:'same-origin'});
 const j=await r.json(); if(!r.ok||j.success!==true)throw new Error(j.error?.message||'Request failed');return j.data as T;
}
const menus=[['Revenue Sharing','ဝင်ငွေခွဲဝေမှု','partner.revenue_share.view',false],['Users','\u1021\u101e\u102f\u1036\u1038\u1015\u103c\u102f\u101e\u1030\u1019\u103b\u102c\u1038','user.view',true],['Roles','\u101b\u102c\u1011\u1030\u1038\u1019\u103b\u102c\u1038','role.view',true],['Permissions','\u101c\u102f\u1015\u103a\u1015\u102d\u102f\u1004\u103a\u1001\u103d\u1004\u1037\u103a\u1019\u103b\u102c\u1038','permission.view',true],['Partners','မိတ်ဖက်စီမံခန့်ခွဲမှု','partner.view',false],['Stations','\u1021\u102c\u1038\u101e\u103d\u1004\u103a\u1038\u1005\u1001\u1014\u103a\u1038\u1019\u103b\u102c\u1038','station.view',false],['Chargers','\u1021\u102c\u1038\u101e\u103d\u1004\u103a\u1038\u1005\u1000\u103a\u1019\u103b\u102c\u1038','charger.view',false],['OCPP Monitoring','OCPP စောင့်ကြည့်မှု','charger.view',false],['Tariffs','\u1014\u103e\u102f\u1014\u103a\u1038\u1011\u102c\u1038\u1019\u103b\u102c\u1038','tariff.view',false],['Fleets','\u101a\u102c\u1009\u103a\u1021\u102f\u1015\u103a\u1005\u102f\u1019\u103b\u102c\u1038','fleet.view',false],['Drivers','\u101a\u102c\u1009\u103a\u1019\u1031\u102c\u1004\u103a\u1038\u1019\u103b\u102c\u1038','driver.view',false],['Vehicles','\u101a\u102c\u1009\u103a\u1019\u103b\u102c\u1038','vehicle.view',false],['Finance','\u1004\u103d\u1031\u1000\u103c\u1031\u1038','finance.view',false],['Import History','\u101e\u103d\u1004\u103a\u1038\u101a\u1030\u1019\u103e\u102f\u1019\u103e\u1010\u103a\u1010\u1019\u103a\u1038','import.history.view',false]] as const;
let restoringRequest:Promise<Session>|undefined;
function restore():Promise<Session>{return restoringRequest??=((async ():Promise<Session>=>await navigator.locks.request('dgcharge-staff-auth',()=>request<Session>('/auth/browser/refresh',{})))().finally(()=>{restoringRequest=undefined;}));}
export default function App(){
 const [session,setSession]=useState<Session|null>(null),[my,setMy]=useState(()=>localStorage.getItem('dg.language')==='my'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[restoring,setRestoring]=useState(true);
 useEffect(()=>{document.documentElement.lang=my?'my':'en';localStorage.setItem('dg.language',document.documentElement.lang)},[my]);
 const live=useRef<Session|null>(null); const navigate=useNavigate();
 function save(s:Session|null){live.current=s;setSession(s);}
 async function browser<T>(op:string,body:unknown={}):Promise<T>{return await navigator.locks.request('dgcharge-staff-auth',()=>request<T>('/auth/browser/'+op,body));}
 useEffect(()=>{let active=true;restore().then(s=>{if(active)save(s);}).catch(()=>{}).finally(()=>{if(active)setRestoring(false);});return()=>{active=false;};},[]);
 useEffect(()=>{if(!session)return;let active=true;const timer=window.setTimeout(async()=>{try{const next=await browser<Session>('refresh');if(active&&live.current===session)save(next);}catch{if(active&&live.current===session){save(null);setError('Session validation failed. Please sign in again.');}}},Math.max(1,session.expires_in-60)*1000);return()=>{active=false;clearTimeout(timer);};},[session]);
 async function login(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;const form=e.currentTarget;const data=new FormData(form);setBusy(true);setError('');try{save(await browser<Session>('login',{email:data.get('email'),password:data.get('password')}));navigate('/admin/dashboard',{replace:true});}catch(e){setError(e instanceof Error?e.message:'Login failed');}finally{form.reset();setBusy(false);}}
 async function logout(){if(busy)return;setBusy(true);setError('');try{await browser('logout');save(null);navigate('/admin/login',{replace:true});}catch{save(null);setError('Server logout could not be confirmed.');}finally{setBusy(false);}}
 if(restoring)return <main className="dg-auth">Restoring session...</main>;
 const monitoringPermissions = ['station.view', 'charger.view', 'evse.view', 'connector.view', 'tariff.view'];
 const allowed=session?menus.filter(m=>(m[0]!=='OCPP Monitoring'||monitoringPermissions.every(permission=>session.user.permissions.includes(permission)))&&session.user.permissions.includes(m[2])&&(!m[3]||session.user.roles.includes('root_admin')||(['Roles','Permissions'].includes(m[0])&&session.user.roles.includes('admin')))):[];
 const loginView=session?<Navigate to="/admin/dashboard" replace/>:<LoginPage my={my} toggleLanguage={()=>setMy(v=>!v)} busy={busy} error={error} login={login}/>;
 const dashboard=session?<AdminLayout token={session.access_token} user={session.user} allowed={allowed} my={my} toggleLanguage={()=>setMy(v=>!v)} busy={busy} logout={logout}/>:<Navigate to="/admin/login" replace/>;
 return <Routes><Route path="/" element={<WelcomePage/>}/><Route path="/login" element={<Navigate to="/admin/login" replace/>}/><Route path="/admin" element={<Navigate to="/admin/dashboard" replace/>}/><Route path="/admin/login" element={loginView}/><Route path="/admin/*" element={dashboard}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes>;
}
