import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('.',import.meta.url));
const args=process.argv.slice(2);
if(args.length && (args.length!==2 || args[0]!=='--settings'))throw new Error('Usage: node configure-web.mjs [--settings PATH]');
const settings=JSON.parse(readFileSync(args[1]?path.resolve(args[1]):path.join(root,'deployment.settings.json'),'utf8'));
if(!settings || typeof settings!=='object' || Array.isArray(settings))throw new Error('Settings must be a JSON object.');
const allowed=new Set(['workerName','databaseName','databaseId','documentBucketName','customDomain','accountId']);
for(const key of Object.keys(settings))if(!allowed.has(key))throw new Error('Unknown web setting: '+key);
for(const key of allowed)if(settings[key]!==undefined && typeof settings[key]!=='string')throw new Error(key+' must be text.');
if(!/^[a-z][a-z0-9-]{1,61}[a-z0-9]$/.test(settings.workerName||''))throw new Error('Enter a valid lowercase workerName.');
if(!/^[\w-]+$/.test(settings.databaseName||''))throw new Error('Enter the exact D1 databaseName.');
if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(settings.databaseId||'') || ['00000000-0000-4000-8000-000000000000','00000000-0000-0000-0000-000000000000'].includes(settings.databaseId))throw new Error('Set your real D1 databaseId first.');
const bucket=settings.documentBucketName||'';
if(!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket)||bucket.startsWith('xn--')||bucket.endsWith('-s3alias')||bucket.endsWith('--ol-s3'))throw new Error('Enter a valid private R2 documentBucketName.');
const hostname=settings.customDomain||'';
if(hostname && (hostname.length>253 || hostname.split('.').length<2 || hostname.split('.').some(p=>! /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(p)) || /(^|\.)example\.(com|org|net)$|\.example$|\.invalid$/i.test(hostname)))throw new Error('customDomain must be your real hostname without https:// or a path, or empty for workers.dev.');
if(settings.accountId && !/^[0-9a-f]{32}$/i.test(settings.accountId))throw new Error('accountId must be the 32-character Cloudflare account ID or empty.');
for(const file of ['dist/server/index.js','dist/client','drizzle/0000_true_ares.sql','drizzle/0001_blushing_lady_bullseye.sql'])if(!existsSync(path.join(root,file)))throw new Error('Missing package component: '+file);
const config={
  name:settings.workerName,compatibility_date:'2026-05-15',compatibility_flags:['nodejs_compat'],
  main:'index.js',no_bundle:true,rules:[{type:'ESModule',globs:['**/*.js','**/*.mjs']}],
  assets:{directory:'../client'},observability:{enabled:true},
  d1_databases:[{binding:'DB',database_name:settings.databaseName,database_id:settings.databaseId,migrations_dir:'../../drizzle'}],
  r2_buckets:[{binding:'FILES',bucket_name:bucket}],workers_dev:!hostname,preview_urls:false,
  ...(hostname?{routes:[{pattern:hostname,custom_domain:true}]}:{}),
  ...(settings.accountId?{account_id:settings.accountId}:{})
};
writeFileSync(path.join(root,'dist/server/wrangler.deploy.json'),JSON.stringify(config,null,2)+'\n');
console.log('Configuration prepared. Inspect dist/server/wrangler.deploy.json, then run npm run check. No remote changes made.');
