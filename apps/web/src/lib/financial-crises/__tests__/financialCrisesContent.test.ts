/**
 * What is true of the timeline of financial crises only (docs #422): its table and its facts, read at the sources on
 * 2026-12-25 and written here by hand in four languages, and what it must not say: that a place for money is safe, which
 * crisis was the worst, or when the next one comes. The rules it shares with the other timelines are in
 * `lib/timelines/__tests__/timelineContent.test.ts`.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { createSearch } from '@/lib/btc-history/search';
import { catalogue, pictureFile, strings, WEB } from '@/lib/timelines/__tests__/catalogue';
import { firstOfPeriod } from '@/lib/timelines/define';
import { crisesTimeline } from '../data';
import { PICTURES_AND_SOURCES } from './approved';

/** Story, year, period, topic, notes, related stories, and the Learn article it leads to. */
const TABLE = [
  ['london-1866', 1866, 'runs', 'bank', ['run', 'liquidity'], ['depression'], null],
  ['australia-1893', 1893, 'runs', 'bank', ['run'], ['global-2008'], null],
  ['depression', 1929, 'runs', 'bank', ['run'], ['svb'], null],
  ['latin-america', 1982, 'debts', 'debt', [], ['ghana'], 'monetary-reforms'],
  ['mexico-1994', 1994, 'debts', 'currency', [], ['asia-1997'], null],
  ['asia-1997', 1997, 'debts', 'currency', [], ['mexico-1994'], null],
  ['japan-1997', 1997, 'debts', 'bank', [], ['global-2008'], null],
  ['global-2008', 2008, 'linked', 'bank', ['systemic'], ['euro-area'], null],
  ['euro-area', 2010, 'linked', 'debt', [], ['latin-america'], null],
  ['ghana', 2022, 'recent', 'debt', [], ['latin-america'], 'monetary-reforms'],
  ['svb', 2023, 'recent', 'bank', ['run', 'liquidity', 'systemic'], ['credit-suisse'], null],
  [
    'credit-suisse',
    2023,
    'recent',
    'bank',
    ['run', 'liquidity', 'systemic'],
    ['london-1866'],
    null,
  ],
];

/** The date and the place each story stands under, in the order of the timeline. */
const LABELS: Record<string, string[][]> = {
  en: [
    ['May 1866', 'London'],
    ['April and May 1893', 'Australia'],
    ['1929 to 1933', 'United States'],
    ['August 1982', 'Mexico and Latin America'],
    ['22 December 1994', 'Mexico'],
    ['2 July 1997', 'Thailand and its neighbours'],
    ['November 1997', 'Japan'],
    ['September 2008', 'United States and the world'],
    ['2010 to 2013', 'Greece, Ireland, Portugal, Cyprus'],
    ['December 2022', 'Ghana'],
    ['10 March 2023', 'United States'],
    ['19 March 2023', 'Switzerland'],
  ],
  'pt-BR': [
    ['Maio de 1866', 'Londres'],
    ['Abril e maio de 1893', 'Austrália'],
    ['1929 a 1933', 'Estados Unidos'],
    ['Agosto de 1982', 'México e América Latina'],
    ['22 de dezembro de 1994', 'México'],
    ['2 de julho de 1997', 'Tailândia e vizinhos'],
    ['Novembro de 1997', 'Japão'],
    ['Setembro de 2008', 'Estados Unidos e o mundo'],
    ['2010 a 2013', 'Grécia, Irlanda, Portugal, Chipre'],
    ['Dezembro de 2022', 'Gana'],
    ['10 de março de 2023', 'Estados Unidos'],
    ['19 de março de 2023', 'Suíça'],
  ],
  es: [
    ['Mayo de 1866', 'Londres'],
    ['Abril y mayo de 1893', 'Australia'],
    ['1929 a 1933', 'Estados Unidos'],
    ['Agosto de 1982', 'México y América Latina'],
    ['22 de diciembre de 1994', 'México'],
    ['2 de julio de 1997', 'Tailandia y sus vecinos'],
    ['Noviembre de 1997', 'Japón'],
    ['Septiembre de 2008', 'Estados Unidos y el mundo'],
    ['2010 a 2013', 'Grecia, Irlanda, Portugal, Chipre'],
    ['Diciembre de 2022', 'Ghana'],
    ['10 de marzo de 2023', 'Estados Unidos'],
    ['19 de marzo de 2023', 'Suiza'],
  ],
  de: [
    ['Mai 1866', 'London'],
    ['April und Mai 1893', 'Australien'],
    ['1929 bis 1933', 'USA'],
    ['August 1982', 'Mexiko und Lateinamerika'],
    ['22. Dezember 1994', 'Mexiko'],
    ['2. Juli 1997', 'Thailand und seine Nachbarn'],
    ['November 1997', 'Japan'],
    ['September 2008', 'USA und die Welt'],
    ['2010 bis 2013', 'Griechenland, Irland, Portugal, Zypern'],
    ['Dezember 2022', 'Ghana'],
    ['10. März 2023', 'USA'],
    ['19. März 2023', 'Schweiz'],
  ],
};

/** Per story, what "What happened", "Why it matters" and "What this does not tell us" must say. */
const FACTS: Record<string, Record<string, string[][]>> = {
  en: {
    'london-1866': [
      [
        'In May 1866 it could no longer pay',
        'the Bank of England refused to help it',
        'used up most of its own reserves',
      ],
      ['even when the shop itself is doing well'],
      ['did not set a rule that everyone is rescued'],
    ],
    'australia-1893': [
      [
        'On 5 April 1893 the Commercial Bank of Australia stopped paying out',
        'of the 23 banks that issued banknotes, 13 suspended payments',
        'many deposits were frozen for years',
        'for half the balance of a frozen current account',
      ],
      ['still be unable to pay the baker'],
      [
        'Frozen did not mean lost',
        'in some cases only in 1918',
        'Many smaller lenders closed for good',
        'Part of the deposits was turned into long-term paper or shares of the bank',
        'shrank by 17% over 1892 and 1893 together',
      ],
    ],
    depression: [
      [
        'regional ones in 1930 and early 1931',
        'In March 1933 all banks were closed',
        'About 4,000 never did, and many people lost savings',
        'the FDIC, which began in January 1934',
      ],
      ['a debt of 100 stayed 100'],
      ['it did not end in 1933', 'has limits, and they differ from country to country'],
    ],
    'latin-america': [
      [
        'In August 1982 Mexico told its lenders that it could no longer pay as agreed',
        'From 1989 the Brady plan cut part of the debts for good',
      ],
      ['the lost decade'],
      ['Sixteen Latin American countries had to renegotiate their debts'],
    ],
    'mexico-1994': [
      [
        'On 22 December 1994 the authorities stopped defending the rate',
        'At the end of January 1995 an international rescue loan was announced',
      ],
      [
        'At the end of 1995 prices were 52% higher than a year before',
        'unemployment doubled to 7.4%',
      ],
      [
        'lost almost half of its value against the dollar',
        'back at its old size in 1997',
        'in 1996 their average income still bought 31% less than in 1994',
      ],
    ],
    'asia-1997': [
      [
        'On 2 July 1997 Thailand gave up the fixed rate between the baht and the dollar',
        'Indonesia, South Korea and others',
      ],
      ['a sharp drop in living standards, especially among the poor'],
      ['no single cause explains them all'],
    ],
    'japan-1997': [
      [
        'In November 1997 four financial firms failed within one month',
        'more followed in 1998',
        'seemed to fade only after May 2003',
      ],
      ['When banks stop lending, it waits'],
      ['not the Thai currency crisis again'],
    ],
    'global-2008': [
      [
        'On 15 September 2008 the investment bank Lehman Brothers filed for bankruptcy',
        'known as Basel III',
      ],
      ['unemployment reached 10% in October 2009'],
      ['not the only cause', 'Not every bank failed, not every house lost value'],
    ],
    'euro-area': [
      [
        'Between 2010 and 2012 Greece, Ireland, Portugal and Cyprus asked for help',
        'mostly from the other euro countries and the IMF',
        'In Cyprus, customers of two large banks lost a large part of their deposits above 100,000 euros in 2013',
        'Deposits up to that amount were protected',
        'all banks stayed closed for almost two weeks',
        'no more than 300 euros a day per bank',
      ],
      ['A euro country cannot'],
      ['The euro stayed'],
    ],
    ghana: [
      [
        'In December 2022 inflation reached 54%, the highest in 20 years',
        'then stopped paying a large part of its debts abroad',
        'In May 2023 the IMF approved a programme of loans',
      ],
      ['a basket that cost 100 a year before costs 154', 'the minimum wage rose by 10% in 2022'],
      ['is not a freeze of bank accounts', 'down to 23% in December 2023, prices were not falling'],
    ],
    svb: [
      [
        'On 8 March 2023 it announced a loss of 1.8 billion dollars',
        'on 10 March the bank was closed',
        'On 12 March Signature Bank in New York was closed too',
        'all depositors of both banks could have all of their money from 13 March',
      ],
      ['still it cannot pay anyone'],
      [
        'an exception for two banks, not a promise for others',
        'Shareholders and some lenders to the banks were not protected',
        'do not count March 2023 as a systemic banking crisis',
      ],
    ],
    'credit-suisse': [
      [
        'one of the two big Swiss banks',
        'even if it was still solvent',
        'On 19 March the takeover by its rival UBS was approved',
        'backed by a guarantee of the state',
      ],
      ['the card had to work on Monday', 'one UBS share for about 22 of their own'],
      [
        'about 16 billion francs were written down to zero',
        'In 2025 a Swiss court found that this had no legal basis',
        'The supervisor appealed, and the ruling is not final',
        'Whether the write-down will be reversed is still open',
        'do not count this case as a systemic banking crisis',
      ],
    ],
  },
  'pt-BR': {
    'london-1866': [
      [
        'Em maio de 1866, não conseguiu mais pagar',
        'o Banco da Inglaterra se recusou a ajudá-la',
        'gastou nisso a maior parte das suas reservas',
      ],
      ['mesmo quando a loja vai bem'],
      ['não criou uma regra de que todos são salvos'],
    ],
    'australia-1893': [
      [
        'Em 5 de abril de 1893, o Commercial Bank of Australia parou de pagar',
        'dos 23 bancos que emitiam cédulas, 13 suspenderam os pagamentos',
        'muitos depósitos ficaram congelados por anos',
        'por metade do saldo de uma conta-corrente congelada',
      ],
      ['mesmo assim não conseguir pagar o padeiro'],
      [
        'Congelado não queria dizer perdido',
        'em alguns casos só em 1918',
        'Muitas instituições menores fecharam para sempre',
        'Parte dos depósitos foi transformada em títulos de longo prazo ou em ações do banco',
        'encolheu 17% em 1892 e 1893 somados',
      ],
    ],
    depression: [
      [
        'regionais em 1930 e no início de 1931',
        'Em março de 1933, todos os bancos foram fechados',
        'Cerca de 4.000 nunca reabriram, e muita gente perdeu economias',
        'o FDIC, que começou em janeiro de 1934',
      ],
      ['uma dívida de 100 continuava sendo 100'],
      ['não acabou em 1933', 'tem limites, e eles variam de país para país'],
    ],
    'latin-america': [
      [
        'Em agosto de 1982, o México avisou aos credores que não conseguia mais pagar como combinado',
        'A partir de 1989, o Plano Brady cortou de vez uma parte das dívidas',
      ],
      ['década perdida'],
      ['Dezesseis países latino-americanos precisaram renegociar as suas dívidas'],
    ],
    'mexico-1994': [
      [
        'Em 22 de dezembro de 1994, as autoridades deixaram de defender a cotação',
        'No fim de janeiro de 1995, foi anunciado um empréstimo internacional de socorro',
      ],
      [
        'No fim de 1995, os preços estavam 52% mais altos do que um ano antes',
        'o desemprego dobrou para 7,4%',
      ],
      [
        'perdeu quase metade do seu valor em relação ao dólar',
        'voltou ao tamanho de antes em 1997',
        'em 1996, a renda média delas ainda comprava 31% menos do que em 1994',
      ],
    ],
    'asia-1997': [
      [
        'Em 2 de julho de 1997, a Tailândia abandonou a cotação fixa entre o baht e o dólar',
        'à Indonésia, à Coreia do Sul e a outros países',
      ],
      ['uma forte queda no padrão de vida, principalmente entre os pobres'],
      ['nenhuma causa explica todos os casos'],
    ],
    'japan-1997': [
      [
        'Em novembro de 1997, quatro empresas financeiras quebraram em um só mês',
        'outras vieram em 1998',
        'só pareceu perder força depois de maio de 2003',
      ],
      ['Quando os bancos param de emprestar, ela espera'],
      ['Não foi a crise cambial da Tailândia outra vez'],
    ],
    'global-2008': [
      [
        'Em 15 de setembro de 2008, o banco de investimento Lehman Brothers pediu falência',
        'conhecidas como Basileia III',
      ],
      ['o desemprego chegou a 10% em outubro de 2009'],
      ['não foi a única causa', 'Nem todo banco quebrou, nem toda casa perdeu valor'],
    ],
    'euro-area': [
      [
        'Entre 2010 e 2012, Grécia, Irlanda, Portugal e Chipre pediram ajuda',
        'na maior parte dos outros países do euro e do FMI',
        'No Chipre, em 2013, clientes de dois grandes bancos perderam grande parte dos depósitos acima de 100.000 euros',
        'Os depósitos até esse valor foram protegidos',
        'todos os bancos ficaram fechados por quase duas semanas',
        'só podia sacar 300 euros por dia em cada banco',
      ],
      ['Um país do euro não pode'],
      ['O euro ficou'],
    ],
    ghana: [
      [
        'Em dezembro de 2022, a inflação chegou a 54%, a mais alta em 20 anos',
        'suspendeu o pagamento de grande parte da dívida externa',
        'Em maio de 2023, o FMI aprovou um programa de empréstimos',
      ],
      ['uma cesta que custava 100 um ano antes custa 154', 'o salário mínimo subiu 10% em 2022'],
      [
        'não é um bloqueio de contas bancárias',
        'baixado para 23% em dezembro de 2023, os preços não estavam caindo',
      ],
    ],
    svb: [
      [
        'Em 8 de março de 2023, anunciou uma perda de 1,8 bilhão de dólares',
        'em 10 de março o banco foi fechado',
        'Em 12 de março, o Signature Bank, de Nova York, também foi fechado',
        'todos os depositantes dos dois bancos teriam todo o seu dinheiro a partir de 13 de março',
      ],
      ['mesmo assim ela não consegue pagar ninguém'],
      [
        'uma exceção para dois bancos, não uma promessa para outros',
        'Os acionistas e alguns credores dos bancos não foram protegidos',
        'não contam março de 2023 como uma crise bancária sistêmica',
      ],
    ],
    'credit-suisse': [
      [
        'um dos dois grandes bancos suíços',
        'mesmo que ainda fosse solvente',
        'Em 19 de março, foi aprovada a compra pelo rival UBS',
        'com uma garantia do Estado',
      ],
      ['o cartão precisava funcionar na segunda-feira', 'uma ação do UBS por cerca de 22 das suas'],
      [
        'cerca de 16 bilhões de francos, foram reduzidos a zero',
        'Em 2025, um tribunal suíço concluiu que isso não tinha base legal',
        'O órgão supervisor recorreu, e a decisão não é definitiva',
        'Ainda não se sabe se a baixa será revertida',
        'não contam este caso como uma crise bancária sistêmica',
      ],
    ],
  },
  es: {
    'london-1866': [
      [
        'En mayo de 1866 ya no pudo pagar',
        'el Banco de Inglaterra se negó a ayudarla',
        'gastó en ello la mayor parte de sus reservas',
      ],
      ['aunque la tienda vaya bien'],
      ['no fijó la regla de que se rescata a todos'],
    ],
    'australia-1893': [
      [
        'El 5 de abril de 1893',
        'Commercial Bank of Australia',
        '13 suspendieron pagos',
        'muchos depósitos quedaron congelados durante años',
        'por la mitad del saldo de una cuenta corriente congelada',
      ],
      ['no puede pagar al panadero'],
      [
        'Congelado no quería decir perdido',
        'en algunos casos no antes de 1918',
        'Muchas entidades más pequeñas cerraron para siempre',
        'Parte de los depósitos se convirtió en títulos a largo plazo o en acciones del banco',
        'se contrajo un 17% entre 1892 y 1893 en conjunto',
      ],
    ],
    depression: [
      [
        'regionales en 1930 y a principios de 1931',
        'En marzo de 1933 se cerraron todos los bancos',
        'Unos 4.000 nunca lo hicieron, y mucha gente perdió ahorros',
        'el FDIC, que empezó en enero de 1934',
      ],
      ['una deuda de 100 seguía siendo de 100'],
      ['no terminó en 1933', 'tiene límites, y varían de un país a otro'],
    ],
    'latin-america': [
      [
        'En agosto de 1982 México comunicó a sus acreedores que ya no podía pagar lo acordado',
        'A partir de 1989, el Plan Brady recortó de forma definitiva una parte de las deudas',
      ],
      ['la década perdida'],
      ['Dieciséis países latinoamericanos tuvieron que renegociar sus deudas'],
    ],
    'mexico-1994': [
      [
        'El 22 de diciembre de 1994 las autoridades dejaron de defender el tipo de cambio',
        'A finales de enero de 1995 se anunció un préstamo internacional de rescate',
      ],
      [
        'A finales de 1995 los precios eran un 52% más altos que un año antes',
        'el desempleo se duplicó ese año hasta el 7,4%',
      ],
      [
        'perdió casi la mitad de su valor frente al dólar',
        'recuperó su tamaño en 1997',
        'en 1996 su ingreso medio aún compraba un 31% menos que en 1994',
      ],
    ],
    'asia-1997': [
      [
        'El 2 de julio de 1997 Tailandia abandonó el cambio fijo entre el baht y el dólar',
        'Indonesia, Corea del Sur y otros países',
      ],
      ['una fuerte caída del nivel de vida, sobre todo entre los pobres'],
      ['ninguna causa los explica a todos'],
    ],
    'japan-1997': [
      [
        'En noviembre de 1997 quebraron cuatro empresas financieras en un solo mes',
        'en 1998 vinieron más',
        'no pareció remitir hasta después de mayo de 2003',
      ],
      ['Cuando los bancos dejan de prestar, espera'],
      ['No fue otra vez la crisis cambiaria de Tailandia'],
    ],
    'global-2008': [
      [
        'El 15 de septiembre de 2008 el banco de inversión Lehman Brothers se declaró en quiebra',
        'conocidas como Basilea III',
      ],
      ['el desempleo llegó al 10% en octubre de 2009'],
      [
        'no fue la única causa',
        'No quebraron todos los bancos, no todas las casas perdieron valor',
      ],
    ],
    'euro-area': [
      [
        'Entre 2010 y 2012 Grecia, Irlanda, Portugal y Chipre pidieron ayuda',
        'en su mayoría de los demás países del euro y del FMI',
        'En Chipre, en 2013, clientes de dos grandes bancos perdieron gran parte de sus depósitos por encima de 100.000 euros',
        'Los depósitos hasta esa cantidad quedaron protegidos',
        'todos los bancos estuvieron cerrados casi dos semanas',
        'solo podía sacar 300 euros al día en cada banco',
      ],
      ['Un país del euro no puede'],
      ['El euro se mantuvo'],
    ],
    ghana: [
      [
        'En diciembre de 2022 la inflación llegó al 54%, la más alta en 20 años',
        'suspendió el pago de gran parte de su deuda externa',
        'En mayo de 2023 el FMI aprobó un programa de préstamos',
      ],
      [
        'una cesta que costaba 100 un año antes cuesta 154',
        'el salario mínimo subió un 10% en 2022',
      ],
      [
        'no es un bloqueo de cuentas bancarias',
        'bajado al 23% en diciembre de 2023, los precios no estaban bajando',
      ],
    ],
    svb: [
      [
        'El 8 de marzo de 2023 anunció una pérdida de 1.800 millones de dólares',
        'el 10 de marzo se cerró el banco',
        'El 12 de marzo se cerró también Signature Bank, de Nueva York',
        'todos los depositantes de ambos bancos dispondrían de todo su dinero desde el 13 de marzo',
      ],
      ['no puede pagar a nadie'],
      [
        'una excepción para dos bancos, no una promesa para otros',
        'No se protegió a los accionistas ni a algunos acreedores de los bancos',
        'no cuentan marzo de 2023 como una crisis bancaria sistémica',
      ],
    ],
    'credit-suisse': [
      [
        'uno de los dos grandes bancos suizos',
        'aunque siguiera siendo solvente',
        'El 19 de marzo se aprobó su compra por su rival UBS',
        'respaldado por una garantía del Estado',
      ],
      ['la tarjeta tenía que funcionar el lunes', 'una acción de UBS por unas 22 de las suyas'],
      [
        'unos 16.000 millones de francos quedaron reducidos a cero',
        'En 2025 un tribunal suizo concluyó que eso no tenía base legal',
        'El organismo supervisor recurrió, y la sentencia no es firme',
        'Aún no se ha decidido si se revertirá la medida',
        'no cuentan este caso como una crisis bancaria sistémica',
      ],
    ],
  },
  de: {
    'london-1866': [
      [
        'Im Mai 1866 konnte es nicht mehr zahlen',
        'die Bank of England lehnte es ab zu helfen',
        'den größten Teil ihrer eigenen Reserven',
      ],
      ['auch wenn der Laden selbst gut läuft'],
      ['Eine Regel, dass jeder gerettet wird, entstand daraus nicht'],
    ],
    'australia-1893': [
      [
        'Am 5. April 1893 stellte die Commercial Bank of Australia die Zahlungen ein',
        'Von den 23 Banken, die Geldscheine ausgaben, zahlten 13 nicht mehr aus',
        'viele Einlagen für Jahre eingefroren',
        'für die Hälfte des Guthabens auf einem eingefrorenen Girokonto',
      ],
      ['trotzdem den Bäcker nicht bezahlen'],
      [
        'Eingefroren hieß nicht verloren',
        'in einigen Fällen erst 1918',
        'Viele kleinere Geldhäuser schlossen für immer',
        'Ein Teil der Einlagen wurde in langfristige Papiere oder Aktien der Bank umgewandelt',
        'schrumpfte 1892 und 1893 zusammen um 17%',
      ],
    ],
    depression: [
      [
        '1930 und Anfang 1931 in einzelnen Regionen',
        'Im März 1933 wurden alle Banken',
        'Rund 4.000 öffneten nie wieder, und viele Menschen verloren Erspartes',
        'Sie begann im Januar 1934',
      ],
      ['eine Schuld von 100 blieb 100'],
      ['sie endete nicht 1933', 'hat sie Grenzen, und die sind von Land zu Land verschieden'],
    ],
    'latin-america': [
      [
        'Im August 1982 teilte Mexiko seinen Geldgebern mit, dass es nicht mehr wie vereinbart zahlen konnte',
        'Ab 1989 strich der Brady-Plan einen Teil der Schulden endgültig',
      ],
      ['das verlorene Jahrzehnt'],
      ['Sechzehn Länder Lateinamerikas mussten ihre Schulden neu verhandeln'],
    ],
    'mexico-1994': [
      [
        'Am 22. Dezember 1994 hörten die Behörden auf, den Kurs zu verteidigen',
        'Ende Januar 1995 wurde ein internationaler Rettungskredit angekündigt',
      ],
      [
        'Ende 1995 lagen die Preise 52% höher als ein Jahr zuvor',
        'die Arbeitslosigkeit verdoppelte sich in jenem Jahr auf 7,4%',
      ],
      [
        'verlor gegenüber dem Dollar fast die Hälfte seines Wertes',
        '1997 war die Wirtschaft wieder so groß wie zuvor',
        '1996 konnten sie sich von ihrem Durchschnittseinkommen noch 31% weniger kaufen als 1994',
      ],
    ],
    'asia-1997': [
      [
        'Am 2. Juli 1997 gab Thailand den festen Kurs zwischen Baht und Dollar auf',
        'Indonesien, Südkorea und andere',
      ],
      ['der Lebensstandard sei stark gesunken, vor allem bei den Armen'],
      ['keine einzelne Ursache erklärt sie alle'],
    ],
    'japan-1997': [
      [
        'Im November 1997 scheiterten in einem einzigen Monat vier Finanzfirmen',
        '1998 folgten weitere',
        'erst nach Mai 2003',
      ],
      ['Verleihen die Banken nichts mehr, wartet sie'],
      ['nicht noch einmal Thailands Währungskrise'],
    ],
    'global-2008': [
      [
        'Am 15. September 2008 meldete die Investmentbank Lehman Brothers Insolvenz an',
        'bekannt als Basel III',
      ],
      ['bis Oktober 2009 auf 10%'],
      ['nicht die einzige Ursache', 'Nicht jede Bank scheiterte, nicht jedes Haus verlor an Wert'],
    ],
    'euro-area': [
      [
        'Zwischen 2010 und 2012 baten Griechenland, Irland, Portugal und Zypern um Hilfe',
        'vor allem von den anderen Euroländern und dem IWF',
        'In Zypern verloren 2013 Kunden von zwei großen Banken einen großen Teil ihrer Einlagen über 100.000 Euro',
        'Einlagen bis zu diesem Betrag waren geschützt',
        'alle Banken blieben fast zwei Wochen geschlossen',
        'nur 300 Euro am Tag je Bank',
      ],
      ['Ein Euroland kann das nicht'],
      ['Der Euro blieb'],
    ],
    ghana: [
      [
        'Im Dezember 2022 lag die Inflation bei 54%, so hoch wie seit 20 Jahren nicht',
        'die Zahlungen auf einen großen Teil seiner Auslandsschulden ein',
        'Im Mai 2023 genehmigte der IWF ein Kreditprogramm',
      ],
      [
        'ein Einkauf, der ein Jahr zuvor 100 gekostet hat, 154',
        'der Mindestlohn 2022 um 10% stieg',
      ],
      ['sperrt keine Bankkonten', 'im Dezember 2023 auf 23% gesunken war, fielen die Preise nicht'],
    ],
    svb: [
      [
        'Am 8. März 2023 meldete sie einen Verlust von 1,8 Milliarden Dollar',
        'am 10. März wurde die Bank geschlossen',
        'Am 12. März wurde auch die Signature Bank in New York geschlossen',
        'alle Einleger beider Banken ab dem 13. März über ihr ganzes Geld verfügen können',
      ],
      ['trotzdem kann sie niemanden bezahlen'],
      [
        'eine Ausnahme für zwei Banken, kein Versprechen für andere',
        'Aktionäre und manche Geldgeber der Banken wurden nicht geschützt',
        'zählen den März 2023 nicht als systemische Bankenkrise',
      ],
    ],
    'credit-suisse': [
      [
        'eine der zwei Schweizer Großbanken',
        'auch wenn sie noch solvent war',
        'Am 19. März wurde die Übernahme durch die Rivalin UBS genehmigt',
        'abgesichert durch eine Garantie des Staates',
      ],
      ['musste am Montag die Karte funktionieren', 'eine UBS-Aktie für rund 22 eigene'],
      [
        'rund 16 Milliarden Franken wurden auf null abgeschrieben',
        '2025 entschied ein Schweizer Gericht, dass dafür die gesetzliche Grundlage fehlte',
        'Die Aufsicht legte Beschwerde ein, das Urteil ist nicht rechtskräftig',
        'Ob die Abschreibung rückgängig gemacht wird, ist noch offen',
        'zählen diesen Fall nicht als systemische Bankenkrise',
      ],
    ],
  },
};

/** Sentences a reader would take the wrong way if one word were turned round: per story, note and closing line. */
const MEANS: Record<string, Record<string, string[]>> = {
  en: {
    page: ['They are a selection, not a ranking, and they predict nothing'],
    'glossary.run': ['No bank keeps all of it in cash'],
    'glossary.liquidity': [
      'A bank can own enough and still not have the cash it needs today',
      'Those are two different problems',
    ],
    'glossary.systemic': [
      'trouble across the banking system',
      'One failed bank is usually not enough',
    ],
    'london-1866': ['But the Bank did lend to other firms that were still sound'],
    'latin-america': ['Then interest rates rose around the world'],
    'mexico-1994': ['Interest rates shot up', 'prices were 52% higher than a year before'],
    'japan-1997': ['Banks suddenly lent far less'],
    'euro-area': [
      'One currency did not mean the same conditions for everyone',
      'A country with its own currency can let it fall',
    ],
    ghana: ['Investors abroad stopped lending', 'prices rose faster and faster'],
    svb: [
      'most of their money was above the limit',
      'lose value when interest rates rise',
      'faster than the bank could find cash',
    ],
    'credit-suisse': [
      'A bank can still be solvent and run out of cash',
      'The supervisor saw a risk that the bank would run out of cash',
    ],
  },
  'pt-BR': {
    page: ['São uma seleção, não um ranking, e não preveem nada'],
    'glossary.run': ['Nenhum banco guarda tudo em caixa'],
    'glossary.liquidity': [
      'pode ter bens suficientes e mesmo assim não ter o dinheiro de que precisa hoje',
      'São dois problemas diferentes',
    ],
    'glossary.systemic': [
      'problemas em todo o sistema bancário',
      'Um único banco que quebra normalmente não basta',
    ],
    'london-1866': ['Mas o Banco emprestou a outras empresas que ainda estavam saudáveis'],
    'latin-america': ['Depois, os juros subiram no mundo todo'],
    'mexico-1994': ['Os juros dispararam', 'os preços estavam 52% mais altos do que um ano antes'],
    'japan-1997': ['os bancos passaram a emprestar muito menos'],
    'euro-area': [
      'Uma moeda só não significava as mesmas condições para todos',
      'Um país com moeda própria pode deixá-la cair',
    ],
    ghana: [
      'Investidores do exterior pararam de emprestar',
      'os preços subiram cada vez mais rápido',
    ],
    svb: [
      'a maior parte do dinheiro delas estava acima do limite',
      'perdem valor quando os juros sobem',
      'mais rápido do que o banco conseguia levantá-lo',
    ],
    'credit-suisse': [
      'Um banco pode ainda ser solvente e ficar sem dinheiro em caixa',
      'O órgão supervisor viu o risco de o banco ficar sem caixa',
    ],
  },
  es: {
    page: ['Son una selección, no una clasificación, y no predicen nada'],
    'glossary.run': ['Ningún banco lo guarda todo en efectivo'],
    'glossary.liquidity': [
      'puede tener suficiente y aun así no disponer del efectivo que necesita hoy',
      'Son dos problemas distintos',
    ],
    'glossary.systemic': [
      'problemas en todo el sistema bancario',
      'Un solo banco que quiebra normalmente no basta',
    ],
    'london-1866': ['Pero el Banco sí prestó a otras empresas que seguían sanas'],
    'latin-america': ['Después subieron los tipos de interés en todo el mundo'],
    'mexico-1994': [
      'Los tipos de interés se dispararon',
      'los precios eran un 52% más altos que un año antes',
    ],
    'japan-1997': ['los bancos prestaron mucho menos'],
    'euro-area': [
      'Una sola moneda no significaba las mismas condiciones para todos',
      'Un país con moneda propia puede dejarla caer',
    ],
    ghana: [
      'Los inversores extranjeros dejaron de prestar',
      'los precios subieron cada vez más deprisa',
    ],
    svb: [
      'la mayor parte de su dinero superaba el límite',
      'pierden valor cuando suben los tipos de interés',
      'más deprisa de lo que el banco podía conseguirlo',
    ],
    'credit-suisse': [
      'Un banco puede seguir siendo solvente y quedarse sin efectivo',
      'vio el riesgo de que el banco se quedara sin efectivo',
    ],
  },
  de: {
    page: ['Sie sind eine Auswahl, keine Rangliste, und sie sagen nichts voraus'],
    'glossary.run': ['Keine Bank hat alles bar da'],
    'glossary.liquidity': [
      'kann genug besitzen und trotzdem heute nicht das Geld haben, das sie braucht',
      'Das sind zwei verschiedene Probleme',
    ],
    'glossary.systemic': [
      'Probleme im ganzen Bankensystem',
      'Eine einzelne gescheiterte Bank reicht dafür meist nicht',
    ],
    'london-1866': ['Anderen Firmen, die noch gesund waren, lieh die Bank aber Geld'],
    'latin-america': ['Dann stiegen weltweit die Zinsen'],
    'mexico-1994': [
      'Die Zinsen schossen in die Höhe',
      'lagen die Preise 52% höher als ein Jahr zuvor',
    ],
    'japan-1997': ['Plötzlich verliehen die Banken viel weniger'],
    'euro-area': [
      'Eine Währung hieß nicht gleiche Bedingungen für alle',
      'Ein Land mit eigener Währung kann sie fallen lassen',
    ],
    ghana: ['Anleger im Ausland verliehen nichts mehr', 'die Preise stiegen immer schneller'],
    svb: [
      'der größte Teil ihres Geldes lag über der Grenze',
      'verlieren an Wert, wenn die Zinsen steigen',
      'schneller ab, als die Bank welches auftreiben konnte',
    ],
    'credit-suisse': [
      'Eine Bank kann noch solvent sein und trotzdem kein flüssiges Geld mehr haben',
      'Die Aufsicht sah die Gefahr, dass der Bank das Geld ausgehen könnte',
    ],
  },
};

/** In the order of the timeline: how the title begins, and what is to be seen in the picture. */
const NAMED: Record<string, string[][]> = {
  en: [
    ['Overend Gurney', 'Engraving of an agitated'],
    ['Australia', 'A historic City of'],
    ['The Great Depression', 'Black-and-white photograph of a'],
    ['Latin America', 'Declassified 1982 White House'],
    ['Mexico', 'The number of Mexican'],
    ['Asia', 'The unfinished concrete Sathorn'],
    ['Japan', 'A tall, stepped office'],
    ['Lehman Brothers', 'Night street scene: people'],
    ['Euro area', 'A tall office tower'],
    ['Ghana', 'A pile of root'],
    ['Silicon Valley Bank', 'Low office building with'],
    ['Credit Suisse', 'A Credit Suisse sign'],
  ],
  'pt-BR': [
    ['Overend Gurney', 'Gravura de uma multidão'],
    ['Austrália', 'Documento histórico de pagamento'],
    ['A Grande Depressão', 'Fotografia em preto e'],
    ['América Latina', 'Página de uma nota'],
    ['México', 'O número de pesos'],
    ['Ásia', 'A torre de concreto'],
    ['Japão', 'Edifício comercial alto, com'],
    ['Lehman Brothers', 'Cena noturna de rua:'],
    ['Zona do euro', 'Uma torre de escritórios'],
    ['Gana', 'Uma pilha de raízes'],
    ['Silicon Valley Bank', 'Prédio baixo de escritórios'],
    ['Credit Suisse', 'Uma placa do Credit'],
  ],
  es: [
    ['Overend Gurney', 'Grabado de una multitud'],
    ['Australia', 'Documento histórico de pago'],
    ['La Gran Depresión', 'Fotografía en blanco y'],
    ['América Latina', 'Página desclasificada de una'],
    ['México', 'La cantidad de pesos'],
    ['Asia', 'La torre de hormigón'],
    ['Japón', 'Edificio alto de oficinas,'],
    ['Lehman Brothers', 'Escena nocturna: personas y'],
    ['Zona euro', 'Una torre de oficinas'],
    ['Ghana', 'Un montón de tubérculos'],
    ['Silicon Valley Bank', 'Edificio bajo de oficinas'],
    ['Credit Suisse', 'Un letrero de Credit'],
  ],
  de: [
    ['Overend Gurney', 'Stich einer aufgeregten Menge'],
    ['Australien', 'Historischer Zinszahlungsbeleg der City'],
    ['Die Weltwirtschaftskrise', 'Schwarz-Weiß-Foto einer großen Menschenmenge'],
    ['Lateinamerika', 'Freigegebene Seite eines Gesprächsdokuments'],
    ['Mexiko', 'Die Anzahl mexikanischer Pesos'],
    ['Asien', 'Der unfertige Betonbau Sathorn'],
    ['Japan', 'Hohes, abgestuftes Bürogebäude mit'],
    ['Lehman Brothers', 'Nächtliche Straßenszene: Menschen und'],
    ['Euroraum', 'Ein hoher Büroturm mit'],
    ['Ghana', 'Ein Haufen Knollen auf'],
    ['Silicon Valley Bank', 'Flaches Bürogebäude mit dunklem'],
    ['Credit Suisse', 'Ein Credit-Suisse-Schild hängt unter'],
  ],
};

/** The periods with their years, and their short names. */
const PERIODS: Record<string, string[][]> = {
  en: [
    ['Runs on the bank, 1866 to 1933', 'Bank runs'],
    ['Debts and currencies, 1982 to 1998', 'Debts'],
    ['One pulls the other, 2008 to 2013', 'Linked'],
    ['Recent cases, 2022 to 2023', 'Recent'],
  ],
  'pt-BR': [
    ['Corridas aos bancos, 1866 a 1933', 'Corridas'],
    ['Dívidas e moedas, 1982 a 1998', 'Dívidas'],
    ['Um puxa o outro, 2008 a 2013', 'Ligados'],
    ['Casos recentes, 2022 a 2023', 'Recentes'],
  ],
  es: [
    ['Corridas bancarias, 1866 a 1933', 'Corridas'],
    ['Deudas y monedas, 1982 a 1998', 'Deudas'],
    ['Uno arrastra al otro, 2008 a 2013', 'Encadenados'],
    ['Casos recientes, 2022 a 2023', 'Recientes'],
  ],
  de: [
    ['Ansturm auf die Banken, 1866 bis 1933', 'Ansturm'],
    ['Schulden und Währungen, 1982 bis 1998', 'Schulden'],
    ['Einer zieht den anderen mit, 2008 bis 2013', 'Verflochten'],
    ['Neuere Fälle, 2022 bis 2023', 'Neuere'],
  ],
};
const TOPICS: Record<string, Record<string, string>> = {
  en: { bank: 'Banks and loans', debt: 'Debts of states', currency: 'Currencies' },
  'pt-BR': { bank: 'Bancos e empréstimos', debt: 'Dívidas de governos', currency: 'Moedas' },
  es: { bank: 'Bancos y préstamos', debt: 'Deudas de los Estados', currency: 'Monedas' },
  de: { bank: 'Banken und Kredite', debt: 'Schulden von Staaten', currency: 'Währungen' },
};

/** Advice, comfort and forecast in plain words. No list catches every wording: a person reads each change as well. */
const NEVER: Record<string, string[]> = {
  en: [
    'your bank',
    'your own bank',
    'your money',
    'your savings',
    'wiser',
    'more than one bank',
    'will happen again',
    'the next crisis',
    'you should',
  ],
  'pt-BR': [
    'seu banco(?! central)',
    'seu próprio banco',
    'suas economias',
    'é melhor',
    'mais de um banco',
    'vai acontecer de novo',
    'próxima crise',
    'você deve',
  ],
  es: [
    'tu banco',
    'tu propio banco',
    'tu dinero',
    'tus ahorros',
    'es mejor',
    'más de un banco',
    'volverá a ocurrir',
    'próxima crisis',
    'debes',
  ],
  de: [
    'deine Bank',
    'deine eigene Bank',
    'dein Geld',
    'deine Ersparnisse',
    'klüger',
    'mehr als eine Bank',
    'mehreren Banken',
    'wird wieder passieren',
    'nächste Krise',
    'du solltest',
  ],
};

/** Shelter, promise, ranking and forecast. */
const CLAIMS =
  /(?<!\p{L})(safe(r|st|ty)?|shelter\w*|protect\w*|insur\w*|guarant\p{L}*|haven|segur\p{L}*|proteg\p{L}*|protec\p{L}*|proteç\p{L}*|garant\p{L}*|refugi\p{L}*|refúgi\p{L}*|sicher\p{L}*|schütz\p{L}*|geschütz\p{L}*|schutz\p{L}*|abgesicher\p{L}*|\p{L}*sicherung|worst|biggest|greatest|largest ever|peor(es)?|pior(es)?|mayor crisis|maior crise|schlimm\p{L}*|größte[nrsm]?|next crisis|coming crisis|próxim[ao] crise|próxima crisis|nächste[nr]? Krise)(?!\p{L})/iu;
/** The honest uses, by hand: what a law did, what was not covered, and the sentence that refuses a forecast. */
const HONEST: Record<string, string[]> = {
  en: [
    'created a federal insurance for deposits',
    'Deposit insurance, where it exists',
    'deposit insurance, bank run',
    'emergency loans, guarantees and capital',
    'Deposits up to that amount were protected',
    'the limit of the US deposit insurance',
    'Shareholders and some lenders to the banks were not protected',
    'backed by a guarantee of the state',
    'they predict nothing',
  ],
  'pt-BR': [
    'criou um seguro federal de depósitos',
    'O seguro de depósitos, onde existe',
    'FDIC, seguro de depósitos',
    'empréstimos de emergência, garantias e capital',
    'Os depósitos até esse valor foram protegidos',
    'acima do limite do seguro de depósitos dos EUA',
    'Os acionistas e alguns credores dos bancos não foram protegidos',
    'depósitos sem seguro',
    'com uma garantia do Estado',
    'pioraram a situação',
    'não preveem nada',
  ],
  es: [
    'creó un seguro federal de depósitos',
    'El seguro de depósitos, donde existe',
    'FDIC, seguro de depósitos',
    'préstamos de emergencia, garantías y capital',
    'Los depósitos hasta esa cantidad quedaron protegidos',
    'superaba el límite del seguro de depósitos de EE. UU.',
    'No se protegió a los accionistas ni a algunos acreedores de los bancos',
    'respaldado por una garantía del Estado',
    'no predicen nada',
  ],
  de: [
    'war das größte der Londoner Diskonthäuser',
    'den größten Teil ihrer eigenen Reserven',
    'eine staatliche Versicherung für Einlagen',
    'Wo es eine Einlagensicherung gibt',
    'FDIC, Einlagensicherung',
    'Notkrediten, Garantien und Kapital',
    'Einlagen bis zu diesem Betrag waren geschützt',
    'der größte Teil ihres Geldes lag über der Grenze der US-Einlagensicherung',
    'Aktionäre und manche Geldgeber der Banken wurden nicht geschützt',
    'abgesichert durch eine Garantie des Staates',
    'sie sagen nichts voraus',
  ],
};

/** What a reader types in the timeline's own search. */
const ASKED: Record<string, Record<string, string[]>> = {
  en: {
    'london-1866': ['UK', 'England', 'Black Friday'],
    'asia-1997': ['Asian financial crisis', 'Thailand'],
    depression: ['1929 crash', 'USA'],
    'euro-area': ['euro crisis', 'Greece'],
    svb: ['SVB', 'bank failure'],
    'credit-suisse': ['UBS', 'Swiss National Bank'],
    'australia-1893': ['Commercial Bank of Australia'],
    'latin-america': ['lost decade', 'Brady plan'],
    'mexico-1994': ['tequila crisis'],
    'japan-1997': ['Yamaichi', 'bad loans'],
    'global-2008': ['subprime', '2008 financial crisis'],
    ghana: ['cedi', 'food prices'],
  },
  'pt-BR': {
    'london-1866': ['Inglaterra', 'Reino Unido'],
    'asia-1997': ['crise asiática', 'Tailândia'],
    depression: ['crise de 1929', 'EUA'],
    'euro-area': ['crise do euro', 'Grécia'],
    svb: ['SVB', 'falência de banco'],
    'credit-suisse': ['UBS', 'Suíça'],
    'australia-1893': ['depósitos congelados'],
    'latin-america': ['moratória', 'calote'],
    'mexico-1994': ['crise tequila'],
    'japan-1997': ['Yamaichi', 'bolha'],
    'global-2008': ['subprime', 'crise de 2008'],
    ghana: ['cedi', 'preço dos alimentos'],
  },
  es: {
    'london-1866': ['Inglaterra', 'Reino Unido'],
    'asia-1997': ['crisis asiática', 'Tailandia'],
    depression: ['EEUU', 'crisis de 1929', 'Wall Street'],
    'euro-area': ['crisis del euro', 'Grecia'],
    svb: ['SVB', 'California'],
    'credit-suisse': ['UBS', 'Suiza'],
    'australia-1893': ['burbuja inmobiliaria'],
    'latin-america': ['década perdida', 'impago'],
    'mexico-1994': ['efecto tequila', 'error de diciembre'],
    'japan-1997': ['Yamaichi', 'burbuja'],
    'global-2008': ['hipoteca', 'crisis de 2008', 'EEUU'],
    ghana: ['cedi', 'precio de los alimentos'],
  },
  de: {
    'london-1866': ['Bankrun', 'England', 'Bankenpleite'],
    'asia-1997': ['Asienkrise', 'Thailand'],
    depression: ['1929', 'USA'],
    'euro-area': ['Eurokrise', 'Griechenland'],
    svb: ['Bank Run', 'SVB', 'Bankenpleite'],
    'credit-suisse': ['UBS', 'Schweiz'],
    'australia-1893': ['Immobilienblase'],
    'latin-america': ['Schuldenkrise', 'Brady-Plan'],
    'mexico-1994': ['Tequila-Krise'],
    'japan-1997': ['Yamaichi', 'faule Kredite'],
    'global-2008': ['Lehman-Pleite', 'Krise von 2008'],
    ghana: ['Cedi', 'Lebensmittelpreise'],
  },
};

describe('timeline of financial crises', () => {
  it('should hold twelve stories in their periods, with their notes and ways on', () => {
    expect(
      crisesTimeline.events.map((e) => [
        e.id,
        e.year,
        e.period,
        e.topic,
        e.terms,
        e.related,
        e.article ?? null,
      ])
    ).toEqual(TABLE);
    expect(crisesTimeline.periods.map((p) => firstOfPeriod(crisesTimeline, p))).toEqual([
      0, 3, 7, 9,
    ]);
    // No calculator beside other people's losses.
    expect(crisesTimeline.events.filter((e) => e.tool)).toEqual([]);
  });

  it.each(SUPPORTED_LOCALES)('should stand under the right dates and places in %s', (locale) => {
    const { stories } = catalogue('financial-crises', locale);
    expect(crisesTimeline.eventIds.map((id) => [stories[id].dateLabel, stories[id].place])).toEqual(
      LABELS[locale]
    );
  });

  it.each(SUPPORTED_LOCALES)('should tell each story with its facts in %s', (locale) => {
    const { stories } = catalogue('financial-crises', locale);
    expect(Object.keys(FACTS[locale])).toEqual([...crisesTimeline.eventIds]);
    for (const [id, [happened, matters, limits]] of Object.entries(FACTS[locale])) {
      for (const fact of happened) expect(stories[id].whatHappened, id).toContain(fact);
      for (const fact of matters) expect(stories[id].whyItMatters, id).toContain(fact);
      for (const fact of limits) expect(stories[id].limits, id).toContain(fact);
    }
  });

  it.each(SUPPORTED_LOCALES)('should keep the sense of its key sentences in %s', (locale) => {
    const { page, glossary, stories } = catalogue('financial-crises', locale);
    const notes = Object.entries(glossary).map(([id, text]) => [`glossary.${id}`, text]);
    const parts: Record<string, unknown> = {
      page: page.end,
      ...Object.fromEntries(notes),
      ...stories,
    };
    for (const [part, sentences] of Object.entries(MEANS[locale]))
      for (const sentence of sentences)
        expect(strings(parts[part]).join('\n'), part).toContain(sentence);
  });

  it.each(SUPPORTED_LOCALES)(
    'should name stories, pictures, periods and topics in %s',
    (locale) => {
      const { periods, periodsShort, topics, stories } = catalogue('financial-crises', locale);
      crisesTimeline.eventIds.forEach((id, i) => {
        const [title, seen] = NAMED[locale][i];
        expect(stories[id].title.startsWith(`${title}:`), id).toBe(true);
        expect(stories[id].imageAlt, id).toContain(seen);
      });
      expect(crisesTimeline.periods.map((p) => [periods[p], periodsShort[p]])).toEqual(
        PERIODS[locale]
      );
      expect(topics).toEqual(TOPICS[locale]);
    }
  );

  it.each(SUPPORTED_LOCALES)('should give no advice, comfort or forecast in %s', (locale) => {
    const all = strings(catalogue('financial-crises', locale)).join('\n').toLowerCase();
    for (const words of NEVER[locale]) {
      const whole = new RegExp(`(?<!\\p{L})${words.toLowerCase()}(?!\\p{L})`, 'u');
      expect(all.match(whole)?.[0], words).toBeUndefined();
    }
  });

  it('should show the picture that was approved, and name each source beside its address', () => {
    expect(
      crisesTimeline.events.map((e) => [
        e.id,
        createHash('sha256')
          .update(readFileSync(pictureFile(e)))
          .digest('hex')
          .slice(0, 12),
        ...e.sources.map((s) => `${s.name} | ${s.url}`),
      ])
    ).toEqual(PICTURES_AND_SOURCES);
  });

  it.each(SUPPORTED_LOCALES)(
    'should offer no shelter, rank no crisis and foretell none in %s',
    (locale) => {
      const all = strings(catalogue('financial-crises', locale)).join('\n');
      for (const phrase of HONEST[locale]) expect(all, phrase).toContain(phrase);
      const rest = HONEST[locale].reduce((text, phrase) => text.replace(phrase, ''), all);
      expect(rest.match(CLAIMS)?.[0]).toBeUndefined();
    }
  );

  it.each(SUPPORTED_LOCALES)('should be found by what people type in %s', (locale) => {
    expect(Object.keys(ASKED[locale]).sort()).toEqual([...crisesTimeline.eventIds].sort());
    const { stories } = catalogue('financial-crises', locale);
    const search = createSearch({ locale });
    const found = (query: string) =>
      crisesTimeline.eventIds.filter((id) => {
        const { title, lead, dateLabel, place, keywords } = stories[id];
        const text = { id, title, summary: lead, date: dateLabel, topic: '', yearText: '' };
        return search.matcher(query)(search.searchText({ ...text, sections: [place], keywords }));
      });
    for (const [id, queries] of Object.entries(ASKED[locale]))
      for (const query of queries) expect(found(query), query).toContain(id);
  });

  it('should show every story with a photograph or scan credited by its holder, its licence linked where it has a page (plan L25)', () => {
    for (const event of crisesTimeline.events) {
      const { image } = event;
      expect(image.kind, event.id).toBe('photo');
      if (image.kind !== 'photo') continue;
      expect(image.credit.trim().length, event.id).toBeGreaterThan(2);
      expect(new URL(image.source).protocol, event.id).toBe('https:');
      expect(Boolean(image.licenseUrl), event.id).toBe(
        /^(CC |CC0)|Open Government Licence/.test(image.license)
      );
    }
  });
});
