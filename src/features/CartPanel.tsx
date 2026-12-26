import {useRef,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {api,isDemo} from '../adapters';
import type {Cart,Review} from '../types';
import {allergenSummary,inr,once,overBudget,peanutNote,reviewValid} from '../lib';
export function Totals({cart}:{cart:Cart}){const p=cart.price;const row=(k:string,v:string)=><div className="flex justify-between"><dt>{k}</dt><dd>{v}</dd></div>;
 return <dl className="my-2 tabular-nums">{row('Item subtotal',inr(p.subtotal))}{p.total!==null&&<>{row('Delivery fee',inr(p.delivery))}{row('Taxes and charges',inr(p.taxes))}{p.discount>0&&row('Discount','−'+inr(p.discount))}</>}<div className="font-extrabold">{row('Order total',p.total===null?'Total pending':inr(p.total))}</div></dl>}
export function CartPanel({cart,setCart,budget,address}:{cart:Cart|null;setCart:(c:Cart)=>void;budget:number|null;address:string}){
 const[busy,setBusy]=useState(false),[err,setErr]=useState(''),[review,setReview]=useState<Review|null>(null),[unsure,setUnsure]=useState(false);
 const nav=useNavigate(),requestId=useRef(''),place=useRef(once(api.orders.place)).current;
 if(!cart)return <p role="status">Cart unavailable. {err}</p>;
 const run=async(f:()=>Promise<void>)=>{setBusy(true);setErr('');try{await f()}catch(e){setErr((e as Error).message);await api.cart.get().then(setCart).catch(()=>{})}finally{setBusy(false)}};
 const valid=review&&reviewValid(review,cart,address);
 const confirm=()=>run(async()=>{try{const o=await place(review!.id,requestId.current);setReview(null);setCart(await api.cart.get());nav('/orders/'+o.id)}
  catch(e){if(!isDemo)setUnsure(true);throw e}});
 const over=overBudget(cart.price.total,budget);
 if(!cart.items.length)return <div className="card"><h2 className="font-bold">Your cart is empty</h2><p>Ask Genie for food, then add a dish.</p></div>;
 return <section aria-busy={busy}>
  <h2 className="text-lg font-extrabold">{review?'Review order':'Your cart'}</h2>
  <p>{cart.restaurant?.name}, about {cart.restaurant?.eta} min</p>
  {cart.items.map(({item,qty})=><div key={item.id} className="card my-2 !p-3"><div className="flex justify-between"><b>{item.name}</b><b>{inr(item.price*qty)}</b></div>
   <p className="text-sm">{inr(item.price)} each. {allergenSummary(item.allergens)} {peanutNote(item.allergens)}</p>
   {review?<p>Quantity {qty}</p>:<div className="flex items-center gap-2">
    <button className="btn alt" disabled={busy} aria-label={`Decrease ${item.name}`} onClick={()=>run(async()=>setCart(await api.cart.setQty(item.id,qty-1)))}>−</button><span>{qty}</span>
    <button className="btn alt" disabled={busy} aria-label={`Increase ${item.name}`} onClick={()=>run(async()=>setCart(await api.cart.setQty(item.id,qty+1)))}>+</button>
    <button className="ml-auto underline" disabled={busy} onClick={()=>run(async()=>setCart(await api.cart.setQty(item.id,0)))}>Remove</button></div>}
  </div>)}
  <Totals cart={cart}/>
  {over>0&&<p className="text-red-700">Your total is {inr(over)} over your {inr(budget!)} budget.</p>}
  {err&&<p role="alert" className="text-red-700">{err}</p>}
  {busy&&<p role="status">{review?'Placing order…':'Updating cart…'}</p>}
  {unsure&&<p role="alert">The order outcome is uncertain. Check My orders before trying again.</p>}
  {review?<>
   <p className="my-2">{review.address}</p>{isDemo&&<p className="font-bold">Demo order — no real food will be ordered or charged.</p>}
   {!valid&&<p role="alert" className="text-red-700">Your order changed, so this review expired. Go back and review again.</p>}
   <button className="btn my-2 w-full" disabled={!valid||busy||unsure} onClick={confirm}>Confirm and place order</button>
   <button className="btn alt w-full" disabled={busy} onClick={()=>setReview(null)}>Go back and edit</button></>
  :<button className="btn w-full" disabled={busy||cart.price.total===null} onClick={()=>run(async()=>{const r=await api.orders.review(address);requestId.current=crypto.randomUUID();setReview(r)})}>Review order</button>}
 </section>;
}
