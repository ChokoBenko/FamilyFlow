import * as E from './engine.js';
import { Sync } from './sync.js';
import { VAPID_PUBLIC_KEY } from './push-key.js';

// ============ Stockage local ============

const KEY = { state: 'ff-state', me: 'ff-me', season: 'ff-season', bring: 'ff-bring' };

function loadState() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY.state));
    if (s && (s.version === 1 || s.version === 2)) return withoutWork(s);
  } catch { /* données illisibles : on repart des valeurs proposées */ }
  return E.seed();
}

/** Les horaires de travail ne sont plus utilisés : on les retire des anciennes données. */
function withoutWork(s) {
  s.commitments = (s.commitments || []).filter((c) => c.kind !== 'work');
  s.version = 2;
  return s;
}

let state = loadState();

/** Nouvelles tâches (bains) : ajoutées une fois, puis le planning est recalculé. */
function withBaths() {
  const a = E.addBaths(state), b = E.addVacuumWasher(state), d = E.emmaShower(state), e = E.addMoreChores(state), f = E.towelsEvery2(state), g = E.addTowelLaundry(state), k = E.blancWithLinen(state), hw = E.addHomework(state), du = E.dustRotation(state), ch = E.roomsPlural(state), rb = E.rebalanceOnce(state), fl = E.splitFloors(state), wc = E.toiletsWeekly(state), od = E.markOutdoor(state), yr = E.addYearly(state), li = E.addLinen(state), vt = E.addVinted(state), lr = E.laundryAndRose(state), kc = E.ensureKidsCare(state), ms = E.ensureMissions(state);
  if (!a && !b && !d && !e && !f && !g && !k && !hw && !du && !ch && !rb && !fl && !wc && !od && !yr && !li && !vt && !lr && !kc && !ms) return false;
  const ws = E.startOfWeek(new Date());
  if (Object.keys(state.planned || {}).length) {
    E.replan(state, ws);
    const next = E.addDays(ws, 7);
    if (E.tasksInWeek(state, next).length) E.replan(state, next);
  }
  return true;
}
if (withBaths()) localStorage.setItem(KEY.state, JSON.stringify(state));
const ui = {
  tab: 'home',
  week: E.startOfWeek(new Date()),
  day: E.dayKey(new Date()),
  tasksTab: 'suivi',
  sheet: null,          // { type, ...données }
  bilanWeek: 0,
};

const me = () => {
  const id = localStorage.getItem(KEY.me);
  return state.members.find((m) => m.id === id) || null;
};
const partner = () => state.members.find((m) => m.isAdult && m.id !== me()?.id) || null;
const member = (id) => state.members.find((m) => m.id === id) || null;
const label = (id) => {
  const m = member(id);
  if (!m) return 'À attribuer';
  if (m.id === me()?.id) return 'Toi';
  return m.relation || m.name;
};
const taskLabel = (t) => ((t.sharedIds || []).length ? 'Ensemble' : label(t.memberId));

/** Enregistre, synchronise et redessine. */
function commit() {
  state.updatedAt = Date.now();
  try {
    localStorage.setItem(KEY.state, JSON.stringify(state));
  } catch {
    toast('Mémoire pleine : retire une photo de profil.');
  }
  Sync.schedulePush(state);
  render();
}

/** Enregistre et synchronise sans redessiner (saisie au clavier en cours). */
function commitSilent() {
  state.updatedAt = Date.now();
  localStorage.setItem(KEY.state, JSON.stringify(state));
  Sync.schedulePush(state);
}

let pendingRender = false;
/** Le foyer fusionné diffère-t-il de celui reçu (hors date) ? */
const stable = (v) => (Array.isArray(v) ? `[${v.map(stable).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`
  : JSON.stringify(v ?? null));
let pushBacks = [];
function changedFrom(a, b) {
  try {
    if (stable({ ...a, updatedAt: 0 }) === stable({ ...b, updatedAt: 0 })) return false;
  } catch { return false; }
  // garde-fou : pas plus de 3 renvois par minute
  const now = Date.now();
  pushBacks = pushBacks.filter((t) => now - t < 60000);
  if (pushBacks.length >= 3) return false;
  pushBacks.push(now);
  return true;
}

function receiveRemote(remote, { replace = false, fromPush = false } = {}) {
  if (replace) {
    state = remote;
    if (!me()) ui.sheet = { type: 'whoami' };
    toast('Foyer rejoint 🎉');
  } else {
    state = E.merge(state, remote);
    // Cet appareil avait des choses que l'autre n'a pas encore (ex. un menu) : on les renvoie
    if (!fromPush && changedFrom(state, remote)) commitSilent();
  }
  withoutWork(state);
  if (withBaths()) { commit(); return; }
  if (maybeApplyPreferences()) { commit(); return; }
  localStorage.setItem(KEY.state, JSON.stringify(state));
  // Ne pas redessiner pendant une saisie : on attend la fin
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) { pendingRender = true; return; }
  render();
}
document.addEventListener('focusout', () => {
  if (pendingRender) { pendingRender = false; setTimeout(render, 50); }
});

// ============ Petits outils d'affichage ============

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

function toast(text) {
  const t = h('div', { class: 'toast' }, text);
  document.body.append(t);
  setTimeout(() => t.remove(), 2600);
}

const fr = (d, opts) => d.toLocaleDateString('fr-FR', opts);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// eslint-disable-next-line no-unused-vars
const minutes = (n) => (n >= 60 ? `${Math.floor(n / 60)} h ${n % 60 ? E.pad(n % 60) : ''}`.trim() : `${n} min`);
const timeInput = (m) => `${E.pad(Math.floor(m / 60))}:${E.pad(m % 60)}`;
const fromTime = (s) => { const [a, b] = s.split(':').map(Number); return a * 60 + (b || 0); };
const col = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : '#888888');
const safePhoto = (p) => (typeof p === 'string' && p.startsWith('data:image/') ? p : null);

function avatar(m, size = 34) {
  if (!m) return h('div', { class: 'avatar', style: `width:${size}px;height:${size}px;background:var(--accent-soft)` }, '👫');
  const photo = safePhoto(m.photo);
  return h('div', {
    class: 'avatar',
    style: `width:${size}px;height:${size}px;font-size:${size * 0.55}px;background:${col(m.color)}33;${photo ? `box-shadow:0 0 0 2px ${col(m.color)}` : ''}`,
  }, photo ? h('img', { src: photo, alt: '' }) : m.emoji);
}

// ============ Saison ============

const SEASONS = {
  spring: { name: 'Printemps', emoji: '🌸', tagline: 'Le grand ménage de printemps commence', accent: '#E26D9B',
    sky: ['#A8E6FF', '#FDE2F3'], hills: ['#9ED99A', '#5DBB63'], sun: '#FFF3B0', parts: ['🌸', '🌸', '💮'], fall: 30, sway: 14 },
  summer: { name: 'Été', emoji: '☀️', tagline: "Une maison légère pour profiter de l'été", accent: '#F39C12',
    sky: ['#4FC3F7', '#FFE29A'], hills: ['#C5E17A', '#7CB342'], sun: '#FFD54F', parts: ['✨'], fall: 8, sway: 14 },
  autumn: { name: 'Automne', emoji: '🍂', tagline: "Une maison douce pour les soirées d'automne", accent: '#D35400',
    sky: ['#F7B267', '#F4845F', '#C8553D'], hills: ['#A0522D', '#6B3A2A'], sun: '#FFE0A3', parts: ['🍂', '🍁', '🍂'], fall: 30, sway: 28 },
  winter: { name: 'Hiver', emoji: '❄️', tagline: 'Au chaud, chacun sa part', accent: '#3B82C4',
    sky: ['#1E3C72', '#6A8FC7', '#DDE8F5'], hills: ['#E8F0FA', '#FFFFFF'], sun: '#F5F7FA', parts: ['❄️'], fall: 22, sway: 14 },
  // Thèmes de fête : octobre et décembre
  halloween: { name: 'Halloween', emoji: '🎃', tagline: 'Des tâches à faire frémir… mais vite faites', accent: '#E8730C',
    sky: ['#1B0B2E', '#4A1A5C', '#C2571A'], hills: ['#2B1B3A', '#150B1F'], sun: '#FFD9A0',
    parts: ['🦇', '🍂', '🦇', '👻'], fall: 18, sway: 34, ground: ['🎃', '🕸️', '🎃'] },
  christmas: { name: 'Noël', emoji: '🎄', tagline: 'La maison se prépare pour les fêtes', accent: '#C0392B',
    sky: ['#0B1F3A', '#1F4E79', '#9EC1E0'], hills: ['#E6EEF7', '#FFFFFF'], sun: '#FFF6D5',
    parts: ['❄️', '❄️', '✨'], fall: 20, sway: 16, ground: ['🎄', '🎁', '⛄', '🎄'] },
};

function seasonKey() {
  const forced = localStorage.getItem(KEY.season);
  if (forced && SEASONS[forced]) return forced;
  const m = new Date().getMonth() + 1;
  if (m === 10) return 'halloween';
  if (m === 12) return 'christmas';
  if (m >= 3 && m <= 5) return 'spring';
  if (m >= 6 && m <= 8) return 'summer';
  if (m >= 9 && m <= 11) return 'autumn';
  return 'winter';
}
const season = () => SEASONS[seasonKey()];

function applyTheme() {
  const s = season();
  document.documentElement.style.setProperty('--accent', s.accent);
  document.documentElement.style.setProperty('--accent-soft', `${s.accent}22`);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', s.sky[0]);
}

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function drawSeason(cv, s, t) {
  const dpr = window.devicePixelRatio || 1;
  const w = cv.clientWidth;
  const hgt = cv.clientHeight;
  if (!w || !hgt) return;
  if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr); }
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sky = ctx.createLinearGradient(0, 0, 0, hgt);
  s.sky.forEach((c, i) => sky.addColorStop(i / (s.sky.length - 1), c));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, hgt);
  // soleil ou lune
  ctx.save();
  ctx.shadowColor = s.sun;
  ctx.shadowBlur = 40;
  ctx.fillStyle = s.sun;
  ctx.beginPath();
  ctx.arc(w * 0.82, hgt * 0.28, 35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // collines
  const hill = (level, phase, amp, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, hgt);
    for (let x = 0; x <= w; x += 4) ctx.lineTo(x, hgt * (1 - level) + Math.sin((x / w) * Math.PI * 2 + phase) * amp);
    ctx.lineTo(w, hgt);
    ctx.closePath();
    ctx.fill();
  };
  hill(0.42, 0.6, 14, s.hills[0]);
  hill(0.28, 2.2, 10, s.hills[1]);
  // décorations posées sur la colline (citrouilles, sapins…)
  if (s.ground) {
    ctx.save();
    ctx.textAlign = 'center';
    s.ground.forEach((g, i) => {
      // à droite, sur la colline du fond, au-dessus du bouton et loin du texte
      const x = w * (0.6 + i * (0.36 / Math.max(s.ground.length - 1, 1)));
      const y = hgt * (1 - 0.42) + Math.sin((x / w) * Math.PI * 2 + 0.6) * 14 + 6;
      ctx.font = `${22 + (i % 2) * 6}px serif`;
      ctx.fillText(g, x, y);
    });
    ctx.restore();
  }
  // ce qui tombe
  for (let i = 0; i < 22; i++) {
    const seed = ((i * 7919) % 997) / 997;
    const seed2 = ((i * 104729) % 991) / 991;
    const travel = hgt + 40;
    const speed = s.fall * (0.6 + seed2);
    const y = ((t * speed + seed * travel) % travel) - 20;
    const x = seed2 * w + Math.sin(t * 0.8 + i) * s.sway;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(((t * 40 * (seed - 0.5)) + i * 30) * Math.PI / 180);
    ctx.globalAlpha = s === SEASONS.summer ? 0.5 + 0.5 * Math.sin(t * 2 + i) : 0.9;
    ctx.font = `${12 + seed * 10}px serif`;
    ctx.textAlign = 'center';
    ctx.fillText(s.parts[i % s.parts.length], 0, 0);
    ctx.restore();
  }
}

function seasonLoop(ms) {
  const t = reduceMotion ? 0 : ms / 1000;
  document.querySelectorAll('canvas.season').forEach((cv) => drawSeason(cv, season(), t));
  if (!reduceMotion) requestAnimationFrame(seasonLoop);
}

// ============ Feuilles (fenêtres du bas) ============

function openSheet(sheet) { ui.sheet = sheet; render(); }
function closeSheet() { ui.sheet = null; render(); }

function sheetFrame(title, body, { done, doneLabel = 'OK' } = {}) {
  return h('div', { class: 'overlay', onclick: (e) => { if (e.target === e.currentTarget) closeSheet(); } },
    h('div', { class: 'sheet', id: 'sheet' },
      h('div', { class: 'grabber' }),
      h('div', { class: 'sheet-head' },
        h('button', { onclick: closeSheet }, 'Fermer'),
        h('div', { class: 'title3' }, title),
        done ? h('button', { onclick: done, class: 'bold' }, doneLabel) : h('span', { style: 'width:50px' })),
      body));
}

// ============ Accueil ============

function renderHome() {
  const now = new Date();
  const key = E.dayKey(now);
  E.planIfNeeded(state, E.startOfWeek(now)) && saveQuiet();
  const tasks = E.tasksOn(state, key);
  const done = tasks.filter((t) => t.done).length;
  const m = me();
  const p = partner();
  const mine = tasks.filter((t) => !t.done && E.belongs(t, m?.id));
  const regular = tasks.filter((t) => !(t.urgent && !t.done)); // les urgences ont leur carte
  const solo = (id) => regular.filter((t) => id && t.memberId === id);
  const together = regular.filter((t) => (t.sharedIds || []).length);
  const orphans = tasks.filter((t) => !t.done && (t.conflict || E.isUnassigned(t))).length;
  const s = season();

  const hero = h('div', { class: 'hero' },
    h('canvas', { class: 'season' }),
    h('div', { class: 'veil' }),
    h('div', { class: 'content' },
      h('div', { style: 'flex:1;min-width:0' },
        h('div', { class: 'date' }, fr(now, { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()),
        h('div', { class: 'hello' }, `Bonjour ${m?.name || ''} ${s.emoji}`),
        h('div', { class: 'small', style: 'opacity:.92' }, s.tagline)),
      h('button', { class: 'glass-btn', 'aria-label': 'Bilan de la semaine', onclick: () => openSheet({ type: 'bilan' }) }, '👥')));

  const day = h('div', { class: 'card stack', style: 'gap:14px' },
    h('div', { class: 'row' },
      h('div', { class: 'title3' }, 'Votre journée'),
      h('div', { class: 'spacer' }),
      h('div', { class: 'muted' }, `${done} sur ${tasks.length} terminées`)),
    h('div', { class: 'progress' }, h('div', { style: `width:${tasks.length ? (done / tasks.length) * 100 : 0}%` })),
    h('div', { class: 'row' },
      h('div', { style: 'flex:1' },
        h('div', { class: 'small muted' }, "Ta part aujourd'hui"),
        h('div', { class: 'title3' }, mine.length
          ? `${mine.length} tâche${mine.length > 1 ? 's' : ''}`
          : 'Rien pour toi, profite')),
      h('button', { class: 'round-btn', 'aria-label': 'Urgence', style: 'margin-right:8px', onclick: () => openSheet({ type: 'urgent' }) }, '🚨'),
      h('button', { class: 'round-btn', 'aria-label': 'Semaine chargée', onclick: () => openSheet({ type: 'relief' }) }, '🐢')),
    reliefBanner(m));

  const alerts = [
    periodBanner(key),
    thanksCards(),
    sundayCard(now),
    swapCards(),
    urgentCard(key),
  ];
  const waiting = waitingForPartner() ? h('div', { class: 'card tight row' }, h('span', { style: 'font-size:22px' }, '⏳'),
    h('div', { class: 'small' }, `Tes choix sont enregistrés. La répartition se fera dès que ${partner().name} aura fait les siens.`)) : null;
  const tomorrow = tasks.length && done === tasks.length ? tomorrowCard(now) : null;
  const seeDay = h('button', { class: 'ghost-btn', onclick: () => { ui.tab = 'planning'; ui.day = key; ui.week = E.startOfWeek(now); render(); } },
    '📋  Voir toute la journée');
  const owners = h('div', { class: 'card tight row' },
    h('span', { style: 'font-size:20px' }, orphans ? '⚠️' : '✅'),
    h('div', null, orphans ? `${orphans} tâche${orphans > 1 ? 's' : ''} sans responsable` : 'Toutes les tâches ont un responsable'));

  if (isWide()) {
    // iPad en paysage et Mac : bandeau, puis deux colonnes de tâches et une colonne d'infos
    const pcard = (title, who, list, empty) => h('div', { class: 'card person-card', style: `--pc:${who ? col(who.color) : 'var(--accent)'}` },
      taskSection(title, who, list, empty));
    return h('div', { class: 'stack' },
      hero,
      h('div', { class: 'home-grid' },
        h('div', { class: 'stack' },
          day,
          ...alerts,
          tomorrow,
          waiting,
          h('div', { class: 'two-col' },
            pcard('Toi', m, solo(m?.id), "Rien pour toi aujourd'hui"),
            p ? pcard(p.name, p, solo(p.id), `Rien pour ${p.name} aujourd'hui`) : null),
          thanksButton(key, m, p, tasks),
          together.length ? h('div', { class: 'card person-card', style: '--pc:var(--accent)' }, taskSection('Ensemble', null, together, '')) : null,
          seeDay,
          owners),
        h('div', { class: 'stack side' },
          weatherCard(),
          menuCard(key),
          emmaCard(now),
          notesCard(5))));
  }

  return h('div', { class: 'stack' },
    hero,
    weatherCard(),
    day,
    ...alerts,
    emmaCard(now),
    tomorrow,
    waiting,
    menuCard(key),
    notesCard(5),
    taskSection('Mes tâches', m, solo(m?.id), "Rien pour toi aujourd'hui"),
    p ? taskSection(`Tâches de ${p.name}`, p, solo(p.id), `Rien pour ${p.name} aujourd'hui`) : null,
    thanksButton(key, m, p, tasks),
    together.length ? taskSection('Ensemble', null, together, '') : null,
    seeDay,
    owners);
}

let quietSave = false;
function saveQuiet() {
  // Planification automatique au chargement : on enregistre sans redessiner en boucle
  if (quietSave) return;
  quietSave = true;
  queueMicrotask(() => { quietSave = false; state.updatedAt = Date.now(); localStorage.setItem(KEY.state, JSON.stringify(state)); Sync.schedulePush(state); });
}

function reliefBanner(m) {
  if (!m?.relief || E.reliefLevel(m, new Date()) === null) return null;
  const until = fr(E.parseDay(m.relief.until), { weekday: 'long', day: 'numeric' });
  return h('div', { class: 'row small', style: 'background:var(--accent-soft);color:var(--accent);padding:12px;border-radius:14px' },
    h('span', null, m.relief.level === 'pause' ? '🛌' : '🐢'),
    h('span', { style: 'flex:1' }, `${m.relief.level === 'pause' ? 'Pause' : 'Semaine allégée'} jusqu'à ${until}`),
    h('button', { class: 'bold', onclick: () => setRelief(null, 0) }, 'Arrêter'));
}

function setRelief(level, days) {
  const m = me();
  if (!m) return toast('Choisis d’abord à qui est cet appareil, dans Réglages.');
  m.relief = level ? { level, until: E.dayKey(E.addDays(new Date(), days - 1)) } : null;
  const ws = E.startOfWeek(new Date());
  E.replan(state, ws);
  if (level && m.relief.until >= E.dayKey(E.addDays(ws, 7)) && E.tasksInWeek(state, E.addDays(ws, 7)).length) {
    E.replan(state, E.addDays(ws, 7));
  }
  ui.sheet = null;
  commit();
  toast(level ? 'Planning réorganisé' : 'Retour à la normale');
}

function taskSection(title, m, tasks, emptyText) {
  const left = tasks.filter((t) => !t.done);
  return h('div', null,
    h('div', { class: 'section-head' },
      avatar(m),
      h('div', { class: 'title2', style: 'flex:1' }, title),
      h('div', { class: 'small muted' }, `${tasks.length - left.length}/${tasks.length} faites`)),
    !tasks.length ? h('div', { class: 'empty' }, emptyText) : null,
    tasks.length && !left.length ? h('div', { class: 'empty', style: 'color:var(--green);font-weight:700' }, '✓ Tout est fait') : null,
    left.map((t) => taskRow(t, false)));
}

function taskRow(t, showPerson = true) {
  const warn = t.conflict || E.isUnassigned(t);
  return h('div', { class: `task${t.done ? ' done' : ''}` },
    h('button', {
      class: `check${t.done ? ' done' : ''}`,
      'aria-label': t.done ? 'Décocher' : 'Cocher',
      onclick: () => toggleTask(t.id),
    }, t.done ? '✓' : ''),
    h('div', { class: 'icon' }, t.icon),
    h('button', { class: 'label', style: 'text-align:left', onclick: () => openSheet({ type: 'task', id: t.id }) },
      h('div', { class: 'name' }, t.urgent && !t.done ? h('span', { class: 'urgent-tag' }, 'URGENT') : null, t.title),
      t.swap && !t.done && !t.swap.answer ? h('div', { class: 'tiny', style: 'color:var(--accent)' }, `🔄 Demandée à ${member(t.swap.to)?.name || ''}`) : null,
      showPerson || warn
        ? h('div', { class: `sub${warn ? ' warn' : ''}` }, t.conflict ? `${taskLabel(t)}, journée chargée` : taskLabel(t))
        : null),
    t.title.toLowerCase().includes('liste de courses') && !t.done
      ? h('button', { class: 'round-btn', style: 'width:38px;height:38px;font-size:17px', 'aria-label': 'Envoyer à Bring!', onclick: () => openSheet({ type: 'bring' }) }, '🛒')
      : null);
}

function toggleTask(id) {
  const t = state.planned[id];
  if (!t) return;
  t.done = !t.done;
  t.doneAt = t.done ? new Date().toISOString() : null;
  t.doneBy = t.done ? (me()?.id || null) : null;
  // une urgence faite compte comme la dernière fois : le rythme repart de là
  if (t.done && (t.urgent || t.planned) && state.chores.some((c) => c.id === t.choreId)) saveLastDone(t.choreId, t.date, t.doneBy);
  if (navigator.vibrate) navigator.vibrate(10);
  commit();
}

function menuCard(key) {
  const lunch = state.meals[`${key}|lunch`];
  const dinner = state.meals[`${key}|dinner`];
  const line = (icon, title, text) => h('div', { class: 'row', style: 'margin-top:12px' },
    h('div', { class: 'avatar', style: 'width:38px;height:38px;background:var(--accent-soft)' }, icon),
    h('div', null, h('div', { class: 'small muted' }, title),
      h('div', { class: 'title3', style: text ? '' : 'color:var(--muted)' }, text || 'Pas encore choisi')));
  return h('button', { class: 'card', style: 'text-align:left;width:100%', onclick: () => openSheet({ type: 'menus', week: E.dayKey(E.startOfWeek(new Date())) }) },
    h('div', { class: 'row' }, h('div', { class: 'title3', style: 'flex:1' }, 'Menu du jour'),
      h('span', { class: 'muted' }, lunch || dinner ? 'Modifier ›' : 'Ajouter ›')),
    lunch ? line('☀️', 'Midi', lunch) : null,
    line('🌙', 'Dîner', dinner));
}

// ============ Notes ============

function visibleNotes() {
  const limit = Date.now() - 24 * 3600 * 1000;
  return Object.values(state.notes)
    .filter((n) => !n.done || new Date(n.doneAt).getTime() > limit)
    .sort((a, b) => (a.done - b.done) || (a.due || '9999').localeCompare(b.due || '9999') || a.createdAt.localeCompare(b.createdAt));
}

function notesCard(limit) {
  const notes = visibleNotes();
  return h('div', null,
    h('div', { class: 'section-head' },
      h('div', { class: 'avatar', style: 'background:var(--accent-soft)' }, '📝'),
      h('div', { class: 'title2', style: 'flex:1' }, 'Notes'),
      h('button', { class: 'pill-btn', onclick: () => openSheet({ type: 'note', draft: { text: '', detail: '', target: 'anyone', due: '' } }) }, '+ Ajouter')),
    !notes.length ? h('div', { class: 'empty' }, 'Une chose à faire hors de la liste ? Note-la ici.') : null,
    notes.slice(0, limit).map(noteRow),
    notes.length > limit ? h('button', { class: 'ghost-btn', onclick: () => { ui.tab = 'tasks'; ui.tasksTab = 'notes'; render(); } }, `Voir les ${notes.length} notes`) : null);
}

function noteRow(n) {
  const todayKey = E.dayKey(new Date());
  const late = !n.done && n.due && n.due < todayKey;
  let dueText = null;
  if (n.due) {
    if (n.due === todayKey) dueText = "Aujourd'hui";
    else if (n.due === E.dayKey(E.addDays(new Date(), 1))) dueText = 'Demain';
    else if (late) dueText = 'En retard';
    else dueText = cap(fr(E.parseDay(n.due), { weekday: 'long', day: 'numeric' }));
  }
  const who = n.shared ? 'Ensemble' : n.memberId ? label(n.memberId) : "N'importe qui";
  return h('div', { class: `task${n.done ? ' done' : ''}`, style: 'align-items:flex-start' },
    h('button', { class: `check${n.done ? ' done' : ''}`, onclick: () => toggleNote(n.id) }, n.done ? '✓' : ''),
    h('div', { class: 'label' },
      h('div', { class: 'name' }, n.text),
      n.detail ? h('div', { class: 'sub' }, n.detail) : null,
      h('div', { style: 'margin-top:6px' }, h('span', { class: 'tag' }, who), dueText ? h('span', { class: `tag${late ? ' late' : ''}` }, dueText) : null)),
    h('button', { class: 'muted', 'aria-label': 'Supprimer', onclick: () => { if (confirm('Supprimer cette note ?')) deleteNote(n.id); } }, '✕'));
}

function toggleNote(id) {
  const n = state.notes[id];
  n.done = !n.done;
  n.doneAt = n.done ? new Date().toISOString() : null;
  n.doneBy = n.done ? (me()?.id || null) : null;
  const old = Date.now() - 7 * 24 * 3600 * 1000;
  for (const x of Object.values(state.notes)) {
    if (x.done && new Date(x.doneAt).getTime() < old) { delete state.notes[x.id]; state.deletedNotes[x.id] = true; }
  }
  commit();
}

function deleteNote(id) {
  delete state.notes[id];
  state.deletedNotes[id] = true;
  commit();
}

// ============ Planning ============

function renderPlanning() {
  const ws = ui.week;
  E.planIfNeeded(state, ws) && saveQuiet();
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => E.addDays(ws, i));
  if (!days.some((d) => E.dayKey(d) === ui.day)) ui.day = E.dayKey(ws);
  const st = E.stats(state, ws).filter((x) => x.member.isAdult);
  const max = Math.max(1, ...st.map((x) => x.count));

  return h('div', { class: 'stack' },
    h('div', { class: 'row', style: 'margin-top:8px' },
      h('div', { class: 'title1', style: 'flex:1' }, 'Planning'),
      h('button', { class: 'pill-btn', onclick: () => openSheet({ type: 'menus', week: E.dayKey(ws) }) }, '🍴 Menus')),
    h('div', { class: 'card tight row' },
      h('button', { class: 'round-btn', onclick: () => { ui.week = E.addDays(ws, -7); render(); } }, '‹'),
      h('div', { class: 'center', style: 'flex:1' },
        h('div', { class: 'bold' }, `Semaine du ${fr(ws, { day: 'numeric', month: 'long' })}`)),
      h('button', { class: 'round-btn', onclick: () => { ui.week = E.addDays(ws, 7); render(); } }, '›')),
    h('div', { class: 'days' }, days.map((d, i) => {
      const k = E.dayKey(d);
      const left = E.tasksOn(state, k).filter((t) => !t.done).length;
      return h('button', { class: `day${k === ui.day ? ' on' : ''}`, onclick: () => { ui.day = k; render(); } },
        h('div', { class: 'tiny' }, E.DAYS[i]), h('div', { class: 'n' }, d.getDate()),
        h('div', { class: 'dot', style: left ? '' : 'visibility:hidden' }));
    })),
    h('div', { class: 'card' },
      h('div', { class: 'title3', style: 'margin-bottom:8px' }, 'Répartition de la semaine'),
      st.map((x) => h('div', { style: 'margin-top:10px' },
        h('div', { class: 'row' }, avatar(x.member, 28), h('div', { class: 'bold', style: 'flex:1' }, x.member.name),
          h('div', { class: 'small muted' }, `${x.count} tâches`)),
        h('div', { class: 'bar' }, h('div', { style: `width:${(x.count / max) * 100}%;background:${col(x.member.color)}` }))))),
    dayDetail(ui.day),
    h('button', { class: 'ghost-btn', onclick: () => { E.replan(state, ws); commit(); toast('Semaine réorganisée'); } }, '🪄  Réorganiser la semaine'));
}

function dayDetail(key) {
  const tasks = E.tasksOn(state, key);
  if (!tasks.length) return h('div', { class: 'empty center' }, '✨ Rien à faire ce jour-là');
  const groups = [];
  for (const m of state.members) {
    const mine = tasks.filter((t) => t.memberId === m.id);
    if (mine.length) groups.push([label(m.id), m, mine]);
  }
  const together = tasks.filter((t) => (t.sharedIds || []).length);
  if (together.length) groups.push(['Ensemble', null, together]);
  const orphans = tasks.filter(E.isUnassigned);
  if (orphans.length) groups.push(['À attribuer', null, orphans]);
  return h('div', { class: 'stack', style: 'gap:8px' },
    h('div', { class: 'title3' }, cap(fr(E.parseDay(key), { weekday: 'long', day: 'numeric', month: 'long' }))),
    h('div', { class: 'tiny muted' }, 'Touche une tâche pour la déplacer, changer de personne ou d’endroit.'),
    groups.map(([title, m, list]) => h('div', null,
      h('div', { class: 'section-head', style: 'margin-top:8px' }, avatar(m, 30), h('div', { class: 'bold', style: 'flex:1' }, title),
        h('div', { class: 'small muted' }, `${list.length} tâche${list.length > 1 ? 's' : ''}`)),
      list.map((t) => taskRow(t, false)))));
}

// ============ Tâches : suivi, notes, réglages ============

function renderTasks() {
  const seg = (k, text) => h('button', { class: ui.tasksTab === k ? 'on' : '', onclick: () => { ui.tasksTab = k; render(); } }, text);
  let body;
  if (ui.tasksTab === 'suivi') body = trackingView();
  else if (ui.tasksTab === 'notes') body = notesCard(500);
  else body = choreList();
  return h('div', { class: 'stack' },
    h('div', { class: 'title1', style: 'margin-top:8px' }, 'Tâches'),
    h('div', { class: 'seg' }, seg('suivi', 'Suivi'), seg('notes', 'Notes'), seg('list', 'Réglages')),
    body);
}

function trackingView() {
  const items = E.tracking(state);
  const colors = ['var(--green)', 'var(--orange)', 'var(--red)', 'var(--faint)'];
  const count = (l) => items.filter((x) => x.level === l).length;
  const tile = (n, text, color) => h('div', { class: 'card tight center', style: 'flex:1' },
    h('div', { class: 'title1', style: `color:${color}` }, n), h('div', { class: 'tiny muted' }, text));
  return h('div', { class: 'stack' },
    h('div', { class: 'row' }, tile(count(0), 'À jour', 'var(--green)'), tile(count(1), 'Bientôt', 'var(--orange)'), tile(count(2), 'En retard', 'var(--red)')),
    h('div', { class: 'card' }, items.map((x) => {
      const since = x.daysSince === null ? 'Jamais faite' : x.daysSince === 0 ? "Faite aujourd'hui" : x.daysSince === 1 ? 'Faite hier' : `Il y a ${x.daysSince} jours`;
      const fill = x.daysSince === null ? 1 : Math.min(x.daysSince / Math.max(x.interval, 1) / 2, 1);
      const who = x.last?.memberId ? member(x.last.memberId)?.name : null;
      return h('div', { class: 'list-row' },
        h('div', { style: 'font-size:24px;width:32px;text-align:center' }, x.chore.icon),
        h('div', { class: 'grow' },
          h('div', { class: 'bold' }, x.chore.title),
          h('div', { class: 'small', style: `color:${colors[x.level]}` }, since, who ? h('span', { class: 'muted' }, ` · ${who}`) : null),
          h('div', { class: 'gauge' }, h('div', { style: `width:${fill * 100}%;background:${colors[x.level]}` }))),
        x.chore.freq === 'onDemand'
          ? h('button', { class: 'pill-btn', style: 'margin-right:6px', onclick: () => openSheet({ type: 'urgent', choreId: x.chore.id, plain: true }) }, 'Planifier')
          : h('button', { class: 'round-btn', 'aria-label': 'Urgent', style: 'width:38px;height:38px;font-size:16px;margin-right:6px', onclick: () => openSheet({ type: 'urgent', choreId: x.chore.id }) }, '🚨'),
        h('button', { class: 'pill-btn', onclick: () => openSheet({ type: 'didit', choreId: x.chore.id }) }, 'Fait…'));
    })));
}

function choreList() {
  return h('div', { class: 'stack' },
    h('button', { class: 'primary-btn', onclick: () => openSheet({ type: 'chore', draft: newChore() }) }, '+ Nouvelle tâche'),
    h('div', { class: 'card' }, state.chores.map((c) => h('button', {
      class: 'list-row', style: `width:100%;text-align:left;${c.active ? '' : 'opacity:.45'}`,
      onclick: () => openSheet({ type: 'chore', draft: structuredClone(c) }),
    },
    h('div', { style: 'font-size:24px;width:32px;text-align:center' }, c.icon),
    h('div', { class: 'grow' },
      h('div', { class: 'bold' }, c.title),
      h('div', { class: 'small muted' }, E.frequencyText(c))),
    h('div', { class: 'tiny muted' }, { fixed: 'Fixe', preferred: 'Préféré', auto: 'Auto', together: 'À deux' }[c.mode]),
    h('span', { class: 'muted' }, '›')))));
}

function newChore() {
  return {
    id: E.uid(), title: '', icon: '🧹', duration: 20, effort: 1, freq: 'perWeek', times: 1, days: [],
    weekInterval: 2, weekOffset: 0, monthInterval: 1, monthOffset: 0, peakMonths: [],
    eligible: [], active: true, mode: 'auto', ownerId: null, afterId: null, samePerson: false, rooms: [], isNew: true,
  };
}

// ============ Réglages ============

function renderSettings() {
  const m = me();
  const adults = state.members.filter((x) => x.isAdult);
    const oneOff = state.commitments.filter((c) => c.oneOffStart);
  const syncInfo = Sync.status();
  const card = (title, ...kids) => h('div', null, h('div', { class: 'small muted bold', style: 'margin:0 4px 8px;text-transform:uppercase' }, title), h('div', { class: 'card' }, kids));

  return h('div', { class: 'stack' },
    h('div', { class: 'title1', style: 'margin-top:8px' }, 'Réglages'),

    Sync.userEmail() ? card('Compte',
      h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'small muted' }, 'Connecté avec'), h('div', { class: 'bold' }, Sync.userEmail())),
        h('button', { class: 'pill-btn', onclick: () => { if (confirm('Se déconnecter de FamilyFlow sur cet iPhone ?')) Sync.signOut(); } }, 'Se déconnecter'))) : null,

    card('Cet appareil',
      h('div', { class: 'field' }, h('label', null, 'Cet iPhone est à'),
        h('select', { onchange: (e) => { localStorage.setItem(KEY.me, e.target.value); render(); } },
          h('option', { value: '' }, 'Choisir…'),
          adults.map((a) => h('option', { value: a.id, selected: a.id === m?.id ? true : null }, a.name)))),
      h('div', { class: 'small muted' }, 'Sur l’accueil, ses tâches s’affichent avec « Toi ».')),

    card('Partage avec ' + (partner()?.name || 'l’autre adulte'), syncSection(syncInfo)),

    card('Membres',
      state.members.map((x) => h('button', { class: 'list-row', style: 'width:100%;text-align:left', onclick: () => openSheet({ type: 'member', draft: structuredClone(x) }) },
        avatar(x, 40), h('div', { class: 'grow' }, h('div', { class: 'bold' }, x.name), h('div', { class: 'small muted' }, x.isAdult ? 'Adulte' : 'Enfant')), h('span', { class: 'muted' }, '›'))),
      h('button', { class: 'ghost-btn', style: 'margin-top:10px', onclick: () => openSheet({ type: 'member', draft: { id: E.uid(), name: '', emoji: '🙂', color: '#0984E3', isAdult: true, relation: '', photo: null, relief: null, isNew: true } }) }, '+ Ajouter un membre')),

    card('Qui préfère faire quoi ?',
      h('div', { class: 'small muted', style: 'margin-bottom:10px' }, 'Refaites le choix des tâches à la Tinder, chacun sur son iPhone.'),
      h('button', { class: 'ghost-btn', onclick: () => {
        if (!confirm('Recommencer le choix des préférences pour vous deux ?')) return;
        state.prefs = {}; state.prefsDone = {}; state.prefsApplied = false; state.voteRound = (state.voteRound || 0) + 1; ui.skipVote = false; ui.voteStack = [];
        commit();
      } }, '💞  Refaire le choix des tâches'),
      h('button', { class: 'ghost-btn', style: 'margin-top:8px', onclick: () => openSheet({ type: 'dues' }) }, '📅  Prochaines échéances')),

    card('Absences et vacances',
      oneOff.map((c) => commitmentRow(c)),
      h('button', { class: 'ghost-btn', style: 'margin-top:10px', onclick: () => { const k = E.dayKey(new Date()); openSheet({ type: 'commitment', draft: { id: E.uid(), title: 'Absent', kind: 'other', memberIds: [], weekdays: [], start: 0, end: 1440, rotationWeeks: [], oneOffStart: k, oneOffEnd: k, isNew: true } }); } }, '+ Ajouter une absence'),
      h('div', { class: 'small muted', style: 'margin-top:10px' }, 'Absent : aucune tâche ces jours-là.')),

    card('Notifications', notifBlock()),

    card('Missions d’Emma',
      h('div', { class: 'small muted', style: 'margin-bottom:8px' }, `Récompense : ${state.reward?.text || ''} · ${state.reward?.goal || 20} ⭐ · ${E.starsSince(state)} ⭐ gagnées`),
      (state.missions || []).map((x) => h('button', { class: 'list-row', style: 'width:100%;text-align:left', onclick: () => openSheet({ type: 'mission', id: x.id }) },
        h('span', { style: 'font-size:22px' }, x.icon),
        h('div', { class: 'grow' }, h('div', { class: 'bold' }, x.title), h('div', { class: 'tiny muted' }, `${'⭐'.repeat(x.stars || 1)} · ${daysText(x.days)}`)),
        h('span', { class: 'muted' }, '›'))),
      h('button', { class: 'ghost-btn', style: 'margin-top:10px', onclick: () => openSheet({ type: 'mission', id: null }) }, '+ Ajouter une mission'),
      h('button', { class: 'ghost-btn', style: 'margin-top:8px', onclick: () => openSheet({ type: 'reward' }) }, '🎁  Modifier la récompense')),

    card('Mode vacances ou invités',
      (state.periods || []).filter((x) => x.to >= E.dayKey(new Date())).sort((a, b) => a.from.localeCompare(b.from)).map((x) => h('div', { class: 'list-row' },
        h('span', { style: 'font-size:22px' }, E.PERIOD_KINDS[x.kind].icon),
        h('div', { class: 'grow' }, h('div', { class: 'bold' }, E.PERIOD_KINDS[x.kind].name), h('div', { class: 'small muted' }, periodDates(x))),
        h('button', { class: 'pill-btn', onclick: () => { if (confirm('Supprimer cette période ?')) { E.removePeriod(state, x.id); replanAround(); commit(); } } }, 'Supprimer'))),
      h('button', { class: 'ghost-btn', style: 'margin-top:10px', onclick: () => openSheet({ type: 'period' }) }, '+ Vacances ou invités'),
      h('div', { class: 'small muted', style: 'margin-top:10px' }, 'Le planning s’allège tout seul pendant la période.')),

    card('Apparence',
      h('div', { class: 'field' }, h('label', null, 'Saison'),
        h('select', { onchange: (e) => { if (e.target.value) localStorage.setItem(KEY.season, e.target.value); else localStorage.removeItem(KEY.season); applyTheme(); render(); } },
          h('option', { value: '' }, 'Automatique'),
          Object.entries(SEASONS).map(([k, s]) => h('option', { value: k, selected: localStorage.getItem(KEY.season) === k ? true : null }, `${s.emoji} ${s.name}`))))),

    card('Bring!',
      h('div', { class: 'field' }, h('label', null, 'Nom du raccourci'),
        h('input', { value: localStorage.getItem(KEY.bring) || 'FamilyFlow vers Bring', onchange: (e) => localStorage.setItem(KEY.bring, e.target.value) })),
      h('button', { class: 'ghost-btn', onclick: () => openSheet({ type: 'bringHelp' }) }, 'Comment créer le raccourci')),

    card('Données',
      h('button', { class: 'ghost-btn', onclick: exportData }, '⬇️  Exporter une sauvegarde'),
      h('label', { class: 'ghost-btn', style: 'display:block;text-align:center;margin-top:8px' }, '⬆️  Importer une sauvegarde',
        h('input', { type: 'file', accept: 'application/json', style: 'display:none', onchange: importData })),
      h('button', { class: 'danger-btn', style: 'margin-top:8px', onclick: () => { if (confirm('Tout remettre à zéro sur cet iPhone ?')) { state = E.seed(); commit(); } } }, 'Remettre à zéro')),

    h('div', { class: 'tiny muted center' }, `FamilyFlow · ${APP_VERSION}`));
}

function commitmentRow(c) {
  const who = c.memberIds.map((id) => member(id)?.name).filter(Boolean).join(', ') || 'Personne';
  let when;
  if (c.oneOffStart) {
    const a = fr(E.parseDay(c.oneOffStart), { day: 'numeric', month: 'short' });
    const b = fr(E.parseDay(c.oneOffEnd || c.oneOffStart), { day: 'numeric', month: 'short' });
    when = a === b ? a : `${a} au ${b}`;
  } else {
    when = `${c.weekdays.slice().sort().map((i) => E.DAYS[i]).join(' ')} · ${timeInput(c.start).replace(':', 'h')} à ${timeInput(c.end).replace(':', 'h')}`;
    if (c.rotationWeeks.length) when += ` (S${c.rotationWeeks.join(', S')})`;
  }
  return h('button', { class: 'list-row', style: 'width:100%;text-align:left', onclick: () => openSheet({ type: 'commitment', draft: structuredClone(c) }) },
    h('div', { style: 'font-size:22px' }, c.kind === 'holiday' ? '🏖️' : c.kind === 'work' ? '💼' : '📅'),
    h('div', { class: 'grow' }, h('div', { class: 'bold' }, `${c.title} · ${who}`), h('div', { class: 'small muted' }, when)),
    h('span', { class: 'muted' }, '›'));
}

function syncSection(info) {
  if (!info.configured) {
    return h('div', { class: 'small muted' }, 'La synchro n’est pas encore configurée. Suis la partie Firebase du guide, puis recharge la page.');
  }
  return h('div', { class: 'stack', style: 'gap:10px' },
    h('div', { class: 'row' },
      h('div', { class: 'grow' }, h('div', { class: 'bold' }, info.label), h('div', { class: 'small muted' }, info.detail)),
      h('span', null, info.ok ? '🟢' : '🟠')),
    h('div', { class: 'small muted' }, `Le foyer est lié à vos comptes : ${partner()?.name || 'l’autre adulte'} se connecte avec son identifiant sur son iPhone, et vos données sont partagées. Rien d’autre à faire.`));
}

function exportData() {
  const blob = new Blob([JSON.stringify(state)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `familyflow-${E.dayKey(new Date())}.json` });
  a.click();
}

async function importData(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const s = JSON.parse(await file.text());
    if (s.version !== 1 && s.version !== 2) throw new Error();
    state = withoutWork(s);
    commit();
    toast('Sauvegarde importée');
  } catch {
    toast('Fichier illisible');
  }
}

// ============ Contenu des feuilles ============

function renderSheet() {
  const s = ui.sheet;
  if (!s) return null;
  switch (s.type) {
    case 'task': return taskSheet(s);
    case 'relief': return reliefSheet();
    case 'note': return noteSheet(s);
    case 'didit': return diditSheet(s);
    case 'menus': return menusSheet(s);
    case 'bring': return bringSheet(s);
    case 'bringHelp': return bringHelpSheet();
    case 'bilan': return bilanSheet(s);
    case 'chore': return choreSheet(s);
    case 'member': return memberSheet(s);
    case 'commitment': return commitmentSheet(s);
    case 'whoami': return whoamiSheet();
    case 'prefsResult': return prefsResultSheet(s);
    case 'dues': return duesSheet(s);
    case 'urgent': return urgentSheet(s);
    case 'period': return periodSheet(s);
    case 'mission': return missionSheet(s);
    case 'reward': return rewardSheet(s);
    case 'weather': return weatherSheet(s);
    case 'dish': return dishSheet(s);
    default: return null;
  }
}

function taskSheet(s) {
  const t = state.planned[s.id];
  if (!t) return null;
  const assign = (id) => {
    if (id === 'both') { t.memberId = null; t.sharedIds = state.members.filter((m) => m.isAdult).map((m) => m.id); }
    else { t.memberId = id; t.sharedIds = []; }
    t.manual = true;
    t.conflict = false;
    ui.sheet = null;
    commit();
  };
  return sheetFrame(t.title, h('div', { class: 'stack' },
    h('div', { class: 'card center' }, h('div', { style: 'font-size:44px' }, t.icon),
      h('div', { class: 'muted' }, `${cap(fr(E.parseDay(t.date), { weekday: 'long', day: 'numeric', month: 'long' }))}`),
      h('div', { class: 'bold', style: 'margin-top:4px' }, taskLabel(t))),
    h('div', { class: 'card' },
      h('div', { class: 'small muted bold', style: 'margin-bottom:6px' }, 'ATTRIBUER À'),
      state.members.map((m) => h('button', { class: 'list-row', style: 'width:100%;text-align:left', onclick: () => assign(m.id) },
        avatar(m), h('div', { class: 'grow bold' }, m.name), t.memberId === m.id ? h('span', { style: 'color:var(--accent)' }, '✓') : null)),
      h('button', { class: 'list-row', style: 'width:100%;text-align:left', onclick: () => assign('both') },
        avatar(null), h('div', { class: 'grow bold' }, 'Tous les deux'), (t.sharedIds || []).length ? h('span', { style: 'color:var(--accent)' }, '✓') : null)),
    swapButton(t),
    !t.done && !t.urgent ? h('button', { class: 'ghost-btn', style: 'color:var(--red)', onclick: () => makeUrgent(t) },
      t.date === E.dayKey(new Date()) ? '🚨  Marquer urgent' : '🚨  Urgent : la faire aujourd’hui') : null,
    rescheduleCard(t),
    roomCard(t),
    t.title.toLowerCase().includes('liste de courses')
      ? h('button', { class: 'primary-btn', onclick: () => openSheet({ type: 'bring' }) }, '🛒  Envoyer à Bring!') : null,
    h('button', { class: t.done ? 'ghost-btn' : 'primary-btn', onclick: () => { ui.sheet = null; toggleTask(t.id); } }, t.done ? 'Décocher' : '✓  C’est fait')));
}

/** Reprogrammer : un autre jour, en un geste. */
function rescheduleCard(t) {
  const move = (key) => {
    if (!key || key === t.date) return;
    const copy = E.moveTask(state, t.id, key);
    if (!copy) return;
    ui.sheet = null;
    ui.day = key;
    const d = E.parseDay(key);
    ui.week = E.startOfWeek(d);
    commit();
    toast(`Déplacée à ${fr(d, { weekday: 'long', day: 'numeric' })}`);
  };
  const today = E.dayKey(new Date());
  const from = t.date > today ? E.parseDay(t.date) : new Date();
  const options = [];
  if (t.date !== today) options.push([today, "Aujourd'hui"]);
  for (let i = 1; i <= 3; i++) {
    const d = E.addDays(from, i);
    options.push([E.dayKey(d), i === 1 && E.dayKey(from) === today ? 'Demain' : cap(fr(d, { weekday: 'short', day: 'numeric' }))]);
  }
  return h('div', { class: 'card' },
    h('div', { class: 'small muted bold', style: 'margin-bottom:8px' }, 'REPROGRAMMER'),
    h('div', null, options.map(([k, text]) => h('button', { class: 'chip', onclick: () => move(k) }, text))),
    h('div', { class: 'row', style: 'margin-top:6px' },
      h('span', { class: 'small muted' }, 'Autre jour'),
      h('input', { type: 'date', min: today, value: t.date, onchange: (e) => move(e.target.value) })));
}

/** Endroit : la pièce concernée par la tâche. */
function roomCard(t) {
  const chore = state.chores.find((c) => c.id === t.choreId);
  const current = t.title.includes(' · ') ? t.title.split(' · ').slice(1).join(' · ') : '';
  const presets = ['Pièce à vivre', 'Bureau', 'Chambre', 'Chambre des filles', 'Cuisine', 'Salle de bain', 'Entrée', 'Couloir'];
  const rooms = [...new Set([...(chore?.rooms || []), ...presets, ...(current ? [current] : [])])];
  const pick = (room) => {
    E.setRoom(state, t.id, room === current ? '' : room);
    commit();
  };
  return h('div', { class: 'card' },
    h('div', { class: 'small muted bold', style: 'margin-bottom:8px' }, 'ENDROIT'),
    h('div', null, rooms.map((r) => h('button', { class: `chip${r === current ? ' on' : ''}`, onclick: () => pick(r) }, r))),
    h('input', { placeholder: 'Autre endroit, puis Entrée', style: 'margin-top:4px',
      onkeydown: (e) => { if (e.key === 'Enter' && e.target.value.trim()) { E.setRoom(state, t.id, e.target.value.trim()); commit(); } } }),
    h('div', { class: 'tiny muted', style: 'margin-top:8px' }, 'Seulement pour ce jour. Pour changer les pièces de toutes les semaines, va dans Suivi > Réglages.'));
}

function reliefSheet() {
  const opt = (icon, text, sub, fn) => h('button', { class: 'list-row', style: 'width:100%;text-align:left', onclick: fn },
    h('div', { style: 'font-size:24px' }, icon), h('div', { class: 'grow' }, h('div', { class: 'bold' }, text), h('div', { class: 'small muted' }, sub)));
  return sheetFrame('Semaine chargée', h('div', { class: 'stack' },
    h('div', { class: 'card' },
      opt('🐢', 'Alléger 3 jours', 'Environ moitié moins de tâches', () => setRelief('light', 3)),
      opt('🐢', 'Alléger 7 jours', 'Environ moitié moins de tâches', () => setRelief('light', 7))),
    h('div', { class: 'card' },
      opt('🛌', "Pause aujourd'hui", 'Malade ou absent : aucune tâche', () => setRelief('pause', 1)),
      opt('🛌', 'Pause 3 jours', 'Même les tâches fixes passent à l’autre', () => setRelief('pause', 3)),
      opt('🛌', 'Pause 7 jours', 'Même les tâches fixes passent à l’autre', () => setRelief('pause', 7))),
    me()?.relief ? h('button', { class: 'ghost-btn', onclick: () => setRelief(null, 0) }, 'Revenir à la normale') : null));
}

function noteSheet(s) {
  const d = s.draft;
  const p = partner();
  const seg = (k, text) => h('button', { class: d.target === k ? 'on' : '', onclick: () => { d.target = k; render(); } }, text);
  const save = () => {
    if (!d.text.trim()) return toast('Écris ce qu’il faut faire');
    const n = { id: E.uid(), text: d.text.trim(), detail: d.detail.trim(), authorId: me()?.id || null,
      memberId: d.target === 'me' ? me()?.id || null : d.target === 'partner' ? p?.id || null : null,
      shared: d.target === 'both', due: d.due || null, createdAt: new Date().toISOString(), done: false, doneAt: null, doneBy: null };
    state.notes[n.id] = n;
    ui.sheet = null;
    commit();
  };
  return sheetFrame('Nouvelle note', h('div', null,
    h('div', { class: 'field' }, h('label', null, 'Ce qu’il faut faire'),
      h('input', { value: d.text, placeholder: 'Changer l’ampoule du couloir', oninput: (e) => { d.text = e.target.value; } })),
    h('div', { class: 'field' }, h('label', null, 'Précision (facultatif)'),
      h('textarea', { value: d.detail, placeholder: 'Ampoule E27 dans le placard', oninput: (e) => { d.detail = e.target.value; } })),
    h('div', { class: 'field' }, h('label', null, 'Pour qui ?'),
      h('div', { class: 'seg' }, seg('me', 'Moi'), seg('partner', p?.name || 'L’autre'), seg('both', 'À deux'), seg('anyone', 'Libre'))),
    h('div', { class: 'field' }, h('label', null, 'Pour un jour précis (facultatif)'),
      h('input', { type: 'date', value: d.due, min: E.dayKey(new Date()), onchange: (e) => { d.due = e.target.value; } })),
    h('button', { class: 'primary-btn', onclick: save }, 'Ajouter la note')), { done: save, doneLabel: 'Ajouter' });
}

/** Enregistre la dernière fois, puis recalcule la semaine concernée et la semaine en cours. */
function saveLastDone(choreId, dateKeyStr, memberId) {
  E.recordLastDone(state, choreId, dateKeyStr, memberId);
  const thisWeek = E.startOfWeek(new Date());
  const thatWeek = E.startOfWeek(E.parseDay(dateKeyStr));
  if (E.dayKey(thatWeek) !== E.dayKey(thisWeek)) E.applyDoneLogs(state, thatWeek);
  E.replan(state, thisWeek);
  const next = E.addDays(thisWeek, 7);
  if (E.tasksInWeek(state, next).length) E.replan(state, next);
}

function lastDoneText(choreId) {
  const log = state.doneLogs?.[choreId];
  const x = E.tracking(state).find((i) => i.chore.id === choreId);
  const when = x?.last ? cap(fr(x.last.date, { weekday: 'long', day: 'numeric', month: 'long' })) : null;
  const who = x?.last?.memberId ? member(x.last.memberId)?.name : null;
  return when ? `${when}${who ? ` · ${who}` : ''}` : (log ? '' : 'Pas encore indiquée');
}

function diditSheet(s) {
  const c = state.chores.find((x) => x.id === s.choreId);
  const today = E.dayKey(new Date());
  s.date ??= today;
  const day = (offset) => E.dayKey(E.addDays(new Date(), -offset));
  const chip = (k, text) => h('button', { class: `chip${s.date === k ? ' on' : ''}`, onclick: () => { s.date = k; render(); } }, text);
  const log = (memberId) => {
    saveLastDone(s.choreId, s.date, memberId);
    ui.sheet = null;
    commit();
    toast('C’est noté, le planning suit');
  };
  return sheetFrame(c?.title || 'Dernière fois', h('div', { class: 'stack' },
    h('div', { class: 'card' },
      h('div', { class: 'small muted bold', style: 'margin-bottom:8px' }, 'QUAND ?'),
      h('div', null, chip(today, "Aujourd'hui"), chip(day(1), 'Hier'), chip(day(2), 'Avant-hier')),
      h('div', { class: 'row', style: 'margin-top:6px' }, h('span', { class: 'small muted' }, 'Autre date'),
        h('input', { type: 'date', max: today, value: s.date, onchange: (e) => { if (e.target.value) { s.date = e.target.value; render(); } } }))),
    h('div', { class: 'card' },
      h('div', { class: 'small muted bold', style: 'margin-bottom:6px' }, 'QUI L’A FAIT ?'),
      state.members.map((m) => h('button', { class: 'list-row', style: 'width:100%;text-align:left', onclick: () => log(m.id) }, avatar(m), h('div', { class: 'grow bold' }, m.name)))),
    h('div', { class: 'tiny muted center' }, 'L’app s’en sert pour le prochain passage et pour le tour de rôle.')));
}

function menusSheet(s) {
  const ws = E.parseDay(s.week);
  const recent = [...new Set(Object.entries(state.meals).sort((a, b) => b[0].localeCompare(a[0])).map(([, v]) => v))].slice(0, 30);
  const setMeal = (key, value) => {
    const v = value.trim();
    if (v) state.meals[key] = v; else delete state.meals[key];
    E.stamp(state, 'mealStamp', key);
    const limit = E.dayKey(E.addDays(new Date(), -90));
    for (const k of Object.keys(state.meals)) if (k < limit) delete state.meals[k];
    for (const k of Object.keys(state.mealStamp || {})) if (k < limit) delete state.mealStamp[k];
    commitSilent();
  };
  return sheetFrame('Menus', h('div', { class: 'stack' },
    h('datalist', { id: 'dishes' }, recent.map((d) => h('option', { value: d }))),
    h('div', { class: 'card tight row' },
      h('button', { class: 'round-btn', onclick: () => { s.week = E.dayKey(E.addDays(ws, -7)); render(); } }, '‹'),
      h('div', { class: 'center bold', style: 'flex:1' }, `Semaine du ${fr(ws, { day: 'numeric', month: 'long' })}`),
      h('button', { class: 'round-btn', onclick: () => { s.week = E.dayKey(E.addDays(ws, 7)); render(); } }, '›')),
    [0, 1, 2, 3, 4, 5, 6].map((i) => {
      const d = E.addDays(ws, i);
      const k = E.dayKey(d);
      const isToday = k === E.dayKey(new Date());
      return h('div', { class: 'card tight' },
        h('div', { class: 'bold', style: `margin-bottom:8px;${isToday ? 'color:var(--accent)' : ''}` }, cap(fr(d, { weekday: 'long', day: 'numeric' }))),
        h('div', { class: 'row', style: 'margin-bottom:8px' }, h('span', null, '☀️'),
          h('input', { list: 'dishes', placeholder: 'Midi (si repas à la maison)', value: state.meals[`${k}|lunch`] || '', onchange: (e) => { setMeal(`${k}|lunch`, e.target.value); render(); } }),
          ingredientsBtn(state.meals[`${k}|lunch`], s.week)),
        h('div', { class: 'row' }, h('span', null, '🌙'),
          h('input', { list: 'dishes', placeholder: 'Dîner', value: state.meals[`${k}|dinner`] || '', onchange: (e) => { setMeal(`${k}|dinner`, e.target.value); render(); } }),
          ingredientsBtn(state.meals[`${k}|dinner`], s.week)));
    }),
    h('button', { class: 'primary-btn', onclick: () => openSheet({ type: 'bring', week: s.week }) }, '🛒  Courses de la semaine vers Bring!')));
}

const dishKey = (name) => String(name || '').trim().toLowerCase();
const dishItems = (name) => state.dishes?.[dishKey(name)]?.items || [];

function ingredientsBtn(name, week) {
  if (!name) return null;
  const n = dishItems(name).length;
  return h('button', { class: 'pill-btn', style: `white-space:nowrap;${n ? '' : 'color:var(--accent)'}`, 'aria-label': 'Ingrédients',
    onclick: () => openSheet({ type: 'dish', name, week }) }, n ? `🧾 ${n}` : '🧾 +');
}

function dishSheet(s) {
  s.text ??= dishItems(s.name).join('\n');
  const back = () => { ui.sheet = { type: 'menus', week: s.week }; render(); };
  const save = () => {
    const items = [...new Set(s.text.split(/[\n,;]/).map((x) => x.trim()).filter(Boolean))];
    state.dishes ??= {};
    if (items.length) state.dishes[dishKey(s.name)] = { name: s.name.trim(), items };
    else delete state.dishes[dishKey(s.name)];
    E.stamp(state, 'dishStamp', dishKey(s.name));
    commitSilent();
    toast(items.length ? 'Ingrédients enregistrés' : 'Ingrédients effacés');
    back();
  };
  return sheetFrame(s.name, h('div', { class: 'stack' },
    h('div', { class: 'muted center' }, 'À noter une seule fois : la prochaine fois que ce plat est au menu, ses ingrédients partent dans la liste de courses.'),
    h('div', { class: 'field' }, h('label', null, 'Ingrédients'),
      h('textarea', { value: s.text, placeholder: 'Pâtes\nLardons\nCrème\nParmesan', style: 'min-height:180px', oninput: (e) => { s.text = e.target.value; } })),
    h('div', { class: 'small muted' }, 'Un ingrédient par ligne. Laisse vide les basiques que tu as toujours (sel, huile).'),
    h('button', { class: 'primary-btn', onclick: save }, 'Enregistrer'),
    h('button', { class: 'ghost-btn', onclick: back }, 'Retour aux menus')), { done: save, doneLabel: 'OK' });
}

function bringSheet(s) {
  s.text ??= '';
  const ws = s.week ? E.parseDay(s.week) : E.startOfWeek(new Date());
  const week = [];
  const fromDishes = [];
  const noIngr = [];
  for (let i = 0; i < 7; i++) {
    const k = E.dayKey(E.addDays(ws, i));
    for (const kind of ['lunch', 'dinner']) {
      const dish = state.meals[`${k}|${kind}`];
      if (!dish) continue;
      week.push(`${E.DAYS[i]} ${kind === 'lunch' ? 'midi' : 'soir'} : ${dish}`);
      const its = dishItems(dish);
      if (!its.length && !noIngr.includes(dish)) noIngr.push(dish);
      for (const it of its) if (!fromDishes.some((x) => x.toLowerCase() === it.toLowerCase())) fromDishes.push(it);
    }
  }
  s.off ??= {};
  const extra = () => s.text.split(/[\n,;]/).map((x) => x.trim()).filter(Boolean);
  const items = () => [...fromDishes.filter((x) => !s.off[x]), ...extra()];
  const send = () => {
    const list = items();
    if (!list.length) return toast('Ajoute au moins un article');
    const name = localStorage.getItem(KEY.bring) || 'FamilyFlow vers Bring';
    const url = `shortcuts://run-shortcut?name=${encodeURIComponent(name)}&input=text&text=${encodeURIComponent(list.join('\n'))}`;
    ui.sheet = null;
    render();
    window.location.href = url;
  };
  return sheetFrame('Envoyer à Bring!', h('div', null,
    week.length ? h('div', { class: 'card tight', style: 'margin-bottom:14px' }, h('div', { class: 'small muted bold' }, `MENUS DE LA SEMAINE DU ${fr(ws, { day: 'numeric', month: 'long' }).toUpperCase()}`), week.map((w) => h('div', { class: 'small', style: 'margin-top:4px' }, w))) : null,
    fromDishes.length ? h('div', { class: 'card tight', style: 'margin-bottom:14px' },
      h('div', { class: 'small muted bold', style: 'margin-bottom:8px' }, 'INGRÉDIENTS DES MENUS'),
      h('div', { class: 'tiny muted', style: 'margin-bottom:8px' }, 'Touche ce que tu as déjà pour le retirer.'),
      h('div', null, fromDishes.map((x) => h('button', { class: `chip${s.off[x] ? '' : ' on'}`, onclick: () => { s.off[x] = !s.off[x]; render(); } }, s.off[x] ? x : `✓ ${x}`)))) : null,
    noIngr.length ? h('div', { class: 'tiny muted', style: 'margin:-6px 4px 14px' }, `Sans ingrédients notés : ${noIngr.join(', ')}. Ajoute-les depuis les menus avec 🧾.`) : null,
    h('div', { class: 'field' }, h('label', null, fromDishes.length ? 'Autres articles' : 'À acheter'),
      h('textarea', { value: s.text, placeholder: 'Lait, œufs, tomates…', oninput: (e) => { s.text = e.target.value; } })),
    h('div', { class: 'small muted', style: 'margin-bottom:14px' }, 'Un article par ligne ou séparés par des virgules.'),
    h('button', { class: 'primary-btn', onclick: send }, 'Envoyer')), { done: send, doneLabel: 'Envoyer' });
}

function bringHelpSheet() {
  const name = localStorage.getItem(KEY.bring) || 'FamilyFlow vers Bring';
  const steps = [
    `Ouvre l’app Raccourcis, touche + et nomme le raccourci « ${name} ».`,
    'Ajoute l’action « Diviser le texte », réglée sur « Nouvelles lignes ». Elle prend l’entrée du raccourci.',
    'Ajoute « Répéter avec chaque élément ».',
    'Dans la boucle, ajoute l’action Bring! « Ajouter à la liste », avec « Élément répété » comme article.',
    'Dans les réglages du raccourci, active « Recevoir du texte ».',
  ];
  return sheetFrame('Raccourci Bring!', h('div', { class: 'card' },
    steps.map((t, i) => h('div', { class: 'list-row', style: 'align-items:flex-start' },
      h('div', { class: 'avatar', style: 'width:28px;height:28px;font-size:14px;background:var(--accent);color:#fff;font-weight:800' }, i + 1),
      h('div', { class: 'grow' }, t)))));
}

function bilanSheet(s) {
  const ws = E.addDays(E.startOfWeek(new Date()), s.week ? -7 : 0);
  const st = E.stats(state, ws);
  const adults = st.filter((x) => x.member.isAdult);
  const total = Math.max(1, adults.reduce((n, x) => n + x.count, 0));
  const seg = (v, text) => h('button', { class: (s.week || 0) === v ? 'on' : '', onclick: () => { s.week = v; render(); } }, text);
  return sheetFrame('Bilan', h('div', { class: 'stack' },
    h('div', { class: 'seg' }, seg(0, 'Cette semaine'), seg(1, 'Semaine dernière')),
    h('div', { class: 'card' },
      h('div', { class: 'title3' }, 'Part de chacun'),
      h('div', { style: 'display:flex;height:18px;border-radius:10px;overflow:hidden;margin:14px 0' },
        adults.map((x) => h('div', { style: `width:${(x.count / total) * 100}%;background:${col(x.member.color)}` }))),
      adults.map((x) => h('div', { class: 'list-row' }, avatar(x.member, 30), h('div', { class: 'grow bold' }, x.member.name),
        h('div', null, `${Math.round((x.count / total) * 100)} % · ${x.count} tâches`)))),
    h('div', { class: 'card' },
      h('div', { class: 'title3' }, 'Tâches validées'),
      st.filter((x) => x.count).map((x) => h('div', { style: 'margin-top:12px' },
        h('div', { class: 'row' }, avatar(x.member, 28), h('div', { class: 'grow bold' }, x.member.name), h('div', { class: 'muted' }, `${x.doneCount} / ${x.count}`)),
        h('div', { class: 'bar' }, h('div', { style: `width:${(x.doneCount / x.count) * 100}%;background:${col(x.member.color)}` })))))));
}

function chips(items, isOn, toggle) {
  return h('div', null, items.map(([value, text]) => h('button', { class: `chip${isOn(value) ? ' on' : ''}`, onclick: () => toggle(value) }, text)));
}

function choreSheet(s) {
  const d = s.draft;
  const toggleIn = (arr, v) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const rerender = () => render();
  const dayChips = chips(E.DAYS.map((t, i) => [i, t]), (i) => d.days.includes(i), (i) => { d.days = toggleIn(d.days, i); rerender(); });
  const seg = (k, text) => h('button', { class: d.mode === k ? 'on' : '', onclick: () => { d.mode = k; rerender(); } }, text);
  const roomPresets = ['Pièce à vivre', 'Bureau', 'Chambre', 'Chambre des filles', 'Cuisine', 'Salle de bain', 'Entrée', 'Couloir'];
  const rooms = [...new Set([...roomPresets, ...d.rooms])];
  const save = () => {
    if (!d.title.trim()) return toast('Donne un nom à la tâche');
    const { isNew, ...clean } = d;
    clean.title = clean.title.trim();
    clean.duration = Math.max(5, Number(clean.duration) || 5);
    const i = state.chores.findIndex((c) => c.id === clean.id);
    if (i >= 0) state.chores[i] = clean; else state.chores.push(clean);
    E.replan(state, E.startOfWeek(new Date()));
    ui.sheet = null;
    commit();
    toast('Planning mis à jour');
  };
  const remove = () => {
    if (!confirm('Supprimer cette tâche de la liste ?')) return;
    state.chores = state.chores.filter((c) => c.id !== d.id).map((c) => (c.afterId === d.id ? { ...c, afterId: null, freq: c.freq === 'sameAsAfter' ? 'perWeek' : c.freq } : c));
    E.replan(state, E.startOfWeek(new Date()));
    ui.sheet = null;
    commit();
  };
  const freqLabels = { daily: 'Chaque jour', perWeek: 'X fois par semaine', days: 'Jours précis', everyNWeeks: 'Toutes les N semaines', monthly: 'Tous les N mois', monthDay: 'Chaque mois à date fixe', everyNDays: 'Tous les N jours', yearly: 'Une fois par an', onDemand: 'À la demande', sameAsAfter: 'Enchaînée (mêmes jours qu’une autre)' };
  const modeHelp = {
    fixed: 'Toujours la même personne. Jamais transférée, sauf en cas de pause.',
    preferred: 'Cette personne passe en priorité. Si sa journée est trop chargée, la tâche va à l’autre.',
    auto: 'Le moteur choisit selon le temps libre et la charge de chacun.',
    together: 'Pour vous deux : l’un, l’autre ou ensemble. Pas d’alternance, le premier dispo s’en charge.',
  };

  return sheetFrame(d.isNew ? 'Nouvelle tâche' : 'Modifier', h('div', null,
    h('div', { class: 'row', style: 'margin-bottom:14px' },
      h('input', { value: d.icon, style: 'width:64px;text-align:center;font-size:24px', maxlength: 4, oninput: (e) => { d.icon = e.target.value; } }),
      h('input', { value: d.title, placeholder: 'Nom de la tâche', oninput: (e) => { d.title = e.target.value; } })),
    h('div', { class: 'switch' }, h('span', null, 'Active'), h('input', { type: 'checkbox', checked: d.active, onchange: (e) => { d.active = e.target.checked; } })),
    h('div', { class: 'switch' }, h('span', null, '🌧️ Dehors : reportée s’il pleut'), h('input', { type: 'checkbox', checked: !!d.outdoor, onchange: (e) => { d.outdoor = e.target.checked; } })),

    d.isNew ? null : h('div', { class: 'field' }, h('label', null, 'Dernière fois'),
      h('div', { class: 'row' },
        h('div', { class: 'grow' }, lastDoneText(d.id)),
        h('button', { class: 'pill-btn', onclick: () => {
          // on garde les changements en cours de la fiche, puis on ouvre "Dernière fois"
          const i = state.chores.findIndex((c) => c.id === d.id);
          if (i >= 0 && d.title.trim()) { const { isNew, ...clean } = d; state.chores[i] = clean; }
          openSheet({ type: 'didit', choreId: d.id });
        } }, 'Indiquer'))),
    h('div', { class: 'field' }, h('label', null, 'Catégorie'),
      h('select', { onchange: (e) => { d.category = e.target.value || null; } },
        h('option', { value: '', selected: d.category ? null : true }, `Automatique (${E.CATEGORIES.find(([k]) => k === E.categoryOf({ ...d, category: null }))?.[2] || 'Autres'})`),
        E.CATEGORIES.map(([k, icon, name]) => h('option', { value: k, selected: d.category === k ? true : null }, `${icon} ${name}`)))),
    h('div', { class: 'field' }, h('label', null, 'Rythme'),
      h('select', { onchange: (e) => { d.freq = e.target.value; rerender(); } },
        Object.entries(freqLabels).map(([k, t]) => h('option', { value: k, selected: d.freq === k ? true : null }, t)))),
    d.freq === 'perWeek' ? h('div', { class: 'field' }, h('label', null, 'Fois par semaine'),
      h('input', { type: 'number', min: 1, max: 7, value: d.times, onchange: (e) => { d.times = Math.min(7, Math.max(1, Number(e.target.value) || 1)); } })) : null,
    d.freq === 'everyNWeeks' ? h('div', { class: 'row', style: 'margin-bottom:14px' },
      h('div', { class: 'field', style: 'flex:1;margin:0' }, h('label', null, 'Toutes les'), h('input', { type: 'number', min: 2, max: 8, value: d.weekInterval, onchange: (e) => { d.weekInterval = Math.max(2, Number(e.target.value) || 2); } })),
      h('div', { class: 'field', style: 'flex:1;margin:0' }, h('label', null, 'Décalage (sem.)'), h('input', { type: 'number', min: 0, max: 7, value: d.weekOffset, onchange: (e) => { d.weekOffset = Math.max(0, Number(e.target.value) || 0); } }))) : null,
    d.freq === 'monthly' ? h('div', null,
      h('div', { class: 'field' }, h('label', null, 'Tous les N mois'), h('input', { type: 'number', min: 1, max: 12, value: d.monthInterval, onchange: (e) => { d.monthInterval = Math.max(1, Number(e.target.value) || 1); } })),
      h('div', { class: 'field' }, h('label', null, 'Mois renforcés : 2 fois dans le mois'),
        chips(E.MONTHS.map((t, i) => [i + 1, t]), (m) => d.peakMonths.includes(m), (m) => { d.peakMonths = toggleIn(d.peakMonths, m); rerender(); }))) : null,
    d.freq === 'monthDay' ? h('div', { class: 'field' }, h('label', null, 'Le … du mois'),
      h('input', { type: 'number', min: 1, max: 28, value: d.monthDay || 1, onchange: (e) => { d.monthDay = Math.min(28, Math.max(1, Number(e.target.value) || 1)); } })) : null,
    d.freq === 'everyNDays' ? h('div', { class: 'field' }, h('label', null, 'Tous les … jours'),
      h('input', { type: 'number', min: 2, max: 14, value: d.dayInterval || 2, onchange: (e) => { d.dayInterval = Math.min(14, Math.max(2, Number(e.target.value) || 2)); } })) : null,
    d.freq === 'onDemand' ? h('div', { class: 'small muted', style: 'margin-bottom:14px' }, 'Jamais planifiée toute seule. Dans l’onglet Tâches, touche « À faire » quand il faut la faire.') : null,
    d.freq === 'yearly' ? h('div', { class: 'row', style: 'margin-bottom:14px' },
      h('div', { class: 'field', style: 'flex:1;margin:0' }, h('label', null, 'Jour'),
        h('input', { type: 'number', min: 1, max: 31, value: Number((d.yearDate || '09-01').slice(3)), onchange: (e) => {
          const dd = Math.min(31, Math.max(1, Number(e.target.value) || 1));
          d.yearDate = `${(d.yearDate || '09-01').slice(0, 2)}-${String(dd).padStart(2, '0')}`; } })),
      h('div', { class: 'field', style: 'flex:2;margin:0' }, h('label', null, 'Mois'),
        h('select', { onchange: (e) => { d.yearDate = `${String(Number(e.target.value)).padStart(2, '0')}-${(d.yearDate || '09-01').slice(3)}`; } },
          E.MONTHS_LONG.map((t, i) => h('option', { value: i + 1, selected: Number((d.yearDate || '09-01').slice(0, 2)) === i + 1 ? true : null }, t))))) : null,
    ['days', 'everyNWeeks', 'monthly'].includes(d.freq) ? h('div', { class: 'field' }, h('label', null, d.freq === 'monthly' ? 'Le 1er… du mois' : 'Jours'), dayChips) : null,
    h('div', { class: 'field' }, h('label', null, d.freq === 'sameAsAfter' ? 'Les mêmes jours que' : 'Après la tâche (même jour)'),
      h('select', { onchange: (e) => { d.afterId = e.target.value || null; rerender(); } },
        h('option', { value: '' }, 'Aucune'),
        state.chores.filter((c) => c.id !== d.id).map((c) => h('option', { value: c.id, selected: d.afterId === c.id ? true : null }, `${c.icon} ${c.title}`)))),
    d.afterId ? h('div', { class: 'switch' }, h('span', null, 'Même personne, dans la foulée'), h('input', { type: 'checkbox', checked: d.samePerson, onchange: (e) => { d.samePerson = e.target.checked; } })) : null,

    h('div', { class: 'row', style: 'margin:6px 0 14px' },
      h('div', { class: 'field', style: 'flex:1;margin:0' }, h('label', null, 'Effort'),
        h('select', { onchange: (e) => { d.effort = Number(e.target.value); } },
          [[1, 'Léger'], [2, 'Moyen'], [3, 'Costaud']].map(([v, t]) => h('option', { value: v, selected: d.effort === v ? true : null }, t))))),

    h('div', { class: 'field' }, h('label', null, 'Pièces (une par passage, à tour de rôle)'),
      chips(rooms.map((r) => [r, r]), (r) => d.rooms.includes(r), (r) => { d.rooms = toggleIn(d.rooms, r); rerender(); }),
      h('input', { placeholder: 'Autre pièce, puis Entrée', onkeydown: (e) => { if (e.key === 'Enter' && e.target.value.trim()) { d.rooms = [...new Set([...d.rooms, e.target.value.trim()])]; rerender(); } } })),

    h('div', { class: 'field' }, h('label', null, 'Attribution'),
      h('div', { class: 'seg' }, seg('fixed', 'Fixe'), seg('preferred', 'Préféré'), seg('auto', 'Auto'), seg('together', 'À deux')),
      h('div', { class: 'small muted' }, modeHelp[d.mode])),
    d.mode === 'fixed' || d.mode === 'preferred' ? h('div', { class: 'field' }, h('label', null, d.mode === 'fixed' ? 'Responsable' : 'Personne préférée'),
      h('select', { onchange: (e) => { d.ownerId = e.target.value || null; } },
        h('option', { value: '' }, 'Choisir…'),
        state.members.map((m) => h('option', { value: m.id, selected: d.ownerId === m.id ? true : null }, m.name)))) : null,
    h('div', { class: 'field' }, h('label', null, 'Qui peut la faire ? (vide = les adultes)'),
      chips(state.members.map((m) => [m.id, `${m.emoji} ${m.name}`]), (id) => d.eligible.includes(id), (id) => { d.eligible = toggleIn(d.eligible, id); rerender(); })),

    h('button', { class: 'primary-btn', onclick: save }, 'Enregistrer'),
    d.isNew ? null : h('button', { class: 'danger-btn', style: 'margin-top:10px', onclick: remove }, 'Supprimer la tâche')), { done: save, doneLabel: 'Enregistrer' });
}

function memberSheet(s) {
  const d = s.draft;
  const colors = ['#6C5CE7', '#FD79A8', '#FF9F68', '#00B894', '#0984E3', '#E17055', '#00CEC9', '#A29BFE'];
  const save = () => {
    if (!d.name.trim()) return toast('Donne un prénom');
    const { isNew, ...clean } = d;
    clean.name = clean.name.trim();
    const i = state.members.findIndex((m) => m.id === clean.id);
    if (i >= 0) state.members[i] = clean; else state.members.push(clean);
    ui.sheet = null;
    commit();
  };
  const remove = () => {
    if (!confirm(`Retirer ${d.name} ?`)) return;
    state.members = state.members.filter((m) => m.id !== d.id);
    E.replan(state, E.startOfWeek(new Date()));
    ui.sheet = null;
    commit();
  };
  const pickPhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    d.photo = await resizeImage(file, 240);
    render();
  };
  return sheetFrame(d.isNew ? 'Nouveau membre' : d.name, h('div', null,
    h('div', { class: 'center', style: 'margin-bottom:16px' },
      h('label', { style: 'display:inline-block;cursor:pointer' }, avatar(d, 110),
        h('input', { type: 'file', accept: 'image/*', style: 'display:none', onchange: pickPhoto })),
      h('div', { class: 'small muted', style: 'margin-top:6px' }, d.photo ? '' : 'Touche le rond pour ajouter une photo'),
      d.photo ? h('button', { class: 'small', style: 'color:var(--red);margin-top:6px', onclick: () => { d.photo = null; render(); } }, 'Retirer la photo') : null),
    h('div', { class: 'field' }, h('label', null, 'Prénom'), h('input', { value: d.name, oninput: (e) => { d.name = e.target.value; } })),
    h('div', { class: 'row', style: 'margin-bottom:14px' },
      h('div', { class: 'field', style: 'width:90px;margin:0' }, h('label', null, 'Emoji'), h('input', { value: d.emoji, maxlength: 4, style: 'text-align:center', oninput: (e) => { d.emoji = e.target.value; } })),
      h('div', { class: 'field', style: 'flex:1;margin:0' }, h('label', null, 'Affiché comme'), h('input', { value: d.relation || '', placeholder: 'Ta compagne', oninput: (e) => { d.relation = e.target.value; } }))),
    h('div', { class: 'field' }, h('label', null, 'Couleur'),
      h('div', { class: 'row', style: 'flex-wrap:wrap' }, colors.map((c) => h('button', {
        style: `width:34px;height:34px;border-radius:50%;background:${c};${d.color === c ? 'box-shadow:0 0 0 3px var(--bg),0 0 0 5px ' + c : ''}`,
        'aria-label': c, onclick: () => { d.color = c; render(); },
      })))),
    h('div', { class: 'switch' }, h('span', null, 'Adulte'), h('input', { type: 'checkbox', checked: d.isAdult, onchange: (e) => { d.isAdult = e.target.checked; } })),
    h('button', { class: 'primary-btn', style: 'margin-top:14px', onclick: save }, 'Enregistrer'),
    d.isNew ? null : h('button', { class: 'danger-btn', style: 'margin-top:10px', onclick: remove }, 'Retirer ce membre')), { done: save, doneLabel: 'Enregistrer' });
}

function commitmentSheet(s) {
  const d = s.draft;
  const toggleIn = (arr, v) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const save = () => {
    const { isNew, ...clean } = d;
    const i = state.commitments.findIndex((c) => c.id === clean.id);
    if (i >= 0) state.commitments[i] = clean; else state.commitments.push(clean);
    E.replan(state, E.startOfWeek(new Date()));
    ui.sheet = null;
    commit();
    toast('Planning mis à jour');
  };
  const remove = () => {
    state.commitments = state.commitments.filter((c) => c.id !== d.id);
    E.replan(state, E.startOfWeek(new Date()));
    ui.sheet = null;
    commit();
  };
  return sheetFrame(d.oneOffStart ? 'Absence' : 'Horaire', h('div', null,
    h('div', { class: 'field' }, h('label', null, 'Nom'), h('input', { value: d.title, oninput: (e) => { d.title = e.target.value; } })),
    h('div', { class: 'field' }, h('label', null, 'Qui ?'),
      chips(state.members.map((m) => [m.id, `${m.emoji} ${m.name}`]), (id) => d.memberIds.includes(id), (id) => { d.memberIds = toggleIn(d.memberIds, id); render(); })),
    d.oneOffStart ? h('div', { class: 'row', style: 'margin-bottom:14px' },
      h('div', { class: 'field', style: 'flex:1;margin:0' }, h('label', null, 'Du'), h('input', { type: 'date', value: d.oneOffStart, onchange: (e) => { d.oneOffStart = e.target.value; } })),
      h('div', { class: 'field', style: 'flex:1;margin:0' }, h('label', null, 'Au'), h('input', { type: 'date', value: d.oneOffEnd, onchange: (e) => { d.oneOffEnd = e.target.value; } })))
      : h('div', null,
        h('div', { class: 'field' }, h('label', null, 'Jours'), chips(E.DAYS.map((t, i) => [i, t]), (i) => d.weekdays.includes(i), (i) => { d.weekdays = toggleIn(d.weekdays, i); render(); })),
        h('div', { class: 'row', style: 'margin-bottom:14px' },
          h('div', { class: 'field', style: 'flex:1;margin:0' }, h('label', null, 'Début'), h('input', { type: 'time', value: timeInput(d.start), onchange: (e) => { d.start = fromTime(e.target.value); } })),
          h('div', { class: 'field', style: 'flex:1;margin:0' }, h('label', null, 'Fin'), h('input', { type: 'time', value: timeInput(d.end), onchange: (e) => { d.end = fromTime(e.target.value); } }))),
        h('div', { class: 'field' }, h('label', null, 'Semaines de rotation (aucune = toutes)'),
          chips([[1, 'S1'], [2, 'S2'], [3, 'S3']], (w) => d.rotationWeeks.includes(w), (w) => { d.rotationWeeks = toggleIn(d.rotationWeeks, w); render(); }))),
    h('button', { class: 'primary-btn', onclick: save }, 'Enregistrer'),
    d.isNew ? null : h('button', { class: 'danger-btn', style: 'margin-top:10px', onclick: remove }, 'Supprimer')), { done: save, doneLabel: 'Enregistrer' });
}

function whoamiSheet() {
  return sheetFrame('Bienvenue 👋', h('div', { class: 'stack' },
    h('div', { class: 'muted center' }, 'À qui est cet iPhone ? Tes tâches s’afficheront avec « Toi ».'),
    h('div', { class: 'card' }, state.members.filter((m) => m.isAdult).map((m) => h('button', {
      class: 'list-row', style: 'width:100%;text-align:left',
      onclick: () => { localStorage.setItem(KEY.me, m.id); ui.sheet = null; render(); },
    }, avatar(m, 40), h('div', { class: 'grow bold' }, m.name))))));
}

function resizeImage(file, size) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const scale = size / Math.min(img.width, img.height);
      const w = img.width * scale; const hh = img.height * scale;
      c.getContext('2d').drawImage(img, (size - w) / 2, (size - hh) / 2, w, hh);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.75));
    };
    img.onerror = () => resolve(null);
    img.src = URL.createObjectURL(file);
  });
}


// ============ Choix des tâches "à la Tinder" (une seule fois) ============

const adultsPair = () => state.members.filter((m) => m.isAdult).slice(0, 2);

function needsVote() {
  const m = me();
  return !!m && m.isAdult && !state.prefsApplied && !state.prefsDone?.[m.id] && E.votableChores(state).length > 0 && !ui.skipVote;
}

function waitingForPartner() {
  const m = me();
  const p = partner();
  return !!m && !!p && !state.prefsApplied && state.prefsDone?.[m.id] && !state.prefsDone?.[p.id];
}

/** Les deux ont voté : on règle les tâches et on montre le résultat. */
function maybeApplyPreferences() {
  const pair = adultsPair();
  if (state.prefsApplied || pair.length < 2 || !pair.every((m) => state.prefsDone?.[m.id])) return false;
  const summary = E.applyPreferences(state);
  const ws = E.startOfWeek(new Date());
  E.replan(state, ws);
  ui.sheet = { type: 'prefsResult', summary: summary && Object.fromEntries(Object.entries(summary).map(([k, v]) => [k, v.map((c) => c.id)])) };
  return true;
}

function vote(choreId, value) {
  const m = me();
  state.prefs ??= {};
  state.prefs[m.id] ??= {};
  state.prefs[m.id][choreId] = value;
  ui.voteStack = [...(ui.voteStack || []), choreId];
  const left = E.votableChores(state).filter((c) => !state.prefs[m.id][c.id]);
  if (!left.length) {
    state.prefsDone ??= {};
    state.prefsDone[m.id] = true;
    maybeApplyPreferences();
  }
  commit();
}

function undoVote() {
  const m = me();
  const last = (ui.voteStack || []).pop();
  if (last && state.prefs?.[m.id]) { delete state.prefs[m.id][last]; commit(); }
}

function attachSwipe(card, onLeft, onRight, onUp) {
  let sx = 0; let sy = 0; let dx = 0; let dy = 0; let active = false;
  const hints = card.querySelectorAll('[data-hint]');
  const show = () => hints.forEach((el) => {
    const k = el.dataset.hint;
    const v = k === 'left' ? -dx : k === 'right' ? dx : -dy;
    el.style.opacity = Math.max(0, Math.min(1, v / 90));
  });
  card.addEventListener('pointerdown', (e) => {
    active = true; sx = e.clientX; sy = e.clientY; dx = 0; dy = 0;
    card.setPointerCapture(e.pointerId);
    card.style.transition = 'none';
  });
  card.addEventListener('pointermove', (e) => {
    if (!active) return;
    dx = e.clientX - sx; dy = e.clientY - sy;
    card.style.transform = `translate(${dx}px, ${dy}px) rotate(${dx / 18}deg)`;
    show();
  });
  const end = () => {
    if (!active) return;
    active = false;
    card.style.transition = 'transform 0.25s ease-out';
    const fly = (x, y, fn) => { card.style.transform = `translate(${x}px, ${y}px) rotate(${x / 18}deg)`; setTimeout(fn, 200); };
    if (dx < -90) fly(-600, dy, onLeft);
    else if (dx > 90) fly(600, dy, onRight);
    else if (dy < -90) fly(dx, -900, onUp);
    else { card.style.transform = ''; dx = 0; dy = 0; show(); }
  };
  card.addEventListener('pointerup', end);
  card.addEventListener('pointercancel', end);
}

function swipeScreen() {
  const m = me();
  const [a, b] = adultsPair();
  const list = E.votableChores(state);
  const votes = state.prefs?.[m.id] || {};
  const todo = list.filter((c) => !votes[c.id]);
  const c = todo[0];
  const done = list.length - todo.length;
  const left = a; const right = b;
  const hint = (k, text, color, pos) => h('div', { 'data-hint': k, style: `position:absolute;${pos};padding:6px 12px;border-radius:12px;border:3px solid ${color};color:${color};font-weight:800;font-size:18px;opacity:0;transform:rotate(${k === 'left' ? -12 : k === 'right' ? 12 : 0}deg);background:var(--card)` }, text);

  const card = h('div', { class: 'card', style: 'position:relative;touch-action:none;user-select:none;-webkit-user-select:none;min-height:330px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:10px;cursor:grab' },
    hint('left', left.name, col(left.color), 'top:18px;left:16px'),
    hint('right', right.name, col(right.color), 'top:18px;right:16px'),
    hint('up', 'Les deux', 'var(--accent)', 'bottom:18px;left:50%;margin-left:-50px;width:100px'),
    h('div', { style: 'font-size:72px' }, c.icon),
    h('div', { class: 'title2' }, c.title),
    h('div', { class: 'muted' }, E.frequencyText(c)),
    c.rooms?.length ? h('div', { class: 'small muted' }, c.rooms.join(' · ')) : null);
  queueMicrotask(() => attachSwipe(card, () => vote(c.id, left.id), () => vote(c.id, right.id), () => vote(c.id, 'both')));

  const btn = (m2, label, value, extra = '') => h('button', {
    style: `flex:1;padding:14px 6px;border-radius:18px;font-weight:700;background:${m2 ? col(m2.color) + '22' : 'var(--accent-soft)'};color:${m2 ? col(m2.color) : 'var(--accent)'};${extra}`,
    onclick: () => vote(c.id, value),
  }, label);

  return h('div', { class: 'app stack' },
    h('div', { class: 'center', style: 'margin-top:12px' },
      h('div', { class: 'title2' }, 'Qui préfère faire quoi ?'),
      h('div', { class: 'small muted', style: 'margin-top:4px' }, `Glisse à gauche pour ${left.name}, à droite pour ${right.name}, vers le haut pour les deux.`)),
    h('div', { class: 'progress' }, h('div', { style: `width:${(done / list.length) * 100}%` })),
    h('div', { class: 'small muted center' }, `${done + 1} / ${list.length}`),
    card,
    h('div', { class: 'row' },
      btn(left, `← ${left.name}`, left.id),
      btn(null, '↑ Les deux', 'both'),
      btn(right, `${right.name} →`, right.id)),
    h('div', { class: 'row' },
      (ui.voteStack || []).length ? h('button', { class: 'ghost-btn', onclick: undoVote }, '↩︎ Retour') : null,
      h('button', { class: 'ghost-btn', onclick: () => { ui.skipVote = true; render(); } }, 'Plus tard')),
    h('div', { class: 'tiny muted center' }, `Tes choix restent secrets jusqu’à ce que ${partner()?.name || 'l’autre'} ait fini les siens.`));
}

// ============ Aperçu de demain ============

function tomorrowCard(now) {
  const d = E.addDays(now, 1);
  const k = E.dayKey(d);
  if (E.planIfNeeded(state, E.startOfWeek(d))) saveQuiet();
  const list = E.tasksOn(state, k);
  const m = me();
  const p = partner();
  const mine = list.filter((t) => t.memberId === m?.id);
  const hers = list.filter((t) => p && t.memberId === p.id);
  const both = list.filter((t) => (t.sharedIds || []).length);
  const line = (title, items) => (items.length ? h('div', { style: 'margin-top:10px' },
    h('div', { class: 'small muted bold' }, title),
    h('div', { class: 'small', style: 'margin-top:3px' }, items.map((t) => `${t.icon} ${t.title}`).join('  ·  '))) : null);
  const dinner = state.meals[`${k}|dinner`];
  const lunch = state.meals[`${k}|lunch`];
  return h('div', { class: 'card' },
    h('div', { class: 'row' }, h('div', { class: 'title3', style: 'flex:1' }, '🌙 Tout est fait, bravo'), h('span', { class: 'small muted' }, cap(fr(d, { weekday: 'long' })))),
    h('div', { class: 'small muted', style: 'margin-top:4px' }, 'Voici demain, pour ne pas y penser au réveil.'),
    list.length ? null : h('div', { class: 'small', style: 'margin-top:10px' }, 'Rien de prévu demain.'),
    line('TOI', mine), line((p?.name || 'L’AUTRE').toUpperCase(), hers), line('À DEUX', both),
    lunch || dinner ? h('div', { class: 'small', style: 'margin-top:10px' }, `🍴 ${[lunch && `Midi : ${lunch}`, dinner && `Soir : ${dinner}`].filter(Boolean).join('  ·  ')}`) : null);
}

// ============ Météo ============

const WKEY = 'ff-weather';
let weather = (() => { try { return JSON.parse(localStorage.getItem(WKEY)) || null; } catch { return null; } })();
let weatherBusy = false;

/** Prévisions Open-Meteo (gratuit, sans compte), gardées 1 h sur l'appareil. */
async function refreshWeather(force = false) {
  const place = state.weatherPlace;
  if (!place || weatherBusy) return;
  const key = `${place.lat},${place.lon}`;
  if (!force && weather?.key === key && Date.now() - weather.at < 3600e3) { applyForecast(); return; }
  weatherBusy = true;
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}`
      + '&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max'
      + '&timezone=auto&forecast_days=7';
    const r = await fetch(url);
    if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    const days = {};
    j.daily.time.forEach((k, i) => {
      days[k] = { code: j.daily.weather_code[i], max: j.daily.temperature_2m_max[i], min: j.daily.temperature_2m_min[i],
        rain: j.daily.precipitation_sum[i], prob: j.daily.precipitation_probability_max[i] };
    });
    weather = { key, at: Date.now(), now: { temp: j.current.temperature_2m, code: j.current.weather_code }, days };
    try { localStorage.setItem(WKEY, JSON.stringify(weather)); } catch {}
    applyForecast();
    render();
  } catch {
    // hors ligne : on garde les dernières prévisions
  } finally {
    weatherBusy = false;
  }
}

function applyForecast() {
  if (!weather?.days) return;
  const changes = E.applyWeather(state, weather.days);
  if (!changes.length) return;
  commit();
  const c = changes[0];
  toast(c.kind === 'moved'
    ? `🌧️ ${c.title} décalée à ${fr(E.parseDay(c.to), { weekday: 'long' })}`
    : `🌧️ ${c.title} annulée : pluie toute la semaine`);
}

function weatherCard() {
  if (!state.weatherPlace) {
    return h('button', { class: 'card tight row', style: 'width:100%;text-align:left', onclick: () => openSheet({ type: 'weather' }) },
      h('span', { style: 'font-size:24px' }, '🌦️'),
      h('div', { class: 'grow small' }, h('div', { class: 'bold' }, 'Ajoute ta ville pour la météo'), h('div', { class: 'muted' }, 'Les tâches du jardin seront décalées s’il pleut.')),
      h('span', { class: 'muted' }, '›'));
  }
  const k = E.dayKey(new Date());
  const today = weather?.days?.[k];
  const [icon, text] = E.weatherLabel(weather?.now?.code ?? today?.code ?? 3);
  const next = Object.keys(weather?.days || {}).filter((d) => d > k).slice(0, 5);
  const recent = (state.weatherLog || []).filter((x) => x.at >= E.dayKey(E.addDays(new Date(), -2))).slice(0, 2);
  return h('button', { class: 'card tight', style: 'width:100%;text-align:left', onclick: () => openSheet({ type: 'weather' }) },
    h('div', { class: 'row' },
      h('span', { style: 'font-size:34px' }, weather ? icon : '🌦️'),
      h('div', { class: 'grow' },
        h('div', { class: 'bold' }, weather ? `${Math.round(weather.now?.temp ?? today?.max ?? 0)}°  ·  ${text}` : 'Météo en chargement…'),
        h('div', { class: 'small muted' }, today ? `${state.weatherPlace.name} · ${Math.round(today.min)}° / ${Math.round(today.max)}°${today.prob != null ? ` · pluie ${today.prob} %` : ''}` : state.weatherPlace.name)),
      h('div', { class: 'row', style: 'gap:8px' }, next.map((d) => h('div', { class: 'center tiny' },
        h('div', { class: 'muted' }, E.DAYS[(E.parseDay(d).getDay() + 6) % 7].slice(0, 2)),
        h('div', { style: 'font-size:17px' }, E.weatherLabel(weather.days[d].code)[0]),
        h('div', null, `${Math.round(weather.days[d].max)}°`))))),
    recent.map((x) => h('div', { class: 'small', style: 'margin-top:8px;color:var(--accent)' },
      x.kind === 'moved' ? `🌧️ ${x.icon} ${x.title} décalée à ${fr(E.parseDay(x.to), { weekday: 'long' })}` : `🌧️ ${x.icon} ${x.title} annulée à cause de la pluie`)));
}

function weatherSheet(s) {
  s.q ??= '';
  s.results ??= [];
  const choose = (place) => {
    state.weatherPlace = place;
    commit();
    ui.sheet = null;
    render();
    refreshWeather(true);
    toast(`Météo de ${place.name}`);
  };
  const search = async () => {
    const q = s.q.trim();
    if (q.length < 2) return;
    s.loading = true; render();
    try {
      const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=fr`);
      const j = await r.json();
      s.results = (j.results || []).map((x) => ({ name: x.name, detail: [x.postcodes?.[0], x.admin1, x.country].filter(Boolean).join(' · '), lat: x.latitude, lon: x.longitude }));
      s.error = s.results.length ? '' : 'Aucune ville trouvée.';
    } catch { s.error = 'Pas de connexion.'; }
    s.loading = false; render();
  };
  const here = () => {
    if (!navigator.geolocation) { s.error = 'Position indisponible.'; render(); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => choose({ name: 'Maison', lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3) }),
      () => { s.error = 'Position refusée. Cherche ta ville.'; render(); }, { timeout: 10000 });
  };
  const outdoor = state.chores.filter((c) => c.outdoor && c.active);
  return sheetFrame('Météo', h('div', { class: 'stack' },
    state.weatherPlace ? h('div', { class: 'muted center' }, `Ville actuelle : ${state.weatherPlace.name}`) : null,
    h('div', { class: 'row', style: 'gap:8px' },
      h('input', { placeholder: 'Ta ville', value: s.q, style: 'flex:1', oninput: (e) => { s.q = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') search(); } }),
      h('button', { class: 'pill-btn', onclick: search }, s.loading ? '…' : 'Chercher')),
    s.results.length ? h('div', { class: 'card' }, s.results.map((x) => h('button', { class: 'list-row', style: 'width:100%;text-align:left', onclick: () => choose({ name: x.name, lat: x.lat, lon: x.lon }) },
      h('span', null, '📍'), h('div', { class: 'grow' }, h('div', { class: 'bold' }, x.name), h('div', { class: 'tiny muted' }, x.detail))))) : null,
    s.error ? h('div', { class: 'small', style: 'color:var(--red)' }, s.error) : null,
    h('button', { class: 'ghost-btn', onclick: here }, '📍  Utiliser ma position'),
    h('div', { class: 'card' },
      h('div', { class: 'small muted bold', style: 'margin-bottom:6px' }, 'S’IL PLEUT'),
      h('div', { class: 'small' }, 'Pluie de plus de 1,5 mm, risque de 70 % ou plus, neige ou orage : la tâche passe au prochain jour sec dans les 4 jours. Sans jour sec, elle est annulée et revient à son rythme normal.'),
      h('div', { class: 'small', style: 'margin-top:8px' }, outdoor.length ? `Concernées : ${outdoor.map((c) => `${c.icon} ${c.title}`).join(', ')}.` : 'Aucune tâche marquée « dehors ».'),
      h('div', { class: 'tiny muted', style: 'margin-top:6px' }, 'Pour en ajouter : Suivi > Réglages > la tâche > « Dehors ».')),
    h('div', { class: 'tiny muted center' }, 'Prévisions Open-Meteo')));
}

// ============ Petit merci ============

function thanksButton(key, m, p, tasks) {
  if (!m || !p) return null;
  const hers = tasks.filter((t) => E.belongs(t, p.id));
  if (!hers.length || hers.some((t) => !t.done)) return null;
  const id = `${key}|${m.id}`;
  const sent = state.thanks?.[id];
  return h('button', { class: sent ? 'ghost-btn' : 'primary-btn', style: sent ? '' : 'background:var(--green)', onclick: () => {
    if (sent) return;
    state.thanks ??= {};
    state.thanks[id] = { from: m.id, to: p.id, date: key, at: Date.now(), seen: false };
    commit();
    toast(`Merci envoyé à ${p.name}`);
  } }, sent ? `🙏  Merci envoyé à ${p.name}` : `🙏  Dire merci à ${p.name} pour sa journée`);
}

function thanksCards() {
  const m = me();
  if (!m) return null;
  const limit = E.dayKey(E.addDays(new Date(), -3));
  const list = Object.entries(state.thanks || {}).filter(([, x]) => x.to === m.id && !x.seen && x.date >= limit);
  return list.map(([id, x]) => h('div', { class: 'card tight row', style: 'border:2px solid var(--green)' },
    h('span', { style: 'font-size:28px' }, '🙏'),
    h('div', { class: 'grow' }, h('div', { class: 'bold' }, `${member(x.from)?.name || ''} te dit merci`),
      h('div', { class: 'small muted' }, x.date === E.dayKey(new Date()) ? 'Pour ta journée d’aujourd’hui.' : `Pour ta journée de ${fr(E.parseDay(x.date), { weekday: 'long' })}.`)),
    h('button', { class: 'pill-btn', onclick: () => { state.thanks[id].seen = true; commit(); } }, '❤️')));
}

// ============ Bilan du dimanche ============

function weekReview(ws) {
  const tasks = E.tasksInWeek(state, ws);
  const adults = state.members.filter((x) => x.isAdult);
  const done = Object.fromEntries(adults.map((a) => [a.id, 0]));
  for (const t of tasks.filter((x) => x.done)) {
    const ids = t.doneBy && done[t.doneBy] !== undefined ? [t.doneBy] : (t.sharedIds?.length ? t.sharedIds : [t.memberId]);
    for (const id of ids) if (done[id] !== undefined) done[id] += 1;
  }
  const missed = tasks.filter((t) => !t.done && t.date < E.dayKey(new Date()));
  return { adults, done, missed, total: tasks.length, doneTotal: tasks.filter((t) => t.done).length };
}

function sundayCard(now) {
  if (now.getDay() !== 0 || now.getHours() < 17) return null;
  const ws = E.startOfWeek(now);
  const seenKey = `ff-review-${E.dayKey(ws)}`;
  if (localStorage.getItem(seenKey)) return null;
  const r = weekReview(ws);
  const next = E.addDays(ws, 7);
  if (E.planIfNeeded(state, next)) saveQuiet();
  const nt = E.tasksInWeek(state, next);
  const rare = state.chores.filter((c) => ['everyNWeeks', 'monthly'].includes(c.freq) || (c.freq === 'perWeek' && (c.times || 1) === 1));
  const rareIds = new Set(rare.map((c) => c.id));
  const highlights = [...new Map(nt.filter((t) => rareIds.has(t.choreId)).map((t) => [t.title, t])).values()].slice(0, 6);
  const missedNames = [...new Set(r.missed.map((t) => t.title))];
  const pct = r.total ? Math.round((r.doneTotal / r.total) * 100) : 0;
  return h('div', { class: 'card stack', style: 'gap:10px' },
    h('div', { class: 'row' }, h('div', { class: 'title3', style: 'flex:1' }, '📊 Bilan de la semaine'),
      h('button', { class: 'pill-btn', onclick: () => { localStorage.setItem(seenKey, '1'); render(); } }, 'Vu')),
    h('div', { class: 'small muted' }, `${r.doneTotal} tâches faites sur ${r.total} (${pct} %).`),
    r.adults.map((a) => h('div', { class: 'row' }, avatar(a, 28), h('div', { class: 'grow bold' }, a.name), h('div', { class: 'small' }, `${r.done[a.id]} faites`))),
    missedNames.length ? h('div', null, h('div', { class: 'small muted bold' }, `PASSÉES À LA TRAPPE (${r.missed.length})`),
      h('div', { class: 'small', style: 'margin-top:3px' }, missedNames.slice(0, 6).join('  ·  ') + (missedNames.length > 6 ? '…' : ''))) : h('div', { class: 'small', style: 'color:var(--green);font-weight:700' }, '✓ Rien n’a glissé cette semaine'),
    h('div', null, h('div', { class: 'small muted bold' }, 'LA SEMAINE PROCHAINE'),
      h('div', { class: 'small', style: 'margin-top:3px' }, r.adults.map((a) => `${a.name} : ${nt.filter((t) => t.memberId === a.id).length}`).join('  ·  ') + `  ·  À deux : ${nt.filter((t) => (t.sharedIds || []).length).length}`),
      highlights.length ? h('div', { class: 'small', style: 'margin-top:3px' }, highlights.map((t) => `${t.icon} ${t.title} (${E.DAYS[(E.parseDay(t.date).getDay() + 6) % 7]})`).join('  ·  ')) : null),
    h('button', { class: 'ghost-btn', onclick: () => openSheet({ type: 'bilan' }) }, 'Voir le détail'));
}

// ============ Échange ============

function swapButton(t) {
  const m = me();
  const p = partner();
  if (!m || !p || t.done || t.memberId !== m.id) return null;
  if (t.swap && !t.swap.answer) {
    return h('button', { class: 'ghost-btn', onclick: () => { delete t.swap; ui.sheet = null; commit(); toast('Demande annulée'); } }, `🔄  Annuler la demande à ${p.name}`);
  }
  return h('button', { class: 'ghost-btn', onclick: () => {
    t.swap = { from: m.id, to: p.id, at: Date.now(), answer: null };
    t.manual = true;
    ui.sheet = null;
    commit();
    toast(`Demandé à ${p.name}`);
  } }, `🔄  Demander à ${p.name} de la prendre`);
}

function swapCards() {
  const m = me();
  if (!m) return null;
  const today = E.dayKey(new Date());
  const all = Object.values(state.planned).filter((t) => t.swap && !t.done && !t.moved && t.date >= today);
  const asked = all.filter((t) => t.swap.to === m.id && !t.swap.answer);
  const answers = all.filter((t) => t.swap.from === m.id && t.swap.answer && !t.swap.seen);
  const when = (t) => (t.date === today ? 'aujourd’hui' : fr(E.parseDay(t.date), { weekday: 'long', day: 'numeric' }));
  const answer = (t, yes) => {
    t.swap.answer = yes ? 'yes' : 'no';
    if (yes) { t.memberId = m.id; t.sharedIds = []; }
    t.manual = true;
    commit();
    toast(yes ? 'Tâche prise, merci' : 'Réponse envoyée');
  };
  return [
    ...asked.map((t) => h('div', { class: 'card', style: 'border:2px solid var(--accent)' },
      h('div', { class: 'small muted bold' }, `🔄 ${member(t.swap.from)?.name || ''} TE DEMANDE`),
      h('div', { class: 'row', style: 'margin:8px 0 12px' }, h('span', { style: 'font-size:26px' }, t.icon),
        h('div', null, h('div', { class: 'bold' }, t.title), h('div', { class: 'small muted' }, cap(when(t))))),
      h('div', { class: 'row', style: 'gap:10px' },
        h('button', { class: 'primary-btn', style: 'flex:1', onclick: () => answer(t, true) }, 'Je prends'),
        h('button', { class: 'ghost-btn', style: 'flex:1', onclick: () => answer(t, false) }, 'Pas possible')))),
    ...answers.map((t) => h('div', { class: 'card tight row' },
      h('span', { style: 'font-size:22px' }, t.swap.answer === 'yes' ? '🙏' : '🙅'),
      h('div', { class: 'small grow' }, t.swap.answer === 'yes'
        ? `${member(t.swap.to)?.name} prend « ${t.title} » ${when(t)}.`
        : `${member(t.swap.to)?.name} ne peut pas prendre « ${t.title} ». Elle reste pour toi.`),
      h('button', { class: 'pill-btn', onclick: () => { t.swap.seen = true; commit(); } }, 'OK'))),
  ];
}

// ============ Vacances et invités ============

function periodDates(x) {
  const f = (k) => fr(E.parseDay(k), { day: 'numeric', month: 'long' });
  return x.from === x.to ? `Le ${f(x.from)}` : `Du ${f(x.from)} au ${f(x.to)}`;
}

/** Recalcule les semaines déjà prévues, de la semaine en cours à 8 semaines. */
function replanAround() {
  const ws = E.startOfWeek(new Date());
  for (let w = 0; w < 9; w++) {
    const wk = E.addDays(ws, w * 7);
    if (w < 2 || E.tasksInWeek(state, wk).some((t) => !t.periodId && !t.urgent)) E.replan(state, wk);
  }
}

function periodBanner(key) {
  const x = E.periodOn(state, key);
  if (!x) return null;
  const k = E.PERIOD_KINDS[x.kind];
  return h('div', { class: 'card tight row' },
    h('span', { style: 'font-size:26px' }, k.icon),
    h('div', { class: 'grow' }, h('div', { class: 'bold' }, k.name), h('div', { class: 'small muted' }, `Jusqu’au ${fr(E.parseDay(x.to), { weekday: 'long', day: 'numeric' })}`)),
    h('button', { class: 'pill-btn', onclick: () => { if (!confirm('Terminer la période maintenant ?')) return; E.endPeriodNow(state, x.id); replanAround(); commit(); toast('Retour au planning normal'); } }, 'Terminer'));
}

function periodSheet(s) {
  const today = E.dayKey(new Date());
  s.kind ??= 'home';
  s.from ??= today;
  s.to ??= E.dayKey(E.addDays(new Date(), 6));
  const save = () => {
    if (s.to < s.from) return toast('La fin est avant le début');
    E.addPeriod(state, { kind: s.kind, from: s.from, to: s.to });
    replanAround();
    ui.sheet = null;
    commit();
    toast('Le planning s’est allégé');
  };
  return sheetFrame('Vacances ou invités', h('div', { class: 'stack' },
    h('div', { class: 'card' },
      Object.entries(E.PERIOD_KINDS).map(([id, k]) => h('button', { class: 'list-row', style: 'width:100%;text-align:left', onclick: () => { s.kind = id; render(); } },
        h('span', { style: 'font-size:24px' }, k.icon),
        h('div', { class: 'grow' }, h('div', { class: 'bold' }, k.name), h('div', { class: 'small muted' }, k.text)),
        s.kind === id ? h('span', { style: 'color:var(--accent);font-size:20px' }, '✓') : null))),
    h('div', { class: 'card' },
      h('div', { class: 'row' }, h('span', { class: 'grow bold' }, 'Du'), h('input', { type: 'date', value: s.from, onchange: (e) => { s.from = e.target.value || s.from; if (s.to < s.from) s.to = s.from; render(); } })),
      h('div', { class: 'row', style: 'margin-top:10px' }, h('span', { class: 'grow bold' }, s.kind === 'guests' ? 'Départ des invités' : 'Au'), h('input', { type: 'date', min: s.from, value: s.to, onchange: (e) => { s.to = e.target.value || s.to; render(); } }))),
    h('button', { class: 'primary-btn', onclick: save }, 'Valider')), { done: save, doneLabel: 'OK' });
}

// ============ Notifications ============

const PUSH_END = 'ff-push-endpoint';
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

function b64ToBytes(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function enablePush() {
  const m = me();
  if (!m) return toast('Choisis d’abord qui tu es');
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast('Notifications refusées. Réglages iPhone > Notifications > FamilyFlow.'); render(); return; }
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID_PUBLIC_KEY) });
    const json = sub.toJSON();
    state.push ??= {};
    state.push[m.id] = [...(state.push[m.id] || []).filter((x) => x.endpoint !== json.endpoint), { endpoint: json.endpoint, keys: json.keys, at: Date.now() }];
    state.pushGone = (state.pushGone || []).filter((x) => x !== json.endpoint);
    localStorage.setItem(PUSH_END, json.endpoint);
    commit();
    toast('Notifications activées sur cet iPhone');
  } catch (e) {
    toast('Impossible d’activer les notifications ici');
  }
}

async function disablePush() {
  const end = localStorage.getItem(PUSH_END);
  try { const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); await sub?.unsubscribe(); } catch {}
  if (end) {
    for (const mid of Object.keys(state.push || {})) state.push[mid] = state.push[mid].filter((x) => x.endpoint !== end);
    (state.pushGone ??= []).push(end);
  }
  localStorage.removeItem(PUSH_END);
  commit();
  toast('Notifications coupées sur cet iPhone');
}

function notifBlock() {
  const m = me();
  if (!pushSupported()) {
    return h('div', { class: 'small muted' }, isStandalone()
      ? 'Cet appareil ne gère pas les notifications. Il faut iOS 16.4 ou plus récent.'
      : 'Ouvre FamilyFlow depuis son icône sur l’écran d’accueil pour activer les notifications.');
  }
  const end = localStorage.getItem(PUSH_END);
  const on = !!end && Notification.permission === 'granted' && (state.push?.[m?.id] || []).some((x) => x.endpoint === end);
  const prefs = (state.pushPrefs ??= {})[m?.id] ??= {};
  return h('div', null,
    h('div', { class: 'small muted', style: 'margin-bottom:10px' }, on ? '✅ Activées sur cet iPhone.' : 'Reçois tes rappels sur cet iPhone, même app fermée.'),
    on ? Object.entries(E.PUSH_KINDS).map(([k, x]) => h('div', { class: 'switch' }, h('span', null, x.label),
      h('input', { type: 'checkbox', checked: prefs[k] !== false, onchange: (e) => { state.pushPrefs[m.id] = { ...prefs, [k]: e.target.checked }; commit(); } }))) : null,
    on ? h('button', { class: 'ghost-btn', style: 'margin-top:10px', onclick: disablePush }, 'Couper sur cet iPhone')
      : h('button', { class: 'primary-btn', onclick: enablePush }, '🔔  Activer les notifications'),
    h('div', { class: 'tiny muted', style: 'margin-top:8px' }, 'Envoyées par GitHub à heures fixes, parfois avec quelques minutes de retard.'));
}

// ============ Missions d'Emma ============

const emmaMember = () => {
  const kids = state.members.filter((x) => !x.isAdult);
  return kids.find((x) => x.name.trim().toLowerCase().startsWith('emma')) || kids[kids.length - 1] || null;
};
const daysText = (days) => (days?.length === 7 ? 'Chaque jour' : (days || []).slice().sort().map((i) => E.DAYS[i]).join(', ') || 'Aucun jour');

function emmaCard(now) {
  if (!state.missions?.length) return null;
  const list = E.missionsOn(state, now);
  const em = emmaMember();
  const done = list.filter((x) => E.missionDone(state, now, x.id)).length;
  const stars = E.starsSince(state);
  const goal = state.reward?.goal || 20;
  return h('button', { class: 'card', style: 'width:100%;text-align:left', onclick: () => { ui.kid = true; render(); window.scrollTo(0, 0); } },
    h('div', { class: 'row' },
      h('span', { style: 'font-size:30px' }, em?.emoji || '🦋'),
      h('div', { class: 'grow' }, h('div', { class: 'title3' }, `Les missions ${em ? `d’${em.name}` : 'des enfants'}`),
        h('div', { class: 'small muted' }, list.length ? `${done} sur ${list.length} aujourd’hui` : 'Pas de mission aujourd’hui')),
      h('div', { class: 'bold', style: 'font-size:18px' }, `⭐ ${Math.min(stars, goal)}/${goal}`)),
    h('div', { class: 'progress', style: 'margin-top:12px' }, h('div', { style: `width:${Math.min(100, (stars / goal) * 100)}%;background:#F5B700` })),
    list.length ? h('div', { style: 'margin-top:10px;font-size:22px;letter-spacing:4px' }, list.map((x) => h('span', { style: E.missionDone(state, now, x.id) ? '' : 'opacity:.3' }, x.icon))) : null);
}

function starBurst(el) {
  const r = el.getBoundingClientRect();
  for (let i = 0; i < 10; i++) {
    const sp = document.createElement('span');
    sp.className = 'burst';
    sp.textContent = i % 3 ? '⭐' : '✨';
    sp.style.left = `${r.left + r.width / 2}px`;
    sp.style.top = `${r.top + r.height / 2}px`;
    const a = (Math.PI * 2 * i) / 10;
    sp.style.setProperty('--dx', `${Math.cos(a) * (70 + Math.random() * 50)}px`);
    sp.style.setProperty('--dy', `${Math.sin(a) * (70 + Math.random() * 50)}px`);
    document.body.appendChild(sp);
    setTimeout(() => sp.remove(), 900);
  }
}

function kidScreen() {
  const now = new Date();
  const em = emmaMember();
  const list = E.missionsOn(state, now);
  const stars = E.starsSince(state);
  const goal = state.reward?.goal || 20;
  const won = stars >= goal;
  const left = Math.max(0, goal - stars);
  const allDone = list.length && list.every((x) => E.missionDone(state, now, x.id));
  return h('div', { class: 'kid' },
    h('div', { class: 'row', style: 'justify-content:space-between' },
      h('button', { class: 'pill-btn', onclick: () => { ui.kid = false; render(); } }, '‹ Retour'),
      h('div', { class: 'kid-stars' }, `⭐ ${stars}`)),
    h('div', { class: 'kid-hello' }, `Bonjour ${em?.name || ''} ${em?.emoji || '🦋'}`),
    h('div', { class: 'kid-sub' }, allDone ? 'Tout est fait, tu es une championne ! 🏆' : 'Touche une mission quand tu l’as faite.'),
    h('div', { class: 'kid-jar' },
      h('div', { class: 'kid-bar' }, h('div', { style: `width:${Math.min(100, (stars / goal) * 100)}%` })),
      h('div', { class: 'kid-reward' }, won ? `🎉 Bravo ! Tu as gagné : ${state.reward?.text || ''}` : `Encore ${left} ⭐ pour : ${state.reward?.text || ''}`)),
    list.length ? h('div', { class: 'kid-grid' }, list.map((x) => {
      const done = E.missionDone(state, now, x.id);
      return h('button', { class: `kid-card${done ? ' done' : ''}`, onclick: (e) => {
        const on = E.toggleMission(state, now, x.id);
        if (on) { starBurst(e.currentTarget); if (navigator.vibrate) navigator.vibrate(20); }
        commit();
      } },
        h('div', { class: 'kid-icon' }, done ? '✅' : x.icon),
        h('div', { class: 'kid-title' }, x.title),
        h('div', { class: 'kid-pts' }, '⭐'.repeat(x.stars || 1)));
    })) : h('div', { class: 'kid-sub', style: 'margin-top:30px' }, 'Pas de mission aujourd’hui. Repos ! 😴'));
}

function missionSheet(s) {
  const src = (state.missions || []).find((x) => x.id === s.id);
  s.d ??= src ? { ...src, days: [...src.days] } : { id: `m${Date.now().toString(36)}`, title: '', icon: '⭐', stars: 1, days: [0, 1, 2, 3, 4, 5, 6] };
  const d = s.d;
  const save = () => {
    if (!d.title.trim()) return toast('Donne un nom à la mission');
    state.missions ??= [];
    const i = state.missions.findIndex((x) => x.id === d.id);
    if (i >= 0) state.missions[i] = d; else state.missions.push(d);
    ui.sheet = null;
    commit();
  };
  return sheetFrame(src ? 'Mission' : 'Nouvelle mission', h('div', { class: 'stack' },
    h('div', { class: 'row', style: 'gap:10px' },
      h('div', { class: 'field', style: 'width:70px;margin:0' }, h('label', null, 'Icône'), h('input', { value: d.icon, maxlength: 4, style: 'text-align:center;font-size:22px', oninput: (e) => { d.icon = e.target.value || '⭐'; } })),
      h('div', { class: 'field grow', style: 'margin:0' }, h('label', null, 'Mission'), h('input', { value: d.title, placeholder: 'Ex. Nourrir le chat', oninput: (e) => { d.title = e.target.value; } }))),
    h('div', { class: 'field' }, h('label', null, 'Étoiles gagnées'),
      h('div', null, [1, 2, 3].map((n) => h('button', { class: `chip${d.stars === n ? ' on' : ''}`, onclick: () => { d.stars = n; render(); } }, '⭐'.repeat(n))))),
    h('div', { class: 'field' }, h('label', null, 'Jours'),
      h('div', null, E.DAYS.map((t, i) => h('button', { class: `chip${d.days.includes(i) ? ' on' : ''}`, onclick: () => { d.days = d.days.includes(i) ? d.days.filter((x) => x !== i) : [...d.days, i]; render(); } }, t)))),
    h('button', { class: 'primary-btn', onclick: save }, 'Enregistrer'),
    src ? h('button', { class: 'danger-btn', onclick: () => { if (!confirm('Supprimer cette mission ?')) return; state.missions = state.missions.filter((x) => x.id !== d.id); ui.sheet = null; commit(); } }, 'Supprimer') : null), { done: save, doneLabel: 'OK' });
}

function rewardSheet(s) {
  s.goal ??= state.reward?.goal || 20;
  s.text ??= state.reward?.text || '';
  const stars = E.starsSince(state);
  const save = () => { state.reward = { ...state.reward, goal: s.goal, text: s.text.trim() || 'Une surprise' }; ui.sheet = null; commit(); };
  return sheetFrame('Récompense', h('div', { class: 'stack' },
    h('div', { class: 'field' }, h('label', null, 'Récompense'), h('input', { value: s.text, placeholder: 'Ex. Une sortie au parc', oninput: (e) => { s.text = e.target.value; } })),
    h('div', { class: 'field' }, h('label', null, 'Étoiles à gagner'),
      h('div', null, [10, 15, 20, 30, 50].map((n) => h('button', { class: `chip${s.goal === n ? ' on' : ''}`, onclick: () => { s.goal = n; render(); } }, `${n} ⭐`)))),
    h('div', { class: 'small muted' }, `${stars} ⭐ gagnées depuis la dernière récompense.`),
    h('button', { class: 'primary-btn', onclick: save }, 'Enregistrer'),
    h('button', { class: 'ghost-btn', onclick: () => {
      if (!confirm('Récompense donnée ? Le compteur repart à zéro.')) return;
      state.reward = { goal: s.goal, text: s.text.trim() || 'Une surprise', since: E.dayKey(E.addDays(new Date(), 1)) };
      ui.sheet = null; commit(); toast('Compteur remis à zéro, nouvelles étoiles dès demain');
    } }, '🎁  Récompense donnée : repartir à zéro')), { done: save, doneLabel: 'OK' });
}

// ============ Toutes les tâches ============

function choreHistory(choreId) {
  const list = Object.values(state.planned).filter((t) => t.done && t.choreId === choreId && !t.moved)
    .map((t) => ({ date: t.doneAt ? new Date(t.doneAt) : E.parseDay(t.date), who: t.doneBy || t.memberId }));
  const log = state.doneLogs?.[choreId];
  if (log) list.push({ date: new Date(log.date), who: log.memberId });
  const seen = new Set();
  return list.sort((a, b) => b.date - a.date).filter((x) => { const k = E.dayKey(x.date); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 6);
}

function doToday(c) {
  const today = E.dayKey(new Date());
  const t = E.addUrgent(state, { choreId: c.id, date: today, who: 'auto', urgent: false });
  commit();
  toast(`${c.title} : aujourd’hui pour ${(t.sharedIds || []).length ? 'vous deux' : (t.memberId === me()?.id ? 'toi' : member(t.memberId)?.name || '')}`);
}

function renderAll() {
  ui.allFilter ??= 'all';
  ui.allQuery ??= '';
  ui.allOpen ??= null;
  const today = E.dayKey(new Date());
  const tr = Object.fromEntries(E.tracking(state).map((x) => [x.chore.id, x]));
  const q = ui.allQuery.trim().toLowerCase();
  const future = Object.values(state.planned).filter((t) => !t.done && !t.moved && !t.skipped && t.date >= today);
  const nextOf = (id) => future.filter((t) => t.choreId === id).sort((a, b) => a.date.localeCompare(b.date))[0];
  let list = state.chores.filter((c) => c.active && c.freq !== 'sameAsAfter');
  if (q) list = list.filter((c) => c.title.toLowerCase().includes(q));
  if (ui.allFilter === 'demand') list = list.filter((c) => c.freq === 'onDemand');
  if (ui.allFilter === 'late') list = list.filter((c) => (tr[c.id]?.level ?? 0) === 2);
  list.sort((a, b) => a.title.localeCompare(b.title, 'fr'));
  // même nom (ex. devoirs d'Emma partagés entre vous deux) : une seule ligne
  const twins = {};
  for (const c of state.chores.filter((x) => x.active)) (twins[c.title] ??= []).push(c);
  list = list.filter((c) => twins[c.title][0].id === c.id);
  const f = (k, text) => h('button', { class: `chip${ui.allFilter === k ? ' on' : ''}`, onclick: () => { ui.allFilter = k; render(); } }, text);
  const ago = (n) => (n === 0 ? 'aujourd’hui' : n === 1 ? 'hier' : `il y a ${n} jours`);
  return h('div', { class: 'screen' },
    h('div', { class: 'title1', style: 'margin:8px 4px 12px' }, 'Toutes les tâches'),
    h('div', { class: 'field', style: 'margin:0 0 10px' }, h('input', { placeholder: 'Chercher une tâche', value: ui.allQuery,
      oninput: (e) => { ui.allQuery = e.target.value; render(); const el = document.querySelector('.screen .field input'); el?.focus(); el?.setSelectionRange(el.value.length, el.value.length); } })),
    h('div', { style: 'margin-bottom:12px' }, f('all', 'Toutes'), f('late', 'En retard'), f('demand', 'À la demande')),
    list.length ? null : h('div', { class: 'card muted center' }, 'Aucune tâche.'),
    E.CATEGORIES.map(([cat, icon, name]) => {
      const inCat = list.filter((c) => E.categoryOf(c) === cat);
      if (!inCat.length) return null;
      return h('div', null,
        h('div', { class: 'row', style: 'margin:16px 6px 8px' }, h('span', { style: 'font-size:20px' }, icon),
          h('div', { class: 'title3 grow' }, name), h('span', { class: 'small muted' }, String(inCat.length))),
        h('div', { class: 'card', style: 'padding:6px 14px' }, inCat.map((c) => {
      const group = twins[c.title];
      const x = group.map((g) => tr[g.id]).filter(Boolean).sort((a, b) => (a.daysSince ?? 1e9) - (b.daysSince ?? 1e9))[0];
      const nx = group.map((g) => nextOf(g.id)).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date))[0];
      const isToday = nx?.date === today;
      const late = x?.level === 2;
      const open = ui.allOpen === c.id;
      return h('div', { style: 'border-bottom:1px solid var(--line);padding:10px 0' },
        h('div', { class: 'row' },
          h('button', { class: 'row grow', style: 'text-align:left;gap:10px', onclick: () => { ui.allOpen = open ? null : c.id; render(); } },
            h('span', { style: 'font-size:24px' }, c.icon),
            h('div', { class: 'grow' },
              h('div', { class: 'bold' }, c.title),
              h('div', { class: 'tiny muted' }, group.length > 1 ? group.map((g) => `${E.frequencyText(g)}${g.ownerId ? ` (${member(g.ownerId)?.name || ''})` : ''}`).join(' · ') : E.frequencyText(c)),
              h('div', { class: 'tiny', style: late ? 'color:var(--red);font-weight:700' : 'color:var(--muted)' },
                x?.last ? `Faite ${ago(x.daysSince)}${x.last.memberId ? ` · ${member(x.last.memberId)?.name || ''}` : ''}` : 'Jamais indiquée'),
              nx && !isToday ? h('div', { class: 'tiny muted' }, `Prévue ${fr(E.parseDay(nx.date), { weekday: 'long', day: 'numeric' })}`) : null)),
          isToday
            ? h('span', { class: 'tiny bold', style: 'color:var(--green);white-space:nowrap' }, '✓ Prévue aujourd’hui')
            : h('button', { class: 'pill-btn', style: 'white-space:nowrap', onclick: () => doToday(c) }, 'À faire')),
        open ? h('div', { style: 'margin:8px 0 0 34px' },
          h('div', { class: 'tiny muted bold' }, 'DERNIÈRES FOIS'),
          (() => { const hst = group.flatMap((g) => choreHistory(g.id)).sort((p, q) => q.date - p.date).slice(0, 6); return hst.length
            ? hst.map((y) => h('div', { class: 'small', style: 'margin-top:3px' }, `${cap(fr(y.date, { weekday: 'long', day: 'numeric', month: 'long' }))}${y.who ? ` · ${member(y.who)?.name || ''}` : ''}`))
            : h('div', { class: 'small muted', style: 'margin-top:3px' }, 'Pas encore d’historique.'); })(),
          h('button', { class: 'ghost-btn', style: 'margin-top:8px', onclick: () => openSheet({ type: 'didit', choreId: c.id }) }, 'Indiquer une date passée')) : null);
        })));
    }));
}

// ============ Urgences ============

function makeUrgent(t) {
  const today = E.dayKey(new Date());
  let task = t;
  if (t.date !== today) task = E.moveTask(state, t.id, today) || t;
  task.urgent = true;
  task.manual = true;
  ui.sheet = null;
  commit();
  toast('Marquée urgente pour aujourd’hui');
}

function urgentCard(key) {
  const list = E.pendingUrgent(state, key);
  if (!list.length) return null;
  return h('div', { class: 'card', style: 'border:2px solid var(--red)' },
    h('div', { class: 'row', style: 'margin-bottom:6px' },
      h('div', { class: 'title3', style: 'color:var(--red);flex:1' }, `🚨 Urgent${list.length > 1 ? ` · ${list.length}` : ''}`)),
    list.map((t) => taskRow(t, true)));
}

function urgentSheet(s) {
  const today = E.dayKey(new Date());
  const tomorrow = E.dayKey(E.addDays(new Date(), 1));
  s.date ??= today;
  s.who ??= 'auto';
  s.query ??= '';
  s.title ??= '';
  const chores = state.chores.filter((c) => c.active).sort((a, b) => a.title.localeCompare(b.title, 'fr'));
  const chosen = chores.find((c) => c.id === s.choreId);
  const chip = (on, text, fn) => h('button', { class: `chip${on ? ' on' : ''}`, onclick: () => { fn(); render(); } }, text);
  const m = me();
  const p = partner();
  const ok = !!chosen || !!s.title.trim();
  const create = () => {
    if (!ok) return;
    const t = E.addUrgent(state, { choreId: chosen?.id || null, title: s.title, date: s.date, who: s.who, urgent: !s.plain });
    ui.sheet = null;
    commit();
    const to = (t.sharedIds || []).length ? 'pour vous deux' : `pour ${label(t.memberId)}`;
    toast(`${s.plain ? 'Tâche planifiée' : 'Urgence ajoutée'} ${to}`);
  };
  const q = s.query.trim().toLowerCase();
  return sheetFrame(s.plain ? 'Planifier' : 'Urgence', h('div', { class: 'stack' },
    h('div', { class: 'card' },
      h('div', { class: 'small muted bold', style: 'margin-bottom:8px' }, 'QUOI ?'),
      chosen
        ? h('div', { class: 'list-row' }, h('span', { style: 'font-size:22px' }, chosen.icon), h('div', { class: 'grow bold' }, chosen.title),
          h('button', { class: 'pill-btn', onclick: () => { s.choreId = null; render(); } }, 'Changer'))
        : h('div', null,
          h('div', { class: 'field', style: 'margin:0 0 6px' }, h('input', { placeholder: 'Chercher une tâche ou écrire autre chose', value: s.query,
            oninput: (e) => { s.query = e.target.value; s.title = e.target.value; render(); const el = document.querySelector('.sheet .field input'); el?.focus(); el?.setSelectionRange(el.value.length, el.value.length); } })),
          chores.filter((c) => !q || c.title.toLowerCase().includes(q)).slice(0, 8).map((c) =>
            h('button', { class: 'list-row', style: 'width:100%;text-align:left', onclick: () => { s.choreId = c.id; render(); } },
              h('span', { style: 'font-size:20px' }, c.icon), h('div', { class: 'grow' }, c.title))),
          q ? h('div', { class: 'tiny muted', style: 'margin-top:6px' }, `Ou garde « ${s.query.trim()} » comme tâche ponctuelle.`) : null)),
    h('div', { class: 'card' },
      h('div', { class: 'small muted bold', style: 'margin-bottom:8px' }, 'POUR QUAND ?'),
      h('div', null, chip(s.date === today, "Aujourd'hui", () => { s.date = today; }), chip(s.date === tomorrow, 'Demain', () => { s.date = tomorrow; })),
      h('div', { class: 'row', style: 'margin-top:6px' }, h('span', { class: 'small muted' }, 'Autre date'),
        h('input', { type: 'date', min: today, value: s.date, onchange: (e) => { if (e.target.value) { s.date = e.target.value; render(); } } }))),
    h('div', { class: 'card' },
      h('div', { class: 'small muted bold', style: 'margin-bottom:8px' }, 'QUI ?'),
      h('div', null,
        chip(s.who === 'auto', 'Le moins chargé', () => { s.who = 'auto'; }),
        m ? chip(s.who === m.id, 'Moi', () => { s.who = m.id; }) : null,
        p ? chip(s.who === p.id, p.name, () => { s.who = p.id; }) : null,
        chip(s.who === 'both', 'À deux', () => { s.who = 'both'; }))),
    h('button', { class: 'primary-btn', style: ok ? (s.plain ? '' : 'background:var(--red)') : 'opacity:.5', onclick: create }, s.plain ? '📅  Planifier' : '🚨  Ajouter l’urgence'),
    h('div', { class: 'tiny muted center' }, 'Une fois faite, elle compte comme la dernière fois : le rythme de la tâche repart de là.')));
}

// ============ Prochaines échéances ============

const longDate = (k) => cap(fr(E.parseDay(k), { weekday: 'long', day: 'numeric', month: 'long' }));

function duesSheet(s) {
  const today = E.dayKey(new Date());
  const list = E.dueChores(state).sort((a, b) => a.title.localeCompare(b.title, 'fr'));
  s.draft ??= Object.fromEntries(list.map((c) => [c.id, E.nextOccurrence(state, c) || today]));
  s.first ??= { ...s.draft };
  const save = () => {
    let changed = 0;
    for (const c of list) {
      const v = s.draft[c.id];
      if (v && v !== s.first[c.id]) { E.setNextDue(state, c.id, v); changed++; }
    }
    state.duesDone = true;
    const ws = E.startOfWeek(new Date());
    for (let w = 0; w < 10; w++) {
      const wk = E.addDays(ws, w * 7);
      if (w < 2 || E.tasksInWeek(state, wk).length) E.replan(state, wk);
    }
    ui.sheet = null;
    commit();
    toast(changed ? 'Dates enregistrées, le planning suit' : 'C’est noté');
  };
  return sheetFrame('Prochaines échéances', h('div', { class: 'stack' },
    h('div', { class: 'muted center' }, 'Pour chaque tâche, choisis la date de la prochaine fois. L’app cale le rythme dessus.'),
    h('div', { class: 'card' },
      list.map((c) => h('div', { class: 'list-row' },
        h('span', { style: 'font-size:22px' }, c.icon),
        h('div', { class: 'grow' },
          h('div', { class: 'bold' }, c.title),
          h('div', { class: 'tiny muted' }, `${E.frequencyText(c)} · ${longDate(s.draft[c.id])}`)),
        h('input', { type: 'date', min: today, value: s.draft[c.id], style: 'max-width:140px',
          onchange: (e) => { if (e.target.value) { s.draft[c.id] = e.target.value; render(); } } })))),
    h('button', { class: 'primary-btn', onclick: save }, 'Valider les dates'),
    h('button', { class: 'ghost-btn', onclick: () => { ui.duesLater = true; closeSheet(); } }, 'Plus tard')), { done: save, doneLabel: 'Valider' });
}

function prefsResultSheet(s) {
  const sum = s.summary || {};
  const byId = Object.fromEntries(state.chores.map((c) => [c.id, c]));
  const group = (title, sub, ids, owner) => (ids?.length ? h('div', { class: 'card' },
    h('div', { class: 'bold' }, title), h('div', { class: 'small muted', style: 'margin-bottom:6px' }, sub),
    ids.map((id) => byId[id]).filter(Boolean).map((c) => h('div', { class: 'list-row' },
      h('span', { style: 'font-size:20px' }, c.icon), h('div', { class: 'grow' }, c.title),
      owner ? h('span', { class: 'small bold', style: `color:${col(member(c.ownerId)?.color)}` }, member(c.ownerId)?.name || '') : null))) : null);
  return sheetFrame('Vos choix sont faits 🎉', h('div', { class: 'stack' },
    h('div', { class: 'muted center' }, 'Les tâches de la semaine ont été réparties selon vos préférences.'),
    group('Chacun la sienne', 'Vous étiez d’accord : toujours la même personne.', sum.fixed, true),
    group('À deux', 'L’un, l’autre ou ensemble.', sum.together, false),
    group('Plutôt une personne', 'Elle passe en priorité, l’autre prend le relais si besoin.', sum.preferred, true),
    group('Pas d’accord : à deux', 'Vos choix étaient différents : l’un, l’autre ou ensemble.', sum.disagree, false),
    h('button', { class: 'primary-btn', onclick: () => { ui.sheet = state.duesDone ? null : { type: 'dues' }; render(); } }, state.duesDone ? 'Voir mes tâches' : 'Suivant : les prochaines dates')));
}

// ============ Écran de connexion ============

ui.login = { email: localStorage.getItem('ff-email') || '', password: '', error: '', busy: false, info: '' };

function splash() {
  return h('div', { class: 'app', style: 'display:grid;place-items:center;min-height:100vh' },
    h('div', { class: 'center' }, h('img', { src: 'icons/icon-192.png', alt: '', style: 'width:84px;height:84px;border-radius:20px' }),
      h('div', { class: 'muted', style: 'margin-top:12px' }, 'Chargement…')));
}

function loginScreen() {
  const L = ui.login;
  const submit = async (e) => {
    e?.preventDefault();
    if (!L.email || !L.password) { L.error = 'Remplis l’identifiant et le mot de passe.'; return render(); }
    L.busy = true; L.error = ''; render();
    try {
      await Sync.signIn(L.email, L.password);
      localStorage.setItem('ff-email', L.email.trim());
      L.password = '';
    } catch (err) {
      L.error = err.message;
    }
    L.busy = false;
    render();
  };
  const forgot = async () => {
    if (!L.email) { L.error = 'Écris d’abord ton identifiant (e-mail).'; return render(); }
    try { await Sync.resetPassword(L.email); L.info = 'Un e-mail pour changer le mot de passe vient d’être envoyé.'; L.error = ''; }
    catch { L.error = 'Envoi impossible. Vérifie l’identifiant.'; }
    render();
  };
  return h('div', { class: 'app', style: 'min-height:100vh;display:flex;flex-direction:column;justify-content:center' },
    h('div', { class: 'center', style: 'margin-bottom:24px' },
      h('img', { src: 'icons/icon-192.png', alt: '', style: 'width:96px;height:96px;border-radius:22px;box-shadow:var(--shadow)' }),
      h('div', { class: 'title1', style: 'margin-top:14px' }, 'FamilyFlow'),
      h('div', { class: 'muted' }, 'Les tâches de la maison, à deux.')),
    h('form', { class: 'card', onsubmit: submit },
      h('div', { class: 'field' }, h('label', { for: 'ff-id' }, 'Identifiant'),
        h('input', { id: 'ff-id', type: 'email', autocomplete: 'username', autocapitalize: 'none', placeholder: 'ton@email.fr', value: L.email, oninput: (e) => { L.email = e.target.value; } })),
      h('div', { class: 'field' }, h('label', { for: 'ff-pw' }, 'Mot de passe'),
        h('input', { id: 'ff-pw', type: 'password', autocomplete: 'current-password', value: L.password, oninput: (e) => { L.password = e.target.value; } })),
      L.error ? h('div', { class: 'small', style: 'color:var(--red);margin-bottom:12px' }, L.error) : null,
      L.info ? h('div', { class: 'small', style: 'color:var(--green);margin-bottom:12px' }, L.info) : null,
      h('button', { class: 'primary-btn', type: 'submit', disabled: L.busy ? true : null }, L.busy ? 'Connexion…' : 'Se connecter'),
      h('button', { type: 'button', class: 'small muted', style: 'width:100%;margin-top:14px', onclick: forgot }, 'Mot de passe oublié')));
}

// ============ Rendu général ============

const TABS = [['home', '🏠', 'Accueil'], ['planning', '📅', 'Planning'], ['all', '📋', 'Tâches'], ['tasks', '✅', 'Suivi'], ['settings', '⚙️', 'Réglages']];

function render() {
  const root = document.getElementById('root');
  const auth = Sync.authState();
  if (auth === 'loading') { root.replaceChildren(splash()); return; }
  if (auth === 'signedOut') { root.replaceChildren(loginScreen()); return; }
  if (needsVote() && !ui.sheet) { root.replaceChildren(swipeScreen()); return; }
  if (!ui.sheet && state.prefsApplied && !state.duesDone && !ui.duesLater && me()) ui.sheet = { type: 'dues' };
  const sheetScroll = document.getElementById('sheet')?.scrollTop || 0;
  const pageScroll = window.scrollY;
  let screen;
  if (ui.kid) { root.replaceChildren(kidScreen()); return; }
  if (ui.tab === 'planning') screen = renderPlanning();
  else if (ui.tab === 'tasks') screen = renderTasks();
  else if (ui.tab === 'all') screen = renderAll();
  else if (ui.tab === 'settings') screen = renderSettings();
  else screen = renderHome();
  document.body.classList.toggle('wide', isWide());
  const meNow = me();
  root.replaceChildren(
    h('main', { class: 'app' }, screen),
    h('nav', { class: 'tabbar' },
      isWide() ? h('div', { class: 'brand' }, 'FamilyFlow') : null,
      TABS.map(([k, icon, text]) => h('button', {
        class: ui.tab === k ? 'on' : '',
        onclick: () => { ui.tab = k; ui.sheet = null; render(); window.scrollTo(0, 0); },
      }, h('span', { class: 'ic' }, icon), h('span', { class: 'lbl' }, text))),
      isWide() && meNow ? h('div', { class: 'side-me' }, avatar(meNow), h('span', null, meNow.name)) : null),
    renderSheet() || '');
  window.scrollTo(0, pageScroll);
  const sh = document.getElementById('sheet');
  if (sh) sh.scrollTop = sheetScroll;
}

// ============ Grand écran (iPad en paysage, Mac) ============

const WIDE_MQ = window.matchMedia('(min-width: 1000px)');
function isWide() { return WIDE_MQ.matches; }
WIDE_MQ.addEventListener?.('change', () => render());

// ============ Démarrage ============

const APP_VERSION = 'version 46 · refaire le vote';

applyTheme();
const params = new URLSearchParams(location.search);
if (params.has('foyer')) history.replaceState(null, '', location.pathname);
if (!me()) ui.sheet = { type: 'whoami' };
Sync.start(receiveRemote, () => state, render);
render();
requestAnimationFrame(seasonLoop);

refreshWeather();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    E.planIfNeeded(state, E.startOfWeek(new Date())) && saveQuiet();
    refreshWeather();
    render();
  }
});

if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  // nouvelle version installée : on recharge une fois pour l'afficher
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
}
