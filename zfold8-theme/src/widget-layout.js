// 枠画像 1200x600 上の、文字の中心座標
const K = '#0E0E10', W = '#FFFFFF', Y = '#E6FF2A';
module.exports = [
  { name: '時刻', x: 440, y: 278, size: 190, color: K, f: '$df(HH:mm)$', sample: '20:08' },
  { name: '日付', x: 330, y: 463, size: 76,  color: K, f: '$df(MM/dd)$', sample: '12/25' },
  { name: '曜日', x: 620, y: 463, size: 70,  color: Y, f: '$df(EEE)$',   sample: '金' },
  { name: '気温', x: 1012, y: 205, size: 104, color: W, f: '$wi(temp)$°', sample: '12°' },
  { name: '天気', x: 1012, y: 312, size: 42,  color: Y, f: '$wi(icon)$',  sample: 'CLEAR' },
];
