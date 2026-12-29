export type NoteTone = 'ok' | 'alert' | 'warn' | 'ink';

export interface ParsedNote {
  kicker: string;
  body: string;
  tone: NoteTone;
}

const TONE_BY_HINT: Array<{ tone: NoteTone; hints: string[] }> = [
  {
    tone: 'ok',
    hints: ['gracias', 'thanks', 'merci', 'danke', 'grazie', 'obrigado'],
  },
  {
    tone: 'alert',
    hints: ['bloque', 'block', 'alarma', 'alarm', 'alarme', 'allarme'],
  },
  {
    tone: 'warn',
    hints: [
      'faro',
      'luz',
      'light',
      'phare',
      'licht',
      'llanta',
      'tire',
      'pneu',
      'reifen',
      'gomma',
      'ventana',
      'window',
      'vidro',
      'finestrino',
      'fenster',
    ],
  },
];

export function parseNote(text: string, reasonTexts: string[], kickers: string[]): ParsedNote {
  const trimmed = text.trim();
  const matchIndex = reasonTexts.findIndex(
    (reason) => trimmed === reason || trimmed.startsWith(`${reason} `),
  );

  if (matchIndex >= 0) {
    const reason = reasonTexts[matchIndex];
    const body = trimmed === reason ? '' : trimmed.slice(reason.length).trim();
    return {
      kicker: kickers[matchIndex] ?? reason,
      body,
      tone: toneFor(kickers[matchIndex] ?? reason),
    };
  }

  return {
    kicker: '',
    body: trimmed,
    tone: toneFor(trimmed),
  };
}

function toneFor(value: string): NoteTone {
  const normalized = value.toLowerCase();
  for (const entry of TONE_BY_HINT) {
    if (entry.hints.some((hint) => normalized.includes(hint))) {
      return entry.tone;
    }
  }
  return 'ink';
}
