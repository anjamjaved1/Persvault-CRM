import {createBackup,openBackup,prepareRestore} from '../app/backup.ts';
import assert from 'node:assert/strict';
import {emptyVault,keys,seal,unseal,encode} from '../app/model.ts';
import {pinProof} from '../app/security.ts';
const base=process.env.PERSVAULT_TEST_URL || 'http://127.0.0.1:3000',suffix=Date.now();
if(!['127.0.0.1','localhost','[::1]'].includes(new URL(base).hostname))throw new Error('Integration tests require a disposable loopback server.');
async function call(action,body,cookie='',origin=base){
 const r=await fetch(base+'/api/vault'+(action?'?action='+action:''),{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json',Origin:origin}:{}),Cookie:cookie},body:body?JSON.stringify(body):undefined});
 return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};
}
const salt=encode(crypto.getRandomValues(new Uint8Array(16))),pinSalt=encode(crypto.getRandomValues(new Uint8Array(16)));
const derived=await keys('disposable-local-test-password-'+suffix,salt),proof=await pinProof('08371952',pinSalt);
const identity=`security${suffix}@example.test`,vault=emptyVault('Disposable test');
const registration={identity,salt,proof:derived.proof,pinSalt,pinProof:proof,...await seal(vault,derived.key)};
const a=await call('register',registration);assert.equal(a.status,200,JSON.stringify(a.data));
const b=await call('register',{...registration,identity:`other${suffix}@example.test`});assert.equal(b.status,200);
await call('logout',{},a.cookie);
assert.equal((await call('',null,a.cookie)).status,401);
const first=await call('login',{identity,proof:derived.proof});
assert.equal(first.data.needsPin,true);assert.equal(first.data.setup,false);assert.equal(first.data.cipher,undefined);assert.equal(first.cookie,undefined);
assert.equal((await call('login',{identity,proof:derived.proof,pinProof:encode(new Uint8Array(32))})).status,401);
const login=await call('login',{identity,proof:derived.proof,pinProof:proof});assert.equal(login.status,200);
assert.deepEqual(await unseal(login.data,derived.key),vault);
const id=crypto.randomUUID(),iv=crypto.getRandomValues(new Uint8Array(12)),plain=new TextEncoder().encode('disposable document content');
const cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},derived.key,plain)),bytes=new Uint8Array(12+cipher.length);bytes.set(iv);bytes.set(cipher,12);
async function doc(method,cookie,body,origin=base){return fetch(base+'/api/documents?id='+id,{method,headers:{Cookie:cookie||'',Origin:origin,...(body?{'Content-Type':'application/octet-stream'}:{})},body});}
assert.equal((await doc('PUT','',bytes)).status,401);
assert.equal((await doc('PUT',login.cookie,bytes,'https://evil.example')).status,403);
let result=await doc('PUT',login.cookie,bytes);assert.equal(result.status,200,await result.text());
assert.equal((await doc('GET',b.cookie)).status,404);
result=await doc('GET',login.cookie);assert.equal(result.status,200);
const saved=new Uint8Array(await result.arrayBuffer());assert.deepEqual(saved,bytes);
assert.deepEqual(new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:saved.slice(0,12)},derived.key,saved.slice(12))),plain);
vault.entries.push({id:'test-entry',title:'Test document',category:'documents',updated:new Date().toISOString(),fields:[],documents:[{id,name:'test.png',size:plain.length,type:'image/png'}]});
const updated=await call('save',{...await seal(vault,derived.key),revision:0},login.cookie);assert.equal(updated.status,200);
assert.equal((await call('save',{...await seal(vault,derived.key),revision:0},login.cookie)).status,409);
assert.equal((await unseal((await call('',null,b.cookie)).data,derived.key)).entries.length,0);
const backup=await createBackup(vault,derived.key,'local-backup-passphrase',async documentId=>{
 const r=await fetch(base+'/api/documents?id='+documentId,{headers:{Cookie:login.cookie}});assert.equal(r.status,200);return new Uint8Array(await r.arrayBuffer());
});
const opened=await openBackup(backup,'local-backup-passphrase');
const destination=await unseal((await call('',null,b.cookie)).data,derived.key);
const restored=await prepareRestore(destination,opened,derived.key,async(documentId,data)=>{
 const r=await fetch(base+'/api/documents?id='+documentId,{method:'PUT',headers:{Cookie:b.cookie,Origin:base,'Content-Type':'application/octet-stream'},body:data});assert.equal(r.status,200);
});
assert.equal((await call('save',{...await seal(restored,derived.key),revision:0},b.cookie)).status,200);
const persisted=await unseal((await call('',null,b.cookie)).data,derived.key);assert.equal(persisted.entries.length,1);assert.notEqual(persisted.entries[0].id,'test-entry');
const restoredId=persisted.entries[0].documents[0].id;
const restoredImage=await fetch(base+'/api/documents?id='+restoredId,{headers:{Cookie:b.cookie}});assert.equal(restoredImage.status,200);
const restoredBytes=new Uint8Array(await restoredImage.arrayBuffer());assert.deepEqual(new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:restoredBytes.slice(0,12)},derived.key,restoredBytes.slice(12))),plain);
assert.equal((await fetch(base+'/api/documents?id='+restoredId,{headers:{Cookie:login.cookie}})).status,404);
console.log('PASS: encrypted backup, additive restore, persisted metadata, restored image decryption and cross-account isolation.');
assert.equal((await doc('DELETE',b.cookie)).status,200);assert.equal((await doc('GET',login.cookie)).status,200);
assert.equal((await doc('DELETE',login.cookie)).status,200);assert.equal((await doc('GET',login.cookie)).status,404);
await call('logout',{},login.cookie);
assert.equal((await doc('GET',login.cookie)).status,401);
for(let i=0;i<5;i++)assert.equal((await call('login',{identity,proof:derived.proof,pinProof:encode(new Uint8Array(32))})).status,401);
assert.equal((await call('login',{identity,proof:derived.proof,pinProof:proof})).status,429);
await call('logout',{},b.cookie);
console.log('PASS: password/PIN gating, incorrect PIN and throttling, logout revocation, encrypted image round trip, cross-account image/vault isolation, origin checks, deletion and stale-save conflict. Local disposable accounts only.');


