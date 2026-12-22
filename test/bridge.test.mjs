import assert from 'node:assert/strict'
import test from 'node:test'
import { serialize, deserialize } from 'node:v8'
import { createBridge } from '../llonebot/bridge/forward.mjs'

// Exercise the extension's data contract without a running bot. The extension's
// startup self-test additionally uses the actual installed NTQQ codec.
const codec = { encode: serialize, decode: deserialize }
const transport = {
  async sendMsg (peer, nodes) {
    const msg = nodes.map(({ data }) => {
      const style = data.message_style
      assert.equal(style.font_id, 0)
      assert.ok(!data.content.some(s => s.type === 'reply'))
      return serialize({
        routingHead: { fromUin: data.uin },
        contentHead: { groupMsgSeqOrC2cClientSeq: data.seq, msgTime: data.time },
        body: { richText: { elems: [
          { text: { str: data.content[0].data.text } },
          { elemFlags2: { colorTextId: style.bubble_id } },
          { generalFlags: { pendantId: style.pendant_id, pbReserve: serialize({ font: 0x10000n }) } }
        ] } }
      })
    })
    return this.ctx.ntMsgApi.uploadForwardMsgs(peer.peerUid, true, [{ fileName: 'MultiMsg', buffer: { msg } }])
  }
}
const bridge = createBridge({
  Msg: { Message: codec, MessageStyleExtra: codec },
  transformOutgoingSegments: async (_, sendElements) => ({ sendElements }),
  sendPrototype: transport
})
function fixture (group_id, font_id) {
  return { group_id, messages: [1, 2, 3].map(n => ({
    type: 'node', data: {
      uin: 60100 + n, time: 1700000000 + n,
      message_style: { font_id, bubble_id: 57, pendant_id: 31 },
      content: [
        ...(n > 1 ? [{ type: 'reply', data: { forward_index: n - 1 } }] : []),
        { type: 'text', data: { text: '消息' + n } }
      ]
    }
  })) }
}

test('启动自检检查两种字体、默认字体、挂件、气泡和引用，编码接口变化时失败', async () => {
  assert.deepEqual(await bridge.check(), { protocol: 1, ready: true, font: true, indexed_reply: true })
  const incompatible = createBridge({ sendPrototype: {}, transformOutgoingSegments: () => ({}) })
  await assert.rejects(incompatible.check())
})

test('并发会话独立，链式回复引用改好字体的上一个节点，输入与共享服务保持原样', async () => {
  const packets = new Map()
  const api = { uploadForwardMsgs (id, _, items) { packets.set(id, items[0].buffer.msg); return id } }
  const ctx = {
    app: { sendMessage: (local, peer, nodes) => local.ntMsgApi.sendMsg(peer, nodes) },
    ntMsgApi: api, store: { createMsgShortId: id => id }
  }
  const payloads = [fixture(80001, 50960), fixture(80002, 50959)]
  const copy = structuredClone(payloads)
  await Promise.all(payloads.map(p => bridge.send(ctx, p)))
  assert.equal(ctx.ntMsgApi, api)
  assert.deepEqual(payloads, copy)
  for (const [id, font] of [['80001', 0x110c7n], ['80002', 0x10fc7n]]) {
    const rows = packets.get(id)
    for (const [i, bytes] of rows.entries()) {
      const elems = deserialize(bytes).body.richText.elems
      assert.equal(deserialize(elems.at(-1).generalFlags.pbReserve).font, font)
      if (i > 0) assert.deepEqual(elems[0].srcMsg.srcMsg, rows[i - 1])
    }
  }
})

test('非法的编号、字体在进入协议转换前被拒绝', async () => {
  for (const value of [0, 2, '1', 1.5]) {
    const p = fixture(80001, 50960)
    p.messages[1].data.content[0].data.forward_index = value
    await assert.rejects(bridge.send({}, p), /只能引用/)
  }
  await assert.rejects(bridge.send({}, fixture(80001, 65536)), /字体编号/)
})
