'use client';
import { useState, useRef, useEffect, Fragment } from 'react';
import InstallApp from './install-app';
import BackupManager from './backup-manager';
import {IDLE_MS,idleExpired,pinProof} from './security';
import DocumentImages from './document-images';
import {fieldPlaceholder,titlePlaceholder,sectionPlaceholder,categoryPlaceholder} from './placeholders';
import {Tabs, TabsList, TabsTrigger, TabsContent} from '@/components/ui/tabs';
import {Checkbox} from '@/components/ui/checkbox';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
} from '@/components/ui/alert-dialog';
import {
  Mail,
  ContactRound,
  Layers,
  MessagesSquare,
  Landmark,
  Globe,
  Building2,
  Folder,
  ShieldCheck,
  Plus,
  Copy,
  Eye,
  EyeOff,
  Download,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  Settings2,
  LogOut,
  ChevronRight,
  LockKeyhole,
  Upload,
  Check,
  ArrowLeft,
  Search,
  X,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import {
  Sidebar,
  SidebarProvider,
  SidebarContent,
  SidebarHeader,
  SidebarFooter,
  SidebarTrigger,
} from '@/components/ui/sidebar';
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from '@/components/ui/tooltip';
import {
  type Vault,
  type Entry,
  type Category,
  emptyVault,
  keys,
  seal,
  unseal,
  encode,
  upgradeVault,
  matchesEntry,
  retainCategories,
  categoryScope,
  createSubcategory,
  addSection,
  renameSection,
} from './model';
const icons = {
  ContactRound,
  Mail,
  Layers,
  MessagesSquare,
  Landmark,
  Globe,
  Building2,
  Folder,
  ShieldCheck,
};
function CategoryIcon({ icon }: { icon: string }) {
  const Icon = icons[icon as keyof typeof icons] || Folder;
  return icon.startsWith('data:image/') ? (
    <img className="category-image" src={icon} alt="" />
  ) : (
    <Icon size={20} />
  );
}
function IconButton({
  label,
  onClick,
  children,
  disabled = false,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            className="icon-button"
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
async function api(action: string, data?: unknown) {
  const r = await fetch('/api/vault' + (action ? '?action=' + action : ''), {
    method: data ? 'POST' : 'GET',
    headers: data ? { 'Content-Type': 'application/json' } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  });
  const body = (await r.json()) as {
    error?: string;
    salt: string;
    iv: string;
    cipher: string;
    revision: number;
    needsPin?: boolean;
    setup?: boolean;
    pinSalt?: string;
  };
  if (!r.ok) throw new Error(body.error || 'Unable to complete this request.');
  return body;
}
export default function Workspace() {
  const [vault, setVault] = useState<Vault | null>(null),
    [saveTemplate,setSaveTemplate]=useState(false),
    [categoryQuery, setCategoryQuery] = useState(''),
    [globalQuery, setGlobalQuery] = useState(''),
    [searchOpen, setSearchOpen] = useState(false),
    [categoryToRemove, setCategoryToRemove] = useState<Category | null>(null),
    [category, setCategory] = useState('email'),
    [selected, setSelected] = useState(''),
    [draft, setDraft] = useState<Entry | null>(null),
    [documentBusy,setDocumentBusy] = useState(false),
    [discardDraft, setDiscardDraft] = useState(false),
    [expanded, setExpanded] = useState<Record<string, boolean>>({}),
    [pinStage,setPinStage] = useState<'setup'|'verify'|null>(null),
    [hidden, setHidden] = useState<Record<string, boolean>>({auth:true}),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [authMode, setAuthMode] = useState('login'),
    [manager, setManager] = useState(false),
    [profile, setProfile] = useState(false),
    [remove, setRemove] = useState(false),
    [catDraft, setCatDraft] = useState<Category[]>([]),
    [profileDraft, setProfileDraft] = useState({ name: '', photo: '' });
  const vaultKey = useRef<CryptoKey | null>(null),
    stagedDocuments=useRef<string[]>([]),
    epoch = useRef(0),
    pending = useRef<{identity:string;proof:string;key:CryptoKey;salt:string;registration?:Record<string,unknown>}|null>(null),
    revision = useRef(0),
    saving = useRef(false);
  const active = vault?.categories.find((c) => c.id === category),
    parentCategory = vault?.categories.find(c => c.id === active?.parentId) || active,
    allEntries = vault?.entries.filter((e) => categoryScope(vault.categories, category).has(e.category)) || [],
    entries = allEntries.filter((e) => matchesEntry(e, vault?.categories.find(c => c.id === e.category), categoryQuery)),
    entry = allEntries.find((e) => e.id === selected);
  const globalEntries =
    vault?.entries.filter((e) =>
      matchesEntry(
        e,
        vault.categories.find((c) => c.id === e.category),
        globalQuery,
      ),
    ) || [];
  const globalCategories =
    vault?.categories.filter((c) =>
      c.name
        .toLocaleLowerCase()
        .includes(globalQuery.trim().toLocaleLowerCase()),
    ) || [];
  useEffect(() => {
    setCategoryQuery('');
  }, [category]);
  useEffect(() => {
    if (!vault && !pinStage) return;
    let last = Date.now();
    const check = () => {if (idleExpired(last,Date.now())) void logout(true);};
    const activity = () => {if (idleExpired(last,Date.now())) {void logout(true); return;} if (!document.hidden) last=Date.now();};
    const events = ['pointerdown','keydown','wheel','touchstart'];
    events.forEach(name => window.addEventListener(name,activity,{passive:true}));
    document.addEventListener('visibilitychange',check);
    window.addEventListener('focus',check);
    const timer=window.setInterval(check,1000);
    return () => {clearInterval(timer);events.forEach(name => window.removeEventListener(name,activity));document.removeEventListener('visibilitychange',check);window.removeEventListener('focus',check);};
  }, [!!vault,pinStage]);
  useEffect(() => {
    if(!draft)setDocumentBusy(false);
  },[!!draft]);
  useEffect(() => {
    if (!draft) return;
    const warn = (event: BeforeUnloadEvent) => {event.preventDefault(); event.returnValue = '';};
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [!!draft]);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(''), 6000);
    return () => clearTimeout(t);
  }, [message]);
  async function save(next: Vault) {
    if (saving.current || !vaultKey.current) return false;
    saving.current = true;
    setBusy(true);
    const started=epoch.current;
    try {
      const encrypted = await seal(next, vaultKey.current);
      const result = await api('save', {
        ...encrypted,
        revision: revision.current,
      });
      if (started !== epoch.current) return false;
      const kept=new Set(next.entries.flatMap(e=>(e.documents||[]).map(d=>d.id)));
      const removed=[...(vault?.entries.flatMap(e=>e.documents||[])||[]).map(d=>d.id),...stagedDocuments.current].filter(id=>!kept.has(id));
      stagedDocuments.current=[];
      removed.forEach(id=>{void fetch('/api/documents?id='+id,{method:'DELETE'}).catch(()=>{});});
      revision.current = result.revision;
      setVault(next);
      setMessage('Changes saved');
      return true;
    } catch (e) {
      if (started === epoch.current) setMessage((e as Error).message);
      return false;
    } finally {
      if (started === epoch.current) {saving.current = false;setBusy(false);}
    }
  }
  async function authenticate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const f = new FormData(event.currentTarget);
    const form=event.currentTarget;
    const started=epoch.current;
    try {
      const identity = String(f.get('identity')).trim();
      const salt =
        authMode === 'register'
          ? encode(crypto.getRandomValues(new Uint8Array(16)))
          : (await api('salt', { identity })).salt;
      const derived = await keys(String(f.get('password')), salt);
      if (started !== epoch.current) return;
      if (authMode === 'register') {
        const initial = emptyVault(String(f.get('name')).trim());
        const registration = {
          identity,
          phone: String(f.get('phone') || ''),
          salt,
          proof: derived.proof,
          ...(await seal(initial, derived.key)),
        };
        pending.current={identity,proof:derived.proof,key:derived.key,salt:encode(crypto.getRandomValues(new Uint8Array(16))),registration};
        setPinStage('setup');
      } else {
        const result = await api('login', { identity, proof: derived.proof });
        if (started !== epoch.current) return;
        if (!result.needsPin) throw new Error('Security update required. Refresh and sign in again.');
        pending.current={identity,proof:derived.proof,key:derived.key,salt:result.pinSalt || encode(crypto.getRandomValues(new Uint8Array(16)))};
        setPinStage(result.setup ? 'setup' : 'verify');
      }
      form.reset();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function verifyPin(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const p=pending.current;if(!p || busy)return;
    const started=epoch.current;
    const form=event.currentTarget, data=new FormData(form), pin=String(data.get('pin'));
    setBusy(true);
    try {
      if(pinStage==='setup' && pin!==String(data.get('confirmPin')))throw new Error('PINs do not match.');
      const proof=await pinProof(pin,p.salt);
      if(started!==epoch.current)return;
      let result=await api(p.registration?'register':'login',{...p.registration,identity:p.identity,proof:p.proof,pinProof:proof,pinSalt:p.salt,enrollPin:pinStage==='setup'});
      if(started!==epoch.current)return;
      const original=await unseal(result,p.key), loaded=upgradeVault(original);
      if(loaded!==original){const migrated=await api('save',{...(await seal(loaded,p.key)),revision:result.revision});result={...result,revision:migrated.revision};}
      if(started!==epoch.current)return;
      vaultKey.current=p.key;revision.current=result.revision;pending.current=null;
      setVault(loaded);setCategory(loaded.categories.find(c=>!c.parentId)?.id||'');setPinStage(null);form.reset();setMessage('Vault unlocked');
    } catch(e) {if(started===epoch.current)setMessage((e as Error).message);}
    finally {if(started===epoch.current)setBusy(false);}
  }
  async function logout(automatic=false) {
    epoch.current++;
    pending.current=null;
    vaultKey.current = null;
    saving.current=false;
    setBusy(true);
    setPinStage(null);
    setExpanded({});
    setVault(null);
    setDraft(null);
    setDocumentBusy(false);
    setDiscardDraft(false);
    setManager(false);
    setProfile(false);
    setRemove(false);
    setSaveTemplate(false);
    setSelected('');
    setHidden({auth:true});
    setGlobalQuery('');
    setCategoryQuery('');
    setSearchOpen(false);
    setCatDraft([]);
    setProfileDraft({ name: '', photo: '' });
    setCategoryToRemove(null);
    setMessage(automatic ? 'Vault locked after 2 minutes of inactivity. Unsaved edits were discarded.' : 'Vault locked');
    const closing=epoch.current;
    await Promise.allSettled(stagedDocuments.current.splice(0).map(id=>fetch('/api/documents?id='+id,{method:'DELETE'})));
    try {await api('logout', {});} catch {} finally {if(closing===epoch.current)setBusy(false);}
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setMessage('Copied');
    } catch {
      setMessage('Clipboard unavailable. Select the text to copy it.');
    }
  }
  function createEntry() {
    if (!active) return;
    setDocumentBusy(false);
    setSaveTemplate(false);
    setDraft({
      id: crypto.randomUUID(),
      title: '',
      category: active.id,
      icon: active.icon,
      updated: new Date().toISOString(),
      fields: (active.templateFields||active.fields.map(name=>({name,group:active.fieldGroups?.[name]}))).map(({name,group}) => ({
        id: crypto.randomUUID(),
        name,
        value: '',
        group,
      })),
    });
  }
  async function imageFile(
    file: File | undefined,
    onDone: (s: string) => void,
  ) {
    if (!file) return;
    const started=epoch.current;
    if (
      !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
      file.size > 5000000
    ) {
      setMessage('Choose a PNG, JPEG or WebP image smaller than 5 MB.');
      return;
    }
    try {
      const bitmap=await createImageBitmap(file);
      const canvas=document.createElement('canvas');
      const scale=Math.min(1,256/Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const context=canvas.getContext('2d');if(!context)throw new Error('Image unavailable');
      context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
      if(started===epoch.current)onDone(canvas.toDataURL('image/webp',0.8));
    } catch {if(started===epoch.current)setMessage('This image could not be opened. Try another PNG, JPEG or WebP.');}
  }
  async function exportData(scope: Entry[], name: string, format: string) {
    if (!vault) return;
    try {
      const { download } = await import('./exports');
      await download(scope, vault.categories, name, format);
      setMessage('Export downloaded');
    } catch {
      setMessage('Export failed. Please try again.');
    }
  }
  function Export({
    scope,
    name,
    label = 'Export',
  }: {
    scope: Entry[];
    name: string;
    label?: string;
  }) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger className="button subtle" disabled={!scope.length}>
          <Download size={16} />
          {label}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {['Excel', 'CSV', 'PDF'].map((format) => (
            <DropdownMenuItem
              key={format}
              onClick={() => exportData(scope, name, format)}
            >
              {format}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  useEffect(() => {
    const context = (document as any).modelContext;
    if (!context?.registerTool || !vault) return;
    const controller = new AbortController();
    Promise.resolve(
      context.registerTool(
        {
          name: 'open_crm_category',
          description:
            'Open a CRM category by its name. Does not return credentials.',
          inputSchema: {
            type: 'object',
            properties: { name: { type: 'string' } },
            required: ['name'],
            additionalProperties: false,
          },
          annotations: { readOnlyHint: false },
          execute(input: unknown) {
            const name = (input as { name?: unknown })?.name;
            if (typeof name !== 'string')
              throw new Error('Category name is required');
            const found = vault.categories.find(
              (c) => c.name.toLowerCase() === name.toLowerCase(),
            );
            if (!found) throw new Error('Category not found');
            setCategory(found.id);
            setSelected('');
            return { category: found.name };
          },
        },
        { signal: controller.signal },
      ),
    ).catch(() => {});
    return () => controller.abort();
  }, [vault]);
  return (
    <TooltipProvider>
      <div className="app">
        {!vault ? (
          <main className="auth-page">
            <header className="auth-brand">
              <img className="persvault-logo header-logo" src="/persvault-logo.webp" alt="Persvault" width={559} height={128}/>
              <InstallApp/>

            </header>
            {pinStage ? <section className="auth-main">
              <div className="auth-heading"><span className="eyebrow">SECOND VERIFICATION STEP</span><h1>{pinStage==='setup'?'Set security PIN':'Verify security PIN'}</h1></div>
              <form className="auth-form" onSubmit={verifyPin}>
                <label>Security PIN<input name="pin" placeholder={pinStage==='setup'?'Choose an 8-12 digit security PIN':'Enter your security PIN'} type="password" inputMode="numeric" pattern="[0-9]{8,12}" minLength={8} maxLength={12} required autoComplete="off" autoFocus disabled={busy}/></label>
                {pinStage==='setup'&&<><label>Confirm PIN<input name="confirmPin" placeholder="Re-enter your new security PIN" type="password" inputMode="numeric" pattern="[0-9]{8,12}" minLength={8} maxLength={12} required autoComplete="off" disabled={busy}/></label><p className="auth-note">Use 8 to 12 digits, different from your password. Keep it safe: self-service PIN recovery is not available.</p></>}
                <button className="button primary" disabled={busy}>{busy?'Verifying...':pinStage==='setup'?'Set PIN and unlock':'Unlock vault'}</button>
                <button type="button" className="button subtle" disabled={busy} onClick={()=>void logout()}>Back to sign in</button>
              </form>
            </section> : <>
            <section className="auth-main">
              <div className="auth-heading">
                <span className="eyebrow">YOUR ACCOUNT WORKSPACE</span>
                <h1>
                  {authMode === 'login'
                    ? 'Welcome back.'
                    : 'Create your account.'}
                </h1>
                <p>
                  {authMode === 'login'
                    ? 'Sign in to your personal vault.'
                    : 'One private workspace for your accounts.'}
                </p>
              </div>
              <form onSubmit={authenticate} className="auth-form">
                {authMode === 'register' && (
                  <label>
                    Full name
                    <input
                      required
                      name="name"
                      placeholder="Your full name"
                      autoComplete="name"
                      maxLength={100}
                    />
                  </label>
                )}
                <label>
                  {authMode === 'register' ? 'Email' : 'Email or phone'}
                  <input
                    required
                    name="identity"
                    placeholder={authMode==='register'?'you@example.com':'Email address or international phone number'}
                    type={authMode === 'register' ? 'email' : 'text'}
                    autoComplete="username"
                    maxLength={254}
                  />
                </label>
                {authMode === 'register' && (
                  <label>
                    Phone number (optional)
                    <input
                      name="phone"
                      type="tel"
                      placeholder="Phone number with +country code"
                      autoComplete="tel"
                    />
                  </label>
                )}
                <label>
                  Password
                  <div className="input-controls">
                    <input
                      required
                      name="password"
                      placeholder={authMode==='register'?'Create a password (at least 12 characters)':'Enter your vault password'}
                      type={hidden.auth ? 'password' : 'text'}
                      minLength={12}
                      maxLength={256}
                      autoComplete={
                        authMode === 'register'
                          ? 'new-password'
                          : 'current-password'
                      }
                    />
                    <IconButton
                      label={hidden.auth ? 'Show password' : 'Hide password'}
                      onClick={() =>
                        setHidden({ ...hidden, auth: !hidden.auth })
                      }
                    >
                      {hidden.auth ? <EyeOff size={18} /> : <Eye size={18} />}
                    </IconButton>
                  </div>
                </label>
                {authMode === 'register' && (
                  <p className="auth-note">
                    Use at least 12 characters. Keep your password safe: it
                    unlocks your encrypted records and cannot be recovered.
                  </p>
                )}
                <button className="button primary auth-submit" disabled={busy}>
                  {busy
                    ? 'Please wait...'
                    : authMode === 'login'
                      ? 'Sign in'
                      : 'Create account'}
                  <ChevronRight size={18} />
                </button>
              </form>
              <p className="auth-switch">
                {authMode === 'login'
                  ? 'New to Persvault?'
                  : 'Already have an account?'}{' '}
                <button
                  disabled={busy}
                  onClick={() => {
                    setAuthMode(authMode === 'login' ? 'register' : 'login');
                    setMessage('');
                  }}
                >
                  {authMode === 'login' ? 'Create an account' : 'Sign in'}
                </button>
              </p>
              <div className="auth-foot">
                <LockKeyhole size={15} /> Encrypted personal vault
              </div>
            </section>
            </>}
            <footer className="auth-footer">
              <img className="persvault-logo footer-logo" src="/persvault-logo.webp" alt="Persvault" width={559} height={128}/><span>Your personal vault.</span>
            </footer>
          </main>
        ) : (
          <SidebarProvider>
            <Sidebar className="crm-sidebar">
              <SidebarHeader>
                <div className="brand">
                  <img className="persvault-logo sidebar-logo" src="/persvault-logo.webp" alt="Persvault" width={559} height={128}/>
                  <span className="workspace-label">CRM</span>
                </div>
                <div className="workspace-name">
                  <span className="workspace-avatar">
                    {vault.profile.name.charAt(0).toUpperCase()}
                  </span>
                  <div>
                    <strong>Personal workspace</strong>
                    <small>{vault.profile.name}</small>
                  </div>
                </div>
              </SidebarHeader>
              <SidebarContent>
                <div className="section-label">
                  CATEGORIES{' '}
                  <IconButton
                    label="Manage categories"
                    onClick={() => {
                      setCatDraft(structuredClone(vault.categories));
                      setManager(true);
                    }}
                  >
                    <Settings2 size={16} />
                  </IconButton>
                </div>
                <nav>
                  {vault.categories.filter(c => !c.parentId).map((c, i) => (
                    <Fragment key={c.id}>
                    <div className="category-nav-row">
                    <button
                      className={
                        'category-nav ' + (category === c.id ? 'active' : '')
                      }
                      key={c.id}
                      onClick={() => {
                        setCategory(c.id);
                        setSelected('');
                      }}
                    >
                      <span className={'category-symbol color-' + (i % 6)}>
                        <CategoryIcon icon={c.icon} />
                      </span>
                      <span>{c.name}</span>
                      <small>
                        {
                          vault.entries.filter((e) => categoryScope(vault.categories, c.id).has(e.category))
                            .length
                        }
                      </small>
                    </button>
                    {vault.categories.some(child=>child.parentId===c.id)&&<button type="button" className="category-expand icon-button" aria-label={(expanded[c.id]?'Collapse ':'Expand ')+c.name} aria-expanded={!!expanded[c.id]} aria-controls={'children-'+c.id} title={(expanded[c.id]?'Collapse ':'Expand ')+c.name} onClick={()=>setExpanded({...expanded,[c.id]:!expanded[c.id]})}><ChevronRight size={16} style={{transform:expanded[c.id]?'rotate(90deg)':'none'}}/></button>}
                    </div>
                    {expanded[c.id] && vault.categories.some(child => child.parentId === c.id) && (
                      <div id={'children-'+c.id} className="sidebar-subcategories" role="group" aria-label={c.name + ' subcategories'}>
                        {vault.categories.filter(child => child.parentId === c.id).map(child => (
                          <button key={child.id} className={'category-nav subcategory-nav ' + (category === child.id ? 'active' : '')}
                            aria-current={category === child.id ? 'page' : undefined}
                            onClick={() => {setCategory(child.id); setSelected('');}}>
                            <span className={'category-symbol color-' + (i % 6)}><CategoryIcon icon={child.icon}/></span>
                            <span>{child.name}</span>
                            <small>{vault.entries.filter(e => e.category === child.id).length}</small>
                          </button>
                        ))}
                      </div>
                    )}
                    </Fragment>
                  ))}
                </nav>
                <button
                  className="manage-link"
                  onClick={() => {
                    setCatDraft(structuredClone(vault.categories));
                    setManager(true);
                  }}
                >
                  <Plus size={16} /> Customize categories
                </button>
              </SidebarContent>
              <SidebarFooter>
                <div className="vault-status">
                  <ShieldCheck size={18} />
                  <div>
                    <strong>Your personal vault</strong>
                    <small>
                      {busy ? 'Saving changes...' : 'Encrypted storage'}
                    </small>
                  </div>
                </div>
                <Export
                  scope={vault.entries}
                  name="Persvault"
                  label="Export all records"
                />
              </SidebarFooter>
            </Sidebar>
            <div className="workspace-main">
              <header className="topbar">
                <IconButton label="Lock vault now" onClick={()=>void logout()}><LockKeyhole size={18}/></IconButton>
                <div className="breadcrumb">
                  <SidebarTrigger />
                  <span>Workspace</span>
                  <ChevronRight size={14} />
                  <strong>{active?.name || 'Records'}</strong>
                </div>
                <button
                  className="button subtle global-search-button"
                  onClick={() => setSearchOpen(true)}
                >
                  <Search size={17} />
                  <span>Search CRM</span>
                </button>
                <InstallApp/>
                <BackupManager vault={vault} vaultKey={vaultKey.current!} save={save} disabled={busy || !!draft || documentBusy}/>
                <button
                  className="profile-button"
                  onClick={() => {
                    setProfileDraft({ ...vault.profile });
                    setProfile(true);
                  }}
                  aria-label="Your profile"
                >
                  {vault.profile.photo ? (
                    <img src={vault.profile.photo} alt="Profile" />
                  ) : (
                    <span>{vault.profile.name.charAt(0).toUpperCase()}</span>
                  )}
                  <span className="profile-name">{vault.profile.name}</span>
                </button>
              </header>
              <section className="category-heading">
                <div>
                  <p className="eyebrow">ACCOUNT DIRECTORY</p>
                  <h1>
                    <CategoryIcon icon={active?.icon || 'Folder'} />
                    {parentCategory?.name}
                  </h1>
                  <p>
                    {allEntries.length}{' '}
                    {allEntries.length === 1 ? 'record' : 'records'}{' '}
                    <span className="dot" /> Personal workspace
                  </p>
                </div>
                <button
                  className="button primary"
                  onClick={createEntry}
                  disabled={!active || busy}
                >
                  <Plus size={18} />
                  New entry
                </button>
              </section>
              <Tabs className="category-tabs" value={category} onValueChange={value => {setCategory(String(value)); setSelected('');}}>
              {parentCategory && (
                <div className="subcategory-toolbar">
                  <div className="subcategory-scroll">
                    <TabsList variant="line" aria-label={parentCategory.name + ' subcategories'}>
                      <TabsTrigger value={parentCategory.id}>All entries</TabsTrigger>
                      {vault.categories.filter(c => c.parentId === parentCategory.id).map(c => (
                        <TabsTrigger key={c.id} value={c.id}><CategoryIcon icon={c.icon}/>{c.name}</TabsTrigger>
                      ))}
                    </TabsList>
                  </div>
                  <button className="button subtle" onClick={() => {
                    setCatDraft([...structuredClone(vault.categories), createSubcategory(parentCategory, vault.categories)]);
                    setManager(true);
                  }}><Plus size={16}/>Add subcategory</button>
                  <IconButton label="Edit or delete subcategories" onClick={() => {setCatDraft(structuredClone(vault.categories)); setManager(true);}}><Settings2 size={16}/></IconButton>
                </div>
              )}
              <TabsContent value={category}
                className={'record-workspace ' + (entry ? 'has-selection' : '')}
              >
                <section className="titles-pane">
                  <div className="pane-label">
                    Titles <span>{entries.length}</span>
                  </div>
                  <div className="search-input category-search">
                    <Search size={17} />
                    <input
                      aria-label="Search this category"
                      placeholder={'Search ' + (active?.name || 'this category')}
                      value={categoryQuery}
                      onChange={(e) => {
                        setCategoryQuery(e.target.value);
                        setSelected('');
                      }}
                    />
                    {categoryQuery && (
                      <IconButton
                        label="Clear category search"
                        onClick={() => setCategoryQuery('')}
                      >
                        <X size={16} />
                      </IconButton>
                    )}
                  </div>
                  {entries.length ? (
                    entries.map((e, i) => (
                      <button
                        className={
                          'record-title ' +
                          (e.id === selected ? 'selected' : '')
                        }
                        onClick={() => {
                          setSelected(e.id);
                          setHidden({});
                        }}
                        key={e.id}
                      >
                        <span className="serial">
                          <CategoryIcon
                            icon={e.icon || active?.icon || 'Folder'}
                          />
                        </span>
                        <div>
                          <strong>{e.title}</strong>
                          <small>
                            {new Date(e.updated).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </small>
                        </div>
                        <ChevronRight size={15} />
                      </button>
                    ))
                  ) : (
                    <div className="empty-titles">
                      <Folder size={24} />
                      <p>
                        {categoryQuery
                          ? 'No matching entries'
                          : 'No saved titles'}
                      </p>
                      <small>
                        {categoryQuery
                          ? 'Try another term or clear the search.'
                          : 'Your first entry starts here.'}
                      </small>
                    </div>
                  )}
                </section>
                <section className="detail-pane">
                  {entry ? (
                    <>
                      <header className="detail-heading">
                        <div>
                          <button
                            className="mobile-back"
                            onClick={() => setSelected('')}
                          >
                            <ArrowLeft size={16} />
                            Titles
                          </button>
                          <span className="record-category">
                            <CategoryIcon
                              icon={entry.icon || active?.icon || 'Folder'}
                            />
                            {active?.name}
                          </span>
                          <div className="preview-title">
                            <h2>
                              {hidden.recordTitle ? '••••••••' : entry.title}
                            </h2>
                            <IconButton
                              label="Show or hide title"
                              onClick={() =>
                                setHidden({
                                  ...hidden,
                                  recordTitle: !hidden.recordTitle,
                                })
                              }
                            >
                              {hidden.recordTitle ? (
                                <EyeOff size={15} />
                              ) : (
                                <Eye size={15} />
                              )}
                            </IconButton>
                            <IconButton
                              label="Copy title"
                              onClick={() => copy(entry.title)}
                            >
                              <Copy size={15} />
                            </IconButton>
                          </div>
                        </div>
                        <div className="record-actions">
                          <Export scope={[entry]} name={entry.title} />
                          <IconButton
                            label="Edit entry"
                            disabled={busy}
                            onClick={() => {setSaveTemplate(false);setDraft(structuredClone(entry));}}
                          >
                            <Pencil size={17} />
                          </IconButton>
                          <IconButton
                            label="Delete entry"
                            disabled={busy}
                            onClick={() => setRemove(true)}
                          >
                            <Trash2 size={17} />
                          </IconButton>
                        </div>
                      </header>
                      <div className="detail-subheading">
                        <span>ACCOUNT DETAILS</span>
                        <small>{entry.fields.length} fields</small>
                      </div>
                      {!!entry.documents?.length&&vaultKey.current&&<DocumentImages key={entry.id} documents={entry.documents} vaultKey={vaultKey.current} heading={vault.categories.find(c=>c.id===entry.category)?.imageHeading}/>}
                      <dl className="fields-preview">
                        {entry.fields.map((f, i) => (
                          <Fragment key={f.id}>
                            {f.group &&
                              f.group !== entry.fields[i - 1]?.group && (
                                <div className="field-group-heading">
                                  {f.group}
                                </div>
                              )}
                            <div className="preview-field">
                              <dt>{f.name}</dt>
                              <dd>
                                <span className={!f.value ? 'unset' : ''}>
                                  {hidden[f.id] ? (
                                    '••••••••'
                                  ) : /^https?:\/\/\S+$/i.test(f.value) ? (
                                    <a
                                      href={f.value}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                    >
                                      {f.value}
                                    </a>
                                  ) : (
                                    f.value || 'Not set'
                                  )}
                                </span>
                                <div className="field-actions">
                                  <IconButton
                                    label={
                                      hidden[f.id]
                                        ? 'Show ' + f.name
                                        : 'Hide ' + f.name
                                    }
                                    onClick={() =>
                                      setHidden({
                                        ...hidden,
                                        [f.id]: !hidden[f.id],
                                      })
                                    }
                                  >
                                    {hidden[f.id] ? (
                                      <EyeOff size={15} />
                                    ) : (
                                      <Eye size={15} />
                                    )}
                                  </IconButton>
                                  <IconButton
                                    label={'Copy ' + f.name}
                                    onClick={() => copy(f.value)}
                                  >
                                    <Copy size={15} />
                                  </IconButton>
                                </div>
                              </dd>
                            </div>
                          </Fragment>
                        ))}
                      </dl>
                    </>
                  ) : (
                    <div className="empty-detail">
                      <span className="empty-icon">
                        <CategoryIcon icon={active?.icon || 'Folder'} />
                      </span>
                      <h2>
                        {allEntries.length
                          ? 'Select a title'
                          : 'No ' + (active?.name.toLowerCase() || 'records') + ' entries yet'}
                      </h2>
                      <p>
                        {allEntries.length
                          ? 'Select an entry in ' + (active?.name || 'this category') + ' to view its details.'
                          : 'Add your first ' +
                            (active?.name.toLowerCase() || 'account') +
                            ' entry.'}
                      </p>
                      {!allEntries.length && (
                        <button
                          className="button primary"
                          disabled={busy}
                          onClick={createEntry}
                        >
                          <Plus size={17} />
                          New entry
                        </button>
                      )}
                    </div>
                  )}
                  <footer className="category-export">
                    <small>
                      {active?.name} / {allEntries.length} records
                    </small>
                    <Export
                      scope={allEntries}
                      name={active?.name || 'Category'}
                      label="Export category"
                    />
                  </footer>
                </section>
              </TabsContent>
              </Tabs>
            </div>
          </SidebarProvider>
        )}
        <Dialog
          open={!!draft}
          onOpenChange={(open) => {
            if (!open && !busy) setDiscardDraft(true);
          }}
        >
          <DialogContent className="editor-dialog">
            <DialogTitle>
              {vault?.entries.some((e) => e.id === draft?.id)
                ? 'Edit entry'
                : 'New entry'}
            </DialogTitle>
            <DialogDescription>{vault?.categories.find(c => c.id === draft?.category)?.name}</DialogDescription>
            {draft && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!vault || !draft.title.trim() || documentBusy) return;
                  const next = {
                    ...draft,
                    title: draft.title.trim(),
                    updated: new Date().toISOString(),
                  };
                  if (
                    await save({
                      ...vault,
                      categories:saveTemplate?vault.categories.map(c=>c.id===next.category?{...c,templateFields:next.fields.map(({name,group})=>({name,group}))}:c):vault.categories,
                      entries: [
                        ...vault.entries.filter((e) => e.id !== next.id),
                        next,
                      ],
                    })
                  ) {
                    setSelected(next.id);
                    setDraft(null);
                  }
                }}
              >
                <fieldset disabled={busy} className="entry-form-fields">
                {vaultKey.current && (vault?.categories.find(c=>c.id===draft.category)?.documentUploads || draft.documents?.length) ? <DocumentImages key={draft.id} documents={draft.documents} vaultKey={vaultKey.current} heading={vault?.categories.find(c=>c.id===draft.category)?.imageHeading} onBusyChange={setDocumentBusy} onUploaded={id=>stagedDocuments.current.push(id)} onChange={documents=>setDraft(current=>current?.id===draft.id?{...current,documents}:current)}/> : null}
                <label className="title-input">
                  Title
                  <div className="input-controls">
                    <input
                      required
                      value={draft.title}
                      type={hidden.title ? 'password' : 'text'}
                      onChange={(e) =>
                        setDraft({ ...draft, title: e.target.value })
                      }
                      placeholder={titlePlaceholder(vault?.categories.find(c=>c.id===draft.category))}
                      maxLength={200}
                    />
                    <IconButton
                      label="Show or hide title"
                      onClick={() =>
                        setHidden({ ...hidden, title: !hidden.title })
                      }
                    >
                      <Eye size={16} />
                    </IconButton>
                    <IconButton
                      label="Copy title"
                      onClick={() => copy(draft.title)}
                    >
                      <Copy size={16} />
                    </IconButton>
                  </div>
                </label>
                <div className="entry-icon-editor">
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      type="button"
                      className="button subtle"
                    >
                      <CategoryIcon
                        icon={draft.icon || active?.icon || 'Folder'}
                      />
                      Choose icon
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      {Object.keys(icons).map((icon) => (
                        <DropdownMenuItem
                          key={icon}
                          onClick={() => setDraft({ ...draft, icon })}
                        >
                          <CategoryIcon icon={icon} />
                          {icon}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <label className="button subtle upload-control">
                    <Upload size={16} />
                    Add logo/icon
                    <input
                      type="file"
                      aria-label="Add entry logo/icon"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) =>
                        imageFile(e.target.files?.[0], (icon) =>
                          setDraft({ ...draft, icon }),
                        )
                      }
                    />
                  </label>
                  {draft.icon && (
                    <IconButton
                      label="Remove entry logo/icon"
                      onClick={() => setDraft({ ...draft, icon: undefined })}
                    >
                      <Trash2 size={16} />
                    </IconButton>
                  )}
                </div>
                <div className="editor-fields">
                  {draft.fields.map((f, i) => (
                    <Fragment key={f.id}>
                      {f.group && f.group !== draft.fields[i - 1]?.group && (
                        <div className="field-group-heading">
                          <input className="section-title-input" placeholder={sectionPlaceholder(vault?.categories.find(c=>c.id===draft.category),f)} aria-label={'Section title: ' + f.group} defaultValue={f.group} maxLength={150} onBlur={e => {
                            const next = renameSection(draft, f.group!, e.target.value);
                            if (next === draft && e.target.value.trim() !== f.group) {
                              e.target.value = f.group!;
                              setMessage('Section titles must be nonempty and unique.');
                            } else setDraft(current => current ? renameSection(current, f.group!, e.target.value) : current);
                          }}/>
                          <IconButton label={'Add field to ' + f.group} onClick={() => {
                            const fields = [...draft.fields];
                            const last = fields.findLastIndex(x => x.group === f.group);
                            fields.splice(last + 1, 0, {id: crypto.randomUUID(), name: 'Custom field', value: '', group: f.group});
                            setDraft({...draft, fields});
                          }}><Plus size={15}/></IconButton>
                          <IconButton
                            label={'Remove section ' + f.group}
                            onClick={() =>
                              setDraft({
                                ...draft,
                                fields: draft.fields.filter(
                                  (x) => x.group !== f.group,
                                ),
                              })
                            }
                          >
                            <Trash2 size={15} />
                          </IconButton>
                        </div>
                      )}
                      <div className="edit-field">
                        <div className="edit-field-label">
                          <input
                            aria-label="Field name"
                            placeholder={'Field name for ' + (f.group || vault?.categories.find(c=>c.id===draft.category)?.name || 'this entry')}
                            required
                            value={f.name}
                            maxLength={100}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                fields: draft.fields.map((x, n) =>
                                  n === i ? { ...x, name: e.target.value } : x,
                                ),
                              })
                            }
                          />
                          <IconButton
                            label={'Remove ' + f.name}
                            onClick={() =>
                              setDraft({
                                ...draft,
                                fields: draft.fields.filter(
                                  (x) => x.id !== f.id,
                                ),
                              })
                            }
                          >
                            <Trash2 size={14} />
                          </IconButton>
                        </div>
                        <div className="input-controls">
                          <input
                            aria-label={f.name}
                            placeholder={fieldPlaceholder(f,vault?.categories.find(c=>c.id===draft.category))}
                            type={hidden['edit' + f.id] ? 'password' : 'text'}
                            value={f.value}
                            maxLength={10000}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                fields: draft.fields.map((x, n) =>
                                  n === i ? { ...x, value: e.target.value } : x,
                                ),
                              })
                            }
                          />
                          <IconButton
                            label={'Show or hide ' + f.name}
                            onClick={() =>
                              setHidden({
                                ...hidden,
                                ['edit' + f.id]: !hidden['edit' + f.id],
                              })
                            }
                          >
                            {hidden['edit' + f.id] ? (
                              <EyeOff size={15} />
                            ) : (
                              <Eye size={15} />
                            )}
                          </IconButton>
                          <IconButton
                            label={'Copy ' + f.name}
                            onClick={() => copy(f.value)}
                          >
                            <Copy size={15} />
                          </IconButton>
                        </div>
                        <input
                          className="group-input"
                          aria-label={'Section for ' + f.name}
                          placeholder={sectionPlaceholder(vault?.categories.find(c=>c.id===draft.category),f)}
                          value={f.group || ''}
                          maxLength={100}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              fields: draft.fields.map((x) =>
                                x.id === f.id
                                  ? { ...x, group: e.target.value }
                                  : x,
                              ),
                            })
                          }
                        />
                      </div>
                    </Fragment>
                  ))}
                </div>
                {(draft.category === 'my-websites' || vault?.categories.find(c => c.id === draft.category)?.parentId === 'my-websites') && (
                  <div className="website-section-tools">
                    <section><h3>Business Emails</h3><button type="button" className="button subtle" onClick={() => setDraft(addSection(draft, 'Admin Area / Business Emails / Buzz Email', ['Email ID', 'Login Password', 'Recovery Email']))}><Plus size={16}/>Add Buzz Email</button></section>
                    <section><h3>Integrated Apps &amp; Platforms</h3><button type="button" className="button subtle" onClick={() => setDraft(addSection(draft, 'Integrated Apps & Platforms / Integration', ['Login Email', 'Login Password']))}><Plus size={16}/>Add integration</button></section>
                  </div>
                )}
                <label className="template-choice"><Checkbox checked={saveTemplate} onCheckedChange={checked=>setSaveTemplate(checked===true)}/>Use these fields for new entries in this category</label>
                <div className="editor-footer">
                  <button
                    type="button"
                    className="button subtle"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        fields: [
                          ...draft.fields,
                          {
                            id: crypto.randomUUID(),
                            name: 'Custom field',
                            value: '',
                          },
                        ],
                      })
                    }
                  >
                    <Plus size={16} />
                    Add field
                  </button>
                  {(draft.category === 'my-websites' || vault?.categories.find(c => c.id === draft.category)?.parentId === 'my-websites') && (
                    <button
                      type="button"
                      className="button subtle"
                      onClick={() => {
                        const group =
                          'Plugins Activated / Plugin ' +
                          (Math.max(1,...draft.fields.map(f=>Number(f.group?.match(/Plugins Activated \/ Plugin (\d+)$/)?.[1])||1))+1);
                        setDraft({
                          ...draft,
                          fields: [
                            ...draft.fields,
                            ...[
                              'Plugin URL',
                              'Login Email',
                              'Login Password',
                              'Plugin Person Contact',
                            ].map((name) => ({
                              id: crypto.randomUUID(),
                              name,
                              value: '',
                              group,
                            })),
                          ],
                        });
                      }}
                    >
                      <Plus size={16} />
                      Add plugin
                    </button>
                  )}
                  <button className="button primary" disabled={busy || documentBusy}>
                    <Check size={16} />
                    {busy ? 'Saving...' : documentBusy ? 'Uploading...' : 'Save entry'}
                  </button>
                </div>
                </fieldset>
              </form>
            )}
          </DialogContent>
        </Dialog>
        <AlertDialog open={discardDraft} onOpenChange={setDiscardDraft}>
          <AlertDialogContent>
            <AlertDialogTitle>Discard unsaved entry changes?</AlertDialogTitle>
            <AlertDialogDescription>Your saved entry will remain unchanged. Changes in this editor will be lost.</AlertDialogDescription>
            <button className="button subtle" onClick={() => setDiscardDraft(false)}>Keep editing</button>
            <button className="button danger" disabled={busy} onClick={() => {stagedDocuments.current.splice(0).forEach(id=>{void fetch('/api/documents?id='+id,{method:'DELETE'}).catch(()=>{});});setDiscardDraft(false); setDraft(null); setSaveTemplate(false);}}>Discard changes</button>
          </AlertDialogContent>
        </AlertDialog>
        <Dialog
          open={manager}
          onOpenChange={(open) => {
            if (!busy) setManager(open);
          }}
        >
          <DialogContent className="manager-dialog">
            <DialogTitle>Customize categories</DialogTitle>
            <DialogDescription>
              Category names, icons and order
            </DialogDescription>
            <div className="manager-list">
              {catDraft.map((c, i) => (
                <div className={'manager-row ' + (c.parentId ? 'subcategory-row' : '')} key={c.id} data-parent={catDraft.find(parent => parent.id === c.parentId)?.name}>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      className="icon-button"
                      aria-label="Choose category icon"
                    >
                      <CategoryIcon icon={c.icon} />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      {Object.keys(icons).map((icon) => (
                        <DropdownMenuItem
                          key={icon}
                          onClick={() =>
                            setCatDraft(
                              catDraft.map((x) =>
                                x.id === c.id ? { ...x, icon } : x,
                              ),
                            )
                          }
                        >
                          <CategoryIcon icon={icon} />
                          {icon}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <input
                    aria-label={c.parentId ? 'Subcategory name' : 'Category name'}
                    placeholder={categoryPlaceholder(c,catDraft)}
                    value={c.name}
                    maxLength={80}
                    onChange={(e) =>
                      setCatDraft(
                        catDraft.map((x) =>
                          x.id === c.id ? { ...x, name: e.target.value } : x,
                        ),
                      )
                    }
                  />
                  <label
                    className="icon-button upload-button"
                    title="Add logo/icon"
                  >
                    <Upload size={16} />
                    <input
                      type="file"
                      aria-label={'Add logo/icon to ' + c.name}
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) =>
                        imageFile(e.target.files?.[0], (icon) =>
                          setCatDraft(
                            catDraft.map((x) =>
                              x.id === c.id ? { ...x, icon } : x,
                            ),
                          ),
                        )
                      }
                    />
                  </label>
                  <IconButton
                    label="Move category up"
                    disabled={i === 0}
                    onClick={() => {
                      const a = [...catDraft];
                      [a[i - 1], a[i]] = [a[i], a[i - 1]];
                      setCatDraft(a);
                    }}
                  >
                    <ArrowUp size={16} />
                  </IconButton>
                  <IconButton
                    label="Move category down"
                    disabled={i === catDraft.length - 1}
                    onClick={() => {
                      const a = [...catDraft];
                      [a[i + 1], a[i]] = [a[i], a[i + 1]];
                      setCatDraft(a);
                    }}
                  >
                    <ArrowDown size={16} />
                  </IconButton>
                  <IconButton
                    label="Delete category"
                    disabled={catDraft.length === 1}
                    onClick={() => setCategoryToRemove(c)}
                  >
                    <Trash2 size={16} />
                  </IconButton>
                </div>
              ))}
            </div>
            <div className="editor-footer">
              <button
                className="button subtle"
                onClick={() =>
                  setCatDraft([
                    ...catDraft,
                    {
                      id: crypto.randomUUID(),
                      name: 'New category',
                      icon: 'Folder',
                      fields: ['Email', 'Password'],
                    },
                  ])
                }
              >
                <Plus size={16} />
                Add category
              </button>
              <button
                className="button primary"
                disabled={busy || catDraft.some((c) => !c.name.trim())}
                onClick={async () => {
                  if (
                    vault &&
                    (await save(retainCategories(vault, catDraft)))
                  ) {
                    if (!catDraft.some((c) => c.id === category))
                      setCategory(catDraft[0].id);
                    setManager(false);
                  }
                }}
              >
                Save categories
              </button>
            </div>
          </DialogContent>
        </Dialog>
        <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
          <DialogContent className="search-dialog">
            <DialogTitle>Search CRM</DialogTitle>
            <DialogDescription>Categories and entries</DialogDescription>
            <div className="search-input">
              <Search size={18} />
              <input
                autoFocus
                aria-label="Search all CRM"
                placeholder="Search across categories, titles and saved fields"
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
              />
              {globalQuery && (
                <IconButton
                  label="Clear CRM search"
                  onClick={() => setGlobalQuery('')}
                >
                  <X size={16} />
                </IconButton>
              )}
            </div>
            <div className="search-results">
              <h3>Categories ({globalCategories.length})</h3>
              {globalCategories.map((c) => (
                <button
                  key={c.id}
                  className="search-result"
                  onClick={() => {
                    setCategory(c.id);
                    setCategoryQuery('');
                    setSelected('');
                    setSearchOpen(false);
                  }}
                >
                  <CategoryIcon icon={c.icon} />
                  <span>{c.name}</span>
                  <ChevronRight size={15} />
                </button>
              ))}
              <h3>Entries ({globalEntries.length})</h3>
              {globalEntries.map((e) => (
                <button
                  key={e.id}
                  className="search-result"
                  onClick={() => {
                    setCategory(e.category);
                    setCategoryQuery('');
                    setSelected(e.id);
                    setHidden({});
                    setSearchOpen(false);
                  }}
                >
                  <CategoryIcon
                    icon={
                      e.icon ||
                      vault?.categories.find((c) => c.id === e.category)
                        ?.icon ||
                      'Folder'
                    }
                  />
                  <span>
                    <strong>{e.title}</strong>
                    <small>
                      {vault?.categories.find((c) => c.id === e.category)?.name}
                    </small>
                  </span>
                  <ChevronRight size={15} />
                </button>
              ))}
              {!globalEntries.length && !globalCategories.length && (
                <p className="empty-search">
                  No matches. Try a different term.
                </p>
              )}
            </div>
          </DialogContent>
        </Dialog>
        <AlertDialog
          open={!!categoryToRemove}
          onOpenChange={(open) => {
            if (!open) setCategoryToRemove(null);
          }}
        >
          <AlertDialogContent>
            <AlertDialogTitle>
              Delete {categoryToRemove?.name}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This removes the category and{' '}
              {vault?.entries.filter((e) => categoryScope(vault.categories, categoryToRemove?.id || '').has(e.category))
                .length || 0}{' '}
              entries when you save category changes.
            </AlertDialogDescription>
            <button
              className="button danger"
              onClick={() => {
                setCatDraft(
                  catDraft.filter((c) => c.id !== categoryToRemove?.id && c.parentId !== categoryToRemove?.id),
                );
                setCategoryToRemove(null);
              }}
            >
              Remove category and entries
            </button>
            <button
              className="button subtle"
              onClick={() => setCategoryToRemove(null)}
            >
              Cancel
            </button>
          </AlertDialogContent>
        </AlertDialog>
        <Dialog open={profile} onOpenChange={setProfile}>
          <DialogContent>
            <DialogTitle>Your profile</DialogTitle>
            <DialogDescription>Personal workspace</DialogDescription>
            <label>
              Display name
              <input
                value={profileDraft.name}
                placeholder="Your preferred display name"
                maxLength={100}
                onChange={(e) =>
                  setProfileDraft({ ...profileDraft, name: e.target.value })
                }
              />
            </label>
            {profileDraft.photo && (
              <img
                className="profile-preview"
                src={profileDraft.photo}
                alt="Profile"
              />
            )}
            <label>
              Profile picture
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) =>
                  imageFile(e.target.files?.[0], (photo) =>
                    setProfileDraft({ ...profileDraft, photo }),
                  )
                }
              />
            </label>
            <button
              className="button primary"
              disabled={busy || !profileDraft.name.trim()}
              onClick={async () => {
                if (vault && (await save({ ...vault, profile: profileDraft })))
                  setProfile(false);
              }}
            >
              Save profile
            </button>
            <button
              className="button subtle"
              disabled={busy}
              onClick={() => {
                setProfile(false);
                logout();
              }}
            >
              <LogOut size={16} />
              Sign out
            </button>
          </DialogContent>
        </Dialog>
        <AlertDialog open={remove} onOpenChange={setRemove}>
          <AlertDialogContent>
            <AlertDialogTitle>Delete this entry?</AlertDialogTitle>
            <AlertDialogDescription>
              {entry?.title} will be permanently removed.
            </AlertDialogDescription>
            <button
              className="button danger"
              disabled={busy}
              onClick={async () => {
                if (
                  vault &&
                  (await save({
                    ...vault,
                    entries: vault.entries.filter((e) => e.id !== selected),
                  }))
                ) {
                  setSelected('');
                  setRemove(false);
                }
              }}
            >
              Delete entry
            </button>
            <button className="button subtle" onClick={() => setRemove(false)}>
              Cancel
            </button>
          </AlertDialogContent>
        </AlertDialog>
        {message && (
          <div className="toast" role="status">
            {message}
          </div>
        )}
      </div>
    </TooltipProvider>
  );
}


