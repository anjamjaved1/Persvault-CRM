import {env} from 'cloudflare:workers';
import {userFor} from '../vault/route';
export const dynamic = 'force-dynamic';
const MAX = 5 * 1024 * 1024 + 64;
const headers = {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const error = (message:string,status:number) => Response.json({error:message},{status,headers});
async function handle(req:Request) {
  try {
    if (req.method !== 'GET' && req.headers.get('origin') !== new URL(req.url).origin) return error('Request origin is not allowed.',403);
    const user = await userFor(req);
    if (!user) return error('Sign in with your password and PIN first.',401);
    const id = new URL(req.url).searchParams.get('id') || '';
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return error('Invalid document ID.',400);
    const bucket = (env as unknown as {FILES:R2Bucket}).FILES;
    const key = `${user.id}/${id}`;
    if (req.method === 'PUT') {
      if (req.headers.get('content-type') !== 'application/octet-stream') return error('Encrypted document required.',415);
      const length = Number(req.headers.get('content-length'));
      if (!Number.isInteger(length) || length < 28 || length > MAX) return error('Maximum image size is 5 MB.',413);
      const data = await req.arrayBuffer();
      if (data.byteLength > MAX || data.byteLength < 28) return error('Invalid document size.',413);
      await bucket.put(key,data,{httpMetadata:{contentType:'application/octet-stream'}});
      return Response.json({ok:true},{headers});
    }
    if (req.method === 'DELETE') {await bucket.delete(key); return Response.json({ok:true},{headers});}
    const object = await bucket.get(key);
    return object ? new Response(object.body,{headers:{...headers,'Content-Type':'application/octet-stream'}}) : error('Document not found.',404);
  } catch {return error('Document storage is temporarily unavailable.',503);}
}
export const GET=handle;
export const PUT=handle;
export const DELETE=handle;
