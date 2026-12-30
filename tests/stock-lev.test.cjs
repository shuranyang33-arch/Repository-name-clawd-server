const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const market=html.slice(html.indexOf('const LIFE_STOCKS='),html.indexOf('function lifeMarketSetEnabled'));
const view=html.slice(html.indexOf('const lifeMarketAmounts='),html.indexOf('function lifeRefreshMarketUI'));
function setup(coins=10000){
  const el=(tag,className='',text='')=>({tag,className,textContent:text,children:[],dataset:{},append(...c){this.children.push(...c)},appendChild(c){this.children.push(c);return c},addEventListener(){}});
  const ctx={LIFE:{on:true,market:{p:{kelp:10},h:{},pos:{},at:Date.now(),s:Math.floor(Date.now()/120000)}},HM:{coins},L3:(...a)=>a[0],T:x=>x,el,
    document:{createElement:t=>el(t)},lifeMarketChart:()=>el('svg'),lifeRefreshMarketUI(){},saveLife(){},saveHome(){},homeRefresh(){},lifeRemember(){},moment(){},
    store:{get:(k,d)=>d,set(){}},say:m=>{ctx.message=m}};
  vm.createContext(ctx);vm.runInContext(market+view,ctx);return ctx}
test('leverage long: margin, profit on close',()=>{const c=setup();c.lifeLevTrade('kelp','long',100,10);
  assert.equal(c.HM.coins,10000-103); // 保证金100+手续费3assert.equal(c.LIFE.market.lev.length,1);
  c.LIFE.market.p.kelp=11;c.lifeLevClose(0);assert.equal(c.HM.coins,10000-103+200)});
test('short profits when price falls, loses when rises',()=>{const c=setup();c.lifeLevTrade('kelp','short',100,5);
  assert.equal(c.HM.coins,10000-203);c.LIFE.market.p.kelp=8;c.lifeLevClose(0);assert.equal(c.HM.coins,10000-203+400)});
test('liquidation wipes margin',()=>{const c=setup();c.lifeLevTrade('kelp','long',100,10);
  c.LIFE.market.p.kelp=9;c.levCheck();assert.equal(c.LIFE.market.lev.length,0);assert.equal(c.HM.coins,9897)});
test('short liquidation on rise',()=>{const c=setup();c.lifeLevTrade('kelp','short',100,10);
  c.LIFE.market.p.kelp=11;c.levCheck();assert.equal(c.LIFE.market.lev.length,0)});
test('daily interest on borrowed shells',()=>{const c=setup();c.lifeLevTrade('kelp','long',100,10);
  const debt0=c.LIFE.market.lev[0].debt;c.levCheck(Date.now()+90000000);const x=c.LIFE.market.lev[0];
  assert.ok(x.debt>debt0);assert.equal(Math.round((x.debt-debt0)*100)/100,Math.round(debt0*.008*100)/100)});
test('insider tip: price rises with purchases, ~55% true over many days',()=>{const c=setup(1000000);
  const p0=c.lifeTipPrice();const t=c.lifeTipBuy();assert.ok(t&&t.id);assert.ok(c.lifeTipPrice()>p0);
  let real=0;for(let d=0;d<200;d++){const now=new Date(2026,0,1+d,12).getTime(),tip=c.lifeTipBuy(now),slot=Math.floor(now/120000);
    const trueUp=c.lifeStockPrice(tip.id,slot+720)>=c.lifeStockPrice(tip.id,slot);if(tip.up===trueUp)real++}
  assert.ok(real>90&&real<150,'real='+real)});
test('Shell Street stocks block: header pinned+pnl, pinned first, big chart always shown, no blank fold',()=>{const c=setup();
  const root={children:[],appendChild(x){this.children.push(x);return x}};c.lifeMarketView(root);
  const panel=root.children[0];assert.notEqual(panel.tag,'details');
  const findAll=(n,cls,out=[])=>{if((n.className||'').startsWith(cls))out.push(n);for(const k of n.children||[])findAll(k,cls,out);return out};
  const txt=n=>(n.textContent||'')+(n.children||[]).map(txt).join(' ');
  const hero=findAll(panel,'market-hero')[0];assert.match(txt(hero),/🐚/);assert.match(txt(hero),/盈亏/); // 余额和总盈亏只在最上面出现一次
  assert.match(txt(panel).slice(0,400),/📌/); // 置顶那只写在股票栏标题上
  const stocks=findAll(panel,'market-stock').filter(n=>n.tag==='section');assert.equal(stocks.length,5);
  const headTxt=st=>st.children[0].children.map(x=>x.textContent).join(' ');
  assert.match(headTxt(stocks[0]),/📌/); // 置顶在最前
  for(const st of stocks){assert.match(headTxt(st),/🐚 \d+/);assert.match(headTxt(st),/%/);
    assert.equal(findAll(st,'market-chartwrap').length,1); // 大走势图常显
    assert.equal(findAll(st,'hb chart-toggle').length,0)} // 没有单独收起走势图
  assert.ok(html.includes('.market-chart{display:block;width:100%;height:62px')); // 恢复之前的大图
  assert.ok(!html.includes('.market-stock .market-chart{height:36px}'));
  assert.ok(!html.includes('lifeMarketChartOff'))});
test('danger zone counts unchanged',()=>{for(const [p,n] of [['fit(',48],['setBounds',2],['through',20],['poll(',6],['setInterval',52],['resize',12],['unhandledrejection',1]])
  assert.equal(html.split(p).length-1,n,p)});
