import type {Adapter} from '.';
import type {AgentEvent,Cart,Order,Prefs,Review} from '../types';
import {menu,restaurants} from '../fixtures';
import {price,reviewValid} from '../lib';
const wait=(ms=350)=>new Promise(r=>setTimeout(r,ms));
const empty=():Cart=>({version:0,restaurant:null,items:[],price:price([],null)});
const normalize=(value:string)=>value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const quantityFrom=(text:string)=>{
 const words:Record<string,number>={one:1,two:2,three:3,four:4,five:5};
 const match=text.match(/\b(\d+|one|two|three|four|five)\b/);
 return match?(Number(match[1])||words[match[1]]||1):1;
};
function findItem(text:string){
 const normalized=normalize(text);
 const aliases:Record<string,string>={'biryani':'chicken dum biryani','biryani rice':'chicken dum biryani','lassi':'mango lassi','sweet':'gulab jamun','tea':'masala chai','idli':'podi idli','dosa':'peanut chutney dosa'};
 const alias=Object.entries(aliases).find(([term])=>normalized.includes(term))?.[1];
 const query=alias?normalize(alias):normalized;
 return menu.find(item=>query.includes(normalize(item.name)));
}
function mealCategory(text:string){
 if(/dessert|sweet|ice cream|gulab|halwa/.test(text))return 'Desserts';
 if(/drink|beverage|cold drink|juice|lassi|chai|tea/.test(text))return 'Drinks';
 if(/breakfast|idli|dosa|uttapam/.test(text))return 'Breakfast';
 if(/snack|wrap/.test(text))return 'Snacks';
 return null;
}
let cart=empty(),orders:Order[]=[],review:Review|null=null,failed=false,allergic=true;
const placed=new Map<string,Order>();
const flow=['Placed','Accepted','Preparing','Out for delivery','Delivered'];
export const restaurantSwitch:'block'|'replace'='block';
async function setQty(id:string,qty:number){
 await wait();
 const item=menu.find(i=>i.id===id)!,r=restaurants.find(x=>x.id===item.restaurantId)!;
 const old=cart.items.find(l=>l.item.id===id);
 if(qty>(old?.qty??0)){
  if(!r.open||!item.available)throw new Error('This item cannot be ordered right now.');
  if(allergic&&item.blockedReason)throw new Error(item.blockedReason);
 }
 if(qty===3&&!failed){failed=true;throw new Error('Simulated update failure. Your cart is unchanged; try again.')}
 let base=cart.items;
 if(qty>0&&cart.restaurant&&cart.restaurant.id!==r.id){
  if(restaurantSwitch==='block')throw new Error(`Your cart has items from ${cart.restaurant.name}. Remove them first.`);
  base=[];
 }
 const items=qty<=0?base.filter(l=>l.item.id!==id):base.some(l=>l.item.id===id)?base.map(l=>l.item.id===id?{...l,qty}:l):[...base,{item,qty}];
 cart=items.length?{version:cart.version+1,restaurant:qty>0?r:cart.restaurant,items,price:price(items,{delivery:3500,taxes:Math.round(price(items,null).subtotal*5/100),discount:0})}:{...empty(),version:cart.version+1};
 return cart;
}
export const demo:Adapter={
 auth:{async login(){await wait();throw new Error('Real sign-in is not connected. Use “Try demo”.')},
  async demo(){await wait();return{name:'Demo diner',email:'demo@example.invalid'}},
  async logout(){cart=empty();orders=[];review=null;failed=false;placed.clear()}},
 chat:{async *stream(text:string,prefs:Prefs,signal:AbortSignal){
  allergic=prefs.peanutAllergy;
  let n=0;const run=crypto.randomUUID(),id=()=>`${run}-${n++}`;
  const t=normalize(text);
  const addIntent=/\b(add|put|include)\b/.test(t);
  const removeIntent=/\b(remove|delete)\b/.test(t);
  const changeIntent=addIntent||removeIntent||/\b(increase|decrease|update quantity)\b/.test(t)||/\b(add one more|remove one)\b/.test(t);
  const edit=changeIntent;
  let reply='';
  if(edit){
   const lineTarget=findItem(t);
   const line=lineTarget?cart.items.find(item=>item.item.id===lineTarget.id):cart.items.at(-1);
   const tool={id:id(),label:'Updating cart',status:'running' as const,summary:'Applying your requested cart change in the demo.'};
   yield{id:id(),type:'tool',tool} as AgentEvent;await wait(600);if(signal.aborted)return;
   try{
    if(!line)throw new Error(cart.items.length?'I could not find that item in your cart. Tell me the item name you want to change.':'Your cart is empty. Add a dish first, then I can update it.');
    const quantity=quantityFrom(t);
    const removeWhole=removeIntent&&!!lineTarget;
    const nextQty=removeWhole?0:addIntent?line.qty+quantity:Math.max(0,line.qty-quantity);
    const next=await setQty(line.item.id,nextQty);
     yield{id:id(),type:'cart',cart:next};reply='Done. I updated your cart.';
    yield{id:id(),type:'tool',tool:{...tool,status:'completed',summary:'Cart updated in the demo session.',ms:600}};
   }catch(e){reply=(e as Error).message;yield{id:id(),type:'tool',tool:{...tool,status:'failed',summary:reply}}}
  }else{
   const category=mealCategory(t);
   const wantsNonVeg=/\b(non veg|nonvegetarian|chicken|mutton|meat|fish|egg)\b/.test(t);
   const saysVeg=/\b(veg|vegetarian)\b/.test(t)&&!wantsNonVeg;
   const tokens=t.split(' ').filter(word=>word.length>2&&!['show','find','give','some','please','want','what','about','recommend','suggest','near','me','for','under','within','minutes','minute','rupees','rs','inr','the','and','with','only','options','option','food','items','dishes'].includes(word));
   const specificTokens=tokens.filter(word=>! /^\d+$/.test(word)&&!['non','vegetarian','spicy','mild','hot','breakfast','lunch','dinner','dessert','desserts','sweet','sweets','drink','drinks','beverage','beverages','snack','snacks','veg','peanut','allergy','allergic','something','within'].includes(word));
   const explicitQuery=!!category||wantsNonVeg||saysVeg||/\b(peanut|allerg|spicy|mild|hot|breakfast|lunch|dinner|under|rupees|budget)\b/.test(t)||specificTokens.length>0;
   if(explicitQuery){
    const budgetMatch=text.match(/(?:under|below|less than)\s*(?:₹|rs\.?\s*)?(\d+)/i);
    const etaMatch=text.match(/(?:within|under)\s*(\d+)\s*(?:min|minute)/i);
    const budget=budgetMatch?Number(budgetMatch[1])*100:prefs.budget;
    const eta=etaMatch?Number(etaMatch[1]):prefs.maxEta;
    const filtered=menu.filter(item=>{
     const restaurant=restaurants.find(r=>r.id===item.restaurantId);
     const haystack=normalize(`${item.name} ${item.description} ${item.category} ${restaurant?.name} ${restaurant?.cuisine}`);
     const lexicalMatch=!specificTokens.length||specificTokens.some(token=>haystack.includes(token));
     const dietMatch=wantsNonVeg?item.vegetarian===false:saysVeg||prefs.vegetarian?item.vegetarian===true:true;
     const categoryMatch=category?item.category===category:true;
     const timeMatch=!eta||!restaurant||restaurant.eta<=eta||!restaurant.open;
     return lexicalMatch&&dietMatch&&categoryMatch&&timeMatch&&(!budget||item.price<=budget);
    });
    const relevant=filtered.length?filtered:menu.filter(item=>{
     const restaurant=restaurants.find(r=>r.id===item.restaurantId);
     return (!category||item.category===category)&&(!wantsNonVeg||item.vegetarian===false)&&(!saysVeg&&!prefs.vegetarian||item.vegetarian===true)&&restaurants.some(r=>r.id===item.restaurantId&&(!r.open||!eta||r.eta<=eta));
    });
    const tool={id:id(),label:'Searching the sample menu',status:'running' as const,summary:'Matching dishes to your request and current dietary preferences.'};
    yield{id:id(),type:'tool',tool} as AgentEvent;await wait(450);if(signal.aborted)return;
    const usedRestaurants=restaurants.filter(r=>relevant.some(item=>item.restaurantId===r.id));
    yield{id:id(),type:'results',restaurants:usedRestaurants,items:relevant};
    reply=relevant.length?`I found ${relevant.length} matching sample ${relevant.length===1?'item':'items'}. Check each dish’s dietary and allergen details before adding it.`:'I could not find a sample item matching all those details. Try a broader request or browse the full menu.';
    yield{id:id(),type:'tool',tool:{...tool,status:'completed',summary:`Found ${relevant.length} matching menu items.`,ms:450}};
   }else{
    reply='Hi! I can help search the sample menu, find vegetarian or non-vegetarian dishes, suggest desserts and drinks, and update your cart. Try “show non-veg biryani”, “find desserts”, or “add a mango lassi”. This demo assistant is scripted; a real AI service is not connected.';
   }
  }
  for(const word of reply.split(' ')){await wait(35);if(signal.aborted)return;yield{id:id(),type:'text',delta:word+' '}}
  yield{id:id(),type:'done'};
 }},
 cart:{async get(){return cart},setQty},
 orders:{async review(address){await wait();review={id:crypto.randomUUID(),cartVersion:cart.version,cart,address};return review},
  async place(reviewId,requestId){
   const prior=placed.get(requestId);if(prior)return prior;
   await wait(800);
   if(!review||review.id!==reviewId||!reviewValid(review,cart,review.address))throw new Error('Your order changed. Review it again.');
   const o:Order={id:'DEMO-'+requestId.slice(0,6),restaurant:cart.restaurant!.name,items:cart.items.map(l=>({name:l.item.name,qty:l.qty})),total:cart.price.total!,address:review.address,createdAt:Date.now(),status:flow[0],eta:cart.restaurant!.eta};
   placed.set(requestId,o);orders=[o,...orders];cart=empty();review=null;return o},
  async list(){await wait(150);orders=orders.map(o=>{const elapsed=Date.now()-o.createdAt;const stage=elapsed<20000?0:elapsed<45000?1:elapsed<90000?2:elapsed<150000?3:4;return{...o,status:flow[stage]}});return orders}},
};
