import test from 'node:test';
import assert from 'node:assert/strict';
import {idleExpired,validPin,IDLE_MS} from '../app/security.ts';
import {emptyVault,upgradeVault,createSubcategory,matchesEntry} from '../app/model.ts';
import {rows} from '../app/exports.ts';

test('idle lock covers deadline and device sleep',()=>{
 assert.equal(IDLE_MS,120000);
 assert.equal(idleExpired(1000,120999),false);
 assert.equal(idleExpired(1000,121000),true);
 assert.equal(idleExpired(1000,3600000),true);
});
test('PIN requires 8 to 12 digits',()=>{
 for(const pin of ['','1234567','1234567890123','1234567x',' 12345678'])assert.equal(validPin(pin),false);
 assert.equal(validPin('01234567'),true);assert.equal(validPin('123456789012'),true);
});
test('documents migration runs once and subcategories inherit uploads',()=>{
 const old={...emptyVault('Test'),templateVersion:3,categories:[{id:'custom',name:'Existing',icon:'Folder',fields:[]}]};
 const next=upgradeVault(old);
 assert.equal(next.categories.length,11);assert.deepEqual(next.categories[0],old.categories[0]);
 assert.equal(createSubcategory(next.categories.find(c=>c.id==='documents'),next.categories).documentUploads,true);
 next.categories=next.categories.filter(c=>c.id!=='documents-other');assert.equal(upgradeVault(next),next);
});
test('document metadata is searchable and represented in exports',()=>{
 const entry={id:'1',title:'Passport',category:'documents',fields:[],updated:'2026-09-19',documents:[{id:'x',name:'Travel ID.png',type:'image/png',size:123}]};
 assert.equal(matchesEntry(entry,undefined,'Travel'),true);
 assert.match(rows([entry],[]).at(-1)[3],/Travel ID.png/);
});
