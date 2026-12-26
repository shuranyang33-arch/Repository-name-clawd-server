const fs=require('fs'),path=require('path'),assert=require('assert');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
let n=0;const t=(name,fn)=>{fn();n++;console.log('ok',name)};
t('找功能搜索框一直显示，不收进放大镜',()=>{
  assert(!/#featbar\{display:none\}/.test(html),'featbar 不能 display:none');
  assert(html.includes('#featbar{display:block}'));
  assert(html.includes('id="featq"'));
});
t('右上角不再放重复的放大镜，只留搜索框',()=>{
  assert(!html.includes('findb'));
});
t('点名字能打开「小钳的一天」：标题栏抓住鼠标后把点击补给名字，拖动不算点',()=>{
  assert(html.includes("ttlTap=e.target.closest('#ttl')?s0:null"));
  assert(html.includes("if(tap)$('ttl').onclick(e)"));
});
console.log(n+' passed');
