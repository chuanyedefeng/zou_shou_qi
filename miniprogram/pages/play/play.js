// 游客模式使用小程序 Canvas 节点，复用小游戏绘制、触摸与动画代码。
const mount = require('../../runtime')
Page({
  onReady() {
    this.createSelectorQuery().select('#board').fields({node:true, size:true}).exec(([{node}]) => {
      this.game = mount(node, {
        createImage: () => node.createImage(),
        base: '/art/',
        next: cb => node.requestAnimationFrame(cb),
        cancel: id => node.cancelAnimationFrame(id)
      })
    })
  },
  onHide() { if (this.game) this.game.hide() },
  onUnload() { if (this.game) this.game.hide() },
  onShow() { if (this.game) this.game.show() },
  onResize() { if (this.game) this.game.resize() },
  start(e) { if (this.game) this.game.startTouch(e) },
  end(e) { if (this.game) this.game.endTouch(e) },
  cancel() { if (this.game) this.game.cancelTouch() }
})
