'use client';
import {useEffect,useRef,useState} from 'react';
import {Upload,Trash2,Download,Eye,EyeOff} from 'lucide-react';
import type {Entry} from './model';
type Document = NonNullable<Entry['documents']>[number];
export default function DocumentImages({documents=[],vaultKey,onChange,onUploaded,onBusyChange,heading='Document images'}: {documents?:Document[];vaultKey:CryptoKey;onChange?:(documents:Document[])=>void;onUploaded?:(id:string)=>void;onBusyChange?:(busy:boolean)=>void;heading?:string}) {
  const [selected,setSelected]=useState(''),[url,setUrl]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[visible,setVisible]=useState(true);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const current=documents.find(d=>d.id===selected)||documents[0];
  useEffect(()=>{
    let cancelled=false,objectUrl='';setUrl('');setError('');
    if(current && visible) void (async()=>{
      try {
        const response=await fetch('/api/documents?id='+current.id,{cache:'no-store'});
        if(!response.ok)throw new Error('Unable to open document. Sign in again if your session expired.');
        const bytes=new Uint8Array(await response.arrayBuffer());
        const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},vaultKey,bytes.slice(12));
        if(cancelled)return;
        objectUrl=URL.createObjectURL(new Blob([data],{type:current.type}));setUrl(objectUrl);
      } catch(e){if(!cancelled)setError((e as Error).message);}
    })();
    return()=>{cancelled=true;if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[current?.id,vaultKey,visible]);
  async function upload(file:File|undefined){
    if(!file || busy)return;setBusy(true);onBusyChange?.(true);setError('');let id='';
    try {
      if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5*1024*1024)throw new Error('Choose a PNG, JPEG or WebP image up to 5 MB.');
      if(documents.length>=20)throw new Error('Maximum 20 document images per entry.');
      const bitmap=await createImageBitmap(file);const pixels=bitmap.width*bitmap.height;bitmap.close();
      if(pixels>32000000)throw new Error('Image dimensions are too large. Use an image below 32 megapixels.');
      const iv=crypto.getRandomValues(new Uint8Array(12));
      const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},vaultKey,await file.arrayBuffer()));
      if(!mounted.current)return;
      id=crypto.randomUUID();
      const body=new Uint8Array(12+encrypted.length);body.set(iv);body.set(encrypted,12);
      const response=await fetch('/api/documents?id='+id,{method:'PUT',headers:{'Content-Type':'application/octet-stream'},body});
      if(!response.ok)throw new Error(((await response.json()) as {error?:string}).error||'Upload failed.');
      if(!mounted.current){void fetch('/api/documents?id='+id,{method:'DELETE'}).catch(()=>{});return;}
      onUploaded?.(id);onChange?.([...documents,{id,name:file.name.slice(0,200),type:file.type,size:file.size}]);setSelected(id);
    }catch(e){if(mounted.current)setError((e as Error).message);}
    finally{if(mounted.current){setBusy(false);onBusyChange?.(false);}}
  }
  return <section className="document-area" aria-label={heading}>
    <div className="document-heading"><h3>{heading}</h3>
      {onChange&&<label className="button subtle upload-control"><Upload size={16}/>{busy?'Uploading...':'Upload image'}<input disabled={busy} type="file" accept="image/png,image/jpeg,image/webp" aria-label="Upload document image" onChange={e=>{void upload(e.target.files?.[0]);e.target.value='';}}/></label>}
    </div>
    {onChange&&<p className="auth-note">PNG, JPEG or WebP, up to 5 MB each. Save the entry after uploading.</p>}
    <div className="document-list">{documents.map(d=><div className="document-row" key={d.id}>
      <button type="button" className={d.id===current?.id?'document-selected':''} onClick={()=>{setSelected(d.id);setVisible(true);}}>{d.name}<small>{Math.ceil(d.size/1024)} KB</small></button>
      {onChange&&<button disabled={busy} type="button" className="icon-button" aria-label={'Remove '+d.name} title="Remove image from entry" onClick={()=>onChange(documents.filter(x=>x.id!==d.id))}><Trash2 size={16}/></button>}
    </div>)}</div>
    {current&&<div className="document-controls"><button type="button" className="button subtle" onClick={()=>setVisible(v=>!v)}>{visible?<EyeOff size={16}/>:<Eye size={16}/>} {visible?'Hide image':'Show image'}</button>{url&&<a className="button subtle" href={url} download={current.name}><Download size={16}/>Download original</a>}</div>}
    {error&&<p role="alert" className="document-error">{error}</p>}
    {current&&visible&&!url&&!error&&<p role="status">Opening encrypted image...</p>}
    {url&&visible&&<img className="document-preview" src={url} alt={current?.name}/>}
    {!documents.length&&<p className="auth-note">No document images.</p>}
  </section>;
}
