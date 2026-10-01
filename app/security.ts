import {keys} from './model.ts';
export const IDLE_MS = 120000;
export const idleExpired = (last:number,now:number) => now-last >= IDLE_MS;
export const validPin = (pin:string) => /^\d{8,12}$/.test(pin);
export async function pinProof(pin:string,salt:string) {
  if (!validPin(pin)) throw new Error('Use 8 to 12 digits for your security PIN.');
  return (await keys('Persvault security PIN:'+pin,salt)).proof;
}
