const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
test('six top tabs in one row, focus on top',()=>{
  const tabs=html.match(/<div class="tabs">.*?<\/div>/s)[0];
  assert.deepEqual([...tabs.matchAll(/id="(\w+)"/g)].map(m=>m[1]),['cSolo','tChat','tDress','tHome','tRel','tPomo']);
  for(const n of ['💬 聊天','👒 换装','🏖️ 沙滩','♥ 好友','💬 Chat','🏖️ Beach','🏖️ Strand','♥ Freunde'])assert.ok(html.includes(n),n);
  assert.doesNotMatch(html,/id="tCreator"/);
});
test('chat sub tabs lobby/dm, xiaoqian sub chat/my home',()=>{
  assert.match(html,/id="chatsub"[\s\S]*?id="cGroup"[\s\S]*?id="cDM"/);
  assert.match(html,/id="solosub"[\s\S]*?id="sChat"[\s\S]*?id="sHome">🏠 小钳的家/);
});
test('dress sub wardrobe/shop/my art, shop no longer jumps to plaza',()=>{
  for(const n of ['👒 衣柜','🎨 我画的','👒 Wardrobe','🎨 My art','👒 Garderobe','🎨 Meine Kunst'])assert.ok(html.includes(n),n);
  assert.match(html,/DSUB==='shop'\)\{buildShopInto\(d\)/);
  assert.doesNotMatch(html,/HMVIEW='shop'/);
  assert.equal((html.match(/buildSpecial\(redeem,'code'\)/g)||[]).length,1);
});
test('beach page go button + shell street, castle moved to my home',()=>{
  assert.match(html,/id='beachGoBtn'/);
  assert.match(html,/🌊 去沙滩赶海/);
  assert.match(html,/function buildMyHomePage/);
  assert.doesNotMatch(html,/\[\['castle',T\('🏰 沙堡'\)\],\['market'/);
});
test('hamburger settings only, right click keeps full menu',()=>{
  assert.match(html,/\$\('menub'\)\.onclick=e=>\{e\.stopPropagation\(\);[\s\S]{0,120}?petMenu\(true\)\}/); // ☰ 先收海滩框再开菜单
  assert.match(html,/function petMenu\(settingsOnly\)/);
  assert.match(html,/pet\.addEventListener\('contextmenu'[\s\S]*?petMenu\(\)/);
});
test('danger zone counts unchanged',()=>{
  for(const[p,n]of[['through',20],['setBounds',2],['fit()',45],['poll',37],['resize',12],['setInterval',52]])
    assert.equal(html.split(p).length-1,n,p);
});
