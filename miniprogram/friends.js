const valid = code => typeof code === 'string' && /^[A-F0-9]{10}$/.test(code)
const key = 'forestRoomV1'

module.exports = function friends(table, endpoint, api=wx) {
  let session, timer, flight, pending, version, paused=false, failures=0
  const saved=()=>api.getStorageSync && api.getStorageSync(key)
  const prompt=(content)=>api.showModal({title:'好友对战',content,showCancel:false})

  function reset() {
    clearTimeout(timer)
    session=flight=pending=version=null
    failures=0
    table.noticeUntil=0
    if (api.removeStorageSync) api.removeStorageSync(key)
    table.setData({online:false,busy:false,network:'',code:'',locked:false,ready:false})
    table.home()
  }
  function leave() {
    const previous=session
    reset()
    if (previous && previous.token) api.request({
      url:endpoint,method:'POST',data:{op:'leave',...previous},timeout:5000
    })
  }
  function render(state) {
    table.deadline=Date.now()+(state.remaining || 0)
    if (state.version===version) {
      if (state.locked!==table.data.locked || state.ready!==table.data.ready || table.data.network || table.data.busy) {
        table.setData({locked:state.locked,ready:state.ready,busy:false,network:''})
      }
      return
    }
    version=state.version
    if (state.opponentAuto) table.noticeUntil=Date.now()+5000
    table.setData({network:'',busy:false,locked:!!state.locked,ready:!!state.ready,code:session.code})
    if (state.phase==='waiting') return table.setData({phase:'waiting'})
    // 对手的卡牌只用长度占位，不从网络获取其手牌或底牌。
    table.match={...state,hands:[state.hand,new Array(state.otherCount).fill(null)],deck:{length:state.left}}
    if (state.phase==='choose') table.turn(0)
    else table.review(table.match)
  }
  function send() {
    clearTimeout(timer)
    if (paused || !session || flight) return
    const request=flight={...session,...(pending || {op:'state'})}
    const initial=!session.token
    function retry(error) {
      if (flight!==request) return
      flight=null
      if (error && /domain list|合法域名/i.test(error.errMsg)) {
        reset()
        return prompt('微信尚未允许访问对战服务器，请联系开发者配置 request 合法域名。')
      }
      if (initial) {
        reset()
        return prompt('连接失败，请检查网络后重试')
      }
      failures++
      table.setData({network:'正在重连…'})
      timer=setTimeout(send,Math.min(8000,1000*failures))
    }
    api.request({
      url:endpoint,method:'POST',data:request,timeout:6000,
      fail:retry,
      success({statusCode,data}) {
        if (flight!==request) return
        if (statusCode===429 || statusCode>=500) return retry()
        if (statusCode===404 && request.op==='state' && version==null) {
          reset()
          return lobby()
        }
        if (statusCode!==200 || !data || !Number.isInteger(data.version)) {
          reset()
          return prompt(data && data.error || '房间连接失败，请重新进入')
        }
        if (initial) {
          session={code:data.code,token:data.token}
          api.setStorageSync(key,session)
        }
        failures=0
        flight=null
        if (request.op!=='state') pending=null
        render(data)
        if (pending) {
          table.setData({busy:true})
          send()
        } else if (!paused) timer=setTimeout(send,data.phase==='waiting'?1500:Math.min(950,(data.remaining == null ? 950 : data.remaining)+20))
      }
    })
  }
  function open(op,code) {
    if (!endpoint) return prompt('尚未配置好友对战服务器')
    if (session) return
    session=op==='state'?saved():{code}
    if (!session) return lobby()
    table.local=false
    table.labels=['我','好友']
    table.setData({online:true,phase:'connecting',network:'',code:code || ''})
    pending=op==='state'?null:{op}
    send()
  }
  function lobby() {
    if (!endpoint) return prompt('尚未配置好友对战服务器')
    const old=saved()
    if (old) return open('state',old.code)
    table.setData({phase:'lobby'})
  }
  function command(op,index) {
    if (!session || pending || table.data.ready || (op==='pick' && table.data.locked)) return
    pending={op,index,version}
    table.setData({busy:true})
    send()
  }
  function invite(query) {
    if (!query || !valid(query.room) || session || !['home','lobby'].includes(table.data.phase)) return
    join(query.room)
  }
  function join(code) {
    if (!valid(code)) return prompt('请输入 10 位房间码')
    const old=saved()
    if (old && old.code===code) return open('state',code)
    if (old) return prompt('请先回到原房间并退出，再加入新房间')
    open('join',code)
  }
  return {
    lobby,leave,command,invite,
    create:()=>open('create'),
    resume:()=>open('state'),
    join:()=>api.showModal({title:'加入房间',editable:true,placeholderText:'输入好友发来的 10 位房间码',
      success:r=>{if(r.confirm) join((r.content || '').trim().toUpperCase())}}),
    share() {
      if (!api.shareAppMessage) return prompt('请把房间码告诉好友')
      api.shareAppMessage({title:'来一局森林走兽棋，看看谁先出完牌！',query:'room='+session.code})
    },
    hide() {paused=true;clearTimeout(timer)},
    show(query) {paused=false;if(session)send();else invite(query)}
  }
}
