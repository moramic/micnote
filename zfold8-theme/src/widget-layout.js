// 枠画像 1200x600 上の、文字の中心座標
const Y = '#E4FF1A', W = '#F3F3EC';
module.exports = [
  { name: '時刻',   x: 420, y: 270, size: 330, color: W, f: '$df(HH:mm)$', sample: '20:08' },
  { name: '日付',   x: 250, y: 465, size: 96,  color: Y, f: '$df(MM/dd)$', sample: '12/25' },
  { name: '曜日',   x: 500, y: 465, size: 84,  color: W, f: '$df(EEE)$',   sample: '金' },
  { name: '気温',   x: 990, y: 290, size: 190, color: Y, f: '$wi(temp)$°', sample: '12°' },
  { name: '天気',   x: 975, y: 455, size: 80,  color: W, f: '$wi(icon)$',  sample: 'CLEAR' },
];
