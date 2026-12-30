const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const page=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
// 舒然 2026-12-30：沙堡页提示“下面家具店里买”，下面却是装扮收集。菜单改名挪位后，指路的话要跟着改
test('hints point to places that exist under their current names',()=>{
  for(const old of ['下面家具店里买','在换装里画','在换装里能穿','返回换装','关系页能看到','全部设置 → 权限','「朋友」的动态里'])assert.ok(!page.includes(old),old);
  assert.match(page,/onclick=\(\)=>goFurniture\(\)/);assert.match(page,/function goFurniture\(\)\{DSUB='shop';[^}]*SHOPCAT='furniture';setTab\('dress'\);buildDress\(\)\}/)});
test('renamed hints keep their English and German text',()=>{
  for(const k of ['🏰 沙堡扩建（朋友在「朋友」页能看到）','← 返回装扮','瓶子里要放一样东西：先攒点贝壳 🐚，或者去「装扮 → 我画的」画一件'])assert.equal(page.split('"'+k+'":').length-1,2,k)});
