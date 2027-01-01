const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const phone=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
const server=fs.readFileSync(path.join(__dirname,'..','server.js'),'utf8');
const admin=fs.readFileSync(path.join(__dirname,'..','admin.html'),'utf8');
const market=html.slice(html.indexOf('const LIFE_STOCKS='),html.indexOf('function lifeMarketSetEnabled'));
function setup(coins=100000){
  const el=(tag,className='',text='')=>({tag,className,textContent:text,children:[],dataset:{},append(...c){this.children.push(...c)},appendChild(c){this.children.push(c);return c},addEventListener(){}});
  const ctx={LIFE:{on:true,market:{p:{},h:{},pos:{},at:Date.now(),s:Math.floor(Date.now()/120000)}},HM:{coins},L3:(...a)=>a[0],T:x=>x,el,
    document:{createElement:t=>el(t)},lifeMarketChart:()=>el('svg'),lifeRefreshMarketUI(){},saveLife(){},saveHome(){},homeRefresh(){},lifeRemember(){},moment(){},
    store:{get:(k,d)=>d,set(){}},say:m=>{ctx.message=m}};
  vm.createContext(ctx);vm.runInContext(market+';Object.assign(globalThis,{LIFE_STOCKS,bkEvent,lifeStockState,lifeStockPrice,lifeStockName,tradeFee,LEV_RATE})',ctx);return ctx}
// 找一个确定的破产事件
function findBust(c){for(const[id]of c.LIFE_STOCKS)for(let e=0;e<40;e++){const t0=c.bkEvent(id,e);if(t0!=null)return{id,t0}}throw new Error('no bust')}

test('bankruptcy: 2-day slide to near zero, 2 days delisted at 0, then pricier new company',()=>{
  const c=setup();const{id,t0}=findBust(c);const LEN=id==='kelp'&&t0<14995440?773:1440; /* 海带动力 2026-12-28 提前上市，其他照旧空两天 */const base=c.LIFE_STOCKS.find(x=>x[0]===id)[2];
  assert.equal(c.lifeStockState(id,t0-1441).phase,'ok');
  assert.equal(c.lifeStockState(id,t0-1440).phase,'distress');
  assert.equal(c.lifeStockState(id,t0-720).phase,'distress'); // 预警期 2 天，中途还在滑
  assert.ok(c.lifeStockPrice(id,t0-720)>Math.max(1,base*.1),'halfway through warning still sellable: '+c.lifeStockPrice(id,t0-720));
  assert.ok(c.lifeStockPrice(id,t0-1)<=Math.max(1,base*.1),'slides near zero: '+c.lifeStockPrice(id,t0-1));
  assert.equal(c.lifeStockState(id,t0).phase,'gone');
  assert.equal(c.lifeStockPrice(id,t0),0);assert.equal(c.lifeStockPrice(id,t0+LEN-1),0);
  const after=c.lifeStockState(id,t0+LEN);
  assert.equal(after.phase,'ok');assert.equal(after.gen,c.lifeStockState(id,t0).gen+1);
  // 新公司名字不同（三语都不同）且是高价股：均价明显高于原发行价
  const n0=c.lifeStockName(id,t0-1441),n1=c.lifeStockName(id,t0+LEN);
  assert.notEqual(n0[0],n1[0]);assert.notEqual(n0[1],n1[1]);assert.notEqual(n0[2],n1[2]);
  let sum=0,n=0;for(let s=t0+LEN;s<t0+LEN+720*30;s+=12){const p=c.lifeStockPrice(id,s);if(p){sum+=p;n++}}
  assert.ok(sum/n>base*1.3,'new listing pricier: avg '+(sum/n).toFixed(1)+' vs base '+base);
});
test('bankruptcy is rare: a few per year across all stocks, not every week',()=>{
  const c=setup();let ev=0;for(const[id]of c.LIFE_STOCKS)for(let e=1;e<19;e++)if(c.bkEvent(id,e)!=null)ev++;
  assert.ok(ev>=1&&ev<=8,'events in ~1y: '+ev);
});
test('settlement: holdings wiped, long margin gone, short paid in full',()=>{
  const c=setup();const{id,t0}=findBust(c);const gen=c.lifeStockState(id,t0).gen;
  c.lifeMarketEnsure();const m=c.LIFE.market;
  m.pos[id]={n:100,c:5000,g:gen};
  m.lev=[{id,side:'long',n:100,entry:50,lev:5,margin:1000,debt:4000,g:gen,at:1,lastInt:1},
         {id,side:'short',n:100,entry:50,lev:5,margin:1000,debt:0,g:gen,at:1,lastInt:1}];
  const coins0=c.HM.coins;
  c.bustCheck(t0*120000+1000);
  assert.equal(m.pos[id].n,0);assert.equal(m.pos[id].c,0);
  assert.equal(m.lev.length,0);
  assert.equal(c.HM.coins,coins0+1000+5000); // 做空拿回本金+开仓市值
  // 离线错过整个退市期，回来换了新公司也要结算旧单
  m.pos[id]={n:10,c:500,g:gen};
  c.bustCheck((t0+2000)*120000);
  assert.equal(m.pos[id].n,0);
});
test('balance: flat fee, interest 0.8%, tip ~55%',()=>{
  const c=setup();
  assert.equal(c.tradeFee(100),0);assert.equal(c.tradeFee(10000),30);
  assert.equal(c.tradeFee(700000),2100,'flat fee, no big-trade surcharge');
  assert.equal(c.LEV_RATE,.008);
  assert.match(html,/tipreal'\+day,count\)<\.55/);assert.match(phone,/tipreal'\+day,count\)<\.55/);
  assert.match(phone,/tradeFee=amt=>Math\.floor/);
});
test('server synthesizes bust/ipo gazette items; admin shows future 24h with hi/lo times',()=>{
  assert.match(server,/kind: 'bust'/);assert.match(server,/kind: 'ipo'/);
  assert.match(server,/futHiAt/);assert.match(server,/未来 24 小时（仅后台/);
  assert.match(admin,/未来 24 小时/);assert.match(admin,/futHi/);assert.match(admin,/最高/);assert.match(admin,/最低/);
  assert.ok(!html.includes('pctFut')&&!phone.includes('pctFut'),'future chart admin-only');
});

test('volatility gentler: daily p5/p95 within -35%/+45%, median near 0, still lively',()=>{
  const c=setup();const rets=[];const s0=14981040-720*400;
  for(const[id]of c.LIFE_STOCKS)for(let s=s0;s<s0+720*360;s+=60){const a=c.lifeStockPrice(id,s);if(a>0)rets.push(c.lifeStockPrice(id,s+720)/a-1)}
  rets.sort((a,b)=>a-b);const q=p=>rets[Math.floor(p*rets.length)];
  assert.ok(q(.05)>-.35&&q(.05)<-.2,'p5 '+q(.05));assert.ok(q(.95)<.45&&q(.95)>.25,'p95 '+q(.95));
  assert.ok(Math.abs(q(.5))<.05,'median '+q(.5));
  assert.match(phone,/BK_SLIDE=1440/);assert.match(server,/t0 - 1440/);
});
test('danger zone counts unchanged',()=>{for(const[p,n]of[['fit(',48],['setBounds',2],['through',20],['poll(',6],['setInterval',52],['resize',12],['unhandledrejection',1]])
  assert.equal(html.split(p).length-1,n,p)});

test('holder gets one proactive warning when a stock starts sliding; not when asleep, not without shares, not at zero',()=>{
  const c=setup();const kv={};c.store={get:(k,d)=>k in kv?kv[k]:d,set:(k,v)=>{kv[k]=v}};c.mode='pet';c.sleeping=false;c.message='';
  vm.runInContext('globalThis.bkWarn=bkWarn',c);c.lifeMarketEnsure();
  assert.match(html,/setInterval\(\(\)=>\{if\(\$\('lifeMarket'\)\)lifeMarketTick\(true\);try\{if\(LIFE\.on\)bkWarn\(\)/); // 股市没打开也会提醒
  const t0=c.bkEvent('coral',0),at=(t0-1400)*120000,m=c.LIFE.market;
  assert.equal(c.bkWarn(at),false); // 没持仓不打扰
  m.pos.coral={n:12,c:200,g:0};
  assert.equal(c.bkWarn((t0-1500)*120000),false); // 还没开始滑
  c.sleeping=true;assert.equal(c.bkWarn(at),false);c.sleeping=false;
  assert.equal(c.bkWarn(at),true);assert.match(c.message,/珊瑚地产要破产啦.*12 股/);
  assert.equal(c.bkWarn(at+120000),false); // 同一次只说一遍
  delete kv['clawd-bkwarn'];assert.equal(c.lifeStockPrice('coral',t0-1),0);assert.equal(c.bkWarn((t0-1)*120000),false);
});
test('小钳股票不破产：接着现价慢慢涨回来，三份代码同价',()=>{
  const c=setup(),R=14990100;
  const a=c.lifeStockPrice('xq',R-1),b=c.lifeStockPrice('xq',R);assert.ok(Math.abs(a-b)/a<.06,a+' -> '+b);
  for(let s=R;s<R+720*200;s+=97){assert.equal(c.lifeStockState('xq',s).phase,'ok');assert.ok(c.lifeStockPrice('xq',s)>0)}
  const avg=(x,y)=>{let t=0,n=0;for(let s=x;s<y;s+=7){t+=c.lifeStockPrice('xq',s);n++}return t/n};
  assert.ok(avg(R+5040,R+5760)>avg(R,R+720)*2.5);
  const i=server.indexOf('const ADM_STOCKS'),sc={};vm.createContext(sc);vm.runInContext(server.slice(server.indexOf('const BK_T0 ='),server.indexOf('function bkNews('))+server.slice(i,server.indexOf('function admStocks('))+';Object.assign(globalThis,{admStockPrice})',sc);
  const pc={LIFE_STOCKS:c.LIFE_STOCKS,LIFE_NAMES:{}};vm.createContext(pc);vm.runInContext(phone.slice(phone.indexOf('const LIFE_SLOT=120000'),phone.indexOf('const MKI=LANG'))+';Object.assign(globalThis,{lifeStockPrice})',pc);
  for(const[id]of c.LIFE_STOCKS)for(let s=R-900;s<R+20000;s+=311){const p=c.lifeStockPrice(id,s);assert.equal(sc.admStockPrice(id,s),p,id+s);assert.equal(pc.lifeStockPrice(id,s),p,id+s)}
  for(const d of[-1,0,720,1440,2880,4320,5040])console.log('第',d/720,'天',c.lifeStockPrice('xq',R+d));
});
