# 轻哩官网

纯静态，没有依赖。线上地址是 https://www.liuliu.life ，由 GitHub Pages 从公开仓库 [LiLite-Website](https://github.com/liuliuya2333/LiLite-Website) 的 `main` 分支发布。改完把这个文件夹的内容拷过去推送就会更新，`CNAME` 要留着，它绑定域名。

- 改文案：编辑 `src/index.html`，运行 `node build.mjs` 生成 `index.html`。不要直接改 `index.html`。
- 改价格和权益：都在 `src/index.html` 的 `plans` 那一节，三张卡依次是免费、Pro、股东版，后一张只写比前一张多的东西。Pro 功能的名字照 App 里的 `ProFeature`，价格和会员待遇照爱发电商品页，特价结束或调价时要跟着改。每条尽量八个字以内，手机上是两列。
- 支持哪些设备：首屏那句、`<meta>` 描述和下载区三行（iPhone 和 iPad、Mac、Apple TV）要一起改，系统要求照各工程的最低版本。Mac 的链接固定指向 LiLite-Mac 的最新发布，发新版不用动；Apple TV 只给 Pro 和股东版。
- 卡角的图标：`img/icon-*.webp`，从 App 的 `AltIcons.xcassets` 缩到 200 像素。手机上不显示。
- 标题里用了新字：先重新生成字形。`glyphs.swift` 的文字参数要包含全部标题用字：

  ```bash
  swift tools/glyphs.swift NotoSansCJKsc-Regular.otf 28 "全部标题用字" > src/glyphs.json
  ```

- 本地看：

  ```bash
  python3 -m http.server 8741 --bind 127.0.0.1
  ```

## 动画

`main.js` 把滚动位置换算成 `u`：整数部分是第几幕，小数部分是转场进度。手机、播放键、看板娘都由 `u` 算位置，没有单独的时间线。改某一幕的手机位置看 `pose()`，改手机里的转场看 `drawPhone()`，改播放键的路线看 `drawTri()`。

三个版本那一幕，播放键落在标题旁的 `.perch` 上，三张卡依次升起来，图标再弹出来。卡片从顶上滚过去时，顶栏让开。

系统是深色时，首屏和片尾用夜空配色。系统开了「减弱动态效果」时，每一幕直接切换，弹幕静止，不做自动滚动。

## 素材

- 标题字形由思源黑体（SIL OFL 1.1）描粗转圆角得到，「轻哩」两字和看板娘是照图标重画的矢量。
- 截图来自 1.0.80，首页头像已盖成默认头像。片中演出是坂本龙一《Merry Christmas Mr. Lawrence》，片尾注明了来源。
