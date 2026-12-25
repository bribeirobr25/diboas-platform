import type { Meaning } from './types';

export const phoneBanking: Meaning = {
  titles: {
    en: [
      'A whole morning in a few minutes',
      'Things that look alike',
      'Another road to an account',
      'What if the company fails?',
      'Free to open, not always free to use',
      'When something goes wrong',
    ],
    'pt-BR': [
      'Uma manhã inteira em poucos minutos',
      'Coisas que se parecem',
      'Outro caminho até a conta',
      'E se a empresa quebrar?',
      'Abrir de graça, nem sempre usar de graça',
      'Quando algo dá errado',
    ],
    es: [
      'Toda una mañana en unos minutos',
      'Cosas que se parecen',
      'Otro camino hasta la cuenta',
      '¿Y si la empresa quiebra?',
      'Abrirla es gratis, usarla no siempre',
      'Cuando algo sale mal',
    ],
    de: [
      'Ein ganzer Vormittag in wenigen Minuten',
      'Dinge, die sich ähneln',
      'Ein anderer Weg zum Konto',
      'Was, wenn das Unternehmen pleitegeht?',
      'Kostenlos eröffnet, nicht immer kostenlos genutzt',
      'Wenn etwas schiefgeht',
    ],
  },
  must: {
    'sections.access.body.1': [
      'Having a phone is not the same as having an account',
      'Ter um celular não é o mesmo que ter uma conta',
      'Tener un móvil no es lo mismo que tener una cuenta',
      'Ein Handy zu haben ist nicht dasselbe, wie ein Konto zu haben',
    ],
    'sections.when-things-go-wrong.body.0': [
      'a logo does not prove who is writing',
      'um logotipo não prova quem está escrevendo',
      'un logotipo no demuestra quién escribe',
      'ein Logo beweist nicht, wer schreibt',
    ],
    'figures.two-promises.caption': [
      'not every balance is covered',
      'nem todo saldo tem cobertura',
      'no todos los saldos están cubiertos',
      'nicht jedes Guthaben ist abgesichert',
    ],
    'sections.four-things.body.2': [
      'Other apps hold no money at all',
      'Outros aplicativos não guardam dinheiro nenhum',
      'Otras aplicaciones no guardan ningún dinero',
      'Andere Apps haben gar kein Geld von dir',
    ],
    'sections.protection.body.0': [
      'The number is the same. The promise behind it is not.',
      'O número é o mesmo. A promessa por trás dele, não.',
      'El número es el mismo. La promesa que hay detrás, no.',
      'Die Zahl ist dieselbe. Das Versprechen dahinter ist es nicht.',
    ],
    'sections.protection.heads.1': [
      'Banks in the European Union',
      'Bancos na União Europeia',
      'Bancos en la Unión Europea',
      'Banken in der Europäischen Union',
    ],
    'sections.protection.heads.2': [
      'Payment companies in the United Kingdom',
      'Empresas de pagamentos no Reino Unido',
      'Empresas de pagos en el Reino Unido',
      'Zahlungsdienste in Großbritannien',
    ],
    'sections.protection.heads.3': [
      'Both kinds in Brazil',
      'Os dois casos no Brasil',
      'Los dos casos en Brasil',
      'Beides in Brasilien',
    ],
    'sections.protection.heads.4': [
      'Apps in the United States',
      'Aplicativos nos Estados Unidos',
      'Aplicaciones en Estados Unidos',
      'Apps in den USA',
    ],
    'nextStep.body': [
      'They do not tell you which one to choose',
      'Não dizem qual escolher',
      'No te dicen cuál elegir',
      'Sie sagen dir nicht, welchen du wählen sollst',
    ],
  },
  // The page's own test refuses the word "safe".
  never: [
    {
      words:
        /\bprotected|protegid[oa]|geschützt|zuverlässig|always better|sempre melhor|siempre mejor|immer besser/i,
    },
    // The connection to the network may be reliable; a service is never called so.
    { words: /reliable|confiáve[il]|\bfiable/i, notIn: ['sections.access.body.2'] },
  ],
};
