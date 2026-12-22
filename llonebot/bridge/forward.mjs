// The adapter and NT APIs are injected so the same path can be tested without a QQ connection.
function planCard (messages) {
  if (!Array.isArray(messages) || !messages.length) throw new Error('需要合并转发节点')
  const plan = []
  const firstSeq = 1 + Math.floor(Math.random() * 60000)
  const nodes = messages.map(({ type, data }, index) => {
    if (type !== 'node' || data?.id != null || !Array.isArray(data?.content)) throw new Error('只接受云崽自定义节点')
    const uin = Number(data.uin ?? data.user_id)
    if (!Number.isSafeInteger(uin) || uin < 1) throw new Error('发送者无效')
    const style = data.message_style
    const font = style?.font_id ?? 0
    if (!Number.isInteger(font) || font < 0 || font > 65535) throw new Error('字体编号无效')
    let reply
    const content = data.content.filter((part, pos) => {
      if (!['text', 'image', 'face', 'mface', 'forward', 'reply'].includes(part.type)) throw new Error('不支持的消息段')
      if (part.type !== 'reply') return true
      if (pos !== 0) throw new Error('引用必须位于正文之前')
      reply = part.data?.forward_index
      if (reply == null) return true // native reply to an actual message ID
      if (!Number.isSafeInteger(reply) || reply < 1 || reply > index) throw new Error('只能引用前面的条目')
      return false
    })
    if (!content.length) throw new Error('缺少正文')
    plan.push({ uin, reply, font, seq: firstSeq + index })
    // The official encoder only sees default fonts, even on versions with the Android flag bug.
    return { type, data: { ...data, content, seq: firstSeq + index,
      message_style: style && { ...style, font_id: 0 } } }
  })
  return { plan, nodes }
}

function styleCard (Msg, items, plan) {
  const bytes = items.find(item => item.fileName === 'MultiMsg')?.buffer?.msg
  if (!Array.isArray(bytes) || bytes.length !== plan.length) throw new Error('合并转发格式已变更')
  const result = bytes.slice()
  for (const [i, { uin, reply, font, seq }] of plan.entries()) {
    if (!reply && !font) continue
    const msg = Msg.Message.decode(bytes[i])
    if (Number(msg.routingHead.fromUin) !== uin || msg.contentHead.groupMsgSeqOrC2cClientSeq !== seq) {
      throw new Error('转发节点顺序已变更')
    }
    const { elems } = msg.body.richText
    if (font) {
      const flags = elems.findLast(e => e.generalFlags?.pbReserve?.length)?.generalFlags
      if (!flags) throw new Error('合并转发缺少字体字段')
      const extra = Msg.MessageStyleExtra.decode(flags.pbReserve)
      // QQ uses the two font bytes in reverse order and bit 16, not bit 17.
      const encoded = BigInt(0x10000 | (font >> 8) | ((font & 255) << 8))
      flags.pbReserve = Msg.MessageStyleExtra.encode({ ...extra, font: encoded })
    }
    if (reply) {
      const original = result[reply - 1]
      const { routingHead, contentHead } = Msg.Message.decode(original)
      if (contentHead.groupMsgSeqOrC2cClientSeq !== plan[reply - 1].seq ||
          Number(routingHead.fromUin) !== plan[reply - 1].uin) throw new Error('被引用节点顺序已变更')
      elems.unshift({ srcMsg: {
        origSeqs: [contentHead.groupMsgSeqOrC2cClientSeq], senderUin: routingHead.fromUin,
        time: contentHead.msgTime, attr: { senderUid: '' }, srcMsg: original
      } })
    }
    result[i] = Msg.Message.encode(msg)
  }
  return items.map(item => item.fileName === 'MultiMsg'
    ? { ...item, buffer: { ...item.buffer, msg: result } } : item)
}

export function createBridge ({ Msg, transformOutgoingSegments, sendPrototype }) {
  async function send (ctx, { group_id: group, messages }) {
    if (!Number.isSafeInteger(Number(group)) || Number(group) <= 0) throw new Error('群号无效')
    const peer = { chatType: 2, peerUid: String(group) }
    const { plan, nodes } = planCard(messages)
    const { sendElements, deleteAfterSentFiles } = await transformOutgoingSegments(ctx, nodes, peer, true)

    // Each request owns its own upload step. Never change the process-wide service,
    // protocol prototype, global action map entries or other requests in flight.
    const local = Object.create(ctx)
    const api = Object.create(sendPrototype, {
      ctx: { value: local },
      uploadForwardMsgs: { value: (uid, isGroup, items) => {
        if (uid !== peer.peerUid || !isGroup) throw new Error('合并转发会话不匹配')
        return ctx.ntMsgApi.uploadForwardMsgs(uid, isGroup, styleCard(Msg, items, plan))
      } }
    })
    Object.defineProperty(local, 'ntMsgApi', { value: api })
    const sent = await ctx.app.sendMessage(local, peer, sendElements, deleteAfterSentFiles)
    return { message_id: ctx.store.createMsgShortId(sent) }
  }

  // Exercise the installed OneBot converter and NT encoder, not just the version string.
  // Synthetic services only: no QQ client, upload, files, or network in this check.
  async function check () {
    const end = new Error('offline')
    let bytes
    const offline = {
      app: { sendMessage: (local, peer, elements) => local.ntMsgApi.sendMsg(peer, elements, 3) },
      ntMsgApi: { uploadForwardMsgs (_, __, items) {
        bytes = items[0].buffer.msg
        throw end
      } }
    }
    const messages = [50960, 50959, 0].map((font_id, i) => ({
      type: 'node', data: {
        uin: 60101 + i, name: 'Test', time: 1700000000 + i,
        message_style: { font_id, bubble_id: 2107406, pendant_id: 104491, font_effect_id: 0, bubble_diy_text_id: 0 },
        content: [
          ...(i ? [{ type: 'reply', data: { id: '0', forward_index: 1 } }] : []),
          { type: 'text', data: { text: 'Test ' + i } }
        ]
      }
    }))
    try { await send(offline, { group_id: 80001, messages }) } catch (err) {
      if (err !== end) throw err
    }
    const decoded = bytes.map(b => Msg.Message.decode(b))
    const fonts = [0x110c7, 0x10fc7, 0x10000]
    for (const [i, msg] of decoded.entries()) {
      const { elems } = msg.body.richText
      const flags = elems.find(e => e.generalFlags)?.generalFlags
      const quote = elems.find(e => e.srcMsg)?.srcMsg
      if (Number(Msg.MessageStyleExtra.decode(flags.pbReserve).font) !== fonts[i] ||
          Number(flags.pendantId) !== 104491 || Number(elems.find(e => e.elemFlags2)?.elemFlags2.colorTextId) !== 2107406 ||
          elems.find(e => e.text)?.text.str !== 'Test ' + i ||
          (i && (Number(quote?.senderUin) !== 60101 || quote.time !== 1700000000 ||
            quote.origSeqs[0] !== decoded[0].contentHead.groupMsgSeqOrC2cClientSeq ||
            !Buffer.from(quote.srcMsg).equals(bytes[0])))) throw new Error('字体或引用自检不通过')
    }
    return { protocol: 1, ready: true, font: true, indexed_reply: true }
  }
  return { send, check }
}
