import {Chat} from '../features/Chat';
import type {Cart,Prefs} from '../types';
import type {Dispatch,SetStateAction} from 'react';

export function ChatPage({setCart,prefs,setPrefs}:{setCart:(c:Cart)=>void;prefs:Prefs;setPrefs:Dispatch<SetStateAction<Prefs>>}){
 return <Chat setCart={setCart} prefs={prefs} setPrefs={setPrefs}/>;
}
