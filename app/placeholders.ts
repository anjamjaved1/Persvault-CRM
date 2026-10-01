import type {Category, Field} from './model';

function kind(category?:Category) { return category?.parentId || category?.id || ''; }
const titleExamples:Record<string,string> = {
  contacts:'e.g. Alex Morgan', documents:'e.g. Passport - Alex Morgan',
  'my-websites':'e.g. My business website', 'platform-links':'e.g. Canva - design tools',
  email:'e.g. Personal email account', platform:'e.g. Notion workspace',
  social:'e.g. Instagram business profile', bank:'e.g. Primary savings account',
  website:'e.g. Portfolio website', company:'e.g. Acme company portal',
};
export function titlePlaceholder(category?:Category) {
  if(category?.id==='documents-identity')return 'e.g. National ID - Alex Morgan';
  if(category?.id==='documents-other')return 'e.g. Property ownership certificate';
  if(category?.parentId==='email')return `e.g. Personal ${category.name} account`;
  if(category?.parentId==='platform')return `e.g. Main ${category.name} account`;
  return titleExamples[kind(category)] || `Title for ${category?.name || 'this category'}`;
}
export function categoryPlaceholder(category:Category, categories:Category[]) {
  if(!category.parentId)return `Category name (e.g. ${category.name || 'Subscriptions'})`;
  const parent=categories.find(c=>c.id===category.parentId);
  const examples:Record<string,string>={contacts:'Friends',documents:'Certificates',email:'Work email',platform:'Design apps',social:'Business profiles',bank:'Savings',company:'Overseas companies','my-websites':'Business websites',website:'Client websites','platform-links':'Productivity tools'};
  return `e.g. ${examples[parent?.id||''] || (parent?.name ? parent.name+' group' : 'Personal')}`;
}
export function sectionPlaceholder(category?:Category,field?:Pick<Field,'name'|'group'>) {
  if(field?.group)return `Section: ${field.group}`;
  const groups:Record<string,string>={contacts:'Contact details',documents:'Document details',email:'Recovery options',platform:'Account access',social:'Profile details',bank:'Card details',company:'Registration details',website:'Hosting details','my-websites':'Admin Area','platform-links':'Platform details'};
  return `e.g. ${groups[kind(category)] || category?.name || 'Additional details'} (optional)`;
}
export function fieldPlaceholder(field:Pick<Field,'name'|'group'>,category?:Category) {
  const name=field.name.trim(), n=name.toLowerCase(), group=field.group||'', k=kind(category);
  const context=group || category?.name || 'account';
  if(/password/.test(n))return `Enter ${name.replace(/password/i,'').trim() || context} password`;
  if(/pin/.test(n) && !/plugin/.test(n))return `Enter your ${name}`;
  if(/cvv|cvc/.test(n))return '3 or 4 digit card security code';
  if(n==='2fa')return 'e.g. Authenticator app; recovery codes location';
  if(n==='photo')return 'Photo URL or reference (upload image above)';
  if(n==='id card')return 'ID card number or reference (upload image above)';
  if(/email|e-mail|\bmails\b/.test(n)){
    if(/recovery/.test(n))return 'e.g. recovery@example.com';
    if(/business|attached/.test(n)||/business emails/i.test(group))return 'e.g. hello@yourbusiness.example';
    if(/hosting/.test(n))return 'e.g. hosting@example.com';
    if(/admin/.test(n))return 'e.g. admin@yourwebsite.example';
    if(/agent|plugin|owner/.test(n))return 'e.g. contact@example.com';
    return k==='contacts'?'e.g. alex@example.com':'e.g. account@example.com';
  }
  if(/phone|whatsapp/.test(n))return /recovery|otp/.test(n)?'Recovery number with country code':/whatsapp/.test(n)?'WhatsApp number with country code':'Phone number with country code';
  if(/facebook|instagram|linkedin|\bx url\b/.test(n)){
    if(/facebook/.test(n))return 'https://www.facebook.com/your.profile';
    if(/instagram/.test(n))return 'https://www.instagram.com/your.handle';
    if(/linkedin/.test(n))return 'https://www.linkedin.com/in/your-profile';
    return 'https://x.com/your_handle';
  }
  if(/social.*(url|handle)|social handles/.test(n))return 'Platform name and profile URL or @handle';
  if(/url|\blink\b|\blinks\b|domain/.test(n)){
    if(/domain/.test(n))return 'e.g. yourwebsite.example';
    if(/plugin/.test(n))return 'https://plugin.example/account';
    if(/login/.test(n))return 'https://portal.example/login';
    if(/profile|user link/.test(n))return 'https://platform.example/your-profile';
    return 'https://yourwebsite.example';
  }
  if(/dob|date of birth/.test(n))return 'YYYY-MM-DD (date of birth)';
  if(/date|valid from|valid thru/.test(n))return /card valid/.test(n)?'MM/YY':/plugins/.test(n)?'Plugin names and activation dates':'YYYY-MM-DD';
  if(n==='iban')return 'Full IBAN including country code';
  if(/card number/.test(n))return 'Card number exactly as printed';
  if(n==='account number')return 'Full bank account number, including leading zeros';
  if(/inc number|reg number|reference number/.test(n))return `Official ${name.toLowerCase()}`;
  if(n==='id location')return 'Location where the identity document is stored';
  if(/\bid\b/.test(n))return `Enter the ${name} issued by ${k==='company'?'the portal':'the platform'}`;
  if(/address/.test(n))return /bank/.test(n)?'Bank branch street, city, postal code and country':/work/.test(n)?'Office, street, city and postal code':'Street, city, postal code and country';
  if(/country\/state/.test(n))return 'e.g. United States / Delaware';
  if(/user ?name/.test(n))return k==='website'||k==='my-websites'?'e.g. site_admin':'e.g. alex.morgan';
  if(/verified with/.test(n))return 'e.g. Email, phone or identity document';
  if(/account type/.test(n))return 'e.g. Current, savings or business';
  if(/user type/.test(n))return 'e.g. Personal, business or administrator';
  if(/document type/.test(n))return 'e.g. Passport, identity card or certificate';
  if(/cms/.test(n))return /title/.test(n)?'Website title shown in your CMS':'e.g. WordPress, Shopify or Ghost';
  if(/niche/.test(n))return 'e.g. Education, travel or online retail';
  if(/use case/.test(n))return 'e.g. Create graphics for social media';
  if(/hosting platform/.test(n))return 'Name of your hosting provider';
  if(/plugin person contact/.test(n))return 'Plugin support contact name and email or phone';
  if(/groups created|pages created/.test(n))return 'Names and URLs, separated by commas';
  if(/accounts attached|account used on|linked play account/.test(n))return 'Linked account names and email addresses';
  if(/linked credit\/debit/.test(n))return 'Card issuer and identifying reference';
  if(n==='serial')return 'e.g. EMAIL-001';
  if(n==='notes')return 'Additional details about this document';
  if(/bank name/.test(n))return 'Bank name and branch';
  if(/company name/.test(n))return 'Registered legal company name';
  if(/website title/.test(n))return 'Public title displayed on the website';
  if(/website name/.test(n))return 'e.g. My business website';
  if(/platform.*name/.test(n))return 'e.g. Notion, Canva or Slack';
  if(n==='document name')return 'e.g. Passport or insurance certificate';
  if(n==='profile name')return 'Display name shown on the profile';
  if(n==='integration name')return 'e.g. Analytics, payments or email marketing';
  if(['name','owner name','agent name','plugin owner name','account holder name','holder name'].includes(n))return 'Full name as shown on official records';
  return name && n!=='custom field' ? `Enter ${name.toLowerCase()}` : `Value for your custom ${category?.name || 'record'} field`;
}
