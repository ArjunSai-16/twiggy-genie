import type {Adapter} from '.';
/** THE single place to map official endpoints and the stream format. Never falls back to demo data. */
const fail=():never=>{const base=import.meta.env.VITE_API_BASE_URL;
 throw new Error(base?'Connected mode: this endpoint is not mapped yet.':'Connected mode: VITE_API_BASE_URL is not set.')};
export const connected:Adapter={
 auth:{login:async()=>fail(),logout:async()=>{}},
 chat:{async *stream(){fail()}},
 cart:{get:async()=>fail(),setQty:async()=>fail()},
 orders:{review:async()=>fail(),place:async()=>fail(),list:async()=>fail()},
};
