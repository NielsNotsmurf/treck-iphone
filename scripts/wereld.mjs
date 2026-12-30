// Internationale beschikbaarheid. MODE=check leest alleen: landen, abonnementslanden en winkeltalen in App Store en Play.
import { createSign } from 'node:crypto';
import { api, findApp } from './asc.mjs';

const all = async (path) => { // alle pagina's van een App Store-lijst
  const out = [], inc = [];
  while (path) { const r = await api('GET', path); out.push(...r.data); inc.push(...(r.included || [])); path = r.links?.next?.replace(/^.*?\/(?=v2\/)|^.*?\/v1\//, ''); }
  return { data: out, included: inc };
};
const soft = async (name, fn) => { try { await fn(); } catch (e) { console.log(`${name}: ${e.message.slice(0, 400)}`); } };

async function apple() {
  const app = await findApp();
  await soft('landen', async () => {
    const av = (await api('GET', `apps/${app.id}/appAvailabilityV2`)).data;
    const t = (await all(`v2/appAvailabilities/${av.id}/territoryAvailabilities?limit=200&include=territory`)).data;
    const code = (x) => x.relationships?.territory?.data?.id || x.id;
    const on = t.filter((x) => x.attributes.available);
    console.log(`APPLE landen: ${on.length}/${t.length}, nieuwe landen automatisch: ${av.attributes.availableInNewTerritories}`);
    console.log(`uit: ${t.filter((x) => !x.attributes.available).map(code).join(' ')}`);
    for (const x of t) if (/CHN/.test(code(x)) || (x.attributes.contentStatuses || []).some((s) => s !== 'AVAILABLE')) console.log(`${code(x)}: aan=${x.attributes.available} ${x.attributes.contentStatuses}`);
  });
  await soft('abonnementen', async () => {
    for (const g of (await all(`apps/${app.id}/subscriptionGroups`)).data)
      for (const s of (await all(`subscriptionGroups/${g.id}/subscriptions`)).data) {
        const a = (await api('GET', `subscriptions/${s.id}/subscriptionAvailability`)).data;
        const n = (await all(`subscriptionAvailabilities/${a.id}/availableTerritories?limit=200`)).data.length;
        console.log(`APPLE abonnement ${s.attributes.productId}: ${n} landen, nieuw automatisch: ${a.attributes.availableInNewTerritories}`);
      }
  });
}

async function google() {
  const sa = JSON.parse(process.env.PLAY_JSON), b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Math.floor(Date.now() / 1000);
  const head = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
  const jwt = `${head}.${createSign('RSA-SHA256').update(head).sign(sa.private_key, 'base64url')}`;
  const call = async (url, opts) => { const r = await fetch(url, opts), t = await r.text(); if (!r.ok) throw new Error(`${r.status} ${t.slice(0, 600)}`); return t ? JSON.parse(t) : {}; };
  const { access_token } = await call('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }) });
  const get = (path, method = 'GET') => call(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/nl.nielsscholtes.treck/${path}`, { method, headers: { authorization: `Bearer ${access_token}` } });
  const { id } = await get('edits', 'POST');
  await soft('play landen', async () => {
    const c = await get(`edits/${id}/countryAvailability/production`);
    console.log(`PLAY landen productie: ${(c.countries || []).length} (${(c.countries || []).map((x) => x.countryCode).join(' ')}), rest van de wereld: ${!!c.restOfWorld}`);
  });
  await soft('play talen', async () => {
    const l = (await get(`edits/${id}/listings`)).listings || [];
    console.log(`PLAY talen: ${l.length} (${l.map((x) => x.language).join(' ')})`);
  });
  await get(`edits/${id}`, 'DELETE');
  await soft('play abonnementen', async () => {
    for (const s of (await get('subscriptions')).subscriptions || [])
      for (const p of s.basePlans || []) console.log(`PLAY abonnement ${s.productId}/${p.basePlanId} ${p.state}: ${(p.regionalConfigs || []).filter((r) => r.newSubscriberAvailability).length} landen, overige: ${!!p.otherRegionsConfig?.newSubscriberAvailability}`);
  });
}

await soft('apple', apple);
await soft('google', google);
