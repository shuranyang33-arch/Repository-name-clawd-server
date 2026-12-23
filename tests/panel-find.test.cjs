const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
test('panel: find-feature search jumps to personality/reminder/screen',()=>{
  assert.match(html,/id="featq"/);assert.match(html,/找功能/);
  const feats=html.slice(html.indexOf('const FEATS='),html.indexOf('function gotoFeat'));
  for(const k of ["k:'pers'","k:'screen'","k:'life'","k:'rem'","k:'help'"])assert.ok(feats.includes(k),k);
  assert.ok(feats.includes("blk:'pers'"));assert.ok(feats.includes("feat:'screen'"));
  assert.ok(feats.includes('remOpen()'));
  const go=html.slice(html.indexOf('function gotoFeat'),html.indexOf("const setNavLabels"));
  assert.ok(go.includes('setTab(f.tab)'));assert.ok(go.includes('det.open=true'));assert.ok(go.includes('scrollIntoView'));
});
test('panel find: empty search lists common personality/reminder/outfits/screen on click',()=>{
  const find=html.slice(html.indexOf("const q=$('featq')"),html.indexOf('const setNavLabels'));
  assert.ok(find.includes("['pers','rem','dress','screen']"));
  assert.ok(find.includes("L3('常用','Common','Häufig')"));
  assert.ok(find.includes("q.addEventListener('click',show)"));
  assert.ok(find.includes("q.addEventListener('focus',show)"));
  assert.ok(find.includes("list.querySelectorAll('button')"));
});
test('panel move: personality/screen/life in myhome, friends only friends, help in settings',()=>{
  const my=html.slice(html.indexOf('function buildMyHomePage'),html.indexOf('/* ---------- 手机网页版'));
  for(const k of ['myCardBlock()','cardLifeBlock()','dayBlock()','fondBlock()','helpBlock()'])assert.ok(my.includes(k),k);
  const rel=html.slice(html.indexOf('function buildRel0'),html.indexOf('/*SAVEMERGE*/'));
  for(const k of ['我的卡片','名片与生活','小钳的一天','fbRel(box)','bkRel(box)'])assert.ok(!rel.includes(k),'rel should not contain '+k);
  for(const k of ['蟹友','社群与推荐','refRel(box)'])assert.ok(rel.includes(k),k);
  const gen=html.slice(html.indexOf('function generalMenu'),html.indexOf('function settingsMenu'));
  assert.ok(gen.includes('一键反馈'));assert.ok(gen.includes('云同步'));assert.ok(gen.includes("gotoFeat('help')"));
  assert.ok(html.includes("dataset.blk='pers'"));assert.ok(html.includes("dataset.feat='screen'"));
});
