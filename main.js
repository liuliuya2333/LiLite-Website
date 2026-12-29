// 整页是一支「视频」：滚动就是进度。所有位置都由滚动值 u 算出来，u 的整数部分是第几幕，
// 小数部分是从这一幕去下一幕的转场。手机、播放键、看板娘各只有一个，一路用到底。
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)]
  const root = document.documentElement
  const still = matchMedia('(prefers-reduced-motion: reduce)')

  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v
  const mix = (a, b, t) => a + (b - a) * t
  const k = (v, a, b) => clamp((v - a) / (b - a))
  const io = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
  const smooth = t => t * t * (3 - 2 * t)
  const out = t => 1 - (1 - t) ** 4
  const back = t => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
  const blend = (a, b, t) => a.map((v, i) => Math.round(mix(v, b[i], t)))

  const el = {
    stage: $('.stage'), bg: $('.bg'), stars: $('.stars'), clouds: $$('.clouds i'), girl: $('.girl'),
    nav: $('.nav'), phone: $('.phone'), home: $('.s.home'), video: $('.s.video'), black: $('.s.black'),
    listen: $('.s.listen'), patch: $('.s.listen i'), hero: $('.hero'), live: $('.s.live'), comments: $('.s.comments'), pic: $('.pic'), controls: $('.controls'),
    disc: $('.disc'), tri: $('.tri'), canvas: $('.danmaku'), player: $('.player'), bar: $('.bar'), track: $('.track'),
    label: $('.bar output'), pp: $('.pp'), theme: $('meta[name=theme-color]'),
  }
  const scenes = $$('[data-scene]')
  const HERO = 0, HOME = 1, VIDEO = 2, FULL = 3, LISTEN = 4, LIVE = 5, COMMENTS = 6, CREDITS = 7, PLANS = 8, GET = 9
  const dark = scenes.map(s => s.classList.contains('dark'))

  // ---- 颜色 ----
  const nightly = matchMedia('(prefers-color-scheme: dark)')
  let sky, grounds, night = false
  function paint() {
    night = nightly.matches
    root.classList.toggle('night', night)
    sky = hex(night ? '#0C1438' : '#DDF0FC')
    const g = h => hex(h)
    grounds = [sky, g('#F3F7FA'), g('#E9E2D8'), g('#0D0805'), g('#D3D0CC'), g('#12173B'), g('#FBEAE6'), g('#080B14'), sky, sky]
    last.y = -1
  }

  // ---- 尺寸 ----
  let W, H, small, spots, max, girl, heroTri, getTri, perch, dpr
  function measure() {
    const same = W === root.clientWidth && H === el.stage.clientHeight
    W = root.clientWidth; H = el.stage.clientHeight; small = W <= 820
    const top = scrollY
    spots = scenes.map(s => { const r = s.getBoundingClientRect(); return { T: r.top + top, L: Math.max(0, r.height - H) } })
    max = Math.max(1, root.scrollHeight - innerHeight)
    // 看板娘：首屏居中，片尾在右下角。viewBox 宽 1170、露出 560 高。
    const gw = small ? Math.min(W * 1.12, H * .55) : Math.min(W * .5, H * .98)
    const fw = small ? Math.min(W * .9, H * .5) : Math.min(W * .48, H * .94)
    const u1 = gw / 1170
    el.girl.style.width = gw + 'px'
    girl = { w: gw, h: gw * 620 / 1170, show: 560 * u1, fs: fw / gw, fx: small ? W / 2 : Math.min(W * .765, W - fw * .46) }
    let tri = Math.min(W * .15, H * .235)
    girl.low = 0   // 小屏首屏：按钮和工具栏之间放不下时，她多沉下去一点
    if (small) {
      const go = $('.hero .go').getBoundingClientRect(), hero = el.hero.getBoundingClientRect()
      const room = innerHeight - (go.bottom - hero.top)
      tri = clamp(room * .34, 56, Math.min(W * .22, H * .12))
      girl.low = clamp(girl.show - (room - tri * 1.12), 0, girl.show * .45)
    }
    heroTri = { x: W / 2 + 10 * u1, y: H - girl.show + girl.low - tri * .55, s: tri / 200 }
    const f = girl.fs
    getTri = { x: girl.fx + 10 * u1 * f, y: H - girl.show * f - tri * f * .55, s: tri * f / 200 }
    const step = $('.perch').getBoundingClientRect()   // 三个版本那一幕，播放键落在标题旁边
    perch = { x: step.left + step.width / 2, y: step.top + top + step.height / 2, s: step.width / 200 }
    dpr = Math.min(devicePixelRatio || 1, 2)
    if (!same) { el.canvas.width = W * dpr; el.canvas.height = H * dpr; seed() }
    $('.get .words').style.paddingBottom = small ? girl.show * f + tri * f * 1.25 + 'px' : ''
    if (small) { max = Math.max(1, root.scrollHeight - innerHeight); spots[GET].L = Math.max(0, scenes[GET].offsetHeight - H) }
    buildBar(); last.y = -1
  }

  // 滚动值 → 第几幕、这一幕停留了多少
  function where(y) {
    for (let i = scenes.length - 1; i >= 0; i--) {
      const s = spots[i]
      if (y >= s.T || i === 0) {
        if (y <= s.T + s.L || i === scenes.length - 1) return { u: i, i, hold: s.L ? clamp((y - s.T) / s.L) : 0 }
        const n = spots[i + 1]
        const t = (y - s.T - s.L) / Math.max(1, n.T - s.T - s.L)
        return { u: i + clamp(t, 0, .99999), i, hold: 1 }
      }
    }
  }

  // ---- 手机在每一幕的位置 ----
  function pose(i) {
    const s = small ? Math.min(H * .66 / 896, W * .8 / 424) : Math.min(H * .84 / 896, W * .32 / 424)
    const under = Math.max(H * .385, 286), low = under + 448 * s   // 小屏：手机从文字下面开始，底部伸出屏幕
    const R = small ? W / 2 : W * .7, L = small ? W / 2 : W * .27, y = small ? low : H * .5
    const wide = small ? Math.min(W * .94 / 896, H * .5 / 424) : Math.min(W * .7 / 896, H * .56 / 424)
    switch (i) {
      case HERO: return { x: small ? W / 2 : W * .62, y: H + 470 * s, s: s * .94, r: small ? 0 : -6 }
      case HOME: return { x: R, y, s, r: 0 }
      case VIDEO: return { x: L, y, s, r: 0 }
      case FULL: return { x: W / 2, y: small ? Math.max(H * .62, under + 212 * wide + 34) : H * .4, s: wide, r: -90 }
      case LISTEN: return { x: R, y, s, r: 0 }
      case LIVE: return { x: L, y, s, r: 0 }
      case COMMENTS: return { x: R, y, s, r: 0 }
      default: return { x: small ? W / 2 : W * .6, y: -470 * s, s: s * .94, r: small ? 0 : 5 }
    }
  }
  // 手机里的一点（402 × 874 的屏幕坐标）在页面上的位置
  function inPhone(p, x, y) {
    const a = p.r * Math.PI / 180, dx = (x - 201) * p.s, dy = (y - 437) * p.s
    return { x: p.x + dx * Math.cos(a) - dy * Math.sin(a), y: p.y + dx * Math.sin(a) + dy * Math.cos(a) }
  }

  const CARD = { x: 205, y: 152, w: 189, h: 221 }          // 首页右上那张视频卡
  const PLAYER = { x: 201, y: 175, w: 402, h: 226 }         // 视频页的画面
  const ART = { x: 201, y: 275, w: 353, h: 220 }            // 听视频的封面

  const set = (e, t, o) => {
    if (e._t !== t) { e.style.transform = t; e._t = t }
    if (o !== undefined) { const v = o < .004 ? 0 : o > .996 ? 1 : o; if (e._o !== v) { e.style.opacity = v; e.style.visibility = v ? 'inherit' : 'hidden'; e._o = v } }
  }

  function drawPhone(w) {
    const { u, i, hold } = w, t = u - i
    const a = pose(i), b = pose(Math.min(i + 1, GET)), e = i === HERO ? out(t) : i === COMMENTS ? t * t * (2 - t) : io(t)
    const p = { x: mix(a.x, b.x, e), y: mix(a.y, b.y, e), s: mix(a.s, b.s, e), r: mix(a.r, b.r, i === FULL ? io(k(t, 0, .74)) : e) }
    const spin = i === FULL ? io(k(t, 0, .74)) : e
    if (a.r !== b.r && i >= HOME && i < COMMENTS) p.s *= 1 - .22 * Math.sin(Math.PI * spin)
    // 换边时手机朝走的方向侧一点身
    const turn = !small && i >= HOME && i < COMMENTS ? Math.sin(Math.PI * e) * Math.sign(b.x - a.x) * 16 : 0
    const on = u > 0 && u < CREDITS
    el.phone.style.visibility = on ? 'visible' : 'hidden'
    if (!on) return p
    const breathe = still.matches ? 0 : Math.sin(hold * Math.PI) * 6
    p.y -= breathe
    set(el.phone, `translate(${p.x.toFixed(2)}px,${p.y.toFixed(2)}px) perspective(1600px) rotateY(${turn.toFixed(2)}deg) rotate(${p.r.toFixed(3)}deg) scale(${p.s.toFixed(4)})`)

    // 首页 → 视频页：从那张卡片里长出来
    const open = io(k(u, 1.12, 1.92))
    set(el.home, `translate(${201 * .05 * open}px,${437 * .05 * open}px) scale(${1 - .05 * open})`, u < 2 ? 1 - open * .6 : 0)
    if (u > 1.1 && u < 3.5) {
      const z = mix(CARD.w / 402, 1, open), cut = mix(62, 0, open), h = mix(CARD.h / (CARD.w / 402), 874, open)
      el.video.style.clipPath = `inset(${cut}px 0 ${Math.max(0, 874 - cut - h)}px 0 round ${mix(26, 0, open)}px)`
      set(el.video, `translate(${mix(CARD.x, 0, open)}px,${mix(CARD.y - 62 * CARD.w / 402, 0, open)}px) scale(${z})`, k(u, 1.12, 1.24))
    } else set(el.video, 'none', 0)

    // 视频页 → 全屏：画面始终是正的，手机绕着它转；再收进听视频的封面
    const grow = io(k(u, 2.05, 2.95)), shrink = io(k(u, 3.06, 3.86))
    let pic = null
    if (u >= 1.92 && u < 4) {
      const full = { x: 201, y: 437, w: 714.7, h: 402 }
      const from = u < 3 ? PLAYER : full, to = u < 3 ? full : ART, g = u < 3 ? grow : shrink
      pic = { x: mix(from.x, to.x, g), y: mix(from.y, to.y, g), w: mix(from.w, to.w, g), h: mix(from.h, to.h, g) }
      el.pic.style.width = pic.w.toFixed(2) + 'px'; el.pic.style.height = pic.h.toFixed(2) + 'px'
      el.pic.style.borderRadius = (u > 3 ? 13 * shrink : 0) + 'px'
      set(el.pic, `translate(${(pic.x - pic.w / 2).toFixed(2)}px,${(pic.y - pic.h / 2).toFixed(2)}px) rotate(${(-p.r).toFixed(3)}deg)`, 1 - k(u, 3.8, 3.97))
    } else set(el.pic, 'none', 0)
    set(el.black, 'none', u < 3 ? smooth(k(u, 2.05, 2.45)) : u < 4 ? 1 : 0)
    const ui = u < 3 ? k(u, 2.86, 2.98) : u < 3.1 ? (i === FULL && t === 0 ? 1 - k(hold, .3, .42) : 0) : 0
    set(el.controls, `translate(-236px,236px) rotate(90deg)`, ui)

    // 听视频像面板一样升上来；直播从下面翻上来；评论从右边推进来
    const sheet = out(k(u, 3.42, 3.88)), flip = io(k(u, 4.06, 4.94)), push = io(k(u, 5.06, 5.94))
    set(el.listen, `translateY(${(874 * (1 - sheet) - 874 * flip).toFixed(2)}px)`, u > 3.42 && u < 5 ? 1 : 0)
    set(el.patch, 'none', 1 - k(u, 3.8, 3.97))
    set(el.live, `translate(${(-130 * push).toFixed(2)}px,${(874 * (1 - flip)).toFixed(2)}px)`, u > 4.05 && u < 6 ? 1 - .35 * push : 0)
    set(el.comments, `translateX(${(402 * (1 - push)).toFixed(2)}px)`, u > 5.05 ? 1 : 0)
    return p
  }

  // ---- 播放键 ----
  const progress = y => clamp(y / max)
  function thumbAt(y) {
    const r = { ...bar, y: innerHeight - bar.up }
    return { x: r.l + r.w * progress(y), y: r.y, s: small ? .085 : .115 }
  }
  const hop = (a, b, t, lift) => { const e = io(t); return { x: mix(a.x, b.x, e), y: mix(a.y, b.y, e) - Math.sin(Math.PI * e) * lift, s: mix(a.s, b.s, e) } }
  let press = 0
  function drawTri(w, phone, y, now) {
    const { u, i, hold } = w
    const f = still.matches ? 0 : Math.sin(now / 1100) * H * .009
    const card = { ...inPhone(phone, 299, 226), s: .3 * phone.s }
    const centre = { ...inPhone(phone, 202, 175), s: .17 * phone.s }
    let q, r = 0, disc = 0
    if (u < 1) { // 从头顶跳到首页那张卡上
      const t = k(u, .06, .96); q = hop({ ...heroTri, y: heroTri.y + f - lift }, card, t, H * .1); r = io(t) * 360
    } else if (u < 2) { // 跟着卡片长成播放器
      const o = io(k(u, 1.12, 1.92)); q = { x: 0, y: 0, s: mix(card.s, centre.s, o), ...inPhone(phone, mix(299, 202, o), mix(226, 175, o)) }
      disc = k(u, 1.75, 1.98)
    } else {
      const bar = thumbAt(y)
      const tap = i === VIDEO ? hold : 1
      if (tap < .62) { // 按一下，开播，落到进度条上
        const d = Math.sin(Math.PI * k(tap, .08, .3)); q = { ...centre, s: centre.s * (1 - .26 * d) }
        const go = k(tap, .28, .62); if (go > 0) { q = hop(centre, bar, go, H * .06); r = io(go) * 360 }
        disc = 1 - k(tap, .22, .36)
        el.disc.style.scale = 1 + 1.5 * out(k(tap, .22, .36))
      } else if (u < PLANS - .65) q = bar
      else if (u < GET - .65) { const t = k(u, PLANS - .65, PLANS - .02); q = hop(bar, { ...perch, y: perch.y - y }, t, H * .1); r = io(t) * 360 }
      else { const t = k(u, GET - .65, GET - .02); q = hop({ ...perch, y: perch.y - y }, { ...getTri, y: getTri.y + f * .8 - lift + spots[GET].L * (u >= GET ? 1 - hold : 1) }, t, H * .12); r = io(t) * -360 }
    }
    if (tapAt) { const d = (now - tapAt) / 520; if (d >= 1) tapAt = 0; else q.s *= 1 - .16 * Math.sin(Math.PI * out(clamp(d))) }
    set(el.disc, `translate(${201 - 37}px,${175 - 37}px)`, u > 1.7 && u < 3 ? disc : 0)
    if (u < 2) el.disc.style.scale = 1
    const big = u < .05 || Math.abs(u - PLANS) < .03 || u > GET - .03
    el.tri.classList.toggle('away', !big); el.tri.classList.toggle('big', big)
    const s = q.s * intro.tri
    set(el.tri, `translate(${q.x.toFixed(2)}px,${(q.y - intro.drop * H).toFixed(2)}px) rotate(${r.toFixed(2)}deg) scale(${Math.max(.001, s).toFixed(4)})`)
    const lively = u < 1.1 || u > GET - .4
    el.tri.style.pointerEvents = lively ? 'auto' : 'none'
    el.tri.tabIndex = lively ? 0 : -1
  }

  // ---- 看板娘和云 ----
  const look = { x: 0, y: 0, tx: 0, ty: 0 }
  function drawGirl(w, now) {
    const { u } = w
    const first = u < 4, away = first ? io(k(u, .04, .62)) : 1 - back(k(u, GET - .7, GET - .03))
    const s = first ? 1 : girl.fs, x = first ? W / 2 : girl.fx
    const sink = away * girl.show * 1.06 * s + intro.girl * girl.show * 1.1
    const rest = u > GET - 1 ? spots[GET].L * (u >= GET ? 1 - w.hold : 1) : 0
    const tilt = look.x * 1.6 + (still.matches ? 0 : Math.sin(now / 2100) * .6)
    const hidden = first ? away >= .999 : u < GET - .7
    el.girl.style.visibility = hidden ? 'hidden' : 'visible'
    // 宽度中心对准脸，高度只露出 viewBox 的前 560
    if (!hidden) set(el.girl, `translate(${(x - girl.w / 2 + look.x * 7).toFixed(2)}px,${(H - girl.h - (girl.show - girl.h) + sink + rest + (first ? girl.low : 0) - lift + look.y * 5).toFixed(2)}px) rotate(${tilt.toFixed(3)}deg) scale(${s.toFixed(4)})`)
    const cloud = first ? k(u, .05, .75) : 1 - out(k(u, 7.2, 7.98))
    el.clouds.forEach((c, n) => {
      const on = cloud < .999
      c.style.visibility = on ? 'visible' : 'hidden'
      if (on) set(c, `translate(${(look.x * (n % 2 ? -9 : 12) + (still.matches ? 0 : Math.sin(now / 3800 + n * 1.7) * 8)).toFixed(2)}px,${((io(cloud) * (1 + n * .07) + intro.girl * (1 + n * .12)) * H * .42 + (first || small || n % 4 === 2 ? 0 : H * .13) - lift).toFixed(2)}px)`)
    })
    const stars = night ? Math.max(1 - k(u, 0, .6), k(u, 7.3, 8)) : 0
    if (el.stars._o !== stars) { el.stars.style.opacity = stars; el.stars._o = stars }
  }

  // ---- 弹幕：从手机里飘出来，铺满整页 ----
  const lines = ['圣诞快乐', '晚安', '太好听了', '来了来了', '圣诞快乐，劳伦斯先生', '第一个音就起鸡皮疙瘩', '好温柔', '耳机党报到', '再来亿遍', '每年冬天都要听一次', '钢琴一响，弹幕都轻了', '这段单曲循环一下午', '谢谢教授', '从隔壁翻唱过来的', '这个机位绝了', '大提琴！', '听一次少一次', '圣诞快乐！！', '下雪了', '前排', '现场得有多震撼', '睡前必听', '一开口就是冬天', '晚安，教授', '竖琴进来那一下', '妈妈问我为什么跪着听', '开了外放，全家都安静了', '弦乐铺开了', '又是一年', '这版编曲最爱', '鼓掌', '把灯关了听', '三分钟后见']
  const tints = ['#fff', '#fff', '#fff', '#fff', '#fff', '#fff', '#fff', '#fff', '#fff', '#fff', '#fff', '#FFE27A', '#8AD8FF', '#FFA9BE']
  const ctx = el.canvas.getContext('2d')
  let shots = [], rows = 0, fs = 22, lit = 0
  const rnd = n => { let x = Math.sin(n * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x) }
  function seed() {
    fs = small ? 17 : clamp(W / 58, 20, 30)
    const gap = fs * 2.05; rows = Math.floor((small ? H - Math.max(H * .4, 290) - 70 : H * .63) / gap)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.font = `600 ${fs}px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif`
    shots = []
    let n = 0
    for (let r = 0; r < rows; r++) {
      const v = mix(62, 118, rnd(r + 5)) * (small ? .72 : 1), list = []
      let x = rnd(r + 40) * W * .5
      while (x < W * 1.5) { const s = lines[(n * 7 + r) % lines.length], w = ctx.measureText(s).width; list.push({ s, w, x, c: tints[Math.floor(rnd(n + 71) * tints.length)] }); x += w + mix(90, small ? 260 : 460, rnd(n++ + 23)) }
      shots.push({ y: (small ? Math.max(H * .4, 290) : H * .085) + r * gap, v, list, span: x })
    }
  }
  function drawDanmaku(w, dt) {
    const { u, i, hold } = w
    const want = i === VIDEO && u === 2 ? 0 : Math.min(smooth(k(u, 2.5, 3)), 1 - smooth(k(u, 3.02, 3.3)))
    lit = want
    if (want <= .003) { if (el.canvas._on) { ctx.clearRect(0, 0, W, H); el.canvas._on = false } return }
    el.canvas._on = true
    ctx.clearRect(0, 0, W, H)
    ctx.font = `600 ${fs}px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif`
    ctx.lineJoin = 'round'; ctx.lineWidth = fs * .14; ctx.textBaseline = 'top'
    // 进场时先只在中间出现，再向两边铺开
    const open = smooth(k(u, 2.55, 3)), half = W * mix(.18, .62, i >= FULL ? 1 : open)
    for (const row of shots) for (const d of row.list) {
      if (!still.matches) { d.x -= row.v * dt; if (d.x < -d.w - 20) d.x += Math.max(row.span, W + d.w + 60) }
      if (d.x > W + 10) continue
      const mid = Math.abs(d.x + d.w / 2 - W / 2), edge = clamp((half - mid) / (W * .12))
      const a = want * .94 * edge; if (a < .01) continue
      ctx.globalAlpha = a
      ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.strokeText(d.s, d.x, row.y)
      ctx.fillStyle = d.c; ctx.fillText(d.s, d.x, row.y)
    }
    ctx.globalAlpha = 1
  }

  // ---- 进度条 ----
  let bar = { l: 0, w: 1, up: 32 }, cuts = []
  function buildBar() {
    const r = el.bar.getBoundingClientRect()
    bar = { l: r.left, w: r.width, up: innerHeight - r.top - r.height / 2 }   // 地址栏会改变可见高度，所以从底边量
    cuts = spots.map((s, n) => n === 0 ? 0 : clamp((s.T - H * .5) / max))
    el.track.innerHTML = ''
    cuts.forEach((c, n) => { const d = document.createElement('i'); d.style.flex = `${Math.max(.001, (cuts[n + 1] ?? 1) - c)} 1 0`; el.track.append(d) })
  }
  function drawBar(w, y) {
    const pr = progress(y), show = (w.u > 2 || (w.i === VIDEO && w.hold > .45)) && w.u < PLANS - .6
    el.player.classList.toggle('show', show)
    if (show) [...el.track.children].forEach((d, n) => d.style.setProperty('--f', k(pr, cuts[n], cuts[n + 1] ?? 1).toFixed(4)))
    const v = Math.round(pr * 100); if (el.bar._v !== v) { el.bar.setAttribute('aria-valuenow', v); el.bar._v = v }
  }
  const nameAt = f => { let n = 0; cuts.forEach((c, j) => { if (f >= c) n = j }); return scenes[n].dataset.name }
  const at = e => clamp((e.clientX - bar.l) / bar.w)
  const point = e => { const f = at(e); el.label.textContent = nameAt(f); el.label.style.left = f * 100 + '%'; return f }
  el.bar.addEventListener('pointermove', e => { const f = point(e); if (el.bar.classList.contains('drag')) scrollTo(0, f * max) })
  el.bar.addEventListener('pointerdown', e => { stop(); el.bar.setPointerCapture(e.pointerId); el.bar.classList.add('drag'); scrollTo(0, point(e) * max) })
  for (const n of ['pointerup', 'pointercancel']) el.bar.addEventListener(n, () => el.bar.classList.remove('drag'))
  el.bar.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!d) return
    e.preventDefault(); stop(); const n = clamp(where(scrollY).i + d, 0, scenes.length - 1)
    scrollTo({ top: spots[n].T + spots[n].L * .5, behavior: still.matches ? 'auto' : 'smooth' })
  })

  // ---- 自动播放 ----
  let playing = false, auto = 0, speed = 0
  function play() {
    if (still.matches) { scrollTo(0, spots[1].T); return }
    if (scrollY > max - 4) { scrollTo({ top: 0, behavior: 'smooth' }); return }
    playing = true; auto = scrollY; speed = 0
    el.player.classList.add('playing'); el.pp.setAttribute('aria-label', '暂停')
  }
  function stop() { if (!playing) return; playing = false; el.player.classList.remove('playing'); el.pp.setAttribute('aria-label', '播放') }
  function step(dt) {
    const w = where(auto), s = spots[w.i], moving = w.u !== w.i || w.i === HERO
    const want = moving ? (spots[w.i + 1].T - s.T - s.L) / 2.1 : w.i === CREDITS ? H * .2 : w.i === PLANS ? Math.max(s.L / 6, H * .03) : s.L / (w.i === FULL ? 4.6 : 3.4)
    speed += (want - speed) * (1 - Math.exp(-dt * (w.i === PLANS && !moving ? 14 : 4)))   // 三张卡要看清楚，早点慢下来
    auto = Math.min(max, auto + speed * dt)
    scrollTo(0, auto)
    if (auto >= max) stop()
  }
  for (const n of ['wheel', 'touchstart']) addEventListener(n, stop, { passive: true })
  addEventListener('keydown', e => { if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' ', 'Escape'].includes(e.key)) stop() })
  el.pp.addEventListener('click', () => playing ? stop() : play())
  let tapAt = 0, cheerTimer
  function cheer() { el.girl.classList.add('happy'); clearTimeout(cheerTimer); cheerTimer = setTimeout(() => el.girl.classList.remove('happy'), 1500) }
  el.tri.addEventListener('click', () => { tapAt = performance.now(); cheer(); setTimeout(play, 260) })
  el.tri.addEventListener('pointerenter', cheer)

  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { look.tx = e.clientX / W * 2 - 1; look.ty = e.clientY / H * 2 - 1 } }, { passive: true })

  // ---- 开场：她从云里冒出来，播放键落到头顶 ----
  const intro = { girl: 1, tri: 0, drop: .5, t0: 0, done: false }
  function runIntro(now) {
    if (intro.done) return
    intro.t0 ||= now
    const t = still.matches || scrollY > H * .3 ? 9 : (now - intro.t0) / 1000
    intro.girl = 1 - back(k(t, .15, 1.35))
    intro.tri = out(k(t, .75, 1.2)); 
    const d = k(t, .75, 1.75); intro.drop = .5 * (d < 1 ? Math.abs(Math.cos(d * Math.PI * 1.5)) * (1 - d) ** 1.6 : 0)
    if (t > 2) { intro.done = true; intro.girl = 0; intro.tri = 1; intro.drop = 0 }
  }

  // ---- 每一帧 ----
  const last = { y: -1, t: 0 }
  let cur = 0, lift = 0
  function frame(now) {
    requestAnimationFrame(frame)
    const dt = Math.min(.05, (now - last.t) / 1000 || .016); last.t = now
    if (playing) step(dt)
    const target = clamp(scrollY, 0, max)
    if (Math.abs(target - cur) > H * 3 || still.matches) cur = target
    else cur += (target - cur) * (1 - Math.exp(-dt * 13))
    if (Math.abs(target - cur) < .3) cur = target
    look.x += (look.tx - look.x) * (1 - Math.exp(-dt * 4)); look.y += (look.ty - look.y) * (1 - Math.exp(-dt * 4))
    const gap = Math.max(0, H - innerHeight); lift = last.t0 ? lift + (gap - lift) * (1 - Math.exp(-dt * 10)) : gap; last.t0 = 1
    runIntro(now)
    const w = where(cur)
    if (still.matches) { w.i = Math.round(w.u); w.u = w.i; w.hold = .7 }
    draw(w, now, dt)
    last.y = cur
  }
  let tone = null, down = false
  function draw(w, now, dt) {
    const { u, i, hold } = w, t = u - i
    const rgb = blend(grounds[i], grounds[Math.min(i + 1, GET)], smooth(k(t, .3, .7)))
    const c = `rgb(${rgb})`
    if (el.bg._c !== c) { el.bg.style.background = c; el.bg._c = c; el.theme.content = c; document.body.style.background = c }
    const phone = drawPhone(w)
    drawGirl(w, now); drawTri(w, phone, cur, now); drawDanmaku(w, dt); drawBar(w, cur)
    const lum = (rgb[0] * .3 + rgb[1] * .59 + rgb[2] * .11) < 120
    if (tone !== lum) { tone = lum; el.nav.classList.toggle('dark', lum); el.player.classList.toggle('dark', lum) }
    el.nav.classList.toggle('top', u < .35)
    if (Math.abs(cur - last.y) > .5 && last.y >= 0) down = cur > last.y
    el.nav.classList.toggle('gone', (down && u > 6.7 && !(u >= GET && hold === 0 && !small) && Math.abs(cur - spots[PLANS].T) > 2) || (i === PLANS && hold > .04 && u < GET - .2))   // 从顶栏跳到 Pro 或下载时，顶栏留着；三张卡从顶上滚过去时，顶栏让开
    const h = i === HERO ? 1 - k(t, .12, .42) : 0
    if (el.hero._h !== h) { el.hero.style.opacity = h; el.hero.style.visibility = h ? 'visible' : 'hidden'; el.hero._h = h }
    const near = Math.round(u)
    scenes.forEach((s, n) => { const on = n === PLANS ? u > n - .55 && u < GET : n === near && Math.abs(u - n) < (n >= CREDITS ? .55 : .34); if (s._on !== on) { s.classList.toggle('on', on); s._on = on } })
  }

  // ---- 其他小事 ----
  for (const a of $$('a[href="#top"], a[href="#plans"], a[href="#get"]')) a.addEventListener('click', e => { e.preventDefault(); stop(); const n = { '#plans': PLANS, '#get': GET }[a.hash] ?? HERO; scrollTo({ top: Math.ceil(spots[n].T), behavior: 'auto' }) })

  paint(); nightly.addEventListener('change', paint)
  measure(); cur = clamp(scrollY, 0, max)
  addEventListener('resize', measure); addEventListener('load', measure)
  root.classList.add('ready')
  requestAnimationFrame(frame)
})()
