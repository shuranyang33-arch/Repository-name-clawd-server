const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
test('my status: presets, manual priority, custom limit, presence',()=>{
assert.match(html,/ST_PRESETS/);
assert.match(html,/练琴中/);assert.match(html,/摸鱼中/);assert.match(html,/🟢 在线/);assert.match(html,/⛔ 勿扰/);assert.match(html,/function isDnd/);assert.match(html,/stbub/);
assert.match(html,/MYST\.mode==='manual'&&MYST\.txt\)return MYST\.txt/);
assert.match(html,/赶海中.*Beachcombing/);
assert.match(html,/专注中.*Focusing/);
assert.match(html,/听歌跳舞中.*Dancing to music/);
assert.match(html,/slice\(0,20\)/);
assert.match(html,/st:stNow/);
const srv=fs.readFileSync(path.join(__dirname,'..','server.js'),'utf8');
assert.match(srv,/presence\.st.*slice\(0, 40\)/);
});
