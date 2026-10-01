import {readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const settings=JSON.parse(readFileSync(process.env.FOLIO_SETTINGS_FILE||path.join(root,'deployment.settings.json'),'utf8'));
if(!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(settings.documentBucketName||''))throw new Error('Create a private R2 bucket and set documentBucketName.');
if(!/^[a-z][a-z0-9-]{1,61}[a-z0-9]$/.test(settings.workerName)||!/^[\w-]+$/.test(settings.databaseName))throw new Error('Enter valid workerName and databaseName.');
if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(settings.databaseId)||settings.databaseId==='00000000-0000-4000-8000-000000000000')throw new Error('Create your D1 database and set its real databaseId first.');
if(settings.customDomain&&(!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(settings.customDomain)||settings.customDomain.endsWith('example.com')))throw new Error('Set customDomain to your actual hostname, or an empty string for workers.dev.');
function run(script,args){const result=spawnSync(process.execPath,[path.join(root,'node_modules',script),...args],{cwd:root,stdio:'inherit',env:{...process.env,FOLIO_SELF_HOST:'1'}});if(result.status!==0)process.exit(result.status||1);}
run('vinext/dist/cli.js',['build']);
const config=JSON.parse(readFileSync(path.join(root,'dist/server/wrangler.json'),'utf8'));
config.name=settings.workerName;delete config.topLevelName;
config.d1_databases=[{binding:'DB',database_name:settings.databaseName,database_id:settings.databaseId,migrations_dir:'../../drizzle'}];
config.r2_buckets=[{binding:'FILES',bucket_name:settings.documentBucketName}];
config.workers_dev=!settings.customDomain;
if(settings.customDomain)config.routes=[{pattern:settings.customDomain,custom_domain:true}];else delete config.routes;
writeFileSync(path.join(root,'dist/server/wrangler.selfhost.json'),JSON.stringify(config,null,2));
console.log('Prepared dist/server/wrangler.selfhost.json');
if(process.argv.includes('--deploy')){
 run('wrangler/bin/wrangler.js',['d1','migrations','apply','DB','--remote','--config','dist/server/wrangler.selfhost.json']);
 run('wrangler/bin/wrangler.js',['deploy','--config','dist/server/wrangler.selfhost.json']);
}
