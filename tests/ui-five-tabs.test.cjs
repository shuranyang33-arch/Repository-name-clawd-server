const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
test('five top tabs in one row',()=>{
  const tabs=html.match(/<div class="tabs">.*?<\/div>/s)[0];
  assert.deepEqual([...tabs.matchAll(/id="(\w+)"/g)].map(m=>m[1]),['cSolo','tChat','tDress','tHome','tRel']);
  for(const n of ['💬 聊天','👒 换装','🏖️ 沙滩','♥ 好友','💬 Chat','🏖️ Beach','🏖️ Strand','♥ Freunde'])assert.ok(html.includes(n),n);
  assert.doesNotMatch(html,/id="tCreator"/);
});
test('chat sub tabs lobby/dm, focus inside xiaoqian',()=>{
  assert.match(html,/id="chatsub"[\s\S]*?id="cGroup"[\s\S]*?id="cDM"/);
  assert.match(html,/id="solosub"[\s\S]*?id="sChat"[\s\S]*?id="tPomo">🍅 专注（番茄钟）/);
});
test('dress sub wardrobe/shop/my art, shop no longer jumps to plaza',()=>{
  for(const n of ['👒 衣柜','🎨 我画的','👒 Wardrobe','🎨 My art','👒 Garderobe','🎨 Meine Kunst'])assert.ok(html.includes(n),n);
  assert.match(html,/DSUB==='shop'\)\{buildShopInto\(d\)/);
  assert.doesNotMatch(html,/HMVIEW='shop'/);
  assert.equal((html.match(/buildSpecial\(redeem,'code'\)/g)||[]).length,1);
});
test('beach sub castle/shell street only',()=>{
  assert.match(html,/\[\['castle',T\('🏰 沙堡'\)\],\['market'/);
  assert.doesNotMatch(html,/\['shop',T\('🏪 商店'\)\]\]/);
});
test('hamburger settings only, right click keeps full menu',()=>{
  assert.match(html,/\$\('menub'\)\.onclick=e=>\{e\.stopPropagation\(\);petMenu\(true\)\}/);
  assert.match(html,/function petMenu\(settingsOnly\)/);
  assert.match(html,/pet\.addEventListener\('contextmenu'[\s\S]*?petMenu\(\)/);
});
test('danger zone counts unchanged',()=>{
  for(const[p,n]of[['through',19],['setBounds',2],['fit()',37],['poll',28],['resize',9],['setInterval',50]])
    assert.equal(html.split(p).length-1,n,p);
});
