import type {AgentEvent,Cart,Order,Prefs,Review,User} from '../types';
import {demo} from './demo';
import {connected} from './connected';
/** Internal frontend contracts. Not an official Twiggy or MCP API. */
export interface Adapter{
 auth:{login(email:string,password:string):Promise<User>;demo?():Promise<User>;logout():Promise<void>};
 chat:{stream(text:string,prefs:Prefs,signal:AbortSignal):AsyncIterable<AgentEvent>};
 cart:{get():Promise<Cart>;setQty(itemId:string,qty:number):Promise<Cart>};
 orders:{review(address:string):Promise<Review>;place(reviewId:string,requestId:string):Promise<Order>;list():Promise<Order[]>};
}
export const isDemo=import.meta.env.VITE_APP_MODE!=='connected';
export const api:Adapter=isDemo?demo:connected;
