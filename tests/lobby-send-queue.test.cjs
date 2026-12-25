const fs=require('fs'),path=require('path'),assert=require('assert'),vm=require('vm');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
let n=0;const t=async(name,fn)=>{await fn();n++;console.log('ok',name)};

const a=html.indexOf('let gPend=[]');
const b=html.indexOf('/* 群聊里的小螃蟹',a);
assert(a>=0&&b>a,'找不到大厅发送排队代码');
const code=html.slice(a,b);

function makeCtx(){
  const sent=[],bubbles=[],timers=[];
  const ctx={
    q:{value:'',style:{}},
    atMap:{},GRP:{id:''},PNAME:'小钳',LOOK:{},
    closeAt:()=>{},L3:(zh)=>zh,
    bubble:(role,text)=>bubbles.push(text),
    setTimeout:(fn,ms)=>{timers.push(fn);return timers.length},
    online:true,
    room:{emit:async(topic,d)=>{if(!ctx.online)throw new Error('offline');sent.push(d.t)}},
  };
  vm.createContext(ctx);
  vm.runInContext(code+';globalThis.__sendGroup=sendGroup;globalThis.__gPend=()=>gPend;globalThis.__flush=gPendFlush',ctx);
  return {ctx,sent,bubbles,timers};
}
const tick=()=>new Promise(r=>setImmediate(r));

(async()=>{
  await t('大厅断线时消息排队不丢，连上按顺序自动发，只提示一次',async()=>{
    const {ctx,sent,bubbles,timers}=makeCtx();
    ctx.online=false;
    await ctx.__sendGroup('第一条');
    await ctx.__sendGroup('第二条');
    assert.deepEqual(sent,[],'断线时不该发出');
    assert.equal(ctx.__gPend().length,2,'两条都要留着');
    assert.equal(bubbles.length,1,'只提示一次，别刷屏: '+bubbles.join('|'));
    assert(bubbles[0].includes('连上自动发'),'提示要说清连上自动发');
    assert(!bubbles.join('').includes('互动权限'),'不能再报没有互动权限');
    ctx.online=true;
    timers.splice(0).forEach(fn=>fn());
    await tick();await tick();
    assert.deepEqual(sent,['第一条','第二条'],'连上后按顺序发');
    assert.equal(ctx.__gPend().length,0,'发完队列清空');
  });

  await t('在线时大厅消息直接发，不进队列',async()=>{
    const {ctx,sent,bubbles}=makeCtx();
    await ctx.__sendGroup('在吗');
    assert.deepEqual(sent,['在吗']);
    assert.equal(ctx.__gPend().length,0);
    assert.equal(bubbles.length,0,'正常发送不该弹提示');
  });

  await t('排超过 3 分钟还没连上才放弃，并明说没发出去',async()=>{
    const {ctx,sent,bubbles,timers}=makeCtx();
    ctx.online=false;
    await ctx.__sendGroup('等太久了');
    ctx.__gPend()[0].at-=200000;
    ctx.online=true;
    timers.splice(0).forEach(fn=>fn());
    await tick();await tick();
    assert.deepEqual(sent,[],'过期的不该再发');
    assert.equal(ctx.__gPend().length,0);
    assert(bubbles.some(x=>x.includes('没发出去')&&x.includes('等太久了')),'要明说哪条没发出去: '+bubbles.join('|'));
  });

  console.log(n+' passed');
})().catch(e=>{console.error(e);process.exit(1)});
