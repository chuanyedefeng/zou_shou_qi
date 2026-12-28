const createTable = require('./table')
const draw = require('./canvas')

module.exports = function mount(canvas, platform) {
  const ctx = canvas.getContext('2d')
  const table = createTable()
  table.friends = require('./friends')(table,require('./endpoint'))
  const art = {}
  let layout, frame, started, touch
  let active = true
  let targets = []
  let loading = true
  let failed = false

  function resize() {
    const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
    const {windowWidth: w, windowHeight: h, safeArea} = info
    const menu = wx.getMenuButtonBoundingClientRect && wx.getMenuButtonBoundingClientRect()
    const top = Math.max(safeArea ? safeArea.top : 0, menu ? menu.bottom : 0) + 4
    const bottom = Math.min(h, safeArea ? safeArea.bottom : h) - 8
    const scale = Math.min(w / 375, (bottom - top) / 620)
    const height = Math.min(820, (bottom - top) / scale)
    const ratio = Math.min(3, info.pixelRatio || 1)
    canvas.width = Math.round(w * ratio)
    canvas.height = Math.round(h * ratio)
    layout = {w,h,ratio,scale,height,x:(w-375*scale)/2,y:(bottom+top-height*scale)/2}
    touch = null
    paint()
  }

  function paint() {
    if (!active || !layout) return
    if (frame != null) platform.cancel(frame)
    frame = null
    const {w,h,ratio,scale,height,x,y} = layout
    ctx.save()
    ctx.scale(ratio,ratio)
    ctx.fillStyle = '#143e36'
    ctx.fillRect(0,0,w,h)
    if (loading || failed) {
      ctx.fillStyle = '#fff4d8'
      ctx.font = '18px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(failed ? '图片加载失败，轻触重试' : '森林走兽棋',w/2,h/2)
      ctx.restore()
      return
    }
    const fill = Math.max(w/750,h/1500)
    ctx.drawImage(art.forest,(w-750*fill)/2,(h-1500*fill)/2,750*fill,1500*fill)
    ctx.translate(x,y)
    ctx.scale(scale,scale)
    const elapsed = Date.now()-started
    const view = draw(ctx,art,table,height,elapsed)
    targets = view.targets
    ctx.restore()
    if (elapsed < view.duration) frame = platform.next(() => { frame=null; paint() })
  }

  let clock
  function schedule() {
    clearTimeout(clock)
    const d=table.data
    const now=Date.now()
    let delay=table.noticeUntil>now ? table.noticeUntil-now : Infinity
    if (d.phase==='choose' || (d.phase==='review' && !d.resultText)) {
      const left=table.deadline-now
      if (left>0) delay=Math.min(delay,(left-1)%1000+1)
      else if (!d.online) delay=0
    }
    if (table.forced()) delay=Math.min(delay,Math.max(0,started+700-now))
    if (active && Number.isFinite(delay)) clock=setTimeout(()=>{
      if (table.forced() && Date.now()>=started+700) table.playCard(0)
      else table.tick(Date.now())
      paint()
      schedule()
    },delay)
  }

  table.setData = patch => {
    if (patch.phase && patch.phase !== table.data.phase) {
      started = Date.now()
      touch = null
    }
    Object.assign(table.data,patch)
    schedule()
    paint()
  }

  function load() {
    failed = false
    loading = true
    paint()
    const paths = ['forest',1,2,3,4,5,6,7,8]
    let pending = paths.length
    paths.forEach(key => {
      const image = platform.createImage()
      image.onload = () => { art[key]=image; done() }
      image.onerror = () => { failed=true; done() }
      image.src = platform.base + (key === 'forest' ? 'forest.jpg' : key + '.png')
    })
    function done() {
      if (--pending === 0) { loading=false; paint() }
    }
  }

  function hit(point) {
    // 小程序 CanvasTouch 使用 x/y，小游戏 Touch 使用 clientX/clientY。
    const px = point.clientX == null ? point.x : point.clientX
    const py = point.clientY == null ? point.y : point.clientY
    const x = (px-layout.x)/layout.scale
    const y = (py-layout.y)/layout.scale
    return targets.find(t => Math.abs(x-t.x)<=t.w/2 && Math.abs(y-t.y)<=t.h/2)
  }
  function startTouch(e) {
    touch = e.touches.length === 1 ? e.touches[0] : null
  }
  function cancelTouch() { touch=null }
  function endTouch(e) {
    const start = touch
    touch = null
    const end = e.changedTouches[0]
    if (!start || !end || loading || start.identifier !== end.identifier) return
    if (failed) return load()
    const button = hit(end)
    if (button && hit(start) === button) button.run()
  }
  function hide() {
    table.friends.hide()
    clearTimeout(clock)
    active=false
    touch=null
    if (frame != null) platform.cancel(frame)
    frame=null
  }
  function show(options) { active=true; schedule(); resize(); table.friends.show(options && options.query) }
  started = Date.now()
  resize()
  load()
  if (wx.getLaunchOptionsSync) table.friends.invite(wx.getLaunchOptionsSync().query)
  return {startTouch, cancelTouch, endTouch, show, hide, resize}
}
