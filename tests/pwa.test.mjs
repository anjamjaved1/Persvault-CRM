import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const handlers={};let fetchFails=false;
const context={URL,Response,self:{location:{origin:'https://folio.test'},addEventListener:(name,handler)=>handlers[name]=handler,clients:{claim:async()=>{}}},caches:{match:async()=>new Response('Offline'),keys:async()=>[]},fetch:async()=>{if(fetchFails)throw new Error('Offline');return new Response('Online');}};
vm.runInNewContext(readFileSync(new URL('../public/sw.js',import.meta.url),'utf8'),context);
test('service worker does not intercept vault APIs or writes',()=>{
 for(const request of [{method:'GET',url:'https://folio.test/api/vault',mode:'cors'},{method:'POST',url:'https://folio.test/api/vault?action=save',mode:'cors'}]){
  let intercepted=false;handlers.fetch({request,respondWith(){intercepted=true;}});assert.equal(intercepted,false);
 }
});
test('offline navigation returns only the public offline page',async()=>{
 fetchFails=true;let response;handlers.fetch({request:{method:'GET',url:'https://folio.test/',mode:'navigate'},respondWith(p){response=p;}});assert.equal(await (await response).text(),'Offline');fetchFails=false;
});
test('manifest has real correctly sized install icons',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../public/manifest.webmanifest',import.meta.url),'utf8'));
 assert.equal(manifest.display,'standalone');assert.equal(manifest.scope,'/');
 for(const icon of manifest.icons){const bytes=readFileSync(new URL('../public'+icon.src,import.meta.url));assert.equal(bytes.subarray(1,4).toString(),'PNG');assert.equal(bytes.readUInt32BE(16),Number(icon.sizes.split('x')[0]));}
});
