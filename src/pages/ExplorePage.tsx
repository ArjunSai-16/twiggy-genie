import {useMemo,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import type {Dispatch,SetStateAction} from 'react';
import {Leaf,MapPin,Plus,Search,ShoppingBag,Utensils} from 'lucide-react';
import {api} from '../adapters';
import {Chat} from '../features/Chat';
import {menu,restaurants} from '../fixtures';
import {inr,peanutNote} from '../lib';
import type {Cart,MenuItem,Prefs} from '../types';

type Props={cart:Cart|null;setCart:(c:Cart)=>void;prefs:Prefs;setPrefs:Dispatch<SetStateAction<Prefs>>};
const sections=[
 {title:'Breakfast',description:'A fresh start to your day',matches:(item:MenuItem)=>item.category==='Breakfast'},
 {title:'Vegetarian favourites',description:'Veg meals and snacks',matches:(item:MenuItem)=>item.vegetarian===true&&item.category!=='Breakfast'&&item.category!=='Desserts'&&item.category!=='Drinks'},
 {title:'Non-vegetarian favourites',description:'Hearty chicken and other favourites',matches:(item:MenuItem)=>item.vegetarian===false},
 {title:'Desserts',description:'Something sweet to finish',matches:(item:MenuItem)=>item.category==='Desserts'},
 {title:'Drinks',description:'Cool drinks and warm sips',matches:(item:MenuItem)=>item.category==='Drinks'}
];

export function ExplorePage({cart,setCart,prefs,setPrefs}:Props){
 const[query,setQuery]=useState(''),[busy,setBusy]=useState(''),[error,setError]=useState(''),[tab,setTab]=useState<'browse'|'genie'>('browse');
 const navigate=useNavigate();
 const results=useMemo(()=>{
  const q=query.trim().toLowerCase();
  return menu.filter(item=>{
   const restaurant=restaurants.find(r=>r.id===item.restaurantId);
   return !q||[item.name,item.description,item.category,restaurant?.name,restaurant?.cuisine].some(v=>v?.toLowerCase().includes(q));
  });
 },[query]);
 const add=async(item:MenuItem)=>{
  setBusy(item.id);setError('');
  try{
   const current=cart??await api.cart.get();
   setCart(await api.cart.setQty(item.id,(current.items.find(line=>line.item.id===item.id)?.qty??0)+1));
  }catch(e){setError((e as Error).message)}finally{setBusy('')}
 };
 const count=cart?.items.reduce((sum,line)=>sum+line.qty,0)??0;
 const card=(item:MenuItem)=>{
  const restaurant=restaurants.find(r=>r.id===item.restaurantId);
  const qty=cart?.items.find(line=>line.item.id===item.id)?.qty??0;
  const blocked=!restaurant?.open?'Restaurant is closed.':!item.available?'Currently unavailable.':prefs.peanutAllergy&&item.blockedReason?item.blockedReason:cart?.restaurant&&cart.restaurant.id!==item.restaurantId?`Your cart has items from ${cart.restaurant.name}.`:'';
  const glyph=item.id==='i1'?'🥣':item.id==='i2'?'🫓':item.id==='i3'?'🥞':item.id==='i4'?'🍲':item.id==='i5'?'🍜':item.id==='i6'?'🍗':item.id==='i7'?'🍮':item.id==='i8'?'🥭':item.id==='i9'?'🍛':item.id==='i10'?'☕':item.id==='i11'?'🍨':'🌯';
  return <article className="food-card flex min-h-0 flex-col overflow-hidden" key={item.id}>
   <div className="food-art" role="img" aria-label={`${item.name} illustration`}><span aria-hidden="true">{glyph}</span><Utensils size={18} aria-hidden="true"/></div>
   <div className="flex flex-1 flex-col p-2.5">
    <div className="flex items-start justify-between gap-2"><h3 className="text-sm font-bold leading-tight">{item.name}</h3><span className="shrink-0 text-sm font-extrabold">{inr(item.price)}</span></div>
    <p className="mt-1 text-xs text-stone-500">{restaurant?.name} · {restaurant?.eta} min</p>
    <p className="mt-1 line-clamp-1 text-xs text-stone-700">{item.description}</p>
    <div className="mt-1.5 flex flex-wrap gap-1 text-xs">
     <span className={item.vegetarian===true?'diet-tag':'food-type-tag'}>{item.vegetarian===true?'Veg':item.vegetarian===false?'Non-veg':'Diet info unavailable'}</span>
     <span className="food-type-tag">{item.category}</span>
    </div>
    <p className="mt-1.5 text-xs text-stone-600">{peanutNote(item.allergens)}</p>
    {blocked&&<p className="mt-1 text-xs font-medium text-red-700">{blocked}</p>}
    <button className="btn mt-2 flex w-full items-center justify-center gap-1 py-1.5 text-sm" disabled={!!blocked||!!busy} onClick={()=>add(item)} aria-label={`Add ${item.name} to cart`}>
     <Plus size={15}/>{busy===item.id?'Adding…':qty?`Add another · ${qty}`:'Add'}
    </button>
   </div>
  </article>;
 };
 return <div className="flex h-full min-h-0 flex-col">
  <div className="grid min-h-0 flex-1 md:grid-cols-[minmax(0,2fr)_minmax(280px,0.82fr)]">
   <section className={`${tab==='genie'?'hidden':'flex'} min-h-0 flex-col md:flex`} aria-label="Explore food">
    <div className="border-b border-stone-200 bg-white/90 px-4 py-3 md:px-6">
     <p className="mb-1 flex items-center gap-1 text-xs font-semibold text-orange-800"><MapPin size={14}/> Bengaluru · Delivery to Home</p>
     <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h1 className="text-xl font-extrabold md:text-2xl">What are you craving?</h1><p className="text-xs text-stone-500">Browse the menu, or ask Genie to find something for you.</p></div>
      <label className="relative w-full sm:w-64"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-500" size={16}/><input className="input !py-2 pl-9 text-sm" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search the menu" aria-label="Search the menu"/></label>
     </div>
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 md:px-6">
     {error&&<p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
     {query.trim()?(results.length?<section><h2 className="mb-2 text-sm font-bold">Search results <span className="font-normal text-stone-500">({results.length})</span></h2><div className="food-grid">{results.map(card)}</div></section>:<div className="card text-sm">No menu items match “{query}”. Try a dish, category, or restaurant name.</div>)
      :sections.map(section=>{
       const items=menu.filter(section.matches);
       if(!items.length)return null;
       return <section className="menu-section" key={section.title}><div className="mb-2 flex items-end justify-between"><div><h2 className="text-base font-extrabold">{section.title}</h2><p className="text-xs text-stone-500">{section.description}</p></div><span className="text-xs text-stone-500">{items.length} items</span></div><div className="food-grid">{items.map(card)}</div></section>;
      })}
    </div>
   </section>
   <aside className={`${tab==='browse'?'hidden':'flex'} min-h-0 flex-col border-l border-stone-200 bg-white md:flex`} aria-label="Genie assistant">
    <div className="border-b border-stone-200 px-4 py-3"><h2 className="font-extrabold">Genie <span className="font-normal text-stone-500">· Your food assistant</span></h2><p className="text-xs text-stone-500">Demo assistant · scripted menu help</p></div>
    <div className="min-h-0 flex-1"><Chat setCart={setCart} prefs={prefs} setPrefs={setPrefs}/></div>
   </aside>
  </div>
  <nav className="mobile-tabs md:hidden" aria-label="Explore tabs">
   <button aria-pressed={tab==='browse'} onClick={()=>setTab('browse')}><Utensils size={17}/>Browse</button>
   <button aria-pressed={tab==='genie'} onClick={()=>setTab('genie')}><Leaf size={17}/>Genie</button>
   <button onClick={()=>navigate('/checkout')}><ShoppingBag size={17}/>Cart{count>0&&<span className="tab-count">{count}</span>}</button>
  </nav>
 </div>;
}
