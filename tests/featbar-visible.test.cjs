const fs=require('fs'),path=require('path'),assert=require('assert');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
let n=0;const t=(name,fn)=>{fn();n++;console.log('ok',name)};
t('找功能搜索框一直显示，不收进放大镜',()=>{
  assert(!/#featbar\{display:none\}/.test(html),'featbar 不能 display:none');
  assert(html.includes('#featbar{display:block}'));
  assert(html.includes('id="featq"'));
});
t('放大镜点一下聚焦搜索框，不会把搜索框藏起来',()=>{
  const line=html.split('\n').find(l=>l.includes("$('findb').onclick"));
  assert(line&&line.includes("$('featq').focus()"),line);
  assert(!line.includes('toggle'),line);
});
console.log(n+' passed');
