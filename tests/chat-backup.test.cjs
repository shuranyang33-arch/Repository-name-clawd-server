const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
test('typing indicator shown while AI replies',()=>{
  assert.match(html,/function typingBubble\(\)/);
  assert.match(html,/正在输入/);assert.match(html,/is typing/);assert.match(html,/schreibt/);
  assert.match(html,/const out=typingBubble\(\)/);
  assert.match(html,/\.m\.typing \.dots i/);
});
test('busy prompt instead of silent swallow',()=>{
  assert.match(html,/等我先回完上一句/);
  assert.ok(!html.includes("e.preventDefault();if(busy)return;"));
});
test('no-AI local fallback replies into hist',()=>{
  assert.match(html,/function localReply\(\)/);
  assert.match(html,/if\(!sample\|\|noAI\(\)\)/);
  assert.match(html,/const answer=localReply\(\);hist\.push\(\{role:'assistant',content:answer\}\)/);
});
test('AI error keeps user message',()=>{
  assert.ok(!html.includes('hist.pop();const msg='));
});
test('save backup export/import in settings menu',()=>{
  assert.match(html,/function backupMenu\(\)/);
  assert.match(html,/submenu:backupMenu\(\)/);
  assert.match(html,/导出备份/);assert.match(html,/从备份恢复/);
  assert.match(html,/click:\(\)=>bkExport\(\)/);
  assert.match(html,/click:\(\)=>bkImport\(\)/);
  assert.ok(!html.includes('helpBlock()'));
  // import still confirms before replacing (existing bkImport choose)
  assert.match(html,/要用这份备份吗/);
});
test('danger zone counts unchanged from watchdog baseline',()=>{
  const c=re=>(html.match(re)||[]).length;
  assert.equal(c(/fit\(/g),48);assert.equal(c(/setBounds/g),2);
  assert.equal(c(/through/g),20);assert.equal(c(/poll\(/g),6);
  assert.equal(c(/setInterval/g),52);assert.equal(c(/resize/g),12);
  assert.equal(c(/unhandledrejection/g),1);
});
