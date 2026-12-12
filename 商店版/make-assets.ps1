# 从 icon.png 生成商店要的图块图片（像素风，用最近邻放大缩小，边缘不糊）
param([string]$Icon = "$PSScriptRoot\icon.png", [string]$Out = "$PSScriptRoot\build\appx")
Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Force $Out | Out-Null
$src = [System.Drawing.Image]::FromFile($Icon)
function Save-Tile([string]$name, [int]$w, [int]$h, [double]$fill) {
  $bmp = New-Object System.Drawing.Bitmap $w, $h
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
  $g.Clear([System.Drawing.Color]::Transparent)
  $s = [int][Math]::Round([Math]::Min($w, $h) * $fill)
  $g.DrawImage($src, [int](($w - $s) / 2), [int](($h - $s) / 2), $s, $s)
  $g.Dispose(); $bmp.Save((Join-Path $Out $name), [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
}
Save-Tile 'StoreLogo.png' 50 50 1
Save-Tile 'Square44x44Logo.png' 44 44 1
Save-Tile 'Square44x44Logo.targetsize-256_altform-unplated.png' 256 256 1
Save-Tile 'Square150x150Logo.png' 150 150 0.8
Save-Tile 'Wide310x150Logo.png' 310 150 0.8
Save-Tile 'LargeTile.png' 310 310 0.8
Save-Tile 'SmallTile.png' 71 71 0.8
$src.Dispose()
Get-ChildItem $Out | Select-Object Name, Length
