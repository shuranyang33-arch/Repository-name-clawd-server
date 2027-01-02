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
test('新用户有腮红，并且存下来',()=>{const r=run();assert.equal(r.S.LOOK.bl,1);assert.equal(r.saved.bl,1)});
test('换过样子的、已经养了一阵的都不动',()=>{assert.equal(run({look:{c:'#5c5c66'}}).S.LOOK.bl,undefined);const r=run({fresh:false});assert.equal(r.S.LOOK.bl,undefined);assert.equal(r.saved,null)});
test('只有服务器说没有存档时才会加',()=>{assert.equal(pc.split('blushNew()').length-1,2);assert.match(pc,/if\(!r\.exists\)\{blushNew\(\);/)});
