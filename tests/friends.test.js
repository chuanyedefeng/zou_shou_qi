const test=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {createServer}=require('../server')
const createTable=require('../miniprogram/table')
const friends=require('../miniprogram/friends')

async function service(t,opts){
  const server=createServer(opts)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.close();server.closeAllConnections()})
  return 'http://127.0.0.1:'+server.address().port+'/forest/room'
}
function post(url){
  return async (body,status=200)=>{
    const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    assert.equal(res.status,status)
    return res.json()
  }
}
test('两人暗选、加入限制、防重复提交、房间关闭和超时',async t=>{
  let now=1
  const send=post(await service(t,{now:()=>now,ttl:8000}))
  const {code,token}=await send({op:'create'})
  const a={code,token}
  const b={code,token:(await send({code,op:'join'})).token}
  await send({code,op:'join'},409)
  await send({code,op:'state'},403)
  const before=await send({...b,op:'state'})
  assert.equal(before.hand.length,5)
  assert.equal(before.left,6)
  assert.deepEqual(Object.keys(before).sort(),['remaining','draw','hand','left','locked','otherCount','phase','ready','round','version'].sort())
  const pick={op:'pick',version:before.version,index:0}
  const first=await send({...a,...pick})
  assert.equal(first.locked,true)
  assert.deepEqual(await send({...b,op:'state'}),before)
  await send({...b,...pick,index:100},400)
  await send({...a,...pick,index:1})
  const review=await send({...b,...pick})
  assert.deepEqual(review.cards,[before.hand[0],first.hand[0]])
  assert.deepEqual(await send({...b,...pick}),review)
  const other=await send({...a,op:'state'})
  assert.deepEqual(other.cards,review.cards.slice().reverse())
  assert.equal(other.hand.length,other.draw===0?5:4)
  assert.equal(review.hand.length,review.draw===0?5:4)
  const ready={op:'ready',version:review.version}
  await send({...a,...ready})
  assert.equal((await send({...b,...ready})).phase,'review')
  now+=review.remaining
  assert.equal((await send({...b,...pick})).locked,false)
  await send({...a,op:'leave'})
  await send({...b,op:'state'},404)
  const newRoom=await send({op:'create'})
  now+=8001
  await send({...newRoom,op:'state'},404)
})

async function until(fn) {
  for(let i=0;i<200;i++){
    if(fn())return
    await new Promise(resolve=>setTimeout(resolve,10))
  }
  assert.fail('等待状态超时')
}
function player(t,url,store={}) {
  const table=createTable()
  table.setData=patch=>Object.assign(table.data,patch)
  const api={
    getStorageSync:()=>store.value,
    setStorageSync:(_,s)=>{store.value=s},
    removeStorageSync:()=>{delete store.value},
    showModal:()=>assert.fail("无需弹窗确认"),
    shareAppMessage:({query})=>{table.share=query},
    request:async({data,success,fail})=>{
      try {
        const res=await fetch(url,{method:'POST',body:JSON.stringify(data)})
        if (success) success({statusCode:res.status,data:await res.json()})
      } catch(e) {if(fail) fail(e)}
    }
  }
  table.friends=friends(table,url,api)
  t.after(()=>table.friends.hide())
  return table
}

test('双客户端通过邀请进入，暗选后重连，整局结算、双方重开',async t=>{
  let clock=0
  const url=await service(t,{now:()=>clock})
  const store={}
  let a=player(t,url,store)
  const b=player(t,url)
  a.friends.create()
  await until(()=>a.data.phase==='waiting')
  a.friends.share()
  assert.match(a.share,/^room=[A-F0-9]{10}$/)
  b.friends.invite({room:a.share.slice(5)})
  await until(()=>b.data.phase==='choose')
  a.friends.show()
  await until(()=>a.data.phase==='choose')
  for(let i=0;i<8;i++){
    a.playCard(0)
    await until(()=>a.data.locked)
    if(!i){
      a.friends.hide()
      a=player(t,url,store)
      a.friends.lobby()
      await until(()=>a.data.phase==='choose' && a.data.locked)
      a.select(1)
      assert.equal(a.data.selected,-1)
    }
    b.playCard(0)
    await until(()=>b.data.phase==='review')
    a.friends.show()
    await until(()=>a.data.phase==='review')
    assert.equal(a.data.cards[0].rank,b.data.cards[1].rank)
    assert.equal(b.data.cards[0].rank,a.data.cards[1].rank)
    assert.equal(a.data.left,b.data.left)
    assert.ok(!(a.data.drawn && b.data.drawn))
    if(a.data.resultText)break
    clock+=a.match.remaining
    b.friends.show()
    await until(()=>b.data.phase==='choose')
    a.friends.show()
    await until(()=>a.data.phase==='choose')
  }
  assert.ok(a.data.resultText && b.data.resultText)
  a.again()
  await until(()=>a.data.ready)
  b.again()
  await until(()=>b.data.phase==='choose')
  a.friends.show()
  await until(()=>a.data.phase==='choose')
  assert.equal(a.data.round,1)
  assert.equal(b.data.hand.length,5)
  b.friends.hide()
  a.friends.leave()
  assert.equal(a.data.phase,'home')
  assert.equal(store.value,undefined)
})

test('45 秒截止，迟到请求不覆盖托管，自动切轮并解除托管',async t=>{
  let clock=0
  const send=post(await service(t,{now:()=>clock}))
  const {code,token}=await send({op:'create'})
  const a={code,token,op:'state'}
  const b={code,token:(await send({op:'join',code})).token,op:'state'}
  const first=await send(a)
  assert.equal(first.remaining,45000)
  clock=44999
  assert.equal((await send({...a,op:'pick',index:1,version:first.version})).remaining,1)
  clock++
  const late=await send({...b,op:'pick',index:0,version:first.version})
  assert.equal(late.opponentAuto,false)
  const review=await send(a)
  assert.equal(review.opponentAuto,true)
  assert.equal(review.cards[0],first.hand[1])
  clock+=review.remaining
  const next=await send(a)
  assert.equal(next.phase,'choose')
  assert.equal(next.locked,false)
  assert.equal(next.remaining,45000)
  clock+=45000
  assert.equal((await send(a)).opponentAuto,true)
  assert.equal((await send(b)).opponentAuto,true)
  clock+=500000
  const final=await send(a)
  assert.equal(final.phase,'review')
  assert.notEqual(final.result,null)
})

test('已过期房间自动回到好友大厅',async t=>{
  const store={value:{code:'0000000000',token:'expired'}}
  const a=player(t,await service(t),store)
  a.friends.lobby()
  await until(()=>a.data.phase==='lobby')
  assert.equal(store.value,undefined)
})
