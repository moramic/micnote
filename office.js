// Word / Excel / PowerPoint（docx・xlsx・pptx）の簡易表示。文字・表・画像だけを取り出し、必ず textContent で組み立てる
import { h } from './ui.js';
const LIMIT = 60 * 1048576;
async function unzip(file) {
  const u = new Uint8Array(await file.arrayBuffer()), v = new DataView(u.buffer);
  let e = u.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('zip');
  const map = new Map(), dec = new TextDecoder(); let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i--;) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const n = v.getUint16(p + 28, true), name = dec.decode(u.subarray(p + 46, p + 46 + n));
    map.set(name, { m: v.getUint16(p + 10, true), c: v.getUint32(p + 20, true), o: v.getUint32(p + 42, true) });
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  let total = 0;
  const bytes = async name => {
    const f = map.get(name); if (!f) return null;
    const s = f.o + 30 + v.getUint16(f.o + 26, true) + v.getUint16(f.o + 28, true), raw = u.subarray(s, s + f.c);
    if (f.m === 0) return raw;
    const rd = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = [];
    for (;;) { const { done, value } = await rd.read(); if (done) break; if ((total += value.length) > LIMIT) { rd.cancel(); throw new Error('big'); } parts.push(value); }
    return new Uint8Array(await new Blob(parts).arrayBuffer());
  };
  const xml = async name => { const b = await bytes(name); if (!b) return null; const d = new DOMParser().parseFromString(new TextDecoder().decode(b), 'application/xml'); return d.querySelector('parsererror') ? null : d; };
  const rels = async name => { const i = name.lastIndexOf('/'), dir = name.slice(0, i + 1), d = await xml(`${dir}_rels/${name.slice(i + 1)}.rels`), m = {}; for (const r of d ? tags(d, 'Relationship') : []) if (r.getAttribute('TargetMode') !== 'External') m[r.getAttribute('Id')] = new URL(r.getAttribute('Target'), 'http://x/' + dir).pathname.slice(1); return m; };
  return { names: [...map.keys()], bytes, xml, rels };
}
const tags = (n, t) => [...n.getElementsByTagNameNS('*', t)];
const kid = (n, t) => n && [...n.children].find(c => c.localName === t);
const at = (n, k) => n && [...n.attributes].find(a => a.localName === k)?.value;
const RID = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const IMG = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp' };
async function image(z, path, urls) {
  const t = IMG[path?.split('.').pop().toLowerCase()], b = t && await z.bytes(path); if (!b) return null;
  const u = URL.createObjectURL(new Blob([b], { type: t })); urls.push(u); return h('img', { src: u, alt: '' });
}
const table = rows => h('div.tbl', null, h('table', null, rows));

async function docx(z, el, urls) {
  const d = await z.xml('word/document.xml'), rel = await z.rels('word/document.xml'), st = await z.xml('word/styles.xml'), names = {};
  for (const s of st ? tags(st, 'style') : []) names[at(s, 'styleId')] = at(kid(s, 'name'), 'val') || '';
  async function para(p) {
    const pr = kid(p, 'pPr'), id = at(kid(pr, 'pStyle'), 'val'), lv = /^(?:heading|見出し)\s*(\d)/i.exec(names[id] || id || '')?.[1], title = /^title$/i.test(names[id] || '');
    const e = h(title || lv === '1' ? 'h2' : lv ? 'h3' : 'p'); if (!title && !lv && (kid(pr, 'numPr') || /list/i.test(names[id] || ''))) e.className = 'li';
    for (const r of tags(p, 'r')) {
      if (r.closest && r.parentElement.closest('p') && tags(p, 'txbxContent').some(b => b.contains(r))) continue;
      let s = '';
      for (const c of r.children) { if (c.localName === 't') s += c.textContent; else if (c.localName === 'tab') s += '\t'; else if (c.localName === 'br' || c.localName === 'cr') s += '\n'; }
      if (s) { const b = kid(kid(r, 'rPr'), 'b'); e.append(b && !['0', 'false'].includes(at(b, 'val')) && !lv && !title ? h('b', null, s) : s); }
      for (const b of tags(r, 'blip')) { const i = await image(z, rel[b.getAttributeNS(RID, 'embed')], urls); if (i) e.append(i); }
    }
    return e;
  }
  async function body(n) {
    const out = [];
    for (const c of n.children) {
      if (c.localName === 'p') out.push(await para(c));
      else if (c.localName === 'tbl') { const rows = []; for (const r of [...c.children].filter(x => x.localName === 'tr')) { const tr = h('tr'); for (const k of [...r.children].filter(x => x.localName === 'tc')) tr.append(h('td', { colSpan: +at(kid(kid(k, 'tcPr'), 'gridSpan'), 'val') || 1 }, await body(k))); rows.push(tr); } out.push(table(rows)); }
      else if (c.localName === 'sdt') { const k = kid(c, 'sdtContent'); if (k) out.push(...await body(k)); }
    }
    return out;
  }
  el.append(...await body(tags(d, 'body')[0]));
}

const DATE = new Set([14, 15, 16, 17, 22, 27, 28, 29, 30, 31, 34, 35, 36, 50, 51, 52, 53, 54, 55, 56, 57, 58]), TIME = new Set([18, 19, 20, 21, 32, 33, 45, 46, 47]);
async function xlsx(z, el) {
  const wb = await z.xml('xl/workbook.xml'), rel = await z.rels('xl/workbook.xml'), ss = await z.xml('xl/sharedStrings.xml'), st = await z.xml('xl/styles.xml');
  const text = n => tags(n, 't').filter(t => t.parentElement.localName !== 'rPh').map(t => t.textContent).join('');
  const str = ss ? tags(ss, 'si').map(text) : [], cf = {}, fmt = [], d1904 = ['1', 'true'].includes(at(tags(wb, 'workbookPr')[0], 'date1904'));
  if (st) {
    for (const f of tags(st, 'numFmt')) cf[at(f, 'numFmtId')] = at(f, 'formatCode') || '';
    for (const x of kid(st.documentElement, 'cellXfs')?.children || []) {
      const id = +at(x, 'numFmtId') || 0, c = (cf[id] || '').split(';')[0].replace(/"[^"]*"|\\.|\[(?![hms]+\])[^\]]*\]/gi, ''), dt = /[yd]|m(?!.*[hs0#])/i.test(c) && !/[0#]/.test(c), tm = /[hs]/i.test(c);
      fmt.push({ d: DATE.has(id) || dt, t: TIME.has(id) || id === 22 || tm, p: id === 9 || id === 10 || /%/.test(c), n: id === 3 || id === 4 || id >= 37 && id <= 40 || /#,##0/.test(c), dec: /\.(0+)/.exec(c)?.[1].length ?? ([2, 4, 10, 39, 40].includes(id) ? 2 : [1, 3, 9, 37, 38].includes(id) || /[0#]/.test(c) ? 0 : null) });
    }
  }
  const val = c => {
    const t = at(c, 't'), v = kid(c, 'v')?.textContent ?? '';
    if (t === 's') return str[+v] ?? ''; if (t === 'inlineStr') return text(c); if (t === 'b') return v === '1' ? 'TRUE' : 'FALSE'; if (t === 'str' || t === 'e' || t === 'd') return v;
    if (v === '' || !Number.isFinite(+v)) return v;
    const n = +v, f = fmt[+at(c, 's') || 0] || {};
    if (f.d || f.t) { const x = new Date(Math.round((n + (d1904 ? 1462 : 0) - 25569) * 86400) * 1000); if (isNaN(x)) return v; const s = x.toISOString(); return [f.d && s.slice(0, 10).replace(/-/g, '/'), f.t && s.slice(11, 16)].filter(Boolean).join(' '); }
    if (f.p) return (n * 100).toFixed(f.dec ?? 0) + '%';
    return n.toLocaleString('ja-JP', { useGrouping: !!f.n, ...(f.dec != null ? { minimumFractionDigits: f.dec, maximumFractionDigits: f.dec } : { maximumFractionDigits: 10 }) });
  };
  const box = h('div'), sheets = tags(wb, 'sheet').filter(s => !/hidden/i.test(at(s, 'state') || ''));
  const show = async (s, btn) => {
    for (const b of bar.children) b.setAttribute('aria-pressed', String(b === btn));
    const x = await z.xml(rel[s.getAttributeNS(RID, 'id')] || ''); if (!x) return box.replaceChildren(h('p.muted', null, 'このシートは表示できません'));
    const all = tags(x, 'row'), rows = []; let last = 0;
    for (const r of all.slice(0, 1000)) {
      const no = +at(r, 'r') || last + 1; for (let g = last + 1; g < no && g - last < 4; g++) rows.push(h('tr', null, h('th', null, g)));
      last = no; const tr = h('tr', null, h('th', null, no)); let col = 0;
      for (const c of r.children) { const a = /^[A-Z]+/.exec(at(c, 'r') || '')?.[0], i = a ? [...a].reduce((q, l) => q * 26 + l.charCodeAt(0) - 64, 0) : col + 1; if (i > 100) break; while (++col < i) tr.append(h('td')); const t = val(c); tr.append(h('td' + (/^-?[\d,.]+%?$/.test(t) && at(c, 't') !== 's' ? '.num' : ''), null, t)); }
      rows.push(tr);
    }
    box.replaceChildren(rows.length ? table(rows) : h('p.muted', null, 'このシートは空です'), all.length > 1000 ? h('p.muted', null, '先頭の1000行だけを表示しています') : '');
  };
  const bar = h('div.chips', null, sheets.map(s => h('button', { onclick: e => show(s, e.currentTarget) }, at(s, 'name'))));
  el.append(bar, box); if (sheets[0]) await show(sheets[0], bar.firstChild);
}

async function pptx(z, el, urls) {
  const p = await z.xml('ppt/presentation.xml'), rel = await z.rels('ppt/presentation.xml'); let n = 0;
  for (const s of tags(p, 'sldId')) {
    const path = rel[s.getAttributeNS(RID, 'id')], d = await z.xml(path || ''); if (!d) continue;
    const r = await z.rels(path), card = h('div.slide', null, h('small', null, ++n));
    for (const o of tags(d, 'spTree')[0]?.children || []) await shape(o, card, r);
    el.append(card);
  }
  async function shape(o, card, r) {
    if (o.localName === 'grpSp') { for (const c of o.children) await shape(c, card, r); return; }
    if (tags(o, 'tbl')[0]) { card.append(table(tags(o, 'tr').map(t => h('tr', null, tags(t, 'tc').map(c => h('td', null, tags(c, 'p').map(ptext).join('\n'))))))); return; }
    const title = /title/i.test(at(tags(o, 'ph')[0], 'type') || '');
    if (o.localName === 'sp') for (const x of tags(o, 'p')) { const t = ptext(x); if (t.trim()) card.append(h(title ? 'h3' : 'p', null, t)); }
    if (o.localName === 'pic') { const i = await image(z, r[tags(o, 'blip')[0]?.getAttributeNS(RID, 'embed')], urls); if (i) card.append(i); }
  }
  function ptext(x) { return [...x.children].map(c => c.localName === 'r' || c.localName === 'fld' ? kid(c, 't')?.textContent || '' : c.localName === 'br' ? '\n' : '').join(''); }
}
export async function render(file, ext, el, urls) {
  const f = { docx, xlsx, xlsm: xlsx, pptx }[ext]; if (!f) return false;
  const z = await unzip(file); await f(z, el, urls); return true;
}
