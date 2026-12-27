// Render local release notes from the exact history displayed in the APK.
const fs = require('node:fs');
const path = require('node:path');

function history(source) {
  const block = source.match(/function mobileHistory\(\) \{\s*return (\[[\s\S]+?\]);\s*\}/);
  if (!block) throw Error('Missing mobile history');
  const entries = JSON.parse(block[1]);
  const seen = new Set();
  for (const [v, date, notes] of entries) {
    if (!/^\d+\.\d+\.\d+$/.test(v) || seen.has(v) || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !notes.length || !notes.every(([k, text]) => ['新增','优化','修复'].includes(k) && text.trim()))
      throw Error('Invalid history entry ' + v);
    seen.add(v);
  }
  return entries;
}

function render(source, version) {
  const [v, date, notes] = history(source)[0];
  if (v !== version) throw Error('Changelog and manifest versions disagree');
  return ['# 可露希尔基建终端 Android v' + v, '', date, '',
    ...notes.map(([k, text]) => '- **' + k + '**　' + text), '',
    '升级前请保存排班。下载 `RIIC-Mobile-v' + v + '.apk` 覆盖安装，无需卸载。' +
      '`RIIC-Mobile.ui` 供客户端自动检查更新，无需手动打开。', ''].join('\n');
}
module.exports = render;
module.exports.history = history;
if (require.main === module) {
  const src = fs.readFileSync(path.resolve(__dirname,'../assets/mobile.js'),'utf8');
  const notes = render(src,process.argv[2]);
  if (process.argv[3]) fs.writeFileSync(process.argv[3],notes);
  else process.stdout.write(notes);
}
