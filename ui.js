// DOM の小道具・アイコン・日付。文字列は必ず textContent 経由で入れる（innerHTML は下の固定アイコンだけ）
export const $ = s => document.querySelector(s);
export function h(tag, props, ...kids) {
  const [t, ...cls] = tag.split('.');
  const e = document.createElement(t || 'div');
  if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'data') Object.assign(e.dataset, v);
    else if (k === 'bg') e.style.setProperty('--c', v);
    else if (k in e && k !== 'list') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter(k => k != null && k !== false));
  return e;
}
const P = {
  home: '<path d="M3.5 11 12 4l8.5 7M6 9.5V20h12V9.5M10 20v-5.5h4V20"/>',
  task: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12.3 2.8 2.7L16 9"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  memo: '<path d="M6 3.5h8l4.5 4.5v12.5H6zM14 3.5V8h4.500M9 12.500h6.500M9 16h4.500"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="m9 5 7 7-7 7"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  trash: '<path d="M4.500 7h15M9 7V4.500h6V7M6.500 7l1 13h9l1-13M10.500 11v5.500M13.500 11v5.500"/>',
  pin: '<path d="M9 4h6l-.7 6 3.200 3.500h-11L9.700 10zM12 13.500V20"/>', search: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>',
  clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>', status: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500a4.500 4.500 0 0 1 0 9z" fill="currentColor"/>',
  flag: '<path d="M6 21V4h12l-2.500 4L18 12H6"/>', tag: '<path d="M4 4h8l8 8-8 8-8-8z"/><circle cx="8.500" cy="8.500" r="1"/>',
  place: '<path d="M12 21s-6.500-6-6.500-11a6.500 6.500 0 0 1 13 0c0 5-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.300"/>', text: '<path d="M4 6h16M4 12h16M4 18h9"/>',
  sync: '<path d="M19.500 9A8 8 0 0 0 5 8M4.500 4v4.500H9M4.500 15A8 8 0 0 0 19 16M19.500 20v-4.500H15"/>', check: '<path d="m5 12.500 4.500 4.500L19 7"/>', link: '<path d="M13 5h6v6M19 5l-9 9M10 6H5v13h13v-5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  folder: '<path d="M3.500 6.500a2 2 0 0 1 2-2h4l2 2.500h7a2 2 0 0 1 2 2v8.500a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>', pdf: '<path d="M6 3.500h8l4.500 4.500v12.500H6zM14 3.500V8h4.500M9 17v-5h1.500a1.500 1.500 0 0 1 0 3H9M14 17v-5h2"/>',
  image: '<rect x="3.500" y="4.500" width="17" height="15" rx="2.500"/><circle cx="8.500" cy="9.500" r="1.500"/><path d="m4 17 5-4.500 3.500 3 3-3 5 4.500"/>', sheet: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 9.500h16M4 14.500h16M10 9.500V20"/>', film: '<rect x="3.500" y="5" width="17" height="14" rx="2.500"/><path d="m10 9 5 3-5 3z"/>',
  more: '<circle cx="5.500" cy="12" r="1.200"/><circle cx="12" cy="12" r="1.200"/><circle cx="18.500" cy="12" r="1.200"/>', move: '<path d="M3.500 17.500v-11a2 2 0 0 1 2-2h4l2 2.500h7a2 2 0 0 1 2 2v8.500a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2zM9 13h6.500M13 10.500l2.500 2.500-2.500 2.500"/>', pen: '<path d="M4.500 19.500 6 15 16.500 4.500l3 3L9 18z"/>',
  // メモ用アイコン（白黒の線画）
  page: '<path d="M6 3.500h8l4.500 4.500v12.500H6zM14 3.500V8h4.500M9 12.500h6.500M9 16h4.500"/>',
  bulb: '<path d="M9 17.500c0-2.500-3-4-3-7.500a6 6 0 0 1 12 0c0 3.500-3 5-3 7.500zM9.500 20.500h5M12 17v-5"/>', book: '<path d="M12 6.500C9.500 4.500 6 4.500 3.500 5.500v13c2.500-1 6-1 8.500 1 2.500-2 6-2 8.500-1v-13c-2.500-1-6-1-8.500 1zM12 6.500v13"/>',
  star: '<path d="m12 3.500 2.600 5.500 6 .8-4.400 4.200 1.100 6-5.300-2.900L6.700 20l1.100-6L3.400 9.800l6-.8z"/>', heart: '<path d="M12 20S4 15 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15 12 20 12 20z"/>',
  cup: '<path d="M5 9h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10.500h1.500a2.500 2.500 0 0 1 0 5H16M8.500 3.500v2.500M12.500 3.500v2.500"/>', cart: '<path d="M3 4.500h2.500l2 11h10.500l2-8H6.300"/><circle cx="9" cy="19" r="1.300"/><circle cx="16.500" cy="19" r="1.300"/>',
  bag: '<rect x="3.500" y="8" width="17" height="11.500" rx="2"/><path d="M9 8V5h6v3M3.500 13h17"/>', plane: '<path d="M20.500 3.500 3.500 10.500l6 3 3 6.500zM9.500 13.500l11-10"/>', music: '<path d="M9 17.500V5.500l10-2v12"/><circle cx="6.500" cy="17.500" r="2.500"/><circle cx="16.500" cy="15.500" r="2.500"/>',
  leaf: '<path d="M5 19C4 10 9 5 20 4c0 10-4 15-12 13M5 19.500c2-4 5-7 9-9"/>', smile: '<circle cx="12" cy="12" r="8.500"/><path d="M8.500 14c1.500 2.500 5.500 2.500 7 0M9 9.500v.5M15 9.500v.5"/>',
};
export const MEMO_ICONS = ['page', 'bulb', 'book', 'star', 'heart', 'cup', 'cart', 'bag', 'plane', 'music', 'leaf', 'smile'];
export function ic(n, cls = '') {
  const s = document.createElement('span');
  s.className = 'ic ' + cls; s.setAttribute('aria-hidden', 'true');
  s.innerHTML = `<svg viewBox="0 0 24 24">${P[Object.hasOwn(P, n) ? n : 'page']}</svg>`;
  return s;
}
// 空の画面に置く挿絵
export function doodle() {
  const s = h('div.doodle');
  s.innerHTML = '<svg viewBox="0 0 220 130" aria-hidden="true"><path d="M20 112q90 6 180 0"/><path class="w" d="m72 30 62-9 14 11v66l-62 10-14-12z"/><path class="k" d="m134 21 14 11v66l-14-10z"/><path class="w" d="m72 30 62-9v67l-62 10z"/><path d="M84 45l36-5M84 58l27-4M84 71l34-5"/><path class="w" d="m157 97 24-52q6-4 10 3l-24 52-11 7z"/><path d="m178 52 10 5"/><path class="w" d="M34 84h25v18q-1 9-12 9t-13-9zM34 89q-11-1-10 7t11 6"/><path d="M42 76q-4-6 1-11M51 76q-4-6 1-11"/></svg>';
  return s;
}
export const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const hm = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addD = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
export const today = () => ymd(new Date());
export const WD = '日月火水木金土';
export function dayLabel(s) {
  const t = today();
  if (s === t) return '今日'; if (s === addD(t, 1)) return '明日'; if (s === addD(t, -1)) return '昨日';
  const d = parse(s), y = d.getFullYear() !== new Date().getFullYear() ? d.getFullYear() + '年' : '';
  return `${y}${d.getMonth() + 1}月${d.getDate()}日(${WD[d.getDay()]})`;
}
let tt;
export function toast(msg, act, fn) {
  const t = $('#toast'); clearTimeout(tt);
  t.replaceChildren(h('span', null, msg), act ? h('button', { onclick() { t.hidden = true; fn(); } }, act) : '');
  t.hidden = false; tt = setTimeout(() => t.hidden = true, act ? 6000 : 3500);
}
export function ask(msg, yes, danger) {
  return new Promise(res => {
    const d = $('#dlg'); let ok = false;
    d.replaceChildren(h('p', null, msg), h('div.row', null, h('button.btn', { onclick: () => d.close() }, 'キャンセル'),
      h('button.btn' + (danger ? '.red' : '.pri'), { onclick() { ok = true; d.close(); } }, yes)));
    d.onclose = () => res(ok); d.showModal();
  });
}
// 縦に並んだ選択肢。選ばれた値を返す（閉じたら undefined）
export function choose(msg, opts) {
  return new Promise(res => {
    const d = $('#dlg'); let v;
    d.replaceChildren(msg ? h('p.mt', null, msg) : '', h('div.list', null, opts.map(([label, val, icon, o = {}]) => h('button.menu' + (o.red ? '.red' : ''), { disabled: o.off, bg: o.lv != null ? o.lv * 18 + 'px' : null, onclick() { v = val; d.close(); } }, icon ? ic(icon) : null, h('span', null, label)))));
    d.onclose = () => res(v); d.showModal();
  });
}
// 名前の入力。空やキャンセルなら ''
export function askName(msg, value, yes) {
  return new Promise(res => {
    const d = $('#dlg'), i = h('input', { type: 'text', id: 'nm', value, maxLength: 100, 'aria-label': msg, autocomplete: 'off' }); let v = '';
    const ok = () => { v = i.value.trim(); if (v) d.close(); };
    i.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ok(); } });
    d.replaceChildren(h('p', null, msg), h('div.srch', null, i), h('div.row', null, h('button.btn', { onclick: () => d.close() }, 'キャンセル'), h('button.btn.pri', { onclick: ok }, yes)));
    d.onclose = () => res(v); d.showModal(); i.focus(); i.select();
  });
}
