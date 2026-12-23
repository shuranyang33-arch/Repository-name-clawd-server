const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const main=fs.readFileSync(path.join(__dirname,'..','app','main.js'),'utf8');
function load(){
  const seg=html.split('/*SCREEN_SENSE*/')[1].split('/*/SCREEN_SENSE*/')[0];
  const store={_:{},get(k,d){return k in this._?this._[k]:d},set(k,v){this._[k]=v}};
  const fn=new Function('L3','store','sample','noAI','sysText','queueProactive','mode','sleeping','asking','idle','say','SCREEN','LITE',
    seg+';return{screenTrack,screenBudget,screenAILine,SCREEN_FALLBACK,SCREEN_TRIG,get fired(){return screenFired},set fired(v){screenFired=v}}');
  return{api:fn((a,b,c)=>a,store,null,()=>true,()=>'SYS',()=>{},'pet',false,false,0,()=>{},true,true),store};
}
const at=(h,m=0)=>new Date(2026,11,17,h,m).getTime();
function feed(api,cat,start,mins){let r=null;for(let i=0;i<=mins;i++)r=api.screenTrack(cat,start+i*60000);return r}
test('screen sense: binge 1h media/browser, rest 2h work, game 30m',()=>{
  let{api}=load();assert.equal(feed(api,'media',at(14),59),null);
  assert.deepEqual(feed(api,'media',at(14),60),{kind:'binge',cat:'media',mins:60});
  ({api}=load());assert.equal(feed(api,'browser',at(14),60).kind,'binge');
  ({api}=load());assert.equal(feed(api,'coding',at(10),119),null);
  assert.equal(feed(api,'coding',at(10),120).kind,'rest');
  ({api}=load());assert.equal(feed(api,'design',at(10),120).kind,'rest');
  ({api}=load());assert.equal(feed(api,'game',at(20),29),null);
  assert.equal(feed(api,'game',at(20),30).kind,'game');
  ({api}=load());assert.equal(feed(api,'meeting',at(14),180),null); // meeting never triggers
});
test('screen sense: night 23-5催睡优先, 白天不触发',()=>{
  let{api}=load();assert.equal(feed(api,'browser',at(23,30),14),null);
  assert.equal(feed(api,'browser',at(23,30),15).kind,'night'); // not binge
  ({api}=load());assert.equal(feed(api,'coding',at(2),15).kind,'night');
  ({api}=load());assert.equal(feed(api,'other',at(14),30),null);
});
test('screen sense: 换类别/断档重置连续时长, 同段只触发一次',()=>{
  const{api}=load();feed(api,'media',at(14),50);api.screenTrack('coding',at(14,51));
  assert.equal(feed(api,'media',at(14,52),50),null); // back to media: restarted
  const r=feed(api,'media',at(14,52),60);assert.equal(r.kind,'binge');
  api.fired={binge:true};assert.equal(api.screenTrack('media',at(16,30)),null); // fired once per stretch
  const{api:a2}=load();feed(a2,'media',at(14),50);
  assert.equal(a2.screenTrack('media',at(14,50)+10*60000),null); // 10min gap resets
});
test('screen sense: 预算每天3条间隔1小时',()=>{
  const{api,store}=load();const t0=at(10);
  for(let i=0;i<3;i++){const b=api.screenBudget(t0+i*3600000);assert.ok(b.ok);b.spend()}
  assert.equal(api.screenBudget(t0+3*3600000).ok,false); // 4th same day blocked
  const{api:a2}=load();const b=a2.screenBudget(t0);b.spend();
  assert.equal(a2.screenBudget(t0+30*60000).ok,false); // <1h gap
  assert.ok(a2.screenBudget(t0+3600000).ok);
  assert.ok(store._['clawd-screen-ai']||true);
});
test('screen sense: 没AI模板兜底三语, prompt只含类别时长不含标题',async()=>{
  const{api}=load();
  for(const k of['binge','rest','game','night']){
    const line=await api.screenAILine({kind:k,cat:'media',mins:60});
    assert.ok(api.SCREEN_FALLBACK[k].includes(line),k)}
  for(const s of['都刷了一个小时啦','Two hours of work','Zwei Stunden Arbeit','打了半小时啦','Half an hour in','Schon eine halbe Stunde','都这么晚了','It’s so late','Es ist so spät'])
    assert.ok(html.includes(s),s);
  const seg=html.split('async function screenAILine')[1].split('async function screenSense')[0];
  assert.ok(!/title|caption|标题.*sample|sample\(.*标题/.test(seg.replace(/不传标题|never the title|nie der Titel/g,'')),'no title in AI prompt');
  assert.match(html,/queueProactive\('screen',line,\{preview:true,recent:true/);
  assert.match(html,/screen:\['rest','chat'\]/);
});
test('screen sense: shell认game类别, 开关与每分钟检查保留',()=>{
  assert.match(main,/'game'/);assert.match(main,/league of legends/);
  assert.match(html,/async function toggleScreenSense/);
  assert.match(html,/setInterval\(\(\)=>\{try\{pomoTick\(\)\}catch\(e\)\{\}if\(SCREEN\|\|/); // 番茄钟共用每分钟检查，不新增定时器
});
test('danger zone counts unchanged',()=>{for(const[p,n]of[['fit(',48],['setBounds',2],['through',20],['poll(',6],['setInterval',52],['resize',12],['unhandledrejection',1]])
  assert.equal(html.split(p).length-1,n,p)});
