// 截图演示场景：scene.html#desk / group / dm / dress / home
setTimeout(()=>{try{
document.documentElement.style.background='linear-gradient(160deg,#9cc9e8 0%,#c6def0 45%,#f3d9c4 100%)';
const s=location.hash.slice(1)||'desk';
__t(`room={emit:async()=>({}),_request:async()=>({ok:true}),peers:()=>[]};myPeer='me1';myName='小鱼';
FRIENDS={b1:{name:'小林',pn:'阿蟹',t:Date.now()}};saveFriends();
window.L1={c:'#7fb8e6',h:'beanie',x:'none',s:'red',g:'none',f:'none'};
allFriends=[{peer:'p1',by:'b1',presence:{pn:'阿蟹',nick:'小林',look:L1,vis:true,grp:'',gc:true}}];
HM.coins=128;saveHome();refreshYard();AFF=46;showAff();`);
if(s==='desk'){__t(`say('今天也一起加油吧 ✨',99999)`)}
if(s==='group'){__t(`glog=[];setChat(true);setTab('group');renderGroup();
[{k:'u',peer:'p1',by:'b1',n:'小林',pn:'阿蟹',look:L1,t:'今天谁去赶海？'},
 {k:'a',peer:'p1',by:'b1',n:'小林',pn:'阿蟹',look:L1,t:'我我我！上次捡到一顶毛线帽 🧶'},
 {k:'u',peer:'me1',by:'me',n:'小鱼',pn:'小钳',look:LOOK,t:'带上小钳一起～'},
 {k:'a',peer:'me1',by:'me',n:'小鱼',pn:'小钳',look:LOOK,t:'好耶，我去拿小桶 🪣'}].forEach(m=>pushG(m));`)}
if(s==='dm'){__t(`DMS={};dmAdd('b1',false,'下午有空一起串门吗？');dmAdd('b1',true,'好呀，我把小钳派过去 🦀');dmAdd('b1',false,'阿蟹已经在门口等了 😆');setChat(true);dmOpen('b1');`)}
if(s==='dress'){__t(`setChat(true);setTab('dress');`)}
if(s==='home'){__t(`setChat(true);setTab('home');`)}
}catch(e){document.title='ERR '+e}},900);
