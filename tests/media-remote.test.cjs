const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const main=fs.readFileSync(path.join(__dirname,'..','app','main.js'),'utf8');
/* Claude 建议 2026-12-23：网易云 VIP 不走 cookie/非官方 API，用 Windows SMTC 当遥控，
   歌由官方客户端播，小钳只读歌名、暂停、切歌。 */
test('remote shell: SMTC via PowerShell WinRT, whitelisted actions',()=>{
  assert.ok(main.includes("h('mediaRemote'"),'handler exists');
  assert.ok(main.includes('GlobalSystemMediaTransportControlsSessionManager'),'uses SMTC');
  assert.ok(main.includes("['info', 'toggle', 'next', 'prev']"),'actions whitelisted');
  assert.ok(main.includes('TryTogglePlayPauseAsync')&&main.includes('TrySkipNextAsync')&&main.includes('TrySkipPreviousAsync'),'play/pause/next/prev');
  assert.ok(main.includes('TryGetMediaPropertiesAsync'),'reads title/artist');
  assert.ok(/cloudmusic\|netease/.test(main),'prefers NetEase session');
  assert.ok(/xiaoqian\|clawd/.test(main),'excludes own embedded-player session');
  assert.ok(!/MUSIC_U|cookie/i.test(main.slice(main.indexOf('MEDIA_PS'),main.indexOf("h('getBounds'"))),'no account cookie anywhere');
  assert.ok(main.includes("process.platform !== 'win32'"),'non-Windows says unsupported');
});
test('remote page: card in playlist area, polls only while visible',()=>{
  assert.ok(html.includes('function pomoRemoteBlk('),'remote card exists');
  assert.ok(html.includes("window.lite.invoke('mediaRemote',a)"),'calls shell');
  assert.ok(html.includes('电脑上正在播（遥控）'),'discoverable heading');
  assert.ok(html.includes('VIP 歌在网易云里播，小钳只当遥控器'),'explains VIP route');
  assert.ok(html.includes('document.contains(REMOTE_W)'),'polling stops when card gone');
  assert.ok(html.includes('遥控要新版桌面程序'),'old shell told to update');
  assert.ok(html.includes('const rb=pomoRemoteBlk();if(rb)body.appendChild(rb);'),'shown at top of expanded playlist area');
});
