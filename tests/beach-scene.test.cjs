const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const desk = fs.readFileSync(path.join(__dirname, '..', 'clawd2/index.html'), 'utf8');
const mob = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8');

test('desktop beach scene lives inside #pet (click-through logic untouched)', () => {
  const pet = desk.slice(desk.indexOf('id="pet"'), desk.indexOf('id="install"'));
  assert.match(pet, /id="beach"/);
  assert.match(pet, /class="bsea"/);
  assert.match(pet, /class="bsand"/);
  assert.match(pet, /id="btrove"/);
  // danger-zone call counts unchanged
  assert.equal((desk.match(/through/g) || []).length, 20);
  assert.equal((desk.match(/setBounds/g) || []).length, 2);
  assert.equal((desk.match(/fit\(\)/g) || []).length, 45);
  assert.equal((desk.match(/poll/g) || []).length, 37);
  assert.equal((desk.match(/resize/g) || []).length, 12);
});

test('beach shows on outing, friend joins, trove on return, job excluded', () => {
  assert.match(desk, /function beachShow\(\)\{[^}]*OUT\.job/);
  assert.match(desk, /OUT\.party/);
  assert.match(desk, /beachShow\(\);if\(beachTrip/); // outVisual hook + 海滩画面
  assert.match(desk, /beachHide\(o\.job==null&&!early\)/);
  assert.match(desk, /prefers-reduced-motion:reduce\)\{#pet\.beach>svg/);
  // trilingual call-back hint
  assert.match(desk, /点我可以叫它回来','Click to call it back','Klicken, um sie zurückzurufen'/);
});

test('mobile shows beach scene while desktop crab is beachcombing', () => {
  assert.match(mob, /el\('div','mbeach'/);
  assert.match(mob, /d\.presence\.out!=='work'/); /* 旧版 plaza presence 也显示海滩，打工不显示 */
  assert.match(mob, /is beachcombing, picking up shells/);
  assert.match(mob, /sucht am Strand Muscheln/);
});

const vm = require('node:vm');
const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');

test('beach adapts to big custom characters and non-crab shapes', () => {
  assert.match(desk, /function beachBox\(look\)/); // 按实际像素算宽高
  assert.match(desk, /ownW\*1\.1/); // 角色宽海滩变宽
  assert.match(desk, /cap=PW\+16\+2\*petPad\(\)/); // 上限窗口内宽，不撑窗口
  assert.match(desk, /--bsc/); // 实在塞不下等比缩小
  assert.match(desk, /feetY=own\.y1\/10\*ph,sandH=/); // 脚踩沙线
  assert.match(desk, /beachPalLook\(m\)/); // 朋友用真实样子（含大自绘），不是固定螃蟹 emoji
  assert.doesNotMatch(desk, /class="bpal">🦀/);
  assert.match(desk, /不假设是螃蟹\/有钳子/); // 通用前倾动作
  assert.match(mob, /crab\(cv,myLook\(\),false,0\)/); // 手机用真实样子整只装下
});

test('special beach gifts: five kinds, ~5% total, free', () => {
  const m = desk.match(/const BEACH_GIFTS=(\[.*?\]);/);
  assert.ok(m);
  const probs = [...m[1].matchAll(/,(\.\d+),/g)].map(x => parseFloat(x[1]));
  assert.equal(probs.length, 5);
  assert.ok(Math.abs(probs.reduce((a, b) => a + b, 0) - 0.05) < 1e-9, '合计 5%');
  for (const icon of ['👒', '🍾', '📈', '🎫', '🎟️']) assert.ok(m[1].includes(icon), icon);
  assert.match(desk, /beachTrove\(gift\.icon\+'✨'\)/); // 专属图标举起
  assert.match(desk, /pos\.n\+=1;saveLife\(\)/); // 股票进持仓
  assert.match(desk, /t:'beachGift',kind:gift\.k/); // 刮刮乐/彩票服务器免费发
  assert.match(server, /function beachGift\(by, kind, name/);
});

test('server beachGift: free scratch/lotto, daily cap, no deduction', () => {
  const clean = server.slice(server.indexOf('const MKT_NEWS'), server.indexOf('function mktNewsList'));
  const game = server.slice(server.indexOf('/*SAVE*/'), server.indexOf('/*/GAME*/'));
  const ctx = vm.createContext({ console, crypto: require('node:crypto'),
    BAD: /badword/i, okBy: by => /^[a-z0-9]{8,40}$/i.test(by || ''),
    giftPush: () => {}, rooms: new Map(), wss: { clients: [] }, send: () => {},
    PERSIST: true, persistRecord: () => Promise.resolve() });
  vm.runInContext(`class PMap extends Map { constructor() { super(); } }\nconst ADMSTAT=new PMap();\n${clean}\n${game}\nglobalThis.api={beachGift,scratchClaim,lottoPublic,GAME_SESS,ADMSTAT};`, ctx);
  const g = ctx.api, A = 'alice001';
  g.ADMSTAT.set(A, { coins: 0, t: Date.now() }); // 没贝壳也能领（免费）
  const s = g.beachGift(A, 'scratch', '甲');
  assert.equal(s.ok, true); assert.equal(s.scratch.cells.length, 9);
  assert.equal(g.beachGift(A, 'scratch', '甲').err, 'active'); // 没刮完不发第二张
  assert.equal(g.scratchClaim(A, s.scratch.sid, '甲').ok, true);
  const l = g.beachGift(A, 'lotto', '甲');
  assert.equal(l.ok, true); assert.equal(l.nums.length, 6);
  assert.equal(g.lottoPublic(A).myTickets.length, 1);
  assert.equal(g.beachGift(A, 'lotto', '甲').ok, true); // 第 3 次
  assert.equal(g.beachGift(A, 'lotto', '甲').err, 'limit'); // 每天最多 3 次防刷
  assert.equal(g.beachGift(A, 'nope', '甲').err, 'limit');
});

test('multi-party beachcombing: up to 4, shell bonus, cooldowns, early-recall guard', () => {
  assert.match(desk, /OUT\.inv=pool\.slice\(0,3\)/); // 最多邀 3 位，含自己 4 只
  assert.match(desk, /lastCombInv\[q\.by\]\|\|0\)>300000/); // 邀请冷却 5 分钟
  assert.match(desk, /OUT\.party\.length>=3\|\|OUT\.party\.some/); // 上限+防重复跟
  assert.match(desk, /c\*\(1\+\.25\*n\)\*frac/); // 每多一人贝壳 +25%
  assert.match(desk, /1\+\.15\*Math\.min\(3,n\|0\)/); // 特别战利品概率每人 +15%
  assert.match(desk, /frac<\.5\?null/); // 提前叫回没去满一半无特别战利品
  assert.match(desk, /party\.forEach\(m=>\{const f=allFriends\.find\(x=>x\.by===m\.by\);if\(f\)bump\(f,2\)\}\)/); // 每位同行好感 +2
  assert.match(desk, /fr:'combparty'/); // 客人互相同步名单，服务器只转发
});

test('海滩画面（不是房间）：面板内大场景、点走捡东西、回家/收起', () => {
  assert.match(desk, /id="beachscene"/);
  assert.doesNotMatch(desk, /beachroom|beachRoom/);
  assert.match(desk, /function beachSceneOpen\(\)/);
  assert.match(desk, /brWalkTo/);
  assert.match(desk, /OUT\.picked=\(OUT\.picked\|0\)\+1/);
  assert.match(desk, /Math\.min\(5,Math\.max\(0,o\?\.picked\|0\)\)/);
  assert.match(desk, /o\?\.beachSeen\?\(o\.specialPicked\|\|null\):beachGiftRoll\(n\)/);
  assert.match(desk, /id="brHome"/);
  assert.match(desk, /id="brClose"/);
  assert.match(desk, /#beachscene\{position:absolute;inset:148px 24px 30px/); // 小框在菜单栏下方，不盖住关系/好友菜单
  assert.match(desk, /function setTab\(t,keepFocus\)\{[\s\S]{0,220}?beachSceneClose\(false\)/); // 点菜单先收海滩框，关系页能打开、赶海后台继续
  assert.match(desk, /关掉海滩看菜单，赶海在后台继续捡/); // ✕ 关闭按钮 title 说明后台继续、菜单能看
  assert.match(desk, /id="brGear"/); // 设置收进小齿轮
  assert.match(desk, /clawd-beach-auto/); // 赶海自动打开开关记住存档
  assert.match(desk, /bar\.style\.display=m\?'flex':'none'/); // 互动点朋友才出
  assert.match(desk, /点螃蟹查看海滩/);
  assert.match(desk, /if\(!on&&!OUT\.beachSeen\)return/); // 关掉后后台继续自己捡
  assert.match(desk, /beachTrip\(\)\|\|OUT\.beachSeen/); // 点螃蟹重开海滩，不弹叫回来
});
test('邀请先提示跟去/在家，没去的挂在家牌、去的挂赶海中', () => {
  assert.match(desk, /要一起去吗/);
  assert.match(desk, /在家等/);
  assert.match(desk, /combno/);
  assert.match(desk, /🏠 在家/);
  assert.match(desk, /🌊 赶海中/);
  assert.match(mob, /🏠 在家/);
  assert.match(mob, /presence\.bp/);
});
test('原房间逻辑不动：出门照旧离房，轻量同步不建房', () => {
  assert.match(server, /if \(c\.presence\.vis === false \|\| c\.presence\.out\) matchLeave\(c, 'closed'\); \/\/ 原房间逻辑不动/);
  assert.doesNotMatch(server, /beachRoom|const BEACH =/);
  assert.match(server, /const BEACH_SYNC = new Map/);
  assert.match(server, /topic: 'beachSync'/);
});
test('沙堡没开默认隐藏，摆过家具的老用户保留', () => {
  assert.match(desk, /store\.get\('clawd-castle',null\)/);
  assert.match(desk, /HM\.slots\?\.some\(Boolean\)/);
  assert.doesNotMatch(desk, /clawd-castle',true/);
  assert.match(mob, /castleOpen/);
});

test('轻量同步：同刷点、靠近自动捡、驮朋友双份、限速防刷、过期清理', () => {
  assert.match(server, /function beachSyncBegin/);
  assert.match(server, /function beachSyncAttach/);
  assert.match(server, /Math\.abs\(beachDelta\(it\.x - p\.x\)\) <= 9/);
  assert.match(server, /const earners = p\.carry \? \[c\.by, p\.carry\] : \[c\.by\]/);
  assert.match(server, /maxStep = 30 \* dt \+ 6/);
  assert.match(server, /r\.timer = setTimeout\(\(\) => \{ clearTimeout\(r\.waveTimer\); BEACH_SYNC\.delete/); // 到时自动过期，不留房间
  assert.match(server, /beachSyncStop\(c\); \/\/ 断线只清/);
  assert.match(desk, /beachSrvOpen/);
  assert.match(desk, /beachSrvJoin/);
  assert.match(desk, /br-arrow/);
  assert.match(desk, /beachSyncCarry/);
});

test('海滩朋友互动全做：驮/戳/泼水/递贝壳/合影/靠近打招呼，台词按性格+造型', () => {
  for (const a of ['poke', 'splash', 'give', 'photo', 'greet']) assert.ok(server.includes(`'${a}'`), a);
  assert.match(server, /function beachSyncAct/);
  assert.match(desk, /id="brActs"/);
  for (const label of ['戳一戳', '泼水', '递贝壳', '合影']) assert.ok(desk.includes(label), label);
  assert.match(desk, /function beachActLine\(act,ps,look,target\)/);
  assert.match(desk, /tsun:\['哼，'/); // 性格开口
  assert.match(desk, /function brGreetCheck\(\)/); // 靠近自动打招呼
  assert.match(desk, /beachSyncAct',act:'greet'/);
  // 非螃蟹互动台词不带钳子梗（core 表里只有 e 变量区分）
  const fn = desk.slice(desk.indexOf('function beachActLine'), desk.indexOf('function brSelPal'));
  assert.match(fn, /const nc=look\?!!look\.cx\?\.b:isNonCrab\(\), e=nc\?'✨':'🦀'/);
});

test('驮朋友先申请：拒绝明显、10秒规则按自动跟去、拒绝后冷却', () => {
  assert.match(server, /presence\?\.cb === 1/); // 自动跟去开着才自动上身
  assert.match(server, /ends: now \+ 10000/);
  assert.match(server, /function beachSyncCarryAnswer/);
  assert.match(server, /carryCool/);
  assert.match(desk, /🙅 拒绝/);
  assert.match(desk, /no:true/); // 拒绝按钮 prominent 样式
  assert.match(desk, /#ask \.row button\.no\{background:#d64545/);
  assert.match(desk, /10 秒不拒绝，就自动上身/);
  assert.match(desk, /10 秒不确认就过期，不会上身/);
});

test('叠罗汉不错位盖人：错开偏移、缩放、名字牌错开、最多5层（有小人偶12层）', () => {
  assert.match(desk, /ups\.slice\(0,twMaxOf\(ups\)\)\.map/); assert.match(desk, /TOWER_MAX=5,TOWER_DOLLS=12/); assert.match(desk, /twIsDoll\(el\)\?null:el\._p\.by/);
  assert.match(desk, /offAcc\+=\(i%2\?1:-1\)\*Math\.round\(br\.width\*\.17\)/);
  assert.match(desk, /const sc=Math\.min\(\[\.94,\.87,\.8,\.75,\.7\]\[i\]/);
  assert.match(desk, /h\+=r\.height\*sc\*\.84/);
  assert.match(desk, /--twx/);
  assert.match(desk, /\.fr\.tower \.frtag\{left:calc\(50% \+ var\(--twx/);
});

test('服务器轻量同步真跑：同刷点、互动递贝壳、驮人申请/拒绝/自动上身', async () => {
  const seg = server.slice(server.indexOf('/*BEACH_SYNC*/'), server.indexOf('/*/BEACH_SYNC*/'));
  const sent = [];
  const timers = [];
  const ctx = vm.createContext({ console, setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimeout: () => {},
    send: (ws, m) => sent.push(m), gameName: c => c.by });
  vm.runInContext(seg + '\nglobalThis.api={beachSyncBegin,beachSyncAttach,beachSyncMove,beachSyncCarry,beachSyncCarryAnswer,beachSyncAct,BEACH_SYNC};', ctx);
  const api = ctx.api;
  const A = { by: 'alice001', peer: 'pa', ws: {}, presence: {} };
  const B = { by: 'bob00002', peer: 'pb', ws: {}, presence: {} }; // 没开自动跟去
  const C = { by: 'carol003', peer: 'pc', ws: {}, presence: { cb: 1 } }; // 开着自动跟去
  const D = { by: 'dave0004', peer: 'pd', ws: {}, presence: {} };
  const open = api.beachSyncBegin(A, { allowed: [B.by, C.by], dur: 60000 });
  assert.equal(open.ok, true);
  assert.equal(api.beachSyncAttach(B, { trip: A.by }).ok, true);
  assert.equal(api.beachSyncAttach(C, { trip: A.by }).ok, true);
  assert.equal(api.beachSyncAttach(D, { trip: A.by }).err, 'no'); // 没被邀的挂不上
  const trip = api.BEACH_SYNC.get(A.by);
  // 同刷点：所有人拿到同一份 items
  assert.equal(JSON.stringify(api.beachSyncMove(A, { x: 118, y: 30 }).items), JSON.stringify(open.items.filter(i => trip.items.find(t => t.id === i.id && !t.taken))));
  // 把 B 挪到 A 旁边，递贝壳转移
  trip.pos.get(B.by).x = 122; trip.pos.get(B.by).y = 30; trip.picked.set(A.by, 2);
  assert.equal(api.beachSyncAct(A, { act: 'give', to: B.by }).ok, true);
  assert.equal(trip.picked.get(A.by), 1); assert.equal(trip.picked.get(B.by), 1);
  assert.equal(api.beachSyncAct(A, { act: 'poke', to: B.by }).ok, true);
  assert.equal(api.beachSyncAct(A, { act: 'poke', to: B.by }).err, 'cool');
  // 驮人申请：B 没开自动跟去，拒绝后不上身且冷却
  const req = api.beachSyncCarry(A, { to: B.by });
  assert.equal(req.pending, true); assert.equal(req.carryReq.auto, false);
  assert.equal(trip.pos.get(B.by).carriedBy || '', '');
  timers.filter(x => x.ms === 10000).at(-1).fn(); // 10 秒到：没开自动跟去 -> 过期不上身
  assert.equal(trip.pos.get(B.by).carriedBy || '', '');
  assert.equal(api.beachSyncCarry(A, { to: B.by }).err, 'cool');
  // C 开着自动跟去：10 秒不确认 -> 自动上身
  trip.pos.get(C.by).x = 114; trip.pos.get(C.by).y = 30;
  const req2 = api.beachSyncCarry(A, { to: C.by });
  assert.equal(req2.carryReq.auto, true);
  assert.equal(trip.pos.get(C.by).carriedBy || '', '');
  timers.filter(x => x.ms === 10000).at(-1).fn();
  assert.equal(trip.pos.get(C.by).carriedBy, A.by);
  // 驮着捡：两人各一份
  const it = trip.items.find(i => !i.taken); it.x = 118; it.y = 30;
  const beforeA = trip.picked.get(A.by) || 0, beforeC = trip.picked.get(C.by) || 0;
  trip.pos.get(A.by).at = Date.now() - 5000;
  api.beachSyncMove(A, { x: 118, y: 30 });
  if (it.kind === 'shell') { assert.equal(trip.picked.get(A.by), beforeA + 1); assert.equal(trip.picked.get(C.by), beforeC + 1); }

});
test('海滩角色真实装扮：自己/朋友/居民/手机同行都不压成纯色螃蟹', () => {
  assert.match(desk, /['me',PNAME,LOOK,tag,118,24]/); // 自己完整 LOOK（含装扮/自绘小人）
  assert.match(desk, /function palSnap\(p\)\{const f=pfOf\(p\),look=lookOf\(p\)/); // 朋友快照带完整造型
  assert.match(desk, /if\(m\?\.look&&typeof m\.look==='object'\)return cleanLook\(m\.look\)/); // 离线/同步名单也用真实造型
  assert.match(desk, /cleanLook\(villLookSpec\(m\.res\)\)/); // 居民含心愿装备
  assert.match(desk, /look:LOOK\},\.\.\.OUT\.party/); // combparty 同步带造型
  assert.match(desk, /bp:.*map\(m=>\(\{by:m\.by,pn:m\.pn,look:beachPalLook\(m\)\}\)\)/); // 手机同行带造型
  assert.match(server, /x\.look && typeof x\.look === 'object'/); // 服务器放行 bp 造型（限大小）
  assert.match(mob, /cleanLook\(m\?\.look\|\|peer\?\.presence\?\.look/); // 手机优先用同步造型
});

test('海滩台词按造型分：螃蟹钳子梗、自绘小人中性，三语', () => {
  assert.match(desk, /function beachLine\(kind,look\)\{const nc=look\?!!look\.cx\?\.b:isNonCrab\(\)/); // 复用已有判定
  for (const k of ['go', 'special', 'pick', 'carry', 'wait', 'back']) assert.ok(desk.includes(`kind==='${k}'`), k);
  assert.match(desk, /钳子痒痒，想捡贝壳 🦀','My claws are itching/);
  assert.match(desk, /海风好舒服，想捡贝壳 ✨','Lovely sea breeze/);
  assert.match(desk, /class="brsay"/); // 海滩气泡台词
  assert.match(mob, /myLook\(\)\.cx\?\.b\?L3\('海风好舒服/); // 手机同判定
  // 中性分支不带螃蟹身体梗
  const fn = desk.slice(desk.indexOf('function beachLine'), desk.indexOf('function beachShow'));
  for (const seg of fn.matchAll(/nc\?L3\('([^']*)'/g)) assert.doesNotMatch(seg[1], /钳子|蟹壳|横着走|🦀/);
});

test('大地图+地形+浪冲+流畅（小地图已砍）', () => {
  assert.match(server, /BEACH_WORLD = \{ w: 260, h: 90 \}/);
  assert.match(server, /beachBlocked/); // 礁石沙丘绕行
  assert.doesNotMatch(server, /puddles/); assert.doesNotMatch(desk, /puddles|br-terr\.puddle/); // 坑去掉
  assert.match(server, /beachSpawnPos\(\)/); assert.match(desk, /br-deco/); // 刷点均匀随机 + 简洁装饰
  assert.match(server, /waveTimer = setTimeout/); // 每趟一波浪冲刷新
  assert.match(server, /dur \* 0\.55/);
  assert.match(desk, /id="brWorld"/);
  assert.doesNotMatch(desk, /brMap|br-map|mapCover/); // 小地图整个砍掉，不留占位
  assert.match(desk, /requestAnimationFrame\(step\)/); // rAF 插值镜头/移动
  assert.match(desk, /translate3d/);
  assert.match(desk, /位置同步节流 600ms/);
  assert.match(desk, /br-low/); // 低端降特效
  assert.match(desk, /hardwareConcurrency/);
  assert.match(desk, /浪冲上来了/);
  assert.match(desk, /function brBlocked\(x,y\)/);
});

test('沙滩背景按时间自动换：白天A黄昏B夜里C，手机同步', () => {
  const m = desk.match(/function brTod\(h=new Date\(\)\.getHours\(\)\)\{return ([^}]*)\}/);
  assert.ok(m);
  const tod = h => eval(m[1].replace(/\bh\b/g, h));
  assert.equal(tod(6), 'day'); assert.equal(tod(12), 'day'); assert.equal(tod(16), 'day');
  assert.equal(tod(17), 'dusk'); assert.equal(tod(19), 'dusk');
  assert.equal(tod(20), 'night'); assert.equal(tod(23), 'night'); assert.equal(tod(0), 'night'); assert.equal(tod(5), 'night');
  assert.match(desk, /#beachscene\.tod-dusk\{--bsky1:#f2a9a0/); // B 黄昏柔粉
  assert.match(desk, /#beachscene\.tod-night\{--bsky1:#0d2438/); // C 夜晚星空海
  assert.match(desk, /\.br-scene::before\{content:"";[^}]*border-radius:50%[^}]*radial-gradient\(circle at 42% 42%,#fff7d6,#ffd76e/); // 太阳 CSS 圆盘不用 emoji（Windows 会渲染成黑字形）
  assert.match(desk, /tod-night \.br-scene::before\{background:radial-gradient/);
  assert.match(desk, /BSRV\?\.peers/); assert.match(server, /同一个海滩：已有没满的趟就加入它/);
  assert.match(desk, /classList\.toggle\('tod-night',tod==='night'\)/);
  assert.match(mob, /\.mbeach\.tod-dusk\{/); assert.match(mob, /\.mbeach\.tod-night\{/);
  assert.match(mob, /_bh>=17&&_bh<20\?'dusk':_bh>=6&&_bh<17\?'day':'night'/); // 手机同一套时段
  assert.match(mob, /_btod==='night'\?'🌙'/);
});

test('沙滩带+网游走路：不进海、恒速走、壁纸分层', () => {
  assert.match(desk, /BR_SAND=\{y0:6,y1:38\}/);
  assert.match(desk, /y=brClampY\(y\); \/\/ 点到海里也只走到水边沙滩带/);
  assert.match(desk, /BR\.target=\{x,y,done\}/); // 点地设目标，rAF 恒速走过去，不瞬移
  assert.match(desk, /stepToward\(cur,BR\.target,BR_SPEED\)/);
  assert.match(desk, /br-mark/); // 点击标记圈
  assert.match(desk, /\.bactor\.walking svg\{animation:brWalk/);
  assert.match(desk, /\.bactor\.picking svg\{animation:brPick/);
  assert.match(desk, /--bsky1:/); assert.match(desk, /tod-dusk\{--bsky1:/); assert.match(desk, /tod-night\{--bsky1:/);
  assert.match(server, /BEACH_SAND = \{ y0: 6, y1: 38 \}/);
  assert.match(server, /y = 8 \+ Math\.random\(\) \* 28/); // 刷点只在沙滩带
  assert.match(mob, /Math\.min\(36,\(r\.bottom-e\.clientY\)/); // 手机点海滩不进海
});
