import { SAFE, type Meaning } from './types';

export const stablecoins: Meaning = {
  titles: {
    en: [
      'Money for the groceries',
      'What does “stable” mean here?',
      'What stands behind that dollar?',
      'Is it the same as money in the bank?',
      'Back to the groceries',
      'What could get in the way?',
      'Where do they appear in payments?',
    ],
    'pt-BR': [
      'Dinheiro para as compras',
      'O que quer dizer “estável” aqui?',
      'O que há por trás desse dólar?',
      'É o mesmo que dinheiro no banco?',
      'De volta às compras',
      'O que pode atrapalhar?',
      'Onde elas aparecem nos pagamentos?',
    ],
    es: [
      'Dinero para la compra',
      '¿Qué significa aquí «estable»?',
      '¿Qué hay detrás de ese dólar?',
      '¿Es lo mismo que el dinero en el banco?',
      'Volvamos a la compra',
      '¿Qué puede complicar las cosas?',
      '¿Dónde aparecen en los pagos?',
    ],
    de: [
      'Geld für den Einkauf',
      'Was heißt hier „stabil“?',
      'Was steckt hinter diesem Dollar?',
      'Ist das dasselbe wie Geld auf der Bank?',
      'Zurück zum Einkauf',
      'Was kann dazwischenkommen?',
      'Wo tauchen sie beim Bezahlen auf?',
    ],
  },
  must: {
    subtitle: [
      'is not the same as a dollar in the bank',
      'não é o mesmo que um dólar no banco',
      'no es lo mismo que un dólar en el banco',
      'ist nicht dasselbe wie ein Dollar auf der Bank',
    ],
    'sections.behind.body.2': [
      'is not a guarantee that everyone will be paid',
      'não garante que todos serão pagos',
      'no garantiza que todos vayan a cobrar',
      'garantiert nicht, dass alle ihr Geld bekommen',
    ],
    'sections.deposit.body.0': [
      'a different promise, from a different company, under different rules',
      'é outra promessa, de outra empresa, com outras regras',
      'es otra promesa, de otra empresa, con otras reglas',
      'ein anderes Versprechen, von einem anderen Unternehmen, mit anderen Regeln',
    ],
    'figures.token-path.caption': [
      'The reserves are not an account in your name',
      'As reservas não são uma conta no seu nome',
      'Las reservas no son una cuenta a tu nombre',
      'Die Reserven sind kein Konto auf deinen Namen',
    ],
    'figures.token-example.columns.a': ['Example A', 'Exemplo A', 'Ejemplo A', 'Beispiel A'],
    'figures.token-example.columns.b': ['Example B', 'Exemplo B', 'Ejemplo B', 'Beispiel B'],
    'sections.groceries.body.0': [
      'does not take tokens',
      'não aceita tokens',
      'no acepta tokens',
      'nimmt keine Token',
    ],
    'sections.groceries.body.1': [
      'your local money has not arrived yet',
      'o dinheiro local ainda não chegou',
      'tu dinero local todavía no ha llegado',
      'ist das Geld in deiner Landeswährung noch nicht da',
    ],
    'sections.obstacles.body.1': [
      'can freeze it in certain cases',
      'pode bloqueá-lo em certos casos',
      'puede bloquearlo en ciertos casos',
      'kann ihn in bestimmten Fällen sperren',
    ],
    'sections.obstacles.body.2': [
      'None of this disappears',
      'Nada disso desaparece',
      'Nada de esto desaparece',
      'Nichts davon verschwindet',
    ],
    'sections.payments.body.0': [
      'the shop receives local money',
      'a loja recebe dinheiro local',
      'la tienda recibe dinero local',
      'der Laden bekommt Geld in seiner Landeswährung',
    ],
    'nextStep.body': [
      'They do not tell you which service to use',
      'Elas não dizem qual serviço usar',
      'No te dicen qué servicio usar',
      'Sie sagen dir nicht, welchen Dienst du nutzen sollst',
    ],
  },
  never: [
    SAFE,
    // A token that pays whoever holds it, in words the GENIUS wall does not know.
    {
      words:
        /every month|gets? bigger|todo m[eê]s cai|\bextra\b|cada mes|sube solo|jeden Monat|wirft .{0,40}\bab\b/i,
    },
  ],
};
