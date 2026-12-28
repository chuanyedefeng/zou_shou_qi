// 使用两个临时席位走完整局。只输出结果，不记录房间码和会话凭据。
const assert=require('node:assert/strict')
const url=process.argv[2] || 'http://127.0.0.1:8787/forest/room'
async function post(body) {
  const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(8000)})
  assert.equal(res.status,200)
  return res.json()
}
async function run(){
  const {code,token}=await post({op:'create'})
  const a={code,token}
  try {
    const b={code,token:(await post({op:'join',code})).token}
    let state=await post({...a,op:'state'})
    for(let n=1;n<=8;n++){
      const pick={op:'pick',version:state.version,index:0}
      const first=await post({...a,...pick})
      assert.equal(first.cards,undefined)
      assert.equal(first.locked,true)
      const two=await post({...b,...pick})
      const one=await post({...a,op:'state'})
      assert.deepEqual(one.cards,two.cards.slice().reverse())
      assert.equal(one.left,two.left)
      assert.equal(one.round,n)
      if(one.result===null){
        await new Promise(resolve=>setTimeout(resolve,one.remaining+50))
        state=await post({...a,op:'state'})
        assert.equal(state.phase,'choose')
        continue
      }
      const ready={op:'ready',version:one.version}
      await post({...a,...ready})
      state=await post({...b,...ready})
      if(one.result!==null){
        assert.equal(state.round,0)
        assert.equal(state.hand.length,5)
        console.log('PASS: two seats, '+n+' rounds, rematch')
        return
      }
    }
    assert.fail('game did not finish')
  } finally {await post({...a,op:'leave'})}
}
run().catch(error=>{console.error(error.message);process.exitCode=1})
