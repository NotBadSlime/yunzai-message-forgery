import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

// Load the published entry at its normal path with a minimal Yunzai host.
const temp = resolve(tmpdir())
const root = await mkdtemp(join(temp, 'yunzai-forgery-test-'))
after(async () => {
  if (dirname(root) === temp && basename(root).startsWith('yunzai-forgery-test-')) {
    await rm(root, { recursive: true, force: true })
  }
})
const pluginDir = join(root, 'plugins/yunzai-message-forgery')
await Promise.all(['lib/plugins', 'lib/config', 'plugins/yunzai-message-forgery'].map(p => mkdir(join(root, p), { recursive: true })))
await Promise.all([
  writeFile(join(root, 'package.json'), '{"type":"module"}'),
  writeFile(join(root, 'lib/plugins/plugin.js'), 'export default class { constructor(options) { Object.assign(this, options) } }'),
  writeFile(join(root, 'lib/config/config.js'), "export default { master: { botA: ['70101'], botB: ['70102'] }, masterQQ: [70103] }"),
  copyFile(new URL('../ys-forgery.js', import.meta.url), join(pluginDir, 'ys-forgery.js'))
])
const { example: Forgery } = await import(pathToFileURL(join(pluginDir, 'ys-forgery.js')))
globalThis.segment = { image: file => ({ type: 'image', file }) }

function event (command) {
  const replies = [], cards = [], profiles = []
  const e = {
    isGroup: true, self_id: 'botA', group_id: 80800, message: [{ type: 'text', text: command }],
    group: {
      pickMember: () => ({ getInfo: () => ({ card: '示例成员' }) }),
      makeForwardMsg: nodes => ({ nodes })
    },
    bot: { version: { app_name: 'LLOneBot', forward_reply_index: true },
      adapter: { makeForwardMsg: nodes => nodes.map(n => ({ type: 'node', data: { content: n.message, user_id: n.user_id, time: n.time } })) },
      sendApi: async (op, args) => {
        if (op === 'ys_forgery_status') return { retcode: 1404 }
        if (op === 'get_cookies') return {}
        if (op === 'get_stranger_info') { profiles.push(args.user_id); return { data: { user_id: args.user_id } } }
        assert.equal(op, 'send_group_forward_msg')
        cards.push(args.messages)
        return { message_id: cards.length }
      }
    },
    reply: async msg => { replies.push(msg); return { message_id: 1 } }
  }
  return { e, replies, cards, profiles }
}

test('保护发布环境自己的主人，支持按 QQ 和 @ 指定发送者', async () => {
  for (const id of ['70101', '70103']) {
    const { e, cards, replies } = event('#伪造消息 QQ=0' + id + ' 测试')
    await new Forgery().forge(e)
    assert.equal(cards.length, 0)
    assert.match(replies[0], /机器人配置的主人/)
  }
  const { e, replies } = event('#伪造消息 ')
  e.message.push({ type: 'at', qq: 70101 }, { type: 'text', text: ' 测试' })
  await new Forgery().forge(e)
  assert.match(replies[0], /机器人配置的主人/)
  const other = event('#伪造消息 QQ=70102 测试')
  await new Forgery().forge(other.e)
  assert.equal(other.cards.length, 1)
})

test('发送者继承、北京时间和卡内引用', async () => {
  const { e, cards, replies } = event('#伪造消息 时间=[2026-01-01 08:00] QQ=60101 第一句 || 时间=[08:02] 第二句 || QQ=60102 回复=1 收到')
  await new Forgery().forge(e)
  assert.deepEqual(replies, [])
  const nodes = cards[0].map(n => n.data)
  assert.deepEqual(nodes.map(n => n.user_id), ['60101', '60101', '60102'])
  assert.equal(nodes[0].time, Date.UTC(2026, 0, 1) / 1000)
  assert.equal(nodes[1].time - nodes[0].time, 120)
  assert.deepEqual(nodes[2].content[0], { type: 'reply', data: { id: '0', forward_index: 1 } })
})

test('图片和聊天记录按原位置嵌入，可回复群内原消息', async () => {
  const { e, cards } = event('#伪造消息 QQ=60101 回复=引用 [图2][聊天记录]')
  e.getReply = () => ({ message_id: 72000, message: [
    { type: 'image', url: 'one' }, { type: 'image', url: 'two' }, { type: 'forward', id: 'inner-record' }
  ] })
  e.group.getForwardMsg = () => [{ message: '内层' }]
  await new Forgery().forge(e)
  assert.deepEqual(cards[0][0].data.content, [
    { type: 'reply', data: { id: '72000' } }, { type: 'image', file: 'two' }, { type: 'forward', data: { id: 'inner-record' } }
  ])
})

test('逐条指定的气泡优先，自动气泡依次读取资料和群消息', async () => {
  const { e, cards } = event('#伪造消息 气泡=57 QQ=60101 第一条 || 第二条 || QQ=60102 第三条')
  const send = e.bot.sendApi
  e.bot.sendApi = (op, args) => op === 'get_stranger_info' && args.user_id === 60101
    ? { data: { user_id: 60101, bubble_id: 62 } } : send(op, args)
  e.group.getChatHistory = () => [{ user_id: 60102, message_style: { bubble_id: 73 } }]
  await new Forgery().forge(e)
  assert.deepEqual(cards[0].map(n => n.data.message_style.bubble_id), [57, 62, 73])
})

test('基本合并转发兼容普通适配器，原版 LLOneBot 缺少编号扩展时发送文字引用', async () => {
  const plain = event('#伪造消息 QQ=60101 第一条 || 第二条')
  plain.e.bot = {}
  await new Forgery().forge(plain.e)
  assert.equal(plain.replies[0].nodes.length, 2)
  const unsupported = event('#伪造消息 QQ=60101 第一条 || 回复=1 第二条')
  delete unsupported.e.bot.version.forward_reply_index
  await new Forgery().forge(unsupported.e)
  assert.deepEqual(unsupported.replies, [])
  assert.equal(unsupported.cards.length, 1)
  const [preview, body] = unsupported.cards[0][1].data.content
  assert.equal(preview.type, 'text')
  assert.match(preview.text, /引用第 1 条 · 示例成员：第一条/)
  assert.equal(body, '第二条')
})

test('原生能力随连接变化；默认字体、气泡、挂件和回复各自独立', async t => {
  const { e, cards, replies } = event('#伪造消息 QQ=60101 好 || 回复=1 收到')
  delete e.bot.version.forward_reply_index
  let ready = true
  const sends = []
  e.bot.sendApi = (action, params) => {
    if (action === 'ys_forgery_status') return { data: { protocol: 1, ready, font: true, indexed_reply: true } }
    if (action === 'get_cookies') return { data: { cookies: 'test=fixture' } }
    if (action === 'get_stranger_info') return {}
    sends.push(action)
    cards.push(params.messages)
    return { message_id: 1 }
  }
  const http = t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(url.origin, 'https://zb.vip.qq.com')
    assert.equal(opts.redirect, 'error')
    const obj = { targetUin: '60101', rawUsingList: [
      { appId: 2, itemId: 57 }, { appId: 4, itemId: 123 }, { appId: 5, itemId: 50960 }
    ] }
    return new Response('<script>window.__INITIAL_ASYNCDATA__=' + JSON.stringify(obj) + ';</script>')
  })
  const plugin = new Forgery()
  await plugin.forge(e)
  ready = false
  await plugin.forge(e)
  await plugin.forgeStatus(e)
  assert.match(replies.pop(), /使用默认字体/)
  ready = true
  e.message[0].text = '#伪造消息 字体=默认 QQ=60101 好 || 回复=1 收到'
  await plugin.forge(e)
  await plugin.forgeStatus(e)
  assert.match(replies.pop(), /兼容扩展自检通过/)
  assert.deepEqual(replies, [])
  assert.equal(http.mock.callCount(), 1)
  assert.deepEqual(sends, ['ys_forgery_forward', 'send_group_forward_msg', 'ys_forgery_forward'])
  assert.deepEqual(cards.map(c => c[1].data.content[0].type), ['reply', 'text', 'reply'])
  assert.deepEqual(cards.map(c => c[0].data.message_style.font_id), [50960, 0, 0])
  for (const card of cards) {
    assert.equal(card[0].data.message_style.bubble_id, 57)
    assert.equal(card[0].data.message_style.pendant_id, 123)
  }
})

test('普通群转发：图片与小黄脸、原消息和嵌套摘要，不调用专用接口', async () => {
  for (const name of ['OneBotv11', 'Milky', 'icqq']) {
    const { e, replies } = event('#伪造消息 气泡=57 QQ=60101 回复=引用 [图1][狗头][聊天记录]')
    const calls = []
    e.bot = { adapter: { name }, sendApi: op => calls.push(op) }
    e.getReply = () => ({ message: [
      { type: 'text', text: '原文' }, { type: 'image', url: 'one' }, { type: 'forward', id: 'private-id' }
    ] })
    e.group.getForwardMsg = () => ['一', '二', '三', '四'].map(content => ({ content }))
    await new Forgery().forge(e)
    assert.deepEqual(calls, [])
    const [node] = replies[0].nodes
    assert.equal(node.messageStyle, undefined)
    assert.match(node.message[0].text, /原文/)
    assert.equal(node.message[1].file, 'one')
    assert.equal(node.message[2].id, 277)
    assert.match(node.message[3].text, /共 4 条/)
    assert.doesNotMatch(node.message[3].text, /private-id|四/)
  }
})

test('预览型适配器或无群转发接口只发送一条有标识的文字预览', async () => {
  for (const name of ['OPQBot', 'ComWeChat', 'Satori', '早柚核心', '标准输入', 'unknown']) {
    const { e, replies } = event('#伪造消息 时间=[09:30] QQ=60101 甲 || QQ=60102 回复=1 乙[狗头]')
    e.bot = { adapter: { name } }
    if (name === 'unknown') delete e.group.makeForwardMsg
    await new Forgery().forge(e)
    assert.equal(replies.length, 1)
    assert.match(replies[0], /模拟聊天记录 · 文字预览/)
    assert.match(replies[0], /09:30/)
    assert.match(replies[0], /引用第 1 条/)
    assert.match(replies[0], /乙\[表情\]/)
  }
})

test('增强发送超时不在普通接口重发，避免重复发卡', async () => {
  const { e, replies } = event('#伪造消息 QQ=60101 测试')
  const sends = []
  e.bot.sendApi = action => {
    if (action === 'ys_forgery_status') return { protocol: 1, ready: true, font: true, indexed_reply: true }
    if (action.startsWith('get_')) return {}
    sends.push(action)
    throw new Error('timeout')
  }
  await new Forgery().forge(e)
  assert.deepEqual(sends, ['ys_forgery_forward'])
  assert.match(replies[0], /发送失败/)
})

test('未安装表情库也能加载；已放入的表情按分类读取', async () => {
  const { e, replies, cards } = event('#伪造消息 QQ=60101 [表情:打招呼]')
  const app = new Forgery()
  await app.stickerList(e)
  assert.match(replies.pop(), /共 0 张/)
  const dir = join(pluginDir, 'resources/ys-forgery/stickers/打招呼')
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, 'hello.png'), 'file fixture')
  await app.stickerList(e)
  assert.match(replies.pop(), /打招呼：1 张/)
  await app.forge(e)
  assert.equal(cards[0][0].data.content[0].file, join(dir, 'hello.png'))
})

const configFile = join(root, 'config/config/ys-forgery.json')
async function manage (msg, overrides = {}) {
  const { e, replies } = event(msg)
  const app = new Forgery()
  const rule = app.rule.find(r => new RegExp(r.reg).test(msg))
  assert.equal(rule.fnc, 'forgeWhitelist')
  assert.equal(rule.permission, 'master')
  await app.forgeWhitelist({ ...e, msg, isMaster: true, ...overrides })
  return replies[0]
}

test('只有主人能修改，支持批量和 @，持久化去重，群聊不公开号码', async t => {
  t.after(() => rm(configFile, { force: true }))
  assert.match(await manage('#伪造白名单 添加 60101', { isMaster: false }), /仅机器人主人/)
  await assert.rejects(readFile(configFile), { code: 'ENOENT' })
  assert.match(await manage('#伪造消息白名单添加 0060101，60102 60101'), /新增2/)
  assert.match(await manage('#伪造白名单 添加', {
    message: [{ type: 'at', qq: 'botA' }, { type: 'at', qq: 60103 }]
  }), /新增1/)
  assert.match(await manage('#伪造白名单 删除 60103 xxx'), /名单未修改/)
  assert.deepEqual(JSON.parse(await readFile(configFile, 'utf8')).whitelist, ['60101', '60102', '60103'])
  assert.doesNotMatch(await manage('#伪造白名单 查看'), /6010[123]/)
  assert.doesNotMatch(await manage('#伪造白名单 查看', { isGroup: false, isPrivate: true, isMaster: false }), /6010[123]/)
  assert.match(await manage('#伪造白名单', { isGroup: false, isPrivate: true }), /60101\n60102\n60103/)
  assert.match(await manage('#伪造白名单 删除 QQ=60102'), /移除1/)
  const allowed = event('#伪造消息 QQ=60102 可以')
  await new Forgery().forge(allowed.e)
  assert.equal(allowed.cards.length, 1)
})

test('任意位置命中白名单时整卡拦截，不查询资料、引用或协议端；不限制名单用户调用', async t => {
  t.after(() => rm(configFile, { force: true }))
  await mkdir(dirname(configFile), { recursive: true })
  await writeFile(configFile, '\uFEFF{"whitelist":[60101," 00060102 "]}')
  const app = new Forgery()
  for (const command of [
    '#伪造消息 QQ=060101 不能冒用',
    '#伪造消息 字体=默认 QQ=60104 正常 || 时间=[09:30] 气泡=57 QQ=60102 回复=1 不能冒用',
    '#伪造消息 QQ=60104 [聊天记录] || '
  ]) {
    const { e, cards, replies } = event(command)
    if (command.endsWith('|| ')) e.message.push({ type: 'at', qq: 60101 }, { type: 'text', text: '不能冒用' })
    const lookup = t.mock.fn()
    e.getReply = e.bot.sendApi = e.group.pickMember = lookup
    e.isMaster = true
    await app.forge(e)
    assert.match(replies[0], /受保护白名单/)
    assert.equal(cards.length, 0)
    assert.equal(lookup.mock.callCount(), 0)
  }
  const allowed = event('#伪造消息 QQ=60104 正文里提及 60101')
  allowed.e.user_id = 60101
  await app.forge(allowed.e)
  assert.equal(allowed.cards.length, 1)
  const preview = event('#伪造消息 QQ=60101 测试')
  preview.e.bot = { adapter: { name: 'Satori' } }
  await app.forge(preview.e)
  assert.match(preview.replies.pop(), /受保护白名单/)
  await writeFile(configFile, '{"whitelist":[]}')
  await app.forge(preview.e)
  assert.match(preview.replies[0], /文字预览/)
})

test('异常配置停止发送，管理操作不会覆盖坏文件，主人保护独立于名单', async t => {
  t.after(() => rm(configFile, { force: true }))
  await mkdir(dirname(configFile), { recursive: true })
  for (const invalid of ['{', '{}', '{"whitelist":"60101"}', '{"whitelist":[60101,"xx"]}', '{"whitelist":[0]}']) {
    await writeFile(configFile, invalid)
    const { e, cards, replies } = event('#伪造消息 QQ=60101 测试')
    await new Forgery().forge(e)
    assert.match(replies[0], /配置异常/)
    assert.equal(cards.length, 0)
    assert.match(await manage('#伪造白名单 添加 60102'), /配置异常/)
    assert.equal(await readFile(configFile, 'utf8'), invalid)
  }
  await writeFile(configFile, '{"whitelist":["70101"]}')
  await manage('#伪造白名单 删除 70101')
  const { e, cards, replies } = event('#伪造消息 QQ=70101 测试')
  await new Forgery().forge(e)
  assert.match(replies[0], /机器人配置的主人/)
  assert.equal(cards.length, 0)
})
