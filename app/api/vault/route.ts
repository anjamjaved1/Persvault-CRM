import { database } from '@/db/raw';
import {parseRequestObject} from '../../request-validation';
export const dynamic = 'force-dynamic';
const response = (
  value: unknown,
  status = 200,
  headers: Record<string, string> = {},
) =>
  Response.json(value, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    },
  });
async function hash(value: string) {
  return [
    ...new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)),
    ),
  ]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
const phone = (value: string) => value.replace(/[\s()-]/g, '');
const identity = (value: string) =>
  value.includes('@') ? value.trim().toLowerCase() : phone(value.trim());
const base64 = (value: unknown, length?: number): value is string =>
  typeof value === 'string' &&
  (!length || value.length === length) &&
  /^[A-Za-z0-9+/]+={0,2}$/.test(value);
function cookie(req: Request, value: string, maxAge: number) {
  return `folio_session=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${new URL(req.url).protocol === 'https:' ? '; Secure' : ''}`;
}
function token(req: Request) {
  return (
    req.headers
      .get('cookie')
      ?.split(';')
      .map((c) => c.trim())
      .find((c) => c.startsWith('folio_session='))
      ?.slice(14) || ''
  );
}
export async function userFor(req: Request) {
  const t = token(req);
  if (!t) return null;
  return database()
    .prepare(
      'SELECT users.* FROM sessions JOIN users ON users.id=sessions.user_id WHERE sessions.token=? AND sessions.expires>? AND sessions.second_verified=1',
    )
    .bind(await hash(t), Date.now())
    .first<any>();
}
async function limit(key: string, max: number) {
  const now = Date.now();
  const result = await database()
    .prepare(
      'INSERT INTO attempts (key,count,expires) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN expires<? THEN 1 ELSE count+1 END, expires=CASE WHEN expires<? THEN excluded.expires ELSE expires END RETURNING count',
    )
    .bind(await hash(key), now + 900000, now, now)
    .first<{ count: number }>();
  return !!result && result.count <= max;
}
async function session(req: Request, user: any) {
  const t = crypto.randomUUID() + crypto.randomUUID();
  await database()
    .prepare('INSERT INTO sessions (token,user_id,expires,second_verified) VALUES (?,?,?,1)')
    .bind(await hash(t), user.id, Date.now() + 28800000)
    .run();
  return response(
    { iv: user.iv, cipher: user.cipher, revision: user.revision },
    200,
    { 'Set-Cookie': cookie(req, t, 28800) },
  );
}
export async function GET(req: Request) {
  try {
    const u = await userFor(req);
    return u
      ? response({ iv: u.iv, cipher: u.cipher, revision: u.revision })
      : response({ error: 'Please sign in again.' }, 401);
  } catch {
    return response({ error: 'Storage is temporarily unavailable.' }, 503);
  }
}
export async function POST(req: Request) {
  try {
    const url = new URL(req.url);
    if (req.headers.get('origin') !== url.origin)
      return response({ error: 'Request origin is not allowed.' }, 403);
    if (!req.headers.get('content-type')?.startsWith('application/json'))
      return response({ error: 'Invalid request.' }, 415);
    if (Number(req.headers.get('content-length') || 0) > 1900000)
      return response({ error: 'Your vault has reached its size limit.' }, 413);
    const raw = await req.text();
    if (raw.length > 1900000)
      return response({ error: 'Your vault has reached its size limit.' }, 413);
    const b = parseRequestObject(raw),
      action = url.searchParams.get('action');
    if (!b) return response({error: 'Expected a valid JSON object.'}, 400);
    if (action === 'logout') {
      await database()
        .prepare('DELETE FROM sessions WHERE token=?')
        .bind(await hash(token(req)))
        .run();
      return response({ ok: true }, 200, { 'Set-Cookie': cookie(req, '', 0) });
    }
    if (action === 'save') {
      const u = await userFor(req);
      if (!u)
        return response(
          { error: 'Your session expired. Sign in again before saving.' },
          401,
        );
      if (
        !base64(b.iv, 16) ||
        !base64(b.cipher) ||
        b.cipher.length < 24 ||
        b.cipher.length > 1800000 ||
        !Number.isInteger(b.revision)
      )
        return response(
          { error: 'Invalid vault data or vault too large.' },
          400,
        );
      const saved = await database()
        .prepare(
          'UPDATE users SET iv=?,cipher=?,revision=revision+1 WHERE id=? AND revision=? RETURNING revision',
        )
        .bind(b.iv, b.cipher, u.id, b.revision)
        .first();
      return saved
        ? response(saved)
        : response(
            {
              error:
                'This vault changed in another tab. Copy unsaved changes, then sign in again.',
            },
            409,
          );
    }
    if (
      !['salt', 'login', 'register'].includes(action || '') ||
      typeof b.identity !== 'string' ||
      b.identity.length > 254
    )
      return response({ error: 'Invalid request.' }, 400);
    const id = identity(b.identity),
      ip = req.headers.get('cf-connecting-ip') || 'local';
    if (!(await limit('ip:' + ip, 100)) || !(await limit('identity:' + id, 25)))
      return response(
        { error: 'Too many attempts. Please try again in 15 minutes.' },
        429,
      );
    const u = await database()
      .prepare('SELECT * FROM users WHERE email=? OR phone=?')
      .bind(id, id)
      .first<any>();
    if (action === 'salt') {
      const salt =
        u?.salt ||
        btoa(
          String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))),
        );
      return response({ salt });
    }
    if (!base64(b.proof, 44))
      return response({ error: 'Invalid sign-in details.' }, 400);
    if (action === 'login') {
      const verifier = await hash(b.proof);
      if (!u || verifier !== u.verifier)
        return response(
          { error: 'Email, phone or password is incorrect.' },
          401,
        );
      if (!u.pin_verifier) {
        if (b.enrollPin !== true) return response({needsPin:true, setup:true});
        if (!base64(b.pinSalt,24) || !base64(b.pinProof,44)) return response({error:'Set your security PIN first.'},400);
        const enrolled = await database().prepare('UPDATE users SET pin_salt=?,pin_verifier=? WHERE id=? AND pin_verifier IS NULL RETURNING id')
          .bind(b.pinSalt,await hash(b.pinProof),u.id).first();
        if (!enrolled) return response({error:'PIN settings changed. Start sign-in again.'},409);
        await database().prepare('DELETE FROM sessions WHERE user_id=?').bind(u.id).run();
      } else {
        if (!b.pinProof) return response({needsPin:true,setup:false,pinSalt:u.pin_salt});
        if (!(await limit('pin:'+u.id,5))) return response({error:'Too many PIN attempts. Wait 15 minutes.'},429);
        if (!base64(b.pinProof,44) || await hash(b.pinProof) !== u.pin_verifier) return response({error:'Incorrect security PIN.'},401);
        await database().prepare('DELETE FROM attempts WHERE key=?').bind(await hash('pin:'+u.id)).run();
      }
      return session(req, u);
    }
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(id) ||
      !base64(b.salt, 24) ||
      !base64(b.pinSalt,24) ||
      !base64(b.pinProof,44) ||
      !base64(b.iv, 16) ||
      !base64(b.cipher) ||
      b.cipher.length < 24 ||
      b.cipher.length > 1800000
    )
      return response(
        { error: 'Enter a valid email and account details.' },
        400,
      );
    const p = typeof b.phone === 'string' ? phone(b.phone) : '';
    if (p && !/^\+[1-9]\d{6,14}$/.test(p))
      return response(
        {
          error:
            'Use an international phone number, starting with + and country code.',
        },
        400,
      );
    const created = {
      id: crypto.randomUUID(),
      iv: b.iv,
      cipher: b.cipher,
      revision: 0,
    };
    try {
      await database()
        .prepare(
          'INSERT INTO users (id,email,phone,salt,verifier,iv,cipher,revision,pin_salt,pin_verifier) VALUES (?,?,?,?,?,?,?,0,?,?)',
        )
        .bind(
          created.id,
          id,
          p || null,
          b.salt,
          await hash(b.proof),
          b.iv,
          b.cipher,
          b.pinSalt,
          await hash(b.pinProof as string),
        )
        .run();
    } catch {
      return response(
        {
          error:
            'Unable to register with those details. Try signing in or use another email or phone.',
        },
        409,
      );
    }
    return session(req, created);
  } catch {
    return response(
      { error: 'Unable to complete this request. Please try again.' },
      500,
    );
  }
}
