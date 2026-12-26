export type Paise=number;
export interface User{name:string;email:string}
export interface Prefs{vegetarian:boolean;peanutAllergy:boolean;budget:Paise|null;maxEta:number|null;spiceLevel?:'Mild'|'Medium'|'Hot'}
export interface DeliveryAddress{label:string;line1:string;line2:string;city:string;state:string;postalCode:string}
export interface Allergen{contains:string[];crossContact:string[];freeFrom:string[];known:boolean}
export interface Restaurant{id:string;name:string;cuisine:string;open:boolean;eta:number;rating?:number}
export type MenuCategory='Breakfast'|'Main course'|'Snacks'|'Desserts'|'Drinks';
export interface MenuItem{id:string;restaurantId:string;name:string;description:string;price:Paise;category:MenuCategory;vegetarian:boolean|null;allergens:Allergen;available:boolean;blockedReason?:string}
export interface CartItem{item:MenuItem;qty:number}
export interface Charges{delivery:Paise;taxes:Paise;discount:Paise}
export interface Price extends Charges{subtotal:Paise;total:Paise|null}
export interface Cart{version:number;restaurant:Restaurant|null;items:CartItem[];price:Price}
export interface Review{id:string;cartVersion:number;cart:Cart;address:string}
export interface Order{id:string;restaurant:string;items:{name:string;qty:number}[];total:Paise;address:string;createdAt:number;status:string;eta:number}
export interface Reservation{id:string;restaurant:string;area:string;tableNumber:string;date:string;time:string;guests:number;name:string;email:string;phone:string;seatingPreference:string;occasion:string;specialRequests:string;createdAt:number;status:'Confirmed'}
export interface Tool{id:string;label:string;status:'running'|'completed'|'failed';summary:string;ms?:number}
export interface Message{id:string;role:'user'|'assistant';text:string;tools:Tool[];results?:{restaurants:Restaurant[];items:MenuItem[]}}
export type AgentEvent={id:string}&(
|{type:'text';delta:string}|{type:'tool';tool:Tool}|{type:'results';restaurants:Restaurant[];items:MenuItem[]}
|{type:'prefs';prefs:Partial<Prefs>}|{type:'cart';cart:Cart}|{type:'order';order:Order}|{type:'done'}|{type:'failed';message:string});
