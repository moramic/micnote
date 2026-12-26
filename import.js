// まとめて取り込むテキストの読み取り。書き方は README の「まとめて取り込む」を参照
const BLOCK = [[/^#\s+/, 'h1'], [/^##\s+/, 'h2'], [/^[-*・]\s*\[[ 　]?\]\s*/, 'todo'], [/^[-*・]\s*\[[xX]\]\s*/, 'todo', true], [/^[-*]\s+|^・\s*/, 'ul'], [/^\d+[.．]\s+/, 'ol'], [/^[>＞]\s*/, 'quote']];
const isDate = s => { const [y, m, d] = s.split('-').map(Number), x = new Date(y, m - 1, d); return x.getFullYear() === y && x.getMonth() === m - 1 && x.getDate() === d; };
function block(s) {
  if (/^-{3,}$/.test(s)) return { t: 'hr', x: '', c: false };
  for (const [r, t, c] of BLOCK) if (r.test(s)) return { t, x: s.replace(r, ''), c: !!c };
  return { t: 'p', x: s, c: false };
}
// { tasks: [{ title, note, due, done }], memos: [{ title, blocks }], skipped: [読み取れなかった行] }
export function parseBulk(text) {
  const tasks = [], memos = [], skipped = []; let mode = '', task = null;
  for (const raw of text.replace(/^\uFEFF/, '').split(/\r\n?|\n/)) {
    const s = raw.trim(); let m;
    if (/^#\s*タスク$/.test(s)) { mode = 'task'; task = null; continue; }
    if (m = /^#\s*メモ(?:\s*[:：]\s*(.*))?$/.exec(s)) { mode = 'memo'; memos.push({ title: m[1] || '', blocks: [] }); continue; }
    if (!s) continue;
    if (mode === 'memo') { memos.at(-1).blocks.push(block(s)); continue; }
    if (mode === 'task') {
      // 字下げした行は、直前のタスクの詳細
      if (task && /^[\s　]/.test(raw)) { task.note += (task.note ? '\n' : '') + s; continue; }
      if (m = /^(?:[-*]\s+|・\s*)(?:\[([ 　xX]?)\]\s*)?(.+)$/.exec(s)) {
        const d = /\s*[@＠](\d{4}-\d\d-\d\d)$/.exec(m[2]), due = d && isDate(d[1]) ? d[1] : '';
        const title = due ? m[2].slice(0, d.index) : m[2];
        if (title) { tasks.push(task = { title, note: '', due, done: /x/i.test(m[1] || '') }); continue; }
      }
    }
    skipped.push(s);
  }
  return { tasks, memos: memos.filter(m => m.title || m.blocks.length), skipped };
}
