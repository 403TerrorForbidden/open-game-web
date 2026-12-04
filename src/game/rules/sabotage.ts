import type { GameState } from '../types';

export function burnRandomFacts(
  state: GameState,
  count: number,
  excludeSubject = '',
): string[] {
  const candidates = state.facts.filter(
    (f) =>
      !f.compromised &&
      f.doubt !== 2 &&
      (!excludeSubject || f.subject_id !== excludeSubject),
  );
  if (candidates.length === 0) return [];

  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  const burned: string[] = [];
  for (const fact of candidates.slice(0, count)) {
    fact.compromised = true;
    burned.push(`Запись протокола испорчена: «${fact.summary}»`);
  }
  return burned;
}

export function bedPartnerNightEffects(state: GameState): string[] {
  const partnerId = state.last_hayloft_partner_id ?? '';
  const partner = state.characters[partnerId];
  if (!partner || partner.layer2_faction !== 'cult') return [];
  if (state.proven_cult_ids.includes(partner.char_id)) return [];

  const count = Math.random() < 0.5 ? 1 : 2;
  const lines = burnRandomFacts(state, count, partner.char_id);
  if (lines.length > 0) {
    lines.unshift(
      `Утром ты находишь страницы блокнота обожжёнными — кто-то держал их у печи. ` +
        `${partner.name} нынче на рассвете был(а) не в духе...`,
    );
  }
  return lines;
}

export function lastCultistSabotage(state: GameState): string[] {
  const aliveCult = Object.values(state.characters).filter(
    (c) => c.alive && !c.exiled && c.layer2_faction === 'cult',
  );
  if (aliveCult.length !== 1) return [];

  const genius = aliveCult[0];
  if ((genius.intelligence ?? 5) < 7) return [];
  if (state.proven_cult_ids.includes(genius.char_id)) return [];
  if (state.day < 5 && state.ritual_progress < 55) return [];
  if (Math.random() > 0.65) return [];

  const lines: string[] = [];
  const burned = burnRandomFacts(state, 1);
  if (burned.length > 0) {
    lines.push(`[Саботаж] ${burned[0]}`);
  }

  const innocents = Object.values(state.characters).filter(
    (c) =>
      c.alive &&
      !c.exiled &&
      c.char_id !== genius.char_id &&
      c.layer2_faction !== 'cult' &&
      !state.proven_cult_ids.includes(c.char_id),
  );

  if (innocents.length > 0 && Math.random() < 0.45) {
    const victim = innocents[Math.floor(Math.random() * innocents.length)];
    const half = Math.random() < 0.5 ? 1 : 2;
    const fid = `false_lead_${victim.char_id}_d${state.day}`;
    if (!state.facts.some((f) => f.fact_id === fid)) {
      state.facts.push({
        fact_id: fid,
        speaker_id: 'anonymous',
        subject_id: victim.char_id,
        day: state.day,
        half,
        ray: victim.house_ray,
        location_type: 'shed',
        summary:
          `[Чей-то шёпот у стола] ${victim.name} будто видел(и) в ${half}-ю пол. ночи ` +
          `у дальнего сарая — точно не домой шёл(а)`,
        is_lie: true,
        doubt: 0,
      });
      lines.push(
        `[Саботаж] В участке кто-то растрёпал слух: ${victim.name} видели ночью у сарая. ` +
          `Пахнет подставой — или удачной находкой.`,
      );
    }
  }

  if (lines.length > 0) {
    lines.unshift(
      `Кажется, ${genius.name} не сидит сложа руки: в кабинете что-то сдвинуто, пахнет печной золой.`,
    );
  }
  return lines;
}
