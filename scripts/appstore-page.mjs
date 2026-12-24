// App Store-pagina. check = alleen lezen; draft = concept-versie met teksten en schermen; test = concept-testpagina (A/B).
// Niets wordt ooit ter review ingediend of live gezet; dat doet de eigenaar.
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { api, findApp, rel } from './asc.mjs';

const DISPLAY = 'APP_IPHONE_61', VERSION = '1.10', TEST = 'AI-invoer als eerste beeld';
const MODE = process.env.MODE || 'check';
const DIR = { 'nl-NL': 'store/screens/nl', 'en-US': 'store/screens/en' };

async function upload(setId, path, fileName) {
  const buf = readFileSync(path);
  const shot = (await api('POST', 'appScreenshots', { type: 'appScreenshots', attributes: { fileName, fileSize: buf.length }, relationships: { appScreenshotSet: rel('appScreenshotSets', setId) } })).data;
  for (const op of shot.attributes.uploadOperations) {
    const r = await fetch(op.url, { method: op.method, headers: Object.fromEntries(op.requestHeaders.map((h) => [h.name, h.value])), body: buf.subarray(op.offset, op.offset + op.length) });
    if (!r.ok) throw new Error(`upload ${fileName} ${r.status}`);
  }
  await api('PATCH', `appScreenshots/${shot.id}`, { type: 'appScreenshots', id: shot.id, attributes: { uploaded: true, sourceFileChecksum: createHash('md5').update(buf).digest('hex') } });
  return shot.id;
}
const order = (setId, ids) => api('PATCH', `appScreenshotSets/${setId}/relationships/appScreenshots`, ids.map((id) => ({ type: 'appScreenshots', id })));

async function draft(app) {
  const versions = (await api('GET', `apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=10`)).data;
  let ver = versions.find((v) => ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED'].includes(v.attributes.appStoreState));
  if (!ver) ver = (await api('POST', 'appStoreVersions', { type: 'appStoreVersions', attributes: { platform: 'IOS', versionString: VERSION, releaseType: 'AFTER_APPROVAL' }, relationships: { app: rel('apps', app.id) } })).data;
  console.log(`concept: versie ${ver.attributes.versionString}`);
  const texts = JSON.parse(readFileSync('store/teksten.json', 'utf8'));
  for (const l of (await api('GET', `appStoreVersions/${ver.id}/appStoreVersionLocalizations`)).data) {
    const { locale } = l.attributes;
    if (texts[locale]) await api('PATCH', `appStoreVersionLocalizations/${l.id}`, { type: 'appStoreVersionLocalizations', id: l.id, attributes: texts[locale] });
    console.log(`${locale}: teksten bijgewerkt`);
    if (!DIR[locale]) continue;
    const set = (await api('GET', `appStoreVersionLocalizations/${l.id}/appScreenshotSets`)).data.find((x) => x.attributes.screenshotDisplayType === DISPLAY);
    if (!set) throw new Error(`geen schermen-set voor ${locale}`);
    const keep = [];
    for (const x of (await api('GET', `appScreenshotSets/${set.id}/appScreenshots`)).data) {
      if (x.attributes.fileName.startsWith('IMG_')) keep.push(x.id); // eigen beelden van de eigenaar blijven vooraan
      else await api('DELETE', `appScreenshots/${x.id}`);
    }
    const ids = [...keep];
    for (const f of readdirSync(DIR[locale]).sort().slice(0, 10 - keep.length)) ids.push(await upload(set.id, `${DIR[locale]}/${f}`, f));
    await order(set.id, ids);
    console.log(`${locale}: ${ids.length} schermen (${keep.length} eigen behouden)`);
  }
}

async function test(app) {
  const make = async (path, type, attributes, key, parentType, parent) => (await api('POST', path, { type, attributes, relationships: { [key]: rel(parentType, parent) } })).data;
  let exp = (await api('GET', `apps/${app.id}/appStoreVersionExperimentsV2`)).data.find((e) => e.attributes.name === TEST);
  if (exp && exp.attributes.state !== 'PREPARE_FOR_SUBMISSION') return console.log(`test loopt al: ${exp.attributes.state}`);
  exp ||= await make('v2/appStoreVersionExperiments', 'appStoreVersionExperiments', { name: TEST, platform: 'IOS', trafficProportion: 50 }, 'app', 'apps', app.id);
  const tr = (await api('GET', `v2/appStoreVersionExperiments/${exp.id}/appStoreVersionExperimentTreatments`)).data[0]
    || await make('appStoreVersionExperimentTreatments', 'appStoreVersionExperimentTreatments', { name: 'AI eerst' }, 'appStoreVersionExperimentV2', 'appStoreVersionExperiments', exp.id);
  const locs = (await api('GET', `appStoreVersionExperimentTreatments/${tr.id}/appStoreVersionExperimentTreatmentLocalizations`)).data;
  for (const [locale, dir] of Object.entries(DIR)) {
    const loc = locs.find((l) => l.attributes.locale === locale)
      || await make('appStoreVersionExperimentTreatmentLocalizations', 'appStoreVersionExperimentTreatmentLocalizations', { locale }, 'appStoreVersionExperimentTreatment', 'appStoreVersionExperimentTreatments', tr.id);
    const set = (await api('GET', `appStoreVersionExperimentTreatmentLocalizations/${loc.id}/appScreenshotSets`)).data.find((x) => x.attributes.screenshotDisplayType === DISPLAY)
      || await make('appScreenshotSets', 'appScreenshotSets', { screenshotDisplayType: DISPLAY }, 'appStoreVersionExperimentTreatmentLocalization', 'appStoreVersionExperimentTreatmentLocalizations', loc.id);
    for (const x of (await api('GET', `appScreenshotSets/${set.id}/appScreenshots`)).data) await api('DELETE', `appScreenshots/${x.id}`);
    const files = readdirSync(dir).sort(), ids = [];
    for (const f of [files[1], files[0], ...files.slice(2)]) ids.push(await upload(set.id, `${dir}/${f}`, f));
    await order(set.id, ids);
    console.log(`${locale}: ${ids.length} testschermen geplaatst`);
  }
  console.log('Test staat klaar als concept, niet gestart.');
}

const app = await findApp();
if (MODE === 'draft') await draft(app);
if (MODE === 'test') await test(app);
const versions = (await api('GET', `apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=3`)).data;
for (const v of versions.slice(0, 1)) {
  console.log(`versie ${v.attributes.versionString}: ${v.attributes.appStoreState}`);
  for (const l of (await api('GET', `appStoreVersions/${v.id}/appStoreVersionLocalizations`)).data) {
    const a = l.attributes;
    console.log(`\n[${a.locale}] trefwoorden: ${a.keywords}\npromo: ${a.promotionalText}\nbeschrijving:\n${a.description}`);
    for (const s of (await api('GET', `appStoreVersionLocalizations/${l.id}/appScreenshotSets?include=appScreenshots&limit=20`)).data)
      console.log(`  schermen ${s.attributes.screenshotDisplayType}: ${s.relationships.appScreenshots.data?.length ?? '?'} ${(await api('GET', `appScreenshotSets/${s.id}/appScreenshots`)).data.map((x) => x.attributes.fileName).join(', ')}`);
  }
}
for (const i of (await api('GET', `apps/${app.id}/appInfos`)).data)
  for (const l of (await api('GET', `appInfos/${i.id}/appInfoLocalizations`)).data) console.log(`info ${i.attributes.appStoreState} [${l.attributes.locale}]: ${l.attributes.name} | ${l.attributes.subtitle}`);
for (const p of (await api('GET', `apps/${app.id}/appCustomProductPages`)).data) console.log(`eigen pagina: ${p.attributes.name} (${p.attributes.visible ? 'zichtbaar' : 'verborgen'})`);
for (const e of (await api('GET', `apps/${app.id}/appStoreVersionExperimentsV2`)).data) console.log(`test: ${e.attributes.name}: ${e.attributes.state}`);
