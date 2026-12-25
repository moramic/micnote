import { $, h, ic, doodle, MEMO_ICONS, ymd, hm, parse, addD, today, WD, dayLabel, toast, ask } from './ui.js';
import * as S from './store.js';
import * as G from './google.js';

const ST = { todo: ['未着手', 'gray'], doing: ['進行中', 'blue'], done: ['完了', 'green'] };
const PR = { high: ['高', 'red-t'], mid: ['中', 'yellow'], low: ['低', 'gray'] };
const TC = ['purple', 'blue', 'green', 'yellow', 'red-t'];
const pref = (k, d) => { try { return JSON.parse(localStorage.getItem('micnote.' + k)) ?? d; } catch { return d; } };
const setPref = (k, v) => localStorage.setItem('micnote.' + k, JSON.stringify(v));
const pill = ([t, c]) => h('span.pill.' + c, null, t);
const tagPill = t => pill([t, TC[[...t].reduce((a, c) => a + c.codePointAt(0), 0) % TC.length]]);

let tab = pref('tab', 'home'), view = pref('view', 'list'), tagF = '', q = '';
let sel = today(), month = sel.slice(0, 7), cals = [], hidden = new Set(pref('hidden', []));
const evs = new Map(); let calMsg = '', loading = 0, syncing = false, syncMsg = '';

/* ---------- 予定データ ---------- */
const range = m => { const a = parse(m + '-01'); a.setDate(1 - a.getDay()); const s = ymd(a); return [s, addD(s, 42)]; };
const shiftM = (m, n) => { const d = parse(m + '-01'); d.setMonth(d.getMonth() + n); return ymd(d).slice(0, 7); };
const span = e => {
  if (e.start.date) return [e.start.date, addD(e.end.date, -1)];
  const a = new Date(e.start.dateTime), b = new Date(e.end.dateTime);
  return [ymd(a), ymd(new Date(Math.max(+a, b - 1)))];
};
const calOf = id => cals.find(c => c.id === id);
function evOn(day, m) {
  const out = [];
  for (const c of cals) if (!hidden.has(c.id)) for (const e of evs.get(m)?.[c.id] || []) { const [a, b] = span(e); if (a <= day && day <= b) out.push(e); }
  const key = e => e.start.date ? '' : new Date(e.start.dateTime).toISOString();
  return out.sort((a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);
}
async function loadMonth(m) {
  if (!G.linked()) return;
  if (!evs.has(m)) { const c = await S.kvGet('ev:' + m).catch(() => null); if (c && !evs.has(m)) { evs.set(m, c); render(); } }
  if (!G.active()) return;
  loading++; render();
  try {
    if (!cals.length || !loadMonth.cals) { cals = await G.calendars(); loadMonth.cals = true; }
    const [a, b] = range(m).map(parse);
    const rs = await Promise.allSettled(cals.map(c => G.events(c.id, a, b)));
    if (!G.linked()) return;
    const now = { ...evs.get(m) }; let bad = null;
    rs.forEach((r, i) => { if (r.status === 'fulfilled') now[cals[i].id] = r.value; else bad = r.reason; });
    evs.set(m, now); S.kvSet('ev:' + m, now).catch(() => {});
    calMsg = bad && bad.code !== 'auth' ? '一部の予定を更新できませんでした。' + bad.message : '';
  } catch (e) { calMsg = e.code === 'auth' ? '' : e.message; }
  finally { loading--; render(); }
}
function refreshCal() { loadMonth(month); const t = today().slice(0, 7); if (t !== month) loadMonth(t); }

/* ---------- 同期 ---------- */
let st;
const syncSoon = (ms = 4000) => { clearTimeout(st); st = setTimeout(doSync, ms); };
async function doSync() {
  if (!G.active() || !navigator.onLine) return;
  syncing = true; let r;
  try {
    r = await G.sync(); syncMsg = ''; setPref('syncAt', Date.now());
    if (r.changed.size) { if (cur?.id && r.changed.has(cur.id)) cur.refresh?.(); }
  } catch (e) { syncMsg = e.code === 'auth' ? '' : e.message; }
  syncing = false; render();
  if (r?.more) syncSoon();
}
S.onChange(t => { if (t === 'error') toast('端末に保存できませんでした。空き容量を確認してください'); else { syncSoon(); render(); } });

/* ---------- 部品 ---------- */
const chk = (on, label, fn) => h('button.cb', { role: 'checkbox', 'aria-checked': String(!!on), 'aria-label': label, onclick: fn }, h('i'));
function setDone(t, on) {
  S.save({ ...t, status: on ? 'done' : 'todo', doneAt: on ? Date.now() : 0 });
  if (on) toast('完了にしました', '元に戻す', () => S.save({ ...S.items.get(t.id), status: t.status, doneAt: 0 }));
}
function taskMeta(t) {
  const m = [];
  if (t.due) m.push(h('span' + (t.due < today() && t.status !== 'done' ? '.late' : ''), null, dayLabel(t.due)));
  if (t.status === 'doing') m.push(pill(ST.doing));
  if (t.pri) m.push(pill(['優先度 ' + PR[t.pri][0], PR[t.pri][1]]));
  m.push(...t.tags.map(tagPill));
  return m.length ? h('span.meta', null, m) : null;
}
const taskRow = t => h('div.item' + (t.status === 'done' ? '.done' : ''), null, chk(t.status === 'done', `${t.title || '無題'}を完了にする`, () => setDone(t, t.status !== 'done')),
  h('button.body', { onclick: () => openTask(t) }, h('span.ttl', null, t.title || '無題'), taskMeta(t)));
const evRow = (e, day) => {
  const c = calOf(e.cal), [a, b] = span(e), s = e.start.dateTime && new Date(e.start.dateTime);
  return h('button.ev', { bg: c?.color, onclick: () => openEvent(e) }, h('time', null, !s ? '終日' : a === day ? hm(s) : '〜'), h('span.bar'),
    h('span', null, h('span.t', null, e.title), h('span.m', null, [s ? `${a !== b ? dayLabel(a) + ' ' : ''}${hm(s)}–${a !== b ? dayLabel(b) + ' ' : ''}${hm(new Date(e.end.dateTime))}` : a !== b ? `${dayLabel(a)}–${dayLabel(b)}` : '', e.place, c && !c.primary ? c.name : ''].filter(Boolean).join('　'))));
};
const order = (a, b) => (a.due || '9') < (b.due || '9') ? -1 : (a.due || '9') > (b.due || '9') ? 1 : ({ high: 0, mid: 1, '': 2, low: 3 }[a.pri] - { high: 0, mid: 1, '': 2, low: 3 }[b.pri]) || a.created - b.created;
const memoText = m => m.blocks.map(b => b.x).filter(Boolean).join(' ');
const memos = () => S.live('memo').sort((a, b) => b.pin - a.pin || b.updated - a.updated);
const empty = (t, s, b, f) => h('div.empty', null, doodle(), h('b', null, t), s, h('div', null, h('button.btn', { onclick: f }, ic('plus', 's'), b)));
function gNote() {
  if (!G.linked()) return h('div.note', null, ic('cal'), h('span', null, 'Googleカレンダーをつなぐと予定が表示されます'), h('button.btn', { onclick: () => G.configured ? G.login() : openSettings() }, 'つなぐ'));
  if (!G.active()) return h('div.note', null, ic('sync'), h('span', null, '接続の期限が切れました。前回の内容を表示しています'), h('button.btn', { onclick: async () => { await S.flush(); G.login(); } }, '再接続'));
  return calMsg ? h('div.note', null, ic('sync'), h('span', null, calMsg), h('button.btn', { onclick: refreshCal }, '再試行')) : null;
}

/* ---------- 画面 ---------- */
const V = {
  home() {
    const t = today(), d = new Date(), ev = evOn(t, t.slice(0, 7));
    const ts = S.live('task').filter(x => x.status !== 'done' && (x.due && x.due <= t || x.status === 'doing')).sort(order), ms = memos().slice(0, 8);
    return [h('div.top', null, h('img', { src: 'icons/icon.svg', alt: '' }), 'MicNote', h('span.sp'),
      G.active() ? h('button.ib' + (syncing || loading ? '.spin' : ''), { 'aria-label': '今すぐ更新', onclick() { doSync(); refreshCal(); } }, ic('sync')) : null,
      h('button.ib', { 'aria-label': '設定', onclick: openSettings }, ic('gear'))),
    h('h1', null, h('small', null, `${d.getFullYear()}年`), `${d.getMonth() + 1}月${d.getDate()}日 ${WD[d.getDay()]}曜日`),
    h('h2', null, ic('cal', 's'), '今日の予定'), gNote(), G.linked() ? ev.length ? ev.map(e => evRow(e, t)) : h('p.muted', null, loading && !evs.has(t.slice(0, 7)) ? '読み込み中…' : '今日の予定はありません') : null,
    h('h2', null, ic('task', 's'), '今日のタスク', ts.length ? h('span.n', null, ts.length) : null, h('button', { onclick: () => go('task') }, 'すべて')),
    ts.length ? ts.map(taskRow) : h('p.muted', null, '今日が期限のタスクはありません'), h('button.new', { onclick: () => openTask(null, { due: t }) }, ic('plus', 's'), '今日のタスクを追加'),
    h('h2', null, ic('memo', 's'), '最近のメモ', ms.length ? h('button', { onclick: () => go('memo') }, 'すべて') : null),
    ms.length ? h('div.recent', null, ms.map(m => h('button.mcard', { onclick: () => openMemo(m) }, h('span.cov'), ic(m.icon, 'l'), h('b', null, m.title || memoText(m).slice(0, 40) || '無題')))) : h('button.new', { onclick: () => openMemo() }, ic('plus', 's'), '最初のメモを書く')];
  },
  task() {
    let ts = S.live('task'); const t = today(), tags = [...new Set(ts.flatMap(x => x.tags))].sort();
    if (tagF && !tags.includes(tagF)) tagF = '';
    if (tagF) ts = ts.filter(x => x.tags.includes(tagF));
    const op = ts.filter(x => x.status !== 'done').sort(order), dn = ts.filter(x => x.status === 'done').sort((a, b) => b.doneAt - a.doneAt);
    const head = [h('h1', null, 'タスク'), h('div.views', null, [['list', 'リスト'], ['board', 'ボード'], ['done', '完了']].map(([k, n]) => h('button', { 'aria-pressed': String(view === k), onclick() { setPref('view', view = k); render(); } }, n))),
      tags.length ? h('div.chips', null, tags.map(g => h('button', { 'aria-pressed': String(tagF === g), onclick() { tagF = tagF === g ? '' : g; render(); } }, g))) : null];
    const nt = p => openTask(null, { ...p, tags: tagF ? [tagF] : [] });
    if (view === 'board') return [head, h('div.board', { id: 'board' }, Object.entries(ST).map(([k, s]) => { const l = (k === 'done' ? dn : op).filter(x => x.status === k); return h('div.col', null, h('header', null, pill(s), l.length), l.slice(0, 50).map(x => h('button.bcard', { onclick: () => openTask(x) }, x.title || '無題', taskMeta(x))), h('button.new', { onclick: () => nt({ status: k }) }, ic('plus', 's'), '新規')); }))];
    if (view === 'done') return [head, dn.length ? dn.slice(0, 200).map(taskRow) : h('p.muted', null, '完了したタスクはまだありません')];
    const gs = [['期限切れ', op.filter(x => x.due && x.due < t)], ['今日', op.filter(x => x.due === t)], ['今後', op.filter(x => x.due > t)], ['期限なし', op.filter(x => !x.due)]];
    return [head, op.length ? [gs.map(([n, l]) => l.length ? [h('h2', null, n, h('span.n', null, l.length)), l.map(taskRow)] : null), h('button.new', { onclick: () => nt() }, ic('plus', 's'), '新規')] : empty('やることはありません', '思いついたことから書き出してみましょう', 'タスクを追加', () => nt())];
  },
  cal() {
    const [a] = range(month), t = today(), ts = S.live('task').filter(x => x.due), dt = ts.filter(x => x.due === sel).sort(order), ev = evOn(sel, month);
    let x0, y0;
    const cells = Array.from({ length: addD(a, 35).slice(0, 7) === month ? 42 : 35 }, (_, i) => {
      const d = addD(a, i), l = [...evOn(d, month).map(e => h('span', { bg: calOf(e.cal)?.color }, e.title)), ...ts.filter(x => x.due === d && x.status !== 'done').map(x => h('span.tk', null, x.title || '無題'))];
      return h('button.day', { className: 'day' + (d.slice(0, 7) !== month ? ' out' : '') + (i % 7 === 0 ? ' sun' : i % 7 === 6 ? ' sat' : '') + (d === t ? ' now' : '') + (d === sel ? ' sel' : ''), 'aria-pressed': String(d === sel), 'aria-label': `${dayLabel(d)}、${l.length}件`, onclick() { sel = d; if (d.slice(0, 7) !== month) setMonth(d.slice(0, 7)); else render(); } },
        h('b', null, +d.slice(8)), l.length > 3 ? [l.slice(0, 2), h('em', null, `+${l.length - 2}`)] : l);
    });
    return [h('div.mon', null, h('h1', null, `${+month.slice(0, 4)}年${+month.slice(5)}月`), h('button.btn', { onclick() { sel = t; setMonth(t.slice(0, 7)); } }, '今日'), h('button.ib', { 'aria-label': '前の月', onclick: () => move(-1) }, ic('back')), h('button.ib', { 'aria-label': '次の月', onclick: () => move(1) }, ic('next'))),
      gNote(), cals.length ? h('div.chips', { id: 'calchips' }, cals.map(c => h('button', { bg: c.color, 'aria-pressed': String(!hidden.has(c.id)), onclick() { hidden.has(c.id) ? hidden.delete(c.id) : hidden.add(c.id); setPref('hidden', [...hidden]); render(); } }, h('i'), c.primary ? '自分' : c.name))) : null,
      h('div.wd', null, [...WD].map(w => h('span', null, w))),
      h('div.grid', { ontouchstart(e) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, ontouchend(e) { const c = e.changedTouches[0], dx = c.clientX - x0; if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(c.clientY - y0)) { e.preventDefault(); move(dx < 0 ? 1 : -1); } } }, cells),
      h('h2', null, dayLabel(sel), loading ? h('span.n', null, '更新中…') : null), ev.map(e => evRow(e, sel)), dt.map(taskRow), !ev.length && !dt.length ? h('p.muted', null, '予定もタスクもありません') : null,
      G.linked() ? h('button.new', { onclick: () => openEvent(null, { day: sel }) }, ic('plus', 's'), '予定を追加') : null, h('button.new', { onclick: () => openTask(null, { due: sel }) }, ic('plus', 's'), 'タスクを追加')];
  },
  memo() {
    const box = h('div', { id: 'mlist' }, memoList());
    return [h('h1', null, 'メモ'), h('label.srch', null, ic('search', 's'), h('input', { id: 'q', type: 'search', placeholder: 'メモを検索', 'aria-label': 'メモを検索', value: q, oninput(e) { q = e.target.value; box.replaceChildren(...memoList()); } })), box];
  },
};
function memoList() {
  const k = q.trim().toLowerCase(), all = memos(), l = k ? all.filter(m => (m.title + ' ' + memoText(m)).toLowerCase().includes(k)) : all;
  if (!all.length) return [empty('メモはまだありません', '見出しやチェックリストも使えます', 'メモを書く', () => openMemo())];
  if (!l.length) return [h('p.muted', null, `「${q.trim()}」に一致するメモはありません`)];
  return l.map(m => h('button.item', { onclick: () => openMemo(m) }, h('span.cb', null, ic(m.icon)), h('span.body', null, h('span.ttl', null, m.title || '無題'), h('span.meta', null, m.pin ? ic('pin', 's') : null, dayLabel(ymd(new Date(m.updated))), h('span', null, memoText(m).slice(0, 60))))));
}
const setMonth = m => { month = m; render(); loadMonth(m); };
const move = n => { sel = shiftM(month, n) === today().slice(0, 7) ? today() : shiftM(month, n) + '-01'; setMonth(sel.slice(0, 7)); };
let raf = 0;
function render() { raf ||= requestAnimationFrame(() => { raf = 0; draw(); }); }
function draw() {
  const m = $('#main'), a = document.activeElement;
  if (a?.id === 'q' && tab === 'memo') { $('#mlist').replaceChildren(...memoList()); return; }
  const keep = ['board', 'calchips'].map(i => [i, document.getElementById(i)?.scrollLeft]);
  m.replaceChildren(...[V[tab]()].flat(9).filter(x => x != null && x !== false));
  for (const [i, x] of keep) { const e = document.getElementById(i); if (e && x) e.scrollLeft = x; }
  $('#tabs').replaceChildren(...[['home', 'ホーム'], ['task', 'タスク'], ['+'], ['cal', 'カレンダー'], ['memo', 'メモ']].map(([k, n]) => k === '+' ? h('button.add', { 'aria-label': '新しく作る', onclick: addMenu }, h('span', null, ic('plus'))) : h('button', { 'aria-current': tab === k ? 'page' : null, onclick: () => go(k) }, ic(k), n)));
}
function go(k) { setPref('tab', tab = k); q = ''; document.activeElement?.blur(); draw(); scrollTo(0, 0); if (k === 'cal' && G.active() && !evs.has(month)) loadMonth(month); }
function addMenu() {
  const d = $('#dlg'), pick = f => () => { d.onclose = null; d.close(); f(); };
  d.replaceChildren(h('button.menu', { onclick: pick(() => openTask(null, tab === 'cal' ? { due: sel } : {})) }, ic('task'), 'タスク'), h('button.menu', { onclick: pick(() => G.linked() ? openEvent(null, { day: tab === 'cal' ? sel : today() }) : G.configured ? G.login() : openSettings()) }, ic('cal'), G.linked() ? '予定' : '予定（Googleカレンダーをつなぐ）'), h('button.menu', { onclick: pick(() => openMemo()) }, ic('memo'), 'メモ'));
  d.onclose = null; d.showModal();
}
$('#dlg').addEventListener('click', e => { if (e.target === $('#dlg')) $('#dlg').close(); });

/* ---------- 詳細ページ（戻るボタン対応） ---------- */
let cur = null;
function openPage(o, nodes, extra) {
  const replace = !!cur; cur?.end?.(); cur = o;
  const p = $('#page'); $('#main').inert = $('#tabs').inert = true;
  p.replaceChildren(h('header', null, h('button.ib', { 'aria-label': '戻る', onclick: closePage }, ic('back')), h('span', null, o.name), h('span.sp'), extra), ...nodes);
  p.hidden = false; p.scrollTop = 0; document.body.style.overflow = 'hidden';
  if (!replace) history.pushState({ page: 1 }, '');
}
const closePage = () => history.back();
addEventListener('popstate', async () => {
  if (!cur) return;
  if (cur.dirty?.()) { history.pushState({ page: 1 }, ''); if (await ask('変更を保存せずに閉じますか？', '閉じる', true)) { cur.dirty = null; closePage(); } return; }
  const c = cur; cur = null; $('#page').hidden = true; $('#page').replaceChildren(); $('#main').inert = $('#tabs').inert = false; document.body.style.overflow = '';
  c.end?.(); render(); S.flush();
});
addEventListener('keydown', e => { if (e.key === 'Escape' && cur && !e.isComposing && !$('#dlg').open) closePage(); });
const grow = t => { t.style.height = '0'; t.style.height = t.scrollHeight + 'px'; };
const titleBox = (v, ph, fn, next) => h('textarea.title', { id: 'title', rows: 1, value: v, placeholder: ph, 'aria-label': 'タイトル', oninput(e) { if (e.target.value.includes('\n')) { e.target.value = e.target.value.replace(/\n/g, ''); next?.(); } grow(e.target); fn(e.target.value); } });
let pn = 0;
const prop = (icon, label, ctl) => { const lab = ctl.matches?.('input,select'); if (lab) ctl.id ||= 'p' + ++pn; return h('div.prop', null, lab ? h('label', { htmlFor: ctl.id }, ic(icon, 's'), label) : h('span.lb', null, ic(icon, 's'), label), ctl); };
function del(it, name) { const old = S.items.get(it.id); cur.end = null; closePage(); if (old) { S.remove(old); toast(name + 'を削除しました', '元に戻す', () => S.save({ ...old })); } }

function openTask(t0, init) {
  const id = t0?.id || S.newId(); let t = { ...(t0 || { id, kind: 'task', title: '', status: 'todo', due: '', pri: '', tags: [], note: '', doneAt: 0, created: Date.now(), ...init }) };
  const up = p => { t = { ...t, ...(S.items.get(id)?.deleted ? {} : S.items.get(id)), ...p }; S.save(t); };
  const opts = (map, key, none) => { const w = h('div.opts'); const d = () => w.replaceChildren(...Object.entries(map).map(([k, v]) => h('button', { 'aria-pressed': String(t[key] === k), onclick() { up({ [key]: none && t[key] === k ? '' : k, ...(key === 'status' ? { doneAt: k === 'done' ? Date.now() : 0 } : {}) }); d(); } }, pill(v)))); d(); return w; };
  const build = () => {
    const ti = titleBox(t.title, '無題', v => up({ title: v })), no = h('textarea', { id: 'note', value: t.note, placeholder: '詳細を書く', 'aria-label': '詳細', oninput(e) { grow(e.target); up({ note: e.target.value }); } });
    openPage({ id, name: 'タスク', refresh() { if ($('#page').contains(document.activeElement) && document.activeElement.matches('input,textarea')) return; const n = S.items.get(id); if (n.deleted) { cur.end = null; closePage(); } else { t = { ...n }; build(); } },
      end() { const n = S.items.get(id); if (n && !n.deleted && !n.title.trim() && !n.note.trim()) S.remove(n); } },
    [h('div.sheet', null, ti, prop('status', 'ステータス', opts(ST, 'status')), prop('cal', '期限', h('input', { type: 'date', value: t.due, onchange: e => up({ due: e.target.value }) })), prop('flag', '優先度', opts(PR, 'pri', true)),
      prop('tag', 'タグ', h('input', { type: 'text', value: t.tags.join('、'), placeholder: '「、」で区切って入力', onchange: e => up({ tags: [...new Set(e.target.value.split(/[、,，]/).map(s => s.trim()).filter(Boolean))] }) })), h('div.area', null, no),
      G.linked() ? h('div.acts', null, h('button.btn', { onclick: () => openEvent(null, { day: t.due || today(), title: t.title, desc: t.note }) }, ic('cal', 's'), 'カレンダーに予定として登録')) : null)],
    h('button.ib', { 'aria-label': '削除', onclick: () => del(t, 'タスク') }, ic('trash')));
    grow(ti); grow(no); return ti;
  };
  const ti = build(); if (!t0) ti.focus();
}

/* ---------- メモ（ブロック編集） ---------- */
const BT = [['todo', '☑ ToDo'], ['ul', '• 箇条書き'], ['ol', '1. 番号'], ['h1', '見出し1'], ['h2', '見出し2'], ['quote', '❝ 引用'], ['hr', '― 区切り'], ['p', 'テキスト']];
const MD = [[/^#\s/, 'h1'], [/^##\s/, 'h2'], [/^[-*・]\s/, 'ul'], [/^1[.．]\s/, 'ol'], [/^[>＞]\s/, 'quote'], [/^\[\s?\]\s/, 'todo']];
function openMemo(m0) {
  const id = m0?.id || S.newId(); let m, bs, box, act = null, tools;
  const load = o => { m = { ...o }; bs = o.blocks.length ? o.blocks.map(b => ({ ...b })) : [{ t: 'p', x: '', c: false }]; };
  load(m0 || { id, kind: 'memo', title: '', icon: 'page', pin: false, blocks: [], created: Date.now() });
  const up = p => { m = { ...m, ...p, blocks: bs.map(({ t, x, c }) => ({ t, x, c })) }; S.save(m); };
  const mark = () => tools.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(!!act && b.dataset.t === act.t)));
  const setT = (b, t) => { b.t = t; b.el.dataset.t = t; if (t === 'hr') { b.x = b.ta.value = ''; } b.ta.placeholder = t === 'h1' ? '見出し1' : t === 'h2' ? '見出し2' : t === 'todo' ? 'ToDo' : ''; grow(b.ta); mark(); };
  const add = (after, b) => { const i = after ? bs.indexOf(after) + 1 : 0; bs.splice(i, 0, b); mount(b); after ? after.el.after(b.el) : box.prepend(b.el); grow(b.ta); return b; };
  const drop = b => { bs.splice(bs.indexOf(b), 1); b.el.remove(); };
  const foc = (b, p) => { b.ta.focus(); b.ta.setSelectionRange(p, p); };
  function mount(b) {
    const cb = chk(b.c, '完了', () => { b.c = !b.c; cb.setAttribute('aria-checked', String(b.c)); b.el.classList.toggle('c', b.c); up(); });
    b.ta = h('textarea', { rows: 1, value: b.x, 'aria-label': '本文', onfocus() { act = b; mark(); },
      oninput(e) {
        if (b.t === 'hr') { b.ta.value = b.ta.value.replace(/[^\n]/g, ''); if (!b.ta.value) return; b.ta.value = ''; foc(add(b, { t: 'p', x: '', c: false }), 0); return up(); }
        if (b.ta.value.includes('\n')) {
          const list = ['ul', 'ol', 'todo'].includes(b.t), rest = b.ta.value.length - b.ta.selectionStart, ls = b.ta.value.split('\n');
          if (list && ls.every(s => !s)) { b.x = b.ta.value = ''; setT(b, 'p'); return up(); }
          b.x = b.ta.value = ls[0]; grow(b.ta); let l = b;
          for (const s of ls.slice(1)) l = add(l, { t: list ? b.t : 'p', x: s, c: false });
          foc(l, Math.max(0, l.x.length - rest)); return up();
        }
        if (!e.isComposing && b.t === 'p') for (const [r, t] of MD) if (r.test(b.ta.value)) { b.ta.value = b.ta.value.replace(r, ''); setT(b, t); foc(b, 0); break; }
        b.x = b.ta.value; grow(b.ta); up();
      },
      onkeydown(e) {
        if (e.isComposing) return; const i = bs.indexOf(b), z = b.ta.selectionStart === 0 && b.ta.selectionEnd === 0;
        if (e.key === 'Backspace' && z) {
          if (b.t === 'hr' || b.t === 'p') { const pv = bs[i - 1]; if (!pv) { if (b.t === 'hr') { e.preventDefault(); setT(b, 'p'); up(); } return; } e.preventDefault(); if (pv.t === 'hr' && b.t !== 'hr') { drop(pv); return up(); } const n = pv.x.length; pv.x = pv.ta.value = pv.x + b.x; foc(pv, n); drop(b); grow(pv.ta); up(); }
          else { e.preventDefault(); setT(b, 'p'); up(); }
        } else if (e.key === 'ArrowUp' && z && bs[i - 1]) { e.preventDefault(); foc(bs[i - 1], bs[i - 1].x.length); }
        else if (e.key === 'ArrowDown' && b.ta.selectionStart === b.ta.value.length && bs[i + 1]) { e.preventDefault(); foc(bs[i + 1], 0); }
      } });
    b.el = h('div.blk' + (b.c ? '.c' : ''), { data: { t: b.t } }, h('span.mk', null, cb), b.ta);
  }
  const build = () => {
    const ib = h('button', { 'aria-label': 'アイコンを変更', onclick() { icons.hidden = !icons.hidden; } }, ic(m.icon, 'xl'));
    const icons = h('div.icons', { hidden: true }, MEMO_ICONS.map(n => h('button.ib', { 'aria-label': n, onclick() { up({ icon: n }); ib.replaceChildren(ic(n, 'xl')); icons.hidden = true; } }, ic(n))));
    const ti = titleBox(m.title, '無題', v => up({ title: v }), () => foc(bs[0], 0));
    const pin = h('button.ib' + (m.pin ? '.on' : ''), { 'aria-label': 'ピン留め', 'aria-pressed': String(m.pin), onclick() { up({ pin: !m.pin }); pin.classList.toggle('on', m.pin); pin.setAttribute('aria-pressed', String(m.pin)); toast(m.pin ? 'ピン留めしました' : 'ピン留めを外しました'); } }, ic('pin'));
    box = h('div.blks'); act = null;
    tools = h('div.bar-t', { role: 'toolbar', 'aria-label': 'ブロックの種類' }, BT.map(([t, n]) => h('button', { data: { t }, onmousedown: e => e.preventDefault(), onclick() { let b = act || bs.at(-1); if (t === 'hr') { if (b.x) b = add(b, { t: 'hr', x: '', c: false }); else setT(b, 'hr'); foc(add(b, { t: 'p', x: '', c: false }), 0); } else { setT(b, b.t === t ? 'p' : t); b.ta.focus(); } up(); } }, n)));
    openPage({ id, name: 'メモ', refresh() { if (document.activeElement?.matches('#page textarea')) return; const n = S.items.get(id); if (n.deleted) { cur.end = null; closePage(); } else { load(n); build(); } },
      end() { const n = S.items.get(id); if (n && !n.deleted && !n.title.trim() && !n.blocks.some(b => b.x.trim())) S.remove(n); } },
    [h('div.sheet', null, ib, icons, ti, box, h('div.tail', { onclick() { const l = bs.at(-1); foc(l.x || l.t === 'hr' ? add(l, { t: 'p', x: '', c: false }) : l, 0); } })), tools],
    [pin, h('button.ib', { 'aria-label': '削除', onclick: () => del(m, 'メモ') }, ic('trash'))]);
    for (const b of bs) { mount(b); box.append(b.el); }
    bs.forEach(b => grow(b.ta)); if (bs.length === 1 && !bs[0].x) bs[0].ta.placeholder = '本文を書く'; grow(ti); return ti;
  };
  const ti = build(); if (!m0) ti.focus();
}

/* ---------- 予定 ---------- */
function openEvent(e, init = {}) {
  const wc = cals.filter(c => c.write), cal = e && calOf(e.cal);
  if (!e && !wc.length) return toast(G.active() ? 'カレンダーを読み込んでいます。少し待ってからお試しください' : 'Googleに再接続してください');
  const ro = !!e && !(cal?.write && e.edit), allDay = e ? !!e.start.date : false;
  const s = e?.start.dateTime ? new Date(e.start.dateTime) : new Date(), en = e?.end.dateTime ? new Date(e.end.dateTime) : null;
  if (!e?.start.dateTime) { const d = parse(e ? e.start.date : init.day); s.setFullYear(d.getFullYear(), d.getMonth(), d.getDate()); s.setHours(!e && init.day === today() ? Math.min(new Date().getHours() + 1, 23) : 9, 0, 0, 0); }
  const x = en || new Date(+s + 36e5);
  const f0 = { title: e ? e.title : init.title || '', all: allDay, d1: allDay ? e.start.date : ymd(s), t1: hm(s), d2: allDay ? addD(e.end.date, -1) : ymd(x), t2: hm(x), cal: e?.cal || pref('lastCal', '') || wc.find(c => c.primary)?.id || wc[0].id, place: e?.place || '', desc: e ? e.desc : init.desc || '' };
  if (!e && !wc.some(c => c.id === f0.cal)) f0.cal = wc[0].id;
  const f = { ...f0 }; let saving = false;
  const inp = (k, type, more) => h('input', { type, value: f[k], disabled: ro, oninput: v => f[k] = v.target.value, ...more });
  const ti = titleBox(f.title, '予定のタイトル', v => f.title = v); ti.readOnly = ro;
  const d2 = inp('d2', 'date'), t2 = inp('t2', 'time');
  const t1 = inp('t1', 'time', { oninput: v => { const a = v.target.value; if (a && f.t1 && f.t2 && f.d1 === f.d2) { const mi = z => z.split(':').reduce((p, c) => p * 60 + +c, 0), n = Math.min(mi(a) + Math.max(0, mi(f.t2) - mi(f.t1)), 1439); f.t2 = t2.value = `${String(n / 60 | 0).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`; } f.t1 = a; } });
  const d1 = inp('d1', 'date', { oninput(v) { const n = v.target.value; if (n && f.d1 && f.d2) { const gap = Math.round((parse(f.d2) - parse(f.d1)) / 864e5); f.d2 = d2.value = addD(n, Math.max(0, gap)); } f.d1 = n; } });
  const at = () => t1.hidden = t2.hidden = f.all; at();
  const de = h('textarea', { id: 'desc', value: f.desc, readOnly: ro, placeholder: ro ? '' : '説明', 'aria-label': '説明', oninput(v) { f.desc = v.target.value; grow(de); } });
  const save = h('button.btn.pri', { async onclick() {
    if (saving) return; if (!f.title.trim()) { ti.focus(); return toast('タイトルを入力してください'); }
    if (!f.d1 || !f.d2 || !f.all && (!f.t1 || !f.t2)) return toast('日時を入力してください');
    if (f.all ? f.d2 < f.d1 : new Date(`${f.d2}T${f.t2}`) < new Date(`${f.d1}T${f.t1}`)) return toast('終了を開始より後にしてください');
    const body = {}, tz = Intl.DateTimeFormat().resolvedOptions().timeZone, ch = (...k) => !e || k.some(i => f[i] !== f0[i]);
    if (ch('title')) body.summary = f.title.trim(); if (ch('place')) body.location = f.place; if (ch('desc')) body.description = f.desc;
    if (ch('all', 'd1', 'd2', 't1', 't2')) { const p = (d, t) => f.all ? { date: d, ...(e ? { dateTime: null, timeZone: null } : {}) } : { dateTime: `${d}T${t}:00`, timeZone: tz, ...(e ? { date: null } : {}) }; body.start = p(f.d1, f.t1); body.end = p(f.all ? addD(f.d2, 1) : f.d2, f.t2); }
    if (!Object.keys(body).length) return closePage();
    if (e?.guests && !await ask(`参加者${e.guests}人に変更の通知が送られます。保存しますか？`, '保存')) return;
    saving = save.disabled = true;
    try { e ? await G.editEvent(e, body) : await G.addEvent(f.cal, body); if (!e) setPref('lastCal', f.cal); done(e ? '予定を更新しました' : '予定を追加しました', f.d1); }
    catch (r) { saving = save.disabled = false; toast(r.message); }
  } }, '保存');
  const me = { name: e ? '予定' : '新しい予定', dirty: () => !saving && !ro && Object.keys(f).some(k => f[k] !== f0[k]) };
  const done = (msg, day) => { if (cur === me) { me.dirty = null; closePage(); } toast(msg); if (day) sel = day; month = sel.slice(0, 7); render(); refreshCal(); };
  const rm = e && !ro ? h('button.ib', { 'aria-label': '削除', async onclick() {
    if (saving || !await ask(`「${e.title}」をGoogleカレンダーから削除しますか？${e.rec ? '\n繰り返しのうち、この回だけを削除します。' : ''}${e.guests ? '\n参加者にも通知されます。' : ''}`, '削除', true)) return;
    saving = true; try { await G.delEvent(e); done('予定を削除しました'); } catch (r) { saving = false; toast(r.message); }
  } }, ic('trash')) : null;
  openPage(me, [h('div.sheet', null, ti,
    ro ? h('div.note', null, h('span', null, 'この予定はMicNoteでは変更できません')) : e?.rec ? h('div.note', null, h('span', null, '繰り返しの予定です。変更と削除はこの回だけに反映されます')) : null,
    prop('clock', '終日', h('input', { type: 'checkbox', checked: f.all, disabled: ro, onchange(v) { f.all = v.target.checked; at(); } })),
    h('div.prop', null, h('span.lb', null, ic('cal', 's'), '開始'), Object.assign(d1, { ariaLabel: '開始日' }), Object.assign(t1, { ariaLabel: '開始時刻' })), h('div.prop', null, h('span.lb', null, ic('cal', 's'), '終了'), Object.assign(d2, { ariaLabel: '終了日' }), Object.assign(t2, { ariaLabel: '終了時刻' })),
    prop('tag', 'カレンダー', e ? h('span', null, cal?.name || '') : h('select', { onchange: v => f.cal = v.target.value }, wc.map(c => h('option', { value: c.id, selected: c.id === f.cal }, c.name)))),
    prop('place', '場所', inp('place', 'text', { placeholder: ro ? '' : '未設定' })), h('div.area', null, de),
    e?.link.startsWith('https://') ? h('div.acts', null, h('a.btn', { href: e.link, target: '_blank', rel: 'noopener' }, ic('link', 's'), 'Googleカレンダーで開く')) : null)], [rm, ro ? null : save]);
  grow(ti); grow(de); if (!e) ti.focus();
}

/* ---------- 設定 ---------- */
function openSettings() {
  const sa = pref('syncAt', 0), on = G.linked();
  openPage({ name: '設定' }, [h('div.sheet', null, h('h1', null, '設定'),
    h('div.set', null, h('h2', null, 'Google連携'), !G.configured ? h('p', null, 'クライアントIDが未設定です。README.md の手順で発行したIDを config.js に入れて公開すると、つなげるようになります。') : [
      h('p', null, on ? `${cals.find(c => c.primary)?.id || 'Googleアカウント'} とつながっています。${G.active() ? '' : '接続の期限が切れているため、再接続が必要です。'}` : '予定の表示・追加・変更・削除と、タスクとメモの同期に使います。'),
      on ? h('p', null, syncMsg || (sa ? `最終同期：${dayLabel(ymd(new Date(sa)))} ${hm(new Date(sa))}` : 'まだ同期していません')) : null,
      on ? prop('sync', '自動再接続', h('input', { type: 'checkbox', checked: G.auto.get(), onchange: e => G.auto.set(e.target.checked) })) : null, on ? h('p', null, '接続は約1時間で切れます。オンにすると、起動時にGoogleの画面を一瞬経由してつなぎ直します。') : null,
      h('div.acts', null, h('button.btn.pri', { async onclick() { await S.flush(); G.login(); } }, on ? '再接続' : 'Googleとつなぐ'), on ? h('button.btn', { async onclick() { if (!await ask('連携を解除しますか？\nタスクとメモはこの端末に残ります。', '解除', true)) return; await G.logout(); cals = []; evs.clear(); loadMonth.cals = false; closePage(); toast('連携を解除しました'); } }, '連携を解除') : null)]),
    h('div.set', null, h('h2', null, 'バックアップ'), h('p', null, 'タスクとメモをファイルに書き出します。予定は含まれません。'), h('div.acts', null, h('button.btn', { onclick() { const u = URL.createObjectURL(new Blob([JSON.stringify({ v: 1, items: S.dump() })], { type: 'application/json' })), a = h('a', { href: u, download: `micnote-${today()}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 1e4); } }, '書き出す'),
      h('button.btn', { onclick() { const i = h('input', { type: 'file', accept: '.json,application/json' }); i.onchange = async () => { try { const n = (await S.mergeIn(JSON.parse(await i.files[0].text()).items)).size; toast(n ? `${n}件を読み込みました` : '新しい内容はありませんでした'); render(); syncSoon(); } catch { toast('MicNoteのバックアップファイルを選んでください'); } }; i.click(); } }, '読み込む'))),
    h('div.set', null, h('h2', null, 'ホーム画面に追加'), h('p', null, 'iPhone：Safariの共有ボタン →「ホーム画面に追加」'), h('p', null, 'Android：Chromeのメニュー →「ホーム画面に追加」')))]);
}

/* ---------- 起動 ---------- */
const vv = window.visualViewport;
if (vv) { const f = () => { const k = Math.max(0, innerHeight - vv.height - vv.offsetTop), o = k > 80 && vv.scale < 1.05; document.documentElement.style.setProperty('--kb', (o ? k : 0) + 'px'); document.body.classList.toggle('kbd', o); }; vv.addEventListener('resize', f); vv.addEventListener('scroll', f); }
let lastDay = today(), lastPull = Date.now();
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) { S.flush(); return; }
  if (lastDay !== today()) { if (sel === lastDay) { sel = today(); month = sel.slice(0, 7); } lastDay = today(); }
  await S.reload(); render(); if (Date.now() - lastPull > 6e4) { lastPull = Date.now(); doSync(); refreshCal(); }
});
addEventListener('pagehide', () => S.flush());
addEventListener('online', () => { doSync(); refreshCal(); });
if (!V[tab]) tab = 'home';
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
const back = G.configured ? G.finishLogin() : null;
try { await S.openStore(); cals = await S.kvGet('cals') || []; }
catch { document.body.prepend(h('p.note', null, 'この端末に保存できません。プライベートブラウズを解除して開き直してください')); throw new Error('storage unavailable'); }
if (back === null && G.configured && G.linked() && !G.active() && G.auto.get() && navigator.onLine) G.login(true);
else { if (back !== null) { toast(back || 'Googleとつながりました'); } draw(); doSync(); refreshCal(); }
