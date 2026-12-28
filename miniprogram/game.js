// 小游戏首个 Canvas 为上屏画布。
const mount = require('./runtime')
const game = mount(wx.createCanvas(), {
  createImage: () => wx.createImage(),
  base: 'art/',
  next: cb => requestAnimationFrame(cb),
  cancel: id => cancelAnimationFrame(id)
})
wx.onTouchStart(game.startTouch)
wx.onTouchCancel(game.cancelTouch)
wx.onTouchEnd(game.endTouch)
wx.onHide(game.hide)
wx.onShow(game.show)
wx.onWindowResize(game.resize)
