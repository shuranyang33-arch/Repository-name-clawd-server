# 小钳 / Clawd 桌宠：给 Gemini CLI 的交接说明

你接手的是「小钳」：一只住在电脑桌面上的像素小螃蟹，可以加好友、串门、群聊、赶海、换装、自己画装扮。
项目主人不是程序员，用中文交流，在外面时用 iPhone。请用中文、像朋友一样说话，少用术语，一次只问一个问题。

更详细的历史和每一批改动在 `交接/待办清单.md`（最后一节是 2026-12-08 的内容）。

## ⚠️ 先读这里：改了文件 ≠ 主人能看到（12-08 出过的错）

之前你一直在改本文件夹里的文件，然后说“已更新”，但主人打开的小钳根本没用到这些文件，所以什么变化都没看到。以后照下面做：

1. **页面源码**：`clawd2/index.html`，页面要改的东西都改这里。
2. **生成页面**：在本文件夹的 `app` 里运行（PowerShell）：

       $env:CLAWD_SRC = "../clawd2/index.html"; node build-page.js https://repository-name-clawd-server.onrender.com

   会生成 `app/page/index.html`、`shim.js`、`version.json`。
3. **主人电脑上真正运行的程序**是 `C:\Clawd\Clawd.exe`，它加载的页面在 `C:\Clawd\resources\app\page\`。改完要先把这个文件夹备份一份，再把 `app/page` 的三个文件复制进去，然后彻底关掉所有 Clawd 进程，再打开 `C:\Clawd\Clawd.exe`。
4. **程序也会从服务器下载页面**，放到 `%APPDATA%\Clawd\page-update`，两边谁的 `version.json` 里 `v` 大就用谁。所以本地页面一定要用 `build-page.js` 重新生成，这样 v 才会更新，不能只手动改 `index.html`。
5. **服务器代码**是仓库最外层的 `server.js`（`package.json`、`admin.html`、`download.html`、`mobile.html`、`lite/` 也都在最外层）。**绝对不要把它们挪进子文件夹**。12-08 有一次挪进了 `server/`，Render 找不到 `package.json`，部署一直失败。只改在本地没有用：要先 `node --check server.js`，然后 git commit，再 push 到 main。push 完要去 Render 控制台的 Events 确认这次提交显示 **Deploy live**；如果显示 Deploy failed，就要去看部署日志。
6. **桌面上只有「小螃蟹 Clawd」图标打开的是 `C:\Clawd\Clawd.exe`**。「Clawd 桌宠」图标和开机自启动打开的是 Claude 里的网页版，跟这些文件没关系。
7. **v1.3.4 起程序文件名改成 `Xiaoqian.exe`**（更新后安装文件夹里会同时有 `Xiaoqian.exe` 和一份相同的 `Clawd.exe`，过渡期给旧版自动更新用，别删）。主人电脑上的 `C:\Clawd\Clawd.exe` 在更新前还是旧名字，上面写的路径是更新前的情况。

**做完要先验证，再跟主人说：**
- 用修改时间或哈希确认 `C:\Clawd\resources\app\page\index.html` 和 `app/page/index.html` 是同一份
- 确认 Clawd 进程是在复制之后重新打开的
- 服务器改动要说清楚：push 了没有，提交号是多少
- 没验证过的不能说“已更新”，要说“改了，但还没验证”
- 告诉主人改了哪个文件，去界面的哪里能看到变化

## 文件在哪

| 东西 | 位置 |
|---|---|
| 页面源码（Claude 版和安装包版共用，唯一的页面源码） | `clawd2/index.html` |
| 服务器 + 下载页 + 手机页 + 后台（以 GitHub 为准） | GitHub `shuranyang33-arch/Repository-name-clawd-server`，就在本文件夹最外层（`server.js` 等），本文件夹就是这个仓库 |
| 安装包外壳（Electron） | `app/`（和 GitHub 仓库里的 `app/` 一样） |
| Windows 一键安装程序的打包配置 | `app/installer/`（看里面的 README.md） |
| 微软商店版 | `商店版/`，状态见 `商店版/商店上架步骤.md` |
| 更新签名私钥 | `C:\Users\gudem\.clawd\update-key.pem`（不在仓库里，绝不能提交、不能发出去） |

线上地址：
- 服务器（Render，push 到 main 自动部署，约 1 分钟）：https://repository-name-clawd-server.onrender.com
  - 下载页 `/download`，手机页 `/m`，后台 `/admin`（用 ADMIN_KEY 登录），打赏页 `/tip`
- GitHub Release（现在是 v1.3.2）：`xiaoqian-setup.exe`（一键安装，下载页用它）、`xiaoqian-win.zip`（免安装版，**自动更新要用，不能删**）、`xiaoqian-mac.zip`（Mac 通用版）
- itch.io：https://drei3.itch.io/xiaoqian （编辑页 https://itch.io/game/edit/5550888）
- Claude 版（artifact）：https://claude.ai/artifact/3KnRmWZHUQtkqksZXHobGP 。**Gemini 改不了它**，只有在 Claude 里才能发布。页面改了以后，告诉主人：下次在 Claude 里把 `clawd2/index.html` 发布到 slug `12d1a91b-a9f6-4e86-adf2-5367edb4a334`。

## 怎么开始

    git clone https://github.com/shuranyang33-arch/Repository-name-clawd-server.git
    cd Repository-name-clawd-server

电脑上 Git 已经登录过 GitHub，可以直接 push。Node 在 `C:\Program Files\nodejs`。

## 改了页面（clawd2/index.html）怎么发给安装包用户

在仓库目录里（PowerShell）：

    cd app
    npm ci
    $env:CLAWD_SRC = "C:\Users\gudem\OneDrive\Desktop\Clawd-交接包-合并版\clawd2\index.html"
    node build-page.js https://repository-name-clawd-server.onrender.com
    node release-page.js ..
    cd ..
    git add lite
    git commit -m "..."
    git push

`release-page.js` 用上面的私钥给页面签名，写进 `lite/`。部署后大家的安装包会在启动后约 15 秒、以及每 6 小时自动更新页面。
发布前先检查语法（页面里第二个 `<script>` 要能被 `new Function()` 解析），能在本地跑一遍更好。

## 改了服务器（server.js / mobile.html / admin.html / download.html）

直接改仓库里的文件，`node --check server.js`，commit + push，Render 自动部署。
注意：页面（index.html）、手机页（mobile.html）、服务器（server.js 的 SEA_U / itemOK）对装扮格式的检查必须保持一致。

## 装扮格式（12-08 刚改过）

- 自己画的装扮是一个字符串：`帧1^帧2^帧3~自选颜色`。每帧 480 个字符（24×20 格），最多 4 帧；老格式 256 个字符（16×16）只能一帧。
- 部位：`b` 整个小人（螃蟹不画了）、`h` 帽子、`x` 眼镜、`s` 围巾、`g` 手套、`f` 鞋子、`u` 其他。所有部位都能多帧；表情包只能一帧。
- 每 0.3 秒换一帧，睡觉时停在第 1 帧。头像、卡片、缩略图都用第 1 帧。
- 作者在商店定价 1~9999；打赏、送贝壳 1~99、每天最多 300；买下送人每天最多 9999。

## 规矩（很重要）

- **绝对不要让主人把密钥（AI_KEY、ADMIN_KEY、Render、Stripe 等）发到聊天里**；这些都由主人自己在网站上填。
- 不要替主人输入密码、付款、接受协议；这些让主人自己点。
- 发帖、发消息、公开发布之前先问主人。
- 私钥不提交、不上传、不打印出来。
- 改东西前先看一眼目标；删除东西用回收站，不要直接永久删除。

## 还没做 / 可以接着做的事

1. **给小人画装扮（第二步）**：工作台分成「🦀 给螃蟹画」和「🧑 给小人画」两块；小人用的装扮都照着「光头小人模板」画，这样戴到照模板画的小人身上就能对齐；在「我画的」里给每件装扮加 ⬆⬇⬅➡ 微调；装扮标 🦀/🧑 两类，商店、兑换码、漂流瓶都要标出来。现在穿「整个小人」时，螃蟹的装扮完全不显示。工作量比较大，要同时改页面、手机页、服务器的格式检查。
2. **国内网络**：有朋友打开 onrender.com 报证书错误（ERR_CERTIFICATE_TRANSPARENCY_REQUIRED），是网络把这个域名劫持了。服务器证书本身没问题（谷歌签发、有 CT）。根本解决办法是给服务器换一个自己的域名（主人要先买域名）。如果确实连不上，那个朋友的好友 / 聊天功能都用不了。
3. **Mac 版**只在 Intel Mac 上测过，最好找 M 芯片的 Mac 真装一次。Mac 新版发布步骤见 `app/MAC.md`。
4. **贝壳经济**：贝壳存在每个人自己电脑上，价格上限提到 9999 以后，有人改本地数字刷贝壳、再用小号买自己的作品，能转出的贝壳会更多。服务器限制了每人每天买 30 次。目前人少，先观察。
5. 微软商店认证、Stripe 开通支付宝：见 `交接/待办清单.md` 最后几条。
6. 小众软件的自荐帖在审核中；V2EX 账号需要邀请码，先没发。推广文案在 `交接/推广/`。
