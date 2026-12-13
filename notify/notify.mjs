// FamilyFlow : envoi des notifications, lancé par GitHub Actions à heures fixes.
// Lit le foyer dans Firestore, calcule le message de chacun, l'envoie à ses appareils.
import admin from 'firebase-admin';
import webpush from 'web-push';
import * as E from '../engine.js';

const FOYER_ID = 'foyer-principal-familyflow';
const PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY;
const PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY;
const account = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}');
if (!PUBLIC_KEY || !PRIVATE_KEY || !account.project_id) {
  console.error('Secrets manquants : FIREBASE_SERVICE_ACCOUNT, VAPID_PUBLIC_KEY ou VAPID_PRIVATE_KEY.');
  process.exit(1);
}

admin.initializeApp({ credential: admin.credential.cert(account) });
webpush.setVapidDetails('mailto:familyflow@example.com', PUBLIC_KEY, PRIVATE_KEY);

// Quelle notification à cette heure-ci (heure de Paris) ?
const now = new Date();
const hour = now.getHours();
const forced = process.env.KIND && process.env.KIND !== 'auto' ? process.env.KIND : null;
const kinds = forced ? [forced] : Object.entries(E.PUSH_KINDS).filter(([, k]) => k.hour === hour).map(([id]) => id);
if (!kinds.length) { console.log(`${hour} h : rien à envoyer.`); process.exit(0); }

const snap = await admin.firestore().collection('foyers').doc(FOYER_ID).get();
if (!snap.exists) { console.log('Foyer introuvable.'); process.exit(0); }
const state = JSON.parse(snap.data().state);

let sent = 0;
for (const m of state.members.filter((x) => x.isAdult)) {
  const subs = state.push?.[m.id] || [];
  if (!subs.length) continue;
  const prefs = state.pushPrefs?.[m.id] || {};
  for (const kind of kinds) {
    if (prefs[kind] === false && !forced) continue;
    const msg = forced === 'test'
      ? { title: '🔔 FamilyFlow', body: `Les notifications marchent, ${m.name} !` }
      : E.notificationFor(state, m.id, kind, now);
    if (!msg) continue;
    const payload = JSON.stringify({ ...msg, tag: `ff-${kind}`, url: './' });
    for (const sub of subs) {
      try {
        await webpush.sendNotification(sub, payload, { TTL: 3600 });
        sent++;
      } catch (e) {
        console.log(`${m.name} : appareil injoignable (${e.statusCode || e.message}).`);
      }
    }
  }
}
console.log(`${kinds.join(', ')} : ${sent} notification(s) envoyée(s).`);
process.exit(0);
