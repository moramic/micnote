// node src/build.js : 壁紙・アイコン・ウィジェット枠・完成イメージを書き出す
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), I = require('./icons.js'), T = require('./widget-layout.js');
const Y = '#E6FF2A', K = '#0E0E10', W = '#F6F6F0', O = '#FF5A1F', C = '#38C6F4', G = '#22C55E', P = '#FF3D7F';
const b64 = f => fs.readFileSync(f).toString('base64');
const label = process.env.LABEL_FONT; // 完成イメージのアプリ名用（任意）
const css = `@font-face{font-family:Z;src:url(data:font/ttf;base64,${b64(R + '/widget/DelaGothicOne-subset.ttf')})}
${label ? `@font-face{font-family:L;src:url(data:font/ttf;base64,${b64(label)})}` : ''}
*{margin:0}body{background:transparent;overflow:hidden}svg{display:block}text{font-family:Z,L,sans-serif}.l{font-family:L,sans-serif}`;
let id = 0;
const defs = `<defs>
<linearGradient id="body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b4b52"/><stop offset=".12" stop-color="#313137"/><stop offset="1" stop-color="#19191c"/></linearGradient>
<linearGradient id="gloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<radialGradient id="vig" cx=".5" cy=".48" r=".72"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".62"/></radialGradient>
<linearGradient id="knob" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#77777f"/><stop offset="1" stop-color="#202024"/></linearGradient>
<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".75"/></linearGradient>
<pattern id="scan" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="2.4" fill="#000" opacity=".17"/></pattern>
<pattern id="chk" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M0 0h25v25H0zM25 25h25v25H25z" fill="${K}"/></pattern>
<pattern id="type" width="620" height="116" patternUnits="userSpaceOnUse" patternTransform="rotate(-12)"><g fill="#fff" opacity=".022" font-size="50"><text x="0" y="46">BE KIND REWIND</text><text x="-310" y="104">BE KIND REWIND</text><text x="310" y="104">BE KIND REWIND</text></g></pattern>
<filter id="noise" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".22 .34" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 .8  0 0 0 0 .84  0 0 0 0 .86  2.6 2.6 0 0 -2.1"/></filter>
<filter id="glow" x="-.4" y="-.4" width="1.8" height="1.8"><feGaussianBlur stdDeviation="34"/></filter></defs>`;
const dots = (x0, y0, w, h, step, max, col) => { let o = ''; for (let j = 0, y = y0; y <= y0 + h; y += step / 2, j++) for (let x = x0 + (j % 2) * step / 2; x <= x0 + w; x += step) { const r = max * (y - y0) / h; if (r > .7) o += `<circle cx="${x}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}"/>`; } return `<g fill="${col}">${o}</g>`; };
const pill = (x, y, w, h, bg, fg, t) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${bg}"/><text x="${x + w / 2}" y="${y + h * .7}" font-size="${h * .56}" fill="${fg}" text-anchor="middle">${t}</text>`;
// 画面に映る絵（400x300）。すべてオリジナル
const SCR = {
  face: `<rect width="400" height="300" fill="${Y}"/>${dots(0, 170, 400, 130, 22, 8, '#b7d400')}
    <rect x="92" y="72" width="52" height="104" rx="26" fill="${K}"/><rect x="256" y="72" width="52" height="104" rx="26" fill="${K}"/><circle cx="110" cy="100" r="10" fill="#fff"/><circle cx="274" cy="100" r="10" fill="#fff"/>
    <path d="M160 184q20 30 40 0q20 30 40 0" fill="none" stroke="${K}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/><rect x="42" y="184" width="54" height="24" rx="12" fill="${O}"/><rect x="304" y="184" width="54" height="24" rx="12" fill="${O}"/>`,
  bars: [W, Y, C, G, P, O, '#3B5BFF'].map((c, i) => `<rect x="${i * 57.2}" width="58" height="205" fill="${c}"/>`).join('') + `<rect y="205" width="400" height="95" fill="${K}"/><rect x="0" y="205" width="57" height="30" fill="#3B5BFF"/><rect x="114" y="205" width="57" height="30" fill="${P}"/><rect x="228" y="205" width="57" height="30" fill="${C}"/><rect x="343" y="205" width="57" height="30" fill="${W}"/><circle cx="200" cy="150" r="88" fill="${K}"/><circle cx="200" cy="150" r="76" fill="none" stroke="${W}" stroke-width="6"/><text x="200" y="176" font-size="70" fill="${W}" text-anchor="middle">08</text>`,
  play: `<rect width="400" height="300" fill="#1731c9"/><text x="40" y="112" font-size="42" fill="#fff">PLAY</text><path d="M200 78l34 19-34 19z" fill="#fff"/><text x="40" y="226" font-size="34" fill="#fff">SP 0:08:00</text>`,
  noise: `<rect width="400" height="300" fill="#3a3d40"/><rect width="400" height="300" filter="url(#noise)"/><rect y="120" width="400" height="26" fill="#fff" opacity=".35"/>`,
  arrow: `<rect width="400" height="300" fill="${O}"/>${[0, 1, 2].map(i => `<path d="M${62 + i * 96} 74l76 76-76 76" fill="none" stroke="${i == 2 ? '#fff' : K}" stroke-width="42" stroke-linejoin="round" stroke-linecap="round"/>`).join('')}`,
  check: `<rect width="400" height="300" fill="${W}"/><rect width="400" height="300" fill="url(#chk)"/><rect x="50" y="98" width="300" height="104" rx="52" fill="${P}" stroke="${K}" stroke-width="12"/><text x="200" y="171" font-size="58" fill="#fff" text-anchor="middle">ON AIR</text>`,
  sleep: `<rect width="400" height="300" fill="${C}"/>${dots(0, 150, 400, 150, 22, 9, '#1597c4')}<path d="M74 138q36 34 72 0M254 138q36 34 72 0" fill="none" stroke="${K}" stroke-width="17" stroke-linecap="round"/><circle cx="200" cy="196" r="17" fill="${K}"/><text x="262" y="96" font-size="48" fill="#fff">Z</text><text x="308" y="62" font-size="30" fill="#fff">Z</text>`,
  kana: `<rect width="400" height="300" fill="${G}"/><circle cx="200" cy="150" r="124" fill="${K}"/><text x="200" y="136" font-size="68" fill="${W}" text-anchor="middle">ビデオ</text><text x="200" y="206" font-size="54" fill="${Y}" text-anchor="middle">ヤスミ</text>`,
  off: `<rect width="400" height="300" fill="#121416"/>`,
};
const screen = (x, y, w, h, c, dim = 0) => { const n = 'c' + id++, r = Math.min(w, h) * .13;
  return `<rect x="${x - r * .3}" y="${y - r * .3}" width="${w + r * .6}" height="${h + r * .6}" rx="${r * 1.25}" fill="#08080a"/><clipPath id="${n}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/></clipPath><g clip-path="url(#${n})">
  ${c.startsWith('<svg') ? c : `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice">${c}</svg>`}
  <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#scan)"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#vig)"/>
  <path d="M${x} ${y}H${x + w * .62}Q${x + w * .3} ${y + h * .1} ${x + w * .1} ${y + h * .55}L${x} ${y + h * .7}Z" fill="url(#gloss)" opacity=".5"/>${dim ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#000" opacity="${dim}"/>` : ''}</g>`; };
const shell = (x, y, w, h, r) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#050506"/><rect x="${x + 6}" y="${y + 6}" width="${w - 12}" height="${h - 16}" rx="${r - 5}" fill="url(#body)"/><rect x="${x + 9}" y="${y + 9}" width="${w - 18}" height="${h - 22}" rx="${r - 8}" fill="none" stroke="#fff" stroke-opacity=".13" stroke-width="3"/>`;
const knob = (x, y, r, a = 30) => `<circle cx="${x}" cy="${y + r * .12}" r="${r * 1.14}" fill="#08080a"/><circle cx="${x}" cy="${y}" r="${r}" fill="url(#knob)"/><rect x="${x - r * .1}" y="${y - r * .9}" width="${r * .2}" height="${r * .8}" rx="${r * .1}" fill="${W}" transform="rotate(${a} ${x} ${y})"/>`;
const slots = (x, y, w, n, g) => Array.from({ length: n }, (_, i) => `<rect x="${x}" y="${y + i * g}" width="${w}" height="${g * .46}" rx="${g * .23}" fill="#08080a"/>`).join('');
// テレビ1台。side=右に操作部、なければ下
const tv = (x, y, w, h, s, { side = 0, dim = 0, led = Y } = {}) => { const m = Math.min(w, h) * .075, p = side ? w * .2 : 0, q = side ? 0 : h * .13;
  let o = shell(x, y, w, h, Math.min(w, h) * .11) + screen(x + m * 1.2, y + m * 1.2, w - m * 2.4 - p, h - m * 2.6 - q, SCR[s], dim);
  if (side) { const cx = x + w - p / 2 - m * .45, k = p * .24; o += knob(cx, y + h * .2, k, 40) + knob(cx, y + h * .43, k, -50) + slots(cx - k * 1.2, y + h * .6, k * 2.4, 5, h * .05) + `<circle cx="${cx}" cy="${y + h * .9}" r="${k * .22}" fill="${led}"/>`; }
  else { const cy = y + h - q * .72 - m * .2, k = q * .3; o += slots(x + m * 1.6, cy - k * .9, w * .3, 3, k * .75) + knob(x + w - m * 2.2, cy, k, 30) + knob(x + w - m * 2.2 - k * 3, cy, k, -30) + `<circle cx="${x + w - m * 2.2 - k * 5.6}" cy="${cy}" r="${k * .28}" fill="${led}"/>`; }
  return o; };
const ears = (x, y, z) => `<g stroke-linecap="round" fill="none"><path d="M${x - z * .1} ${y}L${x - z * .55} ${y - z}M${x + z * .1} ${y}L${x + z * .55} ${y - z}" stroke="#050506" stroke-width="${z * .17}"/><path d="M${x - z * .1} ${y}L${x - z * .55} ${y - z}M${x + z * .1} ${y}L${x + z * .55} ${y - z}" stroke="#a9a9b2" stroke-width="${z * .07}"/></g><circle cx="${x - z * .55}" cy="${y - z}" r="${z * .13}" fill="${O}" stroke="#050506" stroke-width="${z * .05}"/><circle cx="${x + z * .55}" cy="${y - z}" r="${z * .13}" fill="${O}" stroke="#050506" stroke-width="${z * .05}"/>`;
const halo = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="60" fill="${c}" opacity=".5" filter="url(#glow)"/>`;
const sticker = (x, y, r, a, bg, fg, t) => `<g transform="translate(${x} ${y}) rotate(${a})"><circle r="${r}" fill="#fff"/><circle r="${r * .88}" fill="${bg}"/><text y="${r * .2}" font-size="${r * .52}" text-anchor="middle" fill="${fg}">${t}</text></g>`;
// VHSの背ラベル
const tape = (x, y, w, h, c, t, a = 0) => `<g transform="rotate(${a} ${x} ${y})"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h * .14}" fill="#050506"/><rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - 10}" rx="${h * .1}" fill="#2a2a2f"/><rect x="${x + h * .5}" y="${y + h * .17}" width="${w - h}" height="${h * .6}" rx="${h * .07}" fill="${W}"/><rect x="${x + h * .5}" y="${y + h * .17}" width="${h * .9}" height="${h * .6}" rx="${h * .07}" fill="${c}"/><text x="${x + h * 1.65}" y="${y + h * .62}" font-size="${h * .4}" fill="${K}">${t}</text></g>`;
// アイコンを置く落ち着いた面
const panel = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="70" fill="#050506"/><rect x="${x + 8}" y="${y + 8}" width="${w - 16}" height="${h - 20}" rx="62" fill="#1b1b1f"/><rect x="${x + 8}" y="${y + 8}" width="${w - 16}" height="${h - 20}" rx="62" fill="url(#type)"/><rect x="${x + 11}" y="${y + 11}" width="${w - 22}" height="${h - 26}" rx="59" fill="none" stroke="#fff" stroke-opacity=".1" stroke-width="4"/>`;
const wall = (w, h, art) => [w, h, `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs}<rect width="${w}" height="${h}" fill="#0a0a0c"/>${art}</svg>`];
const walls = {
  'wallpaper-cover-1248x1972': wall(1248, 1972,
    tv(-150, -40, 740, 740, 'noise', { dim: .55 }) + tv(600, -40, 800, 740, 'check', { dim: .6 }) +
    tape(-30, 1034, 460, 62, O, 'NIGHT DRIVE') + tape(840, 1034, 460, 62, C, 'SUNDAY CAT') +
    tv(-70, 712, 460, 330, 'bars', { dim: .12 }) + tv(858, 712, 460, 330, 'arrow', { side: 1, dim: .08 }) +
    halo(400, 700, 448, 360, Y) + ears(624, 700, 92) + tv(376, 690, 496, 400, 'face') + panel(24, 1096, 1200, 980) + sticker(352, 1010, 62, -14, P, '#fff', 'OK!')),
  'wallpaper-main-2448x1848': wall(2448, 1848,
    tv(-120, -60, 700, 780, 'noise', { dim: .55 }) + tv(600, -60, 740, 780, 'check', { dim: .6 }) +
    tv(860, 738, 460, 330, 'arrow', { side: 1, dim: .08 }) + tv(860, 1084, 460, 330, 'play', { dim: .05 }) +
    tv(-90, 1434, 520, 470, 'bars', { dim: .1 }) + tv(446, 1434, 420, 470, 'sleep') + tape(884, 1440, 440, 74, O, 'NIGHT DRIVE') + tape(872, 1520, 440, 74, C, 'SUNDAY CAT') + tape(890, 1600, 440, 74, Y, 'RAINY CITY') + tv(882, 1684, 460, 330, 'kana') +
    halo(60, 760, 760, 640, Y) + ears(430, 768, 118) + tv(24, 756, 812, 666, 'face') + panel(1336, 36, 1080, 1776) + sticker(800, 1392, 84, -14, P, '#fff', 'OK!')),
  'wallpaper-main-1848x2448': wall(1848, 2448,
    tv(-120, -60, 980, 960, 'noise', { dim: .55 }) + tv(880, -60, 1080, 960, 'check', { dim: .6 }) +
    tv(-90, 920, 640, 520, 'bars', { dim: .1 }) + tv(1300, 920, 660, 520, 'arrow', { side: 1, dim: .08 }) +
    halo(590, 910, 670, 520, Y) + ears(924, 910, 120) + tv(562, 896, 726, 580, 'face') + panel(30, 1480, 1788, 1100) + sticker(540, 1390, 80, -14, P, '#fff', 'OK!')),
};
// アイコン: 厚みのある角丸ボタン
const tone = { Y: [Y, '#a9c200', K], K: ['#34343a', '#101012', Y], W: ['#FBFBF6', '#b4b4ae', K], O: [O, '#b23205', '#fff'] };
const icon = (k, x = 0, y = 0, z = 100) => { const d = I[k], [bg, lip, fg] = tone[d ? d.t : 'K'];
  return `<svg x="${x}" y="${y}" width="${z}" height="${z}" viewBox="0 0 100 100"><rect x="1" y="1" width="98" height="98" rx="28" fill="#050506"/><rect x="6" y="6" width="88" height="88" rx="23" fill="${lip}"/><rect x="6" y="6" width="88" height="80" rx="23" fill="${bg}"/>
  <path d="M10 28Q10 9.5 29 9.5H71Q90 9.5 90 28" fill="none" stroke="#fff" stroke-opacity="${d && d.t === 'K' || !d ? .28 : .75}" stroke-width="2.6" stroke-linecap="round"/>
  ${d ? `<g transform="translate(21.5 17.5) scale(.57)" stroke-linejoin="round">${d.g.replace(/fill="F"/g, `fill="${fg}" stroke="${fg}" stroke-width="3.5"`).replace(/"F"/g, `"${fg}"`).replace(/"B"/g, `"${bg}"`)}</g>` : ''}</svg>`; };
// ウィジェット 1200x600 = テレビ本体
const clockScr = `<svg x="52" y="52" width="776" height="490" viewBox="52 52 776 490"><rect x="52" y="52" width="776" height="490" fill="${Y}"/>${dots(52, 390, 776, 150, 26, 9, '#bfdc00')}${pill(92, 88, 190, 54, K, Y, 'CH 08')}<text x="700" y="130" font-size="40" fill="${K}" text-anchor="end">PLAY</text><path d="M722 98l32 18-32 18z" fill="${K}"/><rect x="545" y="416" width="150" height="92" rx="46" fill="${K}"/></svg>`;
const wxScr = `<svg x="892" y="58" width="240" height="312" viewBox="892 58 240 312"><rect x="892" y="58" width="240" height="312" fill="#20242a"/>${dots(892, 270, 240, 100, 20, 6, '#343b45')}${pill(927, 84, 170, 40, W, K, 'テンキ')}</svg>`;
const frame = shell(4, 4, 1192, 592, 64) + screen(52, 52, 776, 490, clockScr) + screen(892, 58, 240, 312, wxScr) + knob(945, 462, 38, 40) + knob(1060, 462, 38, -40) + slots(900, 524, 210, 2, 20) + `<circle cx="1130" cy="522" r="0"/>`;
const texts = T.map(t => `<text x="${t.x}" y="${t.y + t.size * .36}" font-size="${t.size}" fill="${t.color}" text-anchor="middle">${t.sample}</text>`).join('');
const widget = (x, y, w) => `<svg x="${x}" y="${y}" width="${w}" height="${w / 2}" viewBox="0 0 1200 600">${frame}${texts}</svg>`;
const app = (k, x, y, z) => icon(k, x, y, z) + `<text class="l" x="${x + z / 2}" y="${y + z + 42}" font-size="30" text-anchor="middle" fill="#fff">${I[k].ja}</text>`;
const grid = (ks, x, y, dx, dy, n, z) => ks.map((k, i) => app(k, x + i % n * dx, y + (i / n | 0) * dy, z)).join('');
const ks = Object.keys(I), dock = ['phone', 'messages', 'browser', 'camera'], rest = ks.filter(k => !dock.includes(k));
const prev = (n, over) => { const [w, h, s] = walls[n]; return [w, h, s.replace(/<\/svg>$/, over + '</svg>')]; };
const previews = {
  'preview-cover': prev('wallpaper-cover-1248x1972', widget(54, 60, 1140) + grid(rest.slice(0, 8), 92, 1150, 298, 258, 4, 170) + dock.map((k, i) => icon(k, 92 + i * 298, 1716, 170)).join('')),
  'preview-main': prev('wallpaper-main-2448x1848', widget(60, 66, 1190) + grid(rest, 1420, 110, 246, 330, 4, 176) + dock.map((k, i) => icon(k, 1420 + i * 246, 1540, 176)).join('')),
};
(async () => {
  const b = await chromium.launch();
  const shot = async (f, w, h, svg, q) => { const p = await b.newPage({ viewport: { width: w, height: h } }); await p.setContent(`<style>${css}</style>${svg}`); await p.evaluate(() => document.fonts.ready);
    fs.mkdirSync(path.dirname(f), { recursive: true }); await p.screenshot({ path: f, omitBackground: true, ...(q ? { type: 'jpeg', quality: q } : {}) }); await p.close(); };
  const jobs = [], wrap = s => `<svg width="1200" height="600">${defs}${s}</svg>`;
  for (const [n, [w, h, s]] of Object.entries(walls)) jobs.push(shot(`${R}/wallpaper/${n}.png`, w, h, s));
  for (const [n, [w, h, s]] of Object.entries(previews)) jobs.push(shot(`${R}/preview/${n}.jpg`, w, h, s, 90));
  for (const k of ks) jobs.push(shot(`${R}/icons/${k}.png`, 288, 288, icon(k, 0, 0, 288)));
  jobs.push(shot(`${R}/icons/_blank.png`, 288, 288, icon('', 0, 0, 288)), shot(`${R}/widget/widget-frame.png`, 1200, 600, wrap(frame)), shot(`${R}/widget/widget-sample.png`, 1200, 600, wrap(frame + texts)));
  await Promise.all(jobs); await b.close();
})();
