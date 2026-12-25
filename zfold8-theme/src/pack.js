// node src/pack.js <作業フォルダ> <keystore> : アイコンパックAPKとKWGTデータを作る
const fs = require('fs'), path = require('path'), { execFileSync: x } = require('child_process');
const R = path.join(__dirname, '..'), [W, KS] = process.argv.slice(2), I = require('./icons.js'), T = require('./widget-layout.js');
const put = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
const cp = (a, b) => put(b, fs.readFileSync(a));
const A = W + '/apk', ks = Object.keys(I);
fs.rmSync(A, { recursive: true, force: true });
const acts = ['org.adw.launcher.THEMES', 'com.novalauncher.THEME', 'com.gau.go.launcherex.theme', 'org.adw.launcher.icons.ACTION_PICK_ICON']
  .map(a => `<intent-filter><action android:name="${a}"/><category android:name="android.intent.category.DEFAULT"/></intent-filter>`).join('');
put(A + '/AndroidManifest.xml', `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="io.github.moramic.stayloud.icons" android:versionCode="1" android:versionName="1.0">
<uses-sdk android:minSdkVersion="26" android:targetSdkVersion="35"/>
<application android:label="STAY LOUD Icons" android:icon="@drawable/micnote" android:hasCode="false" android:allowBackup="false">
<activity android:name="android.app.Activity" android:label="STAY LOUD Icons" android:exported="true">${acts}
<intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="com.anddoes.launcher.THEME"/></intent-filter></activity>
</application></manifest>`);
for (const k of ks) cp(`${R}/icons/${k}.png`, `${A}/res/drawable-nodpi/${k}.png`);
cp(`${R}/icons/_blank.png`, `${A}/res/drawable-nodpi/iconback.png`);
const filter = `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n<iconback img1="iconback"/>\n<scale factor="0.6"/>\n${ks.flatMap(k => I[k].c.map(c => `<item component="ComponentInfo{${c}}" drawable="${k}"/>`)).join('\n')}\n</resources>\n`;
const draw = `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n<version>1</version>\n<category title="STAY LOUD"/>\n${ks.map(k => `<item drawable="${k}"/>`).join('\n')}\n</resources>\n`;
for (const d of ['assets', 'res/xml']) { put(`${A}/${d}/appfilter.xml`, filter); put(`${A}/${d}/drawable.xml`, draw); }
x('aapt', ['package', '-f', '-0', 'arsc', '-M', A + '/AndroidManifest.xml', '-S', A + '/res', '-A', A + '/assets', '-I', '/usr/lib/android-sdk/platforms/android-23/android.jar', '-F', W + '/u.apk']);
x('zipalign', ['-f', '-p', '4', W + '/u.apk', W + '/a.apk']);
const out = R + '/icons/stay-loud-icons.apk';
x('apksigner', ['sign', '--ks', KS, '--ks-pass', 'pass:' + process.env.KS_PASS, '--v4-signing-enabled', 'false', '--out', out, W + '/a.apk']);

// KWGT: 枠は画像、動く文字だけテキスト。座標は枠の中心からの差
const hex = c => '#FF' + c.slice(1);
const mods = f => T.map(t => ({ internal_type: 'TextModule', internal_title: t.name, text_expression: t.f, text_size: t.size, ...(f ? { text_family: 'kfile://org.kustom.provider/fonts/BarlowCondensed-BlackItalic.ttf' } : {}),
  paint_color: hex(t.color), position_anchor: 'CENTER', position_offset_x: t.x - 600, position_offset_y: t.y - 300 }));
put(R + '/widget/clipboard.txt', '##KUSTOMCLIP##\n' + JSON.stringify({ clip_version: 1, clip_cut: [], clip_modules: mods(false) }, null, 1) + '\n##KUSTOMCLIP##\n');
const K = W + '/kwgt'; fs.rmSync(K, { recursive: true, force: true });
put(K + '/preset.json', JSON.stringify({ preset_info: { version: 11, title: 'STAY LOUD', description: 'Clock & weather', author: '', email: '', width: 1200, height: 600, features: '', locked: false },
  preset_root: { internal_type: 'RootLayerModule', background_type: 'SOLID', background_color: '#00000000', viewgroup_items: [
    { internal_type: 'BitmapModule', internal_title: '枠', bitmap_bitmap: 'kfile://org.kustom.provider/bitmaps/widget-frame.png', bitmap_width: 1200, position_anchor: 'CENTER' }, ...mods(true)] } }));
cp(R + '/widget/widget-frame.png', K + '/bitmaps/widget-frame.png'); cp(R + '/widget/BarlowCondensed-BlackItalic.ttf', K + '/fonts/BarlowCondensed-BlackItalic.ttf');
for (const o of ['portrait', 'landscape']) cp(R + '/widget/widget-sample.png', `${K}/preset_thumb_${o}.png`);
fs.rmSync(R + '/widget/stay-loud.kwgt', { force: true });
x('python3', ['-c', 'import shutil,sys;shutil.make_archive(sys.argv[1],"zip",sys.argv[2])', W + '/k', K]); cp(W + '/k.zip', R + '/widget/stay-loud.kwgt');
