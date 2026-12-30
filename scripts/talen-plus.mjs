// Extra winkeltalen uit store/wereld.txt (+ winkelvarianten van bestaande teksten). Bestaande talen blijven ongemoeid.
// Blok: @code, naam, ondertitel, trefwoorden (- = geen), korte tekst, lege regel, beschrijving.
import { readFileSync } from 'node:fs';

const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const WEAR = { ios: 'Apple Health', play: 'Health Connect/Garmin/Fitbit' }, SHOP = { ios: 'Apple', play: 'Google Play' };
const LINKS = '\n\nhttps://treckapp.com/en/privacy#voorwaarden\nhttps://treckapp.com/en/privacy';

// Per winkel: taalcode → { name, subtitle, keywords, promotionalText, short, description }
export function extra(store) {
  const t = {};
  for (const block of readFileSync('store/wereld.txt', 'utf8').split(/^@/m).slice(1)) {
    const [code, name, subtitle, keywords, short, , ...body] = block.trimEnd().split('\n');
    const description = body.join('\n').replaceAll('{W}', WEAR[store]).replaceAll('{S}', SHOP[store]) + LINKS;
    t[code] = { name, subtitle, keywords: keywords === '-' ? undefined : keywords, promotionalText: short, short, description };
  }
  const talen = json('store/talen.json'), ios = json('store/teksten.json');
  const oud = (c) => ({ ...talen[c], description: talen[c][store] });
  // Varianten: dezelfde tekst als de moedertaal die er al staat.
  const map = { 'es-MX': 'es-ES', 'fr-CA': 'fr-FR', 'pt-PT': 'pt-BR' };
  if (store === 'ios') for (const [code, bron] of Object.entries(map)) t[code] = oud(bron); // Play: varianten komen uit de live tekst
  const rename = store === 'ios'
    ? { nb: ['no'], bn: ['bn-BD'], gu: ['gu-IN'], kn: ['kn-IN'], ml: ['ml-IN'], mr: ['mr-IN'], or: ['or-IN'], pa: ['pa-IN'], sl: ['sl-SI'], ta: ['ta-IN'], te: ['te-IN'], ur: ['ur-PK'] }
    : { az: ['az-AZ'], eu: ['eu-ES'], gl: ['gl-ES'], mk: ['mk-MK'], it: ['it-IT'], pl: ['pl-PL'], sv: ['sv-SE'], da: ['da-DK'], nb: ['no-NO'], fi: ['fi-FI'], tr: ['tr-TR'], ja: ['ja-JP'], ko: ['ko-KR'],
        cs: ['cs-CZ'], el: ['el-GR'], he: ['iw-IL'], hu: ['hu-HU'], 'zh-Hant': ['zh-TW', 'zh-HK'], ms: ['ms', 'ms-MY'], bn: ['bn-BD'], gu: ['gu'],
        kn: ['kn-IN'], ml: ['ml-IN'], mr: ['mr-IN'], or: [], pa: ['pa'], ta: ['ta-IN'], te: ['te-IN'], is: ['is-IS'], fa: ['fa', 'fa-IR', 'fa-AE', 'fa-AF'] };
  for (const [code, codes] of Object.entries(rename)) { const v = t[code]; delete t[code]; for (const c of codes) t[c] = v; }
  if (store === 'ios') {
    for (const c of ['af', 'sq', 'az', 'eu', 'be', 'bg', 'et', 'fil', 'gl', 'is', 'kk', 'lv', 'lt', 'mk', 'fa', 'sr', 'sw']) delete t[c]; // niet in de App Store
    for (const c of ['en-AU', 'en-CA']) t[c] = { ...ios['en-GB'] };
  }
  for (const [c, v] of Object.entries(t)) {
    const max = { name: 30, subtitle: 30, short: 80, keywords: 100, promotionalText: 170, description: 4000 };
    for (const [k, n] of Object.entries(max)) if (v[k] && [...v[k]].length > n) {
      if (k === 'subtitle' && store === 'play') continue;
      throw new Error(`${store} ${c} ${k}: ${[...v[k]].length} > ${n}`);
    }
  }
  return t;
}
