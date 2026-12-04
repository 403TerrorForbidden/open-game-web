import type { Character, Clue, GameState } from '../types';

export const CLUE_DOMAINS: Record<string, string> = {
  ambiguous_flour: 'nature', // мука, зерно, копоть — агроном-генетик
  ambiguous_book: 'documents', // дневники, записки, счета
  clan_secret: 'documents', // тетради сбыта, шифрованные переписки
  explicit_cult: 'body', // рушник, печать, зелья — следы на предметах (фельдшер)
  contradiction: 'documents', // очные ставки — бумажный рапорт
};

export const DOMAIN_LABELS: Record<string, string> = {
  nature: 'агроном-генетик',
  documents: 'архивариус-библиотекарь',
  body: 'сельский фельдшер',
};

export function clueDomain(clue: Clue): string {
  return CLUE_DOMAINS[clue.category] ?? '';
}

export function verificationRefusal(
  _state: GameState,
  visitor: Character,
  clue: Clue,
): string | null {
  if (clue.target_id === visitor.char_id) {
    return (
      'Меня проверять? На себя улику не примеряют, товарищ начальник — это против ' +
      'всякого порядка. Несите её тому, кто в бумагах/зерне разбирается.'
    );
  }
  if (!visitor.can_verify_clues || !visitor.verify_domain) {
    return (
      'Я в этих ваших доказательствах не силён, начальник. Что тут подлинное, что ' +
      'подложное — не возьмусь, не по моей части.'
    );
  }
  const need = clueDomain(clue);
  if (!need) {
    return 'Такую бумажку и специалист не разберёт — тут и проверки не требуется.';
  }
  if (visitor.verify_domain !== need) {
    const who = DOMAIN_LABELS[need] ?? 'другой специалист';
    return (
      `Это не моя область, начальник. Я по своей части отвечаю, а такую улику ` +
      `пусть смотрит ${who}. Время моё — и ваше — не будем тратить зря.`
    );
  }
  return null;
}
