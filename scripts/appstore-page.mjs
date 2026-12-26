// App Store-pagina. check = alleen lezen; draft = concept-versie met teksten en schermen; test = concept-testpagina (A/B);
// assets = header en zoekbeeld in de mediabibliotheek zetten.
// Niets wordt ooit ter review ingediend of live gezet; dat doet de eigenaar.
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { api, findApp, rel } from './asc.mjs';

const DISPLAY = 'APP_IPHONE_61', VERSION = '1.10', TEST = 'Rustig of 3D', OLD_TEST = 'AI-invoer als eerste beeld';
const MODE = process.env.MODE || 'check';
const DIR = { 'nl-NL': 'store/screens/nl', 'en-US': 'store/screens/en' };
const TEST_DIR = { 'nl-NL': 'store/screens-test/nl', 'en-US': 'store/screens-test/en' };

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
    if (texts[locale]) {
      const { name, subtitle, ...attributes } = texts[locale]; // naam en ondertitel horen bij appInfo
      await api('PATCH', `appStoreVersionLocalizations/${l.id}`, { type: 'appStoreVersionLocalizations', id: l.id, attributes });
    }
    console.log(`${locale}: teksten bijgewerkt`);
    if (!DIR[locale]) continue;
    const set = (await api('GET', `appStoreVersionLocalizations/${l.id}/appScreenshotSets`)).data.find((x) => x.attributes.screenshotDisplayType === DISPLAY);
    if (!set) throw new Error(`geen schermen-set voor ${locale}`);
    for (const x of (await api('GET', `appScreenshotSets/${set.id}/appScreenshots`)).data) await api('DELETE', `appScreenshots/${x.id}`);
    const ids = [];
    for (const f of readdirSync(DIR[locale]).sort()) ids.push(await upload(set.id, `${DIR[locale]}/${f}`, f));
    await order(set.id, ids);
    console.log(`${locale}: ${ids.length} schermen`);
  }
  for (const i of (await api('GET', `apps/${app.id}/appInfos`)).data.filter((i) => i.attributes.appStoreState === 'PREPARE_FOR_SUBMISSION'))
    for (const l of (await api('GET', `appInfos/${i.id}/appInfoLocalizations`)).data) {
      const { name, subtitle } = texts[l.attributes.locale] || {};
      if (name) await api('PATCH', `appInfoLocalizations/${l.id}`, { type: 'appInfoLocalizations', id: l.id, attributes: { name, subtitle } });
    }
}

// Alleen teksten: actietekst op de live versie (mag zonder review), actietekst + beschrijving op een concept-versie. Schermen blijven staan.
async function teksten(app) {
  const texts = JSON.parse(readFileSync('store/teksten.json', 'utf8'));
  let seenLive = false; // alleen de nieuwste live versie (lijst staat nieuwste eerst)
  for (const v of (await api('GET', `apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=10`)).data) {
    const live = v.attributes.appStoreState === 'READY_FOR_SALE';
    if (!live && v.attributes.appStoreState !== 'PREPARE_FOR_SUBMISSION') continue;
    if (live && seenLive) continue;
    seenLive ||= live;
    for (const l of (await api('GET', `appStoreVersions/${v.id}/appStoreVersionLocalizations`)).data) {
      const t = texts[l.attributes.locale];
      if (!t) continue;
      const attributes = live ? { promotionalText: t.promotionalText } : { promotionalText: t.promotionalText, description: t.description };
      await api('PATCH', `appStoreVersionLocalizations/${l.id}`, { type: 'appStoreVersionLocalizations', id: l.id, attributes });
      console.log(`${v.attributes.versionString} ${l.attributes.locale}: bijgewerkt`);
    }
  }
}

// Extra winkeltalen (store/talen.json) op de concept-versie, met de Engelse telefoonschermen. Niets wordt ingediend.
async function talen(app) {
  const texts = JSON.parse(readFileSync('store/talen.json', 'utf8'));
  const ver = (await api('GET', `apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=10`)).data.find((v) => ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED'].includes(v.attributes.appStoreState));
  if (!ver) throw new Error('geen concept-versie');
  const list = async () => (await api('GET', `appStoreVersions/${ver.id}/appStoreVersionLocalizations`)).data;
  const en = (await list()).find((l) => l.attributes.locale === 'en-US').attributes;
  for (const [locale, t] of Object.entries(texts)) {
    const attributes = { description: t.ios, keywords: t.keywords, promotionalText: t.promotionalText, supportUrl: en.supportUrl, marketingUrl: en.marketingUrl };
    let loc = (await list()).find((l) => l.attributes.locale === locale);
    if (loc) await api('PATCH', `appStoreVersionLocalizations/${loc.id}`, { type: 'appStoreVersionLocalizations', id: loc.id, attributes });
    else loc = (await api('POST', 'appStoreVersionLocalizations', { type: 'appStoreVersionLocalizations', attributes: { locale, ...attributes }, relationships: { appStoreVersion: rel('appStoreVersions', ver.id) } })).data;
    let set = (await api('GET', `appStoreVersionLocalizations/${loc.id}/appScreenshotSets`)).data.find((x) => x.attributes.screenshotDisplayType === DISPLAY);
    set ||= (await api('POST', 'appScreenshotSets', { type: 'appScreenshotSets', attributes: { screenshotDisplayType: DISPLAY }, relationships: { appStoreVersionLocalization: rel('appStoreVersionLocalizations', loc.id) } })).data;
    for (const x of (await api('GET', `appScreenshotSets/${set.id}/appScreenshots`)).data) await api('DELETE', `appScreenshots/${x.id}`);
    const ids = [];
    for (const f of readdirSync(DIR['en-US']).sort()) ids.push(await upload(set.id, `${DIR['en-US']}/${f}`, f));
    await order(set.id, ids);
    console.log(`${ver.attributes.versionString} ${locale}: tekst en ${ids.length} schermen`);
  }
  for (const i of (await api('GET', `apps/${app.id}/appInfos`)).data.filter((i) => i.attributes.appStoreState === 'PREPARE_FOR_SUBMISSION')) {
    const locs = (await api('GET', `appInfos/${i.id}/appInfoLocalizations`)).data;
    const privacyPolicyUrl = locs.find((l) => l.attributes.locale === 'en-US')?.attributes.privacyPolicyUrl;
    for (const [locale, { name, subtitle }] of Object.entries(texts)) {
      const loc = locs.find((l) => l.attributes.locale === locale), attributes = { name, subtitle, privacyPolicyUrl };
      if (loc) await api('PATCH', `appInfoLocalizations/${loc.id}`, { type: 'appInfoLocalizations', id: loc.id, attributes });
      else await api('POST', 'appInfoLocalizations', { type: 'appInfoLocalizations', attributes: { locale, ...attributes }, relationships: { appInfo: rel('appInfos', i.id) } });
      console.log(`${locale}: naam en ondertitel`);
    }
  }
}

// Video's op het concept vervangen (store/video/{nl,en}.mp4: zonder prijs, 'gratis' of andere winkels).
async function video(app) {
  const ver = (await api('GET', `apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=10`)).data.find((v) => v.attributes.appStoreState === 'PREPARE_FOR_SUBMISSION');
  if (!ver) throw new Error('geen concept-versie');
  for (const l of (await api('GET', `appStoreVersions/${ver.id}/appStoreVersionLocalizations`)).data) {
    const { locale } = l.attributes, lang = locale.slice(0, 2);
    for (const set of (await api('GET', `appStoreVersionLocalizations/${l.id}/appPreviewSets`)).data) {
      const old = (await api('GET', `appPreviewSets/${set.id}/appPreviews`)).data;
      const buf = readFileSync(`store/video/${lang}.mp4`);
      for (const x of old) await api('DELETE', `appPreviews/${x.id}`);
      const pv = (await api('POST', 'appPreviews', { type: 'appPreviews', attributes: { fileName: `treck-${lang}-v2.mp4`, fileSize: buf.length, mimeType: 'video/mp4' }, relationships: { appPreviewSet: rel('appPreviewSets', set.id) } })).data;
      for (const op of pv.attributes.uploadOperations) {
        const r = await fetch(op.url, { method: op.method, headers: Object.fromEntries(op.requestHeaders.map((h) => [h.name, h.value])), body: buf.subarray(op.offset, op.offset + op.length) });
        if (!r.ok) throw new Error(`upload video ${locale} ${r.status}`);
      }
      await api('PATCH', `appPreviews/${pv.id}`, { type: 'appPreviews', id: pv.id, attributes: { uploaded: true, sourceFileChecksum: createHash('md5').update(buf).digest('hex') } });
      console.log(`${ver.attributes.versionString} ${locale} ${set.attributes.previewType}: video vervangen (${old.length} oud)`);
    }
  }
}

async function test(app) {
  const make = async (path, type, attributes, key, parentType, parent) => (await api('POST', path, { type, attributes, relationships: { [key]: rel(parentType, parent) } })).data;
  const all = (await api('GET', `apps/${app.id}/appStoreVersionExperimentsV2`)).data;
  const old = all.find((e) => e.attributes.name === OLD_TEST && e.attributes.state === 'PREPARE_FOR_SUBMISSION');
  if (old) await api('DELETE', `v2/appStoreVersionExperiments/${old.id}`);
  let exp = all.find((e) => e.attributes.name === TEST);
  if (exp && exp.attributes.state !== 'PREPARE_FOR_SUBMISSION') return console.log(`test loopt al: ${exp.attributes.state}`);
  exp ||= await make('v2/appStoreVersionExperiments', 'appStoreVersionExperiments', { name: TEST, platform: 'IOS', trafficProportion: 50 }, 'app', 'apps', app.id);
  const tr = (await api('GET', `v2/appStoreVersionExperiments/${exp.id}/appStoreVersionExperimentTreatments`)).data[0]
    || await make('appStoreVersionExperimentTreatments', 'appStoreVersionExperimentTreatments', { name: 'Rustig' }, 'appStoreVersionExperimentV2', 'appStoreVersionExperiments', exp.id);
  const locs = (await api('GET', `appStoreVersionExperimentTreatments/${tr.id}/appStoreVersionExperimentTreatmentLocalizations`)).data;
  for (const [locale, dir] of Object.entries(TEST_DIR)) {
    const loc = locs.find((l) => l.attributes.locale === locale)
      || await make('appStoreVersionExperimentTreatmentLocalizations', 'appStoreVersionExperimentTreatmentLocalizations', { locale }, 'appStoreVersionExperimentTreatment', 'appStoreVersionExperimentTreatments', tr.id);
    const set = (await api('GET', `appStoreVersionExperimentTreatmentLocalizations/${loc.id}/appScreenshotSets`)).data.find((x) => x.attributes.screenshotDisplayType === DISPLAY)
      || await make('appScreenshotSets', 'appScreenshotSets', { screenshotDisplayType: DISPLAY }, 'appStoreVersionExperimentTreatmentLocalization', 'appStoreVersionExperimentTreatmentLocalizations', loc.id);
    for (const x of (await api('GET', `appScreenshotSets/${set.id}/appScreenshots`)).data) await api('DELETE', `appScreenshots/${x.id}`);
    const ids = [];
    for (const f of readdirSync(dir).sort()) ids.push(await upload(set.id, `${dir}/${f}`, f));
    await order(set.id, ids);
    console.log(`${locale}: ${ids.length} testschermen geplaatst`);
  }
  console.log('Test staat klaar als concept, niet gestart.');
}

// Creative assets: uploaden en op de concept-versie zetten; ze gaan pas mee ter review als die versie wordt ingediend.
async function assets(app) {
  const lib = (await api('GET', `apps/${app.id}/assetLibrary`)).data;
  const have = (await api('GET', `appAssetLibraries/${lib.id}/images?limit=200`)).data;
  const ver = (await api('GET', `apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=10`)).data.find((v) => v.attributes.appStoreState === 'PREPARE_FOR_SUBMISSION');
  if (!ver) throw new Error('geen concept-versie');
  const locs = (await api('GET', `appStoreVersions/${ver.id}/appStoreVersionLocalizations`)).data;
  for (const [locale, L] of [['nl-NL', 'nl'], ['en-US', 'en'], ['en-GB', 'en']])
    for (const [name, placementType] of [['header', 'PRODUCT_PAGE_HEADER_ASSET'], ['zoekresultaat', 'APP_STORE_SEARCH_RESULTS_ASSET']]) {
      const loc = locs.find((l) => l.attributes.locale === locale);
      const buf = readFileSync(`store/assets/${L}/${name}.png`);
      const referenceName = `treck-${name}-${L}-${createHash('md5').update(buf).digest('hex').slice(0, 8)}`;
      let img = have.find((x) => x.attributes.referenceName === referenceName && x.attributes.state !== 'FAILED');
      if (!img) {
        img = (await api('POST', 'appAssetLibraryImages', { type: 'appAssetLibraryImages', attributes: { fileName: `${referenceName}.png`, fileSize: buf.length, category: 'CREATIVE_ASSETS', referenceName }, relationships: { assetLibrary: rel('appAssetLibraries', lib.id) } })).data;
        for (const op of img.attributes.uploadOperations) {
          const r = await fetch(op.url, { method: op.method, headers: Object.fromEntries(op.requestHeaders.map((h) => [h.name, h.value])), body: buf.subarray(op.offset, op.offset + op.length) });
          if (!r.ok) throw new Error(`upload ${referenceName} ${r.status}`);
        }
        await api('PATCH', `appAssetLibraryImages/${img.id}`, { type: 'appAssetLibraryImages', id: img.id, attributes: { uploaded: true } });
        have.push(img);
      }
      for (let n = 0; n < 30 && ['AWAITING_UPLOAD', 'UPLOAD_COMPLETE'].includes(img.attributes.state); n++) {
        await new Promise((ok) => setTimeout(ok, 5000));
        img = (await api('GET', `appAssetLibraryImages/${img.id}`)).data;
      }
      console.log(`${referenceName}: ${img.attributes.state}${img.attributes.stateDetails ? ` ${JSON.stringify(img.attributes.stateDetails)}` : ''}`);
      const old = (await api('GET', `appStoreVersionLocalizations/${loc.id}/placements?filter[placementType]=${placementType}&include=image`)).data;
      if (old.some((p) => p.relationships?.image?.data?.id === img.id)) { console.log(`${locale}: ${name} stond al`); continue; }
      for (const p of old) await api('DELETE', `appAssetLibraryPlacements/${p.id}`);
      const p = (await api('POST', 'appAssetLibraryPlacements', { type: 'appAssetLibraryPlacements', attributes: { placementType, placementGroup: 'DEFAULT_PROFILE' }, relationships: { image: rel('appAssetLibraryImages', img.id), appStoreVersionLocalization: rel('appStoreVersionLocalizations', loc.id) } })).data;
      console.log(`${locale}: ${name} geplaatst (${p.attributes.state})`);
    }
}

// Alleen de iPad-schermen op de concept-versie vervangen (live kan niet meer); iPhone en teksten blijven ongemoeid.
async function ipad(app) {
  const versions = (await api('GET', `apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=10`)).data;
  let ver = versions.find((v) => v.attributes.appStoreState === 'PREPARE_FOR_SUBMISSION');
  if (!ver) ver = (await api('POST', 'appStoreVersions', { type: 'appStoreVersions', attributes: { platform: 'IOS', versionString: '1.11', releaseType: 'AFTER_APPROVAL' }, relationships: { app: rel('apps', app.id) } })).data;
  console.log(`concept: versie ${ver.attributes.versionString}`);
  for (const l of (await api('GET', `appStoreVersions/${ver.id}/appStoreVersionLocalizations`)).data) {
    const L = { 'nl-NL': 'nl', 'en-US': 'en' }[l.attributes.locale];
    if (!L) continue;
    // iPad voor beide talen; iPhone alleen Engels (getalnotatie 1,090)
    const jobs = [['APP_IPAD_PRO_3GEN_129', `store/screens-ipad/${L}`], ...(L === 'en' ? [[DISPLAY, DIR['en-US']]] : [])];
    for (const [type, dir] of jobs) {
      const set = (await api('GET', `appStoreVersionLocalizations/${l.id}/appScreenshotSets`)).data.find((x) => x.attributes.screenshotDisplayType === type)
        || (await api('POST', 'appScreenshotSets', { type: 'appScreenshotSets', attributes: { screenshotDisplayType: type }, relationships: { appStoreVersionLocalization: rel('appStoreVersionLocalizations', l.id) } })).data;
      for (const x of (await api('GET', `appScreenshotSets/${set.id}/appScreenshots`)).data) await api('DELETE', `appScreenshots/${x.id}`);
      const ids = [];
      for (const f of readdirSync(dir).sort()) ids.push(await upload(set.id, `${dir}/${f}`, f));
      await order(set.id, ids);
      console.log(`${l.attributes.locale} ${type}: ${ids.length} schermen`);
    }
  }
}

const app = await findApp();
if (MODE === 'draft') await draft(app);
if (MODE === 'ipad') await ipad(app);
if (MODE === 'teksten') await teksten(app);
if (MODE === 'talen') await talen(app);
if (MODE === 'video') await video(app);
if (MODE === 'test') await test(app);
if (MODE === 'test-indienen') {
  // Alleen de A/B-test ter review; starten is een aparte stap.
  const exp = (await api('GET', `apps/${app.id}/appStoreVersionExperimentsV2`)).data.find((e) => e.attributes.name === TEST);
  if (exp?.attributes.state !== 'PREPARE_FOR_SUBMISSION') throw new Error(`test niet klaar om in te dienen: ${exp?.attributes.state}`);
  const open = (await api('GET', `reviewSubmissions?filter[app]=${app.id}&filter[platform]=IOS&filter[state]=READY_FOR_REVIEW`)).data[0];
  const sub = open || (await api('POST', 'reviewSubmissions', { type: 'reviewSubmissions', attributes: { platform: 'IOS' }, relationships: { app: rel('apps', app.id) } })).data;
  await api('POST', 'reviewSubmissionItems', { type: 'reviewSubmissionItems', relationships: { reviewSubmission: rel('reviewSubmissions', sub.id), appStoreVersionExperimentV2: rel('appStoreVersionExperiments', exp.id) } });
  await api('PATCH', `reviewSubmissions/${sub.id}`, { type: 'reviewSubmissions', id: sub.id, attributes: { submitted: true } });
  console.log('A/B-test ingediend ter review.');
}
if (MODE === 'assets') await assets(app);
const versions = (await api('GET', `apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=3`)).data;
for (const v of versions.slice(0, 1)) {
  console.log(`versie ${v.attributes.versionString}: ${v.attributes.appStoreState}`);
  for (const l of (await api('GET', `appStoreVersions/${v.id}/appStoreVersionLocalizations`)).data) {
    const a = l.attributes;
    console.log(`\n[${a.locale}] trefwoorden: ${a.keywords}\npromo: ${a.promotionalText}\nbeschrijving:\n${a.description}`);
    for (const s of (await api('GET', `appStoreVersionLocalizations/${l.id}/appScreenshotSets?include=appScreenshots&limit=20`)).data)
      console.log(`  schermen ${s.attributes.screenshotDisplayType}: ${s.relationships.appScreenshots.data?.length ?? '?'} ${(await api('GET', `appScreenshotSets/${s.id}/appScreenshots`)).data.map((x) => x.attributes.fileName).join(', ')}`);
    for (const s of (await api('GET', `appStoreVersionLocalizations/${l.id}/appPreviewSets`)).data)
      console.log(`  video ${s.attributes.previewType}: ${(await api('GET', `appPreviewSets/${s.id}/appPreviews`)).data.map((x) => `${x.attributes.fileName} [${x.attributes.videoDeliveryState?.state || x.attributes.assetDeliveryState?.state}]`).join(', ')}`);
  }
}
for (const i of (await api('GET', `apps/${app.id}/appInfos`)).data)
  for (const l of (await api('GET', `appInfos/${i.id}/appInfoLocalizations`)).data) console.log(`info ${i.attributes.appStoreState} [${l.attributes.locale}]: ${l.attributes.name} | ${l.attributes.subtitle}`);
for (const p of (await api('GET', `apps/${app.id}/appCustomProductPages`)).data) console.log(`eigen pagina: ${p.attributes.name} (${p.attributes.visible ? 'zichtbaar' : 'verborgen'})`);
for (const e of (await api('GET', `apps/${app.id}/appStoreVersionExperimentsV2`)).data) console.log(`test: ${e.attributes.name}: ${e.attributes.state}`);

// Vindbaarheid en indienklaar. Publieke logs: van de reviewgegevens alleen of ze zijn ingevuld, nooit de waarden.
if (MODE === 'check') {
  const get = async (path) => { try { return (await api('GET', path)).data; } catch (e) { return console.log(`niet leesbaar: ${path.split('?')[0]} (${e.message.match(/ \d{3} /)?.[0]?.trim()})`); } };
  console.log(`rechten inhoud: ${app.attributes.contentRightsDeclaration}, hoofdtaal: ${app.attributes.primaryLocale}`);
  for (const i of (await get(`apps/${app.id}/appInfos`)) || []) {
    if (i.attributes.appStoreState !== 'PREPARE_FOR_SUBMISSION') continue;
    for (const c of ['primaryCategory', 'secondaryCategory']) console.log(`${c}: ${(await get(`appInfos/${i.id}/${c}`))?.id}`);
    console.log(`leeftijd: ${i.attributes.appStoreAgeRating}`);
    for (const l of (await get(`appInfos/${i.id}/appInfoLocalizations`)) || []) console.log(`privacy-url ${l.attributes.locale}: ${l.attributes.privacyPolicyUrl}`);
  }
  const v = ((await get(`apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=3`)) || [])[0];
  console.log(`versie ${v.attributes.versionString}: copyright ${v.attributes.copyright}, release ${v.attributes.releaseType}`);
  for (const l of (await get(`appStoreVersions/${v.id}/appStoreVersionLocalizations`)) || []) console.log(`urls ${l.attributes.locale}: support ${l.attributes.supportUrl}, marketing ${l.attributes.marketingUrl}, nieuw ${l.attributes.whatsNew ? 'ingevuld' : 'leeg'}`);
  const rd = await get(`appStoreVersions/${v.id}/appStoreReviewDetail`);
  console.log(`reviewgegevens: ${rd ? ['contactEmail', 'contactPhone', 'demoAccountName', 'demoAccountPassword', 'notes'].map((k) => `${k}=${rd.attributes[k] ? 'ja' : 'nee'}`).join(' ') + ` demo verplicht=${rd.attributes.demoAccountRequired}` : 'ontbreken'}`);
}
