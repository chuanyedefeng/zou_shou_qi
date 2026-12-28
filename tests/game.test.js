const test = require('node:test')
const assert = require('node:assert/strict')
const { compare, deal, play } = require('../miniprogram/rules')
const round = (a,b,deck=[]) => play({hands:[a,b], deck, result:null, round:0},0,0)

test('全部 64 种动物对决', () => {
  for (let a=1;a<=8;a++) for (let b=1;b<=8;b++) {
    const expected = a===b ? 0 : a===1 && b===8 ? 1 : a===8 && b===1 ? -1 : a>b ? 1 : -1
    assert.equal(compare(a,b),expected)
  }
})
test('输家最后一张打完仍要补牌，再判断胜负', () => {
  const m = round([8],[1,5],[6,3])
  assert.deepEqual(m.hands,[[3],[5]])
  assert.equal(m.result,null)
  assert.equal(round([8],[1],[3]).result,1)
})
test('同牌都弃，不补牌', () => {
  const m = round([4,2],[4,3],[6])
  assert.deepEqual(m.hands,[[2],[3]])
  assert.deepEqual(m.deck,[6])
  assert.equal(round([4],[4,3],[6]).result,0)
})
test('牌堆摸空，数量不同提前结束，相同继续', () => {
  assert.equal(round([1,2],[8,3],[4]).result,0)
  assert.equal(round([2,3,4],[1,2],[5]).result,null)
})
test('同时出完按末轮决胜或平局', () => {
  assert.equal(round([1],[8]).result,0)
  assert.equal(round([3],[5]).result,1)
  assert.equal(round([5],[5],[4]).result,-1)
})
test('发牌、非法操作与终局保护', () => {
  const m = deal()
  assert.deepEqual([...m.deck,...m.hands.flat()].sort(),[1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8])
  assert.throws(()=>play(m,-1,0))
  assert.throws(()=>play(round([1],[8]),0,0))
})
test('人机与同机模式各跑 100 局，交接隐藏手牌，最多 8 轮，支持重开', () => {
  let page
  global.Page = spec => { page = {...spec,setData(data){ Object.assign(this.data,data) }} }
  require('../miniprogram/pages/table/table')
  delete global.Page
  for (const mode of ['bot','local']) {
    page.start({currentTarget:{dataset:{mode}}})
    for (let i=0;i<100;i++) {
      for (;;) {
        for (let p=0;p<(mode==='bot'?1:2);p++) {
          if (mode==='local') {
            if (page.data.phase==='review') break
            assert.ok(new Set(page.match.hands[page.player]).size>1)
            assert.equal(page.data.phase,'pass')
            assert.deepEqual(page.data.hand,[])
            page.showHand()
          }
          assert.equal(page.data.phase,'choose')
          assert.ok(page.data.hand.length)
          page.select({currentTarget:{dataset:{index:0}}})
          page.submit()
        }
        assert.equal(page.data.phase,'review')
        assert.ok(page.match.round<=8)
        assert.equal(page.match.deck.length+page.match.hands.flat().length,16-2*page.match.round)
        if (page.data.resultText) break
        page.begin()
      }
      page.again()
    }
    page.home()
  }
})

test('亮牌归属、补牌可见性与新牌位置', () => {
  let page
  const path = require.resolve('../miniprogram/pages/table/table')
  delete require.cache[path]
  global.Page = spec => { page = {...spec, setData(data) { Object.assign(this.data, data) }} }
  require(path)
  delete global.Page
  function review(mode, first, second) {
    page.start({currentTarget:{dataset:{mode}}})
    page.match = { hands: [[first,mode==='local'?5:4],mode==='local'?[second,6,7]:[second,6]], deck:[2,4], round:0, result:null }
    page.picks = [0,0]
    page.player = mode === 'local' ? 1 : 0
    page.showHand()
    page.select({currentTarget:{dataset:{index:0}}})
    page.submit()
    return page.data
  }
  const data = review('bot',8,1)
  assert.deepEqual(data.cards.map(c=>[c.label,c.name,c.tone,c.flip]),
    [['我','象','lost',false],['电脑','鼠','won',true]])
  assert.equal(data.drawn.name,'狼')
  assert.equal(data.drawSide,0)
  assert.deepEqual(data.drawLabels,['我补到了狼','电脑不补牌'])
  page.begin()
  assert.equal(page.data.fresh,1)
  assert.deepEqual(page.data.hand.map(c=>c.rank),[4,4])
  assert.equal(review('bot',1,8).drawn,null)
  assert.equal(page.data.hasDraw,true)
  assert.equal(page.data.drawSide,1)
  assert.deepEqual(page.data.drawLabels,['我不补牌','电脑补 1 张'])
  assert.deepEqual(page.data.cards.map(c=>c.count),[1,2])
  assert.equal(review('bot',2,2).hasDraw,false)
  assert.equal(page.data.cards[0].tone,'tie')
  assert.equal(review('local',8,1).drawn,null)
  assert.ok(page.data.cards.every(c=>c.flip))
  page.begin()
  assert.equal(page.data.fresh,-1)
  page.showHand()
  assert.equal(page.data.fresh,1)
  page.turn(1)
  page.showHand()
  assert.equal(page.data.fresh,-1)
})

test('不读取旧动画偏好，胜利时始终生成彩带', t => {
  global.wx = { getStorageSync: () => assert.fail('不应读取旧开关') }
  t.after(()=>{ delete global.wx })
  const table = require('../miniprogram/table')()
  table.setData = patch => Object.assign(table.data,patch)
  table.onLoad?.()
  assert.equal(table.toggleMotion, undefined)
  table.start('bot')
  table.match = {hands:[[1],[8]],deck:[],round:0,result:null}
  table.picks = [0,0]
  table.select(0)
  table.submit()
  assert.ok(table.data.pieces.length)
})

test('只在整局胜利庆祝，败方有鼓励，平局不触发', () => {
  let page
  const path = require.resolve('../miniprogram/pages/table/table')
  delete require.cache[path]
  global.Page = spec => { page = {...spec, setData(data) { Object.assign(this.data, data) }} }
  require(path)
  delete global.Page
  function finish(a,b,mode='bot') {
    page.start({currentTarget:{dataset:{mode}}})
    page.match = { hands:[a,b], deck:[], round:0, result:null }
    page.picks = [0,0]
    page.player = mode === 'local' ? 1 : 0
    page.showHand()
    page.select({currentTarget:{dataset:{index:0}}})
    page.submit()
    return page.data
  }
  assert.equal(finish([1,3],[8,5]).celebrate,false)
  assert.ok(finish([1],[8]).pieces.length)
  assert.equal(page.data.encouragement,'')
  assert.ok(finish([8],[1]).encouragement)
  assert.equal(page.data.celebrate,false)
  assert.equal(finish([4],[4]).encouragement,'')
  assert.equal(page.data.celebrate,false)
  assert.match(finish([8],[1],'local').encouragement,/玩家一/)
  assert.equal(page.data.celebrate,true)
  assert.ok(finish([1],[8],'bot').pieces.length)
  assert.equal(page.data.resultText,'胜利')
  page.again()
  assert.equal(page.data.celebrate,false)
})

test('胜负平局均能再来一轮，保留原对战模式并清除结算信息', () => {
  let page
  const path = require.resolve('../miniprogram/pages/table/table')
  delete require.cache[path]
  global.Page = spec => { page = {...spec, setData(data) { Object.assign(this.data, data) }} }
  require(path)
  delete global.Page
  for (const mode of ['local','bot']) {
    for (const [a,b] of [[1,8],[8,1],[1,1]]) {
      page.start({currentTarget:{dataset:{mode}}})
      page.match = {hands:[[a],[b]],deck:[],round:0,result:null}
      page.picks = [0,0]
      page.player = mode === 'local' ? 1 : 0
      page.showHand()
      page.select({currentTarget:{dataset:{index:0}}})
      page.submit()
      assert.ok(page.data.resultText)
      page.again()
      assert.equal(page.data.phase, mode === 'local' ? 'pass' : 'choose')
      assert.equal(page.data.round,1)
      assert.equal(page.data.resultText,'')
      assert.equal(page.data.encouragement,'')
      assert.equal(page.data.pieces.length,0)
      assert.equal(page.match.deck.length,6)
    }
  }
})

test('赢家最后一张直接结束，另一方不补牌，牌堆不动',()=>{
  for (const [a,b,winner] of [[[2,3],[6],1],[[7],[5,3],0],[[1],[8],0]]){
    const m=round(a,b,[4,5])
    assert.equal(m.result,winner)
    assert.equal(m.draw,null)
    assert.deepEqual(m.deck,[4,5])
    assert.deepEqual(m.hands,[a.slice(1),b.slice(1)])
  }
})
