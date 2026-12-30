const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const rd=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8'),mob=rd('mobile.html'),desk=rd('clawd2/index.html');
const core=mob.slice(mob.indexOf('/*HOMEPLAY*/'),mob.indexOf('/*/HOMEPLAY*/'));
const M=vm.runInNewContext(core+';({SNACK_M,HI_M,HD_M,UNLOCK_M,feedDo,furBuy,decoBuyM,slotPut,slotTake,slotGrow,lootMerge,lootSell})');
const grab=(name)=>{const i=desk.search(new RegExp('^const '+name+'=','m')),e=desk.indexOf('};',i);return vm.runInNewContext('('+desk.slice(desk.indexOf('=',i)+1,e+1)+')')};
test('phone snacks, furniture and castle prices match the computer',()=>{
  const S=grab('SNACK'),H=grab('HI'),D=grab('HD');
  assert.deepEqual(Object.keys(M.SNACK_M).sort(),Object.keys(S).sort());
  for(const k in S){const x=M.SNACK_M[k];assert.deepEqual([x[0][0],x[1],x[2],x[3],x[4][0],x[5]|0],[S[k].n,S[k].e,S[k].p,S[k].a,S[k].s,S[k].dr|0],k)}
  assert.deepEqual(Object.keys(M.HI_M).sort(),Object.keys(H).filter(k=>k!=='bottle').sort()); // 漂流瓶要在电脑上开
  for(const k in M.HI_M){const x=M.HI_M[k];assert.deepEqual([x[0][0],x[1],x[2],x[3]||'',x[4]|0],[H[k].n,H[k].e,H[k].v,H[k].nx||'',H[k].p|0],k)}
  for(const k in D)assert.deepEqual([M.HD_M[k][0][0],M.HD_M[k][1],M.HD_M[k][2]],[D[k].n,D[k].e,D[k].p],k);
  assert.equal(JSON.stringify([...M.UNLOCK_M]),desk.match(/const UNLOCK=(\[[^\]]*\])/)[1]);
});
test('feeding costs shells, adds fondness and stops at six a day',()=>{
  const d={home:{coins:100},profile:{aff:1}};for(let i=0;i<6;i++)assert.equal(M.feedDo(d,'fish','A'),true);
  assert.equal(M.feedDo(d,'fish','A'),false);assert.equal(d.home.coins,82);assert.equal(d.profile.aff,7);
  assert.equal(M.feedDo(d,'fish','B'),true);assert.equal(M.feedDo({home:{coins:2},profile:{}},'fish','A'),false);
});
test('furniture never duplicates or disappears when placed, swapped or taken',()=>{
  const h={coins:200,inv:{tank:1,s1:3}};assert.equal(M.furBuy(h,'rug'),true);assert.equal(h.coins,180);
  assert.equal(M.slotPut(h,0,'rug'),true);assert.equal(h.inv.rug,undefined);assert.equal(M.slotPut(h,0,'rug'),false);
  assert.equal(M.slotPut(h,0,'tank'),true);assert.equal(h.inv.rug,1);assert.equal(M.slotTake(h,0),true);assert.equal(h.inv.tank,1);
  assert.equal(M.slotPut(h,5,'tank'),false);assert.equal(M.slotGrow(h),true);assert.equal(h.coins,160);assert.equal(M.slotPut(h,5,'tank'),true);
  assert.equal(M.lootMerge(h,'s1'),true);assert.equal(h.inv.s2,1);assert.equal(M.lootSell(h,'s2'),true);assert.equal(h.coins,164);assert.equal(M.lootSell(h,'rug'),false);
  assert.equal(M.decoBuyM(h,'bunt'),true);assert.equal(M.decoBuyM(h,'bunt'),false);
});
test('holdings have a sell button up top; admin entry is hidden and keeps its password',()=>{
  assert.match(mob,/sellRowsM\(body\.lastChild/);assert.match(mob,/tradeM\(r\.id,'sell',q\)/);assert.match(mob,/stock:true/);
  assert.match(mob,/if\(godOn\(\)\)/);assert.doesNotMatch(rd('admin.html'),/localStorage\.setItem\('clawd-admin',/); // 密码不长期存在手机上
});
