// Kleine App Store Connect-client zonder pakketten van derden. Env: ASC_KEY (.p8), KEY_ID, ISSUER.
import { createPrivateKey, sign } from 'node:crypto';

export const BUNDLE = 'nl.nielsscholtes.treck.JN8CP6LD6D';
const { ASC_KEY, KEY_ID, ISSUER } = process.env;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
let jwt, until = 0;
function token() {
  const now = Math.floor(Date.now() / 1000);
  if (now < until - 60) return jwt;
  until = now + 900;
  const head = `${b64({ alg: 'ES256', kid: KEY_ID, typ: 'JWT' })}.${b64({ iss: ISSUER, iat: now, exp: until, aud: 'appstoreconnect-v1' })}`;
  return (jwt = `${head}.${sign('sha256', Buffer.from(head), { key: createPrivateKey(ASC_KEY), dsaEncoding: 'ieee-p1363' }).toString('base64url')}`);
}
export async function api(method, path, data) {
  const url = path.startsWith('v2/') ? path : `v1/${path}`;
  const r = await fetch(`https://api.appstoreconnect.apple.com/${url}`, { method, headers: { authorization: `Bearer ${token()}`, 'content-type': 'application/json' }, body: data && JSON.stringify({ data }) });
  const t = await r.text();
  if (!r.ok) throw new Error(`${method} ${path.split('?')[0]} ${r.status} ${t.slice(0, 1200)}`);
  return t ? JSON.parse(t) : {};
}
export const rel = (type, id) => ({ data: { type, id } });
export async function findApp() {
  const app = (await api('GET', `apps?filter[bundleId]=${BUNDLE}`)).data.find((a) => a.attributes.bundleId === BUNDLE);
  if (!app) throw new Error('App niet gevonden');
  return app;
}
