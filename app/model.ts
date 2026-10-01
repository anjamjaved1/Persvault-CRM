export type Field = { id: string; name: string; value: string; group?: string };
export type Entry = {
  id: string;
  title: string;
  category: string;
  fields: Field[];
  updated: string;
  icon?: string;
  documents?: {id:string;name:string;type:string;size:number}[];
};
export type Category = {
  id: string;
  parentId?: string;
  documentUploads?: boolean;
  imageHeading?: string;
  name: string;
  icon: string;
  fields: string[];
  fieldGroups?: Record<string, string>;
  templateFields?: {name:string;group?:string}[];
};
export type Vault = {
  categories: Category[];
  entries: Entry[];
  profile: { name: string; photo: string };
  templateVersion?: number;
};
const websiteSections = {
  'Admin Area': [
    'Website Name',
    'Website URL',
    'CMS',
    'CMS Website Title',
    'Admin Username',
    'Admin Email',
    'Admin Password',
  ],
  ...Object.fromEntries(
    Array.from({ length: 5 }, (_, i) => [
      `Admin Area / Business Emails / Buzz Email ${i + 1}`,
      ['Email ID', 'Login Password', 'Recovery Email'].map(
        (name) => `Buzz Email ${i + 1}: ${name}`,
      ),
    ]),
  ),
  'Plugins Activated': [
    'Plugin URL',
    'Plugin Login Email',
    'Plugin Login Password',
    'Plugin Person Contact',
  ],
  'Domain & Hosting Platform': [
    'Hosting Login Email',
    'Hosting Login Password',
    '2FA',
    'OTP Phone#',
  ],
  'Integrated Apps & Platforms / Integration 1': ['Login Email', 'Login Password'],
};
export const myWebsites: Category = {
  id: 'my-websites',
  name: 'My Websites',
  icon: 'Globe',
  fields: Object.values(websiteSections).flat(),
  fieldGroups: Object.fromEntries(
    Object.entries(websiteSections).flatMap(([group, names]) =>
      names.map((name) => [name, group]),
    ),
  ),
};
export const contacts: Category = {
  id: 'contacts', name: 'Contacts', icon: 'ContactRound', documentUploads: true,
  imageHeading: 'Photo & ID card images',
  fields: ['Name', 'Address', 'Phone', 'WhatsApp', 'Email', 'Facebook URL', 'Instagram URL', 'LinkedIn URL', 'X URL', 'Other social URL', 'ID Card', 'Photo'],
  fieldGroups: Object.fromEntries(['Facebook URL', 'Instagram URL', 'LinkedIn URL', 'X URL', 'Other social URL'].map(name => [name, 'Social Handles'])),
};
const contactTemplates: Category[] = [contacts, ...[
  ['personal', 'Personal'], ['family', 'Family'], ['relatives', 'Relatives'],
  ['class-fellows', 'Class fellows'], ['colleagues', 'Colleagues'], ['others', 'Others'],
].map(([id, name]) => ({...structuredClone(contacts), id: `contacts-${id}`, parentId: contacts.id, name}))];
export const templates: Category[] = [
  ...contactTemplates,
  {id:'documents',name:'Documents',icon:'Folder',documentUploads:true,fields:['Document name','Document type','Reference number','Issue date','Expiry date','Notes']},
  {id:'documents-identity',parentId:'documents',name:'Identity documents',icon:'ShieldCheck',documentUploads:true,fields:['Document name','Holder name','Reference number','Expiry date','Notes']},
  {id:'documents-other',parentId:'documents',name:'Other documents',icon:'Folder',documentUploads:true,fields:['Document name','Document type','Notes']},
  myWebsites,
  {id: 'platform-app-1', parentId: 'platform', name: 'Platform/App-1', icon: 'Layers', fields: ['Login Email', 'Login Password', 'User ID', 'Phone']},
  {id: 'platform-links', name: 'Platforms/Apps Links', icon: 'Layers', fields: ['Platform/App name', 'URL', 'Use case']},
  {
    id: 'email',
    name: 'Email accounts',
    icon: 'Mail',
    fields: [
      'Serial',
      'Email ID',
      'Password',
      'User name',
      'DOB',
      'Recovery email',
      'Recovery phone',
      'Work address',
      'Home address',
      '2FA',
      'User type',
      'Linked Play account',
      'Linked credit/debit card',
      'ID location',
    ],
  },
  {
    id: 'platform',
    name: 'Platforms & apps',
    icon: 'Layers',
    fields: [
      'User email',
      'Password',
      'Username',
      'Phone number',
      '2FA',
      'User ID',
      'User link',
      'Verified with',
      'Accounts attached',
      'Social handles attached',
    ],
  },
  {
    id: 'social',
    name: 'Social media',
    icon: 'MessagesSquare',
    fields: [
      'Email ID',
      'Password',
      'Phone',
      '2FA',
      'Verified with',
      'Ad accounts ID',
      'Groups created',
      'Pages created',
      'Profile name',
      'User name',
      'DOB',
      'Profile link',
      'PIN',
    ],
  },
  {
    id: 'bank',
    name: 'Bank accounts',
    icon: 'Landmark',
    fields: [
      'Bank name/branch',
      'Account number',
      'IBAN',
      'Account type',
      'Debit/credit card number',
      'Card valid from',
      'Card valid thru',
      'Card CVV/CVC',
      'Card PIN',
      'Account holder name',
      'Tele PIN',
      'Trx PIN/password',
      'App user name',
      'App password/PIN',
      'Account email',
      'Bank address',
      'Bank phone',
      'Account used on',
      'Virtual debit card number',
      'Virtual card CVC',
      'Virtual card PIN',
    ],
  },
  {
    id: 'website',
    name: 'Personal websites',
    icon: 'Globe',
    fields: [
      'Website niche',
      'Domain',
      'Website title',
      'Website admin username',
      'Website admin password',
      'Attached business emails',
      'Business email passwords',
      'Business mails recovery emails',
      'Active plugins with date',
      'Plugin owner name',
      'Plugin owner phone/email',
      'Hosting platform used',
      'Hosting login email',
      'Hosting password',
      'Hosting 2FA',
      'Admin email',
      'Admin phone',
    ],
  },
  {
    id: 'company',
    name: 'Company dashboards',
    icon: 'Building2',
    fields: [
      'Company country/state',
      'Login email',
      'Login password',
      'Owner name',
      'Phone',
      'PIN',
      'User ID',
      'Portal ID',
      'Company name',
      'Company Inc number',
      'Date of Inc',
      'Login links',
      'Agent name',
      'Agent email',
      'Agent phone',
      'Agent WhatsApp',
      'IRS portal ID',
      'IRS password',
      'IRS user',
      'IRS email',
      'IRS company name',
      'IRS name',
      'IRS Reg number',
      'IRS PIN',
      'IRS login link',
    ],
  },
];
export function emptyVault(name: string): Vault {
  return {
    categories: structuredClone(templates),
    entries: [],
    profile: { name, photo: '' },
    templateVersion: 5,
  };
}
export function upgradeVault(vault: Vault): Vault {
  if ((vault.templateVersion || 0) >= 5) return vault;
  let categories = vault.categories;
  if ((vault.templateVersion || 0) < 2 && !categories.some(c => c.id === myWebsites.id))
    categories = [...categories, structuredClone(myWebsites)];
  if ((vault.templateVersion || 0) < 3 && !categories.some(c => c.id === 'platform-links'))
    categories = [...categories, structuredClone(templates.find(c => c.id === 'platform-links')!)];
  if ((vault.templateVersion || 0) < 3 && categories.some(c => c.id === 'platform') && !categories.some(c => c.parentId === 'platform'))
    categories = [...categories, structuredClone(templates.find(c => c.id === 'platform-app-1')!)];
  if ((vault.templateVersion || 0) < 4)
    categories = [...categories,...structuredClone(templates.filter(c => (c.id === 'documents' || c.parentId === 'documents') && !categories.some(existing => existing.id === c.id)))];
  categories = [...categories,...structuredClone(contactTemplates.filter(c => !categories.some(existing => existing.id === c.id)))];
  return {
    ...vault,
    templateVersion: 5,
    categories,
  };
}
export function matchesEntry(
  entry: Entry,
  category: Category | undefined,
  query: string,
) {
  const haystack = [
    entry.title,
    category?.name || '',
    ...(entry.documents || []).map(d => d.name),
    ...entry.fields.flatMap((f) => [f.name, f.value, f.group || '']),
  ]
    .join('\n')
    .normalize('NFKC')
    .toLocaleLowerCase();
  return query
    .normalize('NFKC')
    .toLocaleLowerCase()
    .trim()
    .split(/\s+/)
    .every((term) => haystack.includes(term));
}
export function retainCategories(vault: Vault, categories: Category[]): Vault {
  const valid = categories.filter(c => !c.parentId || categories.some(parent => parent.id === c.parentId && !parent.parentId));
  const keep = new Set(valid.map((c) => c.id));
  return {
    ...vault,
    categories: valid,
    entries: vault.entries.filter((e) => keep.has(e.category)),
  };
}
export function categoryScope(categories: Category[], id: string) {
  return new Set([id, ...categories.filter(c => c.parentId === id).map(c => c.id)]);
}
export function createSubcategory(parent: Category, categories: Category[]): Category {
  let number = 1;
  while (categories.some(c => c.parentId === parent.id && c.name === `Subcategory ${number}`)) number++;
  return {...structuredClone(parent), id: crypto.randomUUID(), parentId: parent.id, name: `Subcategory ${number}`};
}
export function addSection(entry: Entry, prefix: string, names: string[]): Entry {
  let number = 1;
  while (entry.fields.some(f => f.group === `${prefix} ${number}`)) number++;
  const group = `${prefix} ${number}`;
  return {...entry, fields: [...entry.fields, ...names.map(name => ({id: crypto.randomUUID(), name, value: '', group}))]};
}
export function renameSection(entry: Entry, group: string, name: string): Entry {
  const next = name.trim();
  if (!next || (next !== group && entry.fields.some(f => f.group === next))) return entry;
  return {...entry, fields: entry.fields.map(f => f.group === group ? {...f, group: next} : f)};
}
export const encode = (bytes: Uint8Array) => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};
export const decode = (s: string) =>
  Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export async function keys(password: string, salt: string) {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        hash: 'SHA-256',
        iterations: 600000,
        salt: decode(salt),
      },
      material,
      512,
    ),
  );
  return {
    proof: encode(bits.slice(32)),
    key: await crypto.subtle.importKey(
      'raw',
      bits.slice(0, 32),
      'AES-GCM',
      false,
      ['encrypt', 'decrypt'],
    ),
  };
}
export async function seal(vault: Vault, key: CryptoKey) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return {
    iv: encode(iv),
    cipher: encode(
      new Uint8Array(
        await crypto.subtle.encrypt(
          { name: 'AES-GCM', iv },
          key,
          new TextEncoder().encode(JSON.stringify(vault)),
        ),
      ),
    ),
  };
}
export async function unseal(
  data: { iv: string; cipher: string },
  key: CryptoKey,
): Promise<Vault> {
  return JSON.parse(
    new TextDecoder().decode(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: decode(data.iv) },
        key,
        decode(data.cipher),
      ),
    ),
  );
}
