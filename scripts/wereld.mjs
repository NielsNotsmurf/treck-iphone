// Internationale beschikbaarheid. MODE=check leest alleen: landen, abonnementslanden en winkeltalen in App Store en Play.
// MODE=talen voegt ontbrekende winkeltalen toe (bestaande blijven staan). App Store: op het concept, niets wordt ingediend.
import { readFileSync, readdirSync } from 'node:fs';
import { createHash, createSign } from 'node:crypto';
import { api, findApp, rel } from './asc.mjs';
import { extra } from './talen-plus.mjs';

const ADD = process.env.MODE === 'talen';
const SHOTS = readdirSync('store/screens/en').sort();

const all = async (path) => { // alle pagina's van een App Store-lijst
  const out = [], inc = [];
  while (path) { const r = await api('GET', path); out.push(...r.data); inc.push(...(r.included || [])); path = r.links?.next?.replace(/^.*?\/(?=v2\/)|^.*?\/v1\//, ''); }
  return { data: out, included: inc };
};
const soft = async (name, fn) => { try { await fn(); } catch (e) { console.log(`${name}: ${e.message.slice(0, 400)}`); } };

async function appleShot(locId, file) { // Engels scherm op een nieuwe taal (alleen nodig als de hoofdtaal niet Engels is)
  const set = (await api('GET', `appStoreVersionLocalizations/${locId}/appScreenshotSets`)).data.find((x) => x.attributes.screenshotDisplayType === 'APP_IPHONE_61')
    || (await api('POST', 'appScreenshotSets', { type: 'appScreenshotSets', attributes: { screenshotDisplayType: 'APP_IPHONE_61' }, relationships: { appStoreVersionLocalization: rel('appStoreVersionLocalizations', locId) } })).data;
  const buf = readFileSync(`store/screens/en/${file}`);
  const shot = (await api('POST', 'appScreenshots', { type: 'appScreenshots', attributes: { fileName: file, fileSize: buf.length }, relationships: { appScreenshotSet: rel('appScreenshotSets', set.id) } })).data;
  for (const op of shot.attributes.uploadOperations) {
    const r = await fetch(op.url, { method: op.method, headers: Object.fromEntries(op.requestHeaders.map((h) => [h.name, h.value])), body: buf.subarray(op.offset, op.offset + op.length) });
    if (!r.ok) throw new Error(`upload ${file} ${r.status}`);
  }
  await api('PATCH', `appScreenshots/${shot.id}`, { type: 'appScreenshots', id: shot.id, attributes: { uploaded: true, sourceFileChecksum: createHash('md5').update(buf).digest('hex') } });
}

async function appleTalen(app) {
  const versions = (await api('GET', `apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=10`)).data;
  const ver = versions.find((v) => ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED'].includes(v.attributes.appStoreState));
  if (ADD && ver) {
    const have = (await all(`appStoreVersions/${ver.id}/appStoreVersionLocalizations?limit=200`)).data;
    const en = have.find((l) => l.attributes.locale === 'en-US').attributes;
    const info = (await api('GET', `apps/${app.id}/appInfos`)).data.find((i) => i.attributes.appStoreState === 'PREPARE_FOR_SUBMISSION');
    for (const [locale, t] of Object.entries(extra('ios'))) {
      if (have.some((l) => l.attributes.locale === locale)) continue;
      await soft(`APPLE ${locale}`, async () => {
        const loc = (await api('POST', 'appStoreVersionLocalizations', { type: 'appStoreVersionLocalizations', attributes: { locale, description: t.description, keywords: t.keywords, promotionalText: t.promotionalText, supportUrl: en.supportUrl, marketingUrl: en.marketingUrl }, relationships: { appStoreVersion: rel('appStoreVersions', ver.id) } })).data;
        const locs = (await all(`appInfos/${info.id}/appInfoLocalizations?limit=200`)).data;
        const privacyPolicyUrl = locs.find((l) => l.attributes.locale === 'en-US')?.attributes.privacyPolicyUrl;
        const attributes = { name: t.name, subtitle: t.subtitle, privacyPolicyUrl };
        const old = locs.find((l) => l.attributes.locale === locale);
        if (old) await api('PATCH', `appInfoLocalizations/${old.id}`, { type: 'appInfoLocalizations', id: old.id, attributes });
        else await api('POST', 'appInfoLocalizations', { type: 'appInfoLocalizations', attributes: { locale, ...attributes }, relationships: { appInfo: rel('appInfos', info.id) } });
        if (!app.attributes.primaryLocale.startsWith('en')) for (const f of SHOTS) await appleShot(loc.id, f);
        console.log(`APPLE ${locale}: toegevoegd`);
      });
    }
  }
  for (const v of versions.filter((v, i) => v === ver || v.attributes.appStoreState === 'READY_FOR_SALE').slice(0, 2)) {
    const l = (await all(`appStoreVersions/${v.id}/appStoreVersionLocalizations?limit=200`)).data;
    console.log(`APPLE talen ${v.attributes.versionString} ${v.attributes.appStoreState}: ${l.length} (${l.map((x) => x.attributes.locale).join(' ')}), hoofdtaal ${app.attributes.primaryLocale}`);
  }
}

async function apple() {
  const app = await findApp();
  await soft('apple talen', () => appleTalen(app));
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
  const get = (path, method = 'GET', body, type = 'application/json', upload = '') => call(`https://androidpublisher.googleapis.com/${upload}androidpublisher/v3/applications/nl.nielsscholtes.treck/${path}`, { method, body, headers: { authorization: `Bearer ${access_token}`, 'content-type': type } });
  const { id } = await get('edits', 'POST');
  await soft('play landen', async () => {
    const c = await get(`edits/${id}/countryAvailability/production`);
    console.log(`PLAY landen productie: ${(c.countries || []).length} (${(c.countries || []).map((x) => x.countryCode).join(' ')}), rest van de wereld: ${!!c.restOfWorld}`);
  });
  if (ADD) await soft('play toevoegen', async () => {
    const { defaultLanguage } = await get(`edits/${id}/details`);
    const live = Object.fromEntries(((await get(`edits/${id}/listings`)).listings || []).map((l) => [l.language, l]));
    const copy = (bron, codes) => codes.map((c) => [c, { name: live[bron].title, short: live[bron].shortDescription, description: live[bron].fullDescription }]);
    const nieuw = Object.fromEntries([...Object.entries(extra('play')), ...copy('en-GB', ['en-AU', 'en-CA', 'en-IN', 'en-SG', 'en-ZA']),
      ...copy('es-ES', ['es-419', 'es-US']), ...copy('fr-FR', ['fr-CA']), ...copy('pt-BR', ['pt-PT'])]);
    let n = 0;
    for (const [lang, t] of Object.entries(nieuw)) {
      if (live[lang]) continue;
      await soft(`PLAY ${lang}`, async () => {
        await get(`edits/${id}/listings/${lang}`, 'PUT', JSON.stringify({ language: lang, title: t.name, shortDescription: t.short, fullDescription: t.description }));
        n++;
        if (!defaultLanguage.startsWith('en')) for (const f of readdirSync('store/play-screens/en').sort()) await get(`edits/${id}/listings/${lang}/phoneScreenshots?uploadType=media`, 'POST', readFileSync(`store/play-screens/en/${f}`), 'image/jpeg', 'upload/');
      });
    }
    await get(`edits/${id}:commit`, 'POST');
    console.log(`PLAY: ${n} talen toegevoegd en opgeslagen, hoofdtaal ${defaultLanguage}`);
  });
  const view = ADD ? (await get('edits', 'POST')).id : id;
  await soft('play talen', async () => {
    const l = (await get(`edits/${view}/listings`)).listings || [];
    console.log(`PLAY talen: ${l.length} (${l.map((x) => x.language).join(' ')})`);
  });
  await get(`edits/${view}`, 'DELETE');
  await soft('play abonnementen', async () => {
    for (const s of (await get('subscriptions')).subscriptions || [])
      for (const p of s.basePlans || []) console.log(`PLAY abonnement ${s.productId}/${p.basePlanId} ${p.state}: ${(p.regionalConfigs || []).filter((r) => r.newSubscriberAvailability).length} landen, overige: ${!!p.otherRegionsConfig?.newSubscriberAvailability}`);
  });
}

await soft('apple', apple);
await soft('google', google);
