const names = '鼠猫狗狼豹虎狮象'
const defaults = { copies: 2, hand: 5 }

function deal({ copies, hand } = defaults, random = Math.random) {
  if (!Number.isInteger(copies) || !Number.isInteger(hand) || hand < 1 || hand * 2 > copies * 8)
    throw new Error('发牌数量无效')
  const deck = Array.from({ length: copies * 8 }, (_, i) => i % 8 + 1)
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const temp = deck[i]
    deck[i] = deck[j]
    deck[j] = temp
  }
  return { hands: [deck.splice(0, hand), deck.splice(0, hand)], deck, round: 0, result: null }
}

function compare(a, b) {
  return Math.sign(a - b) * (Math.abs(a - b) === 7 ? -1 : 1)
}

// 玩家编号为 0、1，平局为 -1，尚未结束为 null。
function play(state, first, second) {
  if (state.result !== null) throw new Error('本局已结束')
  const hands = state.hands.map(hand => hand.slice())
  const deck = state.deck.slice()
  const cards = [first, second].map((index, player) => {
    if (!Number.isInteger(index) || !hands[player][index]) throw new Error('选牌无效')
    return hands[player].splice(index, 1)[0]
  })
  const diff = compare(...cards)
  const winner = diff === 0 ? -1 : diff > 0 ? 0 : 1
  const draw = deck.length && winner !== -1 && hands[winner].length > 0 ? 1 - winner : null
  if (draw !== null) hands[draw].push(deck.pop())

  const [a, b] = hands.map(hand => hand.length)
  let result = null
  let reason = ''
  if (!a && !b) {
    result = winner
    reason = winner === -1 ? '同时出完，末轮同牌' : '同时出完，末轮决胜'
  } else if (!a || !b) {
    result = a ? 1 : 0
    reason = '率先出完手牌'
  } else if (!deck.length && a !== b) {
    result = a < b ? 0 : 1
    reason = '牌堆已空，手牌较少者胜'
  }
  return { hands, deck, round: state.round + 1, cards, winner, draw, result, reason }
}

const reviewMs = draw => draw == null ? 4000 : 6500

module.exports = { reviewMs, names, defaults, deal, compare, play }
