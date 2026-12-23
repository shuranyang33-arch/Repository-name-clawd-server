const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const mob=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
test('frame thumbnails drag with insertion line and move buttons',()=>{
 assert.match(html,/ws-fthumb/);assert.match(html,/ws-fline/);assert.match(html,/wsMoveFrame\(from,ins\)/);
 assert.match(html,/前移/);assert.match(html,/后移/);assert.match(html,/function wsMoveFrame/);
 assert.match(html,/if\(wsFi===from\)wsFi=to/); // selected follows
});
test('sleep has own frame set, copy all, old single frame loads',()=>{
 assert.match(html,/wsAltFr/);assert.match(html,/从普通复制全部帧/);assert.match(html,/wsCopyNormalToSleep/);
 assert.match(html,/cxFr\(sleep\)\.map/); // old 1-frame and new multi both parse
 assert.match(html,/an\?animIx\(cbF\.length/); // desktop sleep animates
 assert.match(mob,/\[\.\.\.F\[fr%F\.length\]\]/); // mobile sleep animates
});
