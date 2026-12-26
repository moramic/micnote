// 公開前に実行：node release.mjs  … sw.js の版番号を1つ上げ、各ファイルの指紋を書き込む
import { readFileSync as rd, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
// 新しい .js やアイコンは自動で含まれる
const FILES = ['index.html', 'style.css', 'manifest.webmanifest', ...readdirSync('.').filter(f => f.endsWith('.js') && f !== 'sw.js').sort(), ...readdirSync('icons').sort().map(f => 'icons/' + f)];
let s = rd('sw.js', 'utf8'); const n = +/'micnote-(\d+)'/.exec(s)[1] + 1;
const list = FILES.map(f => `  '${f}': '${createHash('sha256').update(rd(f)).digest('hex')}',`).join('\n');
s = s.replace(/'micnote-\d+'/, `'micnote-${n}'`).replace(/const FILES = \{[^}]*\};/, `const FILES = {\n${list}\n};`);
writeFileSync('sw.js', s); console.log('version', n);
