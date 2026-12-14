// FamilyFlow : moteur de répartition des tâches ménagères (sans interface).
// Il décide QUI fait QUOI et QUEL JOUR, sans heure imposée.

// ---------- Dates (jours au format "AAAA-MM-JJ", lundi = 0) ----------

export const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseDay = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const today = () => parseDay(dayKey(new Date()));
export const weekdayIdx = (d) => (d.getDay() + 6) % 7;
export const startOfWeek = (d) => addDays(parseDay(dayKey(d)), -weekdayIdx(d));
export const daysBetween = (a, b) => Math.round((parseDay(dayKey(b)) - parseDay(dayKey(a))) / 86400000);
export const hm = (h, m = 0) => h * 60 + m;
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));

export const DAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
export const MONTHS = ['Janv', 'Févr', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc'];

// ---------- Données de départ ----------

export function seed() {
  const alex = { id: uid(), name: 'Alexandre', emoji: '🧔', color: '#6C5CE7', isAdult: true, relation: '', photo: null, relief: null };
  const flo = { id: uid(), name: 'Florence', emoji: '👩', color: '#FD79A8', isAdult: true, relation: 'Ta compagne', photo: null, relief: null };
  const rose = { id: uid(), name: 'Rose', emoji: '👶', color: '#FF9F68', isAdult: false, relation: '', photo: null, relief: null };
  const emma = { id: uid(), name: 'Emma', emoji: '🦋', color: '#00B894', isAdult: false, relation: '', photo: null, relief: null };

  // Pas d'horaires de travail : la répartition se fait sur la charge de tâches de chacun.
  const commitments = [];

  const c = (title, icon, duration, opts = {}) => ({
    id: uid(), title, icon, duration, effort: 1, freq: 'perWeek', times: 1, days: [],
    weekInterval: 2, weekOffset: 0, monthInterval: 1, monthOffset: 0, peakMonths: [],
    eligible: [], active: true, mode: 'auto', ownerId: null, afterId: null, samePerson: false, rooms: [],
    ...opts,
  });

  // Repas
  const menus = c('Planifier les menus', '📝', 20, { freq: 'days', days: [6], mode: 'fixed', ownerId: alex.id });
  const liste = c('Préparer la liste de courses', '🗒️', 15, { freq: 'days', days: [0], mode: 'fixed', ownerId: alex.id });
  const courses = c('Faire les courses', '🛒', 90, { effort: 2, freq: 'days', days: [1], mode: 'fixed', ownerId: alex.id });
  const rangerCourses = c('Ranger les courses', '🛍️', 20, { freq: 'sameAsAfter', afterId: courses.id, mode: 'fixed', ownerId: alex.id });
  const repas = c('Préparer les repas', '🍳', 45, { effort: 2, freq: 'daily', mode: 'fixed', ownerId: alex.id });
  const vaisselle = c('Faire la vaisselle', '🍽️', 15, { freq: 'daily' });
  const cuisine = c('Nettoyer la cuisine', '🧽', 15, { freq: 'daily' });
  const lancerLV = c('Lancer lave-vaisselle', '🫧', 5, { times: 2 });
  const viderLV = c('Vider lave-vaisselle', '🍴', 10, { times: 2 });
  // Linge
  const machines = c('Lancer les machines', '🧺', 10, { times: 3 });
  const blanc = c('Machine de Blanc', '⚪', 10, { freq: 'days', days: [6], active: false });
  const etendre = c('Étendre ou sécher le linge', '👕', 15, { freq: 'sameAsAfter', afterId: machines.id });
  const plier = c('Plier le linge', '👚', 20, { times: 2 });
  const rangerVet = c('Ranger les vêtements', '🗄️', 15, { freq: 'sameAsAfter', afterId: plier.id });
  const draps = c('Changer les draps', '🛏️', 30, { effort: 2, freq: 'everyNWeeks', days: [6] });
  // Ménage
  const robot = c('Préparation pour Aspirateur Robot', '🤖', 10, { times: 2 });
  const lancerRobot = { ...c("Lancer l'aspirateur robot", '▶️', 5, { freq: 'sameAsAfter', afterId: robot.id, samePerson: true }), id: 'lancer-robot' };
  const aspi = c('Aspirer et laver les sols', '🧽', 40, { effort: 2 });
  const sdb = c('Nettoyer la salle de bain du RDC', '🛁', 40, { effort: 3 });
  const wc = c('Nettoyer les toilettes du RDC', '🚽', 15, { effort: 2, times: 1 });
  const poussiere = c('Faire les poussières', '🪶', 45, { times: 1, rooms: ['Salon', 'Bureau', 'Chambres', 'Salle à manger'], roomOffset: 0 });
  const pieces = c('Ranger les pièces de vie', '🛋️', 15, { freq: 'daily' });
  const poubelles = c('Sortir les poubelles', '🗑️', 10, { freq: 'everyNWeeks', days: [1] });
  const jardin = c('Entretenir le jardin', '🌿', 60, { effort: 3, freq: 'monthly', days: [5], outdoor: true });
  const grandeCuisine = c('Nettoyage complet de la cuisine', '✨', 120, { effort: 3, freq: 'monthly', days: [6], monthInterval: 2 });
  // Extérieur
  const plantes = c('Arroser les plantes', '🪴', 10, { times: 2 });
  const tonte = c('Tondre la pelouse', '🌱', 60, { effort: 3, freq: 'monthly', days: [5], peakMonths: [4, 5, 6, 7, 8, 9], outdoor: true });
  const decheterie = c('Déchèterie', '♻️', 45, { effort: 2, freq: 'sameAsAfter', afterId: tonte.id, samePerson: true });
  const voitures = c('Nettoyer les voitures', '🚗', 60, { effort: 2, freq: 'monthly', days: [5], monthInterval: 2, monthOffset: 1, outdoor: true });

  const bains = bathChores(rose, emma);

  return {
    version: 2,
    extras: ['bains', 'aspi-laveur', 'douche-emma', 'ajouts-1', 'serviettes-2', 'serviettes-machine', 'blanc-unique', 'devoirs-emma', 'poussieres-4', 'chambres', 'equilibre-1', 'rdc-etage', 'wc-1', 'exterieur', 'chaudiere', 'linge-maison', 'vinted', 'linge-demande', 'rose-2j', 'soins-filles'],
    duesDone: false,
    members: [alex, flo, rose, emma],
    commitments,
    chores: [...yearlyChores(), ...linenChores(), ...upstairs([sdb, wc]), ...homework(flo.id, alex.id), ...bains, ...moreChores(robot.id, draps.id), menus, liste, courses, rangerCourses, repas, vaisselle, cuisine, lancerLV, viderLV,
      machines, blanc, etendre, plier, rangerVet, draps,
      robot, lancerRobot, aspi, sdb, wc, poussiere, pieces, poubelles, jardin, grandeCuisine,
      plantes, tonte, decheterie, voitures],
    planned: {},          // id -> tâche planifiée
    notes: {},            // id -> note ponctuelle
    deletedNotes: {},     // id -> true (pour la synchro)
    meals: {},            // "AAAA-MM-JJ|lunch" -> plat
    dishes: {},           // plat -> ingrédients
    periods: [],          // vacances et invités
    thanks: {},           // petits mercis
    doneLogs: {},         // choreId -> { date, memberId }
    rotationAnchor: dayKey(startOfWeek(new Date())),
    updatedAt: 0,
  };
}

// ---------- Rythmes ----------

export function dayIndexes(chore, parent, weekIndex, weekStart) {
  const chosen = [0, 1, 2, 3, 4, 5, 6].filter((i) => (chore.days || []).includes(i));
  switch (chore.freq) {
    case 'sameAsAfter':
      return parent ? dayIndexes(parent, null, weekIndex, weekStart) : [];
    case 'daily':
      return [0, 1, 2, 3, 4, 5, 6];
    case 'days':
      return chosen;
    case 'monthDay': {
      // chaque mois, à une date fixe (le 1er, le 15…)
      const out = [];
      for (let i = 0; i < 7; i++) if (addDays(weekStart, i).getDate() === (chore.monthDay || 1)) out.push(i);
      return out;
    }
    case 'onDemand':
      return [];
    case 'everyNDays': {
      // tous les N jours, à partir d'une date de départ
      const n = Math.max(1, chore.dayInterval || 2);
      const anchor = parseDay(chore.dayAnchor || dayKey(weekStart));
      const out = [];
      for (let i = 0; i < 7; i++) {
        const gap = Math.round((addDays(weekStart, i) - anchor) / 864e5);
        if (((gap % n) + n) % n === 0) out.push(i);
      }
      return out;
    }
    case 'yearly': {
      // une fois par an, à date fixe (« MM-JJ »)
      const out = [];
      for (let i = 0; i < 7; i++) { const d = addDays(weekStart, i); if (dayKey(d).slice(5) === (chore.yearDate || '09-01')) out.push(i); }
      return out;
    }
    case 'everyNWeeks': {
      const n = Math.max(1, chore.weekInterval || 2);
      const pos = (((weekIndex - (chore.weekOffset || 0)) % n) + n) % n;
      return pos === 0 ? chosen : [];
    }
    case 'monthly': {
      // le 1er jour choisi du mois, tous les N mois ; en mois renforcé, le 1er et le 3e
      const n = Math.max(1, chore.monthInterval || 1);
      return chosen.filter((i) => {
        const d = addDays(weekStart, i);
        const month = d.getMonth() + 1;
        const weekOfMonth = Math.floor((d.getDate() - 1) / 7);
        const wk = Math.min(3, chore.monthWeek || 0); // 1er, 2e, 3e ou 4e jour choisi du mois
        if ((chore.peakMonths || []).includes(month)) return weekOfMonth === wk || weekOfMonth === (wk + 2) % 4;
        const monthNumber = d.getFullYear() * 12 + month - 1;
        return weekOfMonth === wk && (((monthNumber - (chore.monthOffset || 0)) % n) + n) % n === 0;
      });
    }
    default: { // perWeek
      const n = Math.max(1, Math.min(7, chore.times || 1));
      let offset = 0;
      for (const ch of chore.title) offset += ch.codePointAt(0);
      offset %= 7;
      return [...Array(n).keys()].map((k) => (Math.floor((k * 7) / n) + offset) % 7);
    }
  }
}

/** Intervalle attendu entre deux passages, en jours (pour le suivi). */
export function expectedInterval(chore, parent) {
  const count = Math.max((chore.days || []).length, 1);
  switch (chore.freq) {
    case 'daily': return 1;
    case 'days': return 7 / count;
    case 'everyNWeeks': return (7 * Math.max(chore.weekInterval || 2, 1)) / count;
    case 'monthly':
      if ((chore.peakMonths || []).includes(new Date().getMonth() + 1)) return 15 / count;
      return (30 * Math.max(chore.monthInterval || 1, 1)) / count;
    case 'yearly': return 365;
    case 'monthDay': return 30;
    case 'everyNDays': return Math.max(1, chore.dayInterval || 2);
    case 'onDemand': return 9999;
    case 'sameAsAfter': return parent ? expectedInterval(parent, null) : 7;
    default: return 7 / Math.max(chore.times || 1, 1);
  }
}

export function frequencyText(chore) {
  const days = (chore.days || []).slice().sort().map((i) => DAYS[i]).join(', ');
  switch (chore.freq) {
    case 'daily': return 'Chaque jour';
    case 'days': return days || 'Aucun jour';
    case 'everyNWeeks': return `${chore.weekInterval === 2 ? 'Tous les 15 jours' : `Toutes les ${chore.weekInterval} semaines`} (${days})`;
    case 'monthly':
      const nth = ['1er', '2e', '3e', '4e'][Math.min(3, chore.monthWeek || 0)];
      return `${chore.monthInterval > 1 ? `Tous les ${chore.monthInterval} mois, le ${nth} ` : `Le ${nth} `}${days}${chore.monthInterval > 1 ? '' : ' du mois'}${(chore.peakMonths || []).length ? ', 2 fois en saison' : ''}`;
    case 'monthDay': return `Chaque mois, le ${(chore.monthDay || 1) === 1 ? '1er' : chore.monthDay}`;
    case 'onDemand': return 'À la demande';
    case 'everyNDays': return (chore.dayInterval || 2) === 2 ? 'Tous les 2 jours' : `Tous les ${chore.dayInterval} jours`;
    case 'yearly': {
      const [mm, dd] = (chore.yearDate || '09-01').split('-').map(Number);
      return `Chaque année, le ${dd === 1 ? '1er' : dd} ${MONTHS_LONG[mm - 1]}`;
    }
    case 'sameAsAfter': return 'Après une autre tâche';
    default: return `${chore.times}× par semaine`;
  }
}

// ---------- Rotation, obligations, semaine chargée ----------

export function weekIndex(state, date) {
  return Math.round(daysBetween(startOfWeek(parseDay(state.rotationAnchor)), startOfWeek(date)) / 7);
}

export function rotationWeek(state, date) {
  return (((weekIndex(state, date) % 3) + 3) % 3) + 1;
}

function commitmentApplies(c, date, rw) {
  if (c.oneOffStart) {
    const k = dayKey(date);
    return k >= c.oneOffStart && k <= (c.oneOffEnd || c.oneOffStart);
  }
  return c.weekdays.includes(weekdayIdx(date)) && (!c.rotationWeeks.length || c.rotationWeeks.includes(rw));
}

/** Obligations du jour. Une personne en vacances est libérée de son travail. */
export function activeCommitments(state, date) {
  const rw = rotationWeek(state, date);
  const todays = state.commitments.filter((c) => commitmentApplies(c, date, rw));
  const onHoliday = new Set(todays.filter((c) => c.kind === 'holiday').flatMap((c) => c.memberIds));
  return todays.flatMap((c) => {
    if (c.kind === 'holiday' || c.oneOffStart) return [c];
    const remaining = c.memberIds.filter((m) => !onHoliday.has(m));
    return remaining.length ? [{ ...c, memberIds: remaining }] : [];
  });
}

export function reliefLevel(member, date) {
  if (!member || !member.relief) return null;
  return dayKey(date) <= member.relief.until ? member.relief.level : null;
}

// ---------- Moteur de répartition ----------

const DAY_START = hm(7);
const DAY_END = hm(22);

/** Qui a fait quoi ces 4 dernières semaines (par tâche), et qui l'a fait en dernier. */
export function history(state, weekStart) {
  const from = dayKey(addDays(weekStart, -28));
  const to = dayKey(weekStart);
  const counts = {};
  const last = {};   // choreId -> { date, memberId }
  const note = (choreId, date, members) => {
    for (const m of members) {
      counts[choreId] ??= {};
      counts[choreId][m] = (counts[choreId][m] || 0) + 1;
    }
    if (members.length === 1 && (!last[choreId] || last[choreId].date < date)) last[choreId] = { date, memberId: members[0] };
  };
  for (const t of Object.values(state.planned)) {
    if (!t.done || t.moved || t.date < from || t.date >= to) continue;
    note(t.choreId, t.date, t.doneBy ? [t.doneBy] : t.memberId ? [t.memberId] : t.sharedIds || []);
  }
  // "Dernière fois" indiquée à la main
  for (const [choreId, log] of Object.entries(state.doneLogs || {})) {
    const d = (log.date || '').slice(0, 10);
    if (d >= from && d < to && log.memberId) note(choreId, d, [log.memberId]);
  }
  return { counts, last };
}

export function plan(state, weekStart) {
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(weekStart, i));
  const members = state.members;
  const adults = members.filter((m) => m.isAdult).map((m) => m.id);
  const byId = Object.fromEntries(members.map((m) => [m.id, m]));
  const wi = weekIndex(state, weekStart);
  const hist = history(state, weekStart);
  const relief = (m, i) => reliefLevel(byId[m], days[i]);

  // 1. Temps libre par personne et par jour
  const busy = {};
  days.forEach((day, i) => {
    for (const c of activeCommitments(state, day)) {
      if (c.kind === 'holiday') continue;
      const s = Math.max(c.start, DAY_START);
      const e = Math.min(c.end, DAY_END);
      if (e <= s) continue;
      for (const m of c.memberIds) {
        busy[m] ??= [0, 0, 0, 0, 0, 0, 0];
        busy[m][i] += e - s;
      }
    }
  });
  const free = {};
  for (const m of members) {
    free[m.id] = days.map((_, i) => {
      let f = Math.max(0, DAY_END - DAY_START - (busy[m.id]?.[i] || 0));
      const r = relief(m.id, i);
      if (r === 'pause') f = 0;
      if (r === 'light') f = Math.floor(f / 2);
      return f;
    });
  }

  // 2. Occurrences de la semaine
  const choreById = Object.fromEntries(state.chores.map((c) => [c.id, c]));
  const depth = (c, seen = new Set()) => {
    const p = c.afterId && choreById[c.afterId];
    if (!p || seen.has(p.id)) return 0;
    seen.add(c.id);
    return 1 + depth(p, seen);
  };
  const occ = [];
  for (const chore of state.chores) {
    if (!chore.active) continue;
    // remonte la chaîne « dans la foulée » jusqu'à la tâche qui a son propre rythme
    let parent = chore.afterId ? choreById[chore.afterId] : null;
    for (let k = 0; parent && parent.freq === 'sameAsAfter' && k < 5; k++) parent = choreById[parent.afterId] || null;
    if (parent && !parent.active) parent = null;
    const list = dayIndexes(chore, parent, wi, weekStart);
    list.forEach((i, j) => {
      if (!keptDuringPeriod(state, parent || chore, chore, days[i])) return;
      let title = chore.title;
      if (chore.rooms && chore.rooms.length) {
        const n = chore.rooms.length;
        title += ` · ${chore.rooms[((((wi - (chore.roomOffset || 0)) * list.length + j) % n) + n) % n]}`;
      }
      occ.push({
        title, icon: chore.icon, choreId: chore.id, depth: depth(chore), dayIndex: i, duration: chore.duration,
        eligible: chore.eligible || [], effort: chore.effort || 1, mode: chore.mode, ownerId: chore.ownerId,
        parentId: chore.afterId, followParent: !!(chore.samePerson && chore.afterId),
      });
    });
  }
  // une tâche suivie « dans la foulée » par la même personne compte avec sa suite
  const kids = {};
  for (const c of state.chores) if (c.active && c.samePerson && c.afterId) (kids[c.afterId] ??= []).push(c.id);
  const chain = (id, k = 0) => 1 + (k > 5 ? 0 : (kids[id] || []).reduce((n, x) => n + chain(x, k + 1), 0));
  // d'abord les tâches qui ont déjà une personne, puis les tâches auto pour équilibrer
  const modeRank = { fixed: 0, preferred: 1, together: 2, auto: 3 };
  occ.sort((a, b) => a.depth - b.depth || (modeRank[a.mode] ?? 3) - (modeRank[b.mode] ?? 3) || a.dayIndex - b.dayIndex || chain(b.choreId) - chain(a.choreId) || b.effort - a.effort);

  // 3. Attribution
  const load = {};
  for (const [m, arr] of Object.entries(busy)) load[m] = Math.floor(arr.reduce((x, y) => x + y, 0) / 6);
  const same = {};
  const assigned = {};
  const result = [];

  // Équilibre au nombre de tâches : par jour d'abord, puis sur la semaine
  const dayCnt = {};
  const weekCnt = {};
  const cntDay = (m, d) => dayCnt[m]?.[d] || 0;
  const score = (m, o) => {
    const past = hist.counts[o.choreId]?.[m] || 0;
    const week = same[o.choreId]?.[m] || 0;
    const reliefPenalty = relief(m, o.dayIndex) === 'light' ? 300 : 0;
    return cntDay(m, o.dayIndex) * 100 + (weekCnt[m] || 0) * 15 + week * 30 + past * 3 + reliefPenalty;
  };
  const hasRoom = (m, o) => relief(m, o.dayIndex) !== 'pause';
  const bestAmong = (cands, o) => {
    let best = null;
    for (const m of cands) {
      if (!hasRoom(m, o)) continue;
      if (best === null || score(m, o) < score(best, o)) best = m;
    }
    return best;
  };
  const take = (m, o, n = chain(o.choreId)) => {
    (dayCnt[m] ??= [0, 0, 0, 0, 0, 0, 0])[o.dayIndex] += n;
    weekCnt[m] = (weekCnt[m] || 0) + n;
  };

  for (const o of occ) {
    const date = dayKey(days[o.dayIndex]);
    const id = `${o.choreId}|${date}|${o.title}`;
    const base = { id, choreId: o.choreId, title: o.title, icon: o.icon, date, duration: o.duration,
      memberId: null, sharedIds: [], done: false, doneAt: null, doneBy: null, manual: false, conflict: false };
    const pool = o.eligible.length ? o.eligible : adults;

    // "Dans la foulée" : même personne que la tâche d'avant
    const prev = o.followParent && assigned[o.parentId]?.[o.dayIndex];
    if (prev && relief(prev, o.dayIndex) !== 'pause') {
      (assigned[o.choreId] ??= {})[o.dayIndex] = prev;
      result.push({ ...base, memberId: prev });
      continue;
    }

    let chosen = null;
    let conflict = false;
    if (o.mode === 'together') {
      // À deux : l'un, l'autre ou ensemble, sans alternance
      const present = pool.filter((m) => relief(m, o.dayIndex) !== 'pause');
      present.forEach((m) => take(m, o));
      result.push({ ...base, memberId: present.length === 1 ? present[0] : null, sharedIds: present.length > 1 ? present : [] });
      continue;
    } else if (o.mode === 'fixed') {
      if (o.ownerId && relief(o.ownerId, o.dayIndex) === 'pause') {
        chosen = bestAmong(pool.filter((m) => m !== o.ownerId), o) ?? bestAmong(adults.filter((m) => m !== o.ownerId), o);
      } else {
        chosen = o.ownerId || bestAmong(pool, o);
      }
    } else if (o.mode === 'preferred') {
      const others = pool.filter((m) => m !== o.ownerId && hasRoom(m, o));
      const tooMuch = others.length && others.every((m) => cntDay(o.ownerId, o.dayIndex) - cntDay(m, o.dayIndex) >= 3);
      if (o.ownerId && hasRoom(o.ownerId, o) && !tooMuch) chosen = o.ownerId;
      else {
        const ownerOk = o.ownerId && relief(o.ownerId, o.dayIndex) !== 'pause';
        chosen = bestAmong(pool.filter((m) => m !== o.ownerId), o) ?? (ownerOk ? o.ownerId : null);
      }
    } else {
      chosen = bestAmong(pool, o);
    }

    if (chosen) {
      take(chosen, o);
      (assigned[o.choreId] ??= {})[o.dayIndex] = chosen;
      (same[o.choreId] ??= {})[chosen] = (same[o.choreId]?.[chosen] || 0) + 1;
    }
    result.push({ ...base, memberId: chosen, conflict });
  }
  return result;
}

// ---------- Opérations sur l'état ----------

export function tasksOn(state, key) {
  return Object.values(state.planned).filter((t) => t.date === key && !t.moved && !t.skipped)
    .sort((a, b) => (a.done - b.done) || (!!b.urgent - !!a.urgent) || a.title.localeCompare(b.title, 'fr'));
}

export function tasksInWeek(state, weekStart) {
  const from = dayKey(weekStart);
  const to = dayKey(addDays(weekStart, 7));
  return Object.values(state.planned).filter((t) => t.date >= from && t.date < to && !t.moved && !t.skipped);
}

/** Déplace une tâche à un autre jour. L'original reste en "trace" pour ne pas être recréé. */
export function moveTask(state, id, newDate) {
  const t = state.planned[id];
  if (!t || t.date === newDate) return null;
  const copy = { ...t, id: `${id}>${newDate}`, date: newDate, manual: true, moved: false, done: false, doneAt: null, doneBy: null };
  t.moved = true;
  t.manual = true;
  state.planned[copy.id] = copy;
  return copy;
}

/** Change la pièce d'une tâche ("Faire les poussières · Bureau"). */
export function setRoom(state, id, room) {
  const t = state.planned[id];
  if (!t) return;
  const base = t.title.split(' · ')[0];
  t.title = room ? `${base} · ${room}` : base;
  t.manual = true;
}

export const belongs = (t, m) => !!m && (t.memberId === m || (t.sharedIds || []).includes(m));
export const isUnassigned = (t) => !t.memberId && !(t.sharedIds || []).length;

/** Recalcule une semaine en gardant ce qui est coché ou réattribué à la main. */
export function replan(state, weekStart) {
  const from = dayKey(weekStart);
  const to = dayKey(addDays(weekStart, 7));
  const byId = Object.fromEntries(state.members.map((m) => [m.id, m]));
  const kept = {};
  for (const t of Object.values(state.planned)) {
    if (t.date < from || t.date >= to) continue;
    if (!(t.done || t.manual)) continue;
    if (!t.done && t.memberId && reliefLevel(byId[t.memberId], parseDay(t.date)) === 'pause') continue;
    kept[t.id] = t;
  }
  for (const id of Object.keys(state.planned)) {
    const t = state.planned[id];
    if (t.date >= from && t.date < to) delete state.planned[id];
  }
  for (const t of plan(state, weekStart)) state.planned[t.id] = kept[t.id] || t;
  for (const t of Object.values(kept)) state.planned[t.id] = t;
  applyDoneLogs(state, weekStart);
  // 8 semaines d'historique maximum
  const limit = dayKey(addDays(weekStart, -56));
  for (const id of Object.keys(state.planned)) if (state.planned[id].date < limit) delete state.planned[id];
}

export function planIfNeeded(state, weekStart) {
  const from = dayKey(weekStart);
  const to = dayKey(addDays(weekStart, 7));
  if (Object.values(state.planned).some((t) => t.date >= from && t.date < to && !t.urgent && !t.planned && !t.periodId && !String(t.id).includes('>'))) return false;
  replan(state, weekStart);
  return true;
}

// ---------- Suivi : depuis combien de temps ----------

export function tracking(state) {
  const now = today();
  const choreById = Object.fromEntries(state.chores.map((c) => [c.id, c]));
  return state.chores.filter((c) => c.active).map((chore) => {
    let last = null;
    for (const t of Object.values(state.planned)) {
      if (!t.done || t.choreId !== chore.id) continue;
      const when = t.doneAt ? new Date(t.doneAt) : parseDay(t.date);
      if (!last || when > last.date) last = { date: when, memberId: t.doneBy || t.memberId };
    }
    const log = state.doneLogs[chore.id];
    if (log && (!last || new Date(log.date) > last.date)) last = { date: new Date(log.date), memberId: log.memberId };
    const interval = expectedInterval(chore, chore.afterId ? choreById[chore.afterId] : null);
    const daysSince = last ? daysBetween(last.date, now) : null;
    let level = 3;
    if (daysSince !== null) {
      const ratio = daysSince / Math.max(interval, 1);
      level = ratio <= 1 ? 0 : ratio <= 1.5 ? 1 : 2;
    }
    return { chore, last, daysSince, interval, level };
  }).sort((a, b) => (b.level - a.level) || ((b.daysSince ?? 999) - (a.daysSince ?? 999)));
}

// ---------- Bilan ----------

export function stats(state, weekStart) {
  const tasks = tasksInWeek(state, weekStart);
  return state.members.map((m) => {
    const mine = tasks.filter((t) => belongs(t, m.id));
    const done = mine.filter((t) => t.done);
    return {
      member: m,
      minutes: mine.reduce((s, t) => s + t.duration, 0),
      doneMinutes: done.reduce((s, t) => s + t.duration, 0),
      count: mine.length,
      doneCount: done.length,
    };
  });
}

// ---------- Fusion des données des deux iPhone ----------

/** Garde la version la plus récente sans perdre ce que l'autre a coché ou noté. */
export function merge(local, remote) {
  const remoteNewer = (remote.updatedAt || 0) > (local.updatedAt || 0);
  const base = structuredClone(remoteNewer ? remote : local);
  const other = remoteNewer ? local : remote;

  for (const t of Object.values(other.planned || {})) {
    const mine = base.planned[t.id];
    if (t.done && (!mine || !mine.done)) base.planned[t.id] = t;
  }
  base.deletedNotes = { ...(local.deletedNotes || {}), ...(remote.deletedNotes || {}) };
  for (const n of Object.values(other.notes || {})) {
    const mine = base.notes[n.id];
    if (!mine || (n.done && !mine.done)) base.notes[n.id] = n;
  }
  for (const id of Object.keys(base.deletedNotes)) delete base.notes[id];
  for (const [k, v] of Object.entries(other.meals || {})) if (!(k in base.meals)) base.meals[k] = v;
  // Menus et ingrédients : pour chaque case, la saisie la plus récente gagne, sur n'importe quel appareil
  mergeStamped(base, other, 'meals', 'mealStamp');
  mergeStamped(base, other, 'dishes', 'dishStamp');
  for (const [k, log] of Object.entries(other.doneLogs || {})) {
    if (!base.doneLogs[k] || base.doneLogs[k].date < log.date) base.doneLogs[k] = log;
  }
  // Préférences "à la Tinder" : on garde les choix de chacun, des deux côtés
  // Un nouveau tour de vote (« Refaire le choix ») remplace l'ancien sur tous les appareils
  const rb = base.voteRound || 0;
  const ro = other.voteRound || 0;
  if (ro > rb) {
    base.voteRound = ro;
    base.prefs = structuredClone(other.prefs || {});
    base.prefsDone = { ...(other.prefsDone || {}) };
    base.prefsApplied = !!other.prefsApplied;
  } else if (ro === rb) {
    base.prefs = { ...(other.prefs || {}), ...(base.prefs || {}) };
    for (const [m, votes] of Object.entries(other.prefs || {})) base.prefs[m] = { ...votes, ...(base.prefs[m] || {}) };
    base.prefsDone = { ...(other.prefsDone || {}), ...(base.prefsDone || {}) };
    base.prefsApplied = !!(base.prefsApplied || other.prefsApplied);
  }
  base.duesDone = !!(base.duesDone || other.duesDone);
  const pids = new Set((base.periods || []).map((p) => p.id));
  base.periodsGone = [...new Set([...(base.periodsGone || []), ...(other.periodsGone || [])])];
  base.periods = [...(base.periods || []), ...(other.periods || []).filter((p) => !pids.has(p.id))].filter((p) => !base.periodsGone.includes(p.id));
  for (const [k, v] of Object.entries(other.dishes || {})) if (!(k in (base.dishes ??= {})) && !(base.dishStamp || {})[k]) base.dishes[k] = v;
  base.thanks = { ...(other.thanks || {}), ...(base.thanks || {}) };
  base.missionLog = { ...(other.missionLog || {}), ...(base.missionLog || {}) };
  for (const k of base.missionUndone || []) delete base.missionLog[k];
  base.missions ??= other.missions;
  base.reward ??= other.reward;
  // abonnements aux notifications : union par appareil, sauf ceux désactivés
  const gone = new Set([...(base.pushGone || []), ...(other.pushGone || [])]);
  base.pushGone = [...gone];
  const push = {};
  for (const src of [other.push || {}, base.push || {}]) {
    for (const [mid, list] of Object.entries(src)) {
      const byEnd = new Map((push[mid] || []).map((x) => [x.endpoint, x]));
      for (const x of list) if (!gone.has(x.endpoint)) byEnd.set(x.endpoint, x);
      push[mid] = [...byEnd.values()];
    }
  }
  base.push = push;
  base.pushPrefs = { ...(other.pushPrefs || {}), ...(base.pushPrefs || {}) };
  base.weatherPlace ??= other.weatherPlace;
  for (const [k, v] of Object.entries(other.thanks || {})) if (v.seen && base.thanks[k]) base.thanks[k].seen = true;
  base.updatedAt = Math.max(local.updatedAt || 0, remote.updatedAt || 0);
  return base;
}

// ---------- Choix des préférences (une seule fois) ----------

/** Tâches proposées au vote : celles des adultes. */
export function votableChores(state) {
  const adults = new Set(state.members.filter((m) => m.isAdult).map((m) => m.id));
  // tâches déjà réparties à la main (devoirs d'Emma) : hors vote
  const kept = (c) => c.noVote || String(c.id).startsWith('devoirs-emma');
  return state.chores.filter((c) => c.active && !kept(c) && (!c.eligible?.length || c.eligible.some((id) => adults.has(id))));
}

/**
 * Combine les votes des deux adultes et règle chaque tâche :
 * - même personne choisie par les deux : responsable fixe ;
 * - "les deux" choisi par les deux : à faire ensemble ;
 * - tout désaccord (chacun désigne l'autre, chacun se désigne, ou une personne contre "les deux") :
 *   à faire ensemble.
 */
export function applyPreferences(state) {
  const [a, b] = state.members.filter((m) => m.isAdult);
  if (!a || !b) return null;
  const va = state.prefs?.[a.id] || {};
  const vb = state.prefs?.[b.id] || {};
  const summary = { fixed: [], together: [], disagree: [], preferred: [] };
  for (const c of votableChores(state)) {
    const x = va[c.id];
    const y = vb[c.id];
    if (!x && !y) continue;
    if (x && y && x === y) {
      if (x === 'both') { c.mode = 'together'; c.ownerId = null; summary.together.push(c); }
      else { c.mode = 'fixed'; c.ownerId = x; summary.fixed.push(c); }
    } else if (x && y) {
      c.mode = 'together'; c.ownerId = null; summary.disagree.push(c);
    } else {
      const only = x || y;
      if (only === 'both') { c.mode = 'together'; c.ownerId = null; summary.together.push(c); }
      else { c.mode = 'preferred'; c.ownerId = only; summary.preferred.push(c); }
    }
  }
  state.prefsApplied = true;
  return summary;
}


// ---------- "Dernière fois" ----------

/** Coche les tâches de la semaine déjà faites d'après la "dernière fois" indiquée. */
export function applyDoneLogs(state, weekStart) {
  const from = dayKey(weekStart);
  const to = dayKey(addDays(weekStart, 7));
  const choreById = Object.fromEntries(state.chores.map((c) => [c.id, c]));
  for (const [choreId, log] of Object.entries(state.doneLogs || {})) {
    const d = (log.date || '').slice(0, 10);
    if (d < from || d >= to) continue;
    const chore = choreById[choreId];
    // rythmes longs : la passe de la semaine compte comme faite ; sinon, seulement le même jour
    const wholeWeek = chore && ['everyNWeeks', 'monthly'].includes(chore.freq);
    for (const t of Object.values(state.planned)) {
      if (t.choreId !== choreId || t.moved || t.done || t.date < from || t.date >= to) continue;
      if (!wholeWeek && t.date !== d) continue;
      if (t.date > d && !wholeWeek) continue;
      t.done = true;
      t.doneAt = log.date;
      t.doneBy = log.memberId || null;
      if (log.memberId) { t.memberId = log.memberId; t.sharedIds = []; }
    }
  }
}

/**
 * Enregistre la dernière fois qu'une tâche a été faite.
 * Pour les rythmes "toutes les N semaines" et "tous les N mois", le calendrier repart de cette date.
 */
export function recordLastDone(state, choreId, dateKeyStr, memberId) {
  const chore = state.chores.find((c) => c.id === choreId);
  state.doneLogs ??= {};
  state.doneLogs[choreId] = { date: `${dateKeyStr}T12:00:00`, memberId: memberId || null };
  if (!chore) return;
  const date = parseDay(dateKeyStr);
  if (chore.freq === 'everyNWeeks') {
    const n = Math.max(1, chore.weekInterval || 2);
    chore.weekOffset = ((weekIndex(state, date) % n) + n) % n;
  }
  if (chore.freq === 'everyNDays') chore.dayAnchor = dateKeyStr;
  if (chore.freq === 'monthly' && (chore.monthInterval || 1) > 1) {
    const n = chore.monthInterval;
    const monthNumber = date.getFullYear() * 12 + date.getMonth();
    chore.monthOffset = ((monthNumber % n) + n) % n;
  }
}

// ---------- Bains des filles ----------

function bathChores(rose, emma) {
  const base = { effort: 1, freq: 'days', times: 1, weekInterval: 2, weekOffset: 0, monthInterval: 1, monthOffset: 0,
    peakMonths: [], eligible: [], active: true, mode: 'together', ownerId: null, afterId: null, samePerson: false, rooms: [] };
  const list = [];
  // Rose : tous les 2 ou 3 jours (mardi, jeudi, dimanche)
  if (rose) list.push({ ...base, id: 'bain-rose', title: 'Bain de Rose', icon: '🛁', duration: 20, freq: 'everyNDays', dayInterval: 2, dayAnchor: '2026-12-11', days: [] });
  // Emma : lundi, mercredi, vendredi
  if (emma) list.push({ ...base, id: 'bain-emma', title: "Douche d'Emma", icon: '🚿', duration: 20, days: [0, 2, 4] });
  return list;
}

/** Ajoute une seule fois les bains aux foyers existants. Renvoie true si l'état a changé. */
export function addBaths(state) {
  state.extras ??= [];
  if (state.extras.includes('bains')) return false;
  const kid = (n) => state.members.find((m) => m.name === n);
  const have = new Set(state.chores.map((c) => c.id));
  for (const c of bathChores(kid('Rose'), kid('Emma'))) if (!have.has(c.id)) state.chores.push(c);
  state.extras.push('bains');
  return true;
}

/** Aspirateur laveur : aspirateur + serpillière en une tâche, et lancement du robot. */
export function addVacuumWasher(state) {
  state.extras ??= [];
  if (state.extras.includes('aspi-laveur')) return false;
  const byTitle = (t) => state.chores.find((c) => c.title === t);
  const aspi = byTitle("Passer l'aspirateur");
  if (aspi) { aspi.title = 'Aspirer et laver les sols'; aspi.icon = '🧽'; aspi.duration = Math.max(aspi.duration, 40); }
  const sols = byTitle('Laver les sols');
  if (sols) sols.active = false;
  const robot = state.chores.find((c) => /robot/i.test(c.title) && c.id !== 'lancer-robot');
  if (robot && !state.chores.some((c) => c.id === 'lancer-robot')) {
    state.chores.push({ id: 'lancer-robot', title: "Lancer l'aspirateur robot", icon: '▶️', duration: 5, effort: 1,
      freq: 'sameAsAfter', times: 1, days: [], weekInterval: 2, weekOffset: 0, monthInterval: 1, monthOffset: 0,
      peakMonths: [], eligible: [], active: true, mode: 'auto', ownerId: null, afterId: robot.id, samePerson: true, rooms: [] });
  }
  state.extras.push('aspi-laveur');
  return true;
}

/** Emma passe du bain à la douche. */
export function emmaShower(state) {
  state.extras ??= [];
  if (state.extras.includes('douche-emma')) return false;
  const c = state.chores.find((x) => x.id === 'bain-emma');
  if (c && c.title === "Bain d'Emma") { c.title = "Douche d'Emma"; c.icon = '🚿'; }
  for (const t of Object.values(state.planned || {})) if (t.choreId === 'bain-emma' && !t.done) { t.title = "Douche d'Emma"; t.icon = '🚿'; }
  state.extras.push('douche-emma');
  return true;
}

// ---------- Ajouts de décembre ----------

function moreChores(robotId = null, drapsId = null) {
  const base = { effort: 1, freq: 'perWeek', times: 1, days: [], weekInterval: 2, weekOffset: 0, monthInterval: 1, monthOffset: 0,
    peakMonths: [], eligible: [], active: true, mode: 'auto', ownerId: null, afterId: null, samePerson: false, rooms: [] };
  return [
    // la veille des jours de nounou (lundi, mardi, jeudi, vendredi)
    { ...base, id: 'sac-nounou', title: 'Préparer le sac de la nounou', icon: '🎒', duration: 10, freq: 'days', days: [6, 0, 2, 3], mode: 'together' },
    { ...base, id: 'frigo', title: 'Nettoyer le frigo', icon: '🧊', duration: 20, effort: 2, freq: 'monthly', days: [6] },
    { ...base, id: 'four', title: 'Nettoyer le micro-ondes et le four', icon: '🔥', duration: 30, effort: 2, freq: 'monthly', days: [5], monthInterval: 1 },
    { ...base, id: 'vider-robot', title: "Vider l'aspirateur robot", icon: '🫗', duration: 5, freq: 'sameAsAfter', afterId: robotId, samePerson: true },
    { ...base, id: 'serviettes', title: 'Changer les serviettes', icon: '🧺', duration: 10, freq: 'everyNWeeks', weekInterval: 2, days: [5] },
    ...towelLaundry(base, drapsId),
  ];
}

export function addMoreChores(state) {
  state.extras ??= [];
  if (state.extras.includes('ajouts-1')) return false;
  const have = new Set(state.chores.map((c) => c.id));
  const robot = state.chores.find((c) => /robot/i.test(c.title) && c.freq !== 'sameAsAfter');
  const drapsC = state.chores.find((c) => c.title === 'Changer les draps');
  for (const c of moreChores(robot?.id, drapsC?.id)) if (!have.has(c.id)) state.chores.push(c);
  state.extras.push('ajouts-1');
  return true;
}

/** Serviettes : toutes les 2 semaines, le samedi. */
export function towelsEvery2(state) {
  state.extras ??= [];
  if (state.extras.includes('serviettes-2')) return false;
  const c = state.chores.find((x) => x.id === 'serviettes');
  if (c) Object.assign(c, { freq: 'everyNWeeks', weekInterval: 2, days: [5] });
  state.extras.push('serviettes-2');
  return true;
}

/** Après les serviettes : machine de blanc puis sèche-linge, par la même personne. */
function towelLaundry(base, drapsId = null) {
  const draps = drapsId ? [
    { ...base, id: 'draps-blanc', title: 'Machine de blanc (draps)', icon: '⚪', duration: 10, freq: 'sameAsAfter', afterId: drapsId, samePerson: true },
    { ...base, id: 'draps-seche', title: 'Sèche-linge (draps)', icon: '♨️', duration: 10, freq: 'sameAsAfter', afterId: 'draps-blanc', samePerson: true },
  ] : [];
  return [...draps,
    { ...base, id: 'serviettes-blanc', title: 'Machine de blanc (serviettes)', icon: '⚪', duration: 10, freq: 'sameAsAfter', afterId: 'serviettes', samePerson: true },
    { ...base, id: 'serviettes-seche', title: 'Sèche-linge (serviettes)', icon: '♨️', duration: 10, freq: 'sameAsAfter', afterId: 'serviettes-blanc', samePerson: true },
  ];
}

export function addTowelLaundry(state) {
  state.extras ??= [];
  if (state.extras.includes('serviettes-machine')) return false;
  const have = new Set(state.chores.map((c) => c.id));
  const base = { effort: 1, times: 1, days: [], weekInterval: 2, weekOffset: 0, monthInterval: 1, monthOffset: 0,
    peakMonths: [], eligible: [], active: true, mode: 'auto', ownerId: null, rooms: [] };
  const draps = state.chores.find((c) => c.title === 'Changer les draps');
  for (const c of towelLaundry(base, draps?.id)) if (!have.has(c.id)) state.chores.push(c);
  state.extras.push('serviettes-machine');
  return true;
}

/** La machine de blanc se fait avec les draps et les serviettes : plus de machine hebdo à part. */
export function blancWithLinen(state) {
  state.extras ??= [];
  if (state.extras.includes('blanc-unique')) return false;
  const c = state.chores.find((x) => x.title === 'Machine de Blanc' && x.freq !== 'sameAsAfter');
  if (c) c.active = false;
  state.extras.push('blanc-unique');
  return true;
}

// ---------- Devoirs d'Emma ----------

function homework(floId, alexId) {
  const base = { icon: '📚', duration: 20, effort: 1, freq: 'days', times: 1, weekInterval: 2, weekOffset: 0, monthInterval: 1,
    monthOffset: 0, peakMonths: [], eligible: [], active: true, mode: 'fixed', noVote: true, afterId: null, samePerson: false, rooms: [] };
  const list = [];
  // lundi, mardi, jeudi : Florence
  if (floId) list.push({ ...base, id: 'devoirs-emma-flo', title: "Devoirs d'Emma", days: [0, 1, 3], ownerId: floId });
  // mercredi, dimanche : Alexandre
  if (alexId) list.push({ ...base, id: 'devoirs-emma-alex', title: "Devoirs d'Emma", days: [2, 6], ownerId: alexId });
  return list;
}

export function addHomework(state) {
  state.extras ??= [];
  if (state.extras.includes('devoirs-emma')) return false;
  const who = (n) => state.members.find((m) => m.name === n)?.id;
  const have = new Set(state.chores.map((c) => c.id));
  for (const c of homework(who('Florence'), who('Alexandre'))) if (!have.has(c.id)) state.chores.push(c);
  state.extras.push('devoirs-emma');
  return true;
}

/** Poussières : une pièce par semaine, Salon → Bureau → Chambres → Salle à manger, à partir du lundi 7 décembre 2026. */
export function dustRotation(state) {
  state.extras ??= [];
  if (state.extras.includes('poussieres-4')) return false;
  const c = state.chores.find((x) => x.title === 'Faire les poussières');
  if (c) Object.assign(c, { freq: 'perWeek', times: 1, duration: 45, rooms: ['Salon', 'Bureau', 'Chambres', 'Salle à manger'],
    roomOffset: weekIndex(state, new Date(2026, 11, 7)) });
  state.extras.push('poussieres-4');
  return true;
}

export function roomsPlural(state) {
  state.extras ??= [];
  if (state.extras.includes('chambres')) return false;
  const c = state.chores.find((x) => x.title === 'Faire les poussières');
  if (c?.rooms) c.rooms = c.rooms.map((r) => (r === 'Chambre' ? 'Chambres' : r));
  state.extras.push('chambres');
  return true;
}

/** Nouvelle répartition au nombre de tâches : recalcul une fois des semaines déjà prévues. */
export function rebalanceOnce(state) {
  state.extras ??= [];
  if (state.extras.includes('equilibre-1')) return false;
  state.extras.push('equilibre-1');
  return true;
}

// ---------- Prochaines échéances ----------

const weekdayIndex = (d) => (d.getDay() + 6) % 7;

/** Tâches non quotidiennes dont on peut choisir la prochaine date. */
export function dueChores(state) {
  return state.chores.filter((c) => c.active && (c.freq === 'everyNWeeks' || c.freq === 'everyNDays' || c.freq === 'monthly' || (c.freq === 'perWeek' && (c.times || 1) === 1)));
}

/** Prochaine date prévue d'une tâche à partir d'aujourd'hui (ou de from). */
export function nextOccurrence(state, chore, from = today()) {
  const byId = Object.fromEntries(state.chores.map((c) => [c.id, c]));
  let parent = chore.afterId ? byId[chore.afterId] : null;
  for (let k = 0; parent && parent.freq === 'sameAsAfter' && k < 5; k++) parent = byId[parent.afterId] || null;
  const start = startOfWeek(from);
  for (let w = 0; w < 60; w++) {
    const ws = addDays(start, w * 7);
    for (const i of dayIndexes(chore, parent, weekIndex(state, ws), ws)) {
      const d = addDays(ws, i);
      if (dayKey(d) >= dayKey(from)) return dayKey(d);
    }
  }
  return null;
}

/** Cale le rythme d'une tâche pour que la prochaine fois tombe à cette date. */
export function setNextDue(state, choreId, dateKeyStr) {
  const c = state.chores.find((x) => x.id === choreId);
  if (!c) return;
  const d = parseDay(dateKeyStr);
  if (c.freq === 'everyNWeeks') {
    const n = Math.max(1, c.weekInterval || 2);
    c.weekOffset = ((weekIndex(state, d) % n) + n) % n;
    c.days = [weekdayIndex(d)];
  } else if (c.freq === 'monthly') {
    const n = Math.max(1, c.monthInterval || 1);
    const monthNumber = d.getFullYear() * 12 + d.getMonth();
    c.monthOffset = ((monthNumber % n) + n) % n;
    c.days = [weekdayIndex(d)];
    c.monthWeek = Math.min(3, Math.floor((d.getDate() - 1) / 7));
  } else if (c.freq === 'everyNDays') {
    c.dayAnchor = dateKeyStr;
  } else if (c.freq === 'perWeek') {
    // une fois par semaine : le même jour chaque semaine
    c.freq = 'days';
    c.days = [weekdayIndex(d)];
  }
}

// ---------- Urgences ----------

/**
 * Ajoute une tâche urgente pour un jour donné.
 * who : id d'un membre, 'both' (à deux) ou 'auto' (la personne la moins chargée ce jour-là).
 */
export function addUrgent(state, { choreId = null, title = '', icon = '🚨', date, who = 'auto', urgent = true }) {
  planIfNeeded(state, startOfWeek(parseDay(date)));
  const chore = choreId ? state.chores.find((c) => c.id === choreId) : null;
  const adults = state.members.filter((m) => m.isAdult).map((m) => m.id);
  let memberId = null;
  let sharedIds = [];
  if (who === 'both') sharedIds = adults;
  else if (who === 'auto') {
    const load = (m) => tasksOn(state, date).filter((t) => !t.done && belongs(t, m)).length;
    memberId = [...adults].sort((a, b) => load(a) - load(b))[0] || null;
  } else memberId = who;
  const name = chore ? chore.title : title.trim() || 'Urgence';
  const id = `${urgent ? 'urgent' : 'ajout'}|${chore?.id || 'libre'}|${date}|${Date.now().toString(36)}`;
  state.planned[id] = { id, choreId: chore?.id || 'urgent-libre', title: name, icon: chore?.icon || icon, date, duration: 0,
    memberId, sharedIds, done: false, doneAt: null, doneBy: null, manual: true, conflict: false, urgent, planned: !urgent };
  return state.planned[id];
}

/** Urgences pas encore faites, jusqu'à aujourd'hui inclus (les oubliées d'hier restent visibles). */
export function pendingUrgent(state, key = dayKey(today())) {
  return Object.values(state.planned).filter((t) => t.urgent && !t.done && !t.moved && t.date <= key)
    .sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- RDC et étage ----------

const FLOORS = { 'Nettoyer la salle de bain': "Nettoyer la salle de bain de l'étage", 'Nettoyer les toilettes': "Nettoyer les toilettes de l'étage" };

/** Copie « étage » des tâches du RDC, au même rythme. */
function upstairs(list) {
  return list.map((c) => {
    const base = c.title.replace(/ du RDC$/, '');
    return { ...c, id: `${c.id}-etage`, title: FLOORS[base] || `${base} (étage)`, days: [...(c.days || [])], rooms: [...(c.rooms || [])] };
  });
}

export function splitFloors(state) {
  state.extras ??= [];
  if (state.extras.includes('rdc-etage')) return false;
  for (const base of Object.keys(FLOORS)) {
    const c = state.chores.find((x) => x.title === base);
    if (!c) continue;
    c.title = `${base} du RDC`;
    if (!state.chores.some((x) => x.id === `${c.id}-etage`)) state.chores.push(...upstairs([c]));
  }
  state.extras.push('rdc-etage');
  return true;
}

/** Toilettes : 1 fois par semaine (RDC et étage). */
export function toiletsWeekly(state) {
  state.extras ??= [];
  if (state.extras.includes('wc-1')) return false;
  for (const c of state.chores) if (/^Nettoyer les toilettes/.test(c.title) && c.freq === 'perWeek') c.times = 1;
  state.extras.push('wc-1');
  return true;
}

// ---------- Vacances et invités ----------

export const PERIOD_KINDS = {
  away: { icon: '🧳', name: 'Partis en vacances', text: 'Aucune tâche à la maison.' },
  home: { icon: '🏖️', name: 'Vacances à la maison', text: 'Seul le quotidien reste : repas, vaisselle, cuisine, rangement, bains. Pas de devoirs ni de sac de nounou.' },
  guests: { icon: '🥂', name: 'Invités', text: 'Le quotidien seulement. Le lendemain du départ : draps, linge et sols.' },
};

const SCHOOL = (id) => String(id).startsWith('devoirs-emma') || id === 'sac-nounou';

/** Nombre de passages par semaine d'une tâche (pour savoir si elle fait partie du quotidien). */
function perWeekCount(c) {
  if (c.freq === 'daily') return 7;
  if (c.freq === 'days') return (c.days || []).length;
  if (c.freq === 'perWeek') return c.times || 1;
  return 0;
}

export function periodOn(state, date) {
  const k = typeof date === 'string' ? date : dayKey(date);
  return (state.periods || []).find((p) => p.from <= k && k <= p.to) || null;
}

/** La tâche est-elle gardée ce jour-là, selon le mode vacances ou invités ? */
function keptDuringPeriod(state, root, chore, day) {
  const p = periodOn(state, day);
  if (!p) return true;
  if (p.kind === 'away') return false;
  if (SCHOOL(chore.id) || SCHOOL(root.id)) return p.kind === 'guests';
  return perWeekCount(root) >= 3;
}

/** Ajoute une période et, pour des invités, les tâches du lendemain de leur départ. */
export function addPeriod(state, { kind, from, to }) {
  state.periods ??= [];
  const id = `p${Date.now().toString(36)}`;
  state.periods.push({ id, kind, from, to });
  if (kind === 'guests') {
    const after = dayKey(addDays(parseDay(to), 1));
    const adults = state.members.filter((m) => m.isAdult).map((m) => m.id);
    const extra = [
      ['Changer les draps des invités', '🛏️'], ['Machine de blanc (invités)', '⚪'], ['Sèche-linge (invités)', '♨️'],
      ['Aspirer et laver les sols', '🧽'], ['Nettoyer la salle de bain des invités', '🛁'],
    ];
    extra.forEach(([title, icon], i) => {
      const tid = `${id}|${after}|${i}`;
      state.planned[tid] = { id: tid, choreId: `invites-${i}`, title, icon, date: after, duration: 0, memberId: null,
        sharedIds: adults, done: false, doneAt: null, doneBy: null, manual: true, conflict: false, periodId: id };
    });
  }
  return id;
}

export function removePeriod(state, id) {
  state.periods = (state.periods || []).filter((p) => p.id !== id);
  (state.periodsGone ??= []).push(id);
  for (const [k, t] of Object.entries(state.planned)) if (t.periodId === id && !t.done) delete state.planned[k];
}

/** Termine une période plus tôt (dernier jour = hier) ; les tâches d'après invités passent à aujourd'hui. */
export function endPeriodNow(state, id) {
  const p = (state.periods || []).find((x) => x.id === id);
  if (!p) return;
  const t0 = dayKey(today());
  p.to = dayKey(addDays(today(), -1));
  if (p.to < p.from) state.periods = state.periods.filter((x) => x.id !== id);
  for (const t of Object.values(state.planned)) if (t.periodId === id && !t.done) t.date = t0;
}

// ---------- Météo ----------

/** Code météo WMO -> icône et texte. */
export function weatherLabel(code) {
  if (code === 0) return ['☀️', 'Grand soleil'];
  if (code <= 2) return ['🌤️', 'Éclaircies'];
  if (code === 3) return ['☁️', 'Couvert'];
  if (code <= 48) return ['🌫️', 'Brouillard'];
  if (code <= 57) return ['🌦️', 'Bruine'];
  if (code <= 67) return ['🌧️', 'Pluie'];
  if (code <= 77) return ['🌨️', 'Neige'];
  if (code <= 82) return ['🌧️', 'Averses'];
  if (code <= 86) return ['🌨️', 'Averses de neige'];
  return ['⛈️', 'Orage'];
}

/** Jour trop mouillé pour le jardin ou les voitures. */
export function isBadDay(d) {
  if (!d) return false;
  const c = d.code ?? 0;
  return (d.rain ?? 0) >= 1.5 || (d.prob ?? 0) >= 70 || (c >= 63 && c <= 67) || (c >= 71 && c <= 77) || c >= 95;
}

/** Les tâches dehors : celles marquées « dépend de la météo » et leur suite (déchèterie après la tonte). */
function outdoorIds(state) {
  const ids = new Set(state.chores.filter((c) => c.outdoor).map((c) => c.id));
  return ids;
}

/**
 * Applique la météo aux tâches dehors des 7 prochains jours.
 * Jour de pluie : la tâche passe au prochain jour sec dans les 4 jours, sinon elle est annulée.
 * forecast : { 'AAAA-MM-JJ': { code, rain, prob } }. Renvoie la liste des changements.
 */
export function applyWeather(state, forecast, fromKey = dayKey(today())) {
  const out = outdoorIds(state);
  if (!out.size) return [];
  const byId = Object.fromEntries(state.chores.map((c) => [c.id, c]));
  const follows = (t) => { const c = byId[t.choreId]; return c?.freq === 'sameAsAfter' && c.samePerson && out.has(c.afterId); };
  const days = Object.keys(forecast).sort();
  const changes = [];
  const list = Object.values(state.planned).filter((t) => !t.done && !t.moved && !t.skipped && out.has(t.choreId) && t.date >= fromKey && forecast[t.date]);
  for (const t of list) {
    if (!isBadDay(forecast[t.date])) continue;
    const later = days.filter((k) => k > t.date && k <= dayKey(addDays(parseDay(t.date), 4)) && !isBadDay(forecast[k]));
    const kids = Object.values(state.planned).filter((x) => x.date === t.date && !x.done && !x.moved && !x.skipped && follows(x) && byId[x.choreId].afterId === t.choreId);
    if (later.length) {
      const to = later[0];
      const copy = moveTask(state, t.id, to);
      if (copy) copy.weather = { from: t.date, kind: 'moved' };
      for (const k of kids) { const c2 = moveTask(state, k.id, to); if (c2) { c2.weather = { from: k.date, kind: 'moved' }; c2.memberId = copy?.memberId ?? c2.memberId; } }
      changes.push({ title: t.title, icon: t.icon, from: t.date, to, kind: 'moved' });
    } else {
      for (const x of [t, ...kids]) { x.skipped = 'météo'; x.manual = true; x.weather = { from: x.date, kind: 'cancelled' }; }
      changes.push({ title: t.title, icon: t.icon, from: t.date, kind: 'cancelled' });
    }
  }
  if (changes.length) {
    state.weatherLog = [...changes.map((c) => ({ ...c, at: dayKey(today()) })), ...(state.weatherLog || [])].slice(0, 20);
  }
  return changes;
}

/** Marque les tâches dehors des foyers existants. */
export function markOutdoor(state) {
  state.extras ??= [];
  if (state.extras.includes('exterieur')) return false;
  for (const c of state.chores) if (['Entretenir le jardin', 'Tondre la pelouse', 'Nettoyer les voitures'].includes(c.title)) c.outdoor = true;
  state.extras.push('exterieur');
  return true;
}

// ---------- Une fois par an ----------

export const MONTHS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

function yearlyChores() {
  return [{ id: 'chaudiere', title: "Prendre rendez-vous pour l'entretien de la chaudière", icon: '🔧', duration: 10, effort: 1,
    freq: 'yearly', yearDate: '09-01', times: 1, days: [], weekInterval: 2, weekOffset: 0, monthInterval: 1, monthOffset: 0,
    peakMonths: [], eligible: [], active: true, mode: 'auto', ownerId: null, afterId: null, samePerson: false, rooms: [] }];
}

export function addYearly(state) {
  state.extras ??= [];
  if (state.extras.includes('chaudiere')) return false;
  const have = new Set(state.chores.map((c) => c.id));
  for (const c of yearlyChores()) if (!have.has(c.id)) state.chores.push(c);
  state.extras.push('chaudiere');
  return true;
}

// ---------- Essuie-mains, PAC, à la demande ----------

function linenChores() {
  const base = { duration: 5, effort: 1, times: 1, days: [], weekInterval: 2, weekOffset: 0, monthInterval: 1, monthOffset: 0,
    peakMonths: [], eligible: [], active: true, mode: 'auto', ownerId: null, afterId: null, samePerson: false, rooms: [] };
  return [
    { ...base, id: 'pac', title: "Prendre rendez-vous pour l'entretien de la PAC", icon: '♨️', freq: 'yearly', yearDate: '09-01' },
    { ...base, id: 'em-cuisine', title: "Changer l'essuie-mains de la cuisine", icon: '🧻', freq: 'days', days: [2, 5] },
    { ...base, id: 'em-eau', title: "Changer l'essuie-mains de la salle d'eau", icon: '🧻', freq: 'days', days: [5] },
    { ...base, id: 'em-sdb', title: "Changer l'essuie-mains de la salle de bain", icon: '🧻', freq: 'days', days: [5] },
    { ...base, id: 'torchon', title: 'Changer le torchon de la cuisine', icon: '🍽️', freq: 'days', days: [5] },
    { ...base, id: 'em-garage', title: "Laver l'essuie-mains du garage", icon: '🧺', freq: 'monthDay', monthDay: 1 },
    { ...base, id: 'detacher', title: 'Détacher les vêtements', icon: '👕', freq: 'onDemand' },
    { ...base, id: 'grenier', title: 'Ranger les affaires au grenier', icon: '📦', freq: 'onDemand' },
    ...vintedChores(base),
    ...laundryOnDemand(base),
  ];
}

export function addLinen(state) {
  state.extras ??= [];
  if (state.extras.includes('linge-maison')) return false;
  const have = new Set(state.chores.map((c) => c.id));
  for (const c of linenChores()) if (!have.has(c.id)) state.chores.push(c);
  state.extras.push('linge-maison');
  return true;
}

function vintedChores(base) {
  return [
    { ...base, id: 'vinted-ventes', title: 'Ventes Vinted', icon: '🏷️', freq: 'onDemand' },
    { ...base, id: 'colis-utile', title: 'Déposer colis Utile', icon: '📮', freq: 'onDemand' },
    { ...base, id: 'colis-vintedgo', title: 'Déposer colis VintedGo', icon: '📦', freq: 'onDemand' },
  ];
}

export function addVinted(state) {
  state.extras ??= [];
  if (state.extras.includes('vinted')) return false;
  const base = { duration: 5, effort: 1, times: 1, days: [], weekInterval: 2, weekOffset: 0, monthInterval: 1, monthOffset: 0,
    peakMonths: [], eligible: [], active: true, mode: 'auto', ownerId: null, afterId: null, samePerson: false, rooms: [] };
  const have = new Set(state.chores.map((c) => c.id));
  for (const c of vintedChores(base)) if (!have.has(c.id)) state.chores.push(c);
  state.extras.push('vinted');
  return true;
}

function laundryOnDemand(base) {
  return [
    { ...base, id: 'll-lancer', title: 'Lancer le lave-linge (vêtements)', icon: '🧺', freq: 'onDemand' },
    { ...base, id: 'll-vider', title: 'Vider le lave-linge (vêtements)', icon: '🧺', freq: 'onDemand' },
    { ...base, id: 'sl-lancer', title: 'Lancer le sèche-linge', icon: '♨️', freq: 'onDemand' },
    { ...base, id: 'sl-vider', title: 'Vider le sèche-linge', icon: '♨️', freq: 'onDemand' },
  ];
}

/** Linge à la demande, et bain de Rose tous les 2 jours (dernier bain le 11 décembre 2026). */
export function laundryAndRose(state) {
  state.extras ??= [];
  let changed = false;
  if (!state.extras.includes('linge-demande')) {
    const base = { duration: 5, effort: 1, times: 1, days: [], weekInterval: 2, weekOffset: 0, monthInterval: 1, monthOffset: 0,
      peakMonths: [], eligible: [], active: true, mode: 'auto', ownerId: null, afterId: null, samePerson: false, rooms: [] };
    const have = new Set(state.chores.map((c) => c.id));
    for (const c of laundryOnDemand(base)) if (!have.has(c.id)) state.chores.push(c);
    state.extras.push('linge-demande');
    changed = true;
  }
  if (!state.extras.includes('rose-2j')) {
    const r = state.chores.find((c) => c.id === 'bain-rose');
    if (r) Object.assign(r, { freq: 'everyNDays', dayInterval: 2, dayAnchor: '2026-12-11', days: [] });
    state.extras.push('rose-2j');
    changed = true;
  }
  return changed;
}

/**
 * Réparation : bain de Rose, douche d'Emma et devoirs d'Emma doivent exister et être actifs,
 * même si les prénoms ont été modifiés dans les membres.
 */
export function ensureKidsCare(state) {
  state.extras ??= [];
  if (state.extras.includes('soins-filles')) return false;
  const base = { effort: 1, freq: 'days', times: 1, weekInterval: 2, weekOffset: 0, monthInterval: 1, monthOffset: 0,
    peakMonths: [], eligible: [], active: true, mode: 'together', ownerId: null, afterId: null, samePerson: false, rooms: [] };
  const want = [
    { ...base, id: 'bain-rose', title: 'Bain de Rose', icon: '🛁', duration: 20, freq: 'everyNDays', dayInterval: 2, dayAnchor: '2026-12-11', days: [] },
    { ...base, id: 'bain-emma', title: "Douche d'Emma", icon: '🚿', duration: 20, days: [0, 2, 4] },
  ];
  for (const w of want) {
    const c = state.chores.find((x) => x.id === w.id);
    if (!c) state.chores.push(w);
    else c.active = true;
  }
  if (!state.chores.some((c) => String(c.id).startsWith('devoirs-emma'))) {
    const adults = state.members.filter((m) => m.isAdult);
    const named = (n) => adults.find((m) => m.name.trim().toLowerCase().startsWith(n));
    const flo = named('flo') || adults[1];
    const alex = named('alex') || adults[0];
    state.chores.push(...homework(flo?.id, alex?.id));
  }
  state.extras.push('soins-filles');
  return true;
}

// ---------- Catégories ----------

export const CATEGORIES = [
  ['enfants', '👧', 'Enfants'],
  ['cuisine', '🍳', 'Cuisine et repas'],
  ['linge', '🧺', 'Linge'],
  ['menage', '🧽', 'Ménage'],
  ['exterieur', '🌿', 'Extérieur et déchets'],
  ['maison', '🛠️', 'Maison et papiers'],
  ['autre', '📌', 'Autres'],
];

const CAT_RULES = [
  ['enfants', /\brose\b|\bemma\b|nounou|devoirs|bébé|biberon/],
  ['cuisine', /cuisine|menu|courses|repas|vaisselle|frigo|micro-ondes|four|torchon/],
  ['linge', /linge|machine|blanc|draps|serviette|vêtement|essuie|détacher|plier|étendre/],
  ['exterieur', /jardin|pelouse|tondre|déchèterie|voiture|plante|poubelle|recyclage/],
  ['maison', /chaudière|pac\b|rendez-vous|vinted|colis|papier|facture|grenier|réparer/],
  ['menage', /aspira|sols|salle de bain|toilettes|poussière|ranger|vitres|robot|ménage/],
];

/** Catégorie d'une tâche : celle choisie dans sa fiche, sinon devinée d'après son nom. */
export function categoryOf(chore) {
  if (chore.category && CATEGORIES.some(([k]) => k === chore.category)) return chore.category;
  const t = chore.title.toLowerCase();
  for (const [k, re] of CAT_RULES) if (re.test(t)) return k;
  return 'autre';
}

// ---------- Missions d'Emma ----------

export const DEFAULT_MISSIONS = [
  { id: 'm-lit', title: 'Faire mon lit', icon: '🛏️', stars: 1, days: [0, 1, 2, 3, 4, 5, 6] },
  { id: 'm-table', title: 'Mettre la table', icon: '🍽️', stars: 1, days: [0, 1, 2, 3, 4, 5, 6] },
  { id: 'm-assiette', title: 'Débarrasser mon assiette', icon: '🥣', stars: 1, days: [0, 1, 2, 3, 4, 5, 6] },
  { id: 'm-jouets', title: 'Ranger mes jouets', icon: '🧸', stars: 1, days: [0, 1, 2, 3, 4, 5, 6] },
  { id: 'm-linge', title: 'Mettre mon linge sale au panier', icon: '🧦', stars: 1, days: [0, 1, 2, 3, 4, 5, 6] },
  { id: 'm-cartable', title: 'Préparer mon cartable', icon: '🎒', stars: 1, days: [6, 0, 2, 3] },
  { id: 'm-couverts', title: 'Ranger les couverts du lave-vaisselle', icon: '🥄', stars: 2, days: [2, 5] },
  { id: 'm-plantes', title: 'Arroser les plantes avec papa ou maman', icon: '🪴', stars: 2, days: [5] },
];

export function ensureMissions(state) {
  let changed = false;
  if (!state.missions) { state.missions = DEFAULT_MISSIONS.map((m) => ({ ...m, days: [...m.days] })); changed = true; }
  if (!state.reward) { state.reward = { goal: 20, text: 'Une sortie au parc', since: dayKey(today()) }; changed = true; }
  state.missionLog ??= {};
  return changed;
}

const wd = (d) => (d.getDay() + 6) % 7;

export function missionsOn(state, date = today()) {
  return (state.missions || []).filter((m) => (m.days || []).includes(wd(date)));
}

export function missionDone(state, date, id) {
  return !!state.missionLog?.[`${dayKey(date)}|${id}`];
}

export function toggleMission(state, date, id) {
  const k = `${dayKey(date)}|${id}`;
  state.missionLog ??= {};
  if (state.missionLog[k]) {
    delete state.missionLog[k];
    (state.missionUndone ??= []).push(k);
    return false;
  }
  state.missionLog[k] = { at: Date.now() };
  state.missionUndone = (state.missionUndone || []).filter((x) => x !== k);
  return true;
}

/** Étoiles gagnées depuis la dernière récompense. */
export function starsSince(state) {
  const since = state.reward?.since || '0000-00-00';
  const byId = Object.fromEntries((state.missions || []).map((m) => [m.id, m]));
  let n = 0;
  for (const k of Object.keys(state.missionLog || {})) {
    const [date, id] = k.split('|');
    if (date >= since) n += byId[id]?.stars || 1;
  }
  return n;
}

// ---------- Notifications (texte, utilisé par le script d'envoi) ----------

export const PUSH_KINDS = {
  morning: { label: 'Le matin : mes tâches du jour', hour: 7 },
  evening: { label: 'À 19 h : ce qu’il me reste', hour: 19 },
  eve: { label: 'À 20 h : à ne pas oublier demain', hour: 20 },
  sunday: { label: 'Dimanche à 18 h : le bilan', hour: 18 },
};

const listTitles = (tasks, n = 4) => {
  const t = tasks.map((x) => `${x.icon} ${x.title}`);
  return t.length > n ? `${t.slice(0, n).join(', ')} et ${t.length - n} autres` : t.join(', ');
};

/** Tâches rares (pas du quotidien) : celles qu'on oublie. */
function isRare(state, t) {
  const c = state.chores.find((x) => x.id === t.choreId);
  if (!c) return true;
  if (c.id === 'sac-nounou') return true;
  if (['everyNWeeks', 'monthly', 'monthDay', 'yearly'].includes(c.freq)) return true;
  if (c.freq === 'perWeek') return (c.times || 1) <= 1;
  if (c.freq === 'days') return (c.days || []).length <= 2;
  return false;
}

/**
 * Notification à envoyer à un membre, ou null s'il n'y a rien d'utile à dire.
 * kind : morning, evening, eve, sunday.
 */
export function notificationFor(state, memberId, kind, now = new Date()) {
  const k = dayKey(now);
  planIfNeeded(state, startOfWeek(now));
  const mine = (key) => tasksOn(state, key).filter((t) => belongs(t, memberId));
  if (kind === 'morning') {
    const list = mine(k).filter((t) => !t.done).sort((a, b) => !!b.urgent - !!a.urgent);
    const asked = Object.values(state.planned).filter((t) => t.swap && t.swap.to === memberId && !t.swap.answer && !t.done && t.date >= k);
    if (!list.length && !asked.length) return null;
    const urgent = list.filter((t) => t.urgent).length;
    return {
      title: `☀️ ${list.length} tâche${list.length > 1 ? 's' : ''} aujourd’hui${urgent ? ` dont ${urgent} urgente${urgent > 1 ? 's' : ''}` : ''}`,
      body: [list.length ? listTitles(list) : '', asked.length ? `🔄 ${asked.length} demande${asked.length > 1 ? 's' : ''} d’échange en attente` : ''].filter(Boolean).join('\n'),
    };
  }
  if (kind === 'evening') {
    const left = mine(k).filter((t) => !t.done);
    if (!left.length) return null;
    return { title: `🌙 Il te reste ${left.length} tâche${left.length > 1 ? 's' : ''}`, body: listTitles(left) };
  }
  if (kind === 'eve') {
    const tk = dayKey(addDays(now, 1));
    planIfNeeded(state, startOfWeek(addDays(now, 1)));
    const rare = mine(tk).filter((t) => isRare(state, t));
    if (!rare.length) return null;
    return { title: '📌 Demain, à ne pas oublier', body: listTitles(rare, 5) };
  }
  if (kind === 'sunday') {
    if (now.getDay() !== 0) return null;
    const ws = startOfWeek(now);
    const week = tasksInWeek(state, ws);
    const done = week.filter((t) => t.done).length;
    const nextWs = addDays(ws, 7);
    planIfNeeded(state, nextWs);
    const next = tasksInWeek(state, nextWs).filter((t) => belongs(t, memberId)).length;
    return { title: '📊 Le bilan de la semaine est prêt', body: `${done} tâches faites sur ${week.length}. La semaine prochaine : ${next} pour toi.` };
  }
  return null;
}

/** Fusion case par case : chaque clé garde la valeur de la saisie la plus récente (effacement compris). */
function mergeStamped(base, other, field, stampField) {
  base[field] ??= {};
  const a = base[stampField] || {};
  const b = other[stampField] || {};
  const stamps = { ...a };
  for (const [k, t] of Object.entries(b)) {
    if (t > (a[k] || 0)) {
      stamps[k] = t;
      if (other[field] && k in other[field]) base[field][k] = other[field][k];
      else delete base[field][k];
    }
  }
  base[stampField] = stamps;
}

/** Note l'heure d'une saisie (menus, ingrédients) pour la fusion entre appareils. */
export function stamp(state, stampField, key) {
  (state[stampField] ??= {})[key] = Date.now();
}
