import {useState} from 'react';
import {Link} from 'react-router-dom';
import {Clock3,MapPin,ShieldCheck} from 'lucide-react';
import {api} from '../adapters';
import {CartPanel} from '../features/CartPanel';
import {menu} from '../fixtures';
import type {Cart,DeliveryAddress,MenuItem,Prefs} from '../types';
import {formatAddress,inr,peanutNote} from '../lib';

type Props={cart:Cart|null;setCart:(cart:Cart)=>void;prefs:Prefs;address:DeliveryAddress};
export function CheckoutPage({cart,setCart,prefs,address}:Props){
 const[adding,setAdding]=useState(''),[addError,setAddError]=useState('');
 const inCart=new Set(cart?.items.map(line=>line.item.id)??[]);
 const extras=menu.filter(item=>(!cart?.restaurant||item.restaurantId===cart.restaurant.id)&&!inCart.has(item.id)&&item.category!=='Breakfast'&&item.vegetarian!==false&&item.category!=='Main course').slice(0,4);
 const addMore=async(item:MenuItem)=>{
  setAdding(item.id);setAddError('');
  try{
   const current=cart??await api.cart.get();
   setCart(await api.cart.setQty(item.id,(current.items.find(line=>line.item.id===item.id)?.qty??0)+1));
  }catch(e){setAddError((e as Error).message)}finally{setAdding('')}
 };
 return <div className="h-full overflow-y-auto p-4 md:p-8">
  <div className="mx-auto max-w-6xl">
   <p className="text-sm font-bold text-orange-800">ORDER SUMMARY</p><h1 className="mb-1 text-2xl font-extrabold md:text-3xl">Your cart</h1><p className="mb-5 text-sm text-stone-600">Review your order before sending it to the restaurant. No payment is collected in this demo.</p>
   <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(320px,0.8fr)]">
    <div className="space-y-4">
     <section className="card">
      <div className="flex items-start justify-between gap-3"><h2 className="flex items-center gap-2 font-extrabold"><MapPin size={18}/>Delivery address</h2><Link className="text-sm font-semibold text-orange-800 underline" to="/profile">Edit</Link></div>
      <p className="mt-2 font-semibold">{address.label}</p><p className="text-sm text-stone-600">{formatAddress(address)}</p>
     </section>
     <section className="card">
      <h2 className="flex items-center gap-2 font-extrabold"><Clock3 size={18}/>Delivery estimate</h2>
      <p className="mt-2 text-sm text-stone-600">{cart?.restaurant?`About ${cart.restaurant.eta} minutes from ${cart.restaurant.name}.`:'Add an item to see an estimate.'}</p>
     </section>
     <section className="card bg-orange-50/70">
      <p className="flex items-start gap-2 text-sm"><ShieldCheck size={18} className="shrink-0 text-green-800"/><span>Dietary and allergen information is provided by sample menu data. Missing information does not mean allergen-free.</span></p>
     </section>
    </div>
    <section className="card h-fit">
     <div className="mb-3 flex items-center justify-between gap-2"><h2 className="text-lg font-extrabold">Order summary</h2><Link className="text-sm font-bold text-orange-800 underline" to="/">Add more items</Link></div>
     <CartPanel cart={cart} setCart={setCart} budget={prefs.budget} address={formatAddress(address)}/>
    </section>
   </div>
   <section className="mt-6">
    <div className="mb-3"><h2 className="text-lg font-extrabold">Add more to your order</h2><p className="text-sm text-stone-600">{cart?.restaurant?`Desserts and drinks from ${cart.restaurant.name}.`:'Popular desserts and drinks to get started.'}</p></div>
    {addError&&<p role="alert" className="mb-2 text-sm text-red-700">{addError}</p>}
    {extras.length?<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{extras.map(item=><article className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-3" key={item.id}>
     <div className="min-w-0"><h3 className="truncate text-sm font-bold">{item.name}</h3><p className="truncate text-xs text-stone-500">{item.category} · {peanutNote(item.allergens)}</p><p className="mt-1 text-sm font-extrabold">{inr(item.price)}</p></div>
     <button className="btn shrink-0 !px-3 !py-1.5 text-sm" disabled={!!adding} onClick={()=>addMore(item)}>{adding===item.id?'Adding…':'Add'}</button>
    </article>)}</div>:<p className="rounded-xl bg-white p-4 text-sm text-stone-600">No additional matching items are available from this restaurant.</p>}
   </section>
  </div>
 </div>;
}
