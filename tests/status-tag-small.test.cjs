const{test}=require('node:test');const assert=require('node:assert');const fs=require('fs');
const d=fs.readFileSync('clawd2/index.html','utf8');
test('只剩头旁一个状态气泡，旧赶海/在家文字牌清掉',()=>{assert.doesNotMatch(d,/outsign|frsign/);assert.match(d,/id="petst" class="stbub"/);assert.match(d,/\.stbub i\{[^}]*max-width:0/);assert.match(d,/#pet:hover \.stbub i[^}]*max-width:32px/)});
test('朋友与赶海也只有气泡图标',()=>{assert.match(d,/frtag stbub/);assert.match(d,/\.bactor \.stbub\{/);assert.doesNotMatch(d,/\.mdnote\{[^}]*background:(?!none)/)});
test('说话气泡干净版：奶油底棕边圆角16小圆点尾巴弹出',()=>{
  assert.match(d,/#bub\{[^}]*background:#FFF8F1[^}]*border:1px solid #D9C7BA;padding:5px 10px;border-radius:16px/);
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
test('说话气泡不和别人的重叠：朋友气泡/云朵让位，朋友说话藏云朵',()=>{
  assert.match(d,/\.fr:has\(>\.fbub\.on\) \.frtag\{opacity:0!important;visibility:hidden/); /* 朋友说话藏它的状态云朵 */
  assert.match(d,/说话气泡避让：自己的 #bub 不动/);
  assert.match(d,/document\.querySelectorAll\('\.fr \.fbub\.on'\)/); /* 朋友说话气泡纳入避让 */
  assert.match(d,/if\(speech\.some\(o=>area\(cur,o\)>4\)\)\{place\(cur,speech\)/); /* 状态云朵避开说话气泡 */
  assert.match(d,/requestAnimationFrame\(\(\)=>bubAvoid\(true\)\);setTimeout\(\(\)=>bubAvoid\(true\),260\)/); /* 自己说话时重排 */
  assert.match(d,/requestAnimationFrame\(\(\)=>\{b\.classList\.add\('on'\);bubAvoid\(true\)\}\)/); /* 朋友说话时重排 */
  assert.match(d,/\.fr \.fbub\.fbub-wait\{opacity:0!important\}/); /* 放不下时朋友气泡等对方说完 */
  assert.match(d,/e\.classList\.toggle\('fbub-wait',speech\.some\(o=>area\(it,o\)>4\)\)/);
});

test('大气泡字小一点且不挡角色：11px、限宽限高、底边在头顶/帽子上方',()=>{
  assert.match(d,/#bub\{[^}]*bottom:calc\(var\(--ph\) \+ 18px \+ var\(--hat,0px\)\)[^}]*max-width:min\(150px,[^}]*max-height:54px;overflow:hidden;font-size:11px;line-height:1\.3/);
  assert.match(d,/\.fr \.fbub\{[^}]*bottom:calc\(100% \+ 10px\)[^}]*max-width:140px;max-height:46px;overflow:hidden;font-size:11px;line-height:1\.3/);
});
