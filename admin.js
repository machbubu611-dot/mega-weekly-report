/* 管理區：帳號權限、目標與年度業績、每日業績匯入 */
window.Admin = (function () {
  const { comma, liveComma, compress, openMeeting, BRANCHES, CATS, YEARS, HOLIDAYS, store, status, fail, esc, num, has, f, pad, yearTarget } = window.App;
  const root = document.querySelector('#admin');
  let tab = 'view', sel = { branch: BRANCHES[0], year: 2027 }, ov = { year: 2027, month: 0 };
  const opt = (list, cur) => list.map(x => `<option ${String(x) === String(cur) ? 'selected' : ''}>${esc(x)}</option>`).join('');
  const val = v => has(v) ? esc(num(v).toLocaleString('en-US')) : '';
  root.addEventListener('input', e => { if (e.target.inputMode === 'numeric' && !e.isComposing) liveComma(e.target); });
  const clean = v => String(v).trim() === '' ? '' : num(v);

  root.addEventListener('click', e => { const t = e.target.dataset.tab; if (t) { tab = t; render().catch(fail); } });

  async function render() {
    const tabs = [['view', '目標總覽'], ['goal', '目標與年度業績'], ['data', '資料匯入'], ['off', '公休日'], ['mm', '月會資料'], ['acc', '帳號權限']];
    root.innerHTML = `<div class="tabs">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div><div id="pane"></div>`;
    await ({ view: overview, acc, goal, data, off, mm })[tab](root.querySelector('#pane'));
  }

  const readBranches = async () => { const all = {}; await Promise.all(BRANCHES.map(async b => all[b] = (await store.get('branches/' + b)) || {})); return all; };

  /* 六院目標總覽（唯讀） */
  async function overview(p) {
    const all = await readBranches(), y = ov.year, list = ov.month ? [ov.month] : Array.from({ length: 12 }, (_, i) => i + 1);
    const month = (b, m) => (all[b].months || {})[`${y}-${pad(m)}`];
    const isSet = (b, m) => !!(month(b, m) && month(b, m).some(has));
    const v = (b, j) => list.reduce((s, m) => s + (isSet(b, m) ? num(month(b, m)[j]) : 0), 0);
    const bt = b => CATS.reduce((s, _, j) => s + v(b, j), 0), ct = j => BRANCHES.reduce((s, b) => s + v(b, j), 0);
    const all9 = BRANCHES.reduce((s, b) => s + bt(b), 0);
    const pct = (a, b) => b ? (a / b * 100).toFixed(1) + '%' : '—';
    const cell = (a, base) => base ? `<td>${f(a)}<div class="share">${pct(a, base)}</div></td>` : '<td class="muted">未設定</td>';
    const missing = BRANCHES.filter(b => list.some(m => !isSet(b, m)));
    const monthTotal = (b, m) => isSet(b, m) ? month(b, m).reduce((s, x) => s + num(x), 0) : null;
    const yearly = (b, yr, k) => { const x = ((all[b].annual || {})[yr] || {})[k]; return has(x) ? f(num(x)) : '未填'; };
    p.innerHTML = `<div class="card"><h2>各分院銷售類別目標</h2>
      <div class="row"><label>年度<select id="oy">${opt(YEARS, y)}</select></label>
      <label>期間<select id="om"><option value="0">全年</option>${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${ov.month === i + 1 ? 'selected' : ''}>${i + 1}月</option>`).join('')}</select></label></div>
      ${missing.length ? `<p class="red">⚠ 目標尚未設定完整：${missing.join('、')}</p>` : ''}
      <div class="wrap"><table id="ovCat"><tbody><tr><th>銷售類別</th>${BRANCHES.map(b => `<th>${b}</th>`).join('')}<th>六院合計</th></tr>
      ${CATS.map((c, j) => `<tr><th>${c}</th>${BRANCHES.map(b => cell(v(b, j), bt(b))).join('')}${cell(ct(j), all9)}</tr>`).join('')}
      <tr><th>合計</th>${BRANCHES.map(b => `<td class="auto">${bt(b) ? f(bt(b)) : '未設定'}</td>`).join('')}<td class="auto">${all9 ? f(all9) : '未設定'}</td></tr></tbody></table></div>
      <p class="muted">金額下方的百分比：該類別占該院（或六院）目標的比例。</p></div>
      <div class="card"><h2>${y} 年各月目標</h2><div class="wrap"><table id="ovMonth"><tbody><tr><th>月份</th>${BRANCHES.map(b => `<th>${b}</th>`).join('')}<th>六院合計</th></tr>
      ${Array.from({ length: 12 }, (_, i) => { const row = BRANCHES.map(b => monthTotal(b, i + 1)); return `<tr><th>${i + 1}月</th>${row.map(x => `<td>${f(x)}</td>`).join('')}<td class="auto">${row.some(x => x != null) ? f(row.reduce((s, x) => s + (x || 0), 0)) : '—'}</td></tr>`; }).join('')}
      <tr><th>年度目標</th>${BRANCHES.map(b => `<td class="auto">${f(yearTarget(all[b], y))}</td>`).join('')}<td class="auto">${BRANCHES.some(b => yearTarget(all[b], y) != null) ? f(BRANCHES.reduce((s, b) => s + (yearTarget(all[b], y) || 0), 0)) : '—'}</td></tr></tbody></table></div></div>
      <div class="card"><h2>認列總業績與其他設定</h2><div class="wrap"><table><tbody><tr><th>項目</th>${BRANCHES.map(b => `<th>${b}</th>`).join('')}</tr>
      <tr><th>2025 認列總業績</th>${BRANCHES.map(b => `<td>${yearly(b, 2025, 'total')}</td>`).join('')}</tr>
      <tr><th>2026 認列總業績</th>${BRANCHES.map(b => `<td>${yearly(b, 2026, 'total')}</td>`).join('')}</tr>
      <tr><th>在地化進客月目標</th>${BRANCHES.map(b => `<td>${has(all[b].local) ? esc(all[b].local) : 45}</td>`).join('')}</tr></tbody></table></div></div>`;
    p.querySelector('#oy').onchange = e => { ov.year = +e.target.value; render(); };
    p.querySelector('#om').onchange = e => { ov.month = +e.target.value; render(); };
  }

  /* 讀分店預算表：分頁名稱＝分院；A 欄＝收入科目；表頭列有 1月～12月 */
  const KEYS = [/手術收入/, /微整收入/, /電音?波.*收入/, /預防醫學收入/, /減脂收入/, /雷射收入/, /水光收入/, /美容收入/, /產品收入/];
  function parseBudget(buf) {
    const wb = window.XLSX.read(buf), out = {}, notes = [];
    let year = null;
    BRANCHES.forEach(branch => {
      const name = wb.SheetNames.find(s => s.trim() === branch);
      if (!name) return notes.push(`沒有「${branch}」分頁`);
      const rows = window.XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, range: 'A1:AL60' });
      const head = rows.find(r => r.includes('1月') && r.includes('12月'));
      const roc = rows.slice(0, 5).map(r => String(r[0] || '').match(/^\s*(1\d\d)\s*年度/)).find(Boolean);
      if (!head || !roc) return notes.push(`「${branch}」找不到月份列或年度`);
      const y = +roc[1] + 1911;
      if (year && y !== year) return notes.push(`「${branch}」年度與其他分頁不同`);
      year = y;
      const cols = Array.from({ length: 12 }, (_, i) => head.indexOf(`${i + 1}月`));
      const start = rows.indexOf(head) + 1, stop = rows.findIndex((r, i) => i > start && /營業收入淨額/.test(String(r[0])));
      const body = rows.slice(start, stop < 0 ? undefined : stop);
      const found = KEYS.map(k => body.find(r => k.test(String(r[0] || '').trim())));
      const lost = CATS.filter((_, j) => !found[j]);
      if (lost.length) return notes.push(`「${branch}」缺少科目：${lost.join('、')}`);
      body.filter(r => /血淨|其他收入/.test(String(r[0])) && cols.some(c => num(r[c]))).forEach(r => notes.push(`「${branch}」的「${String(r[0]).trim()}」有金額，不在九類內，未匯入`));
      out[branch] = cols.map(c => found.map(r => Math.round(num(r[c]))));
    });
    return { year, out, notes };
  }
  async function saveMonths(branch, months, info) {
    const doc = (await store.get('branches/' + branch)) || {};
    doc.months = { ...(doc.months || {}), ...months };
    if (info) doc.budgetImport = { ...(doc.budgetImport || {}), [info.year]: { file: info.file, at: info.at } };
    await store.set('branches/' + branch, doc);
  }

  /* 公休日：週日固定公休，另加除夕～初四與指定日期；六院共用 */
  async function off(p) {
    const list = [...(((await store.get('settings/holidays')) || {}).list || HOLIDAYS)].sort((a, b) => a.from.localeCompare(b.from));
    const day = s => `${s.replace(/-/g, '/')}（${'日一二三四五六'[new Date(s + 'T00:00').getDay()]}）`;
    p.innerHTML = `<div class="card"><h2>公休日設定（六院共用）</h2>
      <p class="muted">週日固定公休，不用另外加。週報的「倒數營業天數」＝週會日起到月底的週一至週六，扣掉下列日期。</p>
      <form id="addOff" class="row">
        <label>開始日期<input type="date" name="from" required></label>
        <label>結束日期（只有一天可不填）<input type="date" name="to"></label>
        <label>說明<input name="note" placeholder="例：中秋節公休"></label>
        <button class="primary">加入公休日</button>
      </form>
      <div class="wrap"><table id="offList"><tbody><tr><th>日期</th><th>說明</th><th>操作</th></tr>
      ${list.map((h, i) => `<tr><td>${day(h.from)}${h.to !== h.from ? ' ～ ' + day(h.to) : ''}</td><td>${esc(h.note)}</td><td><button class="small" data-off="${i}">移除</button></td></tr>`).join('') || '<tr><td colspan="3">目前只有週日公休</td></tr>'}
      </tbody></table></div></div>`;
    const save = async (next, msg) => { try { await store.set('settings/holidays', { list: next }); await render(); status(msg); } catch (err) { fail(err); } };
    const form = p.querySelector('#addOff');
    form.onsubmit = e => {
      e.preventDefault();
      const from = form.elements.from.value, to = form.elements.to.value || from;
      if (to < from) return status('結束日期不能早於開始日期', true);
      save([...list, { from, to, note: form.elements.note.value.trim() }], '已加入公休日');
    };
    p.querySelectorAll('[data-off]').forEach(b => b.onclick = () => {
      if (confirm('確定移除這筆公休日？')) save(list.filter((_, i) => i !== +b.dataset.off), '已移除');
    });
  }

  /* 月會資料：PDF 逐頁轉圖、圖片直接壓縮，六院共用 */
  let mmYear = 0;
  const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/';
  async function pdfPages(file) {
    if (!window.pdfjsLib) await new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = PDFJS + 'build/pdf.min.js'; s.onload = ok; s.onerror = () => no(new Error('PDF 元件載入失敗，請檢查網路後重試'));
      document.head.appendChild(s);
    });
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'build/pdf.worker.min.js';
    const doc = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer(), cMapUrl: PDFJS + 'cmaps/', cMapPacked: true, standardFontDataUrl: PDFJS + 'standard_fonts/' }).promise;
    const out = [];
    for (let i = 1; i <= doc.numPages; i++) {
      status(`轉換 PDF 第 ${i}/${doc.numPages} 頁…`);
      const page = await doc.getPage(i), view = page.getViewport({ scale: 1600 / page.getViewport({ scale: 1 }).width });
      const c = document.createElement('canvas'); c.width = view.width; c.height = view.height;
      await page.render({ canvasContext: c.getContext('2d'), viewport: view }).promise;
      out.push(await compress(await new Promise(ok => c.toBlob(ok, 'image/png'))));
    }
    return out;
  }
  const readIndex = async () => ((await store.get('settings/materials')) || {}).list || {};
  const dropPages = async (ym, it) => { for (let i = 0; it && i < it.n; i++) await store.del(`settings/mm-${ym}-${it.at}-p${i}`); };
  /* 先寫新頁、再換目錄、最後清舊頁：中途失敗時原本的資料不受影響 */
  async function saveMaterial(ym, files) {
    const pages = [];
    for (const file of [...files].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant', { numeric: true }))) {
      if (/\.pdf$/i.test(file.name)) pages.push(...await pdfPages(file));
      else if (/^image\//.test(file.type)) pages.push(await compress(file));
      else throw new Error(`「${file.name}」不支援，請另存成 PDF 或圖片再上傳`);
    }
    const at = Date.now();
    for (let i = 0; i < pages.length; i++) { status(`上傳第 ${i + 1}/${pages.length} 頁…`); await store.set(`settings/mm-${ym}-${at}-p${i}`, { data: pages[i] }); }
    const list = await readIndex(), old = list[ym];
    list[ym] = { n: pages.length, at, name: files[0].name + (files.length > 1 ? ` 等 ${files.length} 個檔案` : '') };
    await store.set('settings/materials', { list });
    await dropPages(ym, old);
    return pages.length;
  }
  async function mm(p) {
    mmYear ||= new Date(document.querySelector('#meet').value + 'T00:00').getFullYear();
    const list = await readIndex();
    p.innerHTML = `<div class="card"><h2>月會資料（六院共用）</h2>
      <p class="muted">每月可上傳 PDF 或圖片（可一次選多張）。PowerPoint 請先另存成 PDF。重新上傳會取代該月原有內容。主管在週報按「查看月會資料」即可閱讀。</p>
      <div class="row"><label>年度<select id="mmy">${opt(YEARS, mmYear)}</select></label></div>
      <div class="wrap"><table id="mmList"><tbody><tr><th>月份</th><th>目前資料</th><th>上傳</th><th>操作</th></tr>
      ${Array.from({ length: 12 }, (_, i) => { const ym = `${mmYear}-${pad(i + 1)}`, it = list[ym];
        return `<tr><th>${i + 1}月</th><td>${it ? `✔ ${esc(it.name)}（${it.n} 頁）` : '<span class="muted">未上傳</span>'}</td><td><input type="file" data-up="${ym}" accept="application/pdf,image/*" multiple></td><td>${it ? `<button class="small" data-see="${i + 1}">預覽</button> <button class="small" data-del="${ym}">移除</button>` : ''}</td></tr>`; }).join('')}
      </tbody></table></div></div>`;
    p.querySelector('#mmy').onchange = e => { mmYear = +e.target.value; render().catch(fail); };
    p.querySelectorAll('[data-see]').forEach(b => b.onclick = () => openMeeting(mmYear, +b.dataset.see).catch(fail));
    p.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      const ym = b.dataset.del; if (!confirm(`確定移除 ${ym} 的月會資料？`)) return;
      try { const now = await readIndex(), old = now[ym]; delete now[ym]; await store.set('settings/materials', { list: now }); await dropPages(ym, old); await render(); status('已移除'); } catch (err) { fail(err); }
    });
    p.querySelectorAll('[data-up]').forEach(input => input.onchange = async () => {
      const files = [...input.files], ym = input.dataset.up; if (!files.length) return;
      if (list[ym] && !confirm(`${ym} 已有資料，要用新檔案取代嗎？`)) { input.value = ''; return; }
      p.querySelectorAll('[data-up]').forEach(x => x.disabled = true);
      try { const n = await saveMaterial(ym, files); await render(); status(`✔ ${ym} 月會資料已上傳（${n} 頁）`); }
      catch (err) { await render(); fail(err); }
    });
  }

  async function acc(p) {
    const me = window.App.user.username, owner = store.owner;
    const saved = (await store.list('access')).filter(u => u.id !== owner);
    const of = u => { const own = u.branches || [u.branch]; return BRANCHES.filter(b => own.includes(b)); };
    const rank = u => u.role === 'admin' ? -1 : BRANCHES.indexOf(of(u)[0]);
    const users = [{ id: owner, role: 'admin', fixed: true }, ...saved.sort((a, b) => rank(a) - rank(b))];
    p.innerHTML = `<div class="card"><h2>帳號權限</h2>
      <p class="muted">對方用這個 Gmail 按「用 Google 登入」即可進入。主管理者預設全部權限；分院主管只能看、填勾選分院的週報（可複選）。</p>
      <form id="addAcc" class="row">
        <label>身分<select name="role"><option value="branch">分院主管</option><option value="admin">主管理者（全部權限）</option></select></label>
        <label>Gmail<input type="email" name="email" required placeholder="name@gmail.com"></label>
        <fieldset class="checks"><legend>分院（可複選）</legend>${BRANCHES.map(b => `<label><input type="checkbox" name="branches" value="${b}">${b}</label>`).join('')}</fieldset>
        <button class="primary">開通／更新</button>
      </form>
      <div class="wrap"><table><tbody><tr><th>Gmail</th><th>身分</th><th>分院</th><th>操作</th></tr>
      ${users.map(u => `<tr><td>${esc(u.id)}</td><td>${u.role === 'admin' ? '主管理者' : '分院主管'}</td><td>${u.role === 'admin' ? '全部分院' : esc(of(u).join('、'))}</td><td>${u.fixed ? '固定' : u.id === me ? '目前登入' : `<button class="small" data-edit="${esc(u.id)}">修改</button> <button class="small" data-remove="${esc(u.id)}">移除</button>`}</td></tr>`).join('')}
      </tbody></table></div></div>`;
    const form = p.querySelector('#addAcc');
    form.role.onchange = () => { form.querySelector('.checks').disabled = form.role.value === 'admin'; };
    p.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => {
      const u = users.find(x => x.id === b.dataset.edit);
      form.email.value = u.id; form.role.value = u.role; form.role.onchange();
      const own = u.role === 'admin' ? [] : of(u);
      form.querySelectorAll('[name=branches]').forEach(c => c.checked = own.includes(c.value));
      form.scrollIntoView({ block: 'center' });
    });
    form.onsubmit = async e => {
      e.preventDefault();
      const d = { role: form.role.value, branches: [...form.querySelectorAll('[name=branches]:checked')].map(c => c.value), email: form.email.value.trim().toLowerCase() };
      if (d.email === owner || d.email === me) return status('這個帳號已是主管理者，不需修改', true);
      if (d.role === 'branch' && !d.branches.length) return status('請至少勾選一間分院', true);
      if (users.some(u => u.id === d.email) && !confirm(`${d.email} 已開通，要改成新的設定嗎？`)) return;
      try { await store.saveAccount(d); await render(); status('已開通 ' + d.email); } catch (err) { fail(err); }
    };
    p.querySelectorAll('[data-remove]').forEach(b => b.onclick = async () => {
      if (!confirm(`確定移除 ${b.dataset.remove}？週報資料會保留。`)) return;
      try { await store.removeAccount(b.dataset.remove); await render(); } catch (err) { fail(err); }
    });
  }

  async function goal(p) {
    const all = {};
    await Promise.all(BRANCHES.map(async b => all[b] = (await store.get('branches/' + b)) || {}));
    const c = all[sel.branch], y = sel.year;
    const auto = (b, yr) => { const v = yearTarget({ months: all[b].months }, yr); return v == null ? null : v; };
    const ann = BRANCHES.map(b => `<tr><th>${b}</th>${YEARS.map(yr => ['target', 'total'].map(k => k === 'target' && auto(b, yr) != null ? `<td class="auto" title="由每月目標加總">${f(auto(b, yr))}</td>` : `<td><input inputmode="numeric" data-a="${b}|${yr}|${k}" value="${val(((all[b].annual || {})[yr] || {})[k])}"></td>`).join('')).join('')}</tr>`).join('');
    const rows = Array.from({ length: 12 }, (_, i) => {
      const key = `${y}-${pad(i + 1)}`, m = (c.months || {})[key] || [];
      return `<tr><th>${i + 1}月</th>${CATS.map((_, j) => `<td><input inputmode="numeric" data-g="${i},${j}" value="${val(m[j])}"></td>`).join('')}<td class="auto" data-sum="${i}"></td><td><input inputmode="numeric" data-g="${i},9" value="${val((c.actual || {})[key])}"></td></tr>`;
    }).join('');
    p.innerHTML = `<div class="card"><h2>年度目標與最終認列業績（六院）</h2><p class="muted">12 個月目標都設定好的年度，年度目標自動加總（灰底）。</p>
      <div class="wrap"><table><tbody><tr><th rowspan="2">分院</th>${YEARS.map(yr => `<th colspan="2">${yr}</th>`).join('')}</tr><tr>${YEARS.map(() => '<th>年度目標</th><th>認列總業績</th>').join('')}</tr>${ann}</tbody></table></div>
      <p><button class="primary" id="saveA">儲存年度數字</button></p></div>
      <div class="card"><h2>每月銷售類別目標</h2>
      <div class="row"><label>分院<select id="gb">${opt(BRANCHES, sel.branch)}</select></label><label>年度<select id="gy">${opt(YEARS, y)}</select></label>
      <label>在地化進客月目標<input inputmode="numeric" id="gl" value="${has(c.local) ? esc(c.local) : 45}"></label></div>
      <p class="muted">可從 Excel 複製一整塊，點第一格貼上。「本月目標」＝九類合計。「當月認列實績」選填，空白就用每日業績加總。</p>
      <div class="wrap"><table style="min-width:1100px"><tbody><tr><th>月份</th>${CATS.map(x => `<th>${x}</th>`).join('')}<th>本月目標</th><th>當月認列實績</th></tr>${rows}</tbody></table></div>
      <p><button class="primary" id="saveM">儲存每月目標</button></p></div>`;
    const cell = (i, j) => p.querySelector(`[data-g="${i},${j}"]`);
    const sums = () => { for (let i = 0; i < 12; i++) p.querySelector(`[data-sum="${i}"]`).textContent = f(CATS.reduce((s, _, j) => s + num(cell(i, j).value), 0)); };
    sums(); p.oninput = e => { if (e.target.dataset.g) sums(); };
    p.onpaste = e => {
      const at = e.target.dataset.g; if (!at) return;
      const grid = e.clipboardData.getData('text').replace(/\r/g, '').replace(/\n$/, '').split('\n').map(r => r.split('\t'));
      if (grid.length === 1 && grid[0].length === 1) return;
      e.preventDefault();
      const [i, j] = at.split(',').map(Number);
      grid.forEach((r, di) => r.forEach((v, dj) => { const t = cell(i + di, j + dj); if (t) t.value = comma(v.trim()); }));
      sums();
    };
    p.querySelector('#gb').onchange = e => { sel.branch = e.target.value; render(); };
    p.querySelector('#gy').onchange = e => { sel.year = +e.target.value; render(); };
    p.querySelector('#saveA').onclick = async () => {
      try {
        p.querySelectorAll('[data-a]').forEach(i => { const [b, yr, k] = i.dataset.a.split('|'); ((all[b].annual ||= {})[yr] ||= {})[k] = clean(i.value); });
        await Promise.all(BRANCHES.map(b => store.set('branches/' + b, all[b])));
        status('年度數字已儲存');
      } catch (err) { fail(err); }
    };
    p.querySelector('#saveM').onclick = async () => {
      try {
        const latest = (await store.get('branches/' + sel.branch)) || {};
        latest.months ||= {}; latest.actual ||= {}; latest.local = num(p.querySelector('#gl').value);
        for (let i = 0; i < 12; i++) {
          const key = `${sel.year}-${pad(i + 1)}`;
          latest.months[key] = CATS.map((_, j) => clean(cell(i, j).value));
          latest.actual[key] = clean(cell(i, 9).value);
        }
        await store.set('branches/' + sel.branch, latest);
        status('每月目標已儲存');
      } catch (err) { fail(err); }
    };
  }

  /* 讀每日業績活頁簿：分頁名稱＝分院，欄位＝日期、合計 */
  function parseBook(buf) {
    const wb = window.XLSX.read(buf, { cellDates: false }), out = {}, skipped = [];
    wb.SheetNames.forEach(name => {
      const tab = BRANCHES.find(b => name.trim() === b);   // 分頁名稱是分院；否則看 C 欄的分院名稱
      let used = 0;
      window.XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true }).forEach(r => {
        const branch = tab || BRANCHES.find(b => String(r[2] || '').trim() === b);
        let d = r[0];
        if (typeof d === 'number') { const x = window.XLSX.SSF.parse_date_code(d); d = x && `${x.y}-${pad(x.m)}-${pad(x.d)}`; }
        else { const m = String(d || '').match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/); d = m && `${m[1]}-${pad(m[2])}-${pad(m[3])}`; }
        if (!branch || !d || r[1] === undefined || r[1] === '') return;
        const id = `${branch}_${d.slice(0, 4)}`;
        ((out[id] ||= { days: {} }).days)[d] = num(r[1]);
        used++;
      });
      if (!used) skipped.push(name);
    });
    return { out, skipped };
  }

  /* 依資料庫實際內容顯示各年度是否已匯入每月類別目標 */
  function importState(all) {
    const done = (b, y) => Array.from({ length: 12 }, (_, i) => (all[b].months || {})[`${y}-${pad(i + 1)}`]).filter(m => m && m.some(has));
    const years = YEARS.filter(y => BRANCHES.some(b => done(b, y).length));
    if (!years.length) return '<p class="muted">尚未匯入任何年度的每月銷售類別目標。</p>';
    return years.map(y => {
      const last = BRANCHES.map(b => (all[b].budgetImport || {})[y]).filter(Boolean).sort((a, b) => b.at - a.at)[0];
      const total = b => done(b, y).flat().reduce((s, x) => s + num(x), 0);
      return `<div class="imported" data-year="${y}"><p><b>✔ ${y} 年已匯入</b>${last ? `　<span class="muted">${esc(last.file)}｜${new Date(last.at).toLocaleString('zh-TW', { hour12: false })}</span>` : ''}</p>
        <div class="wrap"><table><tbody><tr><th>分院</th><th>已建檔月數</th><th>九類目標合計</th><th>操作</th></tr>
        ${BRANCHES.map(b => { const n = done(b, y).length; return `<tr><td>${b}</td><td>${n ? n + ' / 12' : '<span class="red">未匯入</span>'}</td><td>${n ? f(total(b)) : '—'}</td><td><button class="small" data-see="${b}|${y}">查看每月類別目標</button></td></tr>`; }).join('')}
        <tr><th>合計</th><th></th><th>${f(BRANCHES.reduce((s, b) => s + total(b), 0))}</th><th></th></tr></tbody></table></div></div>`;
    }).join('');
  }

  /* 寫入後讀回比對，全部一致才算匯入成功 */
  async function writeBudget(year, out, file) {
    const ids = Object.keys(out), info = { year, file, at: Date.now() };
    for (const b of ids) await saveMonths(b, Object.fromEntries(out[b].map((a, i) => [`${year}-${pad(i + 1)}`, a])), info);
    const all = await readBranches();
    const bad = ids.filter(b => out[b].some((a, i) => JSON.stringify((all[b].months || {})[`${year}-${pad(i + 1)}`]) !== JSON.stringify(a)));
    if (bad.length) throw new Error('匯入未完成，請重新上傳：' + bad.join('、'));
    sel.year = year; ov = { year, month: 0 };
  }

  async function data(p) {
    const [docs, all] = await Promise.all([store.list('daily'), readBranches()]);
    p.innerHTML = `<div class="card"><h2>匯入分店預算表</h2>
      <p>上傳「分店合併預算表」Excel，讀取各分院分頁的九類每月目標。選好檔案就直接建檔到「每月銷售類別目標」。同年度已有資料或檔案有問題時，會先詢問。</p>
      <input type="file" id="budget" accept=".xlsx,.xls">${importState(all)}</div>
      <div class="card"><h2>匯入每日業績</h2>
      <p>選擇「每日業績」的 Excel（A 欄日期、B 欄合計；分頁名稱是分院，或 C 欄填分院名稱），或系統附的「初始資料.json」、目標檔（.json）。同一天以最新匯入的為準。</p>
      <input type="file" id="file" accept=".xlsx,.xls,.json"></div>
      <div class="card"><h2>目前資料</h2><div class="wrap"><table><tbody><tr><th>分院</th><th>年度</th><th>天數</th><th>起訖日</th><th>合計</th></tr>
      ${docs.sort((a, b) => BRANCHES.indexOf(a.id.split('_')[0]) - BRANCHES.indexOf(b.id.split('_')[0]) || a.id.localeCompare(b.id)).map(d => { const [b, y] = d.id.split('_'), k = Object.keys(d.days).sort(); return `<tr><td>${esc(b)}</td><td>${y}</td><td>${k.length}</td><td>${k[0]} ～ ${k[k.length - 1]}</td><td>${f(k.reduce((s, x) => s + d.days[x], 0))}</td></tr>`; }).join('') || '<tr><td colspan="5">尚未匯入</td></tr>'}
      </tbody></table></div></div>`;
    p.querySelectorAll('[data-see]').forEach(b => b.onclick = () => {
      const [branch, y] = b.dataset.see.split('|'); sel = { branch, year: +y }; tab = 'goal'; render().catch(fail);
    });
    p.querySelector('#budget').onchange = async e => {
      const file = e.target.files[0]; if (!file) return;
      try {
        status('讀取中…');
        const { year, out, notes } = parseBudget(await file.arrayBuffer()), ids = Object.keys(out);
        e.target.value = '';
        if (!ids.length) throw new Error('讀不到任何分院目標：' + notes.join('；'));
        const old = ids.filter(b => Object.keys(all[b].months || {}).some(k => k.startsWith(year + '-') && all[b].months[k].some(has)));
        const ask = [...notes, ...(old.length ? [`${year} 年已有資料（${old.join('、')}），會以這個檔案覆蓋`] : [])];
        if (ask.length && !confirm(ask.join('\n') + '\n\n要繼續匯入嗎？')) return status('已取消，沒有變更');
        status('匯入中…');
        await writeBudget(year, out, file.name);
        await render();
        status(`✔ ${year} 年已匯入 ${ids.length} 院，每月銷售類別目標已建檔`);
      } catch (err) { fail(err); }
    };
    p.querySelector('#file').onchange = async e => {
      const file = e.target.files[0]; if (!file) return;
      try {
        status('匯入中…');
        let out, skipped = [];
        let targets = {};
        if (file.name.endsWith('.json')) { const j = JSON.parse(await file.text()); out = j.daily; targets = j.targets || {}; }
        else ({ out, skipped } = parseBook(await file.arrayBuffer()));
        const ids = Object.keys(out || {}).filter(id => BRANCHES.includes(id.split('_')[0]));
        const goals = Object.keys(targets).filter(b => BRANCHES.includes(b));
        if (!ids.length && !goals.length) throw new Error('找不到資料，請確認分頁名稱是分院名稱');
        for (const id of ids) {
          const old = (await store.get('daily/' + id)) || { days: {} };
          await store.set('daily/' + id, { days: { ...old.days, ...out[id].days } });
        }
        for (const b of goals) await saveMonths(b, targets[b]);
        await render();
        status([goals.length ? `已匯入 ${goals.length} 院的每月類別目標` : '', ids.length ? `已匯入 ${ids.length} 筆分院年度業績` : ''].filter(Boolean).join('；') + (skipped.length ? `（略過分頁：${skipped.join('、')}）` : ''));
      } catch (err) { fail(err); }
    };
  }
  return { render };
})();
