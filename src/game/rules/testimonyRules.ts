import type { Character } from '../types';
import { hasId } from './relations';

export function willCoverFor(
  speaker: Character,
  subject: Character,
  provenCultIds: string[],
): boolean {
  if (speaker.char_id === subject.char_id) return true;
  if (speaker.enemy_ids.includes(subject.char_id)) return false;

  const isLove = speaker.love_id === subject.char_id;
  const isFriend = speaker.friend_ids.includes(subject.char_id);
  const sameL1 =
    speaker.layer1_faction !== 'civilian' && speaker.layer1_faction === subject.layer1_faction;
  const sameCult = speaker.layer2_faction === 'cult' && subject.layer2_faction === 'cult';

  if (hasId(provenCultIds, subject.char_id)) {
    if (isLove && speaker.player_relation < 80 && speaker.nerve_state !== 'cracked') {
      return true;
    }
    return false;
  }

  const nerve = speaker.nerve_state ?? 'calm';
  if (nerve === 'cracked' && !sameCult && !isLove) return false;
  if (nerve === 'shaken' && sameL1 && !isLove && !isFriend && speaker.player_relation >= 15) {
    return false;
  }
  if (speaker.layer2_faction !== 'cult' && speaker.player_relation >= 60 && !isLove) {
    return false;
  }

  return Boolean(isLove || isFriend || sameL1 || sameCult);
}
