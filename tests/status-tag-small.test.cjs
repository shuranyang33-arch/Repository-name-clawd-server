const{test}=require('node:test');const assert=require('node:assert');const fs=require('fs');
const d=fs.readFileSync('clawd2/index.html','utf8');
test('只剩头旁一个状态气泡，旧赶海/在家文字牌清掉',()=>{assert.doesNotMatch(d,/outsign|frsign/);assert.match(d,/id="petst" class="stbub"/);assert.match(d,/\.stbub i\{[^}]*max-width:0/);assert.match(d,/#pet:hover \.stbub i[^}]*max-width:32px/)});
test('朋友与赶海也只有气泡图标',()=>{assert.match(d,/frtag stbub/);assert.match(d,/\.bactor \.stbub\{/);assert.doesNotMatch(d,/\.mdnote\{[^}]*background:(?!none)/)});
test('说话气泡干净版：奶油底棕边圆角18小圆点尾巴弹出',()=>{
  assert.match(d,/#bub\{[^}]*background:#FFF8F1[^}]*border:1px solid #D9C7BA;padding:6px 12px;border-radius:18px/);
  assert.doesNotMatch(d,/#bub\{[^}]*radial-gradient/); /* 不画真云轮廓 */
  assert.match(d,/#bub\{[^}]*transform:scale\(\.6\)[^}]*transform-origin:48px 100%/);
  assert.match(d,/#bub\.on\{opacity:1;transform:scale\(1\)/);
  assert.match(d,/#bub\{[^}]*min-width:min\(56px,calc\(100% - 30px - var\(--pex,0px\) - var\(--pl,0px\)\)\)/); /* 短句至少56px尾巴不飘出，贴右边缘时不撑出窗口 */
  assert.match(d,/#bub::before\{[^}]*left:46px;bottom:-8px;width:5px/);
  assert.match(d,/#bub::after\{[^}]*left:43px;bottom:-13px;width:3px/);
  assert.match(d,/\.wrap\.bubbling #petst\{opacity:0!important;visibility:hidden;pointer-events:none!important;transition:opacity \.18s ease,visibility 0s \.18s\}/); /* 云朵先淡出再藏 */
  assert.match(d,/\.hflip #bub\{left:auto;right:calc\(/);assert.match(d,/\.hflip #bub::before\{left:auto;right:46px\}/);
  assert.match(d,/\.vflip #bub::before\{bottom:auto;top:-8px\}/);
});
