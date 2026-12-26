// Zet een getekende AAB (+ R8-mapping) in Google Play via de Developer API. Geen pakketten van derden (publieke repo, secret).
// Env: PLAY_JSON (serviceaccount-sleutel), TRACK (production|internal). Gebruik: node scripts/play-upload.mjs app.aab mapping.txt
import { readFileSync, readdirSync } from 'node:fs';
import { createSign } from 'node:crypto';

const [aab, mapping] = process.argv.slice(2);
const sa = JSON.parse(process.env.PLAY_JSON), track = process.env.TRACK || 'internal';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const head = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
const jwt = `${head}.${createSign('RSA-SHA256').update(head).sign(sa.private_key, 'base64url')}`;

async function call(url, opts) {
  const r = await fetch(url, opts), t = await r.text();
  if (!r.ok) throw new Error(`${r.status} ${t.slice(0, 600)}`);
  return t ? JSON.parse(t) : {};
}
const { access_token } = await call('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }) });
const app = 'androidpublisher/v3/applications/nl.nielsscholtes.treck/edits';
const api = (path, method = 'POST', body, type = 'application/json', upload = '') =>
  call(`https://androidpublisher.googleapis.com/${upload}${app}${path}`, { method, body, headers: { authorization: `Bearer ${access_token}`, 'content-type': type } });
if (track === 'check') { // alleen lezen: wat staat er per track, welke bundels en welke winkelteksten; niets wordt opgeslagen
  const { id } = await api('');
  for (const l of (await api(`/${id}/listings`, 'GET')).listings || []) {
    console.log(JSON.stringify(l));
    for (const type of ['icon', 'featureGraphic']) for (const i of (await api(`/${id}/listings/${l.language}/${type}`, 'GET')).images || []) // openbare winkelbeelden
      console.log(`bestand ${l.language} ${type} ${Buffer.from(await (await fetch(`${i.url}=s1024`)).arrayBuffer()).toString('base64')}`);
    for (const type of ['phoneScreenshots', 'sevenInchScreenshots', 'tenInchScreenshots', 'featureGraphic'])
      console.log(`beelden ${l.language} ${type}: ${((await api(`/${id}/listings/${l.language}/${type}`, 'GET')).images || []).map((i) => i.sha256).join(' ')}`);
  }
  for (const t of (await api(`/${id}/tracks`, 'GET')).tracks || []) console.log(`Track ${t.track}: ${(t.releases || []).map((r) => `${r.name || ''} [${r.versionCodes || ''}] ${r.status}`).join('; ')}`);
  console.log(`Bundels: ${((await api(`/${id}/bundles`, 'GET')).bundles || []).map((b) => b.versionCode).join(', ')}`);
  await api(`/${id}`, 'DELETE');
  process.exit(0);
}
if (track === 'listing') { // alleen de winkelteksten uit store/play.json: korte tekst, eerste alinea en de zin over gratis AI; de rest blijft staan
  const texts = JSON.parse(readFileSync('store/play.json', 'utf8'));
  const { id } = await api('');
  for (const l of (await api(`/${id}/listings`, 'GET')).listings || []) {
    const t = texts[l.language];
    if (!t) continue;
    const [from, to] = t.free;
    if (!l.fullDescription.includes(from) && !l.fullDescription.includes(to)) throw new Error(`${l.language}: zin over gratis AI niet gevonden`);
    const fullDescription = [t.intro, ...l.fullDescription.replace(from, to).split('\n\n').slice(1)].join('\n\n');
    await api(`/${id}/listings/${l.language}`, 'PATCH', JSON.stringify({ shortDescription: t.short, fullDescription }));
    console.log(`${l.language}: bijgewerkt`);
  }
  await api(`/${id}:commit`);
  process.exit(0);
}
if (track === 'talen') { // extra winkeltalen uit store/talen.json, met de Engelse telefoonschermen
  const texts = JSON.parse(readFileSync('store/talen.json', 'utf8'));
  const { id } = await api('');
  const PLAY = { 'zh-Hans': 'zh-CN', 'ar-SA': 'ar', hi: 'hi-IN', ru: 'ru-RU' }; // App Store-code → Play-code
  for (const [bron, t] of Object.entries(texts)) {
    const lang = PLAY[bron] || bron;
    await api(`/${id}/listings/${lang}`, 'PUT', JSON.stringify({ language: lang, title: t.name, shortDescription: t.short, fullDescription: t.play }));
    await api(`/${id}/listings/${lang}/phoneScreenshots`, 'DELETE');
    for (const n of readdirSync('store/play-screens/en').sort()) await api(`/${id}/listings/${lang}/phoneScreenshots?uploadType=media`, 'POST', readFileSync(`store/play-screens/en/${n}`), 'image/jpeg', 'upload/');
    console.log(`${lang}: tekst en schermen`);
  }
  await api(`/${id}:commit`);
  process.exit(0);
}
if (track === 'beelden') { // telefoonschermen (NL + EN) en de banner vervangen door wat in store/play-screens staat
  const { id } = await api('');
  const send = async (lang, type, files) => {
    await api(`/${id}/listings/${lang}/${type}`, 'DELETE');
    for (const file of files) await api(`/${id}/listings/${lang}/${type}?uploadType=media`, 'POST', readFileSync(file), file.endsWith('.png') ? 'image/png' : 'image/jpeg', 'upload/');
    console.log(`${lang} ${type}: ${files.length}`);
  };
  for (const [lang, dir] of [['nl-NL', 'nl'], ['en-GB', 'en'], ['en-US', 'en']])
    await send(lang, 'phoneScreenshots', readdirSync(`store/play-screens/${dir}`).sort().map((n) => `store/play-screens/${dir}/${n}`));
  await send('nl-NL', 'featureGraphic', ['store/play-screens/banner.png']);
  await api(`/${id}:commit`);
  process.exit(0);
}
const put = (path, file) => api(`${path}?uploadType=media`, 'POST', readFileSync(file), 'application/octet-stream', 'upload/');

const { id } = await api('');
// Staat de build al in Play (bv. via de interne test), dan niet opnieuw uploaden maar alleen op de track zetten.
let versionCode = Number(aab.match(/(\d+)\.aab$/)?.[1]);
if (!((await api(`/${id}/bundles`, 'GET')).bundles || []).some((b) => b.versionCode === versionCode)) {
  ({ versionCode } = await put(`/${id}/bundles`, aab));
  await put(`/${id}/apks/${versionCode}/deobfuscationFiles/proguard`, mapping); // bij een bestaande bundel mag dit niet meer
}
await api(`/${id}/tracks/${track}`, 'PUT', JSON.stringify({ releases: [{ versionCodes: [String(versionCode)], status: 'completed' }] }));
await api(`/${id}:commit`);
console.log(`Versie ${versionCode} staat in Play, track ${track}`);
