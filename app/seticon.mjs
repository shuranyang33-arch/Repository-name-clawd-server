import * as ResEdit from 'resedit';import * as PE from 'pe-library';import fs from 'fs';
// 在 Linux 上也能给 Xiaoqian.exe 换图标（不需要 Windows/wine）
const [exe,ico]=process.argv.slice(2);
const data=fs.readFileSync(exe);const pe=PE.NtExecutable.from(data,{ignoreCert:true});const res=PE.NtExecutableResource.from(pe);
const icon=ResEdit.Data.IconFile.from(fs.readFileSync(ico));
const groups=ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
console.log('existing groups',groups.map(g=>[g.id,g.lang]));
const id=groups[0]?.id??1,lang=groups[0]?.lang??1033;
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries,id,lang,icon.icons.map(i=>i.data));
const pkg=JSON.parse(fs.readFileSync(new URL('./package.json',import.meta.url),'utf8'));
if(!/^\d+\.\d+\.\d+$/.test(pkg.version)||pkg.version.split('.').some(n=>Number(n)>65535))throw new Error('Invalid application version: '+pkg.version);
const versions=ResEdit.Resource.VersionInfo.fromEntries(res.entries);
if(!versions.length)throw new Error('Executable has no version information');
for(const v of versions){
  const languages=v.getAllLanguagesForStringValues();
  if(!languages.length)throw new Error('Executable has no version string languages');
  for(const language of languages){
    v.setFileVersion(pkg.version+'.0',language.lang);
    v.setProductVersion(pkg.version+'.0',language.lang);
    v.setStringValues(language,{ProductName:pkg.productName+' (Xiaoqian)',FileDescription:pkg.productName+' (Xiaoqian)',InternalName:'Xiaoqian',OriginalFilename:'Xiaoqian.exe'});
  }
  v.outputToResourceEntries(res.entries);
}
res.outputResource(pe);fs.writeFileSync(exe,Buffer.from(pe.generate()));console.log('done',id,lang);
