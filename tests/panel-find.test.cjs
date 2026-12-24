const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
test('panel: find-feature search jumps to personality/reminder/screen',()=>{
  assert.match(html,/id="featq"/);assert.match(html,/找功能/);
  const feats=html.slice(html.indexOf('const FEATS='),html.indexOf('function gotoFeat'));
  for(const k of ["k:'pers'","k:'screen'","k:'life'","k:'rem'","k:'feedback'","k:'backup'","k:'cloud'"])assert.ok(feats.includes(k),k);
  assert.ok(feats.includes("blk:'pers'"));assert.ok(feats.includes("blk:'screen'"));assert.ok(feats.includes("feat:'screen'"));
  assert.ok(feats.includes('remOpen()'));
  const go=html.slice(html.indexOf('function gotoFeat'),html.indexOf("const setNavLabels"));
  assert.ok(go.includes('setTab(f.tab)'));assert.ok(go.includes('det.open=true'));assert.ok(go.includes('scrollIntoView'));
});
test('panel find: empty search lists common personality/reminder/outfits/screen on click',()=>{
  const find=html.slice(html.indexOf("const q=$('featq')"),html.indexOf('const setNavLabels'));
  assert.ok(find.includes('featTop()'));assert.ok(html.includes("FEAT_DEF=['pers','rem','dress','screen','sound','music']"));assert.ok(html.includes('featState(f)'));
  assert.ok(find.includes("L3('常用','Common','Häufig')"));
  assert.ok(find.includes("q.addEventListener('click',show)"));
  assert.ok(find.includes("q.addEventListener('focus',show)"));
  assert.ok(find.includes("list.querySelectorAll('button')"));
});
test('panel move: personality/screen/life in myhome, friends only friends, help in settings',()=>{
  const my=html.slice(html.indexOf('function buildMyHomePage'),html.indexOf('/* ---------- 手机网页版'));
  for(const k of ['myCardBlock()','cardLifeBlock()','screenBlock()','dayBlock()','fondBlock()'])assert.ok(my.includes(k),k);
  assert.ok(!my.includes('helpBlock()'),'help must leave myhome');
  const rel=html.slice(html.indexOf('function buildRel0'),html.indexOf('/*SAVEMERGE*/'));
  for(const k of ['我的卡片','名片与生活','小钳的一天'])assert.ok(!rel.includes(k),'rel should not contain '+k);
  for(const k of ['蟹友','社群与推荐','refRel(box)'])assert.ok(rel.includes(k),k);
  const gen=html.slice(html.indexOf('function generalMenu'),html.indexOf('function settingsMenu'));
  assert.ok(gen.includes('一键反馈'));assert.ok(gen.includes('云同步'));assert.ok(gen.includes('askFeedback()'));assert.ok(gen.includes('cloudInfo()'));assert.ok(gen.includes('backupMenu()'));assert.ok(!gen.includes("gotoFeat('help')"));
  assert.ok(html.includes("dataset.blk='pers'"));assert.ok(html.includes("dataset.feat='screen'"));
});

test('panel find: synonyms for menu items open that item directly',()=>{
  const feats=html.slice(html.indexOf('const FEATS='),html.indexOf('function gotoFeat'));
  for(const w of ['声音 静音','名字 改名','大小','位置','更新','隐藏','藏起来','qq群','音乐','搬家','脱装扮','圣诞'])
    assert.ok(feats.toLowerCase().includes(w),w);
  for(const a of ['popMenu(soundMenu())','askNick()','popMenu(sizeMenu())','popMenu(rangeMenu())','liteCheck(true)',
    'hideCrab()',"window.lite?.invoke('quit')","blk:'other'","blk:'music'",'popMenu(backupMenu())',"feat:'unwear'",'toggleXmas(true)','popMenu(phoneMenu())'])
    assert.ok(feats.includes(a),a);
  assert.ok(!feats.includes('petMenu(true)'),'search must not open whole settings');
});
test('panel find: every right-click menu item is indexed from petMenuItems',()=>{
  assert.ok(html.includes('function petMenuItems()'));
  assert.ok(html.includes('desktop.Menu.popup(menuUseWrap(petMenuItems(),[]))'));assert.ok(html.includes('menuUseWrap'));assert.ok(html.includes("featUse(fk)"));
  const mf=html.slice(html.indexOf('function menuFeats()'),html.indexOf('function gotoFeat'));
  assert.ok(mf.includes('walk(petMenuItems(),[])'));
  assert.ok(mf.includes('act:()=>popMenu(it.submenu)'));
  assert.ok(mf.includes('act:it.click'));
  assert.ok(html.includes('allFeats().filter'));
});
test('panel find: right-click use records retained allFeats key via featCore, not menu path',()=>{
  const wrap=html.slice(html.indexOf('function menuUseWrap'),html.indexOf('function petMenu('));
  assert.ok(wrap.includes('const c=featCore(label),f=allFeats().find(x=>featCore(x.n)===c)'),'menuUseWrap must resolve via featCore');
  assert.ok(wrap.includes("featUse(f?f.k:'menu:'+path.join('/')+'/'+label)"),'record retained k, menu path only as fallback');
  assert.ok(!wrap.includes("try{featUse('menu:'"),'must not record menu path directly');
  const pop=html.slice(html.indexOf('function popMenu'),html.indexOf('function soundMenu'));
  assert.ok(pop.includes('const c=featCore(label),f=allFeats().find(x=>featCore(x.n)===c)'),'popMenu same resolution');
  assert.ok(!pop.includes('x.n===label'),'exact-name match misses labels with (synced)-style suffixes');
});
test('panel find: list closes on Tab, focus loss and window blur',()=>{
  const find=html.slice(html.indexOf("const q=$('featq')"),html.indexOf('const setNavLabels'));
  assert.ok(find.includes("e.key==='Tab'"));
  assert.ok(find.includes("bar.addEventListener('focusout'"));
  assert.ok(find.includes('e.relatedTarget'));
  assert.ok(find.includes("window.addEventListener('blur',close)"));
  assert.ok(find.includes("e.key==='Escape'&&list.classList.contains('on')"));
});
test('myhome: itself then settings; home blocks live on the beach page, screen its own block',()=>{
  const my=html.slice(html.indexOf('function buildMyHomePage'),html.indexOf('/* ---------- 手机网页版'));
  const order=['它自己','myCardBlock()','cardLifeBlock()','screenBlock()','dayBlock()','fondBlock()',"'status'",'设置','settingsList(castle)','function houseBlocks',"'allow'",'沙堡',"'out'",'漂流瓶'];
  let at=-1;for(const k of order){const i=my.indexOf(k,at+1);assert.ok(i>at,k+' out of order');at=i}
  assert.ok(html.includes("foldBlock('screen'"));
  const prof=html.slice(html.indexOf('function buildProf'),html.indexOf('let SCREEN='));
  assert.ok(!prof.includes('toggleScreenSense'),'screen toggle must leave card/life block');
});

test('panel: group chat tab, beach/market switch, pals open, name in myhome',()=>{
  assert.ok(html.includes("L3('👥 群聊','👥 Group chat','👥 Gruppenchat')"));
  assert.ok(!html.includes("$('tChat').textContent=L3('💬 聊天'"));
  assert.ok(html.includes('clawd-beachview'));assert.ok(html.includes('data-bview')||html.includes('dataset.bview'));
  assert.ok(html.includes('pals:true'));assert.ok(html.includes('➕ 加好友'));
  const dress=html.slice(html.indexOf('function buildDress'),html.indexOf('function buildDress')+3000);
  assert.ok(!dress.includes('nameblk'),'name box must leave dress');
  const card=html.slice(html.indexOf('function myCardBlock'),html.indexOf('function dayBlock'));
  assert.ok(card.includes('nameblk'),'name box in myhome card');
  assert.equal((html.match(/🐚 贝壳街','🐚 Shell Street','🐚 Muschelstraße'\)\)/g)||[]).length>=1,true);
});
