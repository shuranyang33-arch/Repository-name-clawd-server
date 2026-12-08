import * as ResEdit from 'resedit';import * as PE from 'pe-library';import fs from 'fs';
// 在 Linux 上也能给 Clawd.exe 换图标（不需要 Windows/wine）
const [exe,ico]=process.argv.slice(2);
const data=fs.readFileSync(exe);const pe=PE.NtExecutable.from(data,{ignoreCert:true});const res=PE.NtExecutableResource.from(pe);
const icon=ResEdit.Data.IconFile.from(fs.readFileSync(ico));
const groups=ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
console.log('existing groups',groups.map(g=>[g.id,g.lang]));
const id=groups[0]?.id??1,lang=groups[0]?.lang??1033;
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries,id,lang,icon.icons.map(i=>i.data));
res.outputResource(pe);fs.writeFileSync(exe,Buffer.from(pe.generate()));console.log('done',id,lang);
