// App Store-pagina: check = alleen lezen. Niets wordt ooit ter review ingediend.
import { api, findApp } from './asc.mjs';

const app = await findApp();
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
