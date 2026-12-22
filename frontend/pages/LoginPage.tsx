import {useState} from 'react';
import {Eye,EyeOff,Leaf,Mail,LockKeyhole} from 'lucide-react';
import {api} from '../adapters';
import type {User} from '../types';

export function LoginPage({onUser,notice}:{onUser:(u:User)=>void;notice:string}){
 const[email,setE]=useState(''),[pw,setP]=useState(''),[show,setS]=useState(false),[busy,setB]=useState(false),[err,setErr]=useState(notice);
 const go=async(fn:()=>Promise<User>)=>{setB(true);setErr('');try{onUser(await fn())}catch(e){setErr((e as Error).message)}finally{setB(false)}};
 return <main className="login-page">
  <section className="login-hero">
   <div className="flex items-center gap-2 font-extrabold"><span className="brand-mark"><Leaf size={19} fill="currentColor"/></span>Twiggy Genie</div>
   <div className="hero-copy"><h1>Good food.<br/><em>Less effort.</em></h1><p>Discover favourite Indian dishes and let Genie help find the perfect meal.</p>
    <div className="hero-food" aria-hidden="true"><span>🍛</span><span>🥘</span><span>🫓</span></div>
   </div>
   <p className="text-sm text-white/75">Tell Genie what you’re craving.</p>
  </section>
  <section className="login-form-wrap">
   <div className="login-card">
    <div className="mb-5"><h2 className="text-2xl font-extrabold">Sign in to Twiggy Genie</h2><p className="mt-1 text-sm text-stone-600">Order Indian food and get personalized suggestions.</p></div>
    <form className="space-y-4" onSubmit={e=>{e.preventDefault();go(()=>api.auth.login(email,pw))}}>
     <label className="form-field"><span className="flex items-center gap-2"><Mail size={15}/>Email</span><input className="input" type="email" autoComplete="email" placeholder="Enter your email" required value={email} onChange={e=>setE(e.target.value)}/></label>
     <label className="form-field"><span className="flex items-center gap-2"><LockKeyhole size={15}/>Password</span><span className="relative block"><input className="input pr-12" type={show?'text':'password'} autoComplete="current-password" placeholder="Enter your password" required minLength={8} value={pw} onChange={e=>setP(e.target.value)}/>
      <button type="button" className="password-toggle" aria-label={show?'Hide password':'Show password'} onClick={()=>setS(!show)}>{show?<EyeOff size={18}/>:<Eye size={18}/>}</button></span></label>
     {err&&<p role="alert" className="text-sm text-red-700">{err}</p>}
     <button className="btn w-full" disabled={busy}>{busy?'Signing in…':'Sign in'}</button>
    </form>
    {api.auth.demo&&<><button className="btn demo-button mt-3 w-full" disabled={busy} onClick={()=>go(api.auth.demo!)}>Try demo</button><p className="mt-3 text-center text-xs text-stone-600">Demo starts a simulated session. This is not secure production authentication.</p></>}
   </div>
  </section>
 </main>;
}
