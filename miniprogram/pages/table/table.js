const game = require('../../game')
const colors = ['#ebdef3','#ffe6b7','#ffdbb5','#d8e5eb','#ffedab','#ffcf93','#ffe3a6','#c9ece2']
function face(rank, id) {
  return { rank, id, name: game.names[rank - 1], color: colors[rank - 1] }
}

const palette = ['#ffda76', '#f99774', '#9fe2b5', '#fff1bd', '#cab4ff']
const confetti = Array.from({ length: 36 }, (_, id) => ({
  id,
  x: (id * 37) % 99,
  color: palette[id % palette.length],
  delay: 2000 + (id * 137) % 650,
  duration: 1500 + (id * 283) % 900
}))

Page({
  data: { motion: true, phase: 'home', hand: [], cards: [], backs: [], selected: -1 },
  onLoad() {
    this.setData({ motion: wx.getStorageSync('cardMotion') !== false })
  },
  toggleMotion(e) {
    this.setData({ motion: e.detail.value })
    wx.setStorageSync('cardMotion', e.detail.value)
  },
  start(e) {
    this.local = e.currentTarget.dataset.mode === 'local'
    this.labels = this.local ? ['玩家一', '玩家二'] : ['我', '电脑']
    this.match = game.deal()
    this.begin()
  },
  begin() {
    this.picks = []
    if (!this.local) this.picks[1] = Math.floor(Math.random() * this.match.hands[1].length)
    this.turn(0)
  },
  turn(player) {
    this.player = player
    this.setData({
      phase: this.local ? 'pass' : 'choose', selected: -1,
      hand: [], cards: [], drawn: null, fresh: -1, celebrate: false, encouragement: '', pieces: [], message: '', resultText: '', reason: '',
      me: this.labels[player], other: this.labels[1-player],
      round: this.match.round + 1, left: this.match.deck.length,
      backs: this.match.hands[1-player].map((_, i) => i)
    })
    if (!this.local) this.showHand()
  },
  showHand() {
    const hand = this.match.hands[this.player].map(face)
    const fresh = this.match.draw === this.player ? hand.length - 1 : -1
    this.setData({ phase: 'choose', hand, fresh })
  },
  select(e) {
    if (this.data.phase === 'choose') this.setData({ selected: e.currentTarget.dataset.index })
  },
  submit() {
    if (this.data.phase !== 'choose' || this.data.selected < 0) return
    this.picks[this.player] = this.data.selected
    if (this.local && !this.player) return this.turn(1)
    const m = this.match = game.play(this.match, ...this.picks)
    const resultText = m.result === null ? '' : m.result === -1 ? '平局' : this.labels[m.result] + '获胜'
    const celebrate = m.result === 0 || (this.local && m.result === 1)
    let encouragement = ''
    if (this.local && celebrate) {
      encouragement = this.labels[1 - m.result] + '，下一局加油！'
    } else if (m.result === 1) {
      encouragement = '别灰心，小鼠也能赢大象！'
    }
    const tied = m.winner === -1
    const headline = tied ? '本轮平手' : this.labels[m.winner] + '赢下本轮'
    const hasDraw = m.draw !== null
    // 同机公共结算只显示牌背，补到的牌在本人查看手牌时揭晓。
    const visible = !this.local && m.draw === 0
    const drawn = visible ? face(m.hands[0][m.hands[0].length - 1], 'draw') : null
    const message = tied ? '同牌，双方不补牌' : !hasDraw ? '牌堆已空，无需补牌' :
      visible ? '我补到了' + drawn.name : this.labels[m.draw] + '补了 1 张牌'
    this.setData({
      phase: 'review', hand: [], selected: -1, left: m.deck.length,
      cards: m.cards.map((rank, i) => ({
        ...face(rank, i), label: this.labels[i], count: m.hands[i].length,
        flip: this.local || i === 1,
        verdict: tied ? '平' : m.winner === i ? '胜' : '负',
        tone: tied ? 'tie' : m.winner === i ? 'won' : 'lost'
      })),
      celebrate, encouragement, pieces: celebrate && this.data.motion ? confetti : [],
      resultText, reason: m.reason, message, headline, hasDraw, drawn
    })
  },
  again() {
    this.match = game.deal()
    this.begin()
  },
  home() {
    this.setData({ phase: 'home', hand: [], cards: [] })
  },
  leave() {
    wx.showModal({ title: '结束本局？', content: '本局进度将不再保留。', success: res => {
      if (res.confirm) this.home()
    } })
  },
  rules() {
    wx.showModal({ title: '怎么玩', showCancel: false, confirmText: '知道了',
      content: '象 > 狮 > 虎 > 豹 > 狼 > 狗 > 猫 > 鼠，但鼠赢象。\n\n双方同时亮牌，打出的牌全部弃掉。输家补一张，同牌或牌堆已空则不补。\n\n补牌后先出完者胜。牌堆空时手牌少者立即胜，数量相同则继续。双方同时出完看末轮，同牌平局。' })
  }
})
