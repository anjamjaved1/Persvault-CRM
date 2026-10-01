'use client';
import {useEffect, useRef, useState} from 'react';
import {Dialog, DialogContent, DialogTitle, DialogDescription} from '@/components/ui/dialog';
import {BACKUP_MAX_BYTES, createBackup, openBackup, prepareRestore, type BackupPayload} from './backup';
import type {Vault} from './model';
export default function BackupManager({vault,vaultKey,save,disabled}:{vault:Vault;vaultKey:CryptoKey;save:(next:Vault)=>Promise<boolean>;disabled:boolean}) {
  const [open,setOpen]=useState(false), [password,setPassword]=useState(''), [confirmation,setConfirmation]=useState(''), [busy,setBusy]=useState(false), [message,setMessage]=useState(''), [preview,setPreview]=useState<BackupPayload|null>(null);
  const alive=useRef(true), operation=useRef<AbortController|null>(null);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;operation.current?.abort();};},[]);
  function start(){const controller=new AbortController();operation.current=controller;setBusy(true);setMessage('');return controller.signal;}
  async function exportBackup(){
    if(busy)return;
    if(password!==confirmation){setMessage('Backup passphrases must match.');return;}
    const signal=start();
    try {
      const raw=await createBackup(vault,vaultKey,password,async id=>{
        const r=await fetch('/api/documents?id='+encodeURIComponent(id),{cache:'no-store',signal});
        if(!r.ok)throw new Error('A document could not be backed up. No backup was downloaded.');
        return new Uint8Array(await r.arrayBuffer());
      });
      signal.throwIfAborted();
      const url=URL.createObjectURL(new Blob([raw],{type:'application/json'})), link=document.createElement('a');
      link.href=url;link.download='Persvault-'+new Date().toISOString().slice(0,10)+'.persvault';link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
      setMessage('Encrypted backup downloaded. Keep its passphrase separately.');setPassword('');setConfirmation('');
    }catch(e){if(alive.current)setMessage((e as Error).message);}finally{if(alive.current)setBusy(false);}
  }
  async function inspect(file:File|undefined){
    if(!file||busy)return;
    const signal=start();setPreview(null);
    try{
      if(file.size>BACKUP_MAX_BYTES)throw new Error('Choose a backup smaller than 64 MB.');
      const payload=await openBackup(await file.text(),password);signal.throwIfAborted();setPreview(payload);setPassword('');setConfirmation('');
    }catch(e){if(alive.current)setMessage((e as Error).message);}finally{if(alive.current)setBusy(false);}
  }
  async function restore(){
    if(!preview||busy)return;
    const signal=start();const uploaded:string[]=[];let saving=false;
    try{
      const next=await prepareRestore(vault,preview,vaultKey,async(id,bytes)=>{
        signal.throwIfAborted();uploaded.push(id);
        const r=await fetch('/api/documents?id='+id,{method:'PUT',headers:{'Content-Type':'application/octet-stream'},body:new Blob([new Uint8Array(bytes)]),signal});
        if(!r.ok)throw new Error('Document restore failed. Existing records were preserved.');
      });
      signal.throwIfAborted();saving=true;
      if(!await save(next))throw new Error('Restore could not be confirmed. Lock and sign in again to check before retrying.');
      if(alive.current){setPreview(null);setMessage('Backup records and documents added. Existing records and profile were preserved.');}
    }catch(e){
      // Never delete objects after a save request: its outcome may be ambiguous offline.
      if(!saving)await Promise.allSettled(uploaded.map(id=>fetch('/api/documents?id='+id,{method:'DELETE'})));
      if(alive.current)setMessage((e as Error).message);
    }finally{if(alive.current)setBusy(false);}
  }
  return <>
    <button className="button subtle" disabled={disabled} onClick={()=>setOpen(true)}>Encrypted backup</button>
    <Dialog open={open} onOpenChange={value=>{if(!busy){setOpen(value);setPreview(null);setPassword('');setConfirmation('');setMessage('');}}}>
      <DialogContent>
        <DialogTitle>Encrypted backup and restore</DialogTitle>
        <DialogDescription>Includes saved records, category templates and document images. Unsaved edits are excluded. Use a separate passphrase of at least 12 characters; losing it makes this backup unreadable.</DialogDescription>
        <label>Backup passphrase<input className="input" type="password" autoComplete="new-password" value={password} disabled={busy} onChange={e=>setPassword(e.target.value)}/></label>
        <label>Confirm passphrase for a new backup<input className="input" type="password" autoComplete="new-password" value={confirmation} disabled={busy} onChange={e=>setConfirmation(e.target.value)}/></label>
        <button className="button primary" disabled={busy||password.length<12} onClick={()=>void exportBackup()}>Download encrypted backup</button>
        <label>Open an existing backup<input type="file" accept=".persvault,application/json" disabled={busy||!password} onChange={e=>{void inspect(e.target.files?.[0]);e.target.value='';}}/></label>
        {preview&&<section>
          <p>{preview.vault.categories.length} categories, {preview.vault.entries.length} records and {Object.keys(preview.documents).length} images will be added as separate copies. Names and ordering are preserved. Your current profile stays unchanged. Repeated imports create duplicates.</p>
          <button className="button primary" disabled={busy} onClick={()=>void restore()}>Confirm: add these records</button>
          <button className="button subtle" disabled={busy} onClick={()=>setPreview(null)}>Cancel import</button>
        </section>}
        <output aria-live="polite">{busy?'Processing encrypted backup…':message}</output>
        <p className="auth-note">Up to 32 MB of backup content. This does not reset a login password or PIN. Keep database and private storage backups for operational disaster recovery.</p>
      </DialogContent>
    </Dialog>
  </>;
}

