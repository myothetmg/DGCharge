import {createContext,useContext,useEffect,useState,useCallback,type ReactNode} from 'react'
import {createPortal} from 'react-dom'
import '../../styles/components/notifications.css'
type Kind='success'|'error'|'warning'|'info'
type Toast={id:number;kind:Kind;message:string;my:boolean}
const Context=createContext<(kind:Kind,message:string,my:boolean)=>void>(()=>{})
let sequence=0
export function NotificationProvider({children}:{children:ReactNode}){
 const [items,setItems]=useState<Toast[]>([])
 const [host,setHost]=useState<HTMLElement>(()=>document.body)
 const dismiss=useCallback((id:number)=>setItems(xs=>xs.filter(x=>x.id!==id)),[])
 const push=useCallback((kind:Kind,message:string,my:boolean)=>{
  const id=++sequence
  setItems(xs=>xs.some(x=>x.kind===kind&&x.message===message)?xs:[...xs,{id,kind,message,my}].slice(-3))
 },[])
 useEffect(()=>{const update=()=>{const dialogs=document.querySelectorAll<HTMLDialogElement>('dialog[open]');setHost(dialogs[dialogs.length-1]??document.body)};update();const observer=new MutationObserver(update);observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open']});return()=>observer.disconnect()},[])
 return <Context.Provider value={push}>{children}{createPortal(<div className="dg-toast-stack">{items.map(item=><ToastItem key={item.id} item={item} dismiss={dismiss}/>)}</div>,host)}</Context.Provider>
}
function ToastItem({item,dismiss}:{item:Toast;dismiss:(id:number)=>void}){
 useEffect(()=>{if(item.kind==='error')return;const timer=window.setTimeout(()=>dismiss(item.id),5000);return()=>window.clearTimeout(timer)},[item,dismiss])
 return <div className={'dg-toast dg-toast-'+item.kind}><span aria-hidden="true">{item.kind==='success'?'✓':item.kind==='error'?'!':'i'}</span><div role={item.kind==='error'?'alert':'status'}>{item.message}</div><button type="button" aria-label={item.my?'ပိတ်ရန်':'Dismiss notification'} onClick={()=>dismiss(item.id)}>×</button></div>
}
export function useNotification(my:boolean){
 const push=useContext(Context)
 const send=(kind:Kind,en:string,mm:string)=>push(kind,my?mm:en,my)
 return {show:send,success(method:string,path:string,body?:object){
  if(method==='GET')return
  const status=(body as {status?:string}|undefined)?.status
  if(path.endsWith('/status')&&status==='active')send('success','Activated successfully.','အောင်မြင်စွာ ဖွင့်ပြီးပါပြီ။')
  else if(path.endsWith('/status')&&status==='inactive')send('success','Deactivated successfully.','အောင်မြင်စွာ ပိတ်ပြီးပါပြီ။')
  else if(method==='DELETE'&&/\/managers\//.test(path))send('success','Assignment revoked successfully.','တာဝန်ပေးအပ်မှု ရုပ်သိမ်းပြီးပါပြီ။')
  else if(method==='DELETE'&&!path.includes('/users/'))send('success','Deleted successfully.','အောင်မြင်စွာ ဖျက်ပြီးပါပြီ။')
  else if(method==='POST'&&path.endsWith('/managers'))send('success','Assigned successfully.','အောင်မြင်စွာ တာဝန်ပေးအပ်ပြီးပါပြီ။')
  else send('success','Changes saved successfully.','အချက်အလက်များ အောင်မြင်စွာ သိမ်းဆည်းပြီးပါပြီ။')
 },error(method:string){if(method!=='GET')send('error','Request could not be confirmed. Check the details before retrying.','လုပ်ဆောင်မှုကို အတည်မပြုနိုင်ပါ။ ပြန်မလုပ်မီ အချက်အလက်များ စစ်ဆေးပါ။')}}
}
