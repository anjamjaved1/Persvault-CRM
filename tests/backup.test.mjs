import test from 'node:test';
import assert from 'node:assert/strict';
import {createBackup,openBackup,prepareRestore,validateBackup} from '../app/backup.ts';
import {emptyVault,keys,encode,seal,unseal} from '../app/model.ts';
const password='separate-backup-passphrase';
void test('full encrypted backup restores values, hierarchy and images with a different vault key',async()=>{
 const source=emptyVault('Original'), sourceKey=(await keys('original-password',encode(new Uint8Array(16)))).key;
 const content=new TextEncoder().encode('disposable-image-bytes'),iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},sourceKey,content)),bytes=new Uint8Array(12+cipher.length);bytes.set(iv);bytes.set(cipher,12);
 source.entries=[{id:'legacy-entry',title:'Unicode العربية',category:'contacts-family',updated:'2026-10-01',fields:[{id:'legacy-field',name:'Account',value:'0000123\n+123'}],documents:[{id:'legacy-image',name:'image.png',type:'image/png',size:content.length}]}];
 const raw=await createBackup(source,sourceKey,password,async()=>bytes);
 assert.equal(raw.includes('0000123'),false);assert.equal(raw.includes('legacy-entry'),false);
 const payload=await openBackup(raw,password);assert.deepEqual(payload.vault,source);
 const current=emptyVault('Current'),before=structuredClone(current),targetKey=(await keys('different-password',encode(new Uint8Array(16).fill(2)))).key;
 const uploads=new Map();const restored=await prepareRestore(current,payload,targetKey,async(id,data)=>uploads.set(id,data));
 assert.deepEqual(current,before);assert.deepEqual(restored.profile,before.profile);assert.deepEqual(restored.categories.slice(0,current.categories.length),current.categories);
 const entry=restored.entries[0];assert.notEqual(entry.id,'legacy-entry');assert.notEqual(entry.fields[0].id,'legacy-field');assert.equal(entry.fields[0].value,'0000123\n+123');
 assert.ok(restored.categories.find(c=>c.id===entry.category).parentId);assert.notEqual(entry.documents[0].id,'legacy-image');
 const uploaded=uploads.get(entry.documents[0].id);assert.deepEqual(new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:uploaded.slice(0,12)},targetKey,uploaded.slice(12))),content);
 assert.deepEqual(await unseal(await seal(restored,targetKey),targetKey),restored);
 await assert.rejects(()=>openBackup(raw,'wrong-password'),/Wrong backup/);
 const tampered=JSON.parse(raw);tampered.cipher=(tampered.cipher[0]==='A'?'B':'A')+tampered.cipher.slice(1);await assert.rejects(()=>openBackup(JSON.stringify(tampered),password),/Wrong backup/);
});
void test('malformed backups and missing images are rejected before any upload',async()=>{
 const v=emptyVault('Test');assert.throws(()=>validateBackup({vault:{...v,entries:[null]},documents:{}}));
 const invalid={vault:{...v,entries:[{id:'e',title:'x',category:'missing',updated:'',fields:[]}]},documents:{}};
 let calls=0;await assert.rejects(()=>prepareRestore(v,invalid,{},async()=>calls++));assert.equal(calls,0);
 assert.throws(()=>validateBackup({vault:v,documents:{unreferenced:'AA=='}}));
 await assert.rejects(()=>openBackup('{','anything'));
 await assert.rejects(()=>createBackup(v,{},'short',async()=>new Uint8Array()));
});

