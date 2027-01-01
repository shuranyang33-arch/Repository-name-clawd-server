// 手机首页只留小钳、第一次不用看说明、断网能用、不悄悄丢（2027-01-01 小鲨建议，舒然转来）
const { test } = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const mob = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8'), server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
test('首页下面最多五个入口', () => { const i = mob.indexOf('const DOCK=()=>['), l = mob.slice(i, mob.indexOf('\n', i)); assert.equal((l.match(/\['\w+',L3\(/g) || []).length, 5); });
test('新人一步一步带：先戳，再喂', () => { assert.match(mob, /'戳戳我','Poke me'/); assert.match(mob, /tutNext\('pet'\)/); assert.match(mob, /tutNext\('feed'\)/); });
test('断网能打开；没同步上要说出来', () => { assert.match(server, /c\.addAll\(\['\/m','\/icon\.png'\]\)/); assert.match(mob, /没网，改动先存在手机里/); assert.match(mob, /还没同步上，会接着试/); });
test('拖着走和摸头以后，不会再误触发一次戳', () => { assert.match(mob, /meCv\.onclick=e=>\{if\(Date\.now\(\)-grSkip<350\)return/); });
