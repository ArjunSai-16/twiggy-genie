export type Diet='veg'|'nonveg'|'jain'|'eggetarian';
export type Profile={id:string;name:string;email:string|null;diet:Diet;allergens:string[];city:string;budget:number;address:string;address_lat:number|null;address_lng:number|null};
export type Dish={id:string;restaurant_id:string;name:string;veg_type:'veg'|'egg'|'nonveg';jain_friendly:boolean;spice_level:number;allergens:string[];price:number;prep_minutes:number;rating:number;restaurant_name:string;restaurant_city:string;restaurant_cuisine:string;restaurant_is_open:boolean;open_hours:string;eta_minutes:number};
export type Restaurant={id:string;name:string;city:string;cuisine:string;description:string;lat:number;lng:number;rating:number;open_hours:string;is_open:boolean;price_band:number;eta_minutes:number;matching_dishes:Dish[]};
export type CartLine={dish:Dish;quantity:number;line_total:number};
export type Cart={version:number;restaurant:Restaurant|null;items:CartLine[];subtotal:number;total:number;charges:unknown[];eta_minutes:number|null;budget:number};
export type Preview={confirmation_id:string;expires_at:number;cart:Cart;address:string;requires_budget_confirmation:boolean};
export type Order={id:string;restaurant_id:string;restaurant:string;city:string;items:{dish_id:string;name:string;quantity:number;unit_price:number}[];status:string;total:number;address:string;created_at:number;eta_minutes:number|null};
export type ChatEvent=Record<string,unknown>&{type:string};

const TOKEN_KEY='twiggy.auth.token';
const API_BASE_URL=(import.meta.env.VITE_API_BASE_URL||'').replace(/\/+$/,'');
export const storedToken=()=>localStorage.getItem(TOKEN_KEY);
const saveToken=(token:string|null)=>token?localStorage.setItem(TOKEN_KEY,token):localStorage.removeItem(TOKEN_KEY);

async function request<T>(path:string,options:RequestInit={},authenticated=true):Promise<T>{
 const headers=new Headers(options.headers);
 if(options.body&&!headers.has('Content-Type'))headers.set('Content-Type','application/json');
 const token=storedToken();
 if(authenticated&&token)headers.set('Authorization',`Bearer ${token}`);
 const response=await fetch(`${API_BASE_URL}${path}`,{...options,headers});
 const body=await response.json().catch(()=>null) as {detail?:string}|null;
 if(!response.ok)throw new Error(body?.detail||`Request failed (${response.status}).`);
 return body as T;
}
const json=(method:string,body?:unknown):RequestInit=>({method,...(body===undefined?{}:{body:JSON.stringify(body)})});

export const commerceApi={
 async signup(input:{name:string;email:string;password:string;diet:Diet;allergens:string[];city:string;budget:number}){
  const result=await request<{token:string;user:Profile}>('/api/auth/signup',json('POST',input),false);
  saveToken(result.token);return result.user;
 },
 async login(email:string,password:string){
  const result=await request<{token:string;user:Profile}>('/api/auth/login',json('POST',{email,password}),false);
  saveToken(result.token);return result.user;
 },
 async me(){return request<Profile>('/api/me')},
 async logout(){try{await request('/api/auth/logout',json('POST'))}finally{saveToken(null)}},
 async updateProfile(changes:Partial<Profile>){return request<Profile>('/api/me',json('PATCH',changes))},
 async catalog(query=''){return request<Dish[]>(`/api/catalog${query?`?query=${encodeURIComponent(query)}`:''}`)},
 async restaurants(query='',filters:Record<string,string|number|undefined>={}){
  const params=new URLSearchParams();
  if(query)params.set('query',query);
  Object.entries(filters).forEach(([key,value])=>{if(value!==undefined)params.set(key,String(value))});
  return request<Restaurant[]>(`/api/restaurants?${params.toString()}`);
 },
 async menu(restaurantId:string){return request<{restaurant:Restaurant;items:Dish[]}>(`/api/restaurants/${encodeURIComponent(restaurantId)}/menu`)},
 async cart(){return request<Cart>('/api/cart')},
 async add(dishId:string,quantity=1){return request<Cart>('/api/cart/items',json('POST',{dish_id:dishId,quantity}))},
 async setQuantity(dishId:string,quantity:number){return request<Cart>(`/api/cart/items/${encodeURIComponent(dishId)}`,json('PUT',{quantity}))},
 async clearCart(){return request<Cart>('/api/cart',json('DELETE'))},
 async preview(address?:string){return request<Preview>('/api/orders/preview',json('POST',{address:address||null}))},
 async place(confirmationId:string,confirmOver2000=false){return request<Order>('/api/orders/place',json('POST',{confirmation_id:confirmationId,confirm_over_2000:confirmOver2000}))},
 async orders(){return request<Order[]>('/api/orders')},
 async track(orderId:string){return request<Order>(`/api/orders/${encodeURIComponent(orderId)}`)},
 async cancel(orderId:string){return request<Order>(`/api/orders/${encodeURIComponent(orderId)}/cancel`,json('POST'))},
 async stream(message:string,conversationId:string|undefined,onEvent:(event:ChatEvent)=>void,signal:AbortSignal){
  const response=await fetch(`${API_BASE_URL}/api/agent/stream`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${storedToken()||''}`},body:JSON.stringify({message,conversation_id:conversationId||null}),signal});
  if(!response.ok){const body=await response.json().catch(()=>null);throw new Error(body?.detail||`Genie request failed (${response.status}).`)}
  if(!response.body)throw new Error('The server did not open a chat stream.');
  const reader=response.body.getReader(),decoder=new TextDecoder();
  let buffer='';
  while(true){
   const {done,value}=await reader.read();
   buffer+=decoder.decode(value,{stream:!done});
   const chunks=buffer.split(/\r?\n\r?\n/);buffer=chunks.pop()||'';
   for(const chunk of chunks){
    const line=chunk.split(/\r?\n/).find(item=>item.startsWith('data: '));
    if(!line)continue;
    const payload=line.slice(6);
    if(payload==='[DONE]')return;
    onEvent(JSON.parse(payload) as ChatEvent);
   }
   if(done)break;
  }
 }
};
