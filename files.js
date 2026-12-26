// 端末のファイル：選んだファイルの控えを、この端末の中だけに保存する（同期も送信もしない）
// list = ファイル（dir が入っているフォルダ、'' は一番上）/ dirs = フォルダ（parent が親）
let db; export let list = [], dirs = [];
const req = r => new Promise((a, b) => { r.onsuccess = () => a(r.result); r.onerror = () => b(r.error); });
const done = t => new Promise((a, b) => { t.oncomplete = () => a(); t.onabort = t.onerror = () => b(t.error); });
export async function open() {
  const r = indexedDB.open('micnote-files', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('meta', { keyPath: 'id' }); r.result.createObjectStore('blob'); };
  db = await req(r); const all = await req(db.transaction('meta').objectStore('meta').getAll());
  dirs = all.filter(m => m.folder); list = all.filter(m => !m.folder);
  const ids = new Set(dirs.map(d => d.id)); for (const m of list) if (!ids.has(m.dir)) m.dir = ''; for (const d of dirs) if (!ids.has(d.parent)) d.parent = '';
}
const KIND = { pdf: 'pdf', image: 'png jpg jpeg gif webp bmp svg avif ico heic heif', video: 'mp4 m4v webm mov 3gp mkv', audio: 'mp3 m4a aac wav ogg oga opus flac amr', office: 'docx xlsx xlsm pptx doc xls ppt', text: 'txt md csv tsv json xml html htm log css js ts py yaml yml ini srt vtt' };
const EXT = Object.fromEntries(Object.entries(KIND).flatMap(([k, v]) => v.split(' ').map(e => [e, k])));
export const ext = n => /\.([^.]+)$/.exec(n)?.[1].toLowerCase() || '';
export function kind(f) {
  const t = f.type || '';
  return EXT[ext(f.name)] || (t === 'application/pdf' ? 'pdf' : /^(image|video|audio|text)\//.exec(t)?.[1]) || 'other';
}
export const KINDS = { pdf: ['PDF', 'pdf'], image: ['画像', 'image'], office: ['Office', 'sheet'], video: ['動画', 'film'], audio: ['音声', 'music'], text: ['テキスト', 'text'], other: ['その他', 'page'] };
export const size = n => n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : n < 1073741824 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1073741824).toFixed(1) + ' GB';
export async function add(f, dir = '') {
  const { quota, usage } = await navigator.storage?.estimate?.().catch(() => ({})) || {};
  if (quota && f.size > quota - usage) throw new Error(`空き容量が足りないため「${f.name}」を残せません`);
  const m = { id: crypto.randomUUID(), name: f.name, type: f.type, size: f.size, dir, added: Date.now(), opened: Date.now() };
  try { const t = db.transaction(['meta', 'blob'], 'readwrite'), d = done(t); t.objectStore('blob').put(f, m.id); t.objectStore('meta').put(m); await d; }
  catch (e) { throw new Error(e?.name === 'QuotaExceededError' ? `空き容量が足りないため「${f.name}」を残せません` : `「${f.name}」を読み込めませんでした`); }
  list.push(m); navigator.storage?.persist?.().catch(() => {}); return m;
}
export async function get(m) {
  const b = await req(db.transaction('blob').objectStore('blob').get(m.id));
  if (!b) throw new Error('ファイルが見つかりません');
  m.opened = Date.now(); db.transaction('meta', 'readwrite').objectStore('meta').put(m);
  return new File([b], m.name, { type: m.type || b.type });
}
const byName = (a, b) => a.name.localeCompare(b.name, 'ja', { numeric: true });
export const dir = id => dirs.find(d => d.id === id);
export const subs = id => dirs.filter(d => d.parent === id).sort(byName);
export const path = id => { const out = []; for (let d = dir(id); d && !out.includes(d); d = dir(d.parent)) out.unshift(d); return out; };
export const under = id => id ? [id, ...subs(id).flatMap(d => under(d.id))] : ['', ...dirs.map(d => d.id)];
export const inside = id => { const s = new Set(under(id)); return list.filter(f => s.has(f.dir)); };
const where = m => m.folder ? 'parent' : 'dir';
const taken = (name, parent, but) => dirs.some(d => d.parent === parent && d.name === name && d !== but);
const DUP = n => new Error(`「${n}」という名前のフォルダがすでにあります`);
// まとめて1回で書き込む（途中で失敗したら全部取り消し）。[項目, 変更] の並びと、消す項目
async function apply(edits, del = []) {
  const t = db.transaction(['meta', 'blob'], 'readwrite'), d = done(t), s = t.objectStore('meta');
  for (const [m, p] of edits) s.put({ ...m, ...p });
  for (const m of del) { s.delete(m.id); if (!m.folder) t.objectStore('blob').delete(m.id); }
  await d; for (const [m, p] of edits) Object.assign(m, p);
  list = list.filter(m => !del.includes(m)); dirs = dirs.filter(m => !del.includes(m));
}
export async function mkdir(name, parent) {
  if (taken(name, parent)) throw DUP(name);
  const m = { id: crypto.randomUUID(), folder: true, name, parent, added: Date.now() }; await apply([[m, {}]]); dirs.push(m); return m;
}
export async function rename(m, name) { if (m.folder && taken(name, m.parent, m)) throw DUP(name); await apply([[m, { name }]]); }
export async function move(ms, to) {
  for (const m of ms) if (m.folder) { if (under(m.id).includes(to)) throw new Error('フォルダを、自分自身の中には移動できません'); if (taken(m.name, to, m)) throw DUP(m.name); }
  await apply(ms.map(m => [m, { [where(m)]: to }]));
}
// deep = フォルダの中身も消す。そうでなければ中身を1つ上に出す
export async function remove(ms, deep) {
  const del = new Set(ms), edits = [];
  for (const m of ms) if (m.folder) {
    if (deep) { const ids = under(m.id); for (const x of dirs) if (ids.includes(x.id)) del.add(x); for (const x of list) if (ids.includes(x.dir)) del.add(x); }
    else for (const x of [...subs(m.id), ...list.filter(f => f.dir === m.id)]) if (!del.has(x)) {
      let name = x.name; if (x.folder) for (let n = 2; dirs.some(d => d !== x && !del.has(d) && d.parent === m.parent && d.name === name) || edits.some(([, p]) => p.name === name); n++) name = `${x.name} (${n})`;
      edits.push([x, { [where(x)]: m.parent, name }]);
    }
  }
  await apply(edits, [...del]);
}
// 「共有」から届いたファイル。sw.js が一時的に置いたものを取り出す
export async function inbox() {
  if (!('caches' in window)) return [];
  const c = await caches.open('micnote-inbox'), out = [];
  for (const k of await c.keys()) { const r = await c.match(k); out.push(new File([await r.blob()], decodeURIComponent(r.headers.get('x-name') || 'file'), { type: r.headers.get('content-type') || '' })); await c.delete(k); }
  return out;
}
