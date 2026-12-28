// 仅更新已绑定 AppID 的独立目录，保留开发者工具生成的本地配置。
const fs = require('node:fs')
const path = require('node:path')
const base = path.resolve(__dirname, '..')
const local = path.join(base,'.local')
const dest = path.join(local,'wechat-game')
if (!fs.existsSync(path.join(dest,'project.config.json'))) throw Error('请先准备本地小游戏项目')
const file = path.join(local,'forest-url')
let endpoint=''
if (fs.existsSync(file)) {
  const url=new URL(fs.readFileSync(file,'utf8').trim())
  if (url.protocol!=='https:' || url.username || url.password || url.search || url.hash || url.pathname!=='/')
    throw Error('请填写 HTTPS 域名，不含路径、密钥和查询参数')
  endpoint=url.origin+'/forest/room'
}
for(const name of ['game.json','rules.js','canvas.js','table.js','friends.js','runtime.js','art','game.js']) {
  fs.cpSync(path.join(base,'miniprogram',name),path.join(dest,name),{recursive:true,filter:f=>!f.endsWith('.DS_Store')})
}
fs.writeFileSync(path.join(dest,'endpoint.js'),'module.exports = '+JSON.stringify(endpoint)+'\n')
console.log(endpoint?'已同步好友对战地址':'未设置公网域名，仅启用本地模式')
