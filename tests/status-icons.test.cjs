const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const mob=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
function load(src){
  const c=vm.createContext({});
  const a=src.indexOf('const ST_L='),b=src.indexOf('function stView',a);
  vm.runInContext(src.slice(a,b)+';globalThis.ST_L=ST_L',c);
  return c.ST_L;
}
test('status icons: no duplicate emoji in any language, desktop and mobile',()=>{
  for(const [name,src] of [['desktop',html],['mobile',mob]]){
    const ST_L=load(src);
    for(const lang of ['zh','en','de']){
      const icons=ST_L[lang].map(s=>s.split(' ')[0]);
      assert.equal(new Set(icons).size,icons.length,name+' '+lang+' 状态图标有重复');
    }
  }
  const c=vm.createContext({});
  const a=html.indexOf('const ST_PRESETS='),b=html.indexOf('let MYST',a);
  vm.runInContext(html.slice(a,b)+';globalThis.P=ST_PRESETS',c);
  const icons=c.P.map(x=>x[0].split(' ')[0]);
  assert.equal(new Set(icons).size,icons.length,'手动预设图标有重复');
  assert.ok(c.P.some(x=>x[0]==='🍵 休息中')&&c.P.some(x=>x[0]==='🌙 离开'),'休息和离开图标要分开');
});
test('status cloud SVG: every status draws a different icon',()=>{
  const c=vm.createContext({});
  const a=html.indexOf('function stIconSVG'),b=html.indexOf('function xqCloudSVG',a);
  vm.runInContext(html.slice(a,b)+';globalThis.f=stIconSVG',c);
  const ST_L=load(html);
  for(const lang of ['zh','en','de']){
    const svgs=ST_L[lang].map(s=>c.f(s));
    assert.equal(new Set(svgs).size,svgs.length,lang+' 云朵 SVG 有重复');
  }
  assert.notEqual(c.f('🍵 休息中'),c.f('🌙 离开'));
  assert.notEqual(c.f('💤 在睡觉'),c.f('🌙 离开'));
});
test('old status strings from older clients map to the new icons',()=>{
  const c=vm.createContext({});
  const a=html.indexOf('const ST_L='),b=html.indexOf('let stNow',a);
  vm.runInContext('let MYST={txt:"🌙 休息中"};'+html.slice(a,b)+';globalThis.v=stView;globalThis.MYST=MYST',c);
  assert.equal(c.v('🌙 休息中','en'),'🍵 Resting');
  assert.equal(c.v('🌙 离开','en'),'🌙 Away');
  assert.equal(c.v('🏠 和 阿明 一起玩','en'),'🫂 Playing with 阿明');
  assert.equal(c.MYST.txt,'🍵 休息中','自己存的旧预设串要迁移');
});
