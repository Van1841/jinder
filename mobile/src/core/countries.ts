import type { PayPeriod } from './types';

/**
 * Every UN member state plus a few common territories: [ISO code, English name, ISO 4217 currency].
 * Names are shown in the user's language through Intl.DisplayNames where the device supports it, and fall
 * back to the English name here. Check currencies before launch: a few change (for example Bulgaria
 * adopted the euro on 1 Jan 2026).
 */
const RAW = `AF|Afghanistan|AFN
AL|Albania|ALL
DZ|Algeria|DZD
AD|Andorra|EUR
AO|Angola|AOA
AG|Antigua and Barbuda|XCD
AR|Argentina|ARS
AM|Armenia|AMD
AU|Australia|AUD
AT|Austria|EUR
AZ|Azerbaijan|AZN
BS|Bahamas|BSD
BH|Bahrain|BHD
BD|Bangladesh|BDT
BB|Barbados|BBD
BY|Belarus|BYN
BE|Belgium|EUR
BZ|Belize|BZD
BJ|Benin|XOF
BT|Bhutan|BTN
BO|Bolivia|BOB
BA|Bosnia and Herzegovina|BAM
BW|Botswana|BWP
BR|Brazil|BRL
BN|Brunei|BND
BG|Bulgaria|EUR
BF|Burkina Faso|XOF
BI|Burundi|BIF
CV|Cabo Verde|CVE
KH|Cambodia|KHR
CM|Cameroon|XAF
CA|Canada|CAD
CF|Central African Republic|XAF
TD|Chad|XAF
CL|Chile|CLP
CN|China|CNY
CO|Colombia|COP
KM|Comoros|KMF
CG|Congo|XAF
CD|Congo (DRC)|CDF
CR|Costa Rica|CRC
CI|Côte d'Ivoire|XOF
HR|Croatia|EUR
CU|Cuba|CUP
CY|Cyprus|EUR
CZ|Czechia|CZK
DK|Denmark|DKK
DJ|Djibouti|DJF
DM|Dominica|XCD
DO|Dominican Republic|DOP
EC|Ecuador|USD
EG|Egypt|EGP
SV|El Salvador|USD
GQ|Equatorial Guinea|XAF
ER|Eritrea|ERN
EE|Estonia|EUR
SZ|Eswatini|SZL
ET|Ethiopia|ETB
FJ|Fiji|FJD
FI|Finland|EUR
FR|France|EUR
GA|Gabon|XAF
GM|Gambia|GMD
GE|Georgia|GEL
DE|Germany|EUR
GH|Ghana|GHS
GR|Greece|EUR
GD|Grenada|XCD
GT|Guatemala|GTQ
GN|Guinea|GNF
GW|Guinea-Bissau|XOF
GY|Guyana|GYD
HT|Haiti|HTG
HN|Honduras|HNL
HK|Hong Kong|HKD
HU|Hungary|HUF
IS|Iceland|ISK
IN|India|INR
ID|Indonesia|IDR
IR|Iran|IRR
IQ|Iraq|IQD
IE|Ireland|EUR
IL|Israel|ILS
IT|Italy|EUR
JM|Jamaica|JMD
JP|Japan|JPY
JO|Jordan|JOD
KZ|Kazakhstan|KZT
KE|Kenya|KES
KI|Kiribati|AUD
XK|Kosovo|EUR
KW|Kuwait|KWD
KG|Kyrgyzstan|KGS
LA|Laos|LAK
LV|Latvia|EUR
LB|Lebanon|LBP
LS|Lesotho|LSL
LR|Liberia|LRD
LY|Libya|LYD
LI|Liechtenstein|CHF
LT|Lithuania|EUR
LU|Luxembourg|EUR
MO|Macao|MOP
MG|Madagascar|MGA
MW|Malawi|MWK
MY|Malaysia|MYR
MV|Maldives|MVR
ML|Mali|XOF
MT|Malta|EUR
MH|Marshall Islands|USD
MR|Mauritania|MRU
MU|Mauritius|MUR
MX|Mexico|MXN
FM|Micronesia|USD
MD|Moldova|MDL
MC|Monaco|EUR
MN|Mongolia|MNT
ME|Montenegro|EUR
MA|Morocco|MAD
MZ|Mozambique|MZN
MM|Myanmar|MMK
NA|Namibia|NAD
NR|Nauru|AUD
NP|Nepal|NPR
NL|Netherlands|EUR
NZ|New Zealand|NZD
NI|Nicaragua|NIO
NE|Niger|XOF
NG|Nigeria|NGN
KP|North Korea|KPW
MK|North Macedonia|MKD
NO|Norway|NOK
OM|Oman|OMR
PK|Pakistan|PKR
PW|Palau|USD
PS|Palestine|ILS
PA|Panama|PAB
PG|Papua New Guinea|PGK
PY|Paraguay|PYG
PE|Peru|PEN
PH|Philippines|PHP
PL|Poland|PLN
PT|Portugal|EUR
PR|Puerto Rico|USD
QA|Qatar|QAR
RO|Romania|RON
RU|Russia|RUB
RW|Rwanda|RWF
KN|Saint Kitts and Nevis|XCD
LC|Saint Lucia|XCD
VC|Saint Vincent and the Grenadines|XCD
WS|Samoa|WST
SM|San Marino|EUR
ST|São Tomé and Príncipe|STN
SA|Saudi Arabia|SAR
SN|Senegal|XOF
RS|Serbia|RSD
SC|Seychelles|SCR
SL|Sierra Leone|SLE
SG|Singapore|SGD
SK|Slovakia|EUR
SI|Slovenia|EUR
SB|Solomon Islands|SBD
SO|Somalia|SOS
ZA|South Africa|ZAR
KR|South Korea|KRW
SS|South Sudan|SSP
ES|Spain|EUR
LK|Sri Lanka|LKR
SD|Sudan|SDG
SR|Suriname|SRD
SE|Sweden|SEK
CH|Switzerland|CHF
SY|Syria|SYP
TW|Taiwan|TWD
TJ|Tajikistan|TJS
TZ|Tanzania|TZS
TH|Thailand|THB
TL|Timor-Leste|USD
TG|Togo|XOF
TO|Tonga|TOP
TT|Trinidad and Tobago|TTD
TN|Tunisia|TND
TR|Türkiye|TRY
TM|Turkmenistan|TMT
TV|Tuvalu|AUD
UG|Uganda|UGX
UA|Ukraine|UAH
AE|United Arab Emirates|AED
GB|United Kingdom|GBP
US|United States|USD
UY|Uruguay|UYU
UZ|Uzbekistan|UZS
VU|Vanuatu|VUV
VA|Vatican City|EUR
VE|Venezuela|VES
VN|Vietnam|VND
YE|Yemen|YER
ZM|Zambia|ZMW
ZW|Zimbabwe|ZWG`;

export interface Country {
  code: string;
  name: string;
  currency: string;
  defaultPeriod: PayPeriod;
}

/** Countries where pay is usually quoted per year. Everywhere else defaults to per month. */
const YEARLY = new Set(['GB', 'US', 'CA', 'AU', 'NZ', 'IE', 'DE', 'FR', 'ES', 'IT', 'NL', 'BE', 'AT', 'CH', 'SE', 'NO', 'DK', 'FI', 'PT', 'LU', 'IS']);

export const COUNTRIES: Country[] = RAW.split('\n').map((line) => {
  const [code, name, currency] = line.split('|');
  return { code, name, currency, defaultPeriod: YEARLY.has(code) ? 'year' : 'month' };
});

const BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));

export const isCountryCode = (code: string): boolean => BY_CODE.has(code);

/** Always returns something, so a stale or unknown code never crashes the UI. */
export function countryInfo(code: string): Country & { symbol: string } {
  const c = BY_CODE.get(code) ?? { code, name: code, currency: 'USD', defaultPeriod: 'month' as PayPeriod };
  return { ...c, symbol: currencySymbol(c.currency) };
}

const symbolCache = new Map<string, string>();

/** "£", "€", "₹", "$"... from the platform's own currency data; the ISO code if it knows nothing. */
export function currencySymbol(currency: string): string {
  const hit = symbolCache.get(currency);
  if (hit) return hit;
  let sym = currency;
  for (const display of ['narrowSymbol', 'symbol'] as const) {
    try {
      const part = new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: display }).formatToParts(0).find((p) => p.type === 'currency');
      if (part?.value) {
        sym = part.value;
        break;
      }
    } catch {
      /* try the next display style */
    }
  }
  symbolCache.set(currency, sym);
  return sym;
}

/** Country name in the given language when the platform can do it, otherwise English. */
export function countryName(code: string, lang: string): string {
  try {
    const n = new Intl.DisplayNames([lang], { type: 'region' }).of(code);
    if (n && n !== code) return n;
  } catch {
    /* unsupported language or engine */
  }
  return BY_CODE.get(code)?.name ?? code;
}

/** A sensible starting country for a UI language. Only a default; users can change it. */
const LANG_COUNTRY: Record<string, string> = {
  en: 'GB', es: 'ES', hi: 'IN', bn: 'IN', ta: 'IN', te: 'IN', mr: 'IN', gu: 'IN', pa: 'IN', kn: 'IN', ml: 'IN', or: 'IN', ur: 'PK',
  fr: 'FR', pt: 'BR', de: 'DE', it: 'IT', nl: 'NL', pl: 'PL', ro: 'RO', ru: 'RU', uk: 'UA', tr: 'TR', ar: 'AE', fa: 'IR', he: 'IL',
  id: 'ID', ms: 'MY', th: 'TH', vi: 'VN', fil: 'PH', zh: 'CN', ja: 'JP', ko: 'KR', sw: 'KE', am: 'ET', ne: 'NP', si: 'LK', sv: 'SE',
  el: 'GR', cs: 'CZ', hu: 'HU', da: 'DK', fi: 'FI', no: 'NO',
};
export const countryForLang = (lang: string): string => LANG_COUNTRY[lang] ?? 'GB';
