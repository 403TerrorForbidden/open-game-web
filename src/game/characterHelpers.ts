import type { Character, Clue } from './types';

export function canBeHiredAsKiller(ch: Character): boolean {
  return (
    ch.alive &&
    !ch.exiled &&
    !ch.in_kpz &&
    ch.layer2_faction === 'psycho' &&
    ch.psycho_revealed &&
    ch.player_relation >= 65
  );
}

export function generateHomeClue(ch: Character): Clue {
  if (ch.layer2_faction === 'cult') {
    return {
      clue_id: `home_cult_${ch.char_id}`,
      target_id: ch.char_id,
      category: 'explicit_cult',
      title: `Обрядовый рушник и печать Первого Хлеба (${ch.name})`,
      description: `Найдено под половицей (${ch.house_label}): вышитый рушник со знаком колоса и свинцовая печать.`,
      inspect_detail:
        'Плотное домотканое полотно, тёмные пятна закваски и свежая берёзовая зола с лесной просеки.',
      discovered_by_player: false,
      is_planted: false,
      verified_by_archivist: null,
      examined: false,
    };
  }
  if (ch.layer1_faction === 'moonshiners') {
    return {
      clue_id: `home_moon_${ch.char_id}`,
      target_id: ch.char_id,
      category: 'clan_secret',
      title: `Чёрная тетрадь сбыта первача (${ch.name})`,
      description: `Найдено в погребе (${ch.house_label}): расчёты подпольных перегонок и долги по литражу.`,
      inspect_detail:
        'Учётная тетрадь 1986 года. Про культ ни слова — только даты перегонки и клиенты.',
      discovered_by_player: false,
      is_planted: false,
      verified_by_archivist: null,
      examined: false,
    };
  }
  if (ch.layer1_faction === 'intelligentsia') {
    return {
      clue_id: `home_intel_${ch.char_id}`,
      target_id: ch.char_id,
      category: 'clan_secret',
      title: `Шифрованные записки читального кружка (${ch.name})`,
      description: `Найдено в бумагах (${ch.house_label}): переписка о подпольных собраниях и запрещённых книгах.`,
      inspect_detail:
        'Аккуратный почерк, ссылки на списанный фонд библиотеки и накладные на медицинский спирт.',
      discovered_by_player: false,
      is_planted: false,
      verified_by_archivist: null,
      examined: false,
    };
  }
  if (ch.home_clue_kind === 'flour') {
    return {
      clue_id: `home_flour_${ch.char_id}`,
      target_id: ch.char_id,
      category: 'ambiguous_flour',
      title: `Мешок крупчатки и зола (${ch.name})`,
      description: `Найдено в сенях (${ch.house_label}): полотняный мешок немаркированной муки со следами копоти.`,
      inspect_detail:
        'Косвенная улика: мука может быть украдена из совхоза или предназначена для обряда. Требует проверки алиби или экспертизы.',
      discovered_by_player: false,
      is_planted: false,
      verified_by_archivist: null,
      examined: false,
    };
  }
  return {
    clue_id: `home_civ_${ch.char_id}`,
    target_id: ch.char_id,
    category: 'ambiguous_book',
    title: `Личный дневник и заметки (${ch.name})`,
    description: `Найдено в доме (${ch.house_label}): тетрадь с личными записями и обрывками счетов.`,
    inspect_detail: `Косвенная улика. Запись на полях касается личных дел хозяина: «${ch.secret}».`,
    discovered_by_player: false,
    is_planted: false,
    verified_by_archivist: null,
    examined: false,
  };
}
