/**
 * What is true of the timeline of instant payments only (docs #421): its facts, read at the sources on 2026-12-25 and
 * written here by hand in four languages, what it must not claim, and a square pattern no camera reads. The rules it
 * shares with the gold timeline are in `lib/timelines/__tests__/timelineContent.test.ts`.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { createSearch } from '@/lib/btc-history/search';
import { catalogue, pictureFile, strings } from '@/lib/timelines/__tests__/catalogue';
import { firstOfPeriod } from '@/lib/timelines/define';
import { paymentTimeline } from '../data';

/** Per story: its day, its place, and the number or the limit the story stands on. */
const FACTS: Record<string, Record<string, string[]>> = {
  en: {
    spei: [
      '13 August 2004',
      'Mexico',
      'August 2006',
      '1973',
      '2001',
      'November 2015',
      'November 2016',
      'lists SPEI as open day and night',
      'not the first fast system',
    ],
    mpesa: ['March 2007', 'Kenya', 'Safaricom', 'registered customers paid a fee'],
    fps: ['May 2008', 'United Kingdom', 'three times each working day', '2024'],
    upi: ['April 2016', 'India', 'as a trial', 'in August', 'settle with each other afterwards'],
    npp: [
      '13 February 2018',
      'Australia',
      'about 50 institutions',
      'normally settles each payment between two',
      'not rule out errors or fraud',
    ],
    tips: [
      '30 November 2018',
      'Euro area',
      'less than 10 seconds',
      'Spanish bank',
      'not a new kind of money',
    ],
    pix: [
      '16 November 2020',
      'Brazil',
      'limited start on 3 November',
      'not a promise that every transfer is free',
    ],
    'paynow-promptpay': [
      '29 April 2021',
      'Singapore and Thailand',
      '1,000 Singapore dollars or 25,000 baht',
      'within minutes',
    ],
    fednow: ['20 July 2023', 'United States', '35 of them', 'not a digital dollar'],
  },
  'pt-BR': {
    spei: [
      '13 de agosto de 2004',
      'México',
      'agosto de 2006',
      '1973',
      '2001',
      'novembro de 2015',
      'novembro de 2016',
      'informa que o SPEI funciona dia e noite',
      'não foi o primeiro sistema rápido',
    ],
    mpesa: ['março de 2007', 'Quênia', 'Safaricom', 'clientes cadastrados pagavam tarifa'],
    fps: ['maio de 2008', 'Reino Unido', 'três vezes por dia útil', '2024'],
    upi: [
      'abril de 2016',
      'Índia',
      'em fase de teste',
      'em agosto',
      'fazem a liquidação entre si depois',
    ],
    npp: [
      '13 de fevereiro de 2018',
      'Austrália',
      'cerca de 50 instituições',
      'normalmente liquida na hora cada pagamento entre duas',
      'não elimina erros nem golpes',
    ],
    tips: [
      '30 de novembro de 2018',
      'Zona do euro',
      'menos de 10 segundos',
      'banco espanhol',
      'nem um novo tipo de dinheiro',
    ],
    pix: [
      '16 de novembro de 2020',
      'Brasil',
      'início limitado em 3 de novembro',
      'não é uma promessa de que toda transferência é grátis',
    ],
    'paynow-promptpay': [
      '29 de abril de 2021',
      'Singapura e Tailândia',
      '1.000 dólares de Singapura ou 25.000 baht',
      'em minutos',
    ],
    fednow: ['20 de julho de 2023', 'Estados Unidos', '35 deles', 'não é um dólar digital'],
  },
  es: {
    spei: [
      '13 de agosto de 2004',
      'México',
      'agosto de 2006',
      '1973',
      '2001',
      'noviembre de 2015',
      'noviembre de 2016',
      'indica que el SPEI funciona de día y de noche',
      'no fue el primer sistema rápido',
    ],
    mpesa: ['marzo de 2007', 'Kenia', 'Safaricom', 'los clientes registrados pagaban una comisión'],
    fps: ['mayo de 2008', 'Reino Unido', 'tres veces cada día hábil', '2024'],
    upi: [
      'abril de 2016',
      'India',
      'en fase de prueba',
      'en agosto',
      'liquidan entre sí más tarde',
    ],
    npp: [
      '13 de febrero de 2018',
      'Australia',
      'unas 50 entidades',
      'normalmente liquida al momento cada pago entre dos',
      'no elimina los errores ni las estafas',
    ],
    tips: [
      '30 de noviembre de 2018',
      'Zona del euro',
      'menos de 10 segundos',
      'banco español',
      'ni un nuevo tipo de dinero',
    ],
    pix: [
      '16 de noviembre de 2020',
      'Brasil',
      'inicio limitado el 3 de noviembre',
      'no promete que toda transferencia sea gratis',
    ],
    'paynow-promptpay': [
      '29 de abril de 2021',
      'Singapur y Tailandia',
      '1.000 dólares de Singapur o 25.000 bahts',
      'en minutos',
    ],
    fednow: ['20 de julio de 2023', 'Estados Unidos', '35 de ellos', 'no es un dólar digital'],
  },
  de: {
    spei: [
      '13. August 2004',
      'Mexiko',
      'August 2006',
      '1973',
      '2001',
      'November 2015',
      'November 2016',
      'dass SPEI Tag und Nacht läuft',
      'nicht das erste schnelle System',
    ],
    mpesa: ['März 2007', 'Kenia', 'Safaricom', 'angemeldete Kunden zahlten eine Gebühr'],
    fps: ['Mai 2008', 'Vereinigtes Königreich', 'dreimal je Arbeitstag', '2024'],
    upi: ['April 2016', 'Indien', 'im Testbetrieb', 'im August', 'erst später, nicht jede einzeln'],
    npp: [
      '13. Februar 2018',
      'Australien',
      'rund 50 Instituten',
      'in der Regel jede Zahlung zwischen zwei Instituten',
      'schließt Fehler und Betrug aber nicht aus',
    ],
    tips: [
      '30. November 2018',
      'Euroraum',
      'weniger als 10 Sekunden',
      'spanischen Bank',
      'keine neue Art von Geld',
    ],
    pix: [
      '16. November 2020',
      'Brasilien',
      'begrenzten Beginn am 3. November',
      'kein Versprechen, dass jede Überweisung kostenlos ist',
    ],
    'paynow-promptpay': [
      '29. April 2021',
      'Singapur und Thailand',
      '1.000 Singapur-Dollar oder 25.000 Baht',
      'innerhalb von Minuten',
    ],
    fednow: ['20. Juli 2023', 'Vereinigte Staaten', '35 von ihnen', 'kein digitaler Dollar'],
  },
};

/** Words of praise and promise, and the one sentence in each language that uses one: to deny it. */
const CLAIMS =
  /(?<!\p{L})(free|best|fastest|cheapest|guarantee\w*|safe(st)?|risk|grátis|gratis|gratuit\w*|melhor(es)?|mejor(es)?|garanti\w*|segur[oa]s?|risco|riesgo|kostenlos\w*|beste[nrsm]?|sicher(e[nrsm]?|ste\w*)?|risiko\w*)(?!\p{L})/iu;
const DENIED: Record<string, string> = {
  en: 'not a promise that every transfer is free',
  'pt-BR': 'não é uma promessa de que toda transferência é grátis',
  es: 'no promete que toda transferencia sea gratis',
  de: 'kein Versprechen, dass jede Überweisung kostenlos ist',
};

/** What a reader types in the timeline's own search: the subject, which every story is about, and usual country names. */
const ASKED: Record<string, { all: string[]; fps: string[]; fednow: string[]; mpesa: string[] }> = {
  en: {
    all: ['instant payment', 'instant payments'],
    fps: ['UK', 'Great Britain', 'England', 'United Kingdom'],
    fednow: ['USA', 'America', 'United States'],
    mpesa: ['M-PESA', 'mpesa', 'Kenya'],
  },
  'pt-BR': {
    all: ['pagamento instantâneo', 'pagamentos instantaneos', 'instantâneo'],
    fps: ['Grã-Bretanha', 'Inglaterra', 'Reino Unido'],
    fednow: ['EUA', 'Estados Unidos'],
    mpesa: ['M-PESA', 'mpesa', 'Quênia'],
  },
  es: {
    all: ['pago instantáneo', 'pagos instantaneos', 'instantáneo'],
    fps: ['Gran Bretaña', 'Inglaterra', 'Reino Unido'],
    fednow: ['EE. UU.', 'EEUU', 'Estados Unidos'],
    mpesa: ['M-PESA', 'mpesa', 'Kenia'],
  },
  de: {
    all: ['Echtzeitzahlung', 'Echtzeitzahlungen', 'Sofortüberweisung'],
    fps: ['UK', 'Großbritannien', 'England', 'Vereinigtes Königreich'],
    fednow: ['USA', 'Amerika', 'Vereinigte Staaten'],
    mpesa: ['M-PESA', 'mpesa', 'Kenia'],
  },
};

describe('payment timeline', () => {
  it('should hold nine stories in three periods of three', () => {
    expect(paymentTimeline.eventIds).toEqual([
      'spei',
      'mpesa',
      'fps',
      'upi',
      'npp',
      'tips',
      'pix',
      'paynow-promptpay',
      'fednow',
    ]);
    expect(paymentTimeline.periods.map((p) => firstOfPeriod(paymentTimeline, p))).toEqual([
      0, 3, 6,
    ]);
  });

  it('should lead from Pix to the story of Bitcoin and from PayNow to the currency reforms, and use no calculator', () => {
    const led = paymentTimeline.events.filter((e) => e.article).map((e) => [e.id, e.article]);
    expect(led).toEqual([
      ['pix', 'bitcoin-history'],
      ['paynow-promptpay', 'monetary-reforms'],
    ]);
    expect(paymentTimeline.events.filter((e) => e.tool)).toEqual([]);
  });

  it.each(SUPPORTED_LOCALES)('should tell each story with its facts in %s', (locale) => {
    const { stories } = catalogue('payment-history', locale);
    expect(Object.keys(FACTS[locale])).toEqual([...paymentTimeline.eventIds]);
    for (const [id, facts] of Object.entries(FACTS[locale])) {
      const { dateLabel, place, whatHappened, limits } = stories[id];
      const [day, where, ...rest] = facts;
      expect(place, id).toBe(where);
      expect(whatHappened, id).toContain(day);
      expect(dateLabel, id).toContain(String(day.match(/\d{4}$/)?.[0]));
      for (const fact of rest) expect(`${whatHappened} ${limits}`, id).toContain(fact);
    }
  });

  it.each(SUPPORTED_LOCALES)(
    'should call nothing free, best, safe or guaranteed in %s',
    (locale) => {
      const said = strings(catalogue('payment-history', locale))
        .flatMap((text) => text.split(/(?<=[.?!])\s/))
        .filter((sentence) => CLAIMS.test(sentence));
      expect(said).toHaveLength(1);
      expect(said[0]).toContain(DENIED[locale]);
    }
  );

  it.each(SUPPORTED_LOCALES)(
    'should be found by its subject and by usual names in %s',
    (locale) => {
      const { stories } = catalogue('payment-history', locale);
      const search = createSearch({ locale });
      const found = (query: string) =>
        paymentTimeline.eventIds.filter((id) => {
          const { title, lead, dateLabel, place, keywords } = stories[id];
          const text = { id, title, summary: lead, date: dateLabel, topic: '', yearText: '' };
          return search.matcher(query)(search.searchText({ ...text, sections: [place], keywords }));
        });
      const { all, ...names } = ASKED[locale];
      for (const query of all) expect(found(query), query).toEqual(paymentTimeline.eventIds);
      for (const [id, queries] of Object.entries(names))
        for (const query of queries) expect(found(query), query).toContain(id);
    }
  );

  it('should not draw a code a camera can read: no corner square around another', () => {
    const pix = paymentTimeline.events.find((e) => e.id === 'pix')!;
    const squares = [
      ...readFileSync(pictureFile(pix), 'utf8').matchAll(
        /<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g
      ),
    ]
      .map((m) => m.slice(1).map(Number))
      .filter(([, , w, h]) => w === h);
    expect(squares.length).toBeGreaterThan(10);
    const inside = squares.filter(([x, y, w]) =>
      squares.some(([X, Y, W]) => X < x && Y < y && X + W > x + w && Y + W > y + w)
    );
    expect(inside).toEqual([]);
  });
});
