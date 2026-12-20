const{test}=require('node:test');const assert=require('node:assert');const fs=require('fs');
const d=fs.readFileSync('clawd2/index.html','utf8'),m=fs.readFileSync('mobile.html','utf8');
test('主宠状态标签在头顶上方小而半透明不挡造型',()=>{assert.match(d,/#outsign\{[^}]*bottom:calc\(100% \+ 1px\)[^}]*font-size:9px/);assert.doesNotMatch(d,/#outsign\{[^}]*top:50%/);assert.match(d,/#outsign\{[^}]*opacity:\.82[^}]*pointer-events:none/)});
test('朋友与手机标签同步缩小',()=>{assert.match(d,/\.frtag\{[^}]*font-size:8\.5px/);assert.match(m,/\.mtag\{[^}]*font-size:9px/)});
