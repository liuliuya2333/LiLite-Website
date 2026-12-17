# 轻哩官网

纯静态，没有依赖。上线只需要 `index.html`、`style.css`、`main.js` 和 `img/`。

- 改文案：编辑 `src/index.html`，运行 `node build.mjs` 生成 `index.html`。不要直接改 `index.html`。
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

系统是深色时，首屏和片尾用夜空配色。系统开了「减弱动态效果」时，每一幕直接切换，弹幕静止，不做自动滚动。

## 素材

- 标题字形由思源黑体（SIL OFL 1.1）描粗转圆角得到，「轻哩」两字和看板娘是照图标重画的矢量。
- 截图来自 1.0.80，首页头像已盖成默认头像。片中演出是坂本龙一《Merry Christmas Mr. Lawrence》，片尾注明了来源。
