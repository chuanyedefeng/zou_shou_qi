const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const createTable = require('../miniprogram/table')
const draw = require('../miniprogram/canvas')

function mockContext(labels) {
  return new Proxy({
    fillText(value) { labels.push(value) },
    drawImage(image) { assert.ok(image) }
  }, { get: (o,k) => o[k] || (()=>{}) })
}

test('小游戏入口、资源加载、触摸、前后台切换和重新布局', t => {
  const listeners = {}
  const labels = []
  const canvas = { getContext: () => mockContext(labels) }
  const size = { windowWidth:375,windowHeight:720,pixelRatio:2 }
  let animated = false, modal
  global.wx = {
    createCanvas: () => canvas,
    createImage: () => ({ set src(src) {
      assert.ok(fs.existsSync(path.join(__dirname,'../miniprogram',src)))
      this.onload()
    } }),
    getStorageSync: () => false,
    showModal: options => { modal=options },
    getWindowInfo: () => size,
    getMenuButtonBoundingClientRect: () => ({bottom:48})
  }
  for (const name of ['TouchStart','TouchCancel','TouchEnd','Hide','Show','WindowResize']) {
    wx['on'+name] = fn => { listeners[name]=fn }
  }
  global.requestAnimationFrame = () => { animated=true; return 1 }
  global.cancelAnimationFrame = () => {}
  t.after(()=>{delete global.wx;delete global.requestAnimationFrame;delete global.cancelAnimationFrame})
  require('../miniprogram/game')
  assert.equal(canvas.width,750)
  assert.ok(labels.includes('森林走兽棋'))
  function tap(x,y,cancel=false) {
    labels.length=0
    const point={clientX:x,clientY:y+52,identifier:1}
    listeners.TouchStart({touches:[point]})
    if (cancel) listeners.TouchCancel()
    listeners.TouchEnd({changedTouches:[point]})
  }
  tap(341,23)
  assert.equal(modal.title,'怎么玩')
  tap(240,484)
  assert.equal(labels.length,0)
  tap(180,543,true)
  assert.equal(labels.length,0)
  tap(180,543)
  assert.ok(labels.includes('选择一张牌'))
  tap(50,498)
  assert.ok(!labels.includes('确认出牌'))
  assert.ok(labels.includes('VS'))
  assert.ok(animated)
  tap(35,23)
  modal.success({confirm:true})
  tap(180,612)
  assert.ok(labels.includes('请交给玩家一'))
  tap(180,612)
  tap(50,498)
  assert.ok(labels.includes('请交给玩家二'))
  assert.ok(!labels.includes('确认出牌'))
  listeners.Hide()
  size.windowWidth=320
  listeners.Show()
  assert.equal(canvas.width,640)
  size.windowHeight=568
  listeners.WindowResize()
  assert.equal(canvas.height,1136)
})

test('动画逐帧绘制，翻牌前不泄露结果，结束后能重开',()=>{
  const table=createTable()
  table.setData=data=>Object.assign(table.data,data)
  const art=Array(9).fill({})
  const labels=[]
  const ctx=mockContext(labels)
  for (const winner of [0,1,-1]) {
    table.start('bot')
    table.match={hands:[[1],[winner===0?8:winner===1?2:1]],deck:[],round:6,result:null}
    table.picks=[0,0]
    table.select(0)
    table.submit()
    for(const time of [0,260,550,950,1250,1650,2300,5000]){
      labels.length=0
      const scene=draw(ctx,art,table,620,time)
      assert.ok(!labels.some(x=>['胜','负','平',table.data.headline,table.match.reason].includes(x)))
      if(time<2300) assert.ok(!labels.includes(table.data.resultText))
      if(time===1650) assert.ok(labels.includes('VS'))
      if(time===5000){
        assert.equal(labels.filter(x=>x===table.data.resultText).length,1)
        assert.equal(labels.includes('VS'),winner===-1)
        assert.equal(labels.includes('鼠'),winner!==1)
        assert.ok(!labels.includes('象'))
        assert.ok(!labels.some(x=>String(x).includes('不补牌')))
        scene.targets.find(b=>b.w===286).run()
        assert.equal(table.data.phase,'choose')
      }
    }
  }
})

test('游客模式编译入口存在，CanvasTouch 坐标可选牌和交接',t=>{
  const project=require('../project.config.json')
  const app=require('../miniprogram/app.json')
  assert.equal(project.compileType,'game')
  assert.equal(app.pages[0],'pages/play/play')
  for(const page of app.pages) {
    assert.ok(fs.existsSync(path.join(__dirname,'../miniprogram',page+'.wxml')))
    assert.ok(!project.packOptions.ignore.some(rule=>page.startsWith(rule.value+'/')))
  }
  const labels=[]
  const node={getContext:()=>mockContext(labels),createImage:()=>({
    set src(value) {assert.ok(value.startsWith('/art/'));this.onload()}
  })}
  global.wx={getWindowInfo:()=>({windowWidth:375,windowHeight:672,pixelRatio:2}),getStorageSync:()=>false}
  let page
  global.Page=spec=>{page=spec}
  t.after(()=>{delete global.wx;delete global.Page})
  require('../miniprogram/pages/play/play')
  page.createSelectorQuery=()=>({select:()=>({fields:()=>({exec:cb=>cb([{node}])})})})
  page.onReady()
  function tap(x,y){
    const pt={x,y,identifier:0}
    labels.length=0
    page.start({touches:[pt]})
    page.end({changedTouches:[pt]})
  }
  assert.ok(labels.includes('森林走兽棋'))
  tap(180,616)
  assert.ok(labels.includes('请交给玩家一'))
  tap(180,616)
  tap(50,507)
  assert.ok(!labels.includes('确认出牌'))
  assert.ok(labels.includes('请交给玩家二'))
})

test('人机超时自动出牌，动画后自动切轮，托管提示到期消失',t=>{
  const table=createTable()
  table.setData=p=>Object.assign(table.data,p)
  let now=100
  t.mock.method(Date,'now',()=>now)
  table.start('bot')
  now+=44999
  table.tick(now)
  assert.equal(table.data.phase,'choose')
  table.tick(++now)
  assert.equal(table.data.phase,'review')
  now=table.deadline
  table.noticeUntil=now+5000
  table.tick(now)
  assert.equal(table.data.round,2)
  const labels=[]
  const ctx=mockContext(labels)
  const art=new Proxy({},{get:()=>({})})
  for (const ms of [1,0]){
    now=table.noticeUntil-ms
    labels.length=0
    draw(ctx,art,table,620,0)
    assert.equal(labels.some(x=>String(x).includes('离线托管')),ms===1)
  }
})

test('只剩同一种动物时无需选择，锁定后不重复提交',()=>{
  const table=createTable()
  table.setData=p=>Object.assign(table.data,p)
  table.start('bot')
  for(const hand of [[2],[3,3],[2,3]]){
    table.match.hands[0]=hand
    table.showHand()
    assert.equal(table.forced(),hand[0]===hand[hand.length-1])
    table.data.locked=true
    assert.equal(table.forced(),false)
    table.data.locked=false
  }
})

test('同机只剩唯一选择时跳过交接，全程不显示暗牌',()=>{
  const table=createTable()
  table.setData=p=>Object.assign(table.data,p)
  table.start('local')
  table.match={hands:[[2,2],[3]],deck:[],round:5,result:null}
  table.begin()
  assert.equal(table.data.phase,'review')
  assert.equal(table.data.hand.length,0)
  assert.equal(table.match.round,6)
  assert.deepEqual(table.match.cards,[2,3])
})

test('补牌先抽取再翻面，入手才增加张数，对手牌不翻面',()=>{
  const table=createTable()
  table.setData=p=>Object.assign(table.data,p)
  const labels=[],ctx=mockContext(labels),art=Array(9).fill({})
  for(const mine of [true,false]){
    table.start('bot')
    table.match={hands:mine?[[2,7],[5,6]]:[[5,6],[2,7]],deck:[1,4],round:5,result:null}
    table.begin()
    table.picks[1]=0
    table.playCard(0)
    for(const t of [2400,2900,4100,5100]){
      labels.length=0
      draw(ctx,art,table,620,t)
      assert.equal(labels.includes('狼'),mine && t===4100)
      assert.equal(labels.includes('待补牌'),t<5050)
      assert.equal(labels.includes('2'),t>=5050)
      assert.ok(labels.includes('最后一张'))
    }
  }
})
