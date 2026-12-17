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
  assert.equal(c.HM.coins,10000-100);assert.equal(c.LIFE.market.lev.length,1);
  c.LIFE.market.p.kelp=11;c.lifeLevClose(0);assert.equal(c.HM.coins,10000-100+200)});
test('short profits when price falls, loses when rises',()=>{const c=setup();c.lifeLevTrade('kelp','short',100,5);
  assert.equal(c.HM.coins,10000-200);c.LIFE.market.p.kelp=8;c.lifeLevClose(0);assert.equal(c.HM.coins,10000-200+400)});
test('liquidation wipes margin',()=>{const c=setup();c.lifeLevTrade('kelp','long',100,10);
  c.LIFE.market.p.kelp=9;c.levCheck();assert.equal(c.LIFE.market.lev.length,0);assert.equal(c.HM.coins,9900)});
test('short liquidation on rise',()=>{const c=setup();c.lifeLevTrade('kelp','short',100,10);
  c.LIFE.market.p.kelp=11;c.levCheck();assert.equal(c.LIFE.market.lev.length,0)});
test('daily interest on borrowed shells',()=>{const c=setup();c.lifeLevTrade('kelp','long',100,10);
  const debt0=c.LIFE.market.lev[0].debt;c.levCheck(Date.now()+90000000);const x=c.LIFE.market.lev[0];
  assert.ok(x.debt>debt0);assert.equal(Math.round((x.debt-debt0)*100)/100,Math.round(debt0*.005*100)/100)});
test('insider tip: price rises with purchases, ~60% true over many days',()=>{const c=setup(1000000);
  const p0=c.lifeTipPrice();const t=c.lifeTipBuy();assert.ok(t&&t.id);assert.ok(c.lifeTipPrice()>p0);
  let real=0;for(let d=0;d<200;d++){const now=new Date(2026,0,1+d,12).getTime(),tip=c.lifeTipBuy(now),slot=Math.floor(now/120000);
    const trueUp=c.lifeStockPrice(tip.id,slot+720)>=c.lifeStockPrice(tip.id,slot);if(tip.up===trueUp)real++}
  assert.ok(real>90&&real<150,'real='+real)});
test('Shell Street stocks block: header pinned+pnl, pinned first, small chart foldable, no blank fold',()=>{const c=setup();
  const root={children:[],appendChild(x){this.children.push(x);return x}};c.lifeMarketView(root);
  const panel=root.children[0];assert.notEqual(panel.tag,'details');
  const head=panel.children[0];assert.match(head.children[0].textContent,/贝壳街/);
  assert.match(head.children[1].textContent,/📌/);assert.match(head.children[1].textContent,/🐚/);assert.match(head.children[1].textContent,/盈亏/);
  const findAll=(n,cls,out=[])=>{if((n.className||'').startsWith(cls))out.push(n);for(const k of n.children||[])findAll(k,cls,out);return out};
  const stocks=findAll(panel,'market-stock').filter(n=>n.tag==='section');assert.equal(stocks.length,5);
  const headTxt=st=>st.children[0].children.map(x=>x.textContent).join(' ');
  assert.match(headTxt(stocks[0]),/📌/); // 置顶在最前
  for(const st of stocks){assert.match(headTxt(st),/🐚 \d+/);assert.match(headTxt(st),/%/);
    assert.equal(findAll(st,'market-chartwrap').length,1); // 走势图在，可折
    assert.ok(findAll(st,'hb chart-toggle').length===1)}
  // 点折走势：只折图，不折整块
  const btn=findAll(stocks[0],'hb chart-toggle')[0];btn.onclick();
  const root2={children:[],appendChild(x){this.children.push(x);return x}};c.lifeMarketView(root2);
  const stocks2=findAll(root2.children[0],'market-stock').filter(n=>n.tag==='section');
  assert.match(findAll(stocks2[0],'market-chartwrap')[0].className,/off/);
  assert.equal(stocks2.length,5)});
test('danger zone counts unchanged',()=>{for(const [p,n] of [['fit(',40],['setBounds',2],['through',19],['poll(',5],['setInterval',50],['resize',9],['unhandledrejection',0]])
  assert.equal(html.split(p).length-1,n,p)});
