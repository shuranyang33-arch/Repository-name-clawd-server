const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8');
const core = html.slice(html.indexOf('/*CRABFIT*/'), html.indexOf('/*/CRABFIT*/'));
const ctx = { CS: 8 };
vm.createContext(ctx);
vm.runInContext(core + ';this.crabView=crabView;', ctx);
const { crabView } = ctx;

// 像素元组 [x,y,颜色,h,w]，和 pixels() 一致
const px = (x, y, h = 1, w = 1) => [x, y, '#000', h, w];
const inside = (view, x, y, w = 1, h = 1) => {
  const [vx, vy, side] = view;
  return x >= vx && y >= vy && x + w <= vx + side && y + h <= vy + side;
};

test('普通螃蟹取景不变：默认 17×17，不被缩小', () => {
  // 身体 0..14、帽子 y=-6、鞋 y=8.55 高 1.5
  const v = crabView([px(0, 0), px(13, 7), px(2, -6), px(1, 8.55, 0.55, 1.5)]);
  assert.deepEqual([...v], [-1.5, -6.5, 17]);
});

test('24×20 自绘小人整只装下，不裁左右和头顶', () => {
  // cxDim 24×20: x0=-5,y0=-10，整幅 -5..19 × -10..10（旧固定取景四边裁 3.5 格）
  const v = crabView([px(-5, -10), px(18, -10), px(-5, 9), px(18, 9)]);
  assert.ok(inside(v, -5, -10) && inside(v, 18, 9), JSON.stringify(v));
  assert.ok(v[2] >= 24.5, 'side ' + v[2]);
});

test('大装扮/适配偏移超出默认取景也装下，且居中', () => {
  const v = crabView([px(-9, -12), px(20, 12)]);
  assert.ok(inside(v, -9, -12) && inside(v, 20, 12), JSON.stringify(v));
  const [vx, vy, side] = v;
  assert.ok(Math.abs((vx + side / 2) - 6) < 1e-9 && Math.abs((vy + side / 2) - 0.5) < 1e-9);
});

test('顶栏/好友/宝宝/贴纸都走自动取景，没有固定取景残留', () => {
  assert.match(html, /function crab\(cv,look,sleep,f=0\)\{[^\n]*drawPix\(cv,pixels\(look,sleep,f,cv\._sit\)\)/);
  assert.match(html, /drawPix\(cv,stkPix\(/);
  assert.ok(!html.includes('g.setTransform(CS,0,0,CS,1.5*CS,6.5*CS)'));
  // 小屏 CSS 尺寸不变：整只缩放进框，不靠裁切
  assert.match(html, /#me\{width:min\(42vw,152px\);height:min\(42vw,152px\)/);
});
