const cream = '#fff4d8'
const gold = '#ffcf71'
const ink = '#173d33'
const progress = (t,start,duration) => Math.max(0, Math.min(1,(t-start)/duration))

// 所有按钮的命中区域和画面在同一个坐标系中生成。
module.exports = function draw(c,art,table,h,t) {
  const d = table.data
  const now=Date.now()
  const seconds=Math.max(0,Math.ceil((table.deadline-now)/1000))
  const liftAt=2500, landAt=5050
  const targets = []
  let duration = 0
  function target(x,y,w,height,run) { targets.push({x,y,w,h:height,run}) }
  function box(x,y,w,height,r,fill,stroke,width=1) {
    const l=x-w/2, top=y-height/2, right=l+w, b=top+height
    c.beginPath()
    c.moveTo(l+r,top)
    c.arcTo(right,top,right,b,r)
    c.arcTo(right,b,l,b,r)
    c.arcTo(l,b,l,top,r)
    c.arcTo(l,top,right,top,r)
    c.closePath()
    c.fillStyle=fill
    c.fill()
    if (stroke) { c.strokeStyle=stroke; c.lineWidth=width; c.stroke() }
  }
  function text(value,x,y,size=16,color=cream,bold=false) {
    c.font=(bold?'bold ':'')+size+'px sans-serif'
    c.textAlign='center'
    c.textBaseline='middle'
    c.fillStyle=color
    c.fillText(String(value),x,y)
  }
  function button(label,y,run,outline=false) {
    if (run) target(187.5,y,286,52,run)
    if (!outline) box(187.5,y+4,286,52,26,'#ad7637')
    box(187.5,y,286,52,26,outline?ink:run?gold:'#a4b39c',outline?cream:null)
    text(label,187.5,y,18,outline?cream:ink,true)
  }
  function link(label,x,y,run) {
    text(label,x,y,14,cream,true)
    target(x,y,68,44,run)
  }
  function card(face,x,y,w,angle=0,active=false,flip=1,rank=false) {
    c.save()
    c.translate(x,y)
    c.rotate(angle)
    c.scale(Math.max(.008,Math.abs(flip)),1)
    const height=w*1.43
    const back=!face || flip<0
    box(0,5,w,height,w*.12,'rgba(4,30,23,.32)')
    box(0,0,w,height,w*.12,back?'#205448':face.color,active?gold:'#fff6da',active?4:2)
    if (back) {
      box(0,0,w-10,height-10,w*.09,'#22554a','#d7bc7e')
      text('✦',0,0,w*.38,gold)
    } else {
      if (rank) text(face.rank,-w*.33,-w*.54,12,ink,true)
      c.drawImage(art[face.rank],-w*.44,-w*(rank ? .46 : .57),w*.88,w*.88)
      text(face.name,0,w*.47,Math.max(13,w*.2),ink,true)
    }
    c.restore()
  }
  if (d.phase==='home') {
    text('森 林 牌 局',57,23,13)
  } else {
    link('‹ 退出',35,23,()=>table.leave())
    if (['lobby','connecting','waiting'].includes(d.phase)) text('森林走兽棋',187.5,23,16,gold,true)
    else if (table.noticeUntil>now) {
      box(187.5,23,216,32,16,ink,gold)
      text('好友离线托管 · 已自动出牌',187.5,23,14,gold,true)
    }
    else if (d.network) text(d.network,187.5,23,15,gold,true)
    else text('森林走兽棋 · 第 '+d.round+' 轮 · 牌堆 '+(d.left+(d.phase==='review' && d.hasDraw && t<liftAt?1:0)),187.5,23,13)
  }
  link('玩法',341,23,()=>table.rules())
  if (d.phase==='home') {
    const y=(h-190)*.608
    text('森林走兽棋',187.5,h*.164+4,45,ink,true)
    text('森林走兽棋',187.5,h*.164,45,cream,true)
    text('双人暗出  ·  鼠也能赢象',187.5,h*.164+49,17,gold)
    card({rank:8,name:'象',color:'#c9ece2'},101,y+13,105,-.28)
    card({rank:1,name:'鼠',color:'#ebdef3'},274,y+13,105,.28)
    card({rank:6,name:'虎',color:'#ffcf93'},187.5,y-13,108)
    button('好友对战',h-185,()=>table.friends.lobby())
    button('人机对战',h-117,()=>table.start('bot'))
    button('同机双人',h-48,()=>table.start('local'),true)
  } else if (['lobby','connecting','waiting'].includes(d.phase)) {
    card({rank:1,name:'鼠',color:'#ebdef3'},145,h*.28,92,-.16)
    card({rank:8,name:'象',color:'#c9ece2'},230,h*.28,92,.16)
    if (d.phase==='lobby') {
      text('好友对战',187.5,h*.48,26,cream,true)
      text('分享邀请或输入房间码，双人远程对战',187.5,h*.48+40,15)
      button('创建房间',h-117,()=>table.friends.create())
      button('输入房间码',h-48,()=>table.friends.join(),true)
    } else if (d.phase==='waiting') {
      text(d.network || '等待好友加入',187.5,h*.48,22,cream,true)
      text('房间码',187.5,h*.48+53,15)
      text(d.code,187.5,h*.48+92,28,gold,true)
      text('仅发给对战好友 · 15 分钟内有效',187.5,h*.48+133,14)
      button('邀请微信好友',h-63,()=>table.friends.share())
    } else text('正在连接…',187.5,h*.55,20)
  } else if (d.phase==='pass') {
    card(null,187.5,h*.36,108)
    text('请交给'+d.me,187.5,h*.36+120,24,cream,true)
    text('确认对方看不到屏幕后再查看手牌',187.5,h*.36+163,15)
    button('查看我的手牌',h-48,()=>table.showHand())
  } else if (d.phase==='choose') {
    counts([d.me,d.other],[d.hand.length,d.backs.length])
    d.backs.forEach((_,i)=>card(null,187.5+50*(i-(d.backs.length-1)/2),143,43))
    text((d.locked?'等待好友 · ':'剩余 ')+seconds+' 秒',187.5,202,16,seconds<=10?'#ffb499':gold,true)
    const y=(h-125)/2
    text(d.locked?'已出牌':d.busy?'正在提交…':table.forced()?'自动出牌中':'选择一张牌',187.5,y,24,cream,true)
    text('象 › 狮 › 虎 › 豹 › 狼 › 狗 › 猫 › 鼠',187.5,y+42,16)
    text('鼠可以吃象',187.5,y+72,15,gold)
    const critical=d.hand.length===1 || d.backs.length===1
    if (critical) text('✦  决胜时刻  ✦',187.5,h-253,19,'#ffbb85',true)
    else if (d.fresh>=0) text('新补入 · '+d.hand[d.fresh].name,187.5,h-253,17,gold,true)
    d.hand.forEach((face,i)=>{
      const x=187.5+(i-(d.hand.length-1)/2)*69
      const fresh=i===d.fresh
      const offset=fresh?1-progress(t,0,420):0
      const y=h-157-(d.selected===i?15:0)-offset*76
      card(face,x-25*offset,y,63,-offset*.24,d.selected===i,1,true)
      if (fresh) {
        duration=420
        box(x+22-offset*25,y-42,23,23,12,gold)
        text('新',x+22-offset*25,y-42,12,ink,true)
      }
      target(x,h-165,67,111,()=>table.playCard(i))
    })
    if (!d.locked && !d.busy && !critical && d.fresh<0) text('轻点手牌直接出牌',187.5,h-253,16,gold)
  } else {
    review()
  }
  return { targets,duration }

  function counts(labels,values,review=false) {
    values.forEach((count,i)=>{
      const x=187.5
      const row=i?72:h-60
      const receiving=review && d.drawSide===i
      const pending=receiving && t<landAt
      const n=count-(pending?1:0)+(review && t<1250?1:0)
      const danger=n===1 && (!review || (t>=2300 && !pending))
      const flash=review ? Math.sin(Math.PI*progress(t,receiving && t>=landAt?landAt:1250,520)) : 0
      const accent=danger?'#ffab81':gold
      box(x,row,174,52,16,danger?'#633831':'rgba(6,38,32,.80)',danger||flash>0?accent:'#638f76',1+flash*2)
      text(labels[i],x-51,row,15,cream,true)
      c.save()
      c.translate(x-5,row)
      const scale=1+flash*.27
      c.scale(scale,scale)
      text(n,0,0,31,accent,true)
      c.restore()
      text(danger?'最后一张':pending && t>=2300?'待补牌':'张',x+43,row,danger?13:14,danger?accent:cream,true)
    })
  }

  function drawFromDeck(y) {
    const side=d.drawSide
    const pull=progress(t,liftAt,850)
    const turn=progress(t,3350,600)
    const fly=progress(t,4350,700)
    const u=fly*fly*(3-2*fly)
    const p=1-(1-pull)**3
    const dest=side?72:h-60
    const x=65+122.5*p+53*Math.sin(Math.PI*u)
    const cy=y-26*Math.sin(Math.PI*pull)+(dest-y)*u
    c.save()
    c.globalAlpha=1-u
    box(187.5,y,334,134,23,'rgba(7,41,34,.72)')
    for(let i=Math.min(3,d.left)-1;i>=0;i--) card(null,65-i*3,y-8-i*3,46)
    text('牌堆 '+(d.left+(t<liftAt?1:0)),65,y+43,14,cream,true)
    const label=t<3950?d.cards[side].label+'抽牌':d.drawLabels[side]
    text(label,290,y-10,15,cream,true)
    text('+1',290,y+21,24,gold,true)
    c.restore()
    if (fly<1) {
      const flip=d.drawn?-Math.cos(Math.PI*turn):1
      card(d.drawn,x,cy-8*(1-p),46+32*p-53*u,-.16*Math.sin(Math.PI*pull),turn===1,flip)
    }
  }

  function review() {
    const final=!!d.resultText
    const mid=h*.5
    const edge=h*.30
    const y=final?h*.32:mid
    const reveal=1250
    const settle=d.hasDraw?landAt:2300
    if (!final || t<settle) counts(d.cards.map(f=>f.label),d.cards.map(f=>f.count),true)
    const fade=progress(t,1700,600)
    const ease=fade*fade*(3-2*fade)
    const tied=d.cards[0].tone==='tie'
    const arrival=final && d.hasDraw ? progress(t,landAt-350,350) : ease
    duration=settle+520
    if (fade<1 || (final && tied)) {
      c.save()
      c.globalAlpha=final && tied?1:1-fade
      text('VS',187.5,mid+(y-mid)*ease,21,gold,true)
      c.restore()
    }
    d.cards.forEach((face,i)=>{
      const lost=face.tone==='lost'
      if (lost && fade===1) return
      const shift=face.tone==='won'?ease:0
      const home=i?edge:h-edge
      const center=final && !lost ? arrival : 0
      const cardY=home+(y-home)*center
      const x=187.5+(tied ? (i?83.5:-83.5)*center : 0)
      const w=104+shift*(final?24:10)
      c.save()
      if (lost) {
        c.globalAlpha=1-ease
        c.translate(0,(i?-1:1)*32*ease)
      }
      if (final && shift>.85 && t>=settle) text(face.label,x,cardY-w*.715-15,16,cream,true)
      card(face,x,cardY,w,lost ? .08*ease : 0,shift>.5,face.flip?-Math.cos(Math.PI*progress(t,350,reveal-350)):1)
      c.restore()
    })
    if (d.hasDraw && t>=2300 && t<landAt) drawFromDeck(d.drawSide?edge:h-edge)
    if (!final) {
      if (t>=2300) text(d.headline,187.5,mid,24,gold,true)
      if (t>=settle && h>=690) text(seconds+' 秒后自动进入下一轮',187.5,mid+27,14,cream)
      return
    }
    duration=settle+(d.celebrate?3100:1500)
    if (t<settle) return
    {
      const cy=h*.625
      const dt=t-settle
      const bounce=progress(dt,0,600)
      c.save()
      c.translate(187.5,cy)
      if (d.celebrate) {
        const s=1-0.48*Math.cos(3*Math.PI*bounce)*(1-bounce)**3
        c.scale(s,s)
        for (const x of [-107,107]) text('✦',x,0,23,gold,true)
      }
      const size=d.resultText.length>2?33:52
      c.shadowColor=ink
      c.shadowOffsetY=3
      text(d.resultText,0,0,size,gold,true)
      c.restore()
      if (d.encouragement) {
        c.save()
        c.translate(83,cy+54)
        c.rotate(Math.sin(4*Math.PI*progress(dt,0,1300))*.2)
        c.drawImage(art[1],-16,-16,32,32)
        c.restore()
        text(d.encouragement,202,cy+54,14,gold,true)
      }
      for (const piece of d.pieces) {
        const p=progress(dt,piece.delay-2000,piece.duration)
        if (p<=0 || p>=1) continue
        c.save()
        c.translate(piece.x*3.75+18*Math.sin(7*p),-12+p*(h+24))
        c.rotate(p*12+piece.id)
        c.globalAlpha=Math.min(1,(1-p)*5)
        c.fillStyle=piece.color
        c.fillRect(-3,-6,6,12)
        c.restore()
      }
    }
    button(d.ready || d.busy?'等待好友再来一轮':'再来一轮',h-86,d.ready || d.busy?null:()=>table.again())
    link('返回首页',187.5,h-26,()=>d.online?table.friends.leave():table.home())
  }
}
