const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const page = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const wf = fs.readFileSync(path.join(__dirname, '..', 'app', 'release-page-workflow.yml.txt'), 'utf8');

test('数据库请求超时10秒内，客户端15秒放弃前先有结果', () => {
  assert.match(server, /fetch\(DB_URL \+ '\/pipeline'[^\n]*AbortSignal\.timeout\(10000\)/);
  assert.doesNotMatch(server, /AbortSignal\.timeout\(20000\)/);
});

test('先连数据库再开门接连接，关机优雅断开', () => {
  const listen = server.indexOf('server.listen(PORT');
  const race = server.indexOf('Promise.race([dbLoaded');
  assert.ok(race > 0 && listen > race, 'listen 必须在等数据库之后');
  assert.match(server, /c\.ws\.close\(1012, 'restarting'\)/);
  assert.match(server, /server\.close\(\)/);
});

test('自动领礼物安静重试，连续失败超5分钟才提示一次', () => {
  assert.match(page, /giftFailSince/);
  assert.match(page, /Date\.now\(\)-giftFailSince>5\*60000/);
  assert.match(page, /giftWarned=true;say\(L3\('连接服务器有点慢/);
  assert.doesNotMatch(page, /giftFails===2\|\|giftFails===6/);
  assert.match(page, /giftFails=0;giftFailSince=0;giftWarned=false/); // 连上后重新计时
  assert.match(page, /if\(!btlOK\(\)\)\{giftRetry\(20000\);return\}/); // 没连上不断重试链
});

test('部署只跑一次：workflow 最后推 deploy 分支，Suga 盯 deploy', () => {
  assert.match(wf, /git push --force origin HEAD:refs\/heads\/deploy/);
  assert.match(wf, /workflow_run:/); // 发版 token 提交不触发 push，靠它同步 deploy
  assert.doesNotMatch(wf, /paths:\s*\n\s*- 'clawd2\/index\.html'/); // 不再只监听页面文件
});
