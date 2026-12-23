const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');

test('no hide-character toggle; workshop pet drags separately instead', () => {
  assert.doesNotMatch(src, /ws-hidepet|wsHidePet|隐藏角色/);
  assert.match(src, /角色挡住画板？直接拖它移开，双击它归位/);
  assert.match(src, /wsPetOff=store\.get\('clawd-wspetoff',null\)/);
});

test('dragging the pet in the workshop moves only the offset, not P (panel stays)', () => {
  assert.match(src, /wsDrag=mode==='chat'&&!wsViewMode&&\$\('panel'\)\.classList\.contains\('ws-open'\)/);
  assert.match(src, /if\(d\.wsPet\)\{if\(!desktop\?\.\window\)/);
  assert.match(src, /wsPetOff=\{x:Math\.round\(Math\.max\(a\.x-d\.p\.x/);
  // offset persisted, pet position not saved on workshop drag
  assert.match(src, /if\(wp\)store\.set\('clawd-wspetoff',wsPetOff\);else savePos\(\)/);
});

test('fit expands the window toward the drag and pins the panel in place', () => {
  assert.match(src, /const wsOff=\(mode==='chat'&&!wsViewMode&&\$\('panel'\)\.classList\.contains\('ws-open'\)/);
  assert.match(src, /if\(wsOff\.x>0\)want\.width\+=wsOff\.x;else\{want\.x\+=wsOff\.x;want\.width-=wsOff\.x\}/);
  assert.match(src, /if\(wsOff\.y>0\)want\.height\+=wsOff\.y;else\{want\.y\+=wsOff\.y;want\.height-=wsOff\.y\}/);
  assert.match(src, /--wspanelh',\(h-16\)\+'px'/);
  // transform only while panel + workshop open and not expanded: pet auto-returns otherwise
  assert.match(src, /\.wrap\.chat:not\(\.ws-expanded\)\.ws-petmoved:has\(#panel\.ws-open\) #pet/);
  assert.match(src, /\.wrap\.chat:not\(\.ws-expanded\)\.ws-petmoved:has\(#panel\.ws-open\) #panel\{transform:translate\(var\(--wspanelx/);
});

test('double-click in the workshop resets the offset instead of closing the panel', () => {
  assert.match(src, /ws-open'\)&&\(wsPetOff\.x\|\|wsPetOff\.y\)\)\{wsPetOff=\{x:0,y:0\}/);
});
