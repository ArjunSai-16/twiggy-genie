import {useEffect,useState} from 'react';
import {Link,useParams} from 'react-router-dom';
import {api,isDemo} from '../adapters';
import type {Order} from '../types';
import {inr,orderGreeting} from '../lib';

const timeline=['Placed','Accepted','Preparing','Out for delivery','Delivered'];

export function OrdersPage(){
 const{id}=useParams(),[orders,set]=useState<Order[]|null>(null),[err,setErr]=useState('');
 const load=()=>api.orders.list().then(o=>{set(o);setErr('')}).catch(e=>setErr(e.message));
 useEffect(()=>{load();const t=setInterval(load,4000);return()=>clearInterval(t)},[]);
 const shown=id?orders?.filter(o=>o.id===id):orders;
 return <div className="h-full space-y-3 overflow-y-auto p-4"><h1 className="text-2xl font-extrabold">{id?'Order details':'My orders'}</h1>
  <Link className="underline" to={id?'/orders':'/'}>{id?'All orders':'Back to chat'}</Link>
  {isDemo&&<p className="text-sm">Simulated tracking. No real food is on the way.</p>}
  {err&&<p role="alert">{err} <button className="underline" onClick={load}>Retry</button></p>}
  {!orders&&!err&&<p role="status">Loading orders…</p>}
  {shown?.length===0&&<p>No orders found. Start a chat to choose food.</p>}
  {shown?.map(o=><article key={o.id} className="card"><Link className="font-bold underline" to={'/orders/'+o.id}>{o.id}</Link>
   {id&&<p role="status" className="my-3 rounded-xl bg-green-50 p-3 font-semibold text-green-900">{orderGreeting(o.createdAt)}</p>}
   <p>{o.restaurant}: {o.items.map(i=>`${i.qty} × ${i.name}`).join(', ')}</p><p>{inr(o.total)}. {o.address}</p>
   <p className="text-sm">Created {new Date(o.createdAt).toLocaleString('en-IN')}. Estimated {o.eta} min.</p><p>Status: <b>{o.status}</b></p>
   {id&&(timeline.includes(o.status)?<ol className="mt-2 border-l-2 border-stone-300 pl-4">{timeline.map((s,n)=><li key={s} aria-current={s===o.status?'step':undefined} className={n<=timeline.indexOf(o.status)?'font-bold text-green-800':'text-stone-500'}>{s}</li>)}</ol>:<p>This status has no timeline step yet.</p>)}
  </article>)}
 </div>;
}
