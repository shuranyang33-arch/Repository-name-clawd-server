const test=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const root=path.join(__dirname,'..');
const d=fs.readFileSync(path.join(root,'clawd2','index.html'),'utf8');
const m=fs.readFileSync(path.join(root,'mobile.html'),'utf8');
const DAY=86400000,NOW=1800000000000;

function babyLogic(){
  const code=d.slice(d.indexOf('/*BABYLOGIC*/'),d.indexOf('/*/BABYLOGIC*/'));
  const ctx=vm.createContext({});vm.runInContext(code+'\nglobalThis.api={babyStageAt,babyReady,babyConsent,babyAskDue,babyWearLook,BABY_DAYS};',ctx);
  return ctx.api}
function mergeSaveOf(html){
  const code=html.slice(html.indexOf('/*SAVEMERGE*/'),html.indexOf('/*/SAVEMERGE*/'));
  const ctx=vm.createContext({console});vm.runInContext(code+'\nglobalThis.api={mergeSave};',ctx);
  return ctx.api.mergeSave}
const save=extra=>({v:1,profile:{pname:'小钳',pers:'friendly',aff:0},
  home:{coins:0,pocket:0,pocketLog:[],inv:{},unl:5,slots:[]},
  life:{on:true,mem:[],reports:[],market:{pos:{},lev:[],newsCum:{win:0,loss:0}}},
  hist:[],mom:[],plaza:[],friends:{},fond:{},...extra});
const baby={name:'小泡泡',pers:'genki',bornAt:NOW,ua:NOW,by:'abcdefgh',pn:'团子',owner:'江月',c:'#d97757',stageSeen:0};

test('baby: only 2 days together, no playtime requirement',()=>{
  const {babyReady,BABY_DAYS}=babyLogic();
  assert.equal(BABY_DAYS,2);
  assert.equal(babyReady({qlAt:NOW-30*DAY},false,NOW),false); // 没在一起
  assert.equal(babyReady({n:200,plays:60},true,NOW),false);   // 没记在一起时间
  assert.equal(babyReady({qlAt:NOW-1*DAY,plays:99},true,NOW),false); // 天数不够，玩再多也不行
  assert.equal(babyReady({qlAt:NOW-2*DAY,plays:0},true,NOW),true);   // 满 2 天就达标，不看次数
  assert.equal(babyReady({qlAt:NOW-30*DAY},true,NOW),true);
});

test('baby: owner choice — no consent no birth, agree births, later waits a day',()=>{
  const {babyConsent,babyAskDue}=babyLogic();
  const entry={qlAt:NOW-3*DAY},by='abcdefgh';
  // 满 2 天但主人没同意：不能生，只能问
  assert.equal(babyConsent(null,by),false);
  assert.equal(babyConsent({by,st:'ask',nextAt:NOW+DAY,ua:NOW},by),false);
  assert.equal(babyAskDue(entry,true,null,by,NOW),true); // 还没问过，该问了
  // 同意才生；同意的是别人不算
  assert.equal(babyConsent({by,st:'yes',ua:NOW},by),true);
  assert.equal(babyConsent({by:'zzzzzzzz',st:'yes',ua:NOW},by),false);
  assert.equal(babyAskDue(entry,true,{by,st:'yes',ua:NOW},by,NOW),false); // 已同意不用再问
  // 以后再说：明天之前不生也不再问，明天再问一次
  const later={by,st:'later',at:NOW,nextAt:NOW+DAY,ua:NOW};
  assert.equal(babyConsent(later,by),false);
  assert.equal(babyAskDue(entry,true,later,by,NOW+DAY-1),false);
  assert.equal(babyAskDue(entry,true,later,by,NOW+DAY),true);
  // 刚问过没回：不频繁打扰
  assert.equal(babyAskDue(entry,true,{by,st:'ask',at:NOW,nextAt:NOW+DAY,ua:NOW},by,NOW+3600000),false);
  // 没达标不问
  assert.equal(babyAskDue({qlAt:NOW-DAY},true,null,by,NOW),false);
  // 桌面出生入口被同意挡住，同意/以后再说按钮桌面手机都有
  assert.match(d,/if\(babyConsent\(BABYWISH,cur\.by\)\)\{babyBirth/);
  assert.match(d,/babyChoose\(true\)/);assert.match(d,/babyChoose\(false\)/);
  assert.match(m,/babyChooseM\(true\)/);assert.match(m,/babyChooseM\(false\)/);
});

test('baby outfit: wear built-in and custom, remove per slot',()=>{
  const {babyWearLook}=babyLogic();
  let look=babyWearLook(null,'h','crown');
  assert.equal(look.h,'crown');
  look=babyWearLook(look,'x','sun');
  assert.deepEqual([look.h,look.x],['crown','sun']); // 帽子和眼镜能一起穿
  look=babyWearLook(look,'h','none');                 // 脱帽子，眼镜还在
  assert.deepEqual([look.h,look.x],['none','sun']);
  const u='.'.repeat(255)+'R';
  look=babyWearLook(look,'h',{u,z:'s',fit:{crab:{scale:1,dx:0,dy:0},person:{scale:1,dx:0,dy:0}}});
  assert.equal(look.cx.h,u);assert.equal(look.cxZ.h,'s');assert.equal(look.h,'none');
  look=babyWearLook(look,'h','bow');                  // 换回内置帽子，自己画的清掉
  assert.equal(look.h,'bow');assert.equal(look.cx,undefined);
  // 桌面关系页选装扮、复用已有装扮库；宝宝本体和头像都按装扮渲染
  assert.match(d,/function babyWear\(k,val\)/);assert.match(d,/function babyUnwearAll\(\)/);
  assert.match(d,/ITEMS\.filter\(it=>it\.k===k\)/);
  assert.match(d,/pixels\(false,false,babyLook\(\),0\)/);
  assert.match(d,/avatar\(babyLook\(\)\)/);
  assert.match(m,/babyLookM\(b\)/);assert.match(m,/babyOutfitLineM/);
});

test('baby outfit: cloud merge syncs wear and removal, empty side keeps it',()=>{
  const dressed={...baby,look:{c:baby.c,h:'crown',x:'sun',s:'none',g:'none',f:'none'},ua:NOW+1000};
  for(const mergeSave of [mergeSaveOf(d),mergeSaveOf(m)]){
    // 穿上装扮同步到另一端，空存档删不掉
    assert.equal(mergeSave(save({baby}),save({baby:dressed}),save({}),false).baby.look.h,'crown');
    assert.equal(mergeSave(save({baby}),save({baby}),save({baby:dressed}),false).baby.look.x,'sun');
    // 脱掉（较新修改）也同步，不会被旧装扮复活
    const undressed={...baby,ua:NOW+2000};
    assert.equal(mergeSave(save({baby:dressed}),save({baby:undressed}),save({baby:dressed}),false).baby.look,undefined);
    // 长大阶段和装扮各取较新的，不互相覆盖
    const grown={...baby,stageSeen:2,ua:NOW+500};
    const merged=mergeSave(null,save({baby:grown}),save({baby:dressed}),false).baby;
    assert.equal(merged.stageSeen,2);assert.equal(merged.look.h,'crown');
  }
});

test('baby: grows in 3 stages over days',()=>{
  const {babyStageAt}=babyLogic();
  assert.equal(babyStageAt(NOW,NOW),0);
  assert.equal(babyStageAt(NOW,NOW+1.9*DAY),0);
  assert.equal(babyStageAt(NOW,NOW+2*DAY),1);
  assert.equal(babyStageAt(NOW,NOW+4.9*DAY),1);
  assert.equal(babyStageAt(NOW,NOW+5*DAY),2);
  assert.equal(babyStageAt(NOW,NOW+60*DAY),2);
});

test('baby: only one, and desktop sprite never captures clicks',()=>{
  assert.match(d,/function checkBaby\(\)\{if\(BABY\)\{babyGrow\(\);return\}/); // 有了只长大，不再生
  assert.match(d,/#baby\{[^}]*pointer-events:none/);
  const hit=d.slice(d.indexOf('function hitAt'),d.indexOf('function hitAt')+300);
  assert.doesNotMatch(hit,/baby/); // 不进点击捕获名单
});

test('baby: cloud merge never deletes baby (empty side, both directions)',()=>{
  for(const mergeSave of [mergeSaveOf(d),mergeSaveOf(m)]){
    assert.equal(mergeSave(save({baby}),save({baby}),save({}),false).baby.name,'小泡泡'); // 手机空骨架
    assert.equal(mergeSave(save({}),save({}),save({baby}),false).baby.name,'小泡泡');    // 电脑还没同步
    assert.equal(mergeSave(null,save({baby}),save({}),true).baby.name,'小泡泡');          // 首次同步
    assert.equal(mergeSave(save({}),save({}),save({}),false).baby,undefined);              // 两边都没有
    // 两边都有：出生更早的那只是同一只；同出生取改名更新的
    const older={...baby,bornAt:NOW-DAY,name:'先出生'};
    assert.equal(mergeSave(null,save({baby}),save({baby:older}),false).baby.name,'先出生');
    const renamed={...baby,name:'新名字',ua:NOW+1000};
    assert.equal(mergeSave(null,save({baby}),save({baby:renamed}),false).baby.name,'新名字');
  }
  // 主人选择状态同样不被空存档覆盖：拒绝/待定保留，同意保留，较新的选择胜出
  for(const mergeSave of [mergeSaveOf(d),mergeSaveOf(m)]){
    const later={by:'abcdefgh',st:'later',at:NOW,nextAt:NOW+DAY,ua:NOW};
    assert.equal(mergeSave(save({}),save({babyWish:later}),save({}),false).babyWish.st,'later');
    assert.equal(mergeSave(save({}),save({}),save({babyWish:later}),false).babyWish.st,'later');
    assert.equal(mergeSave(null,save({babyWish:later}),save({}),true).babyWish.st,'later');
    const yes={by:'abcdefgh',st:'yes',at:NOW+1000,nextAt:0,ua:NOW+1000};
    assert.equal(mergeSave(null,save({babyWish:later}),save({babyWish:yes}),false).babyWish.st,'yes');
    const later2={...later,at:NOW+2000,nextAt:NOW+2000+DAY,ua:NOW+2000};
    assert.equal(mergeSave(null,save({babyWish:yes}),save({babyWish:later2}),false).babyWish.st,'later');
    assert.equal(mergeSave(save({}),save({}),save({}),false).babyWish,undefined);
    // 宝宝已出生：选择状态清掉，不会再冒出来
    assert.equal(mergeSave(null,save({baby,babyWish:later}),save({babyWish:later}),false).babyWish,undefined);
  }
  // 桌面手机合并代码保持逐字一致
  const a=d.slice(d.indexOf('/*SAVEMERGE*/'),d.indexOf('/*/SAVEMERGE*/'));
  const c=m.slice(m.indexOf('/*SAVEMERGE*/'),m.indexOf('/*/SAVEMERGE*/'));
  assert.equal(c,a);
});

test('baby: trilingual labels desktop+mobile, mobile card shows baby',()=>{
  for(const h of [d,m]){assert.match(h,/小宝宝/);assert.match(h,/幼蟹/);assert.match(h,/Young crab/);
    assert.match(h,/Jungkrabbe/);assert.match(h,/爸爸妈妈/);assert.match(h,/Parents:/);assert.match(h,/Eltern:/)}
  assert.match(m,/babyCardM/);assert.match(d,/babyBirth/);assert.match(d,/改名字/);
  for(const h of [d,m]){assert.match(h,/以后再说/);assert.match(h,/Maybe later/);assert.match(h,/Später/);
    assert.match(h,/Yes, please/);assert.match(h,/Ja, gern/);assert.match(h,/想要个小宝宝，可以吗/)}
  assert.match(d,/小宝宝的装扮/);assert.match(d,/Baby outfit/);assert.match(d,/Baby-Outfit/);
  assert.match(d,/一键脱掉宝宝装扮/);assert.match(m,/装扮：/);assert.match(m,/Outfit: /);
  assert.match(m,/圣诞帽/);assert.match(m,/Santa hat/);assert.match(m,/Weihnachtsmütze/);
});

test('baby: danger-zone call counts unchanged',()=>{
  const count=s=>(d.split(s).length-1);
  assert.equal(count('through'),19);assert.equal(count('setBounds'),2);
  assert.equal(count('fit()'),37);assert.equal(count('poll'),28);assert.equal(count('resize'),9);
});
