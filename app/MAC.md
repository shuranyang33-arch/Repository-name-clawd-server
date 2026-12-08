# 小钳 Mac 版说明

## 怎么拿到 Mac 安装包

Mac 包是在 GitHub 的 Mac 机器上自动打的（`.github/workflows/mac-build.yml`），不用自己有 Mac。

1. 打开仓库的 **Actions → mac-build**，点最新一次绿色 ✅ 的运行。
2. 页面最下面 **Artifacts** 里下载 `xiaoqian-mac`（里面有 `xiaoqian-mac.dmg` 和 `xiaoqian-mac.zip`，两个装的是同一个东西）。
3. 想重新打：Actions → mac-build → **Run workflow**。

这个包是「通用版」：Apple 芯片（M1/M2/M3/M4）和老的 Intel Mac 都能用。

## 为什么 Mac 会拦它（Gatekeeper）

苹果要求网上下载的程序要用「Apple 开发者证书」签名，再交给苹果「公证」（notarization）。
小钳现在**没签名、没公证**，所以第一次打开时 Mac 会说「无法打开，因为无法验证开发者」或者「已损坏」。
这不是病毒，只是没交钱给苹果。和 Windows 上「Windows 已保护你的电脑」是一个道理。

### 给朋友的打开方法（发给 Mac 用户的那段）

1. 双击 `xiaoqian-mac.dmg`，把 **Clawd** 拖进「应用程序（Applications）」。
2. 打开「应用程序」，**右键（或按住 control 点）Clawd → 打开**，弹窗里再点 **打开**。以后就能正常双击了。
3. 如果是 **macOS 15（Sequoia）或更新**：右键打开这招不管用了。先双击一次（会被拦），然后去
   **系统设置 → 隐私与安全性**，往下拉，看到「已阻止 Clawd」旁边点 **仍要打开**，输开机密码。
4. 如果提示 **「Clawd 已损坏，无法打开」**：打开「终端」，粘贴下面这行回车，然后再打开：

   ```
   xattr -cr /Applications/Clawd.app
   ```

   （这行只是去掉「从网上下载的」标记，不会改程序本身。）

第一次打开时 Mac 可能还会问：
- 「Clawd 想访问"文稿"文件夹」：点**允许**，这是每天自动备份要用的（存到「文稿/小螃蟹备份」）。
- 开机自启：在「系统设置 → 通用 → 登录项」里能看到 Clawd，想关在这里关或在小钳右键菜单里关。

## 想让 Mac 不再拦：Apple 开发者计划

- **Apple Developer Program：每年 99 美元**（个人身份就行）。
- 有了它就能用「Developer ID」证书签名 + 让苹果公证，用户双击就能打开，不用上面那些步骤。
- 到时候要做的：在 GitHub 仓库的 Secrets 里放证书（.p12 + 密码）和公证用的 App 专用密码 / API Key，
  把 workflow 里的「临时签名」那步换成正式签名 + 公证。**这些密钥只放 GitHub Secrets，别发到聊天里。**
- 不交钱也能用，只是每个朋友第一次要按上面的方法打开一次。

## Mac 版和 Windows 版有什么不一样

| | Windows | Mac（第一版） |
|---|---|---|
| 页面更新（新功能、修 bug） | 自动 | 自动（同一套签名的页面更新） |
| 安装包本身更新 | 后台下载、自己换 | 弹窗提示「去下载页」，自己下载替换 |
| 开机自启 | 有 | 有（登录项） |
| 自动备份 | 文档/小螃蟹备份 | 文稿/小螃蟹备份 |
| 数据放在哪 | `%APPDATA%\Clawd` | `~/Library/Application Support/Clawd` |

## 发 Mac 新版（以后要用时）

1. `main.js` 里 APPV +1（和 Windows 共用一个版本号）。
2. 跑 mac-build，下载 `xiaoqian-mac.zip`。
3. 传到 GitHub Release（文件名 `xiaoqian-mac.zip`）。
4. `node release-app.js <仓库目录> xiaoqian-mac.zip <APPV> <下载地址> --mac` → 生成 `lite/app-mac.json`，提交推送。
   装着 Mac 版的人下次检查时会弹窗「有新版本啦 → 去下载」。
