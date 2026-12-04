import type { Clue } from '../types';
import { assetUrl } from '../utils/assetUrl';

export const PALETTE = {
  bg: '#161310',
  panel_dark: '#1D1814',
  paper: '#EAE0B8',
  paper_dark: '#D8C794',
  paper_rule: '#C6B486',
  paper_margin: '#B6463C',
  folder: '#BCA476',
  folder_dark: '#8C744A',
  ink: '#1C1611',
  ink_soft: '#4E4133',
  stamp_red: '#9E221C',
  red_dim: '#7A201B',
  banner_red: '#8E1D18',
  baize: '#24402F',
  baize_hover: '#2F553E',
  gold: '#B68934',
  shadow: '#0D0B09',
  bakelite: '#221D19',
  bakelite_edge: '#3A322A',
  amber_dial: '#E8B254',
  vfd_bg: '#111C16',
  vfd_green: '#8AD694',
  slate_btn: '#2D2722',
  slate_hover: '#3E362E',
  slate_border: '#6E5E48',
  tooltip_bg: '#EFE7CC',
} as const;

export const GAME_CONFIG = {
  screen: {
    width: 1280,
    height: 720,
    title: 'Свидетели Колобка — Оперативная часть (1986)',
    fps: 60,
  },
  balance: {
    daily_call_limit: 6,
    max_free_topics_per_visit: 2,
    starting_bullets: 4,
    starting_vodka: 2,
    ammo_cost_base: 2,
    ammo_cost_hostile: 3,
    raid_unlock_day: 7,
    raid_unlock_act: 3,
    raid_unlock_ritual: 75,
    raid_unlock_gromov_chapter: 7,
    council_impeachment_ratio: 0.6667,
    revolver_min_day: 3,
  },
  ritual_stages: {
    stage_1_max: 34,
    stage_2_max: 69,
    stage_3_max: 89,
    atmosphere_text: {
      '1': 'В лесу пока тихо — по просекам стелется лишь сырой октябрьский туман.',
      '2': 'С просеки тянет сладкой сусловатой гарью; у мельницы по ночам скрипит колесо.',
      '3': 'Мельники скупают мешками солод и сахар, по избам шепчутся о пропавших, а люди прячут глаза.',
      '4': 'День Первого Хлеба вот-вот наступит. Поторопись — печь уже растоплена!',
    } as Record<string, string>,
  },
};

export const WINDOW_LAYOUT = {
  window: { x: 640, y: 405, zoom: 1.12, stretch_x: 0.76 },
  character: { x: 640, target_y: 395, hidden_y: -250, scale: 0.68 },
  dialogue_box: { x: 24, y: 5, w: 704, h: 174 },
  folder_rect: { x: 746, y: 5, w: 510, h: 174, tab_h: 24, tabs: ['1. Опрос', '2. Улики', '3. Меры'] },
  incident_box: { x: 24, y: 195, w: 320, h: 128 },
};

export const DESK_LAYOUT: Record<
  string,
  {
    x: number;
    y: number;
    scale: number;
    angle: number;
    z_index: number;
    file: string;
    label: string;
  }
> = {
  desk: { x: 640.0, y: 328.5, scale: 1.333, angle: 0, z_index: 0, file: 'desk_ready/desk.png', label: '' },
  map: { x: 778.0, y: 338.5, scale: 0.35, angle: 0, z_index: 1, file: 'desk_ready/map.png', label: 'Топографическая карта [M]' },
  book: { x: 342.0, y: 413.5, scale: 0.5, angle: 0, z_index: 2, file: 'desk_ready/book.png', label: 'Журнал дела № 14/86 [N]' },
  gun: { x: 530.5, y: 294.5, scale: 0.5, angle: 0, z_index: 2, file: 'desk_ready/gun.png', label: 'Табельный Наган' },
  phone: { x: 994.0, y: 202.5, scale: 0.26, angle: 0, z_index: 2, file: 'desk_ready/phone.png', label: 'Коммутатор «Пост-1» [T]' },
};

export interface CourtSlot {
  name: string;
  x: number;
  y: number;
  scale: number;
  flip_x: boolean;
  emotion: string;
  z_index: number;
  crop_bottom: number;
  brightness: number;
}

export const COURT_LAYOUT: Record<string, CourtSlot> = {
  chairman: { name: 'chairman', x: 659.5, y: 424.0, scale: 0.14, flip_x: false, emotion: 'neutral', z_index: 2, crop_bottom: 0.16, brightness: 0.96 },
  seller: { name: 'seller', x: 405.5, y: 496.5, scale: 0.12, flip_x: false, emotion: 'neutral', z_index: 2, crop_bottom: 0.14, brightness: 0.94 },
  milkmaid: { name: 'milkmaid', x: 573.0, y: 495.0, scale: 0.12, flip_x: false, emotion: 'neutral', z_index: 2, crop_bottom: 0.14, brightness: 0.94 },
  postman: { name: 'postman', x: 706.5, y: 496.5, scale: 0.12, flip_x: true, emotion: 'neutral', z_index: 2, crop_bottom: 0.12, brightness: 0.94 },
  groom: { name: 'groom', x: 811.0, y: 493.0, scale: 0.12, flip_x: true, emotion: 'neutral', z_index: 2, crop_bottom: 0.22, brightness: 0.94 },
  geneticist: { name: 'geneticist', x: 340.5, y: 421.5, scale: 0.14, flip_x: true, emotion: 'neutral', z_index: 2, crop_bottom: 0.2, brightness: 0.96 },
  ranger: { name: 'ranger', x: 767.5, y: 424.0, scale: 0.14, flip_x: false, emotion: 'neutral', z_index: 4, crop_bottom: 0.16, brightness: 1.0 },
  librarian: { name: 'librarian', x: 521.5, y: 424.5, scale: 0.14, flip_x: false, emotion: 'neutral', z_index: 4, crop_bottom: 0.16, brightness: 1.0 },
  mushroomer: { name: 'mushroomer', x: 874.5, y: 422.5, scale: 0.14, flip_x: false, emotion: 'neutral', z_index: 4, crop_bottom: 0.16, brightness: 1.0 },
  tractor: { name: 'tractor', x: 924.5, y: 508.0, scale: 0.14, flip_x: true, emotion: 'neutral', z_index: 4, crop_bottom: 0.12, brightness: 1.0 },
  paramedic: { name: 'paramedic', x: 1023.0, y: 507.5, scale: 0.14, flip_x: true, emotion: 'neutral', z_index: 4, crop_bottom: 0.12, brightness: 1.0 },
};

export interface MapObjectDef {
  type: string;
  group?: string;
  loc_key?: string;
  label: string;
  x: number;
  y: number;
  ray: number;
  resident?: string;
  desc?: string;
}

export const VILLAGE_MAP = {
  cx: 510.0,
  cy: 360.0,
  objects: [
    { type: 'house', group: 'civilian', label: 'Изба №1', x: 438.0, y: 444.6, ray: 1, resident: 'Председатель Сельсовета', desc: 'Добротный сруб с железной крышей. Здесь живёт глава совхоза.' },
    { type: 'house', group: 'civilian', label: 'Изба №2', x: 332.4, y: 428.5, ray: 1, resident: 'Продавщица Зина', desc: 'Изба рядом с амбаром. В погребе вечно пахнет сахаром и дрожжами.' },
    { type: 'house', group: 'civilian', label: 'Изба №3', x: 303.7, y: 528.4, ray: 1, resident: 'Доярка Глаша', desc: 'Крепкий дом у выгона. Хозяйка встаёт затемно к утренней дойке.' },
    { type: 'house', group: 'civilian', label: 'Изба №4', x: 217.5, y: 511.8, ray: 1, resident: 'Почтальон Егор', desc: 'Покосившаяся изба с синими ставнями. На крыльце ящик для писем.' },
    { type: 'house', group: 'civilian', label: 'Изба №5', x: 576.4, y: 440.0, ray: 2, resident: 'Конюх Антон', desc: 'Дом с пристроенным сараем для упряжи и сена.' },
    { type: 'house', group: 'civilian', label: 'Изба №6', x: 692.1, y: 425.5, ray: 2, resident: 'Генетик Аркадий', desc: 'Ведомственный домик сотрудника опытной селекционной станции.' },
    { type: 'house', group: 'civilian', label: 'Изба №7', x: 710.0, y: 535.1, ray: 2, resident: 'Егерь Игнат', desc: 'Крайняя изба у самой кромки леса. На стене висят капканы.' },
    { type: 'house', group: 'civilian', label: 'Изба №8', x: 821.9, y: 499.4, ray: 2, resident: 'Библиотекарь Вера', desc: 'Тихий домик со стопками старых газет и книг на подоконнике.' },
    { type: 'house', group: 'civilian', label: 'Изба №9', x: 482.3, y: 257.9, ray: 3, resident: 'Грибник Кузьмич', desc: 'Маленькая избушка на отшибе. Под навесом сушатся травы и грибы.' },
    { type: 'house', group: 'civilian', label: 'Изба №10', x: 564.4, y: 208.2, ray: 3, resident: 'Тракторист Степан', desc: 'Дом у гаража МТС. Во дворе стоят канистры с соляркой.' },
    { type: 'house', group: 'civilian', label: 'Изба №11', x: 479.5, y: 162.2, ray: 3, resident: 'Фельдшер Павел', desc: 'Служебное жильё местного медика. В окне часто горит свет допоздна.' },
    { type: 'med', group: 'intelligentsia', loc_key: 'clinic', label: 'Медпункт', x: 640.2, y: 499.2, ray: 2, resident: 'Фельдшер Павел', desc: 'Точка интеллигенции. Учёт травм, ожогов и лекарств.' },
    { type: 'library', group: 'intelligentsia', loc_key: 'archive', label: 'Библиотека-клуб', x: 372.8, y: 490.7, ray: 1, resident: 'Библиотекарь Вера', desc: 'Точка интеллигенции. Архив старых книг и газет.' },
    { type: 'mill', group: 'moonshiners', loc_key: 'barn', label: 'Старая мельница', x: 561.9, y: 76.4, ray: 3, resident: 'Тайный цех', desc: 'Точка самогонщиков. Внутри спрятан перегонный аппарат.' },
    { type: 'ravine', group: 'moonshiners', loc_key: 'shed', label: 'Сбыт у оврага', x: 152.3, y: 555.9, ray: 1, resident: 'Схрон в овраге', desc: 'Точка самогонщиков. Место ночного обмена бутылей.' },
    { type: 'shrine', group: 'cult', loc_key: 'shrine', label: 'Капище в чаще', x: 219.2, y: 600.1, ray: 1, resident: 'Неизвестно', desc: 'Скрытое место сбора культа Колобка в глубине леса.' },
    { type: 'bakery', group: 'cult', loc_key: 'bakery', label: 'Заброш. пекарня', x: 894.1, y: 559.0, ray: 2, resident: 'Неизвестно', desc: 'Старая печь на отшибе. Внутри пахнет горелой мукой.' },
    { type: 'glade', group: 'cult', loc_key: 'glade', label: 'Поляна на болоте', x: 471.3, y: 92.6, ray: 3, resident: 'Неизвестно', desc: 'Топь за посёлком, где по ночам видели странные огни.' },
    { type: 'station', group: 'police', loc_key: 'station', label: 'Участок / Дежурка', resident: 'Дежурный уполномоченный', desc: 'Опорный пункт охраны порядка. Сюда ведёт пустая дорога от Ратуши.', x: 155.2, y: 139.1, ray: 4 },
  ] as MapObjectDef[],
};

export interface EndingMeta {
  title: string;
  default_summary: string;
  is_victory: boolean;
  accent_key: 'baize' | 'red_dim';
  image_caption: string;
}

export const ENDINGS_CONFIG: Record<string, EndingMeta> = {
  victory_cult_destroyed_gromov_saved: {
    title: 'ПОСТАНОВЛЕНИЕ: ДЕЛО ЗАКРЫТО · ЛЕЙТЕНАНТ ГРОМОВ СПАСЁН',
    default_summary:
      'Все трое сектантов обезврежены. Тайная печь на просеке потушена до первого наста — и в каменном подклете открылась страшная правда: Громова держали живым на сладкой сусловатой болтушке, чтобы его кровь и тело стали живой закваской для Первого Хлеба. Вы вытащили напарника живым и спасли «Зарю-12».',
    is_victory: true,
    accent_key: 'baize',
    image_caption: 'АРХИВНОЕ ФОТО: ОСВОБОЖДЕНИЕ ЛЕЙТЕНАНТА ГРОМОВА',
  },
  victory_cult_destroyed: {
    title: 'ПОСТАНОВЛЕНИЕ: ДЕЛО ЗАКРЫТО · КУЛЬТ ЛИКВИДИРОВАН',
    default_summary:
      'Все трое фанатиков обезврежены, каменная печь Первого Хлеба разрушена. В чане у самого устья обнаружили полуживого Громова — сектанты уже перевели его на сладкую закваску, готовя из участкового живые дрожжи обряда. Посёлок «Заря-12» спасён, а записки Громова легли в основу трибунала.',
    is_victory: true,
    accent_key: 'baize',
    image_caption: 'АРХИВНОЕ ФОТО: ЛИКВИДАЦИЯ КАПИЩА НА ПРОСЕКЕ',
  },
  victory_bloody_purge: {
    title: 'ПОСТАНОВЛЕНИЕ: КУЛЬТ СЛОМЛЕН · НАЗНАЧЕНО СЛУЖЕБНОЕ РАЗБИРАТЕЛЬСТВО',
    default_summary:
      'Ячейка Культа уничтожена, а страшная тайна закваски в мельничной печи пресечена, но бессудная стрельба в дежурке не осталась незамеченной. Районная прокуратура открыла проверку ваших методов.',
    is_victory: true,
    accent_key: 'red_dim',
    image_caption: 'ПРОТОКОЛ ОСМОТРА: ПРЕВЫШЕНИЕ ПОЛНОМОЧИЙ',
  },
  defeat_ritual_complete: {
    title: 'ПОСТАНОВЛЕНИЕ: РИТУАЛ ЗАВЕРШЁН · СВЯЗЬ С «ЗАРЁЙ-12» ПОТЕРЯНА',
    default_summary:
      'Печь разожгли перед первыми заморозками, спустив живую закваску из тела Громова в общий чан. Над тайгой поднялся сладковатый пар, а утренний патруль нашёл пустые избы и ещё тёплый чёрный каравай на столе сельсовета.',
    is_victory: false,
    accent_key: 'red_dim',
    image_caption: 'СНИМОК ПАТРУЛЯ: ПУСТОЙ СЕЛЬСОВЕТ «ЗАРИ-12»',
  },
  defeat_council_shame: {
    title: 'ПОСТАНОВЛЕНИЕ: ОТСТРАНЁН РЕШЕНИЕМ СОВЕТА',
    default_summary:
      'Совет деревни двумя третями голосов потребовал вашего немедленного отстранения. Приказ подшит в дело, печать поставлена.',
    is_victory: false,
    accent_key: 'red_dim',
    image_caption: 'ВЫПИСКА ИЗ ПРОТОКОЛА ЗАСЕДАНИЯ СОВЕТА',
  },
  defeat_shame_exile: {
    title: 'ПОСТАНОВЛЕНИЕ: ОТСТРАНЁН РЕШЕНИЕМ СОВЕТА',
    default_summary: 'Больше двух третей жителей выступили против ваших методов.',
    is_victory: false,
    accent_key: 'red_dim',
    image_caption: 'ПРОТОКОЛ ОТСТРАНЕНИЯ СЛЕДОВАТЕЛЯ',
  },
  defeat_impeached_moonshiners: {
    title: 'ПОСТАНОВЛЕНИЕ: ПРЕВЫШЕНИЕ ПОЛНОМОЧИЙ (САМОГОНЩИКИ)',
    default_summary:
      'Укрепившаяся в Совете группировка самогонщиков добилась вашего смещения, закрыв следствие по делу Громова.',
    is_victory: false,
    accent_key: 'red_dim',
    image_caption: 'АРХИВНОЕ ДОСЬЕ: СМЕЩЕНИЕ ПОД ДАВЛЕНИЕМ АРТЕЛИ',
  },
  defeat_impeached_intelligentsia: {
    title: 'ПОСТАНОВЛЕНИЕ: СМЕЩЕНИЕ ПО ТРЕБОВАНИЮ КРУЖКА ИНТЕЛЛИГЕНЦИИ',
    default_summary:
      'Укрепившаяся в Совете интеллигенция объявила дело сфабрикованным и отстранила вас от должности.',
    is_victory: false,
    accent_key: 'red_dim',
    image_caption: 'АРХИВНОЕ ДОСЬЕ: ОТЗЫВ ПОЛНОМОЧИЙ',
  },
  defeat_village_revolt: {
    title: 'ПОСТАНОВЛЕНИЕ: БУНТ В ПОСЁЛКЕ «ЗАРЯ-12»',
    default_summary:
      'Разъярённая толпа взяла дежурную часть штурмом после бессудных расправ у окошка.',
    is_victory: false,
    accent_key: 'red_dim',
    image_caption: 'СВОДКА РОВД: ШТУРМ ДЕЖУРНОЙ ЧАСТИ',
  },
  defeat_raid_failed: {
    title: 'ПОСТАНОВЛЕНИЕ: ПРОВАЛ НОЧНОГО РЕЙДА НА ПРОСЕКЕ',
    default_summary:
      'Штурмовой группе не хватило огневой мощи и поддержки. Сектанты отбили атаку у печи Первого Хлеба.',
    is_victory: false,
    accent_key: 'red_dim',
    image_caption: 'ПРОТОКОЛ ПОИСКОВОЙ ГРУППЫ: ПРОСЕКА',
  },
};

export const AVAILABLE_EMOTIONS: Record<string, string[]> = {
  chairman: ['afraid', 'angry', 'disgusted', 'happy', 'neutral', 'sad'],
  geneticist: ['afraid', 'angry', 'disgusted', 'happy', 'neutral', 'surprised'],
  groom: ['afraid', 'angry', 'disgusted', 'happy', 'neutral', 'surprised'],
  librarian: ['afraid', 'angry', 'disgusted', 'happy', 'neutral', 'sad'],
  milkmaid: ['afraid', 'angry', 'disgusted', 'happy', 'neutral', 'sad', 'surprised'],
  mushroomer: ['afraid', 'angry', 'disgusted', 'happy', 'neutral', 'sad', 'surprised'],
  paramedic: ['afraid', 'angry', 'disgusted', 'happy', 'neutral', 'surprised'],
  postman: ['afraid', 'angry', 'happy', 'neutral', 'sad', 'surprised'],
  ranger: ['afraid', 'angry', 'disgusted', 'happy', 'neutral', 'surprised'],
  seller: ['afraid', 'angry', 'aroused', 'disgusted', 'happy', 'neutral', 'sad'],
  tractor: ['afraid', 'angry', 'disgusted', 'happy', 'neutral', 'sad', 'surprised'],
};

const EMO_FALLBACK: Record<string, string[]> = {
  surprised: ['afraid', 'neutral'],
  sad: ['afraid', 'neutral'],
  disgusted: ['angry', 'neutral'],
  afraid: ['sad', 'neutral'],
  angry: ['disgusted', 'neutral'],
  happy: ['neutral'],
  neutral: ['happy'],
};

export function resolveCharacterPortrait(spriteFolder: string, emotion: string): string {
  const avail = AVAILABLE_EMOTIONS[spriteFolder];
  if (!avail) return assetUrl(`assets/game_ready/${spriteFolder}/neutral.png`);
  if (avail.includes(emotion)) return assetUrl(`assets/game_ready/${spriteFolder}/${emotion}.png`);
  const candidates = EMO_FALLBACK[emotion] ?? ['neutral'];
  for (const cand of candidates) {
    if (avail.includes(cand)) return assetUrl(`assets/game_ready/${spriteFolder}/${cand}.png`);
  }
  return assetUrl(`assets/game_ready/${spriteFolder}/neutral.png`);
}

export interface BedSceneSpec {
  x: number;
  y: number;
  scale: number;
  amp: number;
  period: number;
  text: string;
}

export const BED_SCENES: {
  default: BedSceneSpec;
  characters: Record<string, BedSceneSpec>;
} = {
  default: {
    x: 640,
    y: 350,
    scale: 1.0,
    amp: 9,
    period: 0.8,
    text: 'ах ах...',
  },
  characters: {
    seller: {
      x: 650.174880763116,
      y: 366.2798092209857,
      scale: 1.22,
      amp: 34.0,
      period: 1.3333,
      text: 'ах ах...',
    },
    librarian: {
      x: 587.0906200317966,
      y: 616.5818759936408,
      scale: 1.0,
      amp: 9.0,
      period: 0.8,
      text: 'ах ах...',
    },
  },
};

export function getBedSceneSpec(charId: string): BedSceneSpec | null {
  return BED_SCENES.characters[charId] ?? null;
}

export function resolveBedPortrait(charId: string): string {
  return assetUrl(`assets/desk_ready/bed/${charId}.png`);
}

export function getClueImagePath(clue: Clue): string {
  const cid = clue.clue_id.toLowerCase();
  if (cid.includes('tail_') || cid.includes('contradiction_')) {
    return assetUrl('assets/desk_ready/clue_report.png');
  }
  if (clue.category === 'explicit_cult') return assetUrl('assets/desk_ready/clue_cult_direct.png');
  if (clue.category === 'ambiguous_flour') return assetUrl('assets/desk_ready/clue_ambiguous_flour.png');
  if (clue.category === 'ambiguous_book') return assetUrl('assets/desk_ready/clue_ambiguous_book.png');
  if (cid.includes('moon')) return assetUrl('assets/desk_ready/clue_moonshine.png');
  if (cid.includes('intel')) return assetUrl('assets/desk_ready/clue_intel.png');
  return assetUrl('assets/desk_ready/clue_ambiguous_book.png');
}
