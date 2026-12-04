export type GamePhase =
  | 'menu'
  | 'intro'
  | 'morning_report'
  | 'morning_council'
  | 'day_duty'
  | 'evening'
  | 'night_raid'
  | 'hayloft'
  | 'ending';

export type FactionL1 = 'moonshiners' | 'intelligentsia' | 'civilian';
export type FactionL2 = 'cult' | 'psycho' | 'peaceful';
export type NerveState = 'calm' | 'tense' | 'shaken' | 'cracked';
export type PlayerTag = '' | 'suspect' | 'cleared' | 'cult';

export interface Clue {
  clue_id: string;
  target_id: string;
  category: string; // "explicit_cult" | "ambiguous_flour" | "ambiguous_book" | "clan_secret" | "contradiction"
  title: string;
  description: string;
  discovered_by_player: boolean;
  is_planted: boolean;
  verified_by_archivist: boolean | null;
  inspect_detail: string;
  examined: boolean;
  day?: number;
}

export interface Sighting {
  witness_id: string;
  target_id: string;
  day: number;
  half: number;
  ray: number;
  location_label: string;
}

export interface StatementFact {
  fact_id: string;
  speaker_id: string;
  subject_id: string;
  day: number;
  half: number;
  ray: number;
  location_type: string;
  summary: string;
  is_lie: boolean;
  doubt: number; // 0: normal, 1: hidden lie marker, 2: debunked by cross-check
  compromised?: boolean;
}

export interface AnonymousNote {
  sender_faction: string;
  day?: number;
  target_id: string;
  action_type: 'arrest_kpz' | 'search_home' | string;
  text: string;
  completed: boolean;
}

export interface WindowIncident {
  incident_id: string;
  visitor_id: string;
  subject_id: string;
  kind: string; // "theft_report" | "enemy_accusation" | "noise_complaint" | "fuel_dispute"
  title: string;
  text: string;
  accept_label: string;
  reject_label: string;
  resolved: boolean;
  target_ray: number;
  target_lead_id?: string;
}

export interface Lead {
  lead_id: string;
  title: string;
  kind: string; // "story" | "sector" | "arc" | "gromov" | "contradiction" | "document" | "witness" | "physical" | "photo"
  owner_id: string;
  description: string;
  discovered: boolean;
  verified: boolean;
}

export interface DialogueChoice {
  choice_id: string;
  label: string;
  tone: string; // "empathy" | "probe" | "press" | "deal" | "close"
  cost: number;
  next_node_id: string;
  lead_id: string;
}

export interface DialogueTopic {
  topic_id: string;
  button_label: string;
  full_title: string;
  prompt_text: string;
  cost: number;
  min_relation: number;
  is_new: boolean;
}

export interface DialogueTurn {
  speaker_name: string;
  text: string;
  emotion: string;
  choices: DialogueChoice[];
  speaker_id: string;
  topic_id: string;
  active_node_id: string;
  completed: boolean;
}

export interface DetectiveOrder {
  action: 'tail' | 'search';
  target_id: string;
  lethal: boolean;
}

export interface DetectiveAgent {
  agent_id: string;
  name: string;
  experience: number;
  stealth: number;
  combat: number;
  alive: boolean;
  orders: Record<number, DetectiveOrder>;
}

export interface Character {
  char_id: string;
  name: string;
  gender: 'M' | 'F';
  profession: string;
  layer1_faction: FactionL1;
  layer1_role: string;
  bio: string;
  secret: string;

  bravery_range: [number, number];
  resilience_range: [number, number];
  intel_range: [number, number];
  greed_range: [number, number];
  flirt_range: [number, number];
  strength_range: [number, number];

  bravery: number;
  resilience: number;
  intelligence: number;
  greed: number;
  flirtability: number;
  strength: number;

  layer2_faction: FactionL2;
  layer2_role: string;
  is_faction_leader: boolean;

  house_index: number;
  house_ray: number;
  house_label: string;
  home_locative: string;
  house_x: number;
  house_y: number;

  can_verify_clues: boolean;
  verify_domain?: string;
  home_clue_kind: 'flour' | 'book';

  player_relation: number;
  composure: number;
  nerve_state: NerveState;
  alive: boolean;
  exiled: boolean;
  in_kpz: boolean;
  has_key: boolean;
  flirt_count: number;

  love_id: string | null;
  friend_ids: string[];
  enemy_ids: string[];

  home_clues: Clue[];
  known_sightings: Sighting[];

  unlocked_bg_stage: number;
  background_notes: string[];
  shared_sin: boolean;
  psycho_revealed: boolean;
  last_night_schedule: Record<number, [number, string, string]>; // [ray, loc_type, label]
  last_gift_day: number;
  last_flirt_day: number;
  last_soul_talk_day: number;
  intimidated_day: number;

  cult_trait: string;
  false_lead_trait: string;
  cleared_by_alibi: boolean;
  player_tag: PlayerTag;
  intimidated_by_cult: boolean;
  last_quip_day: number;

  arc_stage: number;
  arc_outcome: string;
  unlocked_topics: string[];
  asked_topics: string[];
  memory_flags: string[];
  psychic_visits: number;
}

export interface GameState {
  day: number;
  act: number;
  max_days: number;
  phase: GamePhase;

  calls_left_today: number;
  calls_used_today: number;
  call_queue: string[];
  visitor_actions_left: number;

  vodka: number;
  bullets: number;
  gifts: string[];
  ritual_progress: number;
  ritual_max: number;

  village_anger: number;
  council_exile_used: boolean;
  revolver_drawn: boolean;
  hayloft_visited_tonight: boolean;
  ammo_bought_tonight: boolean;
  psycho_contact_unlocked: boolean;

  characters: Record<string, Character>;
  detectives: Record<string, DetectiveAgent>;
  clues: Record<string, Clue>;
  leads: Record<string, Lead>;
  facts: StatementFact[];
  manual_map_links: [string, string][];

  proven_cult_ids: string[];
  presented_council_clues: string[];
  contradiction_targets: string[];
  revealed_sins: string[];
  unjustified_victims: string[];
  daily_incidents: WindowIncident[];

  gromov_chapter: number;
  gromov_notes: string[];
  act_events_triggered: string[];
  pending_crisis_text: string;
  pending_crisis_id: string;

  cult_site_index: number;
  known_cult_site_ray: number;
  sector_sightings: Record<number, number>;
  specialist_hints_found: string[];

  raid_completed: boolean;
  raid_phase: number;
  raid_log: string[];
  raid_stealth: boolean;
  raid_shots: number;
  raid_gromov_rescued: boolean;

  active_note: AnonymousNote | null;
  last_note_key?: string;
  last_note_reply?: string;
  last_note_reply_day?: number;
  note_reply?: string;
  last_hayloft_partner_id?: string;
  night_log: string[];
  last_night_findings: string[];
  council_feedback: string;
  faction_influence: Record<string, number>;
  faction_betrayed: Record<string, boolean>;
  coerced_ids: string[];
  council_leverage_notes: string[];

  ending_code: string | null;
  ending_summary: string;
  village_epilogue: string;
  achievements_unlocked: string[];
  patrol_boost_ray: number;
  pending_theft_check: string;
  psycho_blackmail_stage: number;
  unseen_gromov: boolean;
  unseen_clues_count: number;
  save_version: number;
}

export interface GameEvent {
  name: string;
  payload: Record<string, any>;
}

export type EventHandler = (ev: GameEvent) => void;

export class EventBus {
  private listeners: Map<string, Set<EventHandler>> = new Map();

  subscribe(eventName: string, handler: EventHandler): () => void {
    let set = this.listeners.get(eventName);
    if (!set) {
      set = new Set();
      this.listeners.set(eventName, set);
    }
    set.add(handler);
    return () => this.unsubscribe(eventName, handler);
  }

  unsubscribe(eventName: string, handler: EventHandler): void {
    this.listeners.get(eventName)?.delete(handler);
  }

  publish(eventName: string, payload: Record<string, any> = {}): void {
    const handlers = this.listeners.get(eventName);
    if (!handlers) return;
    const ev: GameEvent = { name: eventName, payload };
    for (const h of Array.from(handlers)) {
      h(ev);
    }
  }

  emit(eventName: string, payload: Record<string, any> = {}): void {
    this.publish(eventName, payload);
  }
}
