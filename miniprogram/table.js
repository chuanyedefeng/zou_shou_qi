const game = require('./rules')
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

module.exports = function createTable() {
  return {
    data: { phase: 'home', hand: [], cards: [], backs: [], selected: -1 },
    start(mode) {
      this.local = mode === 'local'
      this.labels = this.local ? ['玩家一', '玩家二'] : ['我', '电脑']
      this.match = game.deal()
      this.begin()
    },
    begin() {
      if (this.data.online) return
      this.picks = []
      if (!this.local) this.picks[1] = Math.floor(Math.random() * this.match.hands[1].length)
      this.turn(0)
    },
    turn(player) {
      this.player = player
      this.setData({
        phase: this.local ? 'pass' : 'choose', selected: -1,
        hand: [], cards: [], drawn: null, fresh: -1, celebrate: false, encouragement: '', pieces: [], resultText: '',
        me: this.labels[player], other: this.labels[1-player],
        round: this.match.round + 1, left: this.match.deck.length,
        backs: this.match.hands[1-player].map((_, i) => i)
      })
      if (!this.local) return this.showHand()
      // 无选择时不用传手机，也不把本人的手牌展示给上一位玩家。
      const hand=this.match.hands[player]
      if (hand.length && hand.every(rank=>rank===hand[0])) {
        this.picks[player]=0
        if (!player) return this.turn(1)
        this.match=game.play(this.match,...this.picks)
        this.review(this.match)
      }
    },
    showHand() {
      const hand = this.match.hands[this.player].map(face)
      const fresh = this.match.draw === this.player ? hand.length - 1 : -1
      if (!this.data.online) this.deadline=Date.now()+45000
      this.setData({ phase: 'choose', hand, fresh })
    },
    tick(now) {
      const d=this.data
      if (d.online || now<this.deadline) return
      if (d.phase==='review' && !d.resultText) this.begin()
      else if (d.phase==='choose' && d.hand.length) {
        if (d.selected<0) this.select(Math.floor(Math.random()*d.hand.length))
        this.submit()
      }
    },
    forced() {
      const {hand,phase,locked,busy}=this.data
      return phase==='choose' && !locked && !busy && hand.length>0 && hand.every(c=>c.rank===hand[0].rank)
    },
    playCard(index) {
      if (this.data.locked || this.data.busy || !this.data.hand[index]) return
      this.select(index)
      this.submit()
    },
    select(index) {
      if (this.data.phase === 'choose' && !this.data.locked && !this.data.busy) this.setData({ selected: index })
    },
    submit() {
      if (this.data.phase !== 'choose' || this.data.selected < 0) return
      if (this.data.online) return this.friends.command('pick',this.data.selected)
      this.picks[this.player] = this.data.selected
      if (this.local && !this.player) return this.turn(1)
      this.match = game.play(this.match, ...this.picks)
      this.review(this.match)
    },
    review(m) {
      if (!this.data.online) this.deadline=Date.now()+game.reviewMs(m.draw)
      const resultText = m.result === null ? '' : m.result === -1 ? '平局' : this.local ? this.labels[m.result] + '胜利' : m.result === 0 ? '胜利' : '惜败'
      const celebrate = m.result === 0 || (this.local && m.result === 1)
      let encouragement = ''
      if (this.local && celebrate) {
        encouragement = this.labels[1 - m.result] + '，下一局加油！'
      } else if (m.result === 1) {
        encouragement = '别灰心，小鼠也能赢大象！'
      }
      const tied = m.winner === -1
      const headline = tied ? '本轮平手' : this.local ? this.labels[m.winner] + '赢下本轮' : m.winner === 0 ? '本轮胜利' : '本轮惜败'
      const hasDraw = m.draw !== null
      // 同机公共结算只显示牌背，补到的牌在本人查看手牌时揭晓。
      const visible = !this.local && m.draw === 0
      const drawn = visible ? face(m.hands[0][m.hands[0].length - 1], 'draw') : null
      const drawLabels = this.labels.map((name, i) => {
        if (!hasDraw) return ''
        if (i !== m.draw) return name + '不补牌'
        return drawn ? '我补到了' + drawn.name : name + '补 1 张'
      })
      this.setData({
        phase: 'review', round: m.round, hand: [], selected: -1, left: m.deck.length,
        cards: m.cards.map((rank, i) => ({
          ...face(rank, i), label: this.labels[i], count: m.hands[i].length,
          flip: this.local || i === 1,
          tone: tied ? 'tie' : m.winner === i ? 'won' : 'lost'
        })),
        celebrate, encouragement, pieces: celebrate ? confetti : [],
        resultText, headline, hasDraw, drawn, drawLabels, drawSide: m.draw
      })
    },
    again() {
      if (this.data.online) return this.friends.command('ready')
      this.match = game.deal()
      this.begin()
    },
    home() {
      this.setData({ phase: 'home', hand: [], cards: [] })
    },
    leave() {
      if (this.data.phase==='lobby') return this.home()
      wx.showModal({ title: '结束本局？', content: '本局进度将不再保留。', success: res => {
        if (res.confirm) this.data.online ? this.friends.leave() : this.home()
      } })
    },
    rules() {
      wx.showModal({ title: '怎么玩', showCancel: false, confirmText: '知道了',
        content: '象 > 狮 > 虎 > 豹 > 狼 > 狗 > 猫 > 鼠，但鼠赢象。\n\n每轮限时 45 秒，超时自动出牌。比牌后自动进入下一轮。\n\n双方同时亮牌，打出的牌全部弃掉。赢家出完直接结算，否则输家补一张。同牌或牌堆已空则不补。\n\n补牌后先出完者胜。牌堆空时手牌少者立即胜，数量相同则继续。双方同时出完看末轮，同牌平局。' })
    }
  }
}
