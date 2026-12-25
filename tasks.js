// Googleタスク（カレンダーとは別のアカウント）。端末に控えを持ち、変更は ops に溜めて順に送る
import * as S from './store.js';
import * as G from './google.js';
let lists = [], tasks = new Map(), ops = {}, ready = false, seq = 0, timer, busy = null;
const alias = new Map(), FIELDS = ['title', 'note', 'due', 'status'];
let listener = () => {};
export const onChange = f => listener = f;
const persist = () => { clearTimeout(timer); timer = null; return S.kvSet('gt', { lists, tasks: [...tasks.values()], ops, ready }).catch(() => listener('error')); };
export const flush = () => timer ? persist() : null;
const touch = () => { clearTimeout(timer); timer = setTimeout(persist, 250); listener('local'); };
const real = id => alias.get(id) || id;
export async function open() { const d = await S.kvGet('gt'); if (d) { ({ lists, ops, ready } = d); tasks = new Map(d.tasks.map(t => [t.id, t])); seq = Math.max(0, ...Object.values(ops).map(o => o.seq)); } }
export async function clear() { clearTimeout(timer); timer = null; lists = []; tasks.clear(); alias.clear(); ops = {}; ready = false; await S.kvClear('gt'); }
export const getLists = () => lists;
export const isReady = () => ready;
export const all = () => [...tasks.values()];
export const get = id => tasks.get(real(id));
export const kids = id => all().filter(t => t.parent === real(id));
export const pending = () => Object.keys(ops).length;
// 今すぐ送れる変更があるか（取り消し待ちの削除と、空の新規は除く）
export const due = () => Object.entries(ops).some(([id, o]) => !(o.nb > Date.now()) && (o.type !== 'add' || tasks.get(id)?.title.trim() || tasks.get(id)?.note.trim()));
export function save(id0, patch) {
  const id = real(id0), old = tasks.get(id);
  if (old) tasks.set(id, { ...old, ...patch });
  else tasks.set(id, { id, title: '', note: '', due: '', status: 'todo', doneAt: 0, created: Date.now(), parent: '', ...patch });
  const o = ops[id], f = Object.keys(patch).filter(k => FIELDS.includes(k));
  ops[id] = !old || o?.type === 'add' ? { type: 'add', seq: ++seq } : { type: 'edit', seq: ++seq, f: [...new Set([...(o?.f || []), ...f])] };
  touch();
}
// まだ送っていない新規タスクだけ、追加先を変えられる
export function move(id0, list) { const id = real(id0); if (busy || ops[id]?.type !== 'add') return false; tasks.set(id, { ...tasks.get(id), list }); touch(); return true; }
// 削除は「元に戻す」が消えるまで送らない。戻す関数を返す
export function remove(ids) {
  const undo = ids.map(real).filter(id => tasks.has(id)).map(id => {
    const t = tasks.get(id), o = ops[id];
    tasks.delete(id); ops[id] = { type: 'del', seq: ++seq, nb: Date.now() + 7000, list: t.list, fresh: o?.type === 'add' };
    return () => { const n = real(id); tasks.set(n, { ...t, id: n }); if (n !== id) ops[n] = { type: 'edit', seq: ++seq, f: FIELDS }; else if (o) ops[id] = { ...o, seq: ++seq }; else delete ops[id]; };
  });
  touch(); return () => { undo.forEach(f => f()); touch(); };
}
const path = (l, id) => `/tasks/v1/lists/${encodeURIComponent(l)}/tasks` + (id ? '/' + encodeURIComponent(id) : '');
const call = (p, o) => G.call(p, { ...o, who: 'tasks' });
const out = (t, f) => {
  const b = {};
  if (f.includes('title')) b.title = t.title; if (f.includes('note')) b.notes = t.note;
  if (f.includes('due')) b.due = t.due ? t.due + 'T00:00:00.000Z' : null;
  if (f.includes('status')) Object.assign(b, t.status === 'done' ? { status: 'completed' } : { status: 'needsAction', completed: null });
  return b;
};
const inn = (r, list) => ({ id: r.id, list, title: r.title || '', note: r.notes || '', due: (r.due || '').slice(0, 10), status: r.status === 'completed' ? 'done' : 'todo', doneAt: r.completed ? Date.parse(r.completed) : 0, created: Date.parse(r.updated) || 0, pos: r.position || '', parent: r.parent || '' });
async function push() {
  let lost = '';
  for (const id of Object.keys(ops)) {
    const o = ops[id], t = tasks.get(id); if (!o || o.nb > Date.now()) continue;
    try {
      if (o.type === 'del') { if (!o.fresh) await call(path(o.list, id), { method: 'DELETE' }); }
      else if (!t) { /* 端末側に実体がない */ }
      else if (o.type === 'add') {
        if (!t.title.trim() && !t.note.trim()) continue;
        const r = await call(path(t.list), { method: 'POST', body: out(t, FIELDS.filter(k => t[k] && t[k] !== 'todo')) }), now = ops[id], cur = tasks.get(id);
        delete ops[id]; tasks.delete(id); alias.set(id, r.id);
        if (cur) tasks.set(r.id, { ...cur, id: r.id });
        if (now.seq !== o.seq) ops[r.id] = now.type === 'del' ? { ...now, fresh: false } : { type: 'edit', seq: now.seq, f: FIELDS };
        await persist(); continue;
      } else await call(path(t.list, id), { method: 'PATCH', body: out(t, o.f) });
    } catch (e) {
      if (![400, 403, 404, 410].includes(e.code)) throw e;
      if (!(o.type === 'del' && e.code !== 403 && e.code !== 400)) lost = e.message;
    }
    if (ops[id]?.seq === o.seq) delete ops[id];
  }
  await persist(); return lost;
}
async function pull() {
  const all = (p, q) => G.pages(p, { maxResults: 100, ...q }, 'tasks');
  const ls = (await all('/tasks/v1/users/@me/lists')).map(l => ({ id: l.id, name: l.title || '無題' })), next = new Map();
  const min = new Date(Date.now() - 90 * 864e5).toISOString();
  for (const l of ls) {
    const [a, b] = await Promise.all([all(path(l.id), { showCompleted: 'false' }), all(path(l.id), { showCompleted: 'true', showHidden: 'true', completedMin: min })]);
    for (const r of [...b, ...a]) if (!r.deleted) next.set(r.id, inn(r, l.id));
  }
  for (const [id, o] of Object.entries(ops)) {
    const mine = tasks.get(id);
    if (o.type === 'del') next.delete(id);
    else if (o.type === 'add' && mine) next.set(id, ls.some(l => l.id === mine.list) ? mine : { ...mine, list: ls[0]?.id });
    else if (next.has(id) && mine) { const n = { ...next.get(id) }; for (const k of o.f) n[k] = mine[k]; if (o.f.includes('status')) n.doneAt = mine.doneAt; next.set(id, n); }
    else delete ops[id];
  }
  const changed = new Set();
  for (const [id, t] of tasks) { const n = next.get(id); if (!n || FIELDS.some(k => n[k] !== t[k])) changed.add(id); }
  lists = ls; tasks = next; ready = true; await persist();
  return changed;
}
export const sync = () => busy ||= run().finally(() => busy = null);
async function run() {
  const switched = await G.verifyTasks(); if (switched) await clear();
  const first = !ready, lost = await push(), changed = await pull();
  return { first, lost, changed, switched, has: id => changed.has(real(id)) };
}
