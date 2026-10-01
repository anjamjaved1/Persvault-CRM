import {decode, encode, keys, type Vault} from './model.ts';
export const BACKUP_MAX_BYTES = 64 * 1024 * 1024;
export type BackupPayload = {vault: Vault; documents: Record<string, string>};
const fail = (): never => {throw new Error('Invalid or unsupported Persvault backup.');};
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === 'string';
const unique = (items: {id: string}[]) => new Set(items.map(x => x.id)).size === items.length;
export function validateBackup(value: unknown): asserts value is BackupPayload {
  if (!object(value) || !object(value.vault) || !object(value.documents)) fail();
  const {vault, documents} = value as unknown as BackupPayload;
  if (!Array.isArray(vault.categories) || !Array.isArray(vault.entries) || !object(vault.profile) || !text(vault.profile.name) || !text(vault.profile.photo)) fail();
  for (const c of vault.categories) {
    if (!object(c) || !text(c.id) || !c.id || !text(c.name) || !text(c.icon) || !Array.isArray(c.fields) || !c.fields.every(text)) fail();
    if (c.parentId !== undefined && !text(c.parentId)) fail();
    if (c.fieldGroups !== undefined && (!object(c.fieldGroups) || !Object.values(c.fieldGroups).every(text))) fail();
    if (c.templateFields !== undefined && (!Array.isArray(c.templateFields) || !c.templateFields.every(f => object(f) && text(f.name) && (f.group === undefined || text(f.group))))) fail();
    if (c.imageHeading !== undefined && !text(c.imageHeading)) fail();
  }
  if (!vault.entries.every(e => object(e) && text(e.id)) || !unique(vault.categories) || !unique(vault.entries)) fail();
  const categories = new Map(vault.categories.map(c => [c.id, c]));
  for (const c of vault.categories) if (c.parentId && (!categories.has(c.parentId) || categories.get(c.parentId)?.parentId || c.parentId === c.id)) fail();
  const referenced = new Set<string>();
  for (const e of vault.entries) {
    if (!object(e) || !text(e.id) || !e.id || !text(e.title) || !text(e.updated) || !categories.has(e.category) || !Array.isArray(e.fields)) fail();
    if (e.icon !== undefined && !text(e.icon)) fail();
    for (const f of e.fields) if (!object(f) || !text(f.id) || !text(f.name) || !text(f.value) || (f.group !== undefined && !text(f.group))) fail();
    if (!unique(e.fields)) fail();
    if (e.documents !== undefined && !Array.isArray(e.documents)) fail();
    for (const d of e.documents || []) {
      if (!object(d) || !text(d.id) || !text(d.name) || !['image/png','image/jpeg','image/webp'].includes(d.type) || !Number.isInteger(d.size) || d.size < 0 || d.size > 5 * 1024 * 1024) fail();
      if (!Object.hasOwn(documents, d.id) || !text(documents[d.id]) || decode(documents[d.id]).length !== d.size) fail();
      referenced.add(d.id);
    }
  }
  if (Object.keys(documents).some(id => !referenced.has(id))) fail();
}
export async function createBackup(vault: Vault, vaultKey: CryptoKey, password: string, fetchDocument: (id: string) => Promise<Uint8Array>) {
  if (password.length < 12) throw new Error('Use a backup passphrase of at least 12 characters.');
  const documents: Record<string, string> = Object.create(null);
  let total = new TextEncoder().encode(JSON.stringify(vault)).length;
  for (const d of vault.entries.flatMap(e => e.documents || [])) {
    if (Object.hasOwn(documents, d.id)) continue;
    total += Math.ceil(d.size / 3) * 4;
    if (total > BACKUP_MAX_BYTES / 2) throw new Error('Backup exceeds the 32 MB content limit.');
    const bytes = await fetchDocument(d.id);
    const plain = new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},vaultKey,bytes.slice(12)));
    documents[d.id] = encode(plain);
  }
  const payload = {vault, documents}; validateBackup(payload);
  const salt = encode(crypto.getRandomValues(new Uint8Array(16)));
  const {key} = await keys(password, salt), iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = new TextEncoder().encode(JSON.stringify(payload));
  if (plain.length > BACKUP_MAX_BYTES / 2) throw new Error('Backup exceeds the 32 MB content limit.');
  const cipher = await crypto.subtle.encrypt({name:'AES-GCM',iv},key,plain);
  return JSON.stringify({format:'persvault-backup',version:1,salt,iv:encode(iv),cipher:encode(new Uint8Array(cipher))});
}
export async function openBackup(raw: string, password: string): Promise<BackupPayload> {
  if (raw.length > BACKUP_MAX_BYTES) throw new Error('Backup exceeds the 64 MB file limit.');
  let envelope;
  try {envelope = JSON.parse(raw);} catch {return fail();}
  if (!object(envelope) || envelope.format !== 'persvault-backup' || envelope.version !== 1 || !text(envelope.salt) || !text(envelope.iv) || !text(envelope.cipher)) return fail();
  if (decode(envelope.salt).length !== 16 || decode(envelope.iv).length !== 12) return fail();
  const {key} = await keys(password, envelope.salt);
  let payload;
  try {
    const plain = await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(envelope.iv)},key,decode(envelope.cipher));
    payload = JSON.parse(new TextDecoder().decode(plain));
  } catch {throw new Error('Wrong backup passphrase or damaged backup.');}
  validateBackup(payload); return payload;
}
// Additive import: fresh identities prevent overwrites; the current profile stays intact.
export async function prepareRestore(current: Vault, payload: BackupPayload, key: CryptoKey, upload: (id: string, bytes: Uint8Array) => Promise<void>): Promise<Vault> {
  validateBackup(payload);
  const categoryIds = new Map(payload.vault.categories.map(c => [c.id, crypto.randomUUID()]));
  const documentIds = new Map(Object.keys(payload.documents).map(id => [id, crypto.randomUUID()]));
  const next = {...current,
    categories:[...current.categories,...payload.vault.categories.map(c => ({...c,id:categoryIds.get(c.id)!,...(c.parentId ? {parentId:categoryIds.get(c.parentId)!} : {})}))],
    entries:[...current.entries,...payload.vault.entries.map(e => ({...e,id:crypto.randomUUID(),category:categoryIds.get(e.category)!,fields:e.fields.map(f => ({...f,id:crypto.randomUUID()})),...(e.documents ? {documents:e.documents.map(d => ({...d,id:documentIds.get(d.id)!}))} : {})}))],
  };
  // Check the existing server vault limit before uploading any objects.
  if (Math.ceil((new TextEncoder().encode(JSON.stringify(next)).length + 16) / 3) * 4 > 1800000) throw new Error('Restored records would exceed this vault’s size limit.');
  for (const [id, data] of Object.entries(payload.documents)) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,decode(data)));
    const bytes = new Uint8Array(12 + cipher.length); bytes.set(iv); bytes.set(cipher,12);
    await upload(documentIds.get(id)!, bytes);
  }
  return next;
}
