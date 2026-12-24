import {useMemo,useState} from 'react';
import {CalendarDays,Clock3,MapPin,Users,Wifi} from 'lucide-react';
import type {Reservation} from '../types';

type Place={id:string;name:string;area:string;cuisine:string;description:string;dietary:string;times:string[]};
const places:Place[]=[
 {id:'green',name:'The Green Courtyard',area:'Indiranagar',cuisine:'Indian · Casual Dining',description:'A serene, plant-filled space serving modern vegetarian Indian favourites.',dietary:'Vegetarian options',times:['6:30 PM','7:00 PM','7:30 PM','8:00 PM']},
 {id:'ember',name:'Ember & Spice',area:'Koramangala',cuisine:'Indian · Contemporary',description:'Bold Indian flavours in a warm, contemporary setting.',dietary:'Indian cuisine',times:['6:30 PM','7:30 PM','8:00 PM']},
 {id:'tuscany',name:'Little Tuscany',area:'HSR Layout',cuisine:'Italian · Neighbourhood',description:'Wood-fired classics and fresh pasta in a cosy dining room.',dietary:'Vegetarian options',times:['7:00 PM','7:30 PM','8:00 PM']}
];
const suggestedDate=()=>{const d=new Date();d.setDate(d.getDate()+5);return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
type Props={reservations:Reservation[];setReservations:(items:Reservation[])=>void};
export function ReservationsPage({reservations,setReservations}:Props){
 const[query,setQuery]=useState(''),[draft,setDraft]=useState(''),[date,setDate]=useState(suggestedDate),[guests,setGuests]=useState(2),[selected,setSelected]=useState<Place|null>(null),[time,setTime]=useState('7:30 PM'),[guestName,setGuestName]=useState(''),[email,setEmail]=useState(''),[phone,setPhone]=useState(''),[seating,setSeating]=useState('No preference'),[occasion,setOccasion]=useState('None'),[dietaryNotes,setDietaryNotes]=useState(''),[request,setRequest]=useState(''),[confirmed,setConfirmed]=useState<Reservation|null>(null),[step,setStep]=useState<'browse'|'reserve'|'review'|'done'|'list'>('browse'),[tab,setTab]=useState<'Upcoming'|'Past'>('Upcoming'),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const results=useMemo(()=>places.filter(p=>`${p.name} ${p.area} ${p.cuisine}`.toLowerCase().includes(query.toLowerCase())),[query]);
 const displayed=reservations.filter(r=>tab==='Upcoming'?r.status==='Confirmed':r.status!=='Confirmed');
 const emailInvalid=email!==''&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),phoneValid=/^\+?[0-9\s()-]{7,20}$/.test(phone.trim());
 const reserve=(place:Place)=>{setSelected(place);setTime(place.times[0]);setStep('reserve');setError('')};
 const confirm=async()=>{
  if(!selected)return;
  setBusy(true);setError('');
  try{
   await new Promise(resolve=>setTimeout(resolve,450));
   const next:Reservation={id:`TG-R${Date.now().toString().slice(-5)}`,restaurant:selected.name,area:selected.area,tableNumber:`D-${String(12+reservations.length).padStart(2,'0')}`,date,time,guests,name:guestName.trim(),email:email.trim(),phone:phone.trim(),seatingPreference:seating,occasion,specialRequests:[dietaryNotes&&`Dietary needs: ${dietaryNotes}`,request].filter(Boolean).join(' · '),createdAt:Date.now(),status:'Confirmed'};
   setConfirmed(next);setReservations([next,...reservations]);setStep('done');
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 };
 return <div className="h-full overflow-y-auto p-4 md:p-6">
  <div className="mx-auto max-w-6xl">
   <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
    <div><p className="text-sm font-semibold text-orange-800">DEMO RESERVATIONS · NO REAL TABLE BOOKED</p><h1 className="text-2xl font-extrabold md:text-3xl">{step==='list'?'My reservations':step==='reserve'?'Reserve your table':step==='review'?'Review reservation':step==='done'?'Reservation details':'A table for every occasion.'}</h1>
     <p className="mt-1 text-sm text-stone-600">{step==='browse'?'Discover great restaurants and request a table with help from Genie.':'Choose your details, then review before confirming.'}</p>
    </div>
    <div className="flex gap-2"><button className="btn alt" onClick={()=>{setStep('browse');setSelected(null)}}>Find a table</button><button className="btn alt" onClick={()=>setStep('list')}>My reservations ({reservations.length})</button></div>
   </div>
   {step==='browse'&&<div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
    <section>
     <div className="card mb-4 grid gap-3 sm:grid-cols-[1fr_150px_130px_130px_auto]">
      <label className="form-field">Restaurant or area<input className="input" placeholder="Search restaurants or neighbourhood" value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')setQuery(draft.trim())}}/></label>
      <label className="form-field">Date<input className="input" type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
      <label className="form-field">Time<select className="input" value={time} onChange={e=>setTime(e.target.value)}>{places[0].times.map(t=><option key={t}>{t}</option>)}</select></label>
      <label className="form-field">Guests<select className="input" value={guests} onChange={e=>setGuests(Number(e.target.value))}>{[1,2,3,4,5,6].map(n=><option key={n} value={n}>{n} {n===1?'guest':'guests'}</option>)}</select></label>
      <button className="btn self-end" onClick={()=>{setQuery(draft.trim());setError('')}}>Search</button>
     </div>
     <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {results.map(place=><article className="card flex flex-col" key={place.id}>
       <div className="restaurant-art" aria-hidden="true"><span>🍽️</span><span className="text-sm">{place.area}</span></div>
       <h2 className="mt-3 font-extrabold">{place.name}</h2><p className="text-sm text-stone-600">{place.cuisine} · {place.area}</p>
       <p className="my-2 flex-1 text-sm">{place.description}</p>
       <div className="mb-3 flex flex-wrap gap-2 text-xs"><span className="diet-tag">{place.dietary}</span><span className="text-stone-500">Demo listing</span></div>
       <button className="btn alt w-full" onClick={()=>reserve(place)}>View available times</button>
      </article>)}
      {!results.length&&<p className="card">No restaurants match that search.</p>}
     </div>
    </section>
    <aside className="card h-fit"><h2 className="font-bold">Genie <span className="font-normal text-stone-500">· Your dining assistant</span></h2>
     <p className="mt-3 rounded-xl bg-stone-100 p-3 text-sm">Find a spot for dinner, a special occasion, or a relaxed meal out.</p>
     <p className="mt-2 rounded-xl bg-orange-50 p-3 text-sm">These sample listings cannot make real bookings. Confirm details directly with the restaurant.</p>
     <label className="form-field mt-3">Ask Genie<input className="input" placeholder="Try “a table for two”"/></label>
    </aside>
   </div>}
   {step==='reserve'&&selected&&<div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
    <section className="card">
     <div className="restaurant-art large" aria-hidden="true"><span>🍽️</span></div>
     <h2 className="mt-4 text-xl font-extrabold">{selected.name}</h2><p className="flex items-center gap-1 text-sm text-stone-600"><MapPin size={15}/>{selected.area}, Bengaluru · {selected.cuisine}</p>
     <p className="my-3">{selected.description}</p>
     <div className="flex flex-wrap gap-3 border-t border-stone-200 pt-3 text-sm text-stone-600"><span className="diet-tag">{selected.dietary}</span><span className="flex items-center gap-1"><Wifi size={15}/>Wi-Fi</span><span>Family friendly</span><span>Outdoor seating</span></div>
    </section>
    <section className="card">
     <h2 className="mb-4 text-lg font-extrabold">Choose date, time and party size</h2>
     <div className="grid gap-3 sm:grid-cols-2">
      <label className="form-field"><span className="flex items-center gap-1"><CalendarDays size={15}/>Date</span><input className="input" type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
      <label className="form-field"><span className="flex items-center gap-1"><Users size={15}/>Guests</span><select className="input" value={guests} onChange={e=>setGuests(Number(e.target.value))}>{[1,2,3,4,5,6].map(n=><option key={n} value={n}>{n} guests</option>)}</select></label>
     </div>
     <p className="mb-2 mt-4 flex items-center gap-1 text-sm font-bold"><Clock3 size={15}/>Available times</p>
     <div className="flex flex-wrap gap-2">{selected.times.map(t=><button key={t} className={`filter-chip ${time===t?'selected':''}`} aria-pressed={time===t} onClick={()=>setTime(t)}>{t}</button>)}</div>
     <h3 className="mb-2 mt-5 font-bold">Reservation contact</h3>
     <div className="grid gap-3 sm:grid-cols-2">
      <label className="form-field">Your name<input className="input" autoComplete="name" value={guestName} onChange={e=>setGuestName(e.target.value)} placeholder="Name for the booking" required/></label>
      <label className="form-field">Phone number<input className="input" type="tel" autoComplete="tel" minLength={7} value={phone} onChange={e=>setPhone(e.target.value)} placeholder="Contact number" required/></label>
      <label className="form-field sm:col-span-2">Email (optional)<input className="input" type="email" autoComplete="email" aria-invalid={emailInvalid} value={email} onChange={e=>setEmail(e.target.value)} placeholder="Booking confirmation email"/>{emailInvalid&&<span className="text-xs font-normal text-red-700">Enter a valid email address or leave this blank.</span>}</label>
     </div>
     <h3 className="mb-2 mt-5 font-bold">Seating and occasion</h3>
     <div className="grid gap-3 sm:grid-cols-2">
      <label className="form-field">Seating preference<select className="input" value={seating} onChange={e=>setSeating(e.target.value)}><option>No preference</option><option>Indoor</option><option>Outdoor</option><option>Window seat</option><option>Quiet area</option></select></label>
      <label className="form-field">Occasion<select className="input" value={occasion} onChange={e=>setOccasion(e.target.value)}><option>None</option><option>Birthday</option><option>Anniversary</option><option>Business meal</option><option>Other celebration</option></select></label>
     </div>
     <label className="form-field mt-3">Dietary needs (optional)<input className="input" value={dietaryNotes} onChange={e=>setDietaryNotes(e.target.value)} placeholder="Tell the restaurant about dietary needs"/></label>
     <label className="form-field mt-3">Special requests (optional)<textarea className="input min-h-20" value={request} onChange={e=>setRequest(e.target.value)} placeholder="Accessibility needs or other requests"/></label>
     <p className="my-3 text-xs text-stone-600">Seating and special requests are subject to restaurant approval. Demo booking only—no reservation will be sent.</p>
     {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
     <div className="mt-4 flex gap-2"><button className="btn alt flex-1" onClick={()=>setStep('browse')}>Back</button><button className="btn flex-1" disabled={!guestName.trim()||!phoneValid||emailInvalid} onClick={()=>setStep('review')}>Review reservation</button></div>
    </section>
   </div>}
   {step==='review'&&selected&&<section className="card mx-auto max-w-2xl">
    <h2 className="text-xl font-extrabold">Confirm reservation details</h2><p className="my-3 text-sm text-orange-800">Demo reservation — no real table will be booked.</p>
    <dl className="divide-y divide-stone-200">{[['Restaurant',selected.name],['Location',selected.area+', Bengaluru'],['Date',date],['Time',time],['Party size',`${guests} guests`],['Guest',guestName],['Phone',phone],['Email',email||'Not provided'],['Seating',seating],['Occasion',occasion],['Dietary needs',dietaryNotes||'None'],['Special requests',request||'None']].map(([label,value])=><div className="flex justify-between gap-4 py-3" key={label}><dt className="text-stone-600">{label}</dt><dd className="text-right font-semibold">{value}</dd></div>)}</dl>
    {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
    <div className="mt-4 flex gap-2"><button className="btn alt flex-1" disabled={busy} onClick={()=>setStep('reserve')}>Go back</button><button className="btn flex-1" disabled={busy} onClick={confirm}>{busy?'Saving demo booking…':'Confirm reservation'}</button></div>
   </section>}
   {step==='done'&&confirmed&&<section className="card mx-auto max-w-2xl"><p className="text-sm font-bold text-green-800">DEMO BOOKING CONFIRMED</p><h2 className="mt-1 text-xl font-extrabold">{confirmed.restaurant}</h2><p>{confirmed.date} · {confirmed.time} · {confirmed.guests} guests</p><p className="my-2 rounded-lg bg-orange-50 p-3 font-semibold">Sample table assignment: {confirmed.tableNumber}<span className="block text-xs font-normal">Demo only. A real restaurant assigns table numbers.</span></p><dl className="grid gap-2 py-2 text-sm sm:grid-cols-2"><div><dt className="text-stone-500">Guest</dt><dd className="font-semibold">{confirmed.name}</dd></div><div><dt className="text-stone-500">Phone</dt><dd className="font-semibold">{confirmed.phone}</dd></div><div><dt className="text-stone-500">Email</dt><dd className="font-semibold">{confirmed.email||'Not provided'}</dd></div><div><dt className="text-stone-500">Seating</dt><dd className="font-semibold">{confirmed.seatingPreference}</dd></div><div><dt className="text-stone-500">Occasion</dt><dd className="font-semibold">{confirmed.occasion}</dd></div><div><dt className="text-stone-500">Requests</dt><dd className="font-semibold">{confirmed.specialRequests||'None'}</dd></div></dl><p className="text-xs text-stone-500">Booking ID: {confirmed.id}</p><p className="my-3 text-sm">No real reservation was sent. Please contact the restaurant to confirm availability.</p><div className="flex gap-2"><button className="btn" onClick={()=>setStep('list')}>View my reservations</button><button className="btn alt" onClick={()=>{setStep('browse');setSelected(null)}}>Find another table</button></div></section>}
   {step==='list'&&<section><div className="mb-4 flex gap-2">{(['Upcoming','Past'] as const).map(item=><button className={`filter-chip ${tab===item?'selected':''}`} aria-pressed={tab===item} onClick={()=>setTab(item)} key={item}>{item}</button>)}</div>
    {displayed.length===0?<div className="card">No {tab.toLowerCase()} reservations. Browse restaurants to plan a table.</div>:<div className="grid gap-3 md:grid-cols-2">{displayed.map(r=><article className="card" key={r.id}><p className="text-xs font-bold text-green-800">DEMO CONFIRMED</p><h2 className="mt-1 font-extrabold">{r.restaurant}</h2><p className="text-sm text-stone-600">{r.area}, Bengaluru</p><div className="mt-3 flex flex-wrap gap-3 text-sm"><span>{r.date}</span><span>{r.time}</span><span>{r.guests} guests</span><span>Table {r.tableNumber}</span></div><p className="mt-2 text-xs text-stone-600">{r.name} · {r.phone}</p><p className="mt-2 text-xs text-stone-500">Booking ID: {r.id} · No real table booked</p></article>)}</div>}
   </section>}
  </div>
 </div>;
}
