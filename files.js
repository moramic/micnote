// 端末のファイル：選んだファイルの控えを、この端末の中だけに保存する（同期も送信もしない）
let db; export let list = [];
const req = r => new Promise((a, b) => { r.onsuccess = () => a(r.result); r.onerror = () => b(r.error); });
const done = t => new Promise((a, b) => { t.oncomplete = () => a(); t.onabort = t.onerror = () => b(t.error); });
export async function open() {
  const r = indexedDB.open('micnote-files', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('meta', { keyPath: 'id' }); r.result.createObjectStore('blob'); };
  db = await req(r); list = await req(db.transaction('meta').objectStore('meta').getAll());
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
export async function add(f) {
  const { quota, usage } = await navigator.storage?.estimate?.().catch(() => ({})) || {};
  if (quota && f.size > quota - usage) throw new Error(`空き容量が足りないため「${f.name}」を残せません`);
  const m = { id: crypto.randomUUID(), name: f.name, type: f.type, size: f.size, added: Date.now(), opened: Date.now() };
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
export async function remove(m) { const t = db.transaction(['meta', 'blob'], 'readwrite'), d = done(t); t.objectStore('meta').delete(m.id); t.objectStore('blob').delete(m.id); await d; list = list.filter(x => x !== m); }
// 「共有」から届いたファイル。sw.js が一時的に置いたものを取り出す
export async function inbox() {
  if (!('caches' in window)) return [];
  const c = await caches.open('micnote-inbox'), out = [];
  for (const k of await c.keys()) { const r = await c.match(k); out.push(new File([await r.blob()], decodeURIComponent(r.headers.get('x-name') || 'file'), { type: r.headers.get('content-type') || '' })); await c.delete(k); }
  return out;
}
