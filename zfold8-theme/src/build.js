// node src/build.js : 壁紙・アイコン・ウィジェット枠・完成イメージを書き出す
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), I = require('./icons.js');
const Y = '#E4FF1A', K = '#0B0B0D', W = '#F3F3EC';
const font = fs.readFileSync(R + '/widget/BarlowCondensed-BlackItalic.ttf').toString('base64');
const css = `@font-face{font-family:Z;src:url(data:font/ttf;base64,${font})}*{margin:0;box-sizing:border-box}body{background:transparent;overflow:hidden}svg{display:block}text{font-family:Z,'Noto Sans CJK JP','Noto Sans JP',sans-serif;font-weight:900}`;
const icon = (k, x = 0, y = 0, z = 100) => {
  const d = I[k], [bg, fg] = d ? (d.inv ? [Y, K] : ['#17171B', Y]) : ['#17171B', Y];
  return `<svg x="${x}" y="${y}" width="${z}" height="${z}" viewBox="0 0 100 100">
  <path d="M16 3H97V84L84 97H3V16Z" fill="${bg}" stroke="${d && d.inv ? K : Y}" stroke-width="2.5"/>
  <path d="M97 62V84L84 97H62Z" fill="${fg}" opacity=".14"/>
  ${d ? `<g transform="translate(16 16) scale(.68)">${d.g.replace(/"F"/g, `"${fg}"`).replace(/"B"/g, `"${bg}"`)}</g>` : ''}</svg>`;
};
// 網点: 中心から離れるほど小さくなる
const dots = (cx, cy, r, step, max, col, op = 1) => {
  let o = '';
  for (let j = 0, y = cy - r; y < cy + r; y += step, j++) for (let x = cx - r + (j % 2) * step / 2; x < cx + r; x += step) {
    const q = max * (1 - Math.hypot(x - cx, y - cy) / r);
    if (q > .8) o += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${q.toFixed(1)}"/>`;
  }
  return `<g fill="${col}" opacity="${op}">${o}</g>`;
};
const hazard = (x, y, w, h) => { let o = ''; for (let i = -h; i < w + h; i += h * 1.5) o += `<path d="M${i} ${h}l${h} ${-h}h${h * .75}l${-h} ${h}z"/>`;
  return `<svg x="${x}" y="${y}" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${Y}"/><g fill="${K}">${o}</g></svg>`; };
const bars = (x, y, w, h, col) => { let o = '', p = 0, n = 7; while (p < w - 14) { n = (n * 37 + 11) % 101; const b = 3 + n % 9; o += `<rect x="${x + p}" y="${y}" width="${b}" height="${h}"/>`; p += b + 4 + n % 5; } return `<g fill="${col}">${o}</g>`; };
const disc = (x, y, r) => `<g fill="none" stroke="${Y}"><circle cx="${x}" cy="${y}" r="${r}" stroke-width="${r * .16}"/><circle cx="${x}" cy="${y}" r="${r * .72}" stroke="${W}" stroke-width="${r * .03}"/><circle cx="${x}" cy="${y}" r="${r * .5}" stroke-width="${r * .24}" stroke-dasharray="${r * .3} ${r * .093}"/></g><path d="M${x - r * .1} ${y - r * .17}l${r * .3} ${r * .17}l${-r * .3} ${r * .17}z" fill="${W}"/>`;
// 斜めの帯（主役）。原点まわりに描いて回転
const band = (x, y, len, h, a) => `<g transform="translate(${x} ${y}) rotate(${a})">
  <rect x="${-len / 2}" y="${-h * .84}" width="${len}" height="${h * 1.59}" fill="${K}"/>
  <rect x="${-len / 2}" y="${-h * .5}" width="${len}" height="${h}" fill="${Y}"/>
  <rect x="${-len / 2}" y="${h * .58}" width="${len}" height="${h * .07}" fill="${W}"/>
  ${hazard(-len / 2, -h * .74, len, h * .16)}
  <text x="0" y="${h * .37}" font-size="${h * 1.08}" fill="${K}" text-anchor="middle" letter-spacing="${-h * .02}">STAY LOUD // STAY LOUD // STAY LOUD</text></g>`;
const wall = (w, h, art) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs><pattern id="g" width="96" height="96" patternUnits="userSpaceOnUse"><path d="M96 0H0V96" fill="none" stroke="#fff" stroke-opacity=".035" stroke-width="2"/></pattern>
  <pattern id="s" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="2" fill="#000" opacity=".16"/></pattern></defs>
  <rect width="${w}" height="${h}" fill="${K}"/><rect width="${w}" height="${h}" fill="url(#g)"/>${art}<rect width="${w}" height="${h}" fill="url(#s)"/></svg>`;
const ghost = (x, y, z, t) => `<text x="${x}" y="${y}" font-size="${z}" fill="none" stroke="#fff" stroke-opacity=".07" stroke-width="4">${t}</text>`;
const walls = {
  'wallpaper-cover-1248x1972': [1248, 1972, wall(1248, 1972,
    dots(1180, 560, 760, 30, 13, '#34343b') + ghost(-30, 1900, 900, 'CH08') + dots(80, 1130, 380, 26, 11, Y, .4) + disc(1010, 850, 250) + band(624, 880, 1700, 190, -9) + bars(70, 1912, 260, 26, '#55555e'))],
  'wallpaper-main-2448x1848': [2448, 1848, wall(2448, 1848,
    dots(2300, 200, 1000, 34, 14, '#2b2b31') + ghost(1230, 1700, 1050, 'CH08') + dots(120, 1690, 560, 30, 13, Y, .6) + disc(860, 1190, 420) + band(560, 1230, 4400, 270, -14) + `<path d="M1290 0H1310L1090 1848H1070Z" fill="${K}"/><path d="M1310 0H1322L1102 1848H1090Z" fill="${Y}"/><path d="M1322 0H2448V1848H1102Z" fill="#101014" opacity=".72"/>` + bars(2110, 1788, 270, 26, '#55555e'))],
  'wallpaper-main-1848x2448': [1848, 2448, wall(1848, 2448,
    dots(1750, 700, 1000, 34, 14, '#34343b') + ghost(-40, 2360, 1250, 'CH08') + dots(120, 1450, 520, 30, 13, Y, .4) + disc(1480, 1080, 350) + band(924, 1120, 2500, 270, -9) + bars(90, 2380, 300, 28, '#55555e'))],
};
// ウィジェット 1200x600。動く文字は KWGT 側で重ねる
const frame = `<path d="M60 20H1180V500L1100 580H20V60Z" fill="${K}" fill-opacity=".94" stroke="${Y}" stroke-width="6"/>
  <path d="M60 20H760L730 84H20V60Z" fill="${Y}"/><text x="60" y="70" font-size="50" fill="${K}">NOW ON AIR</text>${bars(500, 34, 200, 36, K)}
  <path d="M845 110H1150V490L1090 550H805Z" fill="#1d1d22"/><path d="M845 110H1150V122H844Z" fill="${Y}"/>
  <text x="862" y="172" font-size="42" fill="#A6A6AE">WEATHER</text>${hazard(60, 526, 700, 24)}`;
const T = require('./widget-layout.js');
const texts = T.map(t => `<text x="${t.x}" y="${t.y + t.size * .36}" font-size="${t.size}" fill="${t.color}" text-anchor="middle">${t.sample}</text>`).join('');
const widget = (x, y, w) => `<svg x="${x}" y="${y}" width="${w}" height="${w / 2}" viewBox="0 0 1200 600">${frame}${texts}</svg>`;
const app = (k, x, y, z) => icon(k, x, y, z) + `<text x="${x + z / 2}" y="${y + z + 44}" font-size="30" text-anchor="middle" fill="${W}" style="font-weight:500">${I[k].ja}</text>`;
const grid = (ks, x, y, dx, dy, n, z) => ks.map((k, i) => app(k, x + i % n * dx, y + (i / n | 0) * dy, z)).join('');
const ks = Object.keys(I), dock = ['phone', 'messages', 'browser', 'camera'], rest = ks.filter(k => !dock.includes(k));
const prev = (n, over) => { const [w, h, s] = walls[n]; return [w, h, s.replace(/<\/svg>$/, over + '</svg>')]; };
const previews = {
  'preview-cover': prev('wallpaper-cover-1248x1972', widget(64, 110, 1120) + grid(rest.slice(0, 8), 90, 1090, 299, 255, 4, 170) + dock.map((k, i) => icon(k, 90 + i * 299, 1690, 170)).join('')),
  'preview-main': prev('wallpaper-main-2448x1848', widget(80, 110, 1060) + grid(rest, 1420, 130, 250, 340, 4, 170) + dock.map((k, i) => icon(k, 1420 + i * 250, 1560, 170)).join('')),
};
(async () => {
  const b = await chromium.launch();
  const shot = async (f, w, h, svg, q) => { const p = await b.newPage({ viewport: { width: w, height: h } }); await p.setContent(`<style>${css}</style>${svg}`); await p.evaluate(() => document.fonts.ready);
    fs.mkdirSync(path.dirname(f), { recursive: true }); await p.screenshot({ path: f, omitBackground: true, ...(q ? { type: 'jpeg', quality: q } : {}) }); await p.close(); };
  const jobs = [];
  for (const [n, [w, h, s]] of Object.entries(walls)) jobs.push(shot(`${R}/wallpaper/${n}.png`, w, h, s));
  for (const [n, [w, h, s]] of Object.entries(previews)) jobs.push(shot(`${R}/preview/${n}.jpg`, w, h, s, 88));
  for (const k of ks) jobs.push(shot(`${R}/icons/${k}.png`, 288, 288, icon(k, 0, 0, 288)));
  jobs.push(shot(`${R}/icons/_blank.png`, 288, 288, icon('', 0, 0, 288)));
  jobs.push(shot(`${R}/widget/widget-frame.png`, 1200, 600, `<svg width="1200" height="600">${frame}</svg>`));
  jobs.push(shot(`${R}/widget/widget-sample.png`, 1200, 600, `<svg width="1200" height="600">${frame}${texts}</svg>`));
  await Promise.all(jobs); await b.close();
})();
