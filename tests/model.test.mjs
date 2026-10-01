import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyVault,upgradeVault,myWebsites,matchesEntry,retainCategories,keys,encode,seal,unseal,addSection,renameSection,categoryScope} from '../app/model.ts';
import {rows,csvCell} from '../app/exports.ts';
import {parseRequestObject} from '../app/request-validation.ts';
test('request validation rejects malformed and non-object JSON',()=>{
 for(const value of ['', '{', 'null', '[]', '1', 'true', '"text"']) assert.equal(parseRequestObject(value),null);
 assert.deepEqual(parseRequestObject('{"revision":0}'),{revision:0});
});
import {createSubcategory} from '../app/model.ts';
import {fieldPlaceholder,titlePlaceholder,sectionPlaceholder,categoryPlaceholder} from '../app/placeholders.ts';

test('placeholders match categories, fields, sections and custom labels',()=>{
 const v=emptyVault('Test'),get=id=>v.categories.find(c=>c.id===id);
 assert.match(titlePlaceholder(get('bank')),/savings/);
 assert.match(titlePlaceholder(get('contacts-family')),/Alex Morgan/);
 assert.match(titlePlaceholder(get('documents-identity')),/National ID/);
 assert.match(titlePlaceholder({id:'custom',name:'Subscriptions',fields:[],icon:'Folder'}),/Subscriptions/);
 assert.match(fieldPlaceholder({name:'LinkedIn URL'},get('contacts')),/linkedin.com/);
 assert.match(fieldPlaceholder({name:'IBAN'},get('bank')),/country code/);
 assert.match(fieldPlaceholder({name:'Hosting Login Email'},get('my-websites')),/hosting@example.com/);
 assert.match(fieldPlaceholder({name:'Buzz Email 1: Login Password'},get('my-websites')),/password/);
 assert.match(fieldPlaceholder({name:'Linked Play account'},get('email')),/Linked account/);
 assert.match(fieldPlaceholder({name:'ID location'},get('email')),/stored/);
 assert.match(fieldPlaceholder({name:'Custom reference'},get('contacts')),/custom reference/);
 assert.match(sectionPlaceholder(get('contacts')),/Contact details/);
 assert.match(categoryPlaceholder({...get('contacts-family'),name:''},v.categories),/Friends/);
 for(const category of v.categories)for(const name of category.fields)assert.ok(fieldPlaceholder({name,group:category.fieldGroups?.[name]},category).trim());
 for(const name of ['Password','PIN','Card CVV/CVC'])assert.doesNotMatch(fieldPlaceholder({name},get('bank')),/1234|0000/);
});

test('Contacts includes requested subcategories, social fields and image support',()=>{
 const v=emptyVault('Contacts test'),parent=v.categories.find(c=>c.id==='contacts');
 assert.ok(parent.documentUploads);
 for(const name of ['Name','Address','Phone','WhatsApp','Email','ID Card','Photo'])assert.ok(parent.fields.includes(name));
 for(const name of ['Facebook URL','Instagram URL','LinkedIn URL'])assert.equal(parent.fieldGroups[name],'Social Handles');
 const children=v.categories.filter(c=>c.parentId==='contacts');
 assert.deepEqual(children.map(c=>c.name),['Personal','Family','Relatives','Class fellows','Colleagues','Others']);
 for(const child of children){assert.deepEqual(child.fields,parent.fields);assert.notEqual(child.fields,parent.fields);assert.ok(child.documentUploads);}
 const custom=createSubcategory(parent,v.categories);assert.equal(custom.imageHeading,'Photo & ID card images');
});
test('Contacts upgrade preserves records, customizations and previous deletions',()=>{
 const old={...emptyVault('Test'),templateVersion:4,categories:[{id:'mine',name:'My custom category',icon:'Folder',fields:['Keep me']}],entries:[{id:'saved',category:'mine',fields:[],title:'Keep me',updated:''}]};
 const next=upgradeVault(old);assert.equal(next.templateVersion,5);assert.equal(next.categories.length,8);
 assert.deepEqual(next.categories[0],old.categories[0]);assert.deepEqual(next.entries,old.entries);
 assert.equal(next.categories.some(c=>c.id==='documents'),false);
 const deleted=retainCategories(next,next.categories.filter(c=>c.id!=='contacts'));assert.equal(upgradeVault(deleted),deleted);
 assert.equal(deleted.categories.length,1);
});
test('Contacts search, exports and encryption preserve social fields and images',async()=>{
 const vault=emptyVault('Test'),category=vault.categories.find(c=>c.id==='contacts-family');
 const e={id:'person',category:category.id,title:'Sample contact',updated:'2026-09-22',fields:[{id:'url',name:'LinkedIn URL',group:'Social Handles',value:'https://www.linkedin.com/in/example'}],documents:[{id:'image',name:'Photo.png',type:'image/png',size:100}]};
 vault.entries=[e];assert.ok(matchesEntry(e,category,'linkedin'));assert.ok(matchesEntry(e,category,'Photo.png'));
 assert.equal(rows([e],vault.categories)[0][0],'Contacts / Family');
 const key=await keys('disposable-test-password',encode(new Uint8Array(16)));
 assert.deepEqual(await unseal(await seal(vault,key.key),key.key),vault);
});
test('every category supplies independent relevant subcategory fields',()=>{
 const vault=emptyVault('Test');
 for(const parent of vault.categories.filter(c=>!c.parentId)) {
  const child=createSubcategory(parent,vault.categories);
  assert.equal(child.parentId,parent.id);
  assert.deepEqual(child.fields,parent.fields);
  assert.notEqual(child.fields,parent.fields);
  const next=createSubcategory(parent,[...vault.categories,child]);
  assert.notEqual(next.name,child.name);
 }
 const parent={id:'custom',name:'Custom',icon:'Globe',fields:[],templateFields:[{name:'Custom login',group:'Admin'}]};
 const child=createSubcategory(parent,[]);
 child.templateFields[0].name='Changed';
 assert.equal(parent.templateFields[0].name,'Custom login');
});
const entry={id:'e',title:'Business WordPress',category:'my-websites',updated:'2026-09-10',fields:[{id:'a',name:'Admin Email',value:'owner@example.test',group:'Admin Area'},{id:'b',name:'Account number',value:'000123'}]};
test('global and category matching includes terms, names, fields and values',()=>{
 for(const q of ['WORDPRESS','owner@example.test','My Websites','wordpress owner','Admin Area','000123',''])assert.ok(matchesEntry(entry,myWebsites,q),q);
 assert.equal(matchesEntry(entry,myWebsites,'wordpress missing'),false);
 assert.equal(matchesEntry({...entry,icon:'my-secret-image-string'},myWebsites,'my-secret-image-string'),false);
});
test('new template includes five email triplets and all named groups',()=>{
 assert.equal(myWebsites.fields.length,32);
 for(let i=1;i<=5;i++)for(const f of ['Email ID','Login Password','Recovery Email'])assert.ok(myWebsites.fields.includes(`Buzz Email ${i}: ${f}`));
 assert.ok(myWebsites.fields.includes('OTP Phone#'));
 assert.equal(myWebsites.fieldGroups['Plugin URL'],'Plugins Activated');
});
test('migration preserves existing records and runs once',()=>{
 const old={categories:[{id:'old',name:'My existing category',fields:[],icon:'Folder'}],entries:[{...entry,category:'old'}],profile:{name:'A',photo:''}};
 const migrated=upgradeVault(old);assert.equal(old.categories.length,1);assert.equal(migrated.categories.length,13);assert.deepEqual(migrated.entries,old.entries);
 assert.equal(upgradeVault(migrated),migrated);
 const removed=retainCategories(migrated,migrated.categories.filter(c=>c.id!=='my-websites'));assert.equal(upgradeVault(removed).categories.length,12);
});
test('version 3 preserves deleted websites and existing custom templates',()=>{
 const old={...emptyVault('Test'),templateVersion:2,categories:[{id:'platform',name:'Custom apps',icon:'Layers',fields:['Existing custom field']}],entries:[{...entry,category:'platform'}]};
 const upgraded=upgradeVault(old);
 assert.equal(upgraded.categories.some(c=>c.id==='my-websites'),false);
 assert.deepEqual(upgraded.categories[0],old.categories[0]);
 assert.deepEqual(upgraded.entries,old.entries);
 assert.ok(upgraded.categories.some(c=>c.id==='platform-links'));
 assert.ok(upgraded.categories.some(c=>c.parentId==='platform'));
});
test('repeatable sections have unique titles and rename without losing values',()=>{
 const a=addSection(entry,'Integrated Apps & Platforms / Integration',['Login Email','Login Password']);
 a.fields.at(-1).value='preserved-secret';
 const b=addSection(a,'Integrated Apps & Platforms / Integration',['Login Email','Login Password']);
 assert.equal(new Set(b.fields.slice(2).map(f=>f.group)).size,2);
 const renamed=renameSection(b,a.fields.at(-1).group,'Integrated Apps & Platforms / Analytics');
 assert.equal(renamed.fields.find(f=>f.value==='preserved-secret').group,'Integrated Apps & Platforms / Analytics');
 assert.equal(renameSection(renamed,'Admin Area',''),renamed);
 assert.equal(renameSection(renamed,'Admin Area','Integrated Apps & Platforms / Analytics'),renamed);
});
test('subcategory scopes, deletion and exports preserve hierarchy',()=>{
 const v=emptyVault('Test');v.entries=[{...entry,category:'platform-app-1'}, {...entry,id:'keep',category:'bank'}];
 assert.ok(categoryScope(v.categories,'platform').has('platform-app-1'));
 assert.equal(rows(v.entries,v.categories)[0][0],'Platforms & apps / Platform/App-1');
 const kept=retainCategories(v,v.categories.filter(c=>c.id!=='platform'));
 assert.equal(kept.categories.some(c=>c.parentId==='platform'),false);
 assert.deepEqual(kept.entries.map(e=>e.id),['keep']);
});
test('category deletion removes only associated records',()=>{
 const v=emptyVault('User');v.entries=[entry,{...entry,id:'keep',category:'bank'}];
 assert.deepEqual(retainCategories(v,v.categories.filter(c=>c.id!=='my-websites')).entries.map(e=>e.id),['keep']);
});
test('sections survive exports and CSV neutralizes formulas',()=>{
 assert.equal(rows([entry],[myWebsites])[0][2],'Admin Area / Admin Email');
 assert.equal(rows([entry],[myWebsites])[1][3],'000123');
 assert.equal(csvCell('=1+1'),'"\'=1+1"');
});
test('new fields and icons survive encrypted persistence',async()=>{
 const key=await keys('disposable-test-password',encode(new Uint8Array(16)));
 const vault=emptyVault('Test');vault.entries=[{...entry,icon:'Globe'}];
 const saved=await seal(vault,key.key);assert.deepEqual(await unseal(saved,key.key),vault);
 const bad={...saved,cipher:encode(new Uint8Array(60))};await assert.rejects(()=>unseal(bad,key.key));
});
