const fs=require('fs'),path=require('path'),assert=require('assert');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
let n=0;const t=(name,fn)=>{fn();n++;console.log('ok',name)};
t('设置通用顶部显示版本号',()=>{
  const gen=html.slice(html.indexOf('function generalMenu'),html.indexOf('function settingsMenu'));
  assert(gen.includes('小钳版本'));
  assert(gen.includes('appVer()'));
  assert(gen.indexOf('小钳版本')<gen.indexOf('新手教程'));
});
t('版本号来自外壳单一来源',()=>{
  assert(html.includes("window.lite.version"));
  assert(!/小钳版本[^']*1\.\d+\.\d+/.test(html));
});
t('网页版有兜底文案三语',()=>{
  assert(html.includes("L3('网页版','web version','Webversion')"));
});
console.log(n+' passed');
