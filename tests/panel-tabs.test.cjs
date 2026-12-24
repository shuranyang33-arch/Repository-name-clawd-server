const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
test('every panel tab and chat sub tab has a click handler',()=>{
  for(const id of ['cSolo','sChat','cGroup','cDM','tDress','tHome','tRel','tPomo','findb','menub','ttl'])assert.ok(html.includes("$('"+id+"').onclick="),id);
});
test('search jumps to the new places',()=>{
  assert.ok(!html.includes("view:'house'"));
  for(const k of ['market','castle','bottle'])assert.ok(html.includes("view:'"+k+"'"),k);
});
