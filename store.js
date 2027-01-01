/* 資料存取層：有 Firebase 設定就用 Firebase，沒有就用單機試用模式。
   介面：init / onUser / login / logout / get / set / del / list / watch / saveAccount / removeAccount
   登入一律用 Google；誰能進來、看哪一院，由 access/{gmail} 決定。 */
(function () {
  const OWNER = 'machbubu611@gmail.com';   // 固定主管理者（firestore.rules 內也要一致）
  const lower = e => String(e || '').trim().toLowerCase();
  const CLOSED = e => e + ' 尚未開通，請聯絡主管理者';
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  const deep = (a, b) => { const o = { ...(a || {}) }; for (const k in b) o[k] = isObj(b[k]) ? deep(o[k], b[k]) : b[k]; return o; };

  function local() {
    const K = 'mgw:';
    let cb = () => {}, bad = () => {};
    const read = p => { try { return JSON.parse(localStorage.getItem(K + p)); } catch (e) { return null; } };
    const write = (p, d) => { try { localStorage.setItem(K + p, JSON.stringify(d)); } catch (e) { throw new Error('瀏覽器暫存空間已滿，正式版（Firebase）不受此限制'); } };
    const emit = () => {
      const email = sessionStorage.getItem(K + 'email');
      if (!email) return cb(null);
      const d = email === OWNER ? { role: 'admin' } : read('access/' + email);
      if (!d) { sessionStorage.removeItem(K + 'email'); cb(null); return bad(new Error(CLOSED(email))); }
      cb({ uid: email, username: email, ...d });
    };
    const s = {
      demo: true, owner: OWNER,
      async init() {},
      onUser(f, onError) { cb = f; bad = onError; emit(); },
      async login() {
        const email = lower(prompt('單機試用：輸入 Gmail 模擬 Google 登入', OWNER));
        if (!email) return;
        sessionStorage.setItem(K + 'email', email); emit();
      },
      async logout() { sessionStorage.removeItem(K + 'email'); emit(); },
      async get(p) { return read(p); },
      async set(p, d, merge) { write(p, merge ? deep(read(p), d) : d); },
      async del(p) { localStorage.removeItem(K + p); },
      async list(c) {
        return Object.keys(localStorage).filter(k => k.startsWith(K + c + '/') && k.slice((K + c + '/').length).indexOf('/') < 0)
          .map(k => ({ id: k.slice((K + c + '/').length), ...read(k.slice(K.length)) }));
      },
      watch() { return () => {}; },
      async saveAccount({ email, role, branches }) { write('access/' + lower(email), role === 'admin' ? { role } : { role, branches }); },
      async removeAccount(email) { localStorage.removeItem(K + 'access/' + email); }
    };
    return s;
  }

  function firebase(config) {
    const V = 'https://www.gstatic.com/firebasejs/10.12.2/';
    let A, F, auth, db, userCb = () => {}, bad = () => {};
    const ref = p => F.doc(db, p);
    const s = {
      demo: false, owner: OWNER,
      async init() {
        const [core, a, f] = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map(m => import(V + m)));
        A = a; F = f; const app = core.initializeApp(config);
        auth = A.getAuth(app); db = F.getFirestore(app);
        if (config.emulator) { A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); F.connectFirestoreEmulator(db, '127.0.0.1', 8080); }
      },
      async emitUser(u) {
        if (!u) return userCb(null);
        const email = lower(u.email);
        const d = email === OWNER ? { role: 'admin' } : await s.get('access/' + email);
        if (!d) { await A.signOut(auth); throw new Error(CLOSED(email)); }
        userCb({ uid: u.uid, username: email, ...d });
      },
      onUser(f, onError) {
        userCb = f; bad = onError;
        A.onAuthStateChanged(auth, u => s.emitUser(u).catch(e => { userCb(null); bad(e); }));
      },
      async login() {
        const provider = new A.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        try {
          // config.emulator 僅供本機測試
          if (config.emulator) await A.signInWithCredential(auth, A.GoogleAuthProvider.credential(JSON.stringify({ sub: window.testEmail, email: window.testEmail, email_verified: true })));
          else await A.signInWithPopup(auth, provider);
        } catch (e) {
          const why = {
            'auth/unauthorized-domain': '此網址尚未加入 Firebase 的「已授權網域」',
            'auth/operation-not-allowed': 'Firebase 尚未啟用 Google 登入',
            'auth/popup-blocked': '瀏覽器擋住了登入視窗，請允許彈出式視窗後再按一次'
          }[e.code];
          if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return;
          throw new Error(why || '登入失敗（' + (e.code || e.message) + '）');
        }
      },
      logout: () => A.signOut(auth),
      async get(p) { const d = await F.getDoc(ref(p)); return d.exists() ? d.data() : null; },
      set: (p, d, merge) => F.setDoc(ref(p), d, { merge: !!merge }),
      del: p => F.deleteDoc(ref(p)),
      async list(c) { const q = await F.getDocs(F.collection(db, c)); return q.docs.map(d => ({ id: d.id, ...d.data() })); },
      watch(p, f) { return F.onSnapshot(ref(p), d => { if (d.exists() && !d.metadata.hasPendingWrites) f(d.data()); }, () => {}); },
      async saveAccount({ email, role, branches }) { await F.setDoc(ref('access/' + lower(email)), role === 'admin' ? { role } : { role, branches }); },
      async removeAccount(email) { await F.deleteDoc(ref('access/' + email)); }
    };
    return s;
  }

  window.makeStore = () => (window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey) ? firebase(window.FIREBASE_CONFIG) : local();
})();
