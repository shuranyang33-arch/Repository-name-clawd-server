const{test}=require('node:test');const assert=require('node:assert');const fs=require('fs');
const d=fs.readFileSync('clawd2/index.html','utf8');
test('只剩头旁一个状态气泡，旧赶海/在家文字牌清掉',()=>{assert.doesNotMatch(d,/outsign|frsign/);assert.match(d,/id="petst" class="stbub"/);assert.match(d,/\.stbub i\{[^}]*max-width:0/);assert.match(d,/#pet:hover \.stbub i[^}]*max-width:160px/)});
test('朋友与赶海也只有气泡图标',()=>{assert.match(d,/frtag stbub/);assert.match(d,/\.bactor \.stbub\{/);assert.doesNotMatch(d,/\.mdnote\{[^}]*background:(?!none)/)});
