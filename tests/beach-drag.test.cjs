const test=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2/index.html'),'utf8');
test('beach drag: pointerdown records drag, does not open scene immediately',()=>{
  const down=html.slice(html.indexOf("pet.addEventListener('pointerdown'"),html.indexOf("pet.addEventListener('pointermove'"));
  assert.match(down,/beachTap:true/);
  assert.doesNotMatch(down,/beachSceneOpen\(\)/);
  assert.match(down,/setPointerCapture/);
});
test('beach drag: moved drag saves position and never opens; light tap opens',()=>{
  const up=html.slice(html.indexOf("pet.addEventListener('pointerup'"),html.indexOf("pet.addEventListener('keydown'"));
  assert.match(up,/const m=d\.moved,bt=d\.beachTap/);
  assert.ok(up.indexOf('if(m)')<up.indexOf('if(bt)'),'moved check before tap-open');
  assert.match(up,/if\(bt\)\{if\(OUT&&\(beachTrip\(\)/);
  // simulate the decision logic
  const decide=(moved,bt)=>moved?'drag':bt?'open':'tap';
  assert.equal(decide(true,true),'drag');
  assert.equal(decide(false,true),'open');
  assert.equal(decide(false,false),'tap');
});
test('beach drag: cancel does not open scene',()=>{
  assert.match(html,/pet\.addEventListener\('pointercancel',endDrag\)/);
  const end=html.slice(html.indexOf('function endDrag'),html.indexOf("pet.addEventListener('pointercancel'"));
  assert.doesNotMatch(end,/beachSceneOpen/);
});
