param([string]$Zip,[string]$Tag)
$ErrorActionPreference='Stop'
$repo='shuranyang33-arch/Repository-name-clawd-server'
$cred = cmd /c "git credential fill < `"$PSScriptRoot\cq.txt`""
$tok = ($cred | Where-Object { $_ -like 'password=*' }) -replace '^password=',''
if(-not $tok){ throw 'no credential' }
$H=@{Authorization="token $tok"; Accept='application/vnd.github+json'; 'User-Agent'='clawd-release'}
$body = @'
**Windows 安装包**：下载下面的 `xiaoqian-win.zip`，解压到任意文件夹（比如 `C:\小钳`），双击里面的 `Xiaoqian.exe`。

第一次打开 Windows 可能会弹「Windows 已保护你的电脑」：点 **更多信息 → 仍要运行**。这是因为安装包没有花钱买签名，不是病毒。

装好以后会自己更新，不用再来下载。
'@
$rel = Invoke-RestMethod -Method Post -Uri "https://api.github.com/repos/$repo/releases" -Headers $H -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes((@{tag_name=$Tag;target_commitish='main';name="小钳 $Tag";body=$body;make_latest='true'} | ConvertTo-Json)))
$up = $rel.upload_url -replace '\{.*\}',''
$a = Invoke-RestMethod -Method Post -Uri "$up`?name=xiaoqian-win.zip" -Headers $H -ContentType 'application/zip' -InFile $Zip -TimeoutSec 1200
"release: $($rel.html_url)"
"asset: $($a.browser_download_url) size=$($a.size) state=$($a.state)"
