import {useEffect,useRef,useState} from 'react';
import type {Dispatch,SetStateAction} from 'react';
import {api,isDemo} from '../adapters';
import type {Cart,Message,Prefs} from '../types';
import {allergenSummary,inr,peanutNote} from '../lib';
const examples=['Vegetarian lunch under ₹300','Something spicy within 30 minutes','Help me find food without peanuts','Show me dinner options'];
export function Chat({setCart,prefs,setPrefs}:{setCart:(c:Cart)=>void;prefs:Prefs;setPrefs:Dispatch<SetStateAction<Prefs>>}){
 const[msgs,setMsgs]=useState<Message[]>([]),[text,setText]=useState(''),[busy,setBusy]=useState(false),[err,setErr]=useState(''),[adding,setAdding]=useState('');
 const abort=useRef<AbortController|null>(null),box=useRef<HTMLDivElement>(null),stick=useRef(true);
 useEffect(()=>()=>abort.current?.abort(),[]);
 useEffect(()=>{if(stick.current&&box.current)box.current.scrollTop=box.current.scrollHeight},[msgs]);
 async function send(q=text){
  if(!q.trim()||abort.current)return;
  const c=new AbortController();abort.current=c;setBusy(true);setErr('');stick.current=true;
  const aid=crypto.randomUUID(),seen=new Set<string>();
  setMsgs(m=>[...m,{id:aid+'u',role:'user',text:q,tools:[]},{id:aid,role:'assistant',text:'',tools:[]}]);
  const patch=(f:(m:Message)=>Message)=>setMsgs(all=>all.map(m=>m.id===aid?f(m):m));
  try{
   let done=false;
   for await(const e of api.chat.stream(q,prefs,c.signal)){
    if(seen.has(e.id))continue;seen.add(e.id);
    if(e.type==='text')patch(m=>({...m,text:m.text+e.delta}));
    else if(e.type==='tool')patch(m=>({...m,tools:[...m.tools.filter(t=>t.id!==e.tool.id),e.tool]}));
    else if(e.type==='results')patch(m=>({...m,results:e}));
    else if(e.type==='prefs')setPrefs(p=>({...p,...e.prefs}));
    else if(e.type==='cart')setCart(e.cart);
    else if(e.type==='failed')throw new Error(e.message);
    else if(e.type==='done')done=true;
   }
   if(!done&&!c.signal.aborted)throw new Error('The connection ended early.');
   if(!c.signal.aborted)setText(t=>t===q?'':t);
  }catch(e){setErr((e as Error).message);setText(q)}
  finally{abort.current=null;setBusy(false);api.cart.get().then(setCart).catch(()=>{})}
 }
 const add=async(id:string)=>{setAdding(id);setErr('');try{const cur=await api.cart.get();setCart(await api.cart.setQty(id,(cur.items.find(l=>l.item.id===id)?.qty??0)+1))}catch(e){setErr((e as Error).message)}finally{setAdding('')}};
 const chip=(on:boolean,label:string,f:()=>void)=><button aria-pressed={on} onClick={f} className={`rounded-full border px-2.5 py-1 text-xs ${on?'border-green-700 bg-green-50':'border-stone-300'}`}>{label}: {on?'on':'off'}</button>;
 return <div className="flex h-full flex-col">
  <div className="flex flex-wrap gap-1.5 p-2 text-xs" aria-label="Your preferences">
   {chip(prefs.vegetarian,'Vegetarian',()=>setPrefs({...prefs,vegetarian:!prefs.vegetarian}))}
   {chip(prefs.peanutAllergy,'Peanut allergy',()=>setPrefs({...prefs,peanutAllergy:!prefs.peanutAllergy}))}
   <label>Budget ₹ <input className="input !w-20 !py-0 !text-xs" type="number" min={0} value={prefs.budget===null?'':prefs.budget/100} onChange={e=>setPrefs({...prefs,budget:e.target.value?Math.round(+e.target.value*100):null})}/></label>
   <label>Max min <input className="input !w-16 !py-0 !text-xs" type="number" min={0} value={prefs.maxEta??''} onChange={e=>setPrefs({...prefs,maxEta:e.target.value?+e.target.value:null})}/></label>
  </div>
  <div ref={box} onScroll={e=>{const d=e.currentTarget;stick.current=d.scrollHeight-d.scrollTop-d.clientHeight<80}} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
   <p className="card max-w-xl !p-3 text-sm">Hi! I’m Genie. Tell me what you’d like to eat, your budget, and any dietary requirements.</p>
   {!msgs.length&&<div className="flex flex-wrap gap-1.5">{examples.map(x=><button key={x} className="btn alt !px-2.5 !py-1.5 text-xs" onClick={()=>send(x)}>{x}</button>)}</div>}
   {msgs.map(m=><article key={m.id} aria-label={m.role} className={m.role==='user'?'ml-auto w-fit max-w-[85%] rounded-2xl bg-stone-800 px-4 py-2 text-white':'space-y-2'}>
    {m.tools.map(t=><details key={t.id} className="card !p-2 text-sm"><summary>{isDemo&&'Simulated tool activity: '}{t.label} ({t.status})</summary>{t.summary}{t.ms&&` · ${t.ms} ms`}</details>)}
    <p className="whitespace-pre-wrap">{m.text||(m.role==='assistant'&&busy?'Thinking about your request…':'')}</p>
    {m.results&&<div className="grid gap-2 sm:grid-cols-2">
     {m.results.restaurants.map(r=><div key={r.id} className="card"><b>{r.name}</b><p className="text-sm">{r.cuisine}. {r.open?'Open':'Closed, ordering unavailable'}. About {r.eta} min.{r.rating!==undefined&&` Rated ${r.rating}.`}</p></div>)}
     {m.results.items.map(i=>{const r=m.results!.restaurants.find(x=>x.id===i.restaurantId);const why=!r?.open?'Restaurant is closed.':!i.available?'Dish is unavailable.':prefs.peanutAllergy?i.blockedReason:undefined;
      return <div key={i.id} className="card flex flex-col gap-1"><div aria-hidden className="rounded-lg bg-orange-50 py-3 text-center text-3xl">🍽️</div>
       <b>{i.name}</b><span className="text-sm">{r?.name}</span><p className="text-sm">{i.description}</p><b>{inr(i.price)}</b>
       <span className="text-sm text-green-800">{i.vegetarian===null?'Diet information unavailable':i.vegetarian?'Vegetarian':'Non-vegetarian'}</span>
       <span className="text-sm">{allergenSummary(i.allergens)}</span><span className="text-sm">{peanutNote(i.allergens)}</span>{why&&<span className="text-sm text-red-700">{why}</span>}
       <button className="btn mt-auto" disabled={!!why||!!adding} onClick={()=>add(i.id)}>{adding===i.id?'Adding…':'Add to cart'}</button></div>})}
    </div>}
   </article>)}
  </div>
  {err&&<div role="alert" className="mx-3 text-red-700">{err} {text&&<button className="underline" onClick={()=>send()}>Retry</button>}</div>}
  <div className="flex gap-2 p-3">
   <textarea aria-label="Message Genie" rows={2} className="input resize-none" value={text} onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();send()}}}/>
   {busy?<button className="btn alt" onClick={()=>abort.current?.abort()}>Stop generating</button>:<button className="btn" disabled={!text.trim()} onClick={()=>send()}>Send</button>}
  </div>
 </div>;
}
