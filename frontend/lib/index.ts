import type {Allergen,Cart,Charges,CartItem,DeliveryAddress,Paise,Price,Review} from '../types';
export const inr=(p:Paise)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(p/100);
export const formatAddress=(a:DeliveryAddress)=>`${a.label}: ${[a.line1,a.line2,a.city,a.state,a.postalCode].filter(Boolean).join(', ')}`;
export function orderGreeting(createdAt:number){
 const hour=new Date(createdAt).getHours();
 const meal=hour>=5&&hour<11?'breakfast':hour>=11&&hour<16?'lunch':hour>=16&&hour<22?'dinner':'late-night meal';
 return `Your order is confirmed. Please wait while the restaurant prepares it, and have a lovely ${meal}!`;
}
export function price(items:CartItem[],c:Charges|null):Price{
 const subtotal=items.reduce((s,l)=>s+l.item.price*l.qty,0);
 return c?{...c,subtotal,total:subtotal+c.delivery+c.taxes-c.discount}:{delivery:0,taxes:0,discount:0,subtotal,total:null};
}
export const overBudget=(total:Paise|null,budget:Paise|null)=>total!==null&&budget!==null&&total>budget?total-budget:0;
export function peanutNote(a:Allergen){
 if(a.contains.includes('peanut'))return 'Contains peanuts.';
 if(a.crossContact.includes('peanut'))return 'Possible peanut cross-contact.';
 if(a.known&&a.freeFrom.includes('peanut'))return 'Restaurant states: no peanut ingredients.';
 return 'Peanut information unavailable.';
}
export function allergenSummary(a:Allergen){
 const notes:string[]=[];
 if(a.contains.length)notes.push(`Known allergens: ${a.contains.join(', ')}.`);
 if(a.crossContact.length)notes.push(`Possible cross-contact: ${a.crossContact.join(', ')}.`);
 if(!a.known)notes.push('Other allergen information unavailable.');
 if(!notes.length)notes.push('No allergens listed by the restaurant.');
 return notes.join(' ');
}
export const reviewValid=(r:Review,c:Cart,address:string)=>r.cartVersion===c.version&&r.address===address&&c.price.total!==null;
export function once<A extends unknown[],R>(fn:(...a:A)=>Promise<R>){
 let pending:Promise<R>|null=null;
 return(...a:A)=>pending??=fn(...a).finally(()=>{pending=null});
}
