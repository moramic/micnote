// ファイルの表示。後片付けの関数を返す
import { h, $ } from './ui.js';
import { kind, ext } from './files.js';
export async function show(file, el) {
  const urls = [], ends = [() => urls.forEach(u => URL.revokeObjectURL(u))]; let dead = false; ends.push(() => dead = true);
  const url = () => { const u = URL.createObjectURL(file); urls.push(u); return u; }, k = kind(file), end = () => ends.forEach(f => f());
  const no = m => el.replaceChildren(h('p.muted', null, m));
  (async () => {
    if (k === 'image') {
      const i = h('img.full', { src: url(), alt: file.name, onclick: () => i.classList.toggle('big'), onerror: () => no('この画像形式は表示できません。「ほかのアプリで開く」をお試しください') }); el.append(h('div.pan', null, i));
    } else if (k === 'video' || k === 'audio') el.append(h(k + '.full', { src: url(), controls: true, playsInline: true, onerror: () => no('この形式は再生できません。「ほかのアプリで開く」をお試しください') }));
    else if (k === 'text') {
      const b = await file.slice(0, 1048576).arrayBuffer(); let t;
      try { t = new TextDecoder('utf-8', { fatal: true }).decode(b, { stream: file.size > b.byteLength }); } catch { t = new TextDecoder(new Uint8Array(b)[0] === 0xff ? 'utf-16le' : 'shift_jis').decode(b); }
      el.append(h('pre', null, t), file.size > b.byteLength ? h('p.muted', null, '先頭の1MBだけを表示しています') : '');
    } else if (k === 'pdf') await pdf();
    else if (k === 'office') {
      const box = h('div.office'), m = await import('./office.js');
      if (!await m.render(file, ext(file.name), box, urls)) return no('古い形式（doc・xls・ppt）はMicNoteでは表示できません。「ほかのアプリで開く」をお使いください');
      if (!dead) el.replaceChildren(h('p.muted', null, '簡易表示です。レイアウトや図形、グラフは元のファイルと異なります'), box);
    } else no('この形式はMicNoteでは表示できません。「ほかのアプリで開く」をお使いください');
  })().catch(e => { if (!dead) no(e?.message === 'pw' ? 'パスワードが入力されなかったため、表示できません' : e?.message === 'big' ? 'ファイルが大きすぎるため、簡易表示できません。「ほかのアプリで開く」をお使いください' : 'ファイルを表示できませんでした。壊れているか、対応していない形式の可能性があります'); });
  return end;

  async function pdf() {
    el.append(h('p.muted', null, 'PDFを読み込み中…'));
    const L = await import('./vendor/pdfjs/pdf.min.js'), base = new URL('vendor/pdfjs/', location.href.split(/[?#]/)[0]).href;
    L.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js';
    const task = L.getDocument({ data: await file.arrayBuffer(), cMapUrl: base + 'cmaps/', cMapPacked: true, standardFontDataUrl: base + 'standard_fonts/', isEvalSupported: false });
    ends.push(() => task.destroy()); let nopw = false;
    task.onPassword = async (cb, why) => { const p = await password(why === 2); if (p) cb(p); else { nopw = true; task.destroy(); no('パスワードが入力されなかったため、表示できません'); } };
    let doc; try { doc = await task.promise; } catch (e) { if (nopw) throw new Error('pw'); throw e; }
    if (dead) return;
    const v = (await doc.getPage(1)).getViewport({ scale: 1 }), box = h('div.pages'), st = new Map(); let zoom = 1;
    const width = () => Math.min(el.clientWidth, 900) * zoom, dpr = Math.min(devicePixelRatio || 1, 2);
    const draw = async d => {
      const s = st.get(d); if (s.on) return; s.on = true; const z = zoom;
      const pg = await doc.getPage(s.n), w = width(), vp0 = pg.getViewport({ scale: 1 }); if (dead || !s.on || z !== zoom) return;
      const k = Math.min(dpr, Math.sqrt(12e6 / (w * w * vp0.height / vp0.width))), vp = pg.getViewport({ scale: w / vp0.width * k }), c = h('canvas', { width: Math.ceil(vp.width), height: Math.ceil(vp.height) });
      d.style.aspectRatio = vp0.width + '/' + vp0.height; s.job = pg.render({ canvasContext: c.getContext('2d'), viewport: vp });
      try { await s.job.promise; if (s.on && z === zoom) d.replaceChildren(c); } catch { /* 中断 */ }
    };
    const drop = d => { const s = st.get(d); if (!s.on) return; s.on = false; s.job?.cancel(); const c = d.firstChild; if (c?.width) c.width = 0; d.replaceChildren(); };
    const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? draw(e.target) : drop(e.target)), { root: $('#page'), rootMargin: '800px' });
    ends.push(() => io.disconnect());
    for (let n = 1; n <= doc.numPages; n++) { const d = h('div.pg', { role: 'img', 'aria-label': `${n}ページ` }); d.style.aspectRatio = v.width + '/' + v.height; st.set(d, { n }); box.append(d); }
    const set = z => { zoom = Math.max(1, Math.min(4, z)); for (const d of st.keys()) { drop(d); d.style.width = zoom * 100 + '%'; } pct.textContent = Math.round(zoom * 100) + '%'; io.disconnect(); for (const d of st.keys()) io.observe(d); };
    const pct = h('span', null, '100%');
    el.replaceChildren(h('div.zoom', null, h('span', null, `全${doc.numPages}ページ`), h('span.sp'), h('button.ib', { 'aria-label': '縮小', onclick: () => set(zoom - .5) }, '−'), pct, h('button.ib', { 'aria-label': '拡大', onclick: () => set(zoom + .5) }, '＋')), h('div.pan', null, box)); set(1);
  }
}
function password(wrong) {
  return new Promise(res => {
    const d = $('#dlg'), i = h('input', { type: 'password', id: 'pdfpw', 'aria-label': 'パスワード', autocomplete: 'off' }); let v = '';
    const ok = () => { v = i.value; d.close(); }; i.addEventListener('keydown', e => e.key === 'Enter' && ok());
    d.replaceChildren(h('p', null, wrong ? 'パスワードが違います。もう一度入力してください' : 'このPDFにはパスワードがかかっています'), h('div.srch', null, i), h('div.row', null, h('button.btn', { onclick: () => d.close() }, 'キャンセル'), h('button.btn.pri', { onclick: ok }, '開く')));
    d.onclose = () => res(v); d.showModal(); i.focus();
  });
}
