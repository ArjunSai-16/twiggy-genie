import {useEffect,useMemo,useRef,useState} from 'react';
import {Link,useLocation,useNavigate} from 'react-router-dom';
import {ArrowLeft,ArrowRight,Check,Clock3,Leaf,LogOut,MapPin,MessageCircle,Minus,Plus,Search,ShoppingBag,Star,Utensils} from 'lucide-react';
import {commerceApi,storedToken} from '../adapters/commerce';
import type {Cart,ChatEvent,Diet,Dish,Order,Preview,Profile} from '../adapters/commerce';

const cities=['Bengaluru','Mumbai','Delhi','Hyderabad','Chennai','Pune'];
const formatRupees=(value:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(value);
const dessertWords=['dessert','sweet','cake','ice cream','gulab','rasgulla','halwa','payasam','kheer','brownie'];
const drinkWords=['drink','juice','lassi','soda','tea','coffee','shake','water'];
function categoryOf(item:Dish):'Desserts'|'Drinks'|'Meals'{
 const name=item.name.toLowerCase();
 if(dessertWords.some(word=>name.includes(word)))return 'Desserts';
 if(drinkWords.some(word=>name.includes(word)))return 'Drinks';
 return 'Meals';
}
function dietLabel(diet:Diet){return diet==='nonveg'?'Non-vegetarian':diet==='eggetarian'?'Eggetarian':diet==='jain'?'Jain vegetarian':'Vegetarian'}

export function DeliveryApp(){
 const location=useLocation(),navigate=useNavigate();
 const[profile,setProfile]=useState<Profile|null>(null),[cart,setCart]=useState<Cart|null>(null);
 const[conversationId,setConversationId]=useState(getConversation);
 const[loading,setLoading]=useState(Boolean(storedToken())),[error,setError]=useState('');
 const[authBusy,setAuthBusy]=useState(false);
 useEffect(()=>{
  if(!storedToken()){setLoading(false);return}
  Promise.all([commerceApi.me(),commerceApi.cart()])
   .then(([user,currentCart])=>{setProfile(user);setCart(currentCart)})
   .catch(()=>{localStorage.removeItem('twiggy.auth.token');setProfile(null)})
   .finally(()=>setLoading(false));
 },[]);
 const refreshCart=async()=>{const next=await commerceApi.cart();setCart(next);return next};
 const updateConversation=(value:string)=>{sessionStorage.setItem('twiggy.genie.conversation',value);setConversationId(value)};
 const afterAuth=async(user:Profile)=>{setProfile(user);setCart(await commerceApi.cart());setError('');navigate('/')};
 const logout=async()=>{try{await commerceApi.logout()}catch(e){setError((e as Error).message)}finally{setProfile(null);setCart(null);navigate('/')}};
 if(loading)return <div className="grid h-dvh place-items-center text-sm text-stone-600">Loading your Twiggy account…</div>;
 if(!profile)return <AuthScreen busy={authBusy} error={error} onBusy={setAuthBusy} onError={setError} onComplete={afterAuth}/>;

 const count=cart?.items.reduce((total,line)=>total+line.quantity,0)??0;
 const page=location.pathname==='/cart'?'cart':location.pathname==='/genie'?'genie':location.pathname==='/orders'||location.pathname.startsWith('/orders/')?'orders':location.pathname==='/profile'?'profile':'explore';
 return <div className="flex h-dvh flex-col">
  <header className="app-header">
   <Link to="/" className="brand"><span className="brand-mark"><Leaf size={18} fill="currentColor"/></span>Twiggy Genie</Link>
   <span className="location-link"><MapPin size={15}/>{profile.city}</span>
   <nav className="main-nav" aria-label="Main navigation">
    <NavItem href="/" current={page==='explore'}>Explore</NavItem>
    <NavItem href="/genie" current={page==='genie'}>Genie</NavItem>
    <NavItem href="/orders" current={page==='orders'}>My orders</NavItem>
   </nav>
   <Link to="/cart" className="cart-link" aria-label={`Open cart, ${count} items`}>
    <ShoppingBag size={17}/><span>Cart</span>{count>0&&<b>{count}</b>}
   </Link>
   <details className="profile-menu"><summary aria-label="Account menu"><span className="avatar">{profile.name.slice(0,1).toUpperCase()}</span><span className="hidden sm:inline">{profile.name}</span><span aria-hidden="true">⌄</span></summary>
    <div className="profile-dropdown"><Link to="/profile">Profile & preferences</Link><button onClick={logout}><LogOut size={15}/>Log out</button></div>
   </details>
  </header>
  {error&&<div role="alert" className="border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">{error}<button className="ml-3 underline" onClick={()=>setError('')}>Dismiss</button></div>}
  <main className="min-h-0 flex-1">
   {page==='explore'&&<ExploreScreen profile={profile} cart={cart} setCart={setCart} onError={setError}/>}
   {page==='genie'&&<GenieScreen cart={cart} setCart={setCart} conversationId={conversationId} setConversation={updateConversation} onError={setError}/>}
   {page==='cart'&&<CartScreen profile={profile} cart={cart} setCart={setCart} refreshCart={refreshCart} onError={setError}/>}
   {page==='orders'&&<OrdersScreen onError={setError}/>}
   {page==='profile'&&<ProfileScreen profile={profile} setProfile={setProfile} onError={setError}/>}
  </main>
  <nav className="mobile-tabs md:hidden" aria-label="Main navigation">
   <Link to="/" aria-current={page==='explore'?'page':undefined}><Utensils size={17}/>Explore</Link>
   <Link to="/genie" aria-current={page==='genie'?'page':undefined}><MessageCircle size={17}/>Genie</Link>
   <Link to="/cart" aria-current={page==='cart'?'page':undefined}><ShoppingBag size={17}/>Cart{count>0&&<span className="tab-count">{count}</span>}</Link>
  </nav>
 </div>;
}

function NavItem({href,current,children}:{href:string;current:boolean;children:string}){
 return <Link to={href} className={current?'nav-link active':'nav-link'}>{children}</Link>;
}

function AuthScreen({busy,error,onBusy,onError,onComplete}:{busy:boolean;error:string;onBusy:(value:boolean)=>void;onError:(value:string)=>void;onComplete:(profile:Profile)=>Promise<void>}){
 const[signup,setSignup]=useState(false),[name,setName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState('');
 const[diet,setDiet]=useState<Diet>('veg'),[allergens,setAllergens]=useState(''),[city,setCity]=useState(cities[0]),[budget,setBudget]=useState(500);
 const submit=async(event:React.FormEvent)=>{event.preventDefault();onBusy(true);onError('');
  try{const user=signup?await commerceApi.signup({name,email,password,diet,allergens:allergens.split(',').map(item=>item.trim()).filter(Boolean),city,budget}):await commerceApi.login(email,password);await onComplete(user)}
  catch(reason){onError((reason as Error).message)}finally{onBusy(false)}
 };
 return <main className="login-page">
  <section className="login-hero"><div className="flex items-center gap-2 font-extrabold"><span className="brand-mark"><Leaf size={19} fill="currentColor"/></span>Twiggy Genie</div>
   <div className="hero-copy"><h1>Good food.<br/><em>Delivered your way.</em></h1><p>Find meals from local restaurants, build your cart, and let Genie help with the order.</p><div className="hero-food" aria-hidden="true"><span>🍛</span><span>🥘</span><span>🫓</span></div></div>
   <p className="text-sm text-white/75">Six cities · Real menu dataset · No online payment</p>
  </section>
  <section className="login-form-wrap"><div className="login-card">
   <div className="mb-5"><h2 className="text-2xl font-extrabold">{signup?'Create your account':'Welcome back'}</h2><p className="mt-1 text-sm text-stone-600">Save delivery preferences so Genie can make safer suggestions.</p></div>
   <form className="space-y-3" onSubmit={submit}>
    {signup&&<label className="form-field">Your name<input className="input" value={name} onChange={event=>setName(event.target.value)} required autoComplete="name"/></label>}
    <label className="form-field">Email<input className="input" type="email" value={email} onChange={event=>setEmail(event.target.value)} required autoComplete="email"/></label>
    <label className="form-field">Password<input className="input" type="password" value={password} onChange={event=>setPassword(event.target.value)} minLength={8} required autoComplete={signup?'new-password':'current-password'}/></label>
    {signup&&<>
     <div className="grid gap-3 sm:grid-cols-2">
      <label className="form-field">Diet<select className="input" value={diet} onChange={event=>setDiet(event.target.value as Diet)}><option value="veg">Vegetarian</option><option value="nonveg">Non-vegetarian</option><option value="jain">Jain</option><option value="eggetarian">Eggetarian</option></select></label>
      <label className="form-field">Delivery city<select className="input" value={city} onChange={event=>setCity(event.target.value)}>{cities.map(item=><option key={item}>{item}</option>)}</select></label>
     </div>
     <label className="form-field">Allergens, comma-separated<input className="input" value={allergens} onChange={event=>setAllergens(event.target.value)} placeholder="e.g. peanut, dairy"/></label>
     <label className="form-field">Usual order budget (₹)<input className="input" type="number" min={0} value={budget} onChange={event=>setBudget(Number(event.target.value))}/></label>
    </>}
    {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
    <button className="btn w-full" disabled={busy}>{busy?'Please wait…':signup?'Create account':'Sign in'}</button>
   </form>
   <button className="mt-4 w-full text-sm font-semibold text-orange-900 underline" onClick={()=>{setSignup(!signup);onError('')}}>{signup?'Already registered? Sign in':'New to Twiggy? Create an account'}</button>
  </div></section>
 </main>;
}

function ExploreScreen({profile,cart,setCart,onError}:{profile:Profile;cart:Cart|null;setCart:(cart:Cart)=>void;onError:(error:string)=>void}){
 const[query,setQuery]=useState(''),[category,setCategory]=useState('All'),[items,setItems]=useState<Dish[]>([]),[loading,setLoading]=useState(true);
 useEffect(()=>{let active=true;setLoading(true);const timer=window.setTimeout(()=>commerceApi.catalog(query.trim()).then(result=>{if(active)setItems(result)}).catch(reason=>{if(active)onError((reason as Error).message)}).finally(()=>{if(active)setLoading(false)}),query?180:0);return()=>{active=false;window.clearTimeout(timer)}},[query,onError]);
 const shown=useMemo(()=>items.filter(item=>{
  if(category==='Vegetarian')return item.veg_type==='veg';
  if(category==='Non-vegetarian')return item.veg_type==='nonveg';
  if(category==='Desserts')return categoryOf(item)==='Desserts';
  if(category==='Drinks')return categoryOf(item)==='Drinks';
  return true;
 }).slice(0,60),[items,category]);
 const add=async(item:Dish)=>{onError('');try{setCart(await commerceApi.add(item.id))}catch(reason){onError((reason as Error).message)}};
 return <div className="grid h-full min-h-0 lg:grid-cols-[minmax(0,1fr)_300px]">
  <section className="flex min-h-0 flex-col" aria-label="Food delivery menu">
   <div className="border-b border-stone-200 bg-white/90 px-4 py-4 md:px-7">
    <p className="mb-1 flex items-center gap-1 text-xs font-semibold text-orange-800"><MapPin size={14}/>Delivering in {profile.city}</p>
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-extrabold md:text-3xl">What are you craving?</h1><p className="mt-1 text-sm text-stone-600">Choose from local menus, then review your order before it is sent.</p></div>
     <label className="relative w-full sm:w-72"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-500" size={16}/><input className="input !py-2 pl-9 text-sm" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search dishes or restaurants" aria-label="Search dishes or restaurants"/></label>
    </div>
    <div className="mt-4 flex flex-wrap gap-2">{['All','Vegetarian','Non-vegetarian','Desserts','Drinks'].map(option=><button key={option} onClick={()=>setCategory(option)} aria-pressed={category===option} className={`filter-chip ${category===option?'selected':''}`}>{option}</button>)}</div>
   </div>
   <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-7">
    <div className="mb-3 flex items-center justify-between"><h2 className="font-extrabold">{query?`Results for “${query}”`:category==='All'?'Popular near you':category}</h2><span className="text-xs text-stone-500">{items.length} menu items available</span></div>
    {loading?<p role="status" className="py-8 text-center text-sm text-stone-500">Loading local menus…</p>:shown.length?<div className="grid grid-cols-2 gap-3 xl:grid-cols-3">{shown.map(item=><DishCard key={item.id} item={item} onAdd={add}/>)}</div>:<div className="card text-sm">No matching items in {profile.city}. Try a different dish or category.</div>}
    {shown.length===60&&<p className="mt-4 text-center text-xs text-stone-500">Showing the first 60 results. Search by dish or restaurant to narrow the menu.</p>}
   </div>
  </section>
  <aside className="hidden min-h-0 flex-col border-l border-stone-200 bg-white p-5 lg:flex">
   <div className="flex items-center gap-2"><span className="brand-mark"><Leaf size={16} fill="currentColor"/></span><div><h2 className="font-extrabold">Need a hand?</h2><p className="text-xs text-stone-500">Genie checks your saved food preferences.</p></div></div>
   <div className="my-auto space-y-3 py-6"><p className="rounded-2xl bg-orange-50 p-3 text-sm">“Find a spicy vegetarian meal under ₹300 that arrives soon.”</p><p className="text-xs text-stone-500">Your profile: {dietLabel(profile.diet)} · {profile.allergens.length?`Avoids ${profile.allergens.join(', ')}`:'No allergens listed'}</p></div>
   <Link to="/genie" className="btn flex items-center justify-center gap-2">Chat with Genie <ArrowRight size={16}/></Link>
   <Link to="/cart" className="mt-2 flex items-center justify-center gap-2 rounded-xl border border-stone-200 p-3 text-sm font-bold"><ShoppingBag size={16}/>{cart?.items.length?`View cart · ${formatRupees(cart.total)}`:'Open cart'}</Link>
  </aside>
 </div>;
}

function DishCard({item,onAdd}:{item:Dish;onAdd:(item:Dish)=>void}){
 const icon=categoryOf(item)==='Desserts'?'🍮':categoryOf(item)==='Drinks'?'🥤':item.veg_type==='nonveg'?'🍗':'🍛';
 return <article className="food-card flex min-h-0 flex-col overflow-hidden">
  <div className="food-art" aria-hidden="true"><span>{icon}</span><Utensils size={17}/></div>
  <div className="flex flex-1 flex-col p-3">
   <div className="flex items-start justify-between gap-2"><h3 className="line-clamp-2 text-sm font-bold leading-tight">{item.name}</h3><span className="shrink-0 text-sm font-extrabold">{formatRupees(item.price)}</span></div>
   <p className="mt-1 truncate text-xs text-stone-500">{item.restaurant_name} · {item.restaurant_cuisine}</p>
   <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
    <span className={item.veg_type==='veg'?'diet-tag':'food-type-tag'}>{item.veg_type==='egg'?'Contains egg':item.veg_type==='veg'?'Veg':'Non-veg'}</span>
    {item.jain_friendly&&<span className="food-type-tag">Jain-friendly</span>}
   </div>
   <p className="mt-2 flex items-center gap-1 text-xs text-stone-600"><Clock3 size={13}/>{item.eta_minutes} min <span className="mx-1">·</span><Star size={13} className="text-amber-600"/>{item.rating.toFixed(1)}</p>
   <p className="mt-2 line-clamp-2 text-[11px] text-stone-500">{item.allergens.length?`Allergens: ${item.allergens.join(', ')}`:'No allergens listed'}</p>
   {!item.restaurant_is_open&&<p className="mt-2 text-xs font-semibold text-red-700">Restaurant closed</p>}
   <button className="btn mt-3 flex w-full items-center justify-center gap-1.5 !py-2 text-sm" disabled={!item.restaurant_is_open} onClick={()=>onAdd(item)}><Plus size={15}/>Add</button>
  </div>
 </article>;
}

function CartScreen({profile,cart,setCart,refreshCart,onError}:{profile:Profile;cart:Cart|null;setCart:(cart:Cart)=>void;refreshCart:()=>Promise<Cart>;onError:(error:string)=>void}){
 const navigate=useNavigate(),[recommendations,setRecommendations]=useState<Dish[]>([]),[preview,setPreview]=useState<Preview|null>(null),[highValueConfirmed,setHighValueConfirmed]=useState(false),[busy,setBusy]=useState(false);
 useEffect(()=>{if(!cart?.restaurant){commerceApi.catalog().then(items=>setRecommendations(items.filter(item=>categoryOf(item)==='Desserts'||categoryOf(item)==='Drinks').slice(0,5))).catch(()=>{});return}
  commerceApi.menu(cart.restaurant.id).then(menu=>setRecommendations(menu.items.filter(item=>!cart.items.some(line=>line.dish.id===item.id)&&(categoryOf(item)==='Desserts'||categoryOf(item)==='Drinks')).slice(0,5))).catch(reason=>onError((reason as Error).message));
 },[cart?.restaurant?.id,cart?.version]);
 const update=async(id:string,quantity:number)=>{setBusy(true);setPreview(null);onError('');try{setCart(await commerceApi.setQuantity(id,quantity))}catch(reason){onError((reason as Error).message)}finally{setBusy(false)}};
 const add=async(dish: Dish)=>{setBusy(true);onError('');try{setCart(await commerceApi.add(dish.id))}catch(reason){onError((reason as Error).message)}finally{setBusy(false)}};
 const review=async()=>{setBusy(true);onError('');try{const result=await commerceApi.preview(profile.address||undefined);setPreview(result);setHighValueConfirmed(false)}catch(reason){onError((reason as Error).message)}finally{setBusy(false)}};
 const place=async()=>{if(!preview)return;setBusy(true);onError('');try{const order=await commerceApi.place(preview.confirmation_id,preview.requires_budget_confirmation&&highValueConfirmed);await refreshCart();navigate(`/orders/${order.id}`)}catch(reason){onError((reason as Error).message);setPreview(null)}finally{setBusy(false)}};
 return <div className="h-full overflow-y-auto p-4 md:p-8"><div className="mx-auto max-w-6xl">
  <button onClick={()=>navigate('/')} className="mb-3 flex items-center gap-1 text-sm font-semibold text-orange-900"><ArrowLeft size={15}/>Continue browsing</button>
  <p className="text-xs font-bold tracking-wide text-orange-800">ORDER SUMMARY</p><h1 className="text-2xl font-extrabold md:text-3xl">Your cart</h1>
  <p className="mb-5 mt-1 text-sm text-stone-600">Review your delivery and confirm the order. Payment is not collected here.</p>
  <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(300px,.8fr)]">
   <section className="space-y-3">
    {!cart?.items.length?<div className="card"><h2 className="font-extrabold">Your cart is empty</h2><p className="mt-1 text-sm text-stone-600">Explore menus and add a meal to get started.</p><Link className="btn mt-4 inline-flex" to="/">Browse dishes</Link></div>:<>
     <div className="card flex items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase text-stone-500">From</p><h2 className="font-extrabold">{cart.restaurant?.name}</h2><p className="text-xs text-stone-600">{cart.restaurant?.cuisine} · estimated {cart.eta_minutes} minutes</p></div><span className="rounded-full bg-green-50 px-3 py-1 text-xs font-bold text-green-800">Delivery</span></div>
     {cart.items.map(line=><article className="card !p-3 sm:!p-4" key={line.dish.id}>
      <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h3 className="font-bold">{line.dish.name}</h3><p className="text-xs text-stone-500">{formatRupees(line.dish.price)} each · {line.dish.allergens.length?`Allergens: ${line.dish.allergens.join(', ')}`:'No allergens listed'}</p></div><strong>{formatRupees(line.line_total)}</strong></div>
      <div className="mt-3 flex items-center gap-2"><button className="btn alt !p-2" disabled={busy} aria-label={`Decrease ${line.dish.name}`} onClick={()=>update(line.dish.id,line.quantity-1)}><Minus size={14}/></button><span className="min-w-6 text-center font-bold">{line.quantity}</span><button className="btn alt !p-2" disabled={busy} aria-label={`Increase ${line.dish.name}`} onClick={()=>update(line.dish.id,line.quantity+1)}><Plus size={14}/></button><button className="ml-auto text-xs font-semibold text-red-700 underline" disabled={busy} onClick={()=>update(line.dish.id,0)}>Remove</button></div>
     </article>)}
     <div className="card space-y-2"><div className="flex justify-between text-sm"><span>Item subtotal</span><span>{formatRupees(cart.subtotal)}</span></div><div className="flex justify-between border-t border-stone-200 pt-2 font-extrabold"><span>Order total</span><span>{formatRupees(cart.total)}</span></div><p className="text-xs text-stone-500">No online payment is requested. Pay the restaurant separately if needed.</p></div>
     {!preview?<button className="btn w-full" disabled={busy} onClick={review}>{busy?'Preparing preview…':'Review order'}</button>:<div className="card border-orange-200 bg-orange-50/70">
      <div className="flex items-center gap-2 font-extrabold"><Check size={17}/>Order preview ready</div><p className="mt-2 text-sm">{preview.address} · {formatRupees(preview.cart.total)}</p>
      {preview.requires_budget_confirmation&&<label className="mt-3 flex gap-2 rounded-lg border border-orange-300 bg-white p-3 text-sm"><input type="checkbox" checked={highValueConfirmed} onChange={event=>setHighValueConfirmed(event.target.checked)}/>I confirm this order above ₹2,000.</label>}
      <button className="btn mt-3 w-full" disabled={busy||(preview.requires_budget_confirmation&&!highValueConfirmed)} onClick={place}>{busy?'Placing order…':'Confirm and place order'}</button>
      <button className="mt-2 w-full rounded-xl border border-stone-300 bg-white p-2 text-sm font-semibold" disabled={busy} onClick={()=>setPreview(null)}>Edit cart</button>
     </div>}
    </>}
   </section>
   <aside className="card h-fit"><div className="mb-3 flex items-center justify-between"><div><h2 className="text-lg font-extrabold">Add more</h2><p className="text-xs text-stone-500">Desserts and drinks that go with your order</p></div><Link className="text-sm font-bold text-orange-900 underline" to="/">Browse menu</Link></div>
    {recommendations.length?<div className="space-y-2">{recommendations.map(item=><div key={item.id} className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 p-3"><div className="min-w-0"><h3 className="truncate text-sm font-bold">{item.name}</h3><p className="text-xs text-stone-500">{item.restaurant_name} · {formatRupees(item.price)}</p></div><button className="btn !px-3 !py-1.5 text-xs" disabled={busy||!item.restaurant_is_open} onClick={()=>add(item)}>Add</button></div>)}</div>:<p className="text-sm text-stone-500">No extras are available from this restaurant right now.</p>}
   </aside>
  </div>
 </div></div>;
}

function GenieScreen({cart,setCart,conversationId,setConversation,onError}:{cart:Cart|null;setCart:(cart:Cart)=>void;conversationId:string;setConversation:(value:string)=>void;onError:(error:string)=>void}){
 type Line={role:'user'|'assistant';text:string;tools:string[]};
 const[messages,setMessages]=useState<Line[]>([{role:'assistant',text:'Hi! Tell me what you feel like eating. I will check the menu against your saved diet and allergen preferences, then show a cart preview before placing anything.',tools:[]}]);
 const[input,setInput]=useState(''),[busy,setBusy]=useState(false),[preview,setPreview]=useState<Preview|null>(null);
 const abort=useRef<AbortController|null>(null),scroll=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight},[messages]);
 useEffect(()=>()=>abort.current?.abort(),[]);
 const send=async(value=input)=>{if(!value.trim()||busy)return;onError('');setPreview(null);const controller=new AbortController();abort.current=controller;setBusy(true);
  setMessages(current=>[...current,{role:'user',text:value,tools:[]},{role:'assistant',text:'',tools:[]}]);
  const assistantIndex=messages.length+1;
  try{await commerceApi.stream(value,conversationId||undefined,event=>{
   if(event.type==='meta'&&typeof event.conversation_id==='string')setConversation(event.conversation_id);
   if(event.type==='delta'&&typeof event.text==='string')setMessages(current=>current.map((line,index)=>index===assistantIndex?{...line,text:line.text+event.text}:line));
   if(event.type==='tool'&&typeof event.name==='string')setMessages(current=>current.map((line,index)=>index===assistantIndex?{...line,tools:[...line.tools,event.name as string]}:line));
   if(event.type==='cart'&&event.cart)setCart(event.cart as Cart);
   if(event.type==='preview'&&event.preview)setPreview(event.preview as Preview);
   if(event.type==='order'&&event.order){setCart({version:0,restaurant:null,items:[],subtotal:0,total:0,charges:[],eta_minutes:null,budget:0});setPreview(null)}
   if(event.type==='error')throw new Error(String(event.message||'Genie could not complete that request.'));
  },controller.signal)}
  catch(reason){if(!controller.signal.aborted){const message=(reason as Error).message;setMessages(current=>current.map((line,index)=>index===assistantIndex?{...line,text:`Genie couldn't complete that request: ${message}`}:line))}}
  finally{abort.current=null;setBusy(false);if(!controller.signal.aborted)commerceApi.cart().then(setCart).catch(()=>{})}
 };
 const suggestions=['Spicy vegetarian under ₹300','A Jain-friendly light lunch','Chicken biryani for two','A dessert under ₹150'];
 return <div className="mx-auto flex h-full max-w-4xl flex-col border-x border-stone-200 bg-white">
  <div className="border-b border-stone-200 px-4 py-3"><h1 className="flex items-center gap-2 text-lg font-extrabold"><span className="brand-mark"><Leaf size={16} fill="currentColor"/></span>Genie ordering assistant</h1><p className="text-xs text-stone-500">Diet and allergen checks run in the commerce service, not only in chat.</p></div>
  <div ref={scroll} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
   {messages.map((line,index)=><article key={`${index}-${line.role}`} className={line.role==='user'?'ml-auto max-w-[85%] rounded-2xl bg-stone-800 px-4 py-3 text-sm text-white':'max-w-[95%] space-y-2'}>
    {line.tools.length>0&&<details className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs"><summary className="cursor-pointer font-bold">Tool activity · {line.tools.length}</summary><ul className="mt-2 list-inside list-disc text-stone-600">{line.tools.map((tool,toolIndex)=><li key={`${tool}-${toolIndex}`}>{tool}</li>)}</ul></details>}
    {line.text&&<p className={line.role==='user'?'whitespace-pre-wrap':'whitespace-pre-wrap rounded-2xl bg-stone-100 px-4 py-3 text-sm text-stone-900'}>{line.text}</p>}
    {index===messages.length-1&&preview&&<div className="rounded-xl border border-orange-200 bg-orange-50 p-3 text-sm"><b>Cart preview · {formatRupees(preview.cart.total)}</b><p>{preview.cart.items.map(item=>`${item.quantity} × ${item.dish.name}`).join(', ')}</p><Link className="mt-1 inline-flex font-bold text-orange-900 underline" to="/cart">Open checkout</Link></div>}
   </article>)}
   {busy&&<p role="status" className="text-xs text-stone-500">Genie is checking safe menu options…</p>}
  </div>
  {messages.length===1&&<div className="flex flex-wrap gap-2 px-4 pb-3">{suggestions.map(suggestion=><button key={suggestion} className="filter-chip" onClick={()=>send(suggestion)}>{suggestion}</button>)}</div>}
  <form className="flex gap-2 border-t border-stone-200 p-3" onSubmit={event=>{event.preventDefault();send()}}>
   <textarea aria-label="Message Genie" className="input resize-none text-stone-900 placeholder:text-stone-500" rows={2} value={input} onChange={event=>setInput(event.target.value)} placeholder="Try: order something spicy under ₹300, no peanuts…"/>
   <button className="btn self-end" disabled={busy||!input.trim()}>{busy?'Working…':'Send'}</button>
  </form>
  {cart?.items.length?<Link to="/cart" className="border-t border-stone-100 px-4 py-2 text-center text-xs font-semibold text-orange-900">Live cart · {cart.items.reduce((sum,line)=>sum+line.quantity,0)} items · {formatRupees(cart.total)} — Review</Link>:null}
 </div>;
}

function getConversation(){return sessionStorage.getItem('twiggy.genie.conversation')||''}

function OrdersScreen({onError}:{onError:(error:string)=>void}){
 const location=useLocation(),[orders,setOrders]=useState<Order[]>([]),[loading,setLoading]=useState(true);
 const refresh=()=>commerceApi.orders().then(setOrders).catch(reason=>onError((reason as Error).message)).finally(()=>setLoading(false));
 useEffect(()=>{void refresh();const timer=window.setInterval(()=>{void refresh()},15000);return()=>window.clearInterval(timer)},[]);
 const selectedId=location.pathname.startsWith('/orders/')?decodeURIComponent(location.pathname.slice('/orders/'.length)):'';
 const selected=orders.find(order=>order.id===selectedId);
 const cancel=async(orderId:string)=>{try{await commerceApi.cancel(orderId);await refresh()}catch(reason){onError((reason as Error).message)}};
 return <div className="h-full overflow-y-auto p-4 md:p-8"><div className="mx-auto max-w-5xl">
  <p className="text-xs font-bold tracking-wide text-orange-800">YOUR DELIVERY HISTORY</p><h1 className="mb-4 text-2xl font-extrabold md:text-3xl">My orders</h1>
  {selected&&<section className="card mb-4 border-orange-200 bg-orange-50/70"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase text-orange-900">Order in progress</p><h2 className="text-lg font-extrabold">{selected.restaurant}</h2><p className="text-sm">{selected.items.map(item=>`${item.quantity} × ${item.name}`).join(', ')}</p></div><span className="rounded-full bg-white px-3 py-1 text-sm font-bold">{selected.status.replaceAll('_',' ')}</span></div><p className="mt-3 text-sm">Please wait while the restaurant prepares your order. Have a lovely {mealName(selected.created_at)}!</p><p className="text-xs text-stone-600">{selected.address} · {formatRupees(selected.total)}</p>{selected.status==='PLACED'&&<button className="mt-3 text-sm font-semibold text-red-700 underline" onClick={()=>cancel(selected.id)}>Cancel order</button>}</section>}
  {loading?<p className="text-sm text-stone-500">Loading orders…</p>:orders.length?<div className="space-y-3">{orders.map(order=><article className="card" key={order.id}><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-extrabold">{order.restaurant}</h2><p className="text-sm">{order.items.map(item=>`${item.quantity} × ${item.name}`).join(', ')}</p><p className="mt-1 text-xs text-stone-500">{new Date(order.created_at*1000).toLocaleString()} · {order.address}</p></div><div className="text-right"><span className="rounded-full bg-green-50 px-3 py-1 text-xs font-bold text-green-800">{order.status.replaceAll('_',' ')}</span><p className="mt-2 font-extrabold">{formatRupees(order.total)}</p></div></div><Link to={`/orders/${order.id}`} className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-orange-900 underline">Track order <ArrowRight size={14}/></Link></article>)}</div>:<div className="card"><p className="font-bold">No orders yet</p><p className="text-sm text-stone-600">Your order tracking will appear here after you check out.</p><Link to="/" className="btn mt-3 inline-flex">Explore menu</Link></div>}
  </div></div>;
}
function mealName(timestamp:number){const hour=new Date(timestamp*1000).getHours();return hour>=5&&hour<11?'breakfast':hour>=11&&hour<16?'lunch':hour>=16&&hour<22?'dinner':'late-night meal'}

function ProfileScreen({profile,setProfile,onError}:{profile:Profile;setProfile:(profile:Profile)=>void;onError:(error:string)=>void}){
 const[draft,setDraft]=useState(profile),[busy,setBusy]=useState(false),[saved,setSaved]=useState(false);
 const set=<K extends keyof Profile,>(key:K,value:Profile[K])=>setDraft(current=>({...current,[key]:value}));
 const save=async(event:React.FormEvent)=>{event.preventDefault();setBusy(true);setSaved(false);onError('');try{const result=await commerceApi.updateProfile({...draft,allergens:draft.allergens});setDraft(result);setProfile(result);setSaved(true)}catch(reason){onError((reason as Error).message)}finally{setBusy(false)}};
 return <div className="h-full overflow-y-auto p-4 md:p-8"><form onSubmit={save} className="mx-auto max-w-3xl space-y-4">
  <div><p className="text-xs font-bold tracking-wide text-orange-800">ACCOUNT SETTINGS</p><h1 className="text-2xl font-extrabold md:text-3xl">Profile & preferences</h1><p className="mt-1 text-sm text-stone-600">These saved constraints are enforced by the cart and order API.</p></div>
  {saved&&<p role="status" className="flex items-center gap-2 rounded-xl bg-green-50 p-3 text-sm text-green-900"><Check size={16}/>Your profile has been saved.</p>}
  <section className="card space-y-3"><h2 className="font-extrabold">Food preferences</h2><div className="grid gap-3 sm:grid-cols-2">
   <label className="form-field">Diet<select className="input" value={draft.diet} onChange={event=>set('diet',event.target.value as Diet)}><option value="veg">Vegetarian</option><option value="nonveg">Non-vegetarian</option><option value="jain">Jain</option><option value="eggetarian">Eggetarian</option></select></label>
   <label className="form-field">Home city<select className="input" value={draft.city} onChange={event=>set('city',event.target.value)}>{cities.map(city=><option key={city}>{city}</option>)}</select></label>
   <label className="form-field">Allergens (comma-separated)<input className="input" value={draft.allergens.join(', ')} onChange={event=>set('allergens',event.target.value.split(',').map(item=>item.trim()).filter(Boolean))} placeholder="peanut, dairy"/></label>
   <label className="form-field">Default order budget (₹)<input className="input" type="number" min={0} value={draft.budget} onChange={event=>set('budget',Number(event.target.value))}/></label>
  </div><p className="text-xs text-stone-500">Missing allergen details in a menu are not a guarantee that a dish is allergen-free.</p></section>
  <section className="card space-y-3"><h2 className="font-extrabold">Delivery address</h2><label className="form-field">Address or delivery instructions<textarea className="input" rows={3} value={draft.address} onChange={event=>set('address',event.target.value)} placeholder="Flat, street, area, landmark"/></label><p className="text-xs text-stone-500">Add a precise address for delivery. Your city is used for estimated travel time until coordinates are set.</p></section>
  <button className="btn" disabled={busy}>{busy?'Saving…':'Save preferences'}</button>
 </form></div>;
}
