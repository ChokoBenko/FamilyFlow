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

  const work = (memberId, weekdays, start, end, rotationWeeks = []) => ({
    id: uid(), title: 'Travail', kind: 'work', memberIds: [memberId], weekdays, start, end, rotationWeeks,
    oneOffStart: null, oneOffEnd: null,
  });
  const commitments = [
    work(alex.id, [0, 3, 4], hm(8, 30), hm(18)),
    work(alex.id, [1], hm(12, 30), hm(19)),
    work(alex.id, [2], hm(8, 30), hm(18), [1]),
    work(alex.id, [5], hm(8, 30), hm(18), [2, 3]),
    work(flo.id, [0, 1, 3], hm(8, 45), hm(17, 30)),
    work(flo.id, [2], hm(8, 45), hm(17, 30), [2, 3]),
  ];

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
  const blanc = c('Machine de Blanc', '⚪', 10, { freq: 'days', days: [6] });
  const etendre = c('Étendre ou sécher le linge', '👕', 15, { freq: 'sameAsAfter', afterId: machines.id });
  const plier = c('Plier le linge', '👚', 20, { times: 2 });
  const rangerVet = c('Ranger les vêtements', '🗄️', 15, { freq: 'sameAsAfter', afterId: plier.id });
  const draps = c('Changer les draps', '🛏️', 30, { effort: 2, freq: 'everyNWeeks', days: [6] });
  // Ménage
  const robot = c('Préparation pour Aspirateur Robot', '🤖', 10, { times: 2 });
  const aspi = c("Passer l'aspirateur", '🧹', 30, { effort: 2 });
  const sols = c('Laver les sols', '🪣', 30, { effort: 2, freq: 'sameAsAfter', afterId: aspi.id });
  const sdb = c('Nettoyer la salle de bain', '🛁', 40, { effort: 3 });
  const wc = c('Nettoyer les toilettes', '🚽', 15, { effort: 2, times: 2 });
  const poussiere = c('Faire les poussières', '🪶', 10, { times: 3, rooms: ['Pièce à vivre', 'Bureau', 'Chambre'] });
  const pieces = c('Ranger les pièces de vie', '🛋️', 15, { freq: 'daily' });
  const poubelles = c('Sortir les poubelles', '🗑️', 10, { freq: 'everyNWeeks', days: [1] });
  const jardin = c('Entretenir le jardin', '🌿', 60, { effort: 3, freq: 'monthly', days: [5] });
  const grandeCuisine = c('Nettoyage complet de la cuisine', '✨', 120, { effort: 3, freq: 'monthly', days: [6], monthInterval: 2 });
  // Extérieur
  const plantes = c('Arroser les plantes', '🪴', 10, { times: 2 });
  const tonte = c('Tondre la pelouse', '🌱', 60, { effort: 3, freq: 'monthly', days: [5], peakMonths: [4, 5, 6, 7, 8, 9] });
  const decheterie = c('Déchèterie', '♻️', 45, { effort: 2, freq: 'sameAsAfter', afterId: tonte.id, samePerson: true });
  const voitures = c('Nettoyer les voitures', '🚗', 60, { effort: 2, freq: 'monthly', days: [5], monthInterval: 2, monthOffset: 1 });

  return {
    version: 1,
    members: [alex, flo, rose, emma],
    commitments,
    chores: [menus, liste, courses, rangerCourses, repas, vaisselle, cuisine, lancerLV, viderLV,
      machines, blanc, etendre, plier, rangerVet, draps,
      robot, aspi, sols, sdb, wc, poussiere, pieces, poubelles, jardin, grandeCuisine,
      plantes, tonte, decheterie, voitures],
    planned: {},          // id -> tâche planifiée
    notes: {},            // id -> note ponctuelle
    deletedNotes: {},     // id -> true (pour la synchro)
    meals: {},            // "AAAA-MM-JJ|lunch" -> plat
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
        if ((chore.peakMonths || []).includes(month)) return weekOfMonth === 0 || weekOfMonth === 2;
        const monthNumber = d.getFullYear() * 12 + month - 1;
        return weekOfMonth === 0 && (((monthNumber - (chore.monthOffset || 0)) % n) + n) % n === 0;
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
      return `${chore.monthInterval > 1 ? `Tous les ${chore.monthInterval} mois, le 1er ` : 'Le 1er '}${days}${chore.monthInterval > 1 ? '' : ' du mois'}${(chore.peakMonths || []).length ? ', 2 fois en saison' : ''}`;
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

export function history(state, weekStart) {
  const from = dayKey(addDays(weekStart, -28));
  const to = dayKey(weekStart);
  const result = {};
  for (const t of Object.values(state.planned)) {
    if (!t.done || t.date < from || t.date >= to) continue;
    const who = t.memberId ? [t.memberId] : t.sharedIds || [];
    for (const m of who) {
      result[t.title] ??= {};
      result[t.title][m] = (result[t.title][m] || 0) + 1;
    }
  }
  return result;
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
    const parent = chore.afterId ? choreById[chore.afterId] : null;
    const list = dayIndexes(chore, parent, wi, weekStart);
    list.forEach((i, j) => {
      let title = chore.title;
      if (chore.rooms && chore.rooms.length) {
        const n = chore.rooms.length;
        title += ` · ${chore.rooms[(((wi * list.length + j) % n) + n) % n]}`;
      }
      occ.push({
        title, icon: chore.icon, choreId: chore.id, depth: depth(chore), dayIndex: i, duration: chore.duration,
        eligible: chore.eligible || [], effort: chore.effort || 1, mode: chore.mode, ownerId: chore.ownerId,
        parentId: chore.afterId, followParent: !!(chore.samePerson && chore.afterId),
      });
    });
  }
  occ.sort((a, b) => a.depth - b.depth || b.duration * b.effort - a.duration * a.effort);

  // 3. Attribution
  const load = {};
  for (const [m, arr] of Object.entries(busy)) load[m] = Math.floor(arr.reduce((x, y) => x + y, 0) / 6);
  const same = {};
  const assigned = {};
  const result = [];

  const score = (m, o) => {
    const past = hist[o.title]?.[m] || 0;
    const week = same[o.choreId]?.[m] || 0;
    const dayPenalty = Math.floor((DAY_END - DAY_START - (free[m]?.[o.dayIndex] || 0)) / 10);
    const reliefPenalty = relief(m, o.dayIndex) === 'light' ? 300 : 0;
    return (load[m] || 0) + past * 20 + week * 40 + dayPenalty + reliefPenalty;
  };
  const hasRoom = (m, o) => (free[m]?.[o.dayIndex] || 0) >= o.duration;
  const bestAmong = (cands, o) => {
    let best = null;
    for (const m of cands) {
      if (!hasRoom(m, o)) continue;
      if (best === null || score(m, o) < score(best, o)) best = m;
    }
    return best;
  };
  const take = (m, o) => {
    free[m][o.dayIndex] -= o.duration;
    load[m] = (load[m] || 0) + o.duration * o.effort;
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
      take(prev, o);
      (assigned[o.choreId] ??= {})[o.dayIndex] = prev;
      result.push({ ...base, memberId: prev });
      continue;
    }

    let chosen = null;
    let conflict = false;
    if (o.mode === 'together') {
      const present = pool.filter((m) => relief(m, o.dayIndex) !== 'pause');
      present.forEach((m) => take(m, o));
      result.push({ ...base, memberId: present.length === 1 ? present[0] : null, sharedIds: present.length > 1 ? present : [] });
      continue;
    } else if (o.mode === 'fixed') {
      if (o.ownerId && relief(o.ownerId, o.dayIndex) === 'pause') {
        chosen = bestAmong(pool.filter((m) => m !== o.ownerId), o) ?? bestAmong(adults.filter((m) => m !== o.ownerId), o);
      } else {
        chosen = o.ownerId || bestAmong(pool, o);
        if (chosen && !hasRoom(chosen, o)) conflict = true;
      }
    } else if (o.mode === 'preferred') {
      if (o.ownerId && hasRoom(o.ownerId, o)) chosen = o.ownerId;
      else {
        const ownerOk = o.ownerId && relief(o.ownerId, o.dayIndex) !== 'pause';
        chosen = bestAmong(pool.filter((m) => m !== o.ownerId), o) ?? (ownerOk ? o.ownerId : null);
      }
    } else {
      chosen = bestAmong(pool, o);
    }

    if (chosen) {
      if (free[chosen]) take(chosen, o);
      (assigned[o.choreId] ??= {})[o.dayIndex] = chosen;
      (same[o.choreId] ??= {})[chosen] = (same[o.choreId]?.[chosen] || 0) + 1;
    }
    result.push({ ...base, memberId: chosen, conflict });
  }
  return result;
}

// ---------- Opérations sur l'état ----------

export function tasksOn(state, key) {
  return Object.values(state.planned).filter((t) => t.date === key)
    .sort((a, b) => (a.done - b.done) || a.title.localeCompare(b.title, 'fr'));
}

export function tasksInWeek(state, weekStart) {
  const from = dayKey(weekStart);
  const to = dayKey(addDays(weekStart, 7));
  return Object.values(state.planned).filter((t) => t.date >= from && t.date < to);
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
  // 8 semaines d'historique maximum
  const limit = dayKey(addDays(weekStart, -56));
  for (const id of Object.keys(state.planned)) if (state.planned[id].date < limit) delete state.planned[id];
}

export function planIfNeeded(state, weekStart) {
  if (tasksInWeek(state, weekStart).length) return false;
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
  for (const [k, log] of Object.entries(other.doneLogs || {})) {
    if (!base.doneLogs[k] || base.doneLogs[k].date < log.date) base.doneLogs[k] = log;
  }
  base.updatedAt = Math.max(local.updatedAt || 0, remote.updatedAt || 0);
  return base;
}
