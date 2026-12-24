import type {Allergen,MenuItem,Restaurant} from '../types';
export const restaurants:Restaurant[]=[
 {id:'r1',name:'Demo Tiffin House',cuisine:'South Indian',open:true,eta:25,rating:4.4},
 {id:'r2',name:'Sample Spice Kitchen',cuisine:'North Indian',open:true,eta:28},
 {id:'r3',name:'Night Bowl (demo)',cuisine:'Indo-Chinese',open:false,eta:35},
 {id:'r4',name:'Biryani Junction (demo)',cuisine:'Hyderabadi',open:true,eta:32,rating:4.3}];
const a=(p:Partial<Allergen>={}):Allergen=>({contains:[],crossContact:[],freeFrom:[],known:true,...p});
const m=(id:string,restaurantId:string,name:string,description:string,price:number,allergens:Allergen,extra:Partial<MenuItem>={}):MenuItem=>({id,restaurantId,name,description,price,allergens,category:'Main course',vegetarian:true,available:true,...extra});
export const menu:MenuItem[]=[
 m('i1','r1','Podi idli','Spiced idli tossed in ghee',14000,a({freeFrom:['peanut']}),{category:'Breakfast'}),
 m('i2','r1','Chilli uttapam','Onion and green chilli',16000,a({known:false}),{category:'Breakfast'}),
 m('i3','r1','Peanut chutney dosa','Crisp dosa, peanut chutney',15000,a({contains:['peanut']}),{category:'Breakfast',blockedReason:'Blocked: contains peanuts and you listed a peanut allergy.'}),
 m('i4','r2','Paneer tikka meal','Paneer, roti and salad',28000,a({crossContact:['peanut']})),
 m('i5','r3','Schezwan noodles','Hot wok noodles',22000,a({known:false}),{vegetarian:false}),
 m('i6','r4','Chicken dum biryani','Slow-cooked basmati rice, chicken and aromatic spices',32000,a({known:false}),{vegetarian:false}),
 m('i7','r2','Gulab jamun','Warm milk dumplings with cardamom syrup',9000,a({known:false}),{category:'Desserts'}),
 m('i8','r2','Mango lassi','Chilled yogurt drink blended with mango',10000,a({known:false}),{category:'Drinks'}),
 m('i9','r2','Veg biryani','Basmati rice, seasonal vegetables and whole spices',24000,a({known:false})),
 m('i10','r1','Masala chai','Freshly brewed tea with warming spices',6000,a({known:false}),{category:'Drinks'}),
 m('i11','r1','Carrot halwa','Slow-cooked carrot pudding with cardamom',10000,a({known:false}),{category:'Desserts'}),
 m('i12','r1','Paneer wrap','Paneer and fresh vegetables wrapped in a soft flatbread',18000,a({known:false}),{category:'Snacks'})];
