import { $, h, ic, doodle, MEMO_ICONS, ymd, hm, parse, addD, today, WD, dayLabel, toast, ask, askName, choose } from './ui.js';
import * as S from './store.js';
import * as G from './google.js';
import * as T from './tasks.js';
import * as F from './files.js';
import { show } from './viewer.js';
import { parseBulk } from './import.js';

const pref = (k, d) => { try { return JSON.parse(localStorage.getItem('micnote.' + k)) ?? d; } catch { return d; } };
const setPref = (k, v) => localStorage.setItem('micnote.' + k, JSON.stringify(v));
let kindF = '', fq = '', dir = '', picked = null; // picked = 複数選択中の id（null なら通常表示）
let tab = pref('tab', 'home'), view = pref('view', 'list'), listF = '', q = '';
let sel = today(), month = sel.slice(0, 7), cals = [], hidden = new Set(pref('hidden', []));
const evs = new Map(); let calMsg = '', loading = 0, syncing = false, syncMsg = '', tSync = false, tMsg = '';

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

/* ---------- タスク：接続中は Googleタスク、未接続なら端末内 ---------- */
const gt = () => G.linked('tasks');
const Tk = {
  all: () => gt() ? T.all() : S.live('task'),
  get: id => { const t = gt() ? T.get(id) : S.items.get(id); return t && !t.deleted ? t : null; },
  save(id, p) { if (gt()) T.save(id, p); else S.save({ ...(this.get(id) || { id, kind: 'task', title: '', status: 'todo', due: '', note: '', doneAt: 0, created: Date.now() }), ...p }); },
  remove(id) { if (gt()) return T.remove([id, ...T.kids(id).map(k => k.id)]); const o = S.items.get(id); S.remove(o); return () => S.save({ ...o }); },
};
let tt;
const tasksSoon = (ms = 3000) => { clearTimeout(tt); tt = setTimeout(syncTasks, ms); };
async function syncTasks() {
  if (!G.active('tasks') || !navigator.onLine) return;
  tSync = true; render();
  try {
    const r = await T.sync(); tMsg = r.lost ? '一部の変更をGoogleタスクに反映できませんでした。' + r.lost : '';
    if (r.first) S.live('task').forEach(S.remove);
    if (r.switched) toast('別のアカウントのGoogleタスクに切り替えました');
    if (cur?.task && (r.switched || r.has(cur.id))) cur.refresh();
  } catch (e) { tMsg = e.code === 'auth' ? '' : e.message || 'Googleタスクを同期できませんでした'; }
  tSync = false; render(); if (T.pending() && !tMsg) tasksSoon(T.due() ? 800 : 7500);
}
T.onChange(t => { if (t === 'error') toast('端末に保存できませんでした。空き容量を確認してください'); else { tasksSoon(); render(); } });
async function linkTasks() {
  const n = S.live('task').length;
  if (n && !await ask(`Googleタスクの内容に揃えるため、Agentに今あるタスク${n}件は、接続後に削除されます。`, 'つなぐ')) return;
  await S.flush(); G.login('tasks');
}
const refreshAll = () => { doSync(); refreshCal(); syncTasks(); };
async function reconnect() { await S.flush(); await T.flush(); G.login(G.lapsed()[0]); }

/* ---------- 部品 ---------- */
const chk = (on, label, fn) => h('button.cb', { role: 'checkbox', 'aria-checked': String(!!on), 'aria-label': label, onclick: fn }, h('i'));
function setDone(t, on) {
  const p = v => ({ status: v ? 'done' : 'todo', doneAt: v ? Date.now() : 0 });
  Tk.save(t.id, p(on)); if (on) toast('完了にしました', '元に戻す', () => Tk.save(t.id, p(false)));
}
const listName = id => T.getLists().find(l => l.id === id)?.name || '';
function taskMeta(t) {
  const up = t.parent && T.get(t.parent), m = [];
  if (t.due) m.push(h('span' + (t.due < today() && t.status !== 'done' ? '.late' : ''), null, dayLabel(t.due)));
  if (up) m.push(h('span', null, `「${up.title || '無題'}」のサブタスク`));
  if (gt() && T.getLists().length > 1 && !(tab === 'task' && listF)) m.push(h('span.pill', null, listName(t.list)));
  return m.length ? h('span.meta', null, m) : null;
}
const taskRow = t => h('div.item' + (t.status === 'done' ? '.done' : ''), null, chk(t.status === 'done', `${t.title || '無題'}を完了にする`, () => setDone(t, t.status !== 'done')),
  h('button.body', { onclick: () => openTask(t) }, h('span.ttl', null, t.title || '無題'), taskMeta(t)));
const evRow = (e, day) => {
  const c = calOf(e.cal), [a, b] = span(e), s = e.start.dateTime && new Date(e.start.dateTime);
  return h('button.ev', { bg: c?.color, onclick: () => openEvent(e) }, h('time', null, !s ? '終日' : a === day ? hm(s) : '〜'), h('span.bar'),
    h('span', null, h('span.t', null, e.title), h('span.m', null, [s ? `${a !== b ? dayLabel(a) + ' ' : ''}${hm(s)}–${a !== b ? dayLabel(b) + ' ' : ''}${hm(new Date(e.end.dateTime))}` : a !== b ? `${dayLabel(a)}–${dayLabel(b)}` : '', e.place, c && !c.primary ? c.name : ''].filter(Boolean).join('　'))));
};
const order = (a, b) => (a.due || '9') < (b.due || '9') ? -1 : (a.due || '9') > (b.due || '9') ? 1 : (a.pos || '') < (b.pos || '') ? -1 : (a.pos || '') > (b.pos || '') ? 1 : a.created - b.created;
const memoText = m => m.blocks.map(b => b.x).filter(Boolean).join(' ');
const memos = () => S.live('memo').sort((a, b) => b.pin - a.pin || b.updated - a.updated);
const empty = (t, s, b, f) => h('div.empty', null, doodle(), h('b', null, t), s, h('div', null, h('button.btn', { onclick: f }, ic('plus', 's'), b)));
const noteBox = (icon, msg, btn, fn) => h('div.note', null, ic(icon), h('span', null, msg), h('button.btn', { onclick: fn }, btn));
const expNote = () => noteBox('sync', '接続の期限が切れました。前回の内容を表示しています', '再接続', reconnect);
function gNote() {
  if (!G.linked()) return noteBox('cal', 'Googleカレンダーをつなぐと予定が表示されます', 'つなぐ', () => G.configured ? G.login() : openSettings());
  return !G.active() ? expNote() : calMsg ? noteBox('sync', calMsg, '再試行', refreshCal) : null;
}
function tNote() {
  if (!gt()) return noteBox('task', 'Googleタスクと同期できます。カレンダーと別のアカウントも選べます', 'つなぐ', () => G.configured ? linkTasks() : openSettings());
  return !G.active('tasks') ? expNote() : tMsg ? noteBox('sync', tMsg, '再試行', syncTasks) : null;
}

/* ---------- 画面 ---------- */
const V = {
  update: () => stale ? h('div.note', null, ic('sync'), h('span', null, '新しい版があります'), h('button.btn.pri', { onclick: () => applyUpdate() }, '更新')) : null,
  home() {
    const t = today(), d = new Date(), ev = evOn(t, t.slice(0, 7));
    const ts = Tk.all().filter(x => x.status !== 'done' && x.due && x.due <= t).sort(order), ms = memos().slice(0, 8);
    return [h('div.top', null, h('img', { src: 'icons/icon.svg', alt: '' }), 'Agent', h('span.sp'),
      G.active() || G.active('tasks') ? h('button.ib' + (syncing || loading || tSync ? '.spin' : ''), { 'aria-label': '今すぐ更新', onclick: refreshAll }, ic('sync')) : null,
      h('button.ib', { 'aria-label': '設定', onclick: openSettings }, ic('gear'))),
    h('h1', null, h('small', null, `${d.getFullYear()}年`), `${d.getMonth() + 1}月${d.getDate()}日 ${WD[d.getDay()]}曜日`),
    h('h2', null, ic('cal', 's'), '今日の予定'), gNote(), G.linked() ? ev.length ? ev.map(e => evRow(e, t)) : h('p.muted', null, loading && !evs.has(t.slice(0, 7)) ? '読み込み中…' : '今日の予定はありません') : null,
    h('h2', null, ic('task', 's'), '今日のタスク', ts.length ? h('span.n', null, ts.length) : null, h('button', { onclick: () => go('task') }, 'すべて')),
    gt() && (G.active('tasks') || !G.linked() || G.active()) ? tNote() : null, ts.length ? ts.map(taskRow) : h('p.muted', null, '今日が期限のタスクはありません'), h('button.new', { onclick: () => openTask(null, { due: t }) }, ic('plus', 's'), '今日のタスクを追加'),
    h('h2', null, ic('memo', 's'), '最近のメモ', ms.length ? h('button', { onclick: () => go('memo') }, 'すべて') : null),
    ms.length ? h('div.recent', null, ms.map(m => h('button.mcard', { onclick: () => openMemo(m) }, h('span.cov'), ic(m.icon, 'l'), h('b', null, m.title || memoText(m).slice(0, 40) || '無題')))) : h('button.new', { onclick: () => openMemo() }, ic('plus', 's'), '最初のメモを書く')];
  },
  task() {
    const t = today(), ls = gt() ? T.getLists() : [];
    if (listF && !ls.some(l => l.id === listF)) listF = '';
    const ts = Tk.all().filter(x => !listF || x.list === listF), op = ts.filter(x => x.status !== 'done').sort(order), dn = ts.filter(x => x.status === 'done').sort((a, b) => b.doneAt - a.doneAt);
    const chip = (id, n) => h('button', { 'aria-pressed': String(listF === id), onclick() { listF = id; render(); } }, n);
    const head = [h('h1', null, 'タスク'), h('div.views', null, [['list', 'リスト'], ['done', '完了']].map(([k, n]) => h('button', { 'aria-pressed': String(view === k), onclick() { setPref('view', view = k); render(); } }, n))),
      ls.length > 1 ? h('div.chips', { id: 'lists' }, chip('', 'すべて'), ls.map(l => chip(l.id, l.name))) : null, tNote()];
    if (gt() && !T.isReady()) return [head, h('p.muted', null, tSync ? '読み込み中…' : 'Googleタスクをまだ読み込めていません')];
    const nt = () => openTask();
    if (view === 'done') return [head, dn.length ? dn.slice(0, 200).map(taskRow) : h('p.muted', null, '完了したタスクはまだありません'), gt() ? h('p.muted', null, '過去90日に完了したタスクを表示しています') : null];
    const gs = [['期限切れ', op.filter(x => x.due && x.due < t)], ['今日', op.filter(x => x.due === t)], ['今後', op.filter(x => x.due > t)], ['期限なし', op.filter(x => !x.due)]];
    return [head, op.length ? [gs.map(([n, l]) => l.length ? [h('h2', null, n, h('span.n', null, l.length)), l.map(taskRow)] : null), h('button.new', { onclick: nt }, ic('plus', 's'), '新規')] : empty('やることはありません', '思いついたことから書き出してみましょう', 'タスクを追加', nt)];
  },
  cal() {
    const [a] = range(month), t = today(), ts = Tk.all().filter(x => x.due), dt = ts.filter(x => x.due === sel).sort(order), ev = evOn(sel, month);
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
const loc = id => ['ファイル', ...F.path(id).map(d => d.name)].join(' › ');
const chosen = () => [...F.dirs, ...F.list].filter(m => picked.has(m.id));
V.file = () => {
  const box = h('div', { id: 'flist' }, fileList()), here = F.inside(dir), ks = Object.keys(F.KINDS).filter(k => here.some(f => F.kind(f) === k)), p = F.path(dir);
  if (kindF && !ks.includes(kindF)) { kindF = ''; box.replaceChildren(...fileList()); }
  const chip = (k, n) => h('button', { 'aria-pressed': String(kindF === k), onclick() { kindF = k; render(); } }, n), some = F.list.length || F.dirs.length;
  return [dir ? h('div.crumb', null, h('button.ib', { 'aria-label': '上のフォルダへ', onclick: () => history.back() }, ic('back')), h('button', { onclick: () => history.go(-p.length) }, 'ファイル'), p.slice(0, -1).map((d, i) => [' › ', h('button', { onclick: () => history.go(i + 1 - p.length) }, d.name)])) : null,
    h('h1', null, dir ? p.at(-1).name : 'ファイル'),
    picked ? h('div.selbar', null, h('b', null, `${picked.size}件を選択中`), h('button.btn', { disabled: !picked.size, onclick: () => moveItems(chosen()) }, '移動'), h('button.btn.red', { disabled: !picked.size, onclick: () => delItems(chosen()) }, '削除'), h('button.btn', { onclick() { picked = null; render(); } }, '終了'))
      : [h('div.acts.two', null, h('button.btn', { onclick: () => pick(false, f => openFile(f[0])) }, ic('folder', 's'), '開いて見る'), h('button.btn.pri', { onclick: () => pick(true, keep) }, ic('plus', 's'), dir ? 'ここに追加' : '一覧に追加')),
        h('div.tools', null, h('button', { onclick: () => newDir(dir) }, ic('plus', 's'), '新しいフォルダ'), some ? h('button', { onclick() { picked = new Set(); render(); } }, ic('task', 's'), '選択') : null)],
    here.length ? [h('label.srch', null, ic('search', 's'), h('input', { id: 'fq', type: 'search', placeholder: dir ? 'このフォルダの中を検索' : 'ファイル名で検索', 'aria-label': 'ファイル名で検索', value: fq, oninput(e) { fq = e.target.value; box.replaceChildren(...fileList()); } })), ks.length > 1 ? h('div.chips', { id: 'kinds' }, chip('', 'すべて'), ks.map(k => chip(k, F.KINDS[k][0]))) : null] : null, box];
};
// 検索・絞り込み中は下の階層も含めて探し、場所を添える
function fileList() {
  if (!F.list.length && !F.dirs.length) return [h('div.empty', null, doodle(), h('b', null, 'よく見るファイルを残せます'), '端末のファイルを選ぶか、マイファイルの「共有」からAgentを選んでください')];
  const k = fq.trim().toLowerCase(), wide = !!(k || kindF), hit = m => m.name.toLowerCase().includes(k), ids = new Set(F.under(dir));
  const ds = wide ? (kindF ? [] : F.dirs.filter(d => d.id !== dir && ids.has(d.id) && hit(d))) : F.subs(dir);
  const fs = (wide ? F.inside(dir).filter(f => (!kindF || F.kind(f) === kindF) && hit(f)) : F.list.filter(f => f.dir === dir)).sort((a, b) => b.opened - a.opened);
  const row = (m, icon, meta, open) => {
    const on = picked?.has(m.id), body = h('button.body', picked ? { role: 'checkbox', 'aria-checked': String(on), onclick() { on ? picked.delete(m.id) : picked.add(m.id); render(); } } : { onclick: open }, h('span.ttl', null, m.name), h('span.meta', null, meta));
    return h('div.item' + (on ? '.on' : ''), null, picked ? h('span.cb', { 'aria-hidden': 'true', 'aria-checked': String(on), onclick: () => body.click() }, h('i')) : null, h('span.cb', { 'aria-hidden': 'true', onclick: () => body.click() }, ic(icon)), body, picked ? null : h('button.ib', { 'aria-label': `${m.name}の操作`, onclick: () => itemMenu(m) }, ic('more')));
  };
  const l = [...ds.map(d => row(d, 'folder', `${F.inside(d.id).length}件のファイル${wide ? '　' + loc(d.parent) : ''}`, () => enter(d.id))),
    ...fs.map(f => row(f, F.KINDS[F.kind(f)][1], `${F.size(f.size)}　${wide ? loc(f.dir) : dayLabel(ymd(new Date(f.added))) + 'に追加'}`, async () => { try { openFile(await F.get(f), f); } catch (e) { toast(e.message || 'ファイルを開けませんでした'); } }))];
  return [...l, h('p.muted', null, !l.length ? (wide ? '一致するファイルはありません' : 'このフォルダは空です') : dir ? '' : `この端末に${F.list.length}件（${F.size(F.list.reduce((a, f) => a + f.size, 0))}）を保存しています`)];
}
function enter(id) { const p = F.path(id).slice(F.path(dir).length); for (const d of p) history.pushState({ d: d.id }, ''); dir = id; fq = kindF = ''; document.activeElement?.blur(); draw(); scrollTo(0, 0); }
const run = async (fn, msg) => { try { await fn(); if (msg) toast(msg); return true; } catch (e) { toast(e.message || '保存できませんでした'); return false; } finally { render(); } };
async function newDir(parent) { const n = await askName('新しいフォルダの名前', '', '作成'); let d; if (n) await run(async () => { d = await F.mkdir(n, parent); }, `「${n}」を作成しました`); return d; }
async function itemMenu(m) {
  const a = await choose(m.name, [['移動', 'mv', 'move'], ['名前を変更', 'rn', 'pen'], [m.folder ? 'フォルダを削除' : '一覧から削除', 'rm', 'trash', { red: true }]]);
  if (a === 'mv') return moveItems([m]);
  if (a === 'rm') return delItems([m]);
  if (a !== 'rn') return;
  const x = m.folder || !/^.+\.[^.]+$/.test(m.name) ? '' : m.name.slice(m.name.lastIndexOf('.')), old = x ? m.name.slice(0, -x.length) : m.name, n = await askName(m.folder ? 'フォルダの名前' : 'ファイルの名前', old, '変更');
  if (n && n !== old) run(() => F.rename(m, n + x), '名前を変更しました');
}
async function moveItems(ms) {
  const ban = new Set(ms.filter(m => m.folder).flatMap(m => F.under(m.id))), from = new Set(ms.map(m => m.folder ? m.parent : m.dir)), same = id => from.size === 1 && from.has(id), opts = [['ファイル（一番上）', '', 'home', { off: same(''), lv: 0 }]];
  const walk = (id, lv) => { for (const d of F.subs(id)) if (!ban.has(d.id)) { opts.push([d.name, d.id, 'folder', { off: same(d.id), lv }]); walk(d.id, lv + 1); } }; walk('', 1);
  let to = await choose(ms.length === 1 ? `「${ms[0].name}」の移動先` : `${ms.length}件の移動先`, [...opts, ['新しいフォルダを作って移動', '+new', 'plus']]);
  if (to === '+new') to = (await newDir(dir && !ban.has(dir) ? dir : ''))?.id;
  if (to != null && await run(() => F.move(ms, to), `「${to ? F.dir(to).name : 'ファイル'}」に移動しました`)) picked = null;
}
async function delItems(ms) {
  const ds = ms.filter(m => m.folder), n = new Set(ds.flatMap(d => F.inside(d.id))).size, full = n || ds.some(d => F.subs(d.id).length); let deep = false;
  const what = ms.length === 1 ? `「${ms[0].name}」` : `${ms.length}件`;
  if (full) { const a = await choose(`${what}を削除しますか？\n${ds.length > 1 ? '選んだフォルダ' : 'フォルダ'}の中に${n ? `ファイルが${n}件` : 'フォルダが'}あります。端末にある元のファイルは消えません。`, [['フォルダだけ削除（中身は1つ上に移す）', 'keep', 'move'], ['中身もすべて削除', 'all', 'trash', { red: true }], ['キャンセル', undefined, 'x']]); if (!a) return; deep = a === 'all'; }
  else if (!await ask(`${what}を削除しますか？${ds.length < ms.length ? '\n端末にある元のファイルは消えません。' : ''}`, '削除', true)) return;
  if (await run(() => F.remove(ms, deep), '削除しました')) picked = null;
}
function pick(multiple, fn, accept) {
  document.getElementById('picker')?.remove();
  const i = h('input', { type: 'file', id: 'picker', hidden: true, multiple, accept });
  i.onchange = () => { const fs = [...i.files]; i.remove(); if (fs.length) fn(fs); };
  document.body.append(i); i.click();
}
async function keep(fs) {
  let n = 0, err = ''; if (fs.length > 1 || fs[0].size > 2e7) toast('保存しています…');
  for (const f of fs) try { await F.add(f, tab === 'file' ? dir : ''); n++; } catch (e) { err = e.message; }
  toast(err ? (n ? `${n}件を残しました。` : '') + err : `${n}件を${dir && tab === 'file' ? `「${F.dir(dir).name}」` : '一覧'}に残しました`); render(); return n;
}
async function openFile(f, meta) {
  const el = h('div.view'), me = { name: 'ファイル', end() { me.gone = true; me.stop?.(); } };
  const out = async () => {
    try { if (navigator.canShare?.({ files: [f] })) return await navigator.share({ files: [f] }); } catch (e) { if (e.name === 'AbortError') return; }
    const u = URL.createObjectURL(f); h('a', { href: u, download: f.name }).click(); setTimeout(() => URL.revokeObjectURL(u), 6e4); toast('ダウンロードしました。通知から開けます');
  };
  const kb = meta ? null : h('button.btn.pri', { async onclick() { kb.disabled = true; if (await keep([f])) kb.remove(); else kb.disabled = false; } }, ic('plus', 's'), '一覧に残す');
  openPage(me, [h('div.sheet.wide', null, h('h2.fname', null, f.name), h('p.muted', null, `${F.KINDS[F.kind(f)][0]}　${F.size(f.size)}`), h('div.acts', null, kb, h('button.btn', { onclick: out }, ic('link', 's'), 'ほかのアプリで開く')), el)],
    meta ? h('button.ib', { 'aria-label': '一覧から削除', async onclick() { if (!await ask(`「${f.name}」を一覧から削除しますか？\n元のファイルは消えません。`, '削除', true)) return; await F.remove([meta]); closePage(); toast('一覧から削除しました'); } }, ic('trash')) : null);
  const stop = await show(f, el); if (me.gone) stop(); else me.stop = stop;
}
async function takeShared() {
  const fs = await F.inbox(); if (!fs.length) return toast('共有されたファイルを受け取れませんでした');
  go('file'); if (fs.length === 1) openFile(fs[0]); else if (await ask(`共有された${fs.length}件のファイルを一覧に残しますか？`, '残す')) keep(fs);
}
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
  if (a?.id === 'fq' && tab === 'file') { $('#flist').replaceChildren(...fileList()); return; }
  const keep = ['lists', 'calchips', 'kinds'].map(i => [i, document.getElementById(i)?.scrollLeft]);
  m.replaceChildren(...[V.update(), V[tab]()].flat(9).filter(x => x != null && x !== false));
  for (const [i, x] of keep) { const e = document.getElementById(i); if (e && x) e.scrollLeft = x; }
  $('#tabs').replaceChildren(...[['home', 'ホーム'], ['task', 'タスク'], ['cal', 'カレンダー'], ['memo', 'メモ'], ['file', 'ファイル'], ['+']].map(([k, n]) => k === '+' ? h('button.add', { 'aria-label': '新しく作る', onclick: addMenu }, h('span', null, ic('plus'))) : h('button', { 'aria-current': tab === k ? 'page' : null, onclick: () => go(k) }, ic(k === 'file' ? 'folder' : k), n)));
}
function go(k) { const up = F.path(dir).length; dir = ''; picked = null; kindF = ''; if (up) history.go(-up); setPref('tab', tab = k); q = fq = ''; document.activeElement?.blur(); draw(); scrollTo(0, 0); if (k === 'cal' && G.active() && !evs.has(month)) loadMonth(month); }
function addMenu() {
  const d = $('#dlg'), pick = f => () => { d.onclose = null; d.close(); f(); };
  d.replaceChildren(h('button.menu', { onclick: pick(() => openTask(null, tab === 'cal' ? { due: sel } : {})) }, ic('task'), 'タスク'), h('button.menu', { onclick: pick(() => G.linked() ? openEvent(null, { day: tab === 'cal' ? sel : today() }) : G.configured ? G.login() : openSettings()) }, ic('cal'), G.linked() ? '予定' : '予定（Googleカレンダーをつなぐ）'), h('button.menu', { onclick: pick(() => openMemo()) }, ic('memo'), 'メモ'), h('button.menu', { onclick: pick(openBulk) }, ic('text'), 'まとめて取り込む'));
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
addEventListener('popstate', async e => {
  if (!cur) { if (tab === 'file') { const d = F.dir(e.state?.d)?.id || ''; if (d !== dir) { dir = d; fq = kindF = ''; picked = null; draw(); scrollTo(0, 0); } } return; }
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
  if (!t0 && gt() && !T.getLists().length) return toast('Googleタスクの読み込みが終わってからお試しください');
  const id = t0?.id || S.newId(), last = pref('lastList', '');
  let t = { ...(t0 || { id, title: '', note: '', due: '', status: 'todo', ...(gt() ? { list: listF || (T.getLists().some(l => l.id === last) ? last : T.getLists()[0].id) } : {}), ...init }) };
  // 新規は最初の保存で全項目を渡し、以後は変わった項目だけを渡す
  const up = p => { t = { ...t, ...p }; const { id: _, ...full } = t; Tk.save(id, Tk.get(id) ? p : full); };
  const end = () => { const n = Tk.get(id); if (n && !n.title.trim() && !n.note.trim()) Tk.remove(id); else if (gt()) tasksSoon(300); };
  const build = () => {
    const ti = titleBox(t.title, '無題', v => up({ title: v })), no = h('textarea', { id: 'note', value: t.note, placeholder: '詳細を書く', 'aria-label': '詳細', oninput(e) { grow(e.target); up({ note: e.target.value }); } });
    const sub = gt() ? T.kids(id) : [], up1 = t.parent && T.get(t.parent);
    openPage({ id, task: true, name: 'タスク', end, refresh() { const n = Tk.get(id); if (!n) { cur.end = null; closePage(); toast('このタスクはGoogle側で削除されました'); return; } if (document.activeElement?.matches('#page input,#page textarea')) return; cur.end = null; t = { ...n }; build(); } },
    [h('div.sheet', null, ti, prop('status', '完了', h('input', { type: 'checkbox', checked: t.status === 'done', onchange: e => up({ status: e.target.checked ? 'done' : 'todo', doneAt: e.target.checked ? Date.now() : 0 }) })), prop('cal', '期限', h('input', { type: 'date', value: t.due, onchange: e => up({ due: e.target.value }) })),
      gt() ? prop('text', 'リスト', t0 ? h('span', null, listName(t.list)) : h('select', { id: 'list', onchange(e) { t.list = e.target.value; setPref('lastList', t.list); if (Tk.get(id)) T.move(id, t.list) || (e.target.disabled = true, toast('すでに登録されたため、リストは変更できません')); } }, T.getLists().map(l => h('option', { value: l.id, selected: l.id === t.list }, l.name)))) : null,
      up1 ? prop('task', '親タスク', h('span', null, up1.title || '無題')) : null, sub.length ? prop('task', 'サブタスク', h('span', null, sub.map(k => (k.status === 'done' ? '✓ ' : '') + (k.title || '無題')).join('、'))) : null, h('div.area', null, no),
      G.linked() ? h('div.acts', null, h('button.btn', { onclick: () => openEvent(null, { day: t.due || today(), title: t.title, desc: t.note }) }, ic('cal', 's'), 'カレンダーに予定として登録')) : null)],
    h('button.ib', { 'aria-label': '削除', async onclick() {
      const n = Tk.get(id), k = gt() ? T.kids(id).length : 0; if (k && !await ask(`サブタスク${k}件も一緒に削除しますか？`, '削除', true)) return;
      cur.end = null; closePage(); if (n) { const undo = Tk.remove(id); toast('タスクを削除しました', '元に戻す', undo); }
    } }, ic('trash')));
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

/* ---------- まとめて取り込む ---------- */
function openBulk() {
  const list = () => T.getLists(), last = pref('lastList', ''), off = new Set();
  let text = '', to = listF || last, d = parseBulk('');
  // すでにある同じ名前のものは、最初は選ばない
  const openTitles = () => new Set(Tk.all().filter(t => t.status !== 'done').map(t => t.title.trim()));
  const read = v => {
    text = v; d = parseBulk(v); off.clear();
    const ts = openTitles(), ms = new Set(memos().map(m => m.title.trim()));
    for (const t of d.tasks) if (t.dup = ts.has(t.title.trim())) off.add(t);
    for (const m of d.memos) if (m.dup = !!m.title && ms.has(m.title.trim())) off.add(m);
    show();
  };
  const row = (x, meta) => { const cb = chk(!off.has(x), `${x.title || '無題'}を取り込む`, () => { off.has(x) ? off.delete(x) : off.add(x); show(); });
    return h('div.item', null, cb, h('button.body', { tabIndex: -1, onclick: () => cb.click() }, h('span.ttl', null, x.title || '無題'), h('span.meta', null, x.dup ? h('span.pill', null, '同じ名前のものがあります') : null, meta))); };
  const box = h('div'), ta = h('textarea', { id: 'bulk', placeholder: '# タスク\n- パスポートを確認する @2027-01-02\n  有効期限も見る\n\n# メモ：旅行の注意事項\n- 本文', 'aria-label': '取り込む内容', oninput: e => read(e.target.value) });
  function show() {
    const ts = d.tasks.filter(t => !off.has(t)), ms = d.memos.filter(m => !off.has(m)), n = ts.length + ms.length, wait = gt() && !list().length && ts.length;
    box.replaceChildren(...[
      d.tasks.length ? [h('h2', null, 'タスク', h('span.n', null, d.tasks.length)), d.tasks.map(t => row(t, [t.due ? h('span', null, dayLabel(t.due)) : null, h('span', null, t.note.replace(/\n/g, ' ').slice(0, 60))]))] : null,
      d.memos.length ? [h('h2', null, 'メモ', h('span.n', null, d.memos.length)), d.memos.map(m => row(m, h('span', null, memoText(m).slice(0, 60))))] : null,
      d.skipped.length ? h('p.muted', null, `読み取れなかった行（${d.skipped.length}行）：${d.skipped.slice(0, 3).join(' ／ ').slice(0, 120)}`) : null,
      text.trim() && !d.tasks.length && !d.memos.length ? h('p.muted', null, '「# タスク」か「# メモ：タイトル」の行から始めてください') : null,
      gt() && ts.length && list().length > 1 ? prop('text', '追加先', h('select', { onchange(e) { to = e.target.value; } }, list().map(l => h('option', { value: l.id, selected: l.id === to }, l.name)))) : null,
      wait ? h('p.muted', null, 'Googleタスクの読み込みが終わってからお試しください') : null,
      n ? h('div.acts', null, h('button.btn.pri', { disabled: !!wait, onclick: () => take(ts, ms) }, `${n}件を取り込む`)) : null].flat(9).filter(Boolean));
  }
  function take(ts, ms) {
    const now = Date.now(), ids = [], mids = [], ls = list();
    if (gt() && ts.length && !ls.length) return toast('Googleタスクの読み込みが終わってからお試しください');
    const where = gt() ? { list: ls.some(l => l.id === to) ? to : ls[0]?.id } : {};
    // Googleタスクは新しいものが上に入るため、後ろから登録して並びを保つ
    ts.map((t, i) => [t, i]).reverse().forEach(([t, i]) => { const id = S.newId(); ids.push(id); Tk.save(id, { title: t.title, note: t.note, due: t.due, status: t.done ? 'done' : 'todo', doneAt: t.done ? now : 0, created: now + i, ...where }); });
    for (const m of ms) { const id = S.newId(); mids.push(id); S.save({ id, kind: 'memo', title: m.title, icon: 'page', pin: false, blocks: m.blocks, created: now }); }
    closePage();
    toast([ts.length ? `タスク${ts.length}件` : '', ms.length ? `メモ${ms.length}件` : ''].filter(Boolean).join('と') + 'を取り込みました', '元に戻す', () => { for (const id of ids) if (Tk.get(id)) Tk.remove(id); for (const id of mids) { const m = S.items.get(id); if (m && !m.deleted) S.remove(m); } });
  }
  openPage({ name: 'まとめて取り込む' }, [h('div.sheet', null, h('h1', null, 'まとめて取り込む'), h('p.muted', null, 'タスクとメモを書いたテキストを貼り付けるか、ファイルを選んでください。内容を確かめてから取り込めます。'),
    h('div.acts.two', null, h('button.btn', { onclick: () => pick(false, async ([f]) => { if (f.size > 1e6) return toast('ファイルが大きすぎます。テキストファイルを選んでください'); try { ta.value = await f.text(); read(ta.value); } catch { toast('ファイルを読み込めませんでした。端末に保存してから選んでください'); } }) }, ic('folder', 's'), 'ファイルを選ぶ')),
    h('div.area.bulk', null, ta), box)]);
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
    ro ? h('div.note', null, h('span', null, 'この予定はAgentでは変更できません')) : e?.rec ? h('div.note', null, h('span', null, '繰り返しの予定です。変更と削除はこの回だけに反映されます')) : null,
    prop('clock', '終日', h('input', { type: 'checkbox', checked: f.all, disabled: ro, onchange(v) { f.all = v.target.checked; at(); } })),
    h('div.prop', null, h('span.lb', null, ic('cal', 's'), '開始'), Object.assign(d1, { ariaLabel: '開始日' }), Object.assign(t1, { ariaLabel: '開始時刻' })), h('div.prop', null, h('span.lb', null, ic('cal', 's'), '終了'), Object.assign(d2, { ariaLabel: '終了日' }), Object.assign(t2, { ariaLabel: '終了時刻' })),
    prop('tag', 'カレンダー', e ? h('span', null, cal?.name || '') : h('select', { onchange: v => f.cal = v.target.value }, wc.map(c => h('option', { value: c.id, selected: c.id === f.cal }, c.name)))),
    prop('place', '場所', inp('place', 'text', { placeholder: ro ? '' : '未設定' })), h('div.area', null, de),
    e?.link.startsWith('https://') ? h('div.acts', null, h('a.btn', { href: e.link, target: '_blank', rel: 'noopener' }, ic('link', 's'), 'Googleカレンダーで開く')) : null)], [rm, ro ? null : save]);
  grow(ti); grow(de); if (!e) ti.focus();
}

/* ---------- 設定 ---------- */
function openSettings() {
  const ver = h('p.muted'), sa = pref('syncAt', 0), on = G.linked();
  openPage({ name: '設定' }, [h('div.sheet', null, h('h1', null, '設定'),
    h('div.set', null, h('h2', null, 'カレンダーとメモ'), !G.configured ? h('p', null, 'クライアントIDが未設定です。README.md の手順で発行したIDを config.js に入れて公開すると、つなげるようになります。') : [
      h('p', null, on ? `${cals.find(c => c.primary)?.id || 'Googleアカウント'} とつながっています。${G.active() ? '' : '接続の期限が切れているため、再接続が必要です。'}` : '予定の表示・追加・変更・削除と、メモの同期に使います。'),
      on ? h('p', null, syncMsg || (sa ? `最終同期：${dayLabel(ymd(new Date(sa)))} ${hm(new Date(sa))}` : 'まだ同期していません')) : null,
      h('div.acts', null, h('button.btn.pri', { async onclick() { await S.flush(); G.login(); } }, on ? '再接続' : 'Googleとつなぐ'), on ? h('button.btn', { async onclick() { if (!await ask('カレンダーとメモの連携を解除しますか？\nメモはこの端末に残ります。', '解除', true)) return; await G.logout(); cals = []; evs.clear(); loadMonth.cals = false; closePage(); toast('連携を解除しました'); } }, '連携を解除') : null)]),
    G.configured ? h('div.set', null, h('h2', null, 'タスク'), h('p', null, gt() ? `${G.account('tasks') || 'Googleアカウント'} のGoogleタスクとつながっています。${G.active('tasks') ? '' : '接続の期限が切れているため、再接続が必要です。'}` : 'Googleタスクと同期します。カレンダーとは別のアカウントを選べます。'),
      gt() && (tMsg || T.pending()) ? h('p', null, tMsg || `未送信の変更：${T.pending()}件`) : null,
      h('div.acts', null, h('button.btn.pri', { async onclick() { if (!gt()) return linkTasks(); await T.flush(); G.login('tasks'); } }, gt() ? '再接続' : 'Googleタスクとつなぐ'), gt() ? h('button.btn', { async onclick() { const n = T.pending(); if (!await ask(`Googleタスクの連携を解除しますか？\nタスクはGoogle側に残ります。${n ? `\n未送信の変更${n}件は失われます。` : ''}`, '解除', true)) return; await G.logout('tasks'); await T.clear(); tMsg = ''; closePage(); toast('連携を解除しました'); } }, '連携を解除') : null)) : null,
    on || gt() ? h('div.set', null, h('h2', null, '自動再接続'), h('p', null, '接続は約1時間で切れます。オンにすると、起動時にGoogleの画面を一瞬経由してつなぎ直します。'), prop('sync', '自動', h('input', { type: 'checkbox', checked: G.auto.get(), onchange: e => G.auto.set(e.target.checked) }))) : null,
    h('div.set', null, h('h2', null, 'バックアップ'), h('p', null, gt() ? 'メモをファイルに書き出します。タスクと予定はGoogle側に保存されています。' : 'タスクとメモをファイルに書き出します。予定は含まれません。'), h('div.acts', null, h('button.btn', { onclick() { const u = URL.createObjectURL(new Blob([JSON.stringify({ v: 1, items: S.dump() })], { type: 'application/json' })), a = h('a', { href: u, download: `agent-${today()}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 1e4); } }, '書き出す'),
      h('button.btn', { onclick: () => pick(false, async ([f]) => { try { const n = (await S.mergeIn(JSON.parse(await f.text()).items)).size; toast(n ? `${n}件を読み込みました` : '新しい内容はありませんでした'); render(); syncSoon(); } catch { toast('Agentのバックアップファイルを選んでください'); } }, '.json,application/json') }, '読み込む'))),
    h('div.set', null, h('h2', null, 'ホーム画面に追加'), h('p', null, 'iPhone：Safariの共有ボタン →「ホーム画面に追加」'), h('p', null, 'Android：Chromeのメニュー →「ホーム画面に追加」')), ver)]);
  if ('caches' in window) caches.keys().then(k => { const n = k.map(x => +/^micnote-(\d+)$/.exec(x)?.[1]).filter(Boolean); if (n.length) ver.textContent = 'バージョン ' + Math.max(...n); });
}

/* ---------- 起動 ---------- */
const vv = window.visualViewport;
if (vv) { const f = () => { const k = Math.max(0, innerHeight - vv.height - vv.offsetTop), o = k > 80 && vv.scale < 1.05; document.documentElement.style.setProperty('--kb', (o ? k : 0) + 'px'); document.body.classList.toggle('kbd', o); }; vv.addEventListener('resize', f); vv.addEventListener('scroll', f); }
let lastDay = today(), lastPull = Date.now();
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) { S.flush(); T.flush(); return; }
  if (lastDay !== today()) { if (sel === lastDay) { sel = today(); month = sel.slice(0, 7); } lastDay = today(); }
  await S.reload(); render(); if (Date.now() - lastPull > 6e4) { lastPull = Date.now(); refreshAll(); checkUpdate(); }
});
addEventListener('pagehide', () => { S.flush(); T.flush(); });
addEventListener('online', refreshAll);
if (!V[tab] || tab === 'update') tab = 'home'; if (view !== 'done') view = 'list';
let checkUpdate = () => {}, stale = false;
if ('serviceWorker' in navigator) {
  const sw = navigator.serviceWorker, had = !!sw.controller;
  sw.addEventListener('controllerchange', () => { if (had) { stale = true; render(); } });
  sw.register('sw.js').then(r => { checkUpdate = () => r.update().catch(() => {}); }, () => {});
}
const applyUpdate = async () => { await S.flush(); await T.flush(); location.reload(); };
const back = G.configured ? G.finishLogin() : null;
try { await S.openStore(); await T.open(); await F.open(); cals = await S.kvGet('cals') || []; }
catch { document.body.prepend(h('p.note', null, 'この端末に保存できません。プライベートブラウズを解除して開き直してください')); throw new Error('storage unavailable'); }
// 起動時の自動再接続と、片方が済んだあとのもう片方の再接続
const shared = new URLSearchParams(location.search).has('shared');
if (tab === 'file') dir = F.dir(history.state?.d)?.id || '';
if (shared) history.replaceState(null, '', location.pathname);
const rest = !shared && G.configured && navigator.onLine ? G.lapsed()[0] : null;
if (rest && (back ? !back.err && back.who !== rest : G.auto.get())) G.login(rest, back ? back.silent : true);
else { if (back) toast(back.err || (back.who === 'tasks' ? 'Googleタスクとつながりました' : 'Googleとつながりました')); draw(); refreshAll(); if (shared) takeShared(); }
