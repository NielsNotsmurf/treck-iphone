// Downloadcijfers uit App Store Connect (Analytics Reports API). Uitvoer versleuteld: de logs van deze repo zijn openbaar.
import { createPublicKey, publicEncrypt, randomBytes, createCipheriv, constants } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { api, findApp, rel } from './asc.mjs';
const PUB = `-----BEGIN PUBLIC KEY-----
MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAvhiIFB51ZYX5BJoYT1OJ
YpzJdMHCDIKmdfY3V+mULjLOVuFiDUlevmG2w+YUposV+R5c+ovPzvFtMvaQ19pL
sSeobDv0Mahyo1ok0TiNkMagyDGNLRHpVyrNIW3vq0PUnZVEY67dj8LSh8EhvbV+
sZYyAr5hp5PPAG0+wNoxC0uwCJ/Q0aVsY0QL35ItYMVIkaJqF9kTvc7GYUYoQ6cr
0ynIXHBqjvBzm4G4cONuGxm9TOEE3kqk9Cheob4l3qZHoz2TTVRtrCs+sPNe8dli
GDzJMrpZmZuj4ShuHxzbhUXZVbUGEbYgPZsM1iv8lFQTwHUgzUcK5WOvTt/GrQbF
+v8nlVzArZuWIElscE4tv1vJ4slq8qsSc/N2fkz5ELGLtQ5QKPdYaEhFe0LRpeDn
OUGIO0G22Mkj55H1zCmScVmaYjMoTpeuPiAy6BBUn5ZWfZdimlxx3GDIpeRrh9zd
iX0t9C1yegRtYPYnMqOhSa67VWFjrAnizQrKm78q46gfAgMBAAE=
-----END PUBLIC KEY-----`;
let recipient;
try {
  const b64 = process.env.REPORT_RECIPIENT_KEY || '';
  if (b64 && (b64.length > 4096 || Buffer.from(b64, 'base64').toString('base64') !== b64)) throw new Error();
  recipient = b64 ? createPublicKey({ key: Buffer.from(b64, 'base64'), format: 'der', type: 'spki' }) : createPublicKey(PUB);
  if (recipient.asymmetricKeyType !== 'rsa' || ![2048, 3072, 4096].includes(recipient.asymmetricKeyDetails.modulusLength)) throw new Error();
} catch {
  console.error('Invalid report recipient: expected a base64 DER RSA public key (2048, 3072 or 4096 bits).');
  process.exit(1);
}
const out = [];
const say = (s) => out.push(s);
try {
  const app = await findApp();
  let reqs = (await api('GET', `apps/${app.id}/analyticsReportRequests`)).data;
  for (const type of ['ONE_TIME_SNAPSHOT', 'ONGOING']) if (!reqs.some((r) => r.attributes.accessType === type)) {
    try { await api('POST', 'analyticsReportRequests', { type: 'analyticsReportRequests', attributes: { accessType: type }, relationships: { app: rel('apps', app.id) } }); say(`aangevraagd ${type}`); } catch (e) { say(e.message); }
  }
  reqs = (await api('GET', `apps/${app.id}/analyticsReportRequests`)).data;
  for (const r of reqs) {
    const reports = (await api('GET', `analyticsReportRequests/${r.id}/reports?limit=200`)).data.filter((x) => /Download/i.test(x.attributes.name) && !/Detailed/i.test(x.attributes.name));
    say(`${r.attributes.accessType}: ${reports.map((x) => x.attributes.name).join('; ') || 'nog geen rapporten'}`);
    for (const rep of reports) {
      const inst = (await api('GET', `analyticsReports/${rep.id}/instances?filter[granularity]=DAILY&limit=200`)).data;
      say(`${rep.attributes.name}: ${inst.length} dagen`);
      for (const i of inst) for (const seg of (await api('GET', `analyticsReportInstances/${i.id}/segments`)).data) say(gunzipSync(Buffer.from(await (await fetch(seg.attributes.url)).arrayBuffer())).toString());
    }
  }
} catch (e) { say(e.message); }
const key = randomBytes(32), iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv), data = Buffer.concat([c.update(out.join('\n')), c.final()]);
console.log('CIJFERS:' + [publicEncrypt({ key: recipient, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, key), iv, c.getAuthTag(), data].map((b) => b.toString('base64')).join('.'));
