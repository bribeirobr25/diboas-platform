/**
 * The words on every share picture, in every language, written here by hand (register 5.1169, lesson 5.1170: a test that
 * reads its expected words from the page's own catalogue cannot notice a wrong one). They are the first thing a person
 * sees of a shared page, so a new title is read here before it goes out.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { getActiveLessons } from '@/lib/learn/registry';
import sitemap from '@/app/sitemap';
import { RESOURCES } from '@/lib/tools-resources/registry';
import { getPictureTitle } from '../pageTitle';
import { isValidPageType, PAGE_PICTURES, type OGPageType } from '../templates';

/** In the order of `LOCALES`. */
const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const TITLES: Record<OGPageType, [string, string, string, string]> = {
  default: ['diBoaS', 'diBoaS', 'diBoaS', 'diBoaS'],
  b2c: [
    'Money works better when it has a job.',
    'Você não guarda dinheiro. Você guarda futuro.',
    'Tu dinero necesita un plan. No otra promesa.',
    'Geld braucht einen Plan. Nicht nur ein Konto.',
  ],
  b2b: [
    'Cash needs a job.',
    'Caixa precisa ter função.',
    'Cada euro necesita una función.',
    'Jeder Euro braucht eine Aufgabe.',
  ],
  about: ['About diBoaS', 'Sobre o diBoaS', 'Sobre diBoaS', 'Über diBoaS'],
  protocols: [
    "The DeFi protocols we've researched",
    'Os protocolos DeFi que pesquisamos',
    'Los protocolos DeFi que hemos investigado',
    'Die DeFi-Protokolle, die wir recherchiert haben',
  ],
  help: ['Help Center', 'Central de Ajuda', 'Centro de Ayuda', 'Hilfe-Center'],
  security: ['Security', 'Segurança', 'Seguridad', 'Sicherheit'],
  'legal-terms': ['Terms of Use', 'Termos de Uso', 'Términos de Uso', 'Nutzungsbedingungen'],
  'legal-privacy': [
    'Privacy Policy',
    'Política de Privacidade',
    'Política de Privacidad',
    'Datenschutzerklärung',
  ],
  'legal-cookies': [
    'Cookie Policy',
    'Política de Cookies',
    'Política de Cookies',
    'Cookie-Richtlinie',
  ],
  // Plural since the second and third workbooks and the challenges (plan L34 PR 2).
  tools: [
    'Money Tools: free calculators and workbooks',
    'Ferramentas financeiras: calculadoras e e-books grátis',
    'Herramientas financieras: calculadoras y cuadernos gratis',
    'Geld-Tools: kostenlose Rechner und Arbeitshefte',
  ],
  'tools-money-jobs': [
    'Money Jobs Calculator',
    'Calculadora Dinheiro com Função',
    'Calculadora Dinero con Función',
    'Geld mit Aufgabe Rechner',
  ],
  'tools-payment-paths': [
    'Pay now or in installments?',
    'À vista ou parcelado?',
    '¿Al contado o a plazos?',
    'Sofort oder in Raten zahlen?',
  ],
  'tools-compound-interest': [
    'Compound Interest Calculator',
    'Calculadora de juros compostos',
    'Calculadora de interés compuesto',
    'Zinseszins-Rechner',
  ],
  'tools-retirement': [
    'Retirement Calculator',
    'Calculadora de aposentadoria',
    'Calculadora de jubilación',
    'Rentenrechner',
  ],
  'tools-emergency-fund': [
    'Emergency Fund Calculator',
    'Calculadora de reserva de emergência',
    'Calculadora de fondo de emergencia',
    'Notgroschen-Rechner',
  ],
  'tools-goal-savings': [
    'Goal-Based Savings Calculator',
    'Calculadora de poupança por metas',
    'Calculadora de ahorro por metas',
    'Zielsparen-Rechner',
  ],
  'tools-inflation-impact': [
    'Inflation Impact Calculator',
    'Calculadora de impacto da inflação',
    'Calculadora de impacto de la inflación',
    'Inflations-Rechner',
  ],
  'tools-time-to-target': [
    'Time-to-Target Calculator',
    'Calculadora de tempo até a meta',
    'Calculadora de tiempo a la meta',
    'Zielerreichungs-Rechner',
  ],
  'tools-currency-depreciation': [
    'Currency Depreciation Calculator',
    'Calculadora de desvalorização cambial',
    'Calculadora de depreciación monetaria',
    'Währungs-Wertverlust-Rechner',
  ],
  'tools-asset-history': [
    'Asset History Calculator',
    'Histórico de ativos',
    'Historial de activos',
    'Vermögensverlauf-Rechner',
  ],
  'tools-card-fees': [
    'Card Fee Savings Calculator',
    'Calculadora de taxas de cartão',
    'Calculadora de comisiones de tarjeta',
    'Kartengebühren-Rechner',
  ],
  'tools-idle-cash': [
    'Idle Cash Yield Calculator',
    'Calculadora de rendimento de caixa ocioso',
    'Calculadora de rendimiento de efectivo ocioso',
    'Liquiditäts-Rendite-Rechner',
  ],
  market: ['Adelaide Market', 'Adelaide Market', 'Adelaide Market', 'Adelaide Market'],
  'market-bitcoin': [
    'Adelaide Market: Bitcoin Macro Environment',
    'Adelaide Market: Ambiente Macro do Bitcoin',
    'Adelaide Market: Entorno Macro de Bitcoin',
    'Adelaide Market: Bitcoin-Makro-Umfeld',
  ],
  'market-backdrop': [
    'Adelaide Market: Macro Backdrop',
    'Adelaide Market: Cenário Macro',
    'Adelaide Market: Entorno Macro',
    'Adelaide Market: Makro-Umfeld',
  ],
  learn: ['Learn', 'Aprender', 'Aprender', 'Lernen'],
  'learn-conversations': ['Conversations', 'Bate-papos', 'Charlas', 'Gespräche'],
  'learn-stories': ['Stories', 'Histórias', 'Historias', 'Geschichten'],
  'learn-compound-interest': [
    'How money can grow',
    'Como o dinheiro pode crescer',
    'Cómo puede crecer el dinero',
    'Wie Geld wachsen kann',
  ],
  'learn-money-objective': [
    'What is this money for?',
    'Pra que serve esse dinheiro?',
    '¿Para qué es este dinero?',
    'Wofür ist dieses Geld?',
  ],
  'learn-pay-yourself-first': [
    'Making space for a goal',
    'Abrindo espaço pra uma meta',
    'Hacer espacio para un objetivo',
    'Platz für ein Ziel schaffen',
  ],
  'learn-ten-percent': [
    'What does 10% mean?',
    'O que significam os 10%?',
    '¿Qué significa el 10%?',
    'Was bedeuten die 10%?',
  ],
  'learn-seventy-percent': [
    'When income and expenses meet',
    'Quando a renda encontra as despesas',
    'Cuando los ingresos y los gastos se encuentran',
    'Wenn Einkommen auf Ausgaben trifft',
  ],
  'learn-clearing-debt': [
    'When interest is a cost',
    'Quando os juros são um custo',
    'Cuando los intereses son un coste',
    'Wenn Zinsen Geld kosten',
  ],
  'learn-putting-it-together': [
    'Putting the pieces together',
    'Juntando as peças',
    'Unimos las piezas',
    'Alles zusammen',
  ],
  // The extra talks (docs #465): their approved titles.
  'learn-where-saving-can-come-from': [
    'Where could this money come from?',
    'De onde pode vir esse dinheiro?',
    '¿De dónde podría salir ese dinero?',
    'Woher könnte das Geld kommen?',
  ],
  'learn-saving-at-your-pace': [
    'Which way of saving fits your life?',
    'Qual jeito de guardar combina com a sua vida?',
    '¿Qué forma de ahorrar encaja en tu vida?',
    'Welche Art zu sparen passt zu deinem Leben?',
  ],
  'learn-received-money': [
    'I received some money. What now?',
    'Recebi um dinheiro, e agora?',
    'He recibido dinero, ¿y ahora qué?',
    'Ich habe Geld bekommen. Und jetzt?',
  ],
  'learn-money-paths': [
    'In one go or bit by bit?',
    'À vista ou aos poucos?',
    '¿Pagar de una vez o a plazos?',
    'Alles auf einmal zahlen oder in Raten?',
  ],
  'learn-bitcoin-history': [
    'Bitcoin: The Human Story',
    'Bitcoin: a história humana',
    'Bitcoin: la historia humana',
    'Bitcoin: Die menschliche Geschichte',
  ],
  'learn-gold-history': [
    'Gold: the story of a metal people value',
    'Ouro: a história de um metal valorizado pelas pessoas',
    'Oro: la historia de un metal que valoramos',
    'Gold: die Geschichte eines Metalls, dem Menschen Wert geben',
  ],
  'learn-payment-history': [
    'How money began to arrive in seconds',
    'Como o dinheiro passou a chegar em segundos',
    'Cómo el dinero empezó a llegar en segundos',
    'Wie Geld lernte, in Sekunden anzukommen',
  ],
  'learn-financial-crises': [
    'When money stopped flowing',
    'Quando o dinheiro parou de circular',
    'Cuando el dinero dejó de circular',
    'Als das Geld nicht mehr floss',
  ],
  'learn-monetary-reforms': [
    'When countries change their money',
    'Quando os países mudam o dinheiro',
    'Cuando los países cambian su dinero',
    'Wenn Länder ihr Geld verändern',
  ],
  'learn-franklin-compound-interest': [
    'A gift designed to outlive its giver',
    'Uma ajuda que atravessou gerações',
    'Una ayuda que pasó de generación en generación',
    'Eine Hilfe, die Generationen erreichte',
  ],
  'learn-growth-is-not-a-straight-line': [
    'Growth is not a straight line',
    'O dinheiro nem sempre cresce em linha reta',
    'El dinero no siempre crece en línea recta',
    'Geld wächst nicht immer gleichmäßig',
  ],
  'learn-germany-hyperinflation-1923': [
    "When tomorrow's groceries cost more",
    'Quando a compra de amanhã sai mais cara',
    'Cuando la compra de mañana cuesta más',
    'Wenn der Einkauf morgen mehr kostet',
  ],
  'learn-dollar-role-scenarios': [
    "What if the dollar's role in the world changed?",
    'E se o papel do dólar no mundo mudasse?',
    '¿Y si cambiara el papel del dólar en el mundo?',
    'Was wäre, wenn sich die weltweite Rolle des Dollars ändern würde?',
  ],
  'learn-stablecoins': [
    'What are stablecoins?',
    'O que são stablecoins?',
    '¿Qué son las stablecoins?',
    'Was sind Stablecoins?',
  ],
  'learn-phone-banking': [
    'When the bank fit in your phone',
    'Quando o banco passou a caber no celular',
    'Cuando el banco empezó a caber en el móvil',
    'Als die Bank ins Handy passte',
  ],
  'learn-hyperinflation-history': [
    'When prices rise too fast',
    'Quando os preços sobem rápido demais',
    'Cuando los precios suben demasiado rápido',
    'Wenn Preise zu schnell steigen',
  ],
};

describe('the words on the share pictures', () => {
  it('should cover every language', () => {
    expect([...LOCALES].sort()).toEqual([...SUPPORTED_LOCALES].sort());
  });

  it.each(Object.entries(TITLES))('should be the approved ones on "%s"', async (page, titles) => {
    const shown = await Promise.all(LOCALES.map((l) => getPictureTitle(page as OGPageType, l)));
    expect(shown).toEqual(titles);
  });

  it('should be listed here for every picture', () => {
    expect(Object.keys(TITLES).sort()).toEqual(Object.keys(PAGE_PICTURES).sort());
  });
});

describe('the pictures', () => {
  it('should reject a page that does not exist, also one named like a part of every object', () => {
    for (const page of ['not-a-page', '', 'toString', 'constructor', '__proto__'])
      expect(isValidPageType(page), page).toBe(false);
  });

  it('should exist for every talk', () => {
    const talks = getActiveLessons();
    expect(talks).toHaveLength(11);
    for (const { slug } of talks) expect(isValidPageType(`learn-${slug}`), slug).toBe(true);
  });

  it('should be named in the sitemap in the language of the page, each with a title of its own', () => {
    const images = sitemap().flatMap(({ url, images = [] }) => images.map((i) => ({ url, i })));
    expect(images.length).toBeGreaterThan(100);
    for (const { url, i } of images) {
      const locale = new URL(url).pathname.split('/')[1];
      if (RESOURCES.some((r) => url.endsWith(r.path))) continue; // one file per language (workbook.test.ts)
      expect(i, url).toMatch(new RegExp(`/api/og/(?!default)[a-z0-9-]+\\?locale=${locale}$`));
    }
  });

  it('should be open to every search engine and network that robots.txt speaks to', () => {
    const groups = readFileSync(path.resolve(__dirname, '../../../../public/robots.txt'), 'utf8')
      .split(/^User-agent: /m)
      .slice(1);
    expect(groups.length).toBeGreaterThanOrEqual(3);
    for (const group of groups) {
      const rules = [...group.matchAll(/^(Allow|Disallow): (\/\S*)/gm)].filter(([, , start]) =>
        '/api/og/learn?locale=de'.startsWith(start)
      );
      // Most robots obey the longest rule that fits, some the first: both must find the picture open.
      const [longest] = [...rules].sort((a, b) => b[2].length - a[2].length);
      expect(rules[0]?.[1], group).toBe('Allow');
      expect(longest?.[1], group).toBe('Allow');
    }
  });
});
