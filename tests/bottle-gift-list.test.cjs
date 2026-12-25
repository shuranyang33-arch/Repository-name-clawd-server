const fs=require('fs'),path=require('path'),assert=require('assert'),vm=require('vm');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
let n=0;const t=(name,fn)=>{fn();n++;console.log('ok',name)};

t('漂流瓶放作品：自己的作品全列出来，不只最近几件',()=>{
  assert(!html.includes('opts.length<11'),'不能再有件数上限把旧作品藏起来');
  const a=html.indexOf("const opts=[];[3,10,30]");
  const b=html.indexOf("const v=await choose(T('瓶子里放什么？",a);
  assert(a>=0&&b>a,'找不到瓶子里放什么的选项组装代码');
  const ITEMS=[];
  for(let i=0;i<30;i++)ITEMS.push({mine:true,n:'作品'+i,k:'h',u:'u'+i});
  for(let i=0;i<5;i++)ITEMS.push({mine:false,n:'别人的'+i,k:'h',u:'x'+i});
  const ctx=vm.createContext({ITEMS,HM:{coins:100},T:s=>s,say:()=>{}});
  vm.runInContext('(function(){'+html.slice(a,b)+';globalThis.__opts=opts})()',ctx);
  const opts=ctx.__opts;
  assert.equal(opts.filter(o=>String(o.value).startsWith('i')).length,30,'30 件自己的作品要全在列表里');
  assert(!opts.some(o=>o.label.includes('别人的')),'别人的作品不能混进来');
  assert.equal(opts[opts.length-1].pin,true,'算了要钉在列表下面，不用滚到底');
});

t('多选项弹窗列表限高滚动，不会撑出屏幕',()=>{
  const m=html.match(/#ask \.row\.many\{([^}]*)\}/);
  assert(m,'找不到 #ask .row.many 样式');
  assert(/max-height:\d+px/.test(m[1]),'列表要限高: '+m[1]);
  assert(m[1].includes('overflow-y:auto'),'列表要能上下滚: '+m[1]);
});

t('choose 支持 pin 按钮区，每次打开滚动回顶部',()=>{
  assert(html.includes('<div class="row pin" hidden></div>'),'弹窗要有 pin 按钮区');
  assert(html.includes('#ask .row.pin[hidden]{display:none}'));
  assert(html.includes('row.scrollTop=0'),'每次打开列表要从头看');
  assert(html.includes('if(o.pin){pin.hidden=false;pin.appendChild(b)}else row.appendChild(b)'));
});
console.log(n+' passed');
