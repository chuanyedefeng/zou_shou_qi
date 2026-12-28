const http = require('node:http')
const { randomBytes, randomInt } = require('node:crypto')
const { deal, play, reviewMs } = require('../miniprogram/rules')

const random = () => randomInt(2 ** 32) / 2 ** 32
const opponent = (value, seat) => value == null || value < 0 ? value : value ^ seat

// 只投影本人的手牌和已公开的信息，双方都以自己为左侧玩家。
function choose(room, at) {
  room.phase='choose'
  room.version++
  room.picks=[null,null]
  room.ready=[false,false]
  room.deadline=at+45000
}

function resolve(room, at) {
  room.auto=room.picks.map(i=>i===null)
  const picks=room.picks.map((i,seat)=>i ?? randomInt(room.match.hands[seat].length))
  room.match=play(room.match,...picks)
  room.phase='review'
  room.version++
  room.deadline=room.match.result===null ? at+reviewMs(room.match.draw) : null
}

// 按服务器时间追赶进度，即使两端都切到后台也不会延长回合。
function advance(room, at) {
  while (room.deadline != null && room.deadline<=at) {
    if (room.phase==='choose') resolve(room,room.deadline)
    else choose(room,room.deadline)
  }
}

function view(room, seat, at) {
  const {phase, version, match, picks, ready} = room
  const state = { phase, version }
  if (!match) return state
  const {hands, deck, round, draw, cards, winner, result, reason} = match
  if (room.deadline != null) state.remaining=room.deadline-at
  const mine = hands[seat]
  Object.assign(state, {
    hand: mine, otherCount: hands[1-seat].length, left: deck.length,
    round, draw: opponent(draw ?? null, seat), locked: picks[seat] != null, ready: ready[seat]
  })
  if (phase === 'review') Object.assign(state, {
    opponentAuto:room.auto[1-seat],
    cards: [cards[seat], cards[1-seat]], winner: opponent(winner, seat),
    result: opponent(result, seat), reason
  })
  return state
}

function createServer({now=Date.now, ttl=15*60*1000, limit=1000}={}) {
  const rooms = new Map()
  function sweep() {
    for (const [code,room] of rooms) if (room.expires<=now()) rooms.delete(code)
  }
  const timer=setInterval(sweep,60000)
  timer.unref()

  function action({op,code,token,version,index},send) {
    if (op==='create') {
      if (rooms.size>=limit) return send(503,{error:'房间已满，请稍后再试'})
      do { code=randomBytes(5).toString('hex').toUpperCase() } while(rooms.has(code))
      token=randomBytes(32).toString('hex')
      const room={phase:'waiting',version:0,tokens:[token],expires:now()+ttl}
      rooms.set(code,room)
      return send(200,{code,token,...view(room,0)})
    }
    const room=rooms.get(code)
    if (!room || room.expires<=now()) {
      rooms.delete(code)
      return send(404,{error:'房间不存在、已关闭或已过期'})
    }
    const at=now()
    if (op==='join') {
      if (room.tokens.length!==1) return send(409,{error:'房间已有两位玩家'})
      token=randomBytes(32).toString('hex')
      room.tokens.push(token)
      room.match=deal(undefined,random)
      choose(room,at)
      room.expires=now()+ttl
      return send(200,{code,token,...view(room,1,at)})
    }
    const seat=room.tokens.indexOf(token)
    if (seat<0) return send(403,{error:'房间凭据无效'})
    if (op==='leave') {
      rooms.delete(code)
      return send(200,{closed:true})
    }
    advance(room,at)
    // 旧轮次的重发只返回当前状态，不能在新一轮重复出牌。
    if (op==='pick' && version===room.version && room.phase==='choose') {
      if (!Number.isInteger(index) || index<0 || index>=room.match.hands[seat].length)
        return send(400,{error:'请重新选择手牌'})
      if (room.picks[seat]===null) {
        room.picks[seat]=index
        room.expires=now()+ttl
      }
      if (room.picks.every(i=>i!==null)) resolve(room,at)
    } else if (op==='ready' && version===room.version && room.phase==='review' && room.match.result!==null) {
      if (!room.ready[seat]) room.expires=at+ttl
      room.ready[seat]=true
      if (room.ready.every(Boolean)) {
        room.match=deal(undefined,random)
        choose(room,at)
      }
    } else if (!['state','pick','ready'].includes(op)) return send(400,{error:'无效操作'})
    send(200,view(room,seat,at))
  }

  const server=http.createServer({maxHeaderSize:8192,requestTimeout:10000},async(req,res)=>{
    const send=(status,data)=>{
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'})
      res.end(JSON.stringify(data))
    }
    if (req.method==='GET' && req.url==='/health') return send(200,{ok:true})
    if (req.method!=='POST' || req.url!=='/forest/room') return send(404,{error:'接口不存在'})
    try {
      let body=''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body+=chunk
        if (body.length>2048) return send(413,{error:'请求过大'})
      }
      const data=JSON.parse(body)
      if (!data || typeof data!=='object') return send(400,{error:'无效请求'})
      action(data,send)
    } catch {
      if (!res.headersSent) send(400,{error:'请求格式错误'})
    }
  })
  server.on('close',()=>clearInterval(timer))
  return server
}

if (require.main===module) {
  const port=Number(process.env.PORT || 8787)
  createServer().listen(port,process.env.HOST || '127.0.0.1',()=>console.log('Forest server listening on '+port))
}
module.exports={createServer}
