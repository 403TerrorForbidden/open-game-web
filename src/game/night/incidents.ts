import { getLivingResidents } from '../rules/relations';
import type { Character, GameState, WindowIncident } from '../types';
import { seedStoryLeads } from './storyDirector';

function pickOne<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function generateDailyIncidents(state: GameState): WindowIncident[] {
  state.daily_incidents = [];
  const living = getLivingResidents(state).filter((c) => !c.in_kpz);
  if (living.length < 3) return [];

  const incidents: WindowIncident[] = [];
  const usedVisitors = new Set<string>();

  // 1. Если у кого-то из живых есть враг — возможен навет или конфликт на почве личной неприязни
  let enemyPair: [Character, Character] | null = null;
  for (const c of living) {
    if (c.enemy_ids.length > 0) {
      const subj = state.characters[c.enemy_ids[0]];
      if (subj && subj.alive && !subj.exiled) {
        enemyPair = [c, subj];
        break;
      }
    }
  }

  if (enemyPair) {
    const [vis, subj] = enemyPair;
    usedVisitors.add(vis.char_id);
    incidents.push({
      incident_id: `inc_d${state.day}_${vis.char_id}`,
      visitor_id: vis.char_id,
      subject_id: subj.char_id,
      kind: 'enemy_accusation',
      title: 'Заявление о подозрительном поведении',
      text:
        `Товарищ уполномоченный, примите устное заявление! «${subj.name}» вчера в сумерках ` +
        `крутился у лесной тропы с мешком — проверьте его избу, пока не поздно!`,
      accept_label: `Занести в журнал (на ${subj.name})`,
      reject_label: 'Отклонить навет как голословный',
      resolved: false,
      target_ray: 0,
    });
  }

  // 1.5 Акт 2+: редкий «именной» инцидент — житель предлагает раскрыть нераскрытую зацепку
  if (state.act >= 2 && incidents.length < 2 && Math.random() < 0.25) {
    seedStoryLeads(state);
    const undiscovered = Object.values(state.leads).filter((ld) => !ld.discovered);
    const tipVis = living.find((c) => !usedVisitors.has(c.char_id)) ?? null;
    if (undiscovered.length > 0 && tipVis) {
      const lead = pickOne(undiscovered);
      usedVisitors.add(tipVis.char_id);
      incidents.push({
        incident_id: `inc_tip_d${state.day}_${tipVis.char_id}`,
        visitor_id: tipVis.char_id,
        subject_id: '',
        kind: 'lead_tip',
        title: 'Тихий разговор о странном',
        text:
          `Товарищ уполномоченный, у меня к вам дело, не для протокола. Про «${lead.title}» я знаю ` +
          `кое-что — и расскажу, только дайте слово, что без огласки. Внесёте в журнал?`,
        accept_label: 'Внести зацепку в дело',
        reject_label: 'Отказаться от слухов',
        resolved: false,
        target_ray: 0,
        target_lead_id: lead.lead_id,
      });
    }
  }

  // 2. Бытовая жалоба / спор о пропаже припасов или шуме ночью (эскалация по актам)
  const pool = living.filter((c) => !usedVisitors.has(c.char_id));
  if (pool.length >= 2) {
    const vis = pickOne(pool);
    const subj = pickOne(living.filter((c) => c.char_id !== vis.char_id));
    const kindPool = ['theft_report', 'noise_complaint', 'fuel_dispute'];
    if (state.act >= 2) {
      kindPool.push('strange_books', 'sweet_taste');
    }
    if (state.act >= 3) {
      kindPool.push('ash_hands', 'night_baking');
    }
    const kind = pickOne(kindPool);
    let targetRay = 0;
    let txt: string;
    let acc: string;
    let rej: string;
    let title: string;

    if (kind === 'theft_report') {
      txt =
        `У меня из сеней пропали две пачки свечей и моток шпагата! Я на «${subj.name}» не тычу пальцем, ` +
        `но именно он(а) вчера крутился(ась) рядом. Выдадите ордер на проверку или спишете в архив?`;
      acc = `Оформить сигнал на ${subj.name}`;
      rej = 'Списать как бытовую пропажу';
      title = 'Заявление о мелкой краже';
    } else if (kind === 'noise_complaint') {
      targetRay = pickOne([1, 2, 3]);
      const sectorTxt: Record<number, string> = {
        1: 'на западной тропе за сараями',
        2: 'на северной просеке за фермой',
        3: 'на восточной дороге к мельнице',
      };
      txt =
        `Всю ночь ${sectorTxt[targetRay]} скрипела телега и мелькал фонарь. Люди шепчутся про просеку. ` +
        `Если пошлёте наряд в этот сектор, я дам вам запасной ключ от своей кладовой для осмотра.`;
      acc = `Выставить дозор (луч ${targetRay})`;
      rej = 'Не раздувать панику';
      title = `Сигнал о ночном шуме (луч ${targetRay})`;
    } else if (kind === 'strange_books') {
      txt =
        `У «${subj.name}» в избе пахнет воском, а на полке — тетрадки с крестиками, словно из дела ` +
        `тридцать четвёртого года! Я такие в школе видел(а) один раз. Ордер на осмотр дадите?`;
      acc = `Занести в журнал (на ${subj.name})`;
      rej = 'Книги — не дело милиции';
      title = 'Донос о странных тетрадях и свечах';
    } else if (kind === 'sweet_taste') {
      txt =
        `У половины деревни во рту стоит приторный привкус горелого сахара, и люди грехотят на ` +
        `«${subj.name}» — мол, он(а) в муку что-то мешает! Совет шепчется, а мне спокойно нет.`;
      acc = `Взять на заметку (на ${subj.name})`;
      rej = 'Привкус — от болтушки, не паниковать';
      title = 'Паника из-за сладкого привкуса';
    } else if (kind === 'ash_hands') {
      txt =
        `Я утром у колодца спросил(а) время — а у «${subj.name}» рукава в печёной золе и ` +
        `под ногтями чёрно! Это не от самовара, я знаю золу. Примите заявление!`;
      acc = `Занести заявление (на ${subj.name})`;
      rej = 'Зола — от каменной печки, отмазать';
      title = 'Заявление о золе на рукавах';
    } else if (kind === 'night_baking') {
      txt =
        'Хозяйка с фермы в третьей десятом видела свет у старой мельницы и слышала гуденье, ' +
        'как будто печь топят! А на утро ни дыма, ни следа. Выставьте дозор на северную просеку!';
      acc = 'Выставить дозор (луч 2)';
      rej = 'Не раздувать панику';
      title = 'Сигнал о ночном гуденье у мельницы';
      targetRay = 2;
    } else {
      txt =
        `Склад пустеет, солярки в обрез, а «${subj.name}» таскает что-то ночами мимо конторы! ` +
        `Помогите выбить канистру — или разберитесь с этим дельцом сами.`;
      acc = 'Взять под расписку в работу';
      rej = 'Отказать — не дело милиции';
      title = 'Спор о совхозном имуществе';
    }

    incidents.push({
      incident_id: `inc2_d${state.day}_${vis.char_id}`,
      visitor_id: vis.char_id,
      subject_id: subj.char_id,
      kind,
      title,
      text: txt,
      accept_label: acc,
      reject_label: rej,
      resolved: false,
      target_ray: targetRay,
    });
  }

  state.daily_incidents = incidents;
  return incidents;
}
