import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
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

test('基本合并转发兼容普通适配器，扩展缺失时给出提示', async () => {
  const plain = event('#伪造消息 QQ=60101 第一条 || 第二条')
  plain.e.bot = {}
  await new Forgery().forge(plain.e)
  assert.equal(plain.replies[0].nodes.length, 2)
  const unsupported = event('#伪造消息 QQ=60101 第一条 || 回复=1 第二条')
  delete unsupported.e.bot.version.forward_reply_index
  await new Forgery().forge(unsupported.e)
  assert.match(unsupported.replies[0], /forward_reply_index/)
  assert.equal(unsupported.cards.length, 0)
})
