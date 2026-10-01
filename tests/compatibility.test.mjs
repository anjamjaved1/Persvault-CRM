import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {keys,unseal,encode} from '../app/model.ts';
void test('legacy PBKDF2 split and AES-GCM fixture remain compatible',async()=>{
 const derived=await keys('compatibility-test-password',encode(new Uint8Array(16).fill(7)));
 assert.equal(derived.proof,'G3ecXvBSnELZaWkr/uVbBh/igBX21iq2oBVuzh8R/FE=');
 const fixture={iv:'AwMDAwMDAwMDAwMD',cipher:'TivxtDUh03zMdwUFKxc3/w07dH1Wa4pmJLIlDaM/vxfmoZXdJZ/LwGC2CCpCxBCnOJfvNsuq1PBcTHXiFt7R6KaTPhE70RCXFwRcZdZeI1kJkZkz6AZB2Sp9WSd7vVkJudMan9CpfgLa'};
 assert.deepEqual(await unseal(fixture,derived.key),{categories:[],entries:[],profile:{name:'Legacy',photo:''},templateVersion:5});
});
void test('released SQL migrations remain byte-for-byte unchanged',()=>{
 for(const [file,hash] of Object.entries({'0000_true_ares.sql':'7731b0c5717718423412363a50134b6dbb4f8a58a85ab5841b36d60196f1b42b','0001_blushing_lady_bullseye.sql':'efa2e980381128503f6cf9bd1bedebf81bd8c92bb36742dab410f9ea8d8b261c'}))assert.equal(createHash('sha256').update(readFileSync(new URL('../drizzle/'+file,import.meta.url))).digest('hex'),hash);
});

