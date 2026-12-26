import {useState} from 'react';
import {Check,MapPin,Utensils} from 'lucide-react';
import type {Dispatch,SetStateAction} from 'react';
import type {DeliveryAddress,Prefs} from '../types';

type Props={address:DeliveryAddress;setAddress:Dispatch<SetStateAction<DeliveryAddress>>;prefs:Prefs;setPrefs:Dispatch<SetStateAction<Prefs>>};
const fields:(keyof DeliveryAddress)[]=['line1','line2','city','state','postalCode'];
const labels:Record<keyof DeliveryAddress,string>={label:'Address label',line1:'Flat / house and street',line2:'Area / landmark',city:'City',state:'State',postalCode:'PIN code'};
export function ProfilePage({address,setAddress,prefs,setPrefs}:Props){
 const[saved,setSaved]=useState(false);
 const[draftAddress,setDraftAddress]=useState(address),[draftPrefs,setDraftPrefs]=useState(prefs);
 const updateAddress=(key:keyof DeliveryAddress,value:string)=>setDraftAddress(current=>({...current,[key]:value}));
 return <div className="mx-auto h-full max-w-5xl space-y-4 overflow-y-auto p-4 md:p-8">
  <div><p className="text-sm font-semibold text-orange-800">YOUR ACCOUNT</p><h1 className="text-2xl font-extrabold md:text-3xl">Profile & preferences</h1><p className="mt-1 text-stone-600">Manage food preferences and the delivery address used for orders.</p></div>
  {saved&&<p role="status" className="flex items-center gap-2 rounded-xl bg-green-50 p-3 text-green-900"><Check size={17}/>Your demo profile settings were saved for this session.</p>}
  <section className="card">
   <h2 className="mb-4 flex items-center gap-2 text-lg font-bold"><MapPin size={19}/>Saved address</h2>
   <label className="form-field mb-3">{labels.label}<input className="input" value={draftAddress.label} onChange={e=>updateAddress('label',e.target.value)}/></label>
   <div className="grid gap-3 md:grid-cols-2">
    {fields.map(key=><label className="form-field" key={key}>{labels[key]}<input className="input" value={draftAddress[key]} onChange={e=>updateAddress(key,e.target.value)} required={key!=='line2'}/></label>)}
   </div>
  </section>
  <section className="card">
   <h2 className="mb-1 flex items-center gap-2 text-lg font-bold"><Utensils size={19}/>Food preferences</h2>
   <p className="mb-4 text-sm text-stone-600">Diet and allergy restrictions are tracked separately.</p>
   <div className="grid gap-3 md:grid-cols-3">
    <label className="form-field">Diet preference<select className="input" value={draftPrefs.vegetarian?'Vegetarian':'No preference'} onChange={e=>setDraftPrefs({...draftPrefs,vegetarian:e.target.value==='Vegetarian'})}><option>Vegetarian</option><option>No preference</option></select></label>
    <label className="form-field">Spice preference<select className="input" value={draftPrefs.spiceLevel??'Medium'} onChange={e=>setDraftPrefs({...draftPrefs,spiceLevel:e.target.value as Prefs['spiceLevel']})}><option>Mild</option><option>Medium</option><option>Hot</option></select></label>
    <label className="flex items-center gap-2 self-end rounded-xl border border-stone-200 p-3"><input type="checkbox" checked={draftPrefs.peanutAllergy} onChange={e=>setDraftPrefs({...draftPrefs,peanutAllergy:e.target.checked})}/>Peanut allergy</label>
   </div>
   <p className="mt-3 text-xs text-stone-600">Allergen details may be incomplete. Never treat missing information as allergen-free.</p>
   <p className="mt-2 text-xs text-stone-500">Reservation contact details are requested only when you book a table.</p>
  </section>
  <button className="btn" onClick={()=>{setAddress(draftAddress);setPrefs(draftPrefs);setSaved(true)}}>Save changes</button>
 </div>;
}
