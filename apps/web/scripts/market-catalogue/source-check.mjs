#!/usr/bin/env node
/**
 * source-check.mjs — which free sources answer GitHub's servers? (register 5.1147, step J0)
 *
 * WHY: a site can answer a home computer and refuse GitHub. Before the job that collects the
 * catalogue's monthly data is written, this asks each source one question from the place where
 * that job will run. TEMPORARY: it is removed with its workflow once every source has three
 * results, and after LAST_DAY it does nothing, in case nobody removes it.
 *
 * ⚑ Run logs of this repository are public. It prints the source's short name, one of five fixed
 * phrases and the HTTP status; never an address, an answer, a value or the text of an error. The
 * products asked for are examples outside our own list where the source allows it. Nothing is stored, no secret is
 * read. A source that refuses is recorded as refusing: no retry, no disguise.
 *
 *   node apps/web/scripts/market-catalogue/source-check.mjs
 * Exit 1 only when no source answered (then the fault is ours, not theirs).
 */
import { isDirectInvocation } from '../market-refresh/lib/invocation.mjs';

export const LAST_DAY = '2027-01-31';
export const TIMEOUT_MS = 25_000;
export const MAX_BYTES = 5_000_000;
const USER_AGENT = 'Mozilla/5.0 (compatible; market-data-check/1.0)';
const JSON_POST = { 'content-type': 'application/json' };
const DAY_MS = 86_400_000;

const pad = (n) => String(n).padStart(2, '0');
/** Days without a file at one or more of the sources asked by date, in the weeks this runs. */
const CLOSED = new Set(['12-24', '12-25', '12-28', '12-31', '01-01', '01-11', '01-26']);
/** A recent trading day, `back` or more days ago, as { y, m, d }: files of today may not exist yet. */
export function recentTradingDay(now, back = 3) {
  let t = new Date(now.getTime() - back * DAY_MS);
  while ([0, 6].includes(t.getUTCDay()) || CLOSED.has(t.toISOString().slice(5, 10)))
    t = new Date(t.getTime() - DAY_MS);
  return { y: String(t.getUTCFullYear()), m: pad(t.getUTCMonth() + 1), d: pad(t.getUTCDate()) };
}

const isZip = (b) => b.subarray(0, 2).toString('latin1') === 'PK';
const isPdf = (b) => b.subarray(0, 5).toString('latin1') === '%PDF-';
const isXls = (b) => isZip(b) || b.subarray(0, 4).toString('hex') === 'd0cf11e0';
const has = (re) => (b) => re.test(b.toString('utf8'));
/** A contract read at an old block, as the job needs it: many public servers refuse old blocks. */
const rpc = (url) => ({
  url,
  method: 'POST',
  headers: JSON_POST,
  body: '{"jsonrpc":"2.0","id":1,"method":"eth_call","params":[{"to":"0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48","data":"0x18160ddd"},"0x1600000"]}',
  value: has(/"result":\s*"0x[0-9a-f]{64}"/),
});

/**
 * One question for each source: `value` says whether the answer holds what the job would read.
 * `pageOnly`: the address of the figure changes or is not chosen yet, so this asks only whether
 * the site opens, and the table says so.
 */
export function sources(now) {
  const w = recentTradingDay(now);
  // a row of this month or the last one: an old history alone is not an answer
  const months = [0, 1]
    .map((n) =>
      new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - n, 1)).toISOString().slice(0, 7)
    )
    .join('|');
  const older = recentTradingDay(now, 10); // this site fills its days late
  const ymd = `${w.y}${w.m}${w.d}`;
  return {
    six: {
      url: 'https://www.six-group.com/itf/fqs/delayed/charts.json?select=ISIN,ClosingPrice&where=ValorId=CH0012255151CHF4&columns=Date,Close&fromdate=20261201&netting=1440',
      value: has(/"Close":\s*\[\s*[\d.]/),
    },
    nse: {
      url: `https://nsearchives.nseindia.com/content/cm/BhavCopy_NSE_CM_0_0_0_${ymd}_F_0000.csv.zip`,
      value: isZip,
    },
    sgx: {
      url: 'https://api.sgx.com/securities/v1.1?params=nc,lt,pv',
      value: has(/"lt":\s*(?:[1-9]\d*|0\.0*[1-9])/),
    },
    asx: {
      url: 'https://asx.api.markitdigital.com/asx-research/1.0/companies/QAN/key-statistics',
      value: has(/"priceClose":\s*[\d.]+/),
    },
    nzx: {
      url: 'https://www.nzx.com/instruments/SKC',
      value: has(/closePrice\\?":\\?"[\d.]+/),
    },
    tmx: {
      url: 'https://app-money.tmx.com/graphql',
      method: 'POST',
      headers: JSON_POST,
      body: JSON.stringify({
        operationName: 'q',
        variables: { s: 'BTO' },
        query:
          'query q($s:String){getQuoteBySymbol(symbol:$s,locale:"en"){symbol price prevClose}}',
      }),
      value: has(/"prevClose":\s*[\d.]+/),
    },
    'borsa-italiana': {
      url: 'https://www.borsaitaliana.it/borsa/obbligazioni/mot/euro-obbligazioni/scheda/FR0010070060.html',
      value: has(/Prezzo ufficiale/i),
    },
    phei: {
      url: 'https://www.phei.co.id/Data/HPW-dan-Imbal-Hasil',
      value: has(/ORI0\d\d|FR0\d{3}/),
    },
    santiago: {
      url: `https://cibe.bolsadesantiago.com/Documentos/EstadisticasyPublicaciones/Boletines%20Burstiles/ibd${w.d}${w.m}${w.y.slice(2)}.pdf`,
      value: isPdf,
    },
    b3: {
      url: `https://bvmf.bmfbovespa.com.br/InstDados/SerHist/COTAHIST_D${w.d}${w.m}${w.y}.ZIP`,
      value: isZip,
    },
    'tesouro-br': {
      url: 'https://www.tesourotransparente.gov.br/ckan/dataset/df56aa42-484a-4a59-8184-7676580c81e3/resource/796d2059-14e9-44e3-80c9-2d9e30b405c1/download/precotaxatesourodireto.csv',
      headers: { range: 'bytes=0-1023' },
      limit: 100, // the file has 15 MB and its server sends more than the part we ask for
      value: has(/Tipo Titulo;/),
    },
    binance: {
      url: 'https://api.binance.com/api/v3/klines?symbol=LTCUSDT&interval=1d&limit=2',
      value: has(/^\[\[\d+,"[\d.]+"/),
    },
    kraken: {
      url: 'https://api.kraken.com/0/public/OHLC?pair=LTCUSD&interval=1440',
      value: has(/"error":\[\],"result":\{/),
    },
    'gilt-prices': {
      url: `https://giltiq.co.uk/bond/?format=csv&date=${older.y}-${older.m}-${older.d}`,
      value: has(/GB00/),
    },
    dsta: {
      url: 'https://english.dsta.nl/documents',
      value: has(/<title>Documents \| english\.dsta/),
      pageOnly: true,
    },
    rbond: {
      url: 'https://rbond.co.za/api/v1/rates/R214',
      value: has(new RegExp(`"date":"(?:${months})-\\d\\d"[^}]{0,300}"yield_pct":\\d{1,2}\\.\\d`)),
    },
    resbank: {
      url: 'https://custom.resbank.co.za/SarbWebApi/WebIndicators/CurrentMarketRates',
      value: has(/"Date":\s*"\d{4}-\d\d-\d\d",\s*"Value":\s*\d/),
    },
    'fbil-india': {
      url: `https://www.fbil.org.in/wasdm/gsec/downloadPublished?date=${w.y}-${w.m}-${w.d}`,
      value: isXls,
    },
    'mfapi-india': {
      url: 'https://api.mfapi.in/mf/100033/latest',
      value: has(/"nav":\s*"[\d.]+"/),
    },
    rava: {
      url: 'https://www.rava.com/perfil/AGRO',
      value: has(/Cierre<\/th>[\s\S]{0,1500}?<td[^>]*>\s*[\d.]*\d,\d+/),
    },
    byma: {
      url: 'https://open.bymadata.com.ar/vanoms-be-core/rest/api/bymadata/free/chart/historical-series/history?symbol=AGRO%2024HS&resolution=D&from=1796000000&to=1798000000',
      value: has(/"c":\s*\[\s*[\d.]+/),
    },
    cafci: { url: 'https://api.pub.cafci.org.ar/pb_get', value: isXls },
    argentinadatos: {
      url: 'https://api.argentinadatos.com/v1/finanzas/fci/mercadoDinero/ultimo',
      value: has(/"vcp":\s*[\d.]+/),
    },
    bcra: {
      url: 'https://api.bcra.gob.ar/estadisticas/v4.0/Monetarias?limit=5',
      value: has(/"idVariable":\s*\d+/),
    },
    banrep: {
      url: `https://www.banrep.gov.co/sites/default/files/sen-${w.y}-${w.m}-${w.d}.xls`,
      value: isXls,
    },
    'asx-bonds': {
      url: 'https://www.asx.com.au/content/dam/asx/investors/investment-options/bonds/2026/pdf/asx-bonds-monthly-report-nov-2026.pdf',
      value: isPdf,
    },
    nsandi: {
      url: 'https://www.nsandi.com/historical-interest-rates',
      value: has(/<td>\d{1,2}\.\d\d%<\/td>/),
    },
    'mas-sgs': {
      url: 'https://eservices.mas.gov.sg/statistics/fdanet/StepUpInterest.aspx',
      value: has(/SSB Interest Rates/),
      pageOnly: true,
    },
    igcp: { url: 'https://www.igcp.pt/', value: has(/\| IGCP<\/title>/), pageOnly: true },
    postfinance: {
      url: 'https://www.postfinance.ch/en/private/paying-saving/accounts/savings-account.html',
      value: has(/table--value">\d{1,2}\.\d\d%/),
    },
    swissquote: {
      url: 'https://www.swissquote.com/en-ch/private/bank/products/save-easy',
      value: has(/Interest rates Cash deposit[^<]{0,200}\d%/),
    },
    cgd: { url: 'https://www.cgd.pt/Precario/Documents/17.pdf', value: isPdf },
    'bundesbank-securities': {
      url: 'https://www.bundesbank.de/de/service/bundeswertpapiere/kurse-und-renditen',
      value: has(/Kurse/i),
      pageOnly: true,
    },
    'modern-banking': {
      url: 'https://www.modern-banking.de/',
      value: has(/Direktbanken und Online-Broker/),
      pageOnly: true,
    },
    webstat: {
      url: 'https://webstat.banque-france.fr/en/',
      value: has(/<title>Webstat/),
      pageOnly: true,
    },
    'ing-de': {
      url: 'https://www.ing.de/sparen-anlegen/sparen/tagesgeld/konditionen/',
      value: has(/variable Zins von \d{1,2},\d\d ?%/),
    },
    'ing-nl': {
      url: 'https://nieuws.ing.nl/nl-NL/',
      value: has(/<title>Newsroom ING/),
      pageOnly: true,
    },
    jito: {
      url: 'https://kobe.mainnet.jito.network/api/v1/jitosol_sol_ratio',
      value: has(/"ratios":\s*\[\{"data":\s*\d\.\d/),
    },
    'bis-rates': {
      url: 'https://data.bis.org/static/bulk/WS_XRU_csv_flat.zip',
      headers: { range: 'bytes=0-1023' },
      value: isZip,
    },
    'eth-server-1': rpc('https://rpc.mevblocker.io'),
    'eth-server-2': rpc('https://eth.drpc.org'),
    'eth-server-3': rpc('https://eth-mainnet.public.blastapi.io'),
  };
}

/** Words of the pages that stop programs; read only when the value is missing. */
const BLOCK_PAGE =
  /just a moment|access denied|attention required|incapsula|captcha|request unsuccessful|request rejected/i;

/**
 * One of five fixed phrases. A 404 or an odd page is `answered, no value`: our address may be
 * wrong. `no answer` can also be a refusal that the site does not announce.
 */
export function judge(status, body, { value, pageOnly = false }) {
  if ([401, 403, 406, 407, 429, 451].includes(status)) return 'refused';
  if (status >= 200 && status < 300 && value(body)) return pageOnly ? 'page opens' : 'answered';
  if (status === 202 || BLOCK_PAGE.test(body.toString('utf8'))) return 'refused';
  return status >= 500 ? 'no answer' : 'answered, no value';
}

/** The answer, up to `limit`: a value that has not come by then is not what we asked for. */
async function readBody(res, limit = MAX_BYTES) {
  const parts = [];
  let size = 0;
  for await (const part of res.body ?? []) {
    parts.push(part);
    size += part.length;
    if (size >= limit) break; // leaving the loop cancels the download
  }
  return Buffer.concat(parts);
}

export async function ask(source, fetchFn = fetch) {
  try {
    const res = await fetchFn(source.url, {
      method: source.method ?? 'GET',
      headers: { 'user-agent': USER_AGENT, ...source.headers },
      body: source.body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = await readBody(res, source.limit);
    return { word: judge(res.status, body, source), status: res.status };
  } catch {
    // the reason is not printed: an error text can hold an address
    return { word: 'no answer', status: null };
  }
}

export async function main({ now = new Date(), fetchFn = fetch, print = console.log } = {}) {
  if (now.toISOString().slice(0, 10) > LAST_DAY) {
    print(`source check: finished on ${LAST_DAY}; remove this workflow`);
    return 0;
  }
  const entries = Object.entries(sources(now));
  // each source is another site, so asking all at once is one request for each of them
  const results = await Promise.all(entries.map(([, s]) => ask(s, fetchFn)));
  const rows = entries.map(
    ([name], i) => `| ${name} | ${results[i].word} | ${results[i].status ?? '-'} |`
  );
  const count = (word) => results.filter((r) => r.word === word).length;
  const [good, open] = [count('answered'), count('page opens')];
  const table = [
    `### Which sources answer GitHub? ${now.toISOString().slice(0, 16)} UTC`,
    '',
    '| Source | Result | HTTP |',
    '| --- | --- | --- |',
    ...rows,
    '',
    `${rows.length} asked: ${good} answered with a value, ${open} only opened a page.`,
  ].join('\n');
  print(table);
  return good + open === 0 ? 1 : 0;
}

if (isDirectInvocation(import.meta.url)) process.exitCode = await main();
