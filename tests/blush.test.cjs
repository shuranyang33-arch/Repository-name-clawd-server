// 腮红：只给新用户，老用户的样子不动；电脑和手机画在同样的位置
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const rd=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8'),pc=rd('clawd2/index.html'),mob=rd('mobile.html');
const line=(s,a)=>{const i=s.indexOf(a);assert.ok(i>=0,a);return s.slice(i,s.indexOf('\n',i))};
const blush=s=>new Function(line(s,'const mixC=')+line(s,'const blushC=')+';return blushC')();
test('电脑和手机腮红颜色一样，并且和身体分得开',()=>{const a=blush(pc),b=blush(mob);
  for(const c of['#d97757','#e8a3b5','#7fb8e6','#8fcf8f','#b49be0','#f2c14e','#5c5c66','#efe6d8','#ffffff','#000000']){const x=a(c);assert.match(x,/^#[0-9a-f]{6}$/);assert.equal(x,b(c));
    const d=[1,3,5].reduce((n,i)=>n+Math.abs(parseInt(x.slice(i,i+2),16)-parseInt(c.slice(i,i+2),16)),0);assert.ok(d>55,c+' '+x+' '+d)}});
const run=(o={})=>{let saved=o.look??null,LOOK={c:'#d97757'};
  const f=new Function('store','moveFresh','cleanLook','draw','pushMe','S',line(pc,'function blushNew()').replaceAll('LOOK','S.LOOK')+';blushNew()');
  const S={LOOK};f({get:(k,d)=>saved??d,set:(k,v)=>{saved=v}},()=>o.fresh!==false,x=>x,()=>{},()=>{},S);return{S,saved}};
test('新用户是新样子，并且存下来',()=>{const r=run();assert.equal(r.S.LOOK.nb,1);assert.equal(r.saved.nb,1)});
test('换过样子的、已经养了一阵的都不动',()=>{assert.equal(run({look:{c:'#5c5c66'}}).S.LOOK.nb,undefined);const r=run({fresh:false});assert.equal(r.S.LOOK.nb,undefined);assert.equal(r.saved,null)});
test('只有服务器说没有存档时才会加',()=>{assert.equal(pc.split('blushNew()').length-1,2);assert.match(pc,/if\(!r\.exists\)\{blushNew\(\);/)});
test('新样子：电脑手机画得一样，八只脚都在身子底下，踩在老样子的地面上',()=>{const g=s=>{const i=s.indexOf('const nbFeet='),e=s.indexOf('/* 腮红',i);return new Function(s.slice(i,e)+';return{nbFeet,nbClaws,nbHair,nbDrop,nbOn,nbUp}')()},a=g(pc),b=g(mob);
  for(const z of[false,true])for(const w of[false,true])assert.deepEqual(a.nbFeet(z,w),b.nbFeet(z,w));assert.deepEqual(a.nbClaws(0),b.nbClaws(0));assert.deepEqual(a.nbHair(true),b.nbHair(true));
  const F=a.nbFeet(false,false);assert.equal(F.length,8);assert.ok(F[0][0]>=2&&F[7][0]+.72<=12.03);
  for(const z of[false,true]){const q=a.nbFeet(z,false)[0];assert.ok(Math.abs(q[1]+q[2]+a.nbDrop(z)-9)<1e-9)}
  assert.ok(Math.abs(a.nbFeet(false,false,true)[0].slice(1).reduce((x,y)=>x+y)+a.nbDrop(false,true)-9)<1e-9);assert.equal(a.nbFeet(false,false,true)[0][2],.3);assert.equal(a.nbOn({nb:1}),true);assert.equal(a.nbOn({nb:1,cx:{b:'x'}}),false);assert.equal(a.nbOn({}),false);
  const old=[[1,2,'#000']];assert.equal(a.nbUp(old,{}),old)});
