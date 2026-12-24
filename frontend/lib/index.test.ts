import {describe,it,expect} from 'vitest';
import {allergenSummary,once,overBudget,peanutNote,price,reviewValid} from '.';
import {menu} from '../fixtures';
import {demo} from '../adapters/demo';
describe('safety and money rules',()=>{
 it('checks the complete total',()=>{const p=price([{item:menu[3],qty:1}],{delivery:3500,taxes:1400,discount:0});expect(p.subtotal).toBeLessThan(30000);expect(overBudget(p.total,30000)).toBe(2900)});
 it('keeps unknown allergens unknown',()=>expect(peanutNote(menu[1].allergens)).toBe('Peanut information unavailable.'));
 it('distinguishes known allergens and possible cross-contact',()=>{
  expect(allergenSummary(menu[2].allergens)).toContain('Known allergens: peanut.');
  expect(allergenSummary(menu[3].allergens)).toContain('Possible cross-contact: peanut.');
 });
 it('invalidates a review after a cart edit, and keeps state on failure',async()=>{
  const a=await demo.cart.setQty('i1',1),r=await demo.orders.review('x');
  const b=await demo.cart.setQty('i1',2);expect(reviewValid(r,b,'x')).toBe(false);expect(a.version).not.toBe(b.version);
  await expect(demo.cart.setQty('i1',3)).rejects.toThrow();expect(await demo.cart.get()).toEqual(b)},10000);
 it('prevents repeated submission',async()=>{let n=0;const f=once(async()=>++n);await Promise.all([f(),f()]);expect(n).toBe(1)});
});
