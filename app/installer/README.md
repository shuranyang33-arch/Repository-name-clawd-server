# Windows 一键安装程序 xiaoqian-setup.exe

把已经发布的 Windows 版文件（和 xiaoqian-win.zip 里一模一样）包成一个双击就装好的安装程序：
不用选位置，首次安装到 %LOCALAPPDATA%\Programs\小钳，桌面和开始菜单加「小钳」图标，装好自动打开；已安装用户沿用原安装位置。
数据还在 %APPDATA%\Clawd，卸载不删数据。自动更新照常（安装文件夹是用户自己的，能被新版覆盖）。

出一个新的（PowerShell，在本文件夹里）：

    Expand-Archive <xiaoqian-win.zip> app-win
    Copy-Item ..\icon.ico .
    npm i --no-save electron-builder@25.1.8
    npx electron-builder --win nsis --x64 --prepackaged app-win

产物：out\xiaoqian-setup.exe。electronVersion 要和 app-win 里 Clawd.exe 的 Electron 版本一致（现在 33.4.11）。
注意：安装 / 卸载时会关掉所有正在运行的 Clawd.exe（按进程名），在自己电脑上测试时会关掉你正在用的那只。

传到 GitHub Release（文件名必须是 xiaoqian-setup.exe）和 itch。下载页的 Windows 和 Mac 链接分别固定到有对应文件的 Release；发布新版时，确认文件可下载后再更新 download.html 里的链接和版本说明。xiaoqian-win.zip 不能删：自动更新要用它。
