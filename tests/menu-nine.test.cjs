const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
test('right menu: quick actions only incl check updates, hide above exit, phone in settings',()=>{
  const pet=html.slice(html.indexOf('function petMenu'),html.indexOf("pet.addEventListener('contextmenu'"));
  const order=['📋 打开面板','📝 提醒我','⚙️ 设置','🔁 重启小钳','🔄 检查更新','🎈 玩点什么','🐾 跟着鼠标跑','🧸 我的小人偶出来玩','👻 碰不到我','🫥 藏起来','🚪 退出 小钳','🎭 做个动作','🏯 叠罗汉','❄️ 打雪仗'];
  let last=-1;for(const k of order){const i=pet.indexOf(k);assert.ok(i>last,k+' order');last=i}
  assert.ok(!pet.includes("label:T('手机 📱')")); // 手机不在第一层
  assert.ok(!pet.includes('玩法设置'));assert.ok(!pet.includes('全部设置'));
  assert.ok(!pet.includes("label:'♥ '+AFF")); // ♥等级只在面板
  assert.match(html,/id="aff"/);
  const set=html.slice(html.indexOf('function settingsMenu'),html.indexOf('function allMenu'));
  for(const k of ['🎮 玩法','🏠 谁能来串门','🎨 外观和大小','🔔 音效','📱 手机','⚙️ 通用'])assert.ok(set.includes(k),k);
  assert.ok(!set.includes('音效 🔔'));assert.ok(!set.includes('手机 📱')); // 图标在文字前
  const visit=html.slice(html.indexOf('function visitMenu'),html.indexOf('function looksMenu'));
  for(const k of ['开门迎客','串门方式','朋友的朋友','AI 居民'])assert.ok(visit.includes(k),k);
  const gen=html.slice(html.indexOf('function generalMenu'),html.indexOf('function settingsMenu'));
  for(const k of ['📖 新手教程','🔄 检查更新','💾 备份 / 搬家','🌐 ','🏷️ 我的昵称','🚀 开机自动启动','📌 总在最上层','🗑️ 清空和我的聊天','☕ 打赏作者'])assert.ok(gen.includes(k),k);
  assert.ok(!pet.includes('🧭 去逛逛')); // 逛逛类入口都在面板标签里
  assert.match(html,/🎄 圣诞彩灯/);assert.match(html,/xmasSeason\(\)/);
  assert.match(html,/getMonth\(\)===11&&d\.getDate\(\)<=26/);
});

test('分隔线不重复，也不在头尾',()=>{const f=new Function(/function menuTidy\(a\)\{.*\}/.exec(html)[0]+';return menuTidy')(),S={type:'separator'};
  assert.deepEqual(f([S,S,1,S,S,2,null,S]),[1,S,2]);
  assert.match(html,/generalMenu\(menu\)/);
});

test('小人偶总开关在第一层，直接勾选',()=>{const a=html.indexOf('function petMenuItems'),b=html.slice(a,html.indexOf('function playSub(',a));
  assert.match(b,/🧸 我的小人偶出来玩'[^}]*type:'checkbox',checked:!!DOLLON,click:\(\)=>toggleDolls\(\)/);assert.match(html,/🧸 我的全部收起来/);
});

test('关掉我的小人偶，朋友的照样看得到；两个开关互不影响',()=>{const src=/function paradeItems\(\)\{[\s\S]*?return L\}/.exec(html)[0],f=(on,fr)=>new Function('DOLLON','DOLLFR','friends','dollsOf','dollsOut','dollShare','DOLLCAP','petName',src+';return paradeItems().map(x=>x.own?"f":"m").join("")')(on,fr,[{by:'a',peer:'a'}],()=>({l:[{n:'x',look:{}}]}),()=>[{id:1,n:'y',look:{}}],(m,l)=>({m,f:l}),12,()=>'江');
  assert.equal(f(true,true),'mf');assert.equal(f(false,true),'f');assert.equal(f(true,false),'m');assert.equal(f(false,false),'')});
