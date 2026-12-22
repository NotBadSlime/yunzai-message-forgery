// Optional installer for the local LLBot manager. Only this extra plugin is enabled.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, realpathSync, mkdirSync, writeFileSync, lstatSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const plugin = 'luckylillia-plugin-ys-forgery'
const json = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
const files = ['forward.mjs', 'index.mjs', 'package.json']

function installation (directory) {
  let paths = []
  if (directory) paths = [resolve(directory), resolve(directory, 'bin/llbot')]
  else if (process.platform === 'win32') {
    const lines = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Process -Name node -ErrorAction SilentlyContinue | ForEach-Object { $_.Path }'],
      { encoding: 'utf8', windowsHide: true })
    paths = lines.split(/\r?\n/).filter(Boolean).map(file => dirname(file))
  }
  const roots = [...new Set(paths.filter(p => existsSync(join(p, 'llbot-manager.js')) &&
    existsSync(join(p, 'data/manager.json'))).map(p => realpathSync(p)))]
  if (roots.length !== 1) throw new Error('请启动 LLOneBot 9.x，并将它的安装目录拖到安装脚本上。')
  return roots[0]
}

async function main () {
  const disable = process.argv.includes('--disable')
  const [directory, instance] = process.argv.slice(2).filter(arg => arg !== '--disable')
  const root = installation(directory)
  const data = join(root, 'data')
  const port = json(join(data, 'manager.json')).gateway?.port
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('管理端口不可用')
  const key = readFileSync(join(data, 'webui_token.txt'), 'utf8').trim()
  if (!key) throw new Error('请先在 LLOneBot 中设置管理密码')
  const headers = { 'X-Webui-Token': createHash('sha256').update(key).digest('hex'), 'Content-Type': 'application/json' }
  async function request (path, body) {
    const response = await fetch('http://127.0.0.1:' + port + path, {
      method: body ? 'POST' : 'GET', headers, redirect: 'error',
      body: body && JSON.stringify(body), signal: AbortSignal.timeout(10000)
    })
    if (!response.ok) throw new Error('本机管理接口返回 HTTP ' + response.status)
    const result = await response.json()
    if (!result.success) throw new Error('本机管理接口拒绝了操作')
    return result.data
  }
  const { instances } = await request('/api/manager/instances')
  const running = instances.filter(i => i.pid && (!instance || i.name === instance))
  if (running.length !== 1) throw new Error('请启动目标实例。多个实例时用 node enable.mjs "LLOneBot目录" "实例名" 指定。')
  const api = '/i/' + encodeURIComponent(running[0].name) + '/api/plugins'
  const entries = await request(api)
  let item = entries.find(i => i.name === plugin)
  if (disable) {
    if (item && !item.disabled) await request(api + '/' + item.id + '/disable', {})
    console.log('可选扩展已停用，云崽插件会自动使用基础模式。')
    return
  }
  for (const dep of ['plugin-nt-protocol', 'plugin-onebot11']) {
    if (!entries.some(i => i.name === '@luckylillia-dev/' + dep && i.state === 'active')) {
      throw new Error('目标实例未启用 ' + dep)
    }
  }
  const { roots } = await request(api + '/directories')
  const plugins = realpathSync(join(data, 'plugins'))
  if (realpathSync(roots[0]) !== plugins) throw new Error('插件目录不匹配，请手动安装。')
  const dest = join(plugins, plugin)
  if (!existsSync(dest)) mkdirSync(dest)
  if (lstatSync(dest).isSymbolicLink() || realpathSync(dest) !== dest) throw new Error('目标不是普通目录。')
  for (const name of files) {
    const source = readFileSync(new URL('./bridge/' + name, import.meta.url))
    const target = join(dest, name)
    if (!existsSync(target)) writeFileSync(target, source, { flag: 'wx' })
    else if (lstatSync(target).isSymbolicLink() || !source.equals(readFileSync(target))) {
      throw new Error('已存在不同版本的扩展，未覆盖：' + name)
    }
  }
  const find = async () => (await request(api)).find(i => i.name === plugin)
  if (!item) {
    await request(api + '/scan', {})
    item = await find()
    if (!item) item = await request(api, { name: plugin, trust: true })
  }
  if (item.disabled) await request(api + '/' + item.id + '/enable', { trust: true })
  for (let i = 0; i < 10; i++) {
    const current = await find()
    if (current?.state === 'active') {
      console.log('LLOneBot 独立扩展已启用。请在群里发 #伪造消息状态 查看自检结果。')
      return
    }
    if (['failed', 'incompatible'].includes(current?.state)) break
    await delay(300)
  }
  throw new Error('请在 LLOneBot 插件页检查兼容性，云崽仍可使用基础模式。')
}
main().catch(error => { console.error(error.message); process.exitCode = 1 })
