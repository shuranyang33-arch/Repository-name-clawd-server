const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const desk=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const mob=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
test('desktop lev position: big +/- shells, percent of stake, red gain green loss',()=>{
  assert.match(desk,/\.market-pnl\{[^}]*font-size:19px[^}]*font-weight:800/);
  assert.match(desk,/\.market-pnl\.up\{color:#c43f4d\}\.market-pnl\.down\{color:#21805f\}/);
  assert.match(desk,/pnl=eq-Math\.round\(x\.margin\|\|0\),pct=x\.margin\?pnl\/x\.margin\*100:0/);
  assert.match(desk,/▲ '\+L3\('赚 '/);assert.match(desk,/▼ '\+L3\('亏 '/);
  assert.match(desk,/Math\.abs\(pct\)\.toFixed\(1\)\+'%\)'/);
  assert.match(desk,/L3\('本金 ','stake ','Einsatz '\)/); // 百分比分母看得见
});
test('mobile lev position: big +/- shells, percent of stake, red gain green loss',()=>{
  assert.match(mob,/\.mk \.levpnl\{[^}]*font-size:22px[^}]*font-weight:800/);
  assert.match(mob,/\.mk \.up\{color:var\(--up\)\}\.mk \.down\{color:var\(--down\)\}/);
  assert.match(mob,/pnl=eq-Math\.round\(x\.margin\|\|0\),pct=x\.margin\?pnl\/x\.margin\*100:0/);
  assert.match(mob,/▲ '\+L3\('赚 '/);assert.match(mob,/▼ '\+L3\('亏 '/);
  assert.match(mob,/Math\.abs\(pct\)\.toFixed\(1\)\+'%\)'/);
  assert.match(mob,/L3\('本金 ','stake ','Einsatz '\)/);
});
