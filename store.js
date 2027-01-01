/* 資料存取層：有 Firebase 設定就用 Firebase，沒有就用單機試用模式。
   介面：init / onUser / login / logout / get / set / del / list / watch / createAccount / resetPassword / removeAccount / changePassword */
(function () {
  const ADMIN = 'admin';
  const FIRST_PASSWORD = '8888';
  const pw = p => 'mg-' + p;               // Firebase 密碼至少 6 碼，統一補前綴
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  const deep = (a, b) => { const o = { ...(a || {}) }; for (const k in b) o[k] = isObj(b[k]) ? deep(o[k], b[k]) : b[k]; return o; };
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

  function local() {
    const K = 'mgw:';
    let cb = () => {};
    const read = p => { try { return JSON.parse(localStorage.getItem(K + p)); } catch (e) { return null; } };
    const write = (p, d) => { try { localStorage.setItem(K + p, JSON.stringify(d)); } catch (e) { throw new Error('瀏覽器暫存空間已滿，正式版（Firebase）不受此限制'); } };
    const emit = () => { const id = sessionStorage.getItem(K + 'uid'); cb(id ? { uid: id, ...read('users/' + id) } : null); };
    const s = {
      demo: true,
      async init() {
        if (!read('users/admin')) { write('users/admin', { username: ADMIN, name: '總部管理者', role: 'admin', password: FIRST_PASSWORD }); write('logins/admin', { uid: 'admin' }); }
      },
      onUser(f) { cb = f; emit(); },
      async login(u, p) {
        const l = read('logins/' + u), user = l && read('users/' + l.uid);
        if (!user || user.password !== p) throw new Error('帳號或密碼錯誤');
        sessionStorage.setItem(K + 'uid', l.uid); emit();
      },
      async logout() { sessionStorage.removeItem(K + 'uid'); emit(); },
      async get(p) { return read(p); },
      async set(p, d, merge) { write(p, merge ? deep(read(p), d) : d); },
      async del(p) { localStorage.removeItem(K + p); },
      async list(c) {
        return Object.keys(localStorage).filter(k => k.startsWith(K + c + '/') && k.slice((K + c + '/').length).indexOf('/') < 0)
          .map(k => ({ id: k.slice((K + c + '/').length), ...read(k.slice(K.length)) }));
      },
      watch() { return () => {}; },
      async createAccount({ username, password, name, branch }) {
        if (read('logins/' + username)) throw new Error('帳號已存在');
        const id = uid();
        write('users/' + id, { username, password, name, branch, role: 'branch' }); write('logins/' + username, { uid: id });
      },
      async resetPassword(user, password) { write('users/' + user.id, { ...read('users/' + user.id), password }); },
      async removeAccount(user) { localStorage.removeItem(K + 'users/' + user.id); localStorage.removeItem(K + 'logins/' + user.username); },
      async changePassword(oldP, newP) {
        const id = sessionStorage.getItem(K + 'uid'), u = read('users/' + id);
        if (u.password !== oldP) throw new Error('目前密碼錯誤');
        write('users/' + id, { ...u, password: newP });
      }
    };
    return s;
  }

  function firebase(config) {
    const V = 'https://www.gstatic.com/firebasejs/10.12.2/';
    const ADMIN_EMAIL = 'admin@mega-weekly.app';
    let A, F, app, auth, db, userCb = () => {}, busy = false;
    const ref = p => F.doc(db, p);
    const s = {
      demo: false,
      async init() {
        const [core, a, f] = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map(m => import(V + m)));
        A = a; F = f; app = core.initializeApp(config); s.core = core;
        auth = A.getAuth(app); db = F.getFirestore(app);
        if (config.emulator) { A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); F.connectFirestoreEmulator(db, '127.0.0.1', 8080); }
      },
      async emitUser(u) {
        if (!u) return userCb(null);
        const d = await s.get('users/' + u.uid);
        if (!d) { await A.signOut(auth); throw new Error('此帳號已停用'); }
        userCb({ uid: u.uid, ...d });
      },
      onUser(f) { userCb = f; A.onAuthStateChanged(auth, u => { if (!busy) s.emitUser(u).catch(() => userCb(null)); }); },
      async login(username, password) {
        busy = true;
        try {
          let email = ADMIN_EMAIL;
          if (username !== ADMIN) { const l = await s.get('logins/' + username); if (!l) throw new Error('帳號或密碼錯誤'); email = l.email; }
          let cred;
          try { cred = await A.signInWithEmailAndPassword(auth, email, pw(password)); }
          catch (e) {
            // 第一次使用：尚未建立管理者時，用 admin / 8888 自動建立
            if (username !== ADMIN || password !== FIRST_PASSWORD || await s.get('meta/setup')) throw new Error('帳號或密碼錯誤');
            cred = await A.createUserWithEmailAndPassword(auth, email, pw(password)).catch(async () => A.signInWithEmailAndPassword(auth, email, pw(password)));
          }
          if (username === ADMIN && !(await s.get('meta/setup'))) {
            const b = F.writeBatch(db);
            b.set(ref('users/' + cred.user.uid), { username: ADMIN, name: '總部管理者', role: 'admin' });
            b.set(ref('meta/setup'), { at: Date.now() });
            await b.commit();
          }
          await s.emitUser(cred.user);
        } finally { busy = false; }
      },
      logout: () => A.signOut(auth),
      async get(p) { const d = await F.getDoc(ref(p)); return d.exists() ? d.data() : null; },
      set: (p, d, merge) => F.setDoc(ref(p), d, { merge: !!merge }),
      del: p => F.deleteDoc(ref(p)),
      async list(c) { const q = await F.getDocs(F.collection(db, c)); return q.docs.map(d => ({ id: d.id, ...d.data() })); },
      watch(p, f) { return F.onSnapshot(ref(p), d => { if (d.exists() && !d.metadata.hasPendingWrites) f(d.data()); }, () => {}); },
      async makeAuthUser(password) {
        const email = 'u-' + uid() + '@mega-weekly.app';
        const second = s.core.initializeApp(config, 'maker-' + uid()), a2 = A.getAuth(second);
        if (config.emulator) A.connectAuthEmulator(a2, 'http://127.0.0.1:9099', { disableWarnings: true });
        const c = await A.createUserWithEmailAndPassword(a2, email, pw(password));
        await A.signOut(a2); await s.core.deleteApp(second);
        return { email, uid: c.user.uid };
      },
      async createAccount({ username, password, name, branch }) {
        if (username === ADMIN || await s.get('logins/' + username)) throw new Error('帳號已存在');
        const n = await s.makeAuthUser(password), b = F.writeBatch(db);
        b.set(ref('users/' + n.uid), { username, name, branch, role: 'branch' });
        b.set(ref('logins/' + username), { email: n.email });
        await b.commit();
      },
      // 免費方案不能直接改別人的密碼：改為建立新的登入身分，並停用舊的
      async resetPassword(user, password) {
        const n = await s.makeAuthUser(password), b = F.writeBatch(db);
        b.set(ref('users/' + n.uid), { username: user.username, name: user.name, branch: user.branch, role: 'branch' });
        b.set(ref('logins/' + user.username), { email: n.email });
        b.delete(ref('users/' + user.id));
        await b.commit();
      },
      async removeAccount(user) { const b = F.writeBatch(db); b.delete(ref('users/' + user.id)); b.delete(ref('logins/' + user.username)); await b.commit(); },
      async changePassword(oldP, newP) {
        const u = auth.currentUser;
        await A.reauthenticateWithCredential(u, A.EmailAuthProvider.credential(u.email, pw(oldP))).catch(() => { throw new Error('目前密碼錯誤'); });
        await A.updatePassword(u, pw(newP));
      }
    };
    return s;
  }

  window.makeStore = () => (window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey) ? firebase(window.FIREBASE_CONFIG) : local();
})();
