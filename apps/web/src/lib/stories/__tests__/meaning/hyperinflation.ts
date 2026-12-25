import type { Meaning } from './types';

export const hyperinflation: Meaning = {
  titles: {
    en: [
      'When does a price rise become something bigger?',
      'Germany · Paid every day (1923)',
      'Hungary · Counting in coal and cooking oil (1945–46)',
      'Zimbabwe · When people left their own money behind (2007–09)',
      'What the three have in common',
      'And what does this have to do with my shopping?',
    ],
    'pt-BR': [
      'Quando a alta de preços vira algo maior?',
      'Alemanha · Salário pago todos os dias (1923)',
      'Hungria · Fazer contas em carvão e óleo de cozinha (1945–46)',
      'Zimbábue · Quando as pessoas abandonaram a própria moeda (2007–09)',
      'O que os três casos têm em comum',
      'E o que isso tem a ver com as minhas compras?',
    ],
    es: [
      '¿Cuándo una subida de precios se convierte en algo mayor?',
      'Alemania · El sueldo, cada día (1923)',
      'Hungría · Contar en carbón y aceite de cocina (1945–46)',
      'Zimbabue · Cuando la gente dejó atrás su propia moneda (2007–09)',
      'Lo que tienen en común los tres casos',
      '¿Y qué tiene que ver esto con mi compra?',
    ],
    de: [
      'Wann wird aus steigenden Preisen etwas Größeres?',
      'Deutschland · Jeden Tag Lohn (1923)',
      'Ungarn · Rechnen in Kohle und Speiseöl (1945–46)',
      'Simbabwe · Als die Menschen ihr eigenes Geld aufgaben (2007–09)',
      'Was die drei gemeinsam haben',
      'Und was hat das mit meinem Einkauf zu tun?',
    ],
  },
  must: {
    'sections.opening.body.1': [
      'falls below that line',
      'cai abaixo dessa linha',
      'baja de esa línea',
      'unter diese Grenze fällt',
    ],
    'sections.in-common.body.0': [
      'new money met too few goods',
      'dinheiro novo encontrou poucas mercadorias',
      'dinero nuevo se encontró con pocas mercancías',
      'neues Geld auf zu wenige Waren',
    ],
    'sections.in-common.body.2': [
      'but they are not the same',
      'mas não são a mesma coisa',
      'pero no son lo mismo',
      'sind aber nicht dasselbe',
    ],
    'sections.basket.body.1': [
      'Lower inflation does not mean lower prices',
      'Inflação menor não quer dizer preços menores',
      'Menos inflación no quiere decir precios más bajos',
      'Weniger Inflation heißt nicht niedrigere Preise',
    ],
    'sections.zimbabwe.body.1': [
      'prices stabilised',
      'os preços se estabilizaram',
      'los precios se estabilizaron',
      'die Preise stabilisierten sich',
    ],
    'figures.three-cases.caption': [
      'not a ranking',
      'não um ranking',
      'no una clasificación',
      'keine Rangliste',
    ],
    'nextStep.body': [
      'Neither is a prediction or financial recommendation',
      'Nada disso é previsão nem recomendação financeira',
      'Nada de esto es una predicción ni una recomendación financiera',
      'Beides ist weder eine Vorhersage noch eine Finanzempfehlung',
    ],
  },
  never: [
    // No metal and no currency is told as a shelter.
    {
      words:
        /(kept|keep|holds?|held) (its|their) value|lost nothing|não perdeu nada|no perdió nada|mante(ve|r|nha|m) (o|seu) valor|conserv\w+ su valor|nichts verloren|behielt\w* (seinen|ihren) Wert/i,
    },
  ],
};
