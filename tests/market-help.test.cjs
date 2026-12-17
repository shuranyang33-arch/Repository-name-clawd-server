const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
test('market help: five plain-language terms, trilingual, collapsed',()=>{
  assert.match(html,/el\('details','market-help'\)/);
  assert.doesNotMatch(html,/market-help'\)[^;]*\.open=true/);
  for(const s of ['这几个词什么意思','借钱买，涨了赚更多，跌了也亏更多','赌它跌，跌了赚钱，涨了亏钱','把这单结束掉，拿回剩下的钱','亏到线了，系统强制结束，本金没了','花钱买小道消息，猜明天涨跌，不一定真',
    'What do these words mean','Borrow to buy','Bet it falls','End this trade and take back what is left','your stake is gone','Pay for a rumor',
    'Was bedeuten diese Wörter','Mit geliehenen Muscheln kaufen','Auf Fallen setzen','Diesen Handel beenden','der Einsatz ist weg','Für ein Gerücht'])
    assert.ok(html.includes(s),s);
  for(const b of ['tipBtn.title=','longBtn.title=','shortBtn.title=','closeBtn.title='])assert.ok(html.includes(b),b);
  assert.match(html,/\.market-help\{/);assert.match(html,/\.market-help-r\{/);
});
test('danger zone counts unchanged',()=>{for(const [p,n] of [['fit(',40],['setBounds',2],['through',19],['poll(',5],['setInterval',50],['resize',9],['unhandledrejection',0]])
  assert.equal(html.split(p).length-1,n,p)});
