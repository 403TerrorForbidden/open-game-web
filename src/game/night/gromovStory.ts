import { GROMOV_CHAPTERS } from '../data/stories';
import type { GameState } from '../types';

export function advanceGromovStory(state: GameState, logs: string[]): void {
  const foundClues = Object.values(state.clues).filter((cl) => cl.discovered_by_player).length;
  const leadsFound = Object.values(state.leads ?? {}).filter((ld) => ld.discovered).length;
  let targetCh = 1;

  if (state.day >= 2 || foundClues >= 2 || leadsFound >= 2) targetCh = 2;
  if (state.day >= 3 || leadsFound >= 3) targetCh = 3;
  if (state.day >= 4 || state.ritual_progress >= 28) targetCh = 4;
  if (state.day >= 5 || leadsFound >= 5 || state.ritual_progress >= 38) targetCh = 5;
  if (state.day >= 6 || state.known_cult_site_ray > 0 || state.ritual_progress >= 48) targetCh = 6;
  if (
    state.day >= 7 &&
    (state.ritual_progress >= 55 || state.proven_cult_ids.length >= 2 || state.day >= 8)
  ) {
    targetCh = 7;
  }
  if (
    state.day >= 8 &&
    (state.ritual_progress >= 65 || state.proven_cult_ids.length >= 2 || state.day >= 9)
  ) {
    targetCh = 8;
  }

  if (state.gromov_chapter < targetCh && GROMOV_CHAPTERS[state.gromov_chapter + 1]) {
    state.gromov_chapter += 1;
    const chData = GROMOV_CHAPTERS[state.gromov_chapter];
    const entry = `${chData.title}: ${chData.note}`;
    state.gromov_notes.push(entry);
    state.unseen_gromov = true;
    logs.push(`НОВОЕ ПО ДЕЛУ ГРОМОВА: ${chData.title}`);
  }
}
