const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const server=fs.readFileSync(path.join(__dirname,'..','server.js'),'utf8');
const market=html.slice(html.indexOf('const LIFE_STOCKS='),html.indexOf('function lifeMarketSetEnabled'));
const view=html.slice(html.indexOf('const lifeMarketAmounts='),html.indexOf('function lifeRefreshMarketUI'));
function setup(coins=1000000){
  const el=(tag,className='',text='')=>({tag,className,textContent:text,children:[],dataset:{},append(...c){this.children.push(...c)},appendChild(c){this.children.push(c);return c},addEventListener(){}});
  const sent=[];
  const ctx={LIFE:{on:true,market:{p:{kelp:10},h:{},pos:{},at:Date.now(),s:Math.floor(Date.now()/120000)}},HM:{coins},L3:(...a)=>a[0],T:x=>x,el,PNAME:'小钳一号',
    room:{_request:o=>{sent.push(o);return Promise.resolve({ok:true})}},
    document:{createElement:t=>el(t)},lifeMarketChart:()=>el('svg'),lifeRefreshMarketUI(){},saveLife(){},saveHome(){},homeRefresh(){},lifeRemember(){},moment(){},
    store:{get:(k,d)=>d,set(){}},say:m=>{ctx.message=m},sent};
  vm.createContext(ctx);vm.runInContext(market+view,ctx);ctx.getNews=()=>vm.runInContext('MKT_NEWS',ctx);return ctx}
const puts=c=>c.sent.filter(x=>x.t==='mktNewsPut');

test('small trades stay off the paper; cumulative milestones 1万/5万/10万 announce',()=>{
  const c=setup();
  assert.equal(c.mktReport('kelp',9999),null);assert.equal(puts(c).length,0);
  let p=c.mktReport('kelp',1);assert.deepEqual({...p},{kind:'win',stock:'kelp',amt:10000,cum:1});
  assert.equal(c.mktReport('kelp',9999),null);
  assert.equal(c.mktReport('kelp',30000).amt,30000); // single >=1万 announces as single
  // cum win now 49999; +1 crosses 5万 milestone
  p=c.mktReport('kelp',1);assert.deepEqual({...p},{kind:'win',stock:'kelp',amt:50000,cum:1});
  for(let i=0;i<5;i++)assert.equal(c.mktReport('kelp',9999),null); // 99995, no 2万-style milestones
  p=c.mktReport('kelp',5);assert.equal(p.amt,100000);assert.equal(p.cum,1);
  assert.equal(c.mktMilestone(199999,200000),200000);
  assert.equal(c.mktMilestone(499999,500000),500000);
  assert.equal(c.mktMilestone(999999,1000000),1000000);
  assert.equal(c.mktMilestone(10000,49999),0);
});

test('single big win/loss and liquidation announce; losses have own cumulative',()=>{
  const c=setup();
  assert.deepEqual({...c.mktReport('pearl',12345)},{kind:'win',stock:'pearl',amt:12345,cum:0});
  assert.deepEqual({...c.mktReport('pearl',-20000)},{kind:'loss',stock:'pearl',amt:20000,cum:0});
  assert.deepEqual({...c.mktReport('xq',-30000,'liq')},{kind:'liq',stock:'xq',amt:30000,cum:0});
  assert.equal(puts(c).length,3);assert.equal(puts(c)[0].name,'小钳一号');
  const c2=setup();c2.mktReport('kelp',-9999);const p=c2.mktReport('kelp',-1);
  assert.deepEqual({...p},{kind:'loss',stock:'kelp',amt:10000,cum:1});
});

test('sell / close / liquidation paths report through mktReport',()=>{
  assert.match(html,/if\(side==='sell'\)try\{mktReport\(id,profit\)\}/);
  assert.match(html,/const profit=pay-Math\.round\(x\.margin\);try\{mktReport\(x\.id,profit\)\}/);
  assert.match(html,/mktReport\(x\.id,-x\.margin,'liq'\)/);
});

test('paper list cleans, dedupes, caps at 20, text is trilingual-shaped',()=>{
  const c=setup();
  c.mktNewsSet([{t:2,name:'甲',kind:'win',stock:'kelp',amt:50000,cum:1},{t:2,name:'甲',kind:'win',stock:'kelp',amt:50000,cum:1},
    {t:3,name:'乙',kind:'liq',stock:'xq',amt:9999},{t:4,name:'丙',kind:'win',stock:'nope',amt:50000},null]);
  assert.equal(c.getNews().length,1);
  assert.match(c.mktNewsText(c.getNews()[0]),/甲 累计赚了 🐚50000/);
  for(let i=0;i<30;i++)c.mktNewsAdd({t:100+i,name:'n'+i,kind:'loss',stock:'mail',amt:10000+i});
  assert.equal(c.getNews().length,20);
  for(const s of ['📰 海鲜小报','📰 Seafood Gazette','📰 Meeresfrüchte-Blatt','累计赚了','in total','insgesamt','爆仓','liquidated','liquidiert'])
    assert.ok(html.includes(s),s);
});

test('market view shows the little paper at the top of expanded area',()=>{
  const c=setup();c.mktNewsSet([{t:1,name:'小钳一号',kind:'win',stock:'kelp',amt:50000,cum:0}]);
  const root={children:[],appendChild(x){this.children.push(x);return x}};c.lifeMarketView(root);
  const texts=[];(function walk(x){if(x.textContent)texts.push(x.textContent);(x.children||[]).forEach(walk)})(root.children[0]);
  assert.ok(texts.some(t=>t.includes('📰 海鲜小报')));
  assert.ok(texts.some(t=>t.includes('小钳一号 靠海藻科技赚了 🐚50000')));
});

test('server stores last 20, cleans, rate-limits, broadcasts, serves list',()=>{
  assert.match(server,/const MKT_NEWS = new PMap\('mktnews'\)/);
  assert.match(server,/amt < min/);assert.match(server,/kind === 'lotto' \? 1 : kind === 'scratch' \? 1500/); // 彩票中3起全通告、刮刮乐大奖1500起、股票/轮盘满10000
  assert.match(server,/while \(ks\.length > 20\) MKT_NEWS\.delete/);
  assert.match(server,/r\.n >= 10 \|\| now - r\.last < 60000/);
  assert.match(server,/topic: 'mktNews', data: item/);
  assert.match(server,/m\.t === 'mktNewsGet'/);
  assert.match(server,/MKT_STOCKS\.has\(v\.stock\)/);
  assert.match(html,/room\.on\('mktNews'/);
  assert.match(html,/t:'mktNewsGet'/);
});

test('danger zone counts unchanged',()=>{for(const [p,n] of [['fit(',42],['setBounds',2],['through',20],['poll(',6],['setInterval',52],['resize',12],['unhandledrejection',1]])
  assert.equal(html.split(p).length-1,n,p)});
