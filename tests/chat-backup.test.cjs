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
test('save backup export/import in relation other block',()=>{
  assert.match(html,/function bkRel\(box\)/);
  assert.match(html,/fbRel\(box\);bkRel\(box\);refRel\(box\)/);
  assert.match(html,/导出存档/);assert.match(html,/导入存档/);
  assert.match(html,/ex\.onclick=\(\)=>bkExport\(\)/);
  assert.match(html,/im\.onclick=\(\)=>bkImport\(\)/);
  // import still confirms before replacing (existing bkImport choose)
  assert.match(html,/要用这份备份吗/);
});
test('danger zone counts unchanged from watchdog baseline',()=>{
  const c=re=>(html.match(re)||[]).length;
  assert.equal(c(/fit\(/g),40);assert.equal(c(/setBounds/g),2);
  assert.equal(c(/through/g),19);assert.equal(c(/poll\(/g),5);
  assert.equal(c(/setInterval/g),50);assert.equal(c(/resize/g),9);
  assert.equal(c(/unhandledrejection/g),0);
});
