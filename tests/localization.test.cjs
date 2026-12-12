const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');

test('new plaza and bottle messages are translated in both languages', () => {
  const html = fs.readFileSync(path.join(root, 'clawd2', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
  const start = html.indexOf('Object.assign(I18N.en,{\n  "\\n生活中的天生性格：');
  const end = html.indexOf('\nfunction T(s)', start);
  assert.ok(start >= 0 && end > start);
  const context = { I18N: { en: {}, de: {} } };
  vm.runInNewContext(html.slice(start, end), context);
  for (const language of ['en', 'de']) {
    for (const key of ['🏖️ 广场交友', '没有可以重做的了', '漂流瓶暂未确认，稍后会重试']) {
      assert.ok(context.I18N[language][key]);
      assert.notEqual(context.I18N[language][key], key);
    }
  }
});

for (const file of ['app/main.js', '商店版/main.js']) {
  test(`${file} uses the selected page language for the edit menu`, async () => {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    const start = source.indexOf("win.webContents.on('context-menu'");
    const end = source.indexOf("\n  win.on('blur'", start);
    assert.ok(start >= 0 && end > start);
    let handler, items, language = 'de';
    const win = {
      isDestroyed: () => false,
      webContents: {
        on: (_, fn) => { handler = fn; },
        executeJavaScript: async () => language
      }
    };
    const context = {
      win, app: { getLocale: () => 'en-US' },
      Menu: { buildFromTemplate: value => { items = value; return { popup() {} }; } },
      console
    };
    vm.runInNewContext(source.slice(start, end), context);
    const event = { isEditable: true, editFlags: { canCut: true, canCopy: true, canPaste: false } };
    await handler(null, event);
    assert.equal(items[0].label, 'Ausschneiden');
    assert.equal(items[2].label, 'Einfügen');
    assert.equal(items[2].enabled, false);
    language = 'en';
    await handler(null, event);
    assert.equal(items[1].label, 'Copy');
    language = 'zh-CN';
    await handler(null, event);
    assert.equal(items[3].type, 'separator');
    assert.equal(items[4].label, '全选');
  });
}
