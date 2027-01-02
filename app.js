/* 美加醫美 分院週報 */
(function () {
const BRANCHES = ['台北仁愛', '桃園中正', '新竹光明', '台中向上', '台中崇德', '高雄巨蛋'];
const CATS = ['整形手術類(48%)', '微整針劑類(48%)', '電波音波類(61%)', '針劑類(預防醫學)(70%)', '科技減脂類(62%)', '雷射光療類(67%)', '水光類(含YPRP)(73%)', '美容 SPA類(90%)', '產品類(87%)'];
const YEARS = [2025, 2026, 2027];
const NUM = '一二三四五';
/* 公休日預設值（除夕～初四）；管理區一旦儲存過，就以資料庫內容為準。週日固定公休 */
const HOLIDAYS = [
  { from: '2025-01-28', to: '2025-02-01', note: '農曆春節（除夕～初四）' },
  { from: '2026-02-16', to: '2026-02-20', note: '農曆春節（除夕～初四）' },
  { from: '2027-02-05', to: '2027-02-09', note: '農曆春節（除夕～初四）' }
];
let holidays = HOLIDAYS;
const store = window.makeStore();
let user = null, view = 'edit', P = false;
let cfg = {}, daily = {}, S = {}, IMG = {}, prevS = {};
const auto = new Set();   // 由上週計畫帶入、主管還沒改過的欄位：不存檔，每次都取上週最新內容
const TOOL = 'https://machbubu611-dot.github.io/appointment-analyzer/';
let rid = '', fresh = false, pending = {}, timer = null, unwatch = () => {}, seq = 0;
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

/* ---------- 小工具 ---------- */
function status(msg, err) { const e = $('#status'); e.textContent = msg || ''; e.className = err ? 'err' : ''; clearTimeout(e.t); if (msg && !err) e.t = setTimeout(() => e.textContent = '', 2500); }
const fail = e => { console.error(e); status(e.message || '發生錯誤', true); };
const num = v => { const x = parseFloat(String(v ?? '').replace(/[,，\s]/g, '')); return isFinite(x) ? x : 0; };
const has = v => v !== undefined && v !== null && String(v).trim() !== '';
const n = k => num(S[k]);
const div = (a, b) => b ? a / b : null;
const f = v => v == null ? '—' : Math.round(v).toLocaleString('en-US');
const pc = v => v == null ? '—' : Math.round(v * 100) + '%';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/* 數字欄位固定千分位；不是純數字的內容原樣保留 */
const comma = v => {
  const m = String(v ?? '').replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 65248)).replace(/[,，\s]/g, '').match(/^(-?)(\d*)(\.\d*)?$/);
  return m ? m[1] + m[2].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (m[3] || '') : String(v ?? '');
};
function liveComma(el) {
  const next = comma(el.value); if (next === el.value) return;
  const before = el.value.slice(0, el.selectionStart).replace(/[,，\s]/g, '').length;
  el.value = next;
  let p = 0; for (let c = 0; p < next.length && c < before; p++) if (next[p] !== ',') c++;
  el.setSelectionRange(p, p);
}
const pad = x => String(x).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const slash = d => iso(d).replace(/-/g, '/');
const add = (d, x) => { const r = new Date(d); r.setDate(r.getDate() + x); return r; };
const monday = d => add(d, -((d.getDay() + 6) % 7));

/* 週會日（週一）→ 上週、本週；本月區塊以「上週週一」所在月份為準 */
function dates(meet) {
  const m = new Date((meet || $('#meet').value) + 'T00:00');
  const a = add(m, -7);
  return { meet: m, y: a.getFullYear(), m: a.getMonth() + 1,
    last: `${slash(a)} – ${slash(add(m, -1))}`, next: `${slash(m)} – ${slash(add(m, 6))}` };
}

/* ---------- 後台數字 ---------- */
const annual = y => (cfg.annual || {})[y] || {};
function monthSum(y, m) {
  const days = (daily[y] || {}).days || {}, pre = `${y}-${pad(m)}-`;
  const ks = Object.keys(days).filter(k => k.startsWith(pre));
  return ks.length ? ks.reduce((s, k) => s + days[k], 0) : null;
}
function actual(y, m) { const v = (cfg.actual || {})[`${y}-${pad(m)}`]; return has(v) ? num(v) : monthSum(y, m); }
function months(y, from, to) { let s = 0; const miss = []; for (let m = from; m <= to; m++) { const v = actual(y, m); if (v == null) miss.push(m); else s += v; } return { s, miss }; }
function catTargets(y, m) { const a = (cfg.months || {})[`${y}-${pad(m)}`]; return a && a.some(has) ? CATS.map((_, i) => num(a[i])) : null; }
function yearTarget(c, y) {
  const ms = Array.from({ length: 12 }, (_, i) => (c.months || {})[`${y}-${pad(i + 1)}`]);
  if (ms.every(a => a && a.some(has))) return ms.reduce((s, a) => s + a.reduce((t, v) => t + num(v), 0), 0);
  const v = ((c.annual || {})[y] || {}).target;
  return has(v) ? num(v) : null;
}
const localTarget = () => has(cfg.local) ? num(cfg.local) : 45;

/* ---------- 版面元件 ---------- */
const I = (k, span) => { const s = span ? ` colspan="${span}"` : '';
  if (!P) return `<td${s}><input placeholder=" " data-k="${k}" value="${esc(comma(S[k]))}" inputmode="numeric"></td>`;
  return `<td${s}>${!has(S[k]) ? '' : /^-?[\d,]+(\.\d+)?$/.test(String(S[k]).trim()) ? f(n(k)) : esc(S[k])}</td>`; };
const T = (k, span, cls) => { const s = span ? ` colspan="${span}"` : '';
  return P ? `<td class="txt"${s}>${esc(S[k])}</td>` : `<td${s}><textarea placeholder=" " data-k="${k}" rows="1">${esc(S[k])}</textarea></td>`; };
const A = (v, cls, attr) => `<td class="auto ${cls || ''}" ${attr || ''}>${v}</td>`;
const gap = v => v == null ? A('—') : A(v > 0 ? f(v) : v < 0 ? '超標 ' + f(-v) : '0', v > 0 ? 'red' : 'green');
const cg = w => w ? '<colgroup>' + w.map(x => `<col style="width:${x}%">`).join('') + '</colgroup>' : '';
const tb = (w, body) => `<div class="wrap"><table>${cg(w)}<tbody>${body}</tbody></table></div>`;
/* 倒數營業天數：週會日（含）起到該月月底，扣掉週日與公休日 */
function openDays() {
  const { meet, y, m } = dates(), first = new Date(y, m - 1, 1), end = new Date(y, m, 0);
  let c = 0;
  for (let d = meet > first ? meet : first; d <= end; d = add(d, 1)) { const k = iso(d); if (d.getDay() && !holidays.some(h => k >= h.from && k <= h.to)) c++; }
  return { c, over: meet > end };
}
const H = a => '<tr>' + a.map(x => `<th>${x}</th>`).join('') + '</tr>';
const warn = (t, ok) => P ? '' : `<p class="${ok ? 'green' : 'red'}">${ok ? '✓' : '⚠'} ${t}</p>`;

/* ---------- 一、年度 ---------- */
function sec1() {
  const d = dates(), { y, m } = d;
  const filled = has(S.ya), acc = filled ? n('ya') : null;
  const target = yearTarget(cfg, y);
  const g = target == null || !filled ? null : target - acc, left = dates().meet.getFullYear() > y ? 0 : 12 - dates().meet.getMonth();   // 以週會日所在月份起算
  const prev = months(y - 1, 1, m);
  const same = !prev.miss.length ? prev.s : (m === 12 && has(annual(y - 1).total) ? num(annual(y - 1).total) : null);
  const full = months(y - 1, 1, 12);
  const total = has(annual(y - 1).total) ? num(annual(y - 1).total) : (!full.miss.length ? full.s : null);
  const grow = same && filled ? acc / same - 1 : null;
  let h = `<h2>一、年度達成狀況（${y}年）</h2>` + tb(null, H(['年度目標', '年度累計業績', '年度缺口', '年度達成％', '年度同期成長', '剩下幾個月', '月均值目標', `${y - 1}年度總業績`]) +
    `<tr>${A(target == null ? '未設定' : f(target))}${I('ya')}${gap(g)}${A(pc(target && filled ? acc / target : null))}${A(pc(grow), grow < 0 ? 'red' : 'green')}${A(left)}${A(g == null || !left ? '—' : f(Math.max(g, 0) / left))}${A(total == null ? '未填' : f(total))}</tr>`);
  return h;
}

/* ---------- 二、本月 ---------- */
function sec2() {
  const { y, m } = dates(), t = catTargets(y, m), mt = t ? t.reduce((a, b) => a + b, 0) : null;
  const a = n('ma'), g = mt == null ? null : mt - a, same = actual(y - 1, m);
  const cmp = same != null && has(S.ma), od = openDays();
  let h = `<h2>二、本月目標進度（${y}年${m}月 整月數字）${P ? '' : '<span class="h2note">當本週有跨月時，先填寫上個月完整月份數據資料。</span>'}</h2><h3>1. 本月進度</h3>` + tb(null,
    H(P ? ['本月目標', '本月業績<br>累計', '本月<br>達成率', '本月目標<br>缺口', '倒數<br>營業天數', '每日進度', '本月同期<br>業績', '本月同期<br>成長％', '本月同期<br>差額'] : ['本月目標', '本月業績累計', '本月達成率', '本月目標缺口', '倒數營業天數', '每日進度', '本月同期業績', '本月同期成長％', '本月同期差額']) +
    `<tr>${A(mt == null ? '未設定' : f(mt))}${I('ma')}${A(mt && has(S.ma) ? pc(a / mt) : '—', mt && has(S.ma) ? (a < mt ? 'red' : 'green') : '')}${gap(g)}${A(od.over ? '0<span class="cap">本月已結束</span>' : od.c)}${A(g != null && od.c ? f(Math.max(g, 0) / od.c) : '—')}${A(same == null ? '—' : f(same))}` +
    `${A(cmp && same ? pc(a / same - 1) : '—', cmp && a < same ? 'red' : 'green')}${A(cmp ? f(a - same) : '—', cmp && a < same ? 'red' : 'green')}</tr>`);
  const tot = CATS.reduce((s, _, i) => s + n('c' + i), 0);
  const part = (from, to, fn) => { let s = 0; for (let i = from; i <= to; i++) s += fn(i); return s; };
  const nf = t ? part(4, 8, i => t[i]) : null, na = part(4, 8, i => n('c' + i));
  let r = `<tr><th rowspan="2">項目（單品／套組）</th><th colspan="2">${y}當月預估</th><th colspan="6">${y}本月目前進度</th></tr>` +
    H(['業績達成', '佔比', '本月累計業績', '實際佔比％', '缺口', '佔比差額%', '養客金額', '佔比／達成']);
  CATS.forEach((name, i) => {
    const e = div(n('c' + i), tot), p = mt ? t[i] / mt : null, df = e == null || p == null ? null : e - p;
    r += `<tr><th>${name}</th>${A(t ? f(t[i]) : '—')}${A(pc(p))}${I('c' + i)}${A(pc(e))}${gap(t ? t[i] - n('c' + i) : null)}${A(df == null ? '—' : (df > 0 ? '+' : '') + pc(df), df < 0 ? 'red' : 'green')}`;
    const K = (title, v, note) => `<span class="cap">${title}</span>${v}${note ? `<span class="cap">${note}</span>` : ''}`;
    if (i === 0) r += A(K('養客目標金額', f(nf)), '', 'rowspan="4"') + A(K('養客目標佔比', pc(mt ? nf / mt : null)), '', 'rowspan="4"');
    if (i === 4) { const q = nf ? na / nf : null; r += A(K('養客累計業績', f(na)), '', 'rowspan="5"') + A(K('養客達成率', pc(q), '目標 80%'), q == null ? '' : q >= .8 ? 'green' : 'red', 'rowspan="5"'); }
    r += '</tr>';
  });
  r += `<tr><th>合計</th>${A(f(mt))}${A(mt ? '100%' : '—')}${A(f(tot))}${A(tot ? '100%' : '—')}${gap(mt == null ? null : mt - tot)}${A('—')}${A('')}${A('')}</tr>`;
  h += '<h3>2. 銷售類別分析、跟進</h3>' + tb([17, 11, 7, 12, 9, 11, 9, 12, 12], r);
  if (tot && a && tot !== a) h += warn(`類別合計 ${f(tot)} 與本月業績累計 ${f(a)} 不一致`);
  return h;
}

/* ---------- 共用：圖片 ---------- */
function shot(k, title) {
  const src = IMG[k];
  if (P) return `<h3>${title}</h3>` + (src ? `<img class="shot" src="${src}">` : '<div class="none">尚未上傳圖片</div>');
  return `<h3>${title} <a class="tool" href="${TOOL}" target="_blank" rel="noopener">開啟預約分析工具 ↗</a></h3>` +
    `<p class="muted hint">請下載預約表上傳至連結後，儲存對應週次的圖片上傳。${k === 'next' ? '下週預估只需整張上傳，系統會自動保留上方整間店狀況。' : ''}</p><div class="pic"><label class="drop">點此或拖曳上傳圖片<input type="file" accept="image/*" data-img="${k}" hidden>${src ? `<img src="${src}">` : ''}</label>${src ? `<button type="button" class="delimg" data-del="${k}" title="刪除圖片" aria-label="刪除圖片">✕</button>` : ''}</div>`;
}

/* ---------- 三、上週 ---------- */
function sec3a() {
  const g = n('lg') - n('la');
  return `<h2>三、上週績效目標分析（${dates().last}）</h2><h3>1. 績效預估</h3>` + tb([20, 30, 20, 30],
    `<tr><th>上週業績目標</th>${I('lg')}<th>缺口</th>${gap(g)}</tr><tr><th>上週實際達成業績</th>${I('la')}<th>達成率％</th>${A(pc(div(n('la'), n('lg'))))}</tr>`);
}
function kpi() {
  const mt = catTargets(dates().y, dates().m), mtv = mt ? mt.reduce((a, b) => a + b, 0) : 0;
  const t = k => n('n_' + k) + n('o_' + k), rt = (a, b) => pc(div(n(a), n(b)));
  const row = (lab, k) => `<tr><th>${lab}</th>${I('n_' + k, 2)}${I('o_' + k, 2)}${A(f(t(k)))}</tr>`;
  const Q = ['n_s', 'n_x', 'o_s', 'o_x'], ppl = Q.reduce((s, q) => s + n(q + 'p'), 0);
  const r = `<tr><th></th><th colspan="2">新客</th><th colspan="2">舊客</th><th>總數</th></tr>` + row('業績', 'rev') + row('預約客數', 'bk') + row('到店客數', 'vis') +
    `<tr><th>到店率％</th>${A(rt('n_vis', 'n_bk'), '', 'colspan="2"')}${A(rt('o_vis', 'o_bk'), '', 'colspan="2"')}${A(pc(div(t('vis'), t('bk'))))}</tr>` + row('購買人數', 'buy') +
    `<tr><th>成交率％</th>${A(rt('n_buy', 'n_vis'), '', 'colspan="2"')}${A(rt('o_buy', 'o_vis'), '', 'colspan="2"')}${A(pc(div(t('buy'), t('vis'))))}</tr>` +
    `<tr><th>細項</th><th>手術</th><th>其他</th><th>手術</th><th>其他</th>${A(f(t('rev')), '', 'rowspan="2"')}</tr>` +
    `<tr><th>業績</th>${Q.map(q => I(q + 'r')).join('')}</tr><tr><th>人數</th>${Q.map(q => I(q + 'p')).join('')}${A(f(ppl))}</tr>` +
    `<tr><th>客單價</th>${Q.map(q => A(f(div(n(q + 'r'), n(q + 'p'))))).join('')}${A(f(div(t('rev'), ppl)), '', 'rowspan="2"')}</tr>` +
    `<tr><th>平均客單價</th>${['n', 'o'].map(p => A(f(div(n(p + '_rev'), n(p + '_buy'))), '', 'colspan="2"')).join('')}</tr>` +
    `<tr><th>開卡業績</th>${I('card', 4)}${A(pc(div(n('card'), t('rev'))))}</tr>` +
    `<tr><th rowspan="2">本月累積開卡／達成率<br>（以當月業績為目標）</th><th colspan="2">本月累積開卡${P ? '' : '<span class="cap warnnote">若本週跨月，這格仍先填上個月完整月份</span>'}</th><th colspan="2">達成率</th><th rowspan="2"></th></tr><tr>${I('mcard', 2)}${A(pc(div(n('mcard'), mtv)), '', 'colspan="2"')}</tr>`;
  let h = '<h3>3. 新舊客關鍵指標</h3>' + tb([24, 15, 15, 15, 15, 16], r);
  const w = [];
  [['n', '新客'], ['o', '舊客']].forEach(([p, l]) => {
    const c = n(p + '_sp') + n(p + '_xp'), v = n(p + '_sr') + n(p + '_xr');
    if (c !== n(p + '_buy')) w.push(`${l}：手術＋其他人數 ${c}，購買人數 ${n(p + '_buy')}（同一人同時買兩類，算在手術）`);
    if (v !== n(p + '_rev')) w.push(`${l}：手術＋其他業績 ${f(v)}，業績 ${f(n(p + '_rev'))}`);
  });
  return h + w.map(x => warn(x)).join('');   // 只有對不起來時才提醒
}
function follow() {
  const st = n('p1') + n('p2') - n('p3'), loc = [1, 2, 3, 4, 5].reduce((s, i) => s + n('l' + i), 0);
  return '<h3>4. 重點進客跟進分析</h3>' + tb([17, 12, 12, 13, 13, 11, 11, 11], `<tr><th rowspan="2">跟進行銷部<br>導客資源</th>${['累積未成交人數', '上週未成交人數', '上週追回成交人數', '目前累積未成交人數'].map(x => `<th>${x}</th>`).join('')}<th rowspan="2">全店已收訂<br>待收狀況</th><th>已付訂待收人數</th><th>待收尾款</th></tr>` +
    `<tr>${I('p1')}${I('p2')}${I('p3')}${A(f(st))}${I('p4')}${I('p5')}</tr>`) + '<div style="height:6px"></div>' +
    tb(null, H(['在地化進客掌握', '客介客', 'MG同仁介', '店內大使／大使介', '商圈異業結盟', '在地里鄰社群', '總達成', '目標', '達成率']) +
    `<tr><th>本月</th>${[1, 2, 3, 4, 5].map(i => I('l' + i)).join('')}${A(f(loc))}${A(localTarget())}${A(pc(div(loc, localTarget())))}</tr>`);
}
const RES = () => ({ title: '5. 呼應上週執行策略成果說明', w: [10, 30, 31, 29], head: [H(['', '上週策略計畫', '執行成果', '可複製或需調整方向'])],
  rows: [1, 2, 3, 4, 5].map(i => `<tr><th>策略${NUM[i - 1]}<br>執行狀況</th>${T('ps' + i)}${T('r' + i)}${T('a' + i)}</tr>`) });

/* ---------- 四、本週 ---------- */
function plan1() {
  const tot = n('wb') + n('wc');
  return `<h2>四、本週工作目標計畫（${dates().next}）</h2><h3>1. 本週進度績效預估</h3>` + tb(null, H(['本週目標', '本週待收', '本週預估', '本週總業績', '本週缺口']) + `<tr>${I('wa')}${I('wb')}${I('wc')}${A(f(tot))}${gap(n('wa') - tot)}</tr>`);
}
const PLAN = () => ({ title: '3. 本週策略執行計畫', w: [11, 48, 11, 11, 19],
  head: [H(['策略（新主軸／延用）', '相關執行內容：呼應銷售類別、點值、成交率、客單價，如何做？', '負責稽核人', '預估業績', '對應本月哪個OGSM' + (P ? '' : '<br><button type="button" class="small" id="ogsmBtn">查看月會資料</button>')])],
  rows: [1, 2, 3, 4, 5].map(i => `<tr><th>策略${NUM[i - 1]}</th>${T('s' + i)}${T('w' + i)}${I('e' + i)}${T('g' + i)}</tr>`) });

/* 茶會：t{場次}_{欄} 1主題 2日期 3TA 4地點 5新客數 6業績 7進度 8負責人 9結案檢討 */
const teaFilled = r => [1, 2, 3, 4, 5, 6, 7, 8, 9].some(c => has(S[`t${r}_${c}`]));
/* 預設兩場；按＋新增，已填過的場次一定顯示 */
const teaCount = () => Math.max(num(S.teaN) || 2, ...Object.keys(S).map(k => +(k.match(/^t(\d+)_\d$/) || [])[1] || 0).filter(teaFilled));
function TEA() {
  let ids = Array.from({ length: teaCount() }, (_, i) => i + 1);
  ids = ids.filter(teaFilled);
  return { title: '4. 本月茶會執行進度', w: [6, 20, 11, 17, 14, 9, 12, 11],
    head: [H(['場次', '茶會主題', '日期', 'TA／異業／大使／DC', '地點（院內／場外）', '目標<br>新客數', '目標<br>業績', '負責人'])],
    rows: !ids.length ? ['<tr><td colspan="8">本月未填寫茶會</td></tr>'] : ids.map((r, i) => `<tr><th rowspan="2">${i + 1}</th>${[1, 2, 3, 4].map(c => T(`t${r}_${c}`)).join('')}${I(`t${r}_5`)}${I(`t${r}_6`)}${T(`t${r}_8`)}</tr>` +
      `<tr><th>目前進度</th>${T(`t${r}_7`, 2)}<th>結案檢討</th>${T(`t${r}_9`, 3)}</tr>`) };
}
function teaEdit() {
  const fld = (r, c, label, cls) => `<label class="${cls || ''}">${label}${c === 5 || c === 6 ? `<input placeholder=" " data-k="t${r}_${c}" value="${esc(comma(S[`t${r}_${c}`]))}" inputmode="numeric">` : `<textarea placeholder=" " data-k="t${r}_${c}" rows="1">${esc(S[`t${r}_${c}`])}</textarea>`}</label>`;
  return '<h3>4. 本月茶會執行進度</h3><p class="teanote">假如本週跨月，這裡請填寫即將進行的本月茶會。<br>上個月的茶會請切換至「上週週報」補上結案檢討。</p>' + Array.from({ length: teaCount() }, (_, i) => i + 1).map(r =>
    `<div class="ev"><div class="g">${fld(r, 1, `第 ${r} 場　茶會主題`, 'w2')}${fld(r, 2, '日期')}${fld(r, 8, '負責人')}${fld(r, 3, 'TA／異業／大使／DC')}${fld(r, 4, '地點（院內／場外）')}${fld(r, 5, '目標新客數')}${fld(r, 6, '目標業績')}${fld(r, 7, '目前進度', 'w2')}${fld(r, 9, '結案檢討', 'w2')}</div></div>`).join('') +
    '<button type="button" id="addTea" class="small">＋ 新增一場茶會</button> <span class="muted">沒填的場次不會印在 PDF</span>';
}

/* ---------- 填寫畫面 ---------- */
const splitHtml = s => `<h3>${s.title}</h3>` + tb(s.w, s.head.join('') + s.rows.join(''));
const IMG_LAST = () => shot('last', `2. 上週預約人數（${dates().last}）`);
const IMG_NEXT = () => shot('next', `2. 顧客人數預估（${dates().next}）`);
function renderEdit() {
  P = false;
  $('#edit').innerHTML = [sec1(), sec2(), sec3a() + IMG_LAST() + kpi() + follow() + splitHtml(RES()), plan1() + IMG_NEXT() + splitHtml(PLAN()) + teaEdit()]
    .map(x => `<div class="card">${x}</div>`).join('');
  $$('#edit textarea').forEach(grow);
}
function grow(t) { t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px'; }
function rerender() {
  if (view !== 'edit') return;
  const a = document.activeElement, k = a && a.dataset && a.dataset.k, y = scrollY, sx = $$('#edit .wrap').map(w => w.scrollLeft), at = k && a.selectionStart, to = k && a.selectionEnd;
  renderEdit();
  $$('#edit .wrap').forEach((w, i) => w.scrollLeft = sx[i]); scrollTo(0, y);
  if (k) { const e = $(`#edit [data-k="${k}"]`); if (e) { e.focus({ preventScroll: true }); if (at != null) e.setSelectionRange(at, to); } }
}

/* ---------- PDF 分頁：依內容高度排版，長表格逐列換頁並重複表頭 ---------- */
function paginate() {
  P = true;
  const d = dates(), branch = $('#branch').value, box = $('#print');
  box.innerHTML = '';
  let inner, body;
  const page = cls => { const s = document.createElement('div'); s.className = 'sheet'; s.innerHTML = `<div class="body"><div class="inner ${cls || ''}"></div></div>`; box.appendChild(s); body = s.firstChild; inner = body.firstChild; };
  const over = () => inner.offsetHeight > body.clientHeight;
  const el = html => { const e = document.createElement('div'); e.innerHTML = html; return e; };
  const block = html => {
    const e = el(html); inner.appendChild(e);
    if (!over()) return;
    if (inner.children.length > 1) { e.remove(); page(); inner.appendChild(e); }
    if (over()) e.style.zoom = (body.clientHeight - 6) / e.offsetHeight;
  };
  // 預約表圖片：放到整頁寬；太高才縮到該頁剩餘高度（剩餘不到 minMm 就換頁）
  const photo = (html, minMm, maxMm) => {
    const e = el(html), img = e.querySelector('img'), mm = 96 / 25.4;
    if (!img) return block(html);
    const room = () => body.clientHeight - (inner.offsetHeight - img.offsetHeight) - 4;
    inner.appendChild(e);
    if (room() < minMm * mm && inner.children.length > 1) { e.remove(); page(); inner.appendChild(e); }
    const limit = Math.min(room(), maxMm * mm);
    if (img.offsetHeight > limit) img.style.width = (img.offsetWidth * limit / img.offsetHeight) + 'px';
  };
  const split = s => {
    let e, tbody, count;
    const open = more => { e = el(`<h3>${s.title}${more ? '（續）' : ''}</h3><table>${cg(s.w)}<tbody>${s.head.join('')}</tbody></table>`); inner.appendChild(e); tbody = e.querySelector('tbody'); count = 0; };
    open(false);
    s.rows.forEach((row, i) => {
      const add1 = () => { const t = document.createElement('tbody'); t.innerHTML = row; const rows = [...t.children]; rows.forEach(r => tbody.appendChild(r)); return rows; };
      let added = add1();
      if (over() && (count || inner.children.length > 1)) {
        added.forEach(r => r.remove()); if (!count) e.remove();
        page(); open(i > 0); added = add1();
      }
      count++;
      if (over()) e.style.zoom = (body.clientHeight - 6) / e.offsetHeight;
    });
  };
  page('p1');
  block(`<div class="title">${d.meet.getFullYear()}年${pad(d.meet.getMonth() + 1)}月 ${esc(branch)} 週會報告（週會日 ${slash(d.meet)}）</div>` + sec1());
  block(sec2());
  page();
  block(sec3a()); photo(IMG_LAST(), 200, 262); block(kpi()); block(follow()); split(RES());
  block(plan1()); photo(IMG_NEXT(), 60, 130); split(PLAN()); split(TEA());
  const all = $$('#print .sheet');
  all.forEach((s, i) => s.insertAdjacentHTML('beforeend', `<div class="pageno">${esc(branch)}｜週會日 ${slash(d.meet)}｜${i + 1}/${all.length}</div>`));
  P = false;
}
async function preparePrint() {
  await show('pv');
  await Promise.all($$('#print img').map(i => i.decode().catch(() => {})));
  paginate();   // 圖片載入後再排一次，高度才正確
  await Promise.all($$('#print img').map(i => i.decode().catch(() => {})));
}
async function download() {
  try {
    await flush(); await preparePrint();
    if (!window.html2canvas || !window.jspdf) { window.print(); return; }
    status('PDF 產生中…');
    const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' }), sheets = $$('#print .sheet');
    for (let i = 0; i < sheets.length; i++) {
      const c = await window.html2canvas(sheets[i], { scale: 2.5, backgroundColor: '#fff', useCORS: true });
      if (i) pdf.addPage();
      pdf.addImage(c.toDataURL('image/jpeg', .92), 'JPEG', 0, 0, 210, 297);
    }
    pdf.save(`${iso(dates().meet)}_${$('#branch').value}_週報.pdf`);
    status('PDF 已下載');
  } catch (e) { fail(e); }
}

/* ---------- 週報讀寫 ---------- */
async function flush() {
  clearTimeout(timer);
  if (!rid || !Object.keys(pending).length) return;
  const id = rid, data = pending, [branch, meet] = id.split('_');
  pending = {};
  try { await store.set('reports/' + id, { branch, meet, updated: Date.now(), by: user.username, S: data }, true); fresh = false; status('已儲存'); }
  catch (e) { if (id === rid) pending = { ...data, ...pending }; fail(e); }
}
const snapshot = () => Object.fromEntries(Object.entries(S).filter(([k]) => !auto.has(k)));
function change(k, v) {
  S[k] = v; auto.delete(k);
  if (fresh) pending = snapshot(); else pending[k] = v;   // 第一次存檔要連同自動帶入的內容
  clearTimeout(timer); timer = setTimeout(flush, 700);
}
async function load() {
  await flush();
  const my = ++seq, branch = $('#branch').value, meet = $('#meet').value, id = `${branch}_${meet}`;
  unwatch(); rid = ''; pending = {};
  status('讀取中…');
  const d = dates(meet), prevId = `${branch}_${iso(add(d.meet, -7))}`;
  const [c, a, b, rep, prev, i1, i2, hol] = await Promise.all([
    store.get('branches/' + branch), store.get(`daily/${branch}_${d.y - 1}`), store.get(`daily/${branch}_${d.y}`),
    store.get('reports/' + id), store.get('reports/' + prevId),
    store.get(`reports/${id}/images/last`), store.get(`reports/${id}/images/next`),
    store.get('settings/holidays').catch(() => null)]);
  if (my !== seq) return;
  holidays = (hol && hol.list) || HOLIDAYS;
  cfg = c || {}; daily = { [d.y - 1]: a, [d.y]: b };
  S = (rep && rep.S) || {}; prevS = (prev && prev.S) || {}; IMG = { last: i1 && i1.data, next: i2 && i2.data };
  fresh = !rep;
  if (fresh) {   // 上週內容自動帶入
    if (has(prevS.wa)) S.lg = prevS.wa;
    if (has(prevS.p1) || has(prevS.p2)) S.p1 = String(num(prevS.p1) + num(prevS.p2) - num(prevS.p3));
    if (prev && dates(prev.meet).m === d.m) Object.keys(prevS).filter(k => /^t(\d+_\d|eaN)/.test(k)).forEach(k => S[k] = prevS[k]);
  }
  auto.clear();
  [1, 2, 3, 4, 5].forEach(i => {
    const k = 'ps' + i, v = [prevS['s' + i], prevS['w' + i]].filter(has).join('\n');
    if (S[k] === undefined && v) { S[k] = v; auto.add(k); }
  });
  rid = id;
  unwatch = store.watch('reports/' + id, data => {
    if (rid !== id || !data.S) return;
    const inc = { ...data.S, ...pending };
    if (Object.keys(inc).every(k => inc[k] === S[k])) return;
    Object.keys(inc).forEach(k => auto.delete(k));
    Object.assign(S, inc); fresh = false;
    if (!document.activeElement || !document.activeElement.dataset.k) rerender();
  });
  status('');
}
async function show(v) {
  view = v;
  $$('header [data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  $('#edit').hidden = v !== 'edit'; $('#print').hidden = v !== 'pv'; $('#admin').hidden = v !== 'admin';
  if (v === 'edit') renderEdit();
  if (v === 'pv') paginate();
  if (v === 'admin') await window.Admin.render();
}

/* ---------- 圖片壓縮（單筆需小於 1MB） ---------- */
function compress(file) {
  return new Promise((ok, no) => {
    const im = new Image();
    im.onload = () => {
      let w = Math.min(1600, im.width), q = .9, out;
      do {
        const c = document.createElement('canvas'); c.width = w; c.height = Math.round(im.height * w / im.width);
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
        out = c.toDataURL('image/jpeg', q); q -= .08; if (q < .6) { q = .85; w = Math.round(w * .8); }
      } while (out.length > 700000);
      URL.revokeObjectURL(im.src); ok(out);
    };
    im.onerror = () => no(new Error('無法讀取這張圖片，請改用 PNG 或 JPG'));
    im.src = URL.createObjectURL(file);
  });
}

/* ---------- 月會資料燈箱（不重畫填寫頁，關閉後接著填） ---------- */
async function openMeeting(year, month) {
  const index = ((await store.get('settings/materials')) || {}).list || {};
  const box = document.createElement('div'); box.id = 'lb';
  box.innerHTML = `<div class="lbox" role="dialog" aria-modal="true" aria-label="月會資料"><div class="lbar"><b>月會資料</b>
    <select aria-label="年度">${YEARS.map(y => `<option ${y === year ? 'selected' : ''}>${y}</option>`).join('')}</select>
    <select aria-label="月份"></select><span class="muted"></span><button type="button">✕ 關閉</button></div><div class="lpages"></div></div>`;
  const [ys, ms] = box.querySelectorAll('select'), info = box.querySelector('.muted'), pages = box.querySelector('.lpages');
  let turn = 0;
  const fill = m => ms.innerHTML = Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${m === i + 1 ? 'selected' : ''}>${i + 1}月${index[`${ys.value}-${pad(i + 1)}`] ? '' : '（未上傳）'}</option>`).join('');
  const draw = async () => {
    const my = ++turn, ym = `${ys.value}-${pad(ms.value)}`, it = index[ym];
    info.textContent = it ? `${it.name}（${it.n} 頁）` : '';
    pages.innerHTML = `<p class="muted">${it ? '讀取中…' : '這個月份還沒有上傳月會資料。'}</p>`; pages.scrollTop = 0;
    if (!it) return;
    const all = await Promise.all(Array.from({ length: it.n }, (_, i) => store.get(`settings/mm-${ym}-${it.at}-p${i}`)));
    if (my === turn) pages.innerHTML = all.map((p, i) => p ? `<img src="${p.data}" alt="第 ${i + 1} 頁">` : `<p class="red">第 ${i + 1} 頁讀取失敗</p>`).join('');
  };
  const close = () => { box.remove(); document.body.style.overflow = ''; removeEventListener('keydown', esckey); };
  const esckey = e => { if (e.key === 'Escape') close(); };
  ys.onchange = () => { fill(+ms.value); draw().catch(fail); };
  ms.onchange = () => draw().catch(fail);
  box.querySelector('button').onclick = close;
  box.onclick = e => { if (e.target === box) close(); };
  addEventListener('keydown', esckey);
  fill(month); document.body.appendChild(box); document.body.style.overflow = 'hidden';
  box.querySelector('button').focus();
  await draw();
}

/* 下週預估圖：只留上方「整間店」區塊。找第一個夠高的內容區塊，在它下方的空白列切開；找不到回傳 null */
function cropTop(file) {
  return new Promise((ok, no) => {
    const im = new Image();
    im.onload = () => {
      const w = im.width, h = im.height, c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(im, 0, 0);
      URL.revokeObjectURL(im.src);
      const x0 = Math.floor(w * .01), span = Math.ceil(w * .98), gap = Math.max(4, Math.round(w * .005));
      const blank = y => { const p = x.getImageData(x0, y, span, 1).data; for (let i = 0; i < p.length; i += 4) if (p[i] < 252 || p[i + 1] < 252 || p[i + 2] < 252) return false; return true; };
      let start = -1, empty = 0, cut = 0;
      for (let y = 0; y < h && !cut; y++) {
        if (!blank(y)) { if (start < 0) start = y; empty = 0; continue; }
        if (start < 0 || ++empty < gap) continue;
        const end = y - empty + 1;
        if (end - start > w * .12) cut = end + gap; else start = -1;
      }
      if (!cut || cut > h * .8) return ok(null);
      const out = document.createElement('canvas'); out.width = w; out.height = cut;
      out.getContext('2d').drawImage(c, 0, 0);
      out.toBlob(ok, 'image/png');
    };
    im.onerror = () => no(new Error('無法讀取這張圖片，請改用 PNG 或 JPG'));
    im.src = URL.createObjectURL(file);
  });
}

/* ---------- 週會日小日曆：只有週一能點 ---------- */
const FIRST = `${YEARS[0]}-01-06`, LAST = `${YEARS[YEARS.length - 1] + 1}-01-03`;   // 可分析的週次範圍
let calMonth = null;
function setMeet(v) { $('#meet').value = v; $('#meetBtn').textContent = v.replace(/-/g, '/') + '（一） ▾'; }
function drawCal() {
  const y = calMonth.getFullYear(), m = calMonth.getMonth(), sel = $('#meet').value, today = iso(new Date());
  const days = new Date(y, m + 1, 0).getDate(), lead = (calMonth.getDay() + 6) % 7;
  let cells = '<span></span>'.repeat(lead);
  for (let d = 1; d <= days; d++) {
    const date = new Date(y, m, d), k = iso(date), now = k === today ? ' today' : '';
    cells += date.getDay() === 1 && k >= FIRST && k <= LAST
      ? `<button type="button" class="mon${k === sel ? ' sel' : ''}${now}" data-day="${k}" aria-label="${y}年${m + 1}月${d}日 週一">${d}</button>`
      : `<span class="off${now}">${d}</span>`;
  }
  $('#cal').innerHTML = `<div class="chead"><button type="button" data-step="-1" aria-label="上個月" ${iso(calMonth) <= FIRST ? 'disabled' : ''}>‹</button>
    <b>${y}年 ${m + 1}月</b><button type="button" data-step="1" aria-label="下個月" ${iso(new Date(y, m + 1, 1)) > LAST ? 'disabled' : ''}>›</button></div>
    <div class="cgrid">${[...'一二三四五六日'].map((w, i) => `<em class="${i ? '' : 'w1'}">${w}</em>`).join('')}${cells}</div>
    <p>週會固定週一，只能選藍色日期</p>`;
}
function openCal(open) {
  const c = $('#cal'); c.hidden = !open; if (!open) return;
  const d = new Date($('#meet').value + 'T00:00'); calMonth = new Date(d.getFullYear(), d.getMonth(), 1); drawCal();
  c.style.left = '0px';
  const over = c.getBoundingClientRect().right - (document.documentElement.clientWidth - 8);
  if (over > 0) c.style.left = -over + 'px';
}
$('#meetBtn').onclick = e => { e.stopPropagation(); openCal($('#cal').hidden); };
$('#cal').onclick = e => {
  e.stopPropagation();
  const { step, day } = e.target.dataset;
  if (step) { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + +step, 1); drawCal(); }
  if (day) { openCal(false); setMeet(day); $('#meet').dispatchEvent(new Event('change')); }
};
addEventListener('click', () => openCal(false));
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#cal').hidden) { openCal(false); $('#meetBtn').focus(); } });

/* ---------- 事件 ---------- */
$('#edit').addEventListener('compositionend', e => { if (e.target.inputMode === 'numeric') { liveComma(e.target); change(e.target.dataset.k, e.target.value); } });
$('#edit').addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return; if (e.target.inputMode === 'numeric' && !e.isComposing) liveComma(e.target); if (e.target.tagName === 'TEXTAREA') grow(e.target); change(k, e.target.value); });
$('#edit').addEventListener('change', async e => {
  const k = e.target.dataset.img;
  if (!k) { setTimeout(rerender, 0); return; }
  const file = e.target.files[0], id = rid; if (!file) return;
  try {
    status('圖片處理中…');
    const top = k === 'next' ? await cropTop(file) : null;
    const data = await compress(top || file);
    await store.set(`reports/${id}/images/${k}`, { data });
    if (id === rid) { IMG[k] = data; if (fresh) { pending = snapshot(); await flush(); } rerender(); }
    if (k === 'next' && !top) status('圖片已上傳，但找不到整間店區塊，保留整張', true);
    else status(top ? '圖片已上傳，已裁切為整間店狀況' : '圖片已上傳');
  } catch (err) { fail(err); }
});
$('#edit').addEventListener('click', e => { if (e.target.id === 'ogsmBtn') { const d = dates().meet; openMeeting(d.getFullYear(), d.getMonth() + 1).catch(fail); } });
$('#edit').addEventListener('click', async e => {   // 傳錯圖片：按 ✕ 刪除
  const k = e.target.dataset.del, id = rid;
  if (!k || !confirm('確定刪除這張圖片？')) return;
  try {
    await store.del(`reports/${id}/images/${k}`);
    if (id === rid) { IMG[k] = undefined; rerender(); }
    status('圖片已刪除');
  } catch (err) { fail(err); }
});
$('#edit').addEventListener('click', e => { if (e.target.id === 'addTea') { change('teaN', String(teaCount() + 1)); rerender(); } });
['dragover', 'drop'].forEach(t => $('#edit').addEventListener(t, e => {
  const l = e.target.closest('.drop'); if (!l) return; e.preventDefault();
  if (t === 'drop') { const i = l.querySelector('input'); i.files = e.dataTransfer.files; i.dispatchEvent(new Event('change', { bubbles: true })); }
}));
$$('header [data-view]').forEach(b => b.onclick = async () => { try { await flush(); if (b.dataset.view !== 'admin') await load(); await show(b.dataset.view); } catch (e) { fail(e); } });
$('#pdf').onclick = download;
const switchReport = async () => {
  const v = $('#meet').value; if (!v) return;
  setMeet(iso(monday(new Date(v + 'T00:00'))));
  try { await load(); await show(view === 'admin' ? 'edit' : view); } catch (e) { fail(e); }
};
$('#branch').onchange = $('#meet').onchange = switchReport;
$('#logout').onclick = async () => { await flush(); await store.logout(); location.reload(); };
$('#googleBtn').onclick = async () => { status(''); try { await store.login(); } catch (err) { fail(err); } };
addEventListener('beforeunload', e => { if (Object.keys(pending).length) { flush(); e.preventDefault(); e.returnValue = ''; } });

window.App = { comma, liveComma, compress, openMeeting, BRANCHES, CATS, YEARS, HOLIDAYS, store, status, fail, esc, num, has, f, pad, yearTarget, get user() { return user; } };

/* ---------- 啟動 ---------- */
(async () => {
  try {
    await store.init();
    $('#loginHint').textContent = store.demo ? '單機試用模式：資料只存在這台瀏覽器。'
      : /Line\/|FBAN|FBAV|Instagram/i.test(navigator.userAgent) ? '目前在 App 內建瀏覽器，Google 不允許在這裡登入。請改用 Chrome 或 Safari 開啟本頁。' : '請使用已開通的 Gmail。';
    store.onUser(async u => {
      user = u;
      $('#login').hidden = !!u; $('#tools').hidden = !u;
      if (!u) { $('#edit').hidden = $('#print').hidden = $('#admin').hidden = true; return; }
      try {
        const own = u.branches || [u.branch];   // 一個帳號可管多院
        const list = u.role === 'admin' ? BRANCHES : BRANCHES.filter(b => own.includes(b));
        $('#branch').innerHTML = list.map(b => `<option>${esc(b)}</option>`).join('');
        $('#branch').disabled = list.length === 1;
        $('#adminBtn').hidden = u.role !== 'admin';
        $('#who').textContent = u.username + (u.role === 'admin' ? '（主管理者）' : '');
        status('');
        const today = new Date(); setMeet(iso(monday(add(today, 6))));   // 今天是週一取今天，否則取下週一
        await load(); await show('edit');
      } catch (e) { fail(e); }
    }, fail);
  } catch (e) { fail(new Error('系統啟動失敗：' + e.message)); }
})();
})();
