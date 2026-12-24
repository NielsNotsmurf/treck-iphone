// App Store Connect: een al geüploade build ter review indienen, na goedkeuring automatisch live. Geen pakketten van derden.
// Env: ASC_KEY (.p8), KEY_ID, ISSUER, MODE (check|submit), BUILD (buildnummer), NEWS_NL, NEWS_EN. check = alleen lezen.
import { createPrivateKey, sign } from 'node:crypto';

const BUNDLE = 'nl.nielsscholtes.treck.JN8CP6LD6D';
const { ASC_KEY, KEY_ID, ISSUER, MODE = 'check', BUILD = '', NEWS_NL = '', NEWS_EN = '' } = process.env;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const head = `${b64({ alg: 'ES256', kid: KEY_ID, typ: 'JWT' })}.${b64({ iss: ISSUER, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' })}`;
const jwt = `${head}.${sign('sha256', Buffer.from(head), { key: createPrivateKey(ASC_KEY), dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;

async function api(method, path, data) {
  const r = await fetch(`https://api.appstoreconnect.apple.com/v1/${path}`, { method, headers: { authorization: `Bearer ${jwt}`, 'content-type': 'application/json' }, body: data && JSON.stringify({ data }) });
  const t = await r.text();
  if (!r.ok) throw new Error(`${method} ${path.split('?')[0]} ${r.status} ${t.slice(0, 1200)}`);
  return t ? JSON.parse(t) : {};
}
const rel = (type, id) => ({ data: { type, id } });

const app = (await api('GET', `apps?filter[bundleId]=${BUNDLE}`)).data.find((a) => a.attributes.bundleId === BUNDLE);
if (!app) throw new Error('App niet gevonden');
const versions = (await api('GET', `apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=20`)).data;
for (const v of versions.slice(0, 5)) console.log(`versie ${v.attributes.versionString}: ${v.attributes.appStoreState}`);

if (MODE !== 'submit') {
  const b = await api('GET', `builds?filter[app]=${app.id}&sort=-uploadedDate&limit=5&include=preReleaseVersion`);
  for (const x of b.data) console.log(`build ${x.attributes.version} (versie ${b.included?.find((i) => i.id === x.relationships.preReleaseVersion?.data?.id)?.attributes.version}): ${x.attributes.processingState}`);
  console.log('Alleen gecontroleerd, niets ingediend.');
  process.exit(0);
}

if (!/^\d+$/.test(BUILD)) throw new Error('Geef het buildnummer');
if (!NEWS_NL || !NEWS_EN) throw new Error('Geef "Nieuw in deze versie" in NL en EN');
const found = await api('GET', `builds?filter[app]=${app.id}&filter[version]=${BUILD}&include=preReleaseVersion`);
const build = found.data[0];
if (!build) throw new Error(`Build ${BUILD} niet gevonden`);
if (build.attributes.processingState !== 'VALID') throw new Error(`Build ${BUILD} is nog niet verwerkt (${build.attributes.processingState})`);
const versionString = found.included.find((i) => i.type === 'preReleaseVersions').attributes.version;

// Bestaande bewerkbare versie hergebruiken, anders een nieuwe maken.
const editable = ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY'];
let ver = versions.find((v) => editable.includes(v.attributes.appStoreState));
const attributes = { versionString, releaseType: 'AFTER_APPROVAL' };
if (ver) await api('PATCH', `appStoreVersions/${ver.id}`, { type: 'appStoreVersions', id: ver.id, attributes });
else ver = (await api('POST', 'appStoreVersions', { type: 'appStoreVersions', attributes: { platform: 'IOS', ...attributes }, relationships: { app: rel('apps', app.id) } })).data;
await api('PATCH', `appStoreVersions/${ver.id}/relationships/build`, { type: 'builds', id: build.id });
for (const l of (await api('GET', `appStoreVersions/${ver.id}/appStoreVersionLocalizations`)).data)
  await api('PATCH', `appStoreVersionLocalizations/${l.id}`, { type: 'appStoreVersionLocalizations', id: l.id, attributes: { whatsNew: l.attributes.locale.startsWith('nl') ? NEWS_NL : NEWS_EN } });

const open = (await api('GET', `reviewSubmissions?filter[app]=${app.id}&filter[platform]=IOS&filter[state]=READY_FOR_REVIEW`)).data[0];
const sub = open || (await api('POST', 'reviewSubmissions', { type: 'reviewSubmissions', attributes: { platform: 'IOS' }, relationships: { app: rel('apps', app.id) } })).data;
await api('POST', 'reviewSubmissionItems', { type: 'reviewSubmissionItems', relationships: { reviewSubmission: rel('reviewSubmissions', sub.id), appStoreVersion: rel('appStoreVersions', ver.id) } });
await api('PATCH', `reviewSubmissions/${sub.id}`, { type: 'reviewSubmissions', id: sub.id, attributes: { submitted: true } });
console.log(`Versie ${versionString} (build ${BUILD}) ingediend; komt na goedkeuring vanzelf live.`);
