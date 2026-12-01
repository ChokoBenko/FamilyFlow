// Connexion (identifiant + mot de passe) et synchronisation entre les iPhone du foyer, via Firebase (gratuit).
// Les comptes se créent dans la console Firebase : seuls ces comptes peuvent entrer.
// Toutes les données du foyer tiennent dans un seul document : foyers/<code du foyer>.

import { FIREBASE_CONFIG } from './config.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2';
const CODE_KEY = 'ff-foyer';
const JOIN_KEY = 'ff-joining';
const WAS_IN_KEY = 'ff-connecte';

let fb = null;            // modules Firebase chargés
let auth = null;
let user;                 // undefined = inconnu, null = déconnecté
let ref = null;
let timer = null;
let unsubscribe = null;
let lastPushed = 0;
let status = { ok: false, label: 'Connexion…', detail: '' };
let onRemote = () => {};
let getLocal = () => null;
let redraw = () => {};
let offline = false;

const configured = () => !!(FIREBASE_CONFIG && FIREBASE_CONFIG.apiKey && !FIREBASE_CONFIG.apiKey.startsWith('COLLE'));
const code = () => localStorage.getItem(CODE_KEY);
const time = () => new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

function setStatus(ok, label, detail = '') {
  status = { ok, label, detail };
  redraw();
}

async function init() {
  if (!configured()) { user = null; redraw(); return; }
  try {
    const [app, store, authMod] = await Promise.all([
      import(`${SDK}/firebase-app.js`),
      import(`${SDK}/firebase-firestore.js`),
      import(`${SDK}/firebase-auth.js`),
    ]);
    fb = { ...app, ...store, ...authMod };
    const firebaseApp = fb.getApps()[0] || fb.initializeApp(FIREBASE_CONFIG);
    auth = fb.getAuth(firebaseApp);
    fb.db = fb.getFirestore(firebaseApp);
    fb.onAuthStateChanged(auth, (u) => {
      user = u;
      if (u) { localStorage.setItem(WAS_IN_KEY, '1'); connect(); } else { disconnect(); }
      redraw();
    });
  } catch {
    // Pas de réseau au démarrage : si on s'était déjà connecté, on ouvre l'app avec les données de l'iPhone
    offline = true;
    user = localStorage.getItem(WAS_IN_KEY) ? { offline: true } : null;
    setStatus(false, 'Hors connexion', 'La synchro reprendra au prochain lancement avec internet.');
  }
}

function disconnect() {
  unsubscribe?.();
  unsubscribe = null;
  ref = null;
}

function connect() {
  if (!fb || !user || user.offline || !code()) return;
  disconnect();
  ref = fb.doc(fb.db, 'foyers', code());
  unsubscribe = fb.onSnapshot(ref, (snap) => {
    if (!snap.exists()) {
      if (localStorage.getItem(JOIN_KEY) === '1') {
        setStatus(false, 'Foyer introuvable', 'Vérifie le lien ou le code reçu.');
        return;
      }
      push(getLocal());
      return;
    }
    const data = snap.data();
    if (data.updatedAt && data.updatedAt === lastPushed) {
      setStatus(true, 'Synchronisé', `Dernier échange : ${time()}`);
      return;
    }
    try {
      // Premier branchement d'un nouvel iPhone : il prend le foyer tel quel
      const replace = localStorage.getItem(JOIN_KEY) === '1';
      localStorage.removeItem(JOIN_KEY);
      onRemote(JSON.parse(data.state), { replace });
      setStatus(true, 'Synchronisé', `Dernier échange : ${time()}`);
    } catch {
      setStatus(false, 'Données reçues illisibles');
    }
  }, (err) => setStatus(false, 'Synchro impossible', err.code === 'permission-denied'
    ? 'Ce compte n’a pas accès au foyer (voir les règles Firestore).' : err.message));
}

async function push(local) {
  if (!ref || !local) return;
  try {
    lastPushed = local.updatedAt;
    await fb.setDoc(ref, { state: JSON.stringify(local), updatedAt: local.updatedAt });
  } catch (err) {
    setStatus(false, 'Envoi impossible', err.message);
  }
}

const AUTH_ERRORS = {
  'auth/invalid-credential': 'Identifiant ou mot de passe incorrect.',
  'auth/wrong-password': 'Identifiant ou mot de passe incorrect.',
  'auth/user-not-found': 'Identifiant ou mot de passe incorrect.',
  'auth/invalid-email': 'L’identifiant doit être une adresse e-mail.',
  'auth/too-many-requests': 'Trop d’essais. Réessaie dans quelques minutes.',
  'auth/network-request-failed': 'Pas de connexion internet.',
};

export const Sync = {
  start(receive, getState, render) {
    onRemote = receive;
    getLocal = getState;
    redraw = render;
    init();
  },

  /** 'local' (Firebase non configuré), 'loading', 'signedOut' ou 'signedIn'. */
  authState() {
    if (!configured()) return 'local';
    if (user === undefined) return 'loading';
    return user ? 'signedIn' : 'signedOut';
  },

  userEmail() { return user && !user.offline ? user.email : null; },

  async signIn(email, password) {
    if (!auth) throw new Error(offline ? 'Pas de connexion internet.' : 'Connexion en cours de préparation, réessaie.');
    try {
      await fb.signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      throw new Error(AUTH_ERRORS[err.code] || 'Connexion impossible.');
    }
  },

  async resetPassword(email) {
    if (!auth) throw new Error('Pas de connexion internet.');
    await fb.sendPasswordResetEmail(auth, email.trim());
  },

  async signOut() {
    localStorage.removeItem(WAS_IN_KEY);
    disconnect();
    if (auth) await fb.signOut(auth);
    user = null;
    redraw();
  },

  schedulePush(local) {
    if (!ref) return;
    clearTimeout(timer);
    timer = setTimeout(() => push(local), 1200);
  },

  status() {
    return { configured: configured(), code: code(), ...status };
  },

  createFamily() {
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    const c = Array.from(bytes, (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
    localStorage.setItem(CODE_KEY, c);
    localStorage.removeItem(JOIN_KEY);
    setStatus(false, 'Connexion…');
    connect();
  },

  join(c) {
    if (!/^[a-z0-9]{12,40}$/i.test(c)) return false;
    localStorage.setItem(CODE_KEY, c);
    localStorage.setItem(JOIN_KEY, '1');
    setStatus(false, 'Connexion…');
    connect();
    return true;
  },

  leave() {
    disconnect();
    localStorage.removeItem(CODE_KEY);
    localStorage.removeItem(JOIN_KEY);
  },

  inviteLink() {
    return `${location.origin}${location.pathname}?foyer=${code()}`;
  },
};
