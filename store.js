// タスクとメモの保存（IndexedDB）。同期用に、項目ごとの更新時刻で新しい方を採用する
export const items = new Map();
let idb, listener = () => {}, rev = 0;
const timers = new Map();
export const getRev = () => rev;
export const onChange = f => listener = f;
const req = r => new Promise((a, b) => { r.onsuccess = () => a(r.result); r.onerror = () => b(r.error); });
const os = (n, m) => idb.transaction(n, m).objectStore(n);

export async function openStore() {
  const r = indexedDB.open('micnote', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('items', { keyPath: 'id' }); r.result.createObjectStore('kv'); };
  idb = await req(r);
  await reload();
  navigator.storage?.persist?.().catch(() => {});
}
export async function reload() {
  let ch = false;
  for (const it of await req(os('items').getAll())) { const o = items.get(it.id); if (!o || it.updated > o.updated) { items.set(it.id, it); ch = true; } }
  return ch;
}
const write = it => req(os('items', 'readwrite').put(structuredClone(it)));
export const kvGet = k => req(os('kv').get(k));
export const kvSet = (k, v) => req(os('kv', 'readwrite').put(v, k));
export async function kvClear(prefix) {
  const s = os('kv', 'readwrite');
  for (const k of await req(s.getAllKeys())) if (String(k).startsWith(prefix)) s.delete(k);
}
export const newId = () => crypto.randomUUID();
export const live = kind => [...items.values()].filter(i => i.kind === kind && !i.deleted);

function flushOne(id) {
  clearTimeout(timers.get(id)); timers.delete(id);
  return write(items.get(id)).catch(() => listener('error'));
}
export const flush = () => Promise.all([...timers.keys()].map(flushOne));
export function save(it) {
  it.updated = Math.max(Date.now(), (items.get(it.id)?.updated || 0) + 1);
  items.set(it.id, it); rev++;
  clearTimeout(timers.get(it.id)); timers.set(it.id, setTimeout(() => flushOne(it.id), 250));
  listener('local');
}
export const remove = it => save({ id: it.id, kind: it.kind, deleted: true, updated: it.updated });

const TYPES = ['p', 'h1', 'h2', 'todo', 'ul', 'ol', 'quote', 'hr'];
const str = v => typeof v === 'string' ? v : '';
function clean(o) {
  if (!o || typeof o.id !== 'string' || !o.id || !Number.isFinite(o.updated) || !['task', 'memo'].includes(o.kind)) return null;
  const b = { id: o.id, kind: o.kind, updated: o.updated };
  if (o.deleted) return { ...b, deleted: true };
  Object.assign(b, { title: str(o.title), created: Number(o.created) || o.updated });
  if (o.kind === 'task') return { ...b, status: ['todo', 'doing', 'done'].includes(o.status) ? o.status : 'todo', due: /^\d{4}-\d\d-\d\d$/.test(o.due) ? o.due : '', pri: ['high', 'mid', 'low'].includes(o.pri) ? o.pri : '', tags: Array.isArray(o.tags) ? o.tags.filter(t => typeof t === 'string') : [], note: str(o.note), doneAt: Number(o.doneAt) || 0 };
  return { ...b, icon: str(o.icon) || 'page', pin: !!o.pin, blocks: (Array.isArray(o.blocks) ? o.blocks : []).filter(x => x && TYPES.includes(x.t)).map(x => ({ t: x.t, x: str(x.x), c: !!x.c })) };
}
// 取り込み。変わった id の集合を返す
export async function mergeIn(list) {
  const ch = new Set(), old = Date.now() - 180 * 864e5;
  for (const raw of Array.isArray(list) ? list : []) {
    const it = clean(raw); if (!it || it.deleted && it.updated < old && !items.has(it.id)) continue;
    const cur = items.get(it.id);
    if (!cur || it.updated > cur.updated) { clearTimeout(timers.get(it.id)); timers.delete(it.id); items.set(it.id, it); await write(it); ch.add(it.id); }
  }
  return ch;
}
export const dump = () => [...items.values()].filter(i => !i.deleted || i.updated > Date.now() - 180 * 864e5);
