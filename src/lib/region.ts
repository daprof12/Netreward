// Country, currency and language of a visitor. The country comes from the internet address, as Cloudflare sees it. Nothing about the person is sent.
import { isLang, type Lang } from './i18n';

const CURRENCY = 'AED:AE AFN:AF ALL:AL AMD:AM AOA:AO ARS:AR AUD:AU,KI,NR,TV,NF,CX,CC AZN:AZ BAM:BA BBD:BB BDT:BD BGN:BG BHD:BH BIF:BI BND:BN BOB:BO BRL:BR BSD:BS BTN:BT BWP:BW BYN:BY BZD:BZ CAD:CA CDF:CD CHF:CH,LI CLP:CL CNY:CN COP:CO CRC:CR CUP:CU CVE:CV CZK:CZ DJF:DJ DKK:DK,GL,FO DOP:DO DZD:DZ EGP:EG ERN:ER ETB:ET EUR:AD,AT,BE,CY,DE,EE,ES,FI,FR,GF,GP,GR,HR,IE,IT,LT,LU,LV,MC,ME,MQ,MT,NL,PT,RE,SI,SK,SM,VA,XK,YT,PM,BL,MF,AX FJD:FJ GBP:GB,GG,IM,JE,GS GEL:GE GHS:GH GMD:GM GNF:GN GTQ:GT GYD:GY HKD:HK HNL:HN HTG:HT HUF:HU IDR:ID ILS:IL,PS INR:IN IQD:IQ IRR:IR ISK:IS JMD:JM JOD:JO JPY:JP KES:KE KGS:KG KHR:KH KMF:KM KRW:KR KWD:KW KYD:KY KZT:KZ LAK:LA LBP:LB LKR:LK LRD:LR LSL:LS LYD:LY MAD:MA,EH MDL:MD MGA:MG MKD:MK MMK:MM MNT:MN MOP:MO MRU:MR MUR:MU MVR:MV MWK:MW MXN:MX MYR:MY MZN:MZ NAD:NA NGN:NG NIO:NI NOK:NO,SJ NPR:NP NZD:NZ,CK,NU,TK,PN OMR:OM PEN:PE PGK:PG PHP:PH PKR:PK PLN:PL PYG:PY QAR:QA RON:RO RSD:RS RUB:RU RWF:RW SAR:SA SBD:SB SCR:SC SDG:SD SEK:SE SGD:SG SLE:SL SOS:SO SRD:SR SSP:SS STN:ST SYP:SY SZL:SZ THB:TH TJS:TJ TMT:TM TND:TN TOP:TO TRY:TR TTD:TT TWD:TW TZS:TZ UAH:UA UGX:UG USD:US,EC,SV,PA,PR,GU,VI,AS,MP,FM,MH,PW,TL,VG,TC,ZW,UM,IO,BQ UYU:UY UZS:UZ VES:VE VND:VN VUV:VU WST:WS XAF:CM,CF,CG,GA,GQ,TD XCD:AG,DM,GD,KN,LC,VC,AI,MS XOF:BJ,BF,CI,GW,ML,NE,SN,TG XPF:PF,NC,WF YER:YE ZAR:ZA ZMW:ZM';
/** Only the languages we have. The first one is the main language of the country. */
const LANGUAGE = 'ar:AE,BH,DZ,EG,IQ,JO,KW,LB,LY,MA,MR,OM,PS,QA,SA,SD,SY,TN,YE,EH fr:BE,BF,BJ,BI,CD,CF,CG,CI,FR,GA,GF,GN,GP,HT,LU,MC,ML,MQ,NC,NE,PF,PM,RE,SN,TG,WF,YT,BL,MF es:AR,BO,CL,CO,CR,CU,DO,EC,ES,GQ,GT,HN,MX,NI,PA,PE,PR,PY,SV,UY,VE,AD pt:AO,BR,CV,GW,MZ,PT,ST zh:CN,TW';
/** Countries with more than one of our languages. The language of the device decides between them. */
const MORE: Record<string, Lang[]> = { CA: ['en', 'fr'], CM: ['fr', 'en'], CH: ['fr', 'en'], TD: ['fr', 'ar'], DJ: ['fr', 'ar'], KM: ['ar', 'fr'], DZ: ['ar', 'fr'], MA: ['ar', 'fr'], TN: ['ar', 'fr'], MR: ['ar', 'fr'], LB: ['ar', 'fr'], RW: ['en', 'fr'], MU: ['en', 'fr'], SC: ['en', 'fr'], VU: ['en', 'fr'], MG: ['fr', 'en'], GQ: ['es', 'fr', 'pt'], US: ['en', 'es'], TL: ['pt', 'en'], MO: ['zh', 'pt', 'en'], HK: ['zh', 'en'], SG: ['en', 'zh'], MY: ['en', 'zh'], TW: ['zh', 'en'], AD: ['es', 'fr', 'pt'], PR: ['es', 'en'], SO: ['ar', 'en'], ER: ['ar', 'en'], IL: ['en', 'ar'], BE: ['fr', 'en'] };
const read = (list: string) => new Map(list.split(' ').flatMap((x) => { const [to, all] = x.split(':'); return all.split(',').map((c) => [c, to] as const); }));
const money = read(CURRENCY), speaks = read(LANGUAGE);

export const currencyOf = (country?: string | null) => money.get(country ?? '') ?? 'USD';
export const ALL_CURRENCIES = [...new Set(money.values())].sort();
/** The languages set on the device, first choice first. */
export function deviceLanguages(): string[] {
  try { const n = (globalThis as { navigator?: { languages?: readonly string[] } }).navigator?.languages; return (n?.length ? [...n] : [Intl.DateTimeFormat().resolvedOptions().locale]).map((x) => x.slice(0, 2).toLowerCase()); } catch { return []; }
}
/** The country decides. Where it has no language of ours, or several, the device decides. */
export function languageFor(country: string | null | undefined, device = deviceLanguages()): Lang {
  const ours = device.filter(isLang), here = MORE[country ?? ''] ?? (speaks.has(country ?? '') ? [speaks.get(country!) as Lang] : null);
  if (here) return ours.find((l) => here.includes(l)) ?? here[0];
  return ours[0] ?? 'en';
}
export const symbolOf = (code: string) => {
  try { return Intl.NumberFormat('en', { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? code; } catch { return code; }
};

/** The two-letter country of this internet address, or null. Our own website answers this through Cloudflare, without an account and without a key. */
export async function detectCountry(addresses: string[], wait = 4000): Promise<string | null> {
  for (const a of addresses) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), wait);
    try {
      const r = await fetch(`${a}/cdn-cgi/trace`, { signal: stop.signal, cache: 'no-store', credentials: 'omit' });
      const c = r.ok ? /^loc=([A-Z]{2})$/m.exec(await r.text())?.[1] : null;
      if (c && c !== 'XX' && c !== 'T1') return c; // T1 is the Tor network
    } catch { /* the next one */ } finally { clearTimeout(timer); }
  }
  return null;
}
