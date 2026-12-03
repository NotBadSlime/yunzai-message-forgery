import plugin from '../../lib/plugins/plugin.js'
import cfg from '../../lib/config/config.js'

const USAGE = [
  '#伪造消息 QQ=123456789 第一条 || 第二条',
  '发送 #伪造信息帮助 查看换人、时间和插图的写法。'
].join('\n')
const HELP = [
  '伪造消息 · 使用帮助',
  '',
  '同一个人发多条',
  '#伪造消息 QQ=123456789 第一条 || 第二条 || 第三条',
  '',
  '换一个发送者',
  '#伪造消息 QQ=123456789 甲的消息 || QQ=987654321 乙的消息',
  '也可以通过 QQ 选人进行 @。省略发送者时沿用上一条。',
  '',
  '分别指定时间',
  '#伪造消息 时间=[2026-11-30 20:00] QQ=123456789 第一句 || 时间=[20:01] 第二句',
  '时间用北京时间。只写时分沿用上一次指定的日期，省略时间时用当前时间。',
  '',
  '回复或引用消息（LLOneBot）',
  '#伪造消息 QQ=123456789 吃饭了吗 || QQ=987654321 回复=1 吃过了',
  '回复=1 引用当前记录的第一条。要引用群里的原消息，先在 QQ 里回复它，再写 回复=引用。',
  '长记录超过单卡发包限制时会自动分卡。引用编号仍按整段输入计算。跨卡引用时，后一张卡会补入被引用的原条目。',
  '',
  '带图或引用图片',
  '#伪造消息 QQ=123456789 第一张在这里[图1] || 这里放第二张[图2]',
  '同条附图或回复图片消息，按图片出现顺序编号。指令消息里的图片优先。',
  '',
  '嵌套聊天记录（LLOneBot）',
  '回复一条合并转发卡片，在指令正文中写 [聊天记录]。',
  '#伪造消息 QQ=123456789 看这段记录 || QQ=987654321 [聊天记录]',
  '多层嵌套请从里往外逐层引用。旧卡片里有打不开的记录时，从仍能打开的最内层重新生成。',
  '',
  '给自定义消息设置 QQ 气泡（需 LLOneBot 支持 message_style）',
  '#伪造消息 时间=[20:00] 气泡=57 QQ=123456789 自定义正文 || 气泡=62 第二条',
  '省略气泡编号时，优先查 QQ 资料里的气泡。资料无结果时查该 QQ 最近一次在本群发言的气泡，最多查询最近 120 条群消息。',
  '每条可手动指定气泡，放在时间之后、QQ 号或 @ 之前。QQ 气泡分享链接里 bubbleId= 后面的数字就是编号。',
  '',
  '使用 || 或 ｜｜ 分隔新消息，正文回车照常保留。群外 QQ 会尝试查询昵称，头像由 QQ 转发服务和客户端显示。'
].join('\n')
const COMMAND = /^\s*[#＃井/]伪造消息/
const TIME_FIELD = /^时间\s*[=＝]\s*/
const TIME_PREFIX = /^(?:\[([^\]]*)\]|【([^】]*)】)/
const BUBBLE_PREFIX = /^气泡\s*[=＝]\s*(\S*)/
const QQ_PREFIX = /^QQ\s*[=＝]\s*(\S*)(?=\s|$)/i
const REPLY_PREFIX = /^回复\s*[=＝]\s*(\S*)/
const IMAGE_REFERENCE = /\[图(\d+)\]|【图(\d+)】/
const FORWARD_REFERENCE = /\[聊天记录\]|【聊天记录】/
const MEDIA_REFERENCE = new RegExp(`${IMAGE_REFERENCE.source}|${FORWARD_REFERENCE.source}`, 'g')
const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000
const BUBBLE_HISTORY_COUNT = 120
const FORWARD_PACKET_TOO_LARGE = 'PMHQ send failed: cmd=trpc.group.long_msg_interface.MsgService.SsoSendLongMsg code=-2 build scratch failed pb=<empty>'

function commandParts (message) {
  const parts = []
  let hasCommand = false
  for (const part of message) {
    if (part?.type !== 'text') {
      if (hasCommand) parts.push(part)
      continue
    }

    let text = String(part.text ?? '')
    if (!hasCommand) {
      const match = COMMAND.exec(text)
      if (!match) continue
      hasCommand = true
      text = text.slice(match[0].length)
    }

    const previous = parts.at(-1)
    if (previous?.type === 'text') previous.text += text
    else if (text) parts.push({ type: 'text', text })
  }
  return parts
}

function commandRows (parts, explicitLayout) {
  const rows = [{ parts: [], lineBreak: false }]
  const divider = explicitLayout ? /([|｜]{2})/ : /(\r\n|[\r\n|｜])/
  for (const part of parts) {
    if (part?.type !== 'text') {
      rows.at(-1).parts.push(part)
      continue
    }
    for (const [index, token] of part.text.split(divider).entries()) {
      if (!token) continue
      if (index % 2 === 1) {
        rows.push({ parts: [], lineBreak: token[0] === '\r' || token[0] === '\n' })
      } else {
        rows.at(-1).parts.push({ type: 'text', text: token })
      }
    }
  }
  return rows
}

function trimFirstText (parts) {
  while (parts[0]?.type === 'text') {
    const text = parts[0].text.trimStart()
    if (text) {
      parts[0] = { type: 'text', text }
      break
    }
    parts.shift()
  }
}

function parseTime (input, day) {
  const match = /^(?:(\d{4})[-/](\d{1,2})[-/](\d{1,2})[ T])?(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(input.trim())
  if (!match) throw new Error('时间格式无效，请用 [2026-11-30 20:00:00] 或 [20:00]')

  const [, year, month, date, hour, minute, second = '00'] = match
  const pad = value => value.padStart(2, '0')
  const nextDay = year ? `${year}-${pad(month)}-${pad(date)}` : day
  const local = `${nextDay}T${pad(hour)}:${minute}:${second}`
  const millis = Date.parse(local + '+08:00')
  if (!Number.isFinite(millis) || new Date(millis + BEIJING_OFFSET_MS).toISOString().slice(0, 19) !== local) {
    throw new Error('日期或时间无效，请检查年月日和时分秒')
  }
  return { day: nextDay, time: millis / 1000 }
}

function parseMessages (message, protectedSenders, now = Date.now()) {
  const command = commandParts(message)
  const firstText = command[0]?.text?.trimStart() || ''
  const explicitLayout = TIME_FIELD.test(firstText) || BUBBLE_PREFIX.test(firstText) ||
    command.some(part => part?.type === 'text' && /[|｜]{2}/.test(part.text))
  let day = new Date(now + BEIJING_OFFSET_MS).toISOString().slice(0, 10)
  let sender
  let structured = explicitLayout
  const rows = []

  for (const { parts, lineBreak } of commandRows(command, explicitLayout)) {
    trimFirstText(parts)
    let time = Math.floor(now / 1000)
    let explicitTime = false
    let bubbleId
    if (parts[0]?.type === 'text') {
      const field = TIME_FIELD.exec(parts[0].text)
      const valueText = parts[0].text.slice(field?.[0].length || 0)
      const match = TIME_PREFIX.exec(valueText)
      if (!match && (field || /^[\[【]\d/.test(valueText))) throw new Error('请用方括号填写时间，例如 时间=[20:00]')
      const value = (match?.[1] ?? match?.[2] ?? '').trim()
      if (match && (field || /^\d/.test(value) || parts[1]?.type === 'at')) {
        ({ day, time } = parseTime(value, day))
        explicitTime = true
        structured = true
        parts[0].text = valueText.slice(match[0].length)
        trimFirstText(parts)
      }
    }

    const bubbleMatch = parts[0]?.type === 'text' && BUBBLE_PREFIX.exec(parts[0].text)
    if (bubbleMatch) {
      bubbleId = Number(bubbleMatch[1])
      if (!/^\d+$/.test(bubbleMatch[1]) || bubbleId < 1 || bubbleId > 0xFFFFFFFF) {
        throw new Error('请在 气泡= 后填写有效的 QQ 气泡编号，例如 气泡=57')
      }
      parts[0].text = parts[0].text.slice(bubbleMatch[0].length)
      trimFirstText(parts)
      structured = true
    }

    const qqMatch = parts[0]?.type === 'text' && QQ_PREFIX.exec(parts[0].text)
    const mentionIndex = parts[0]?.type === 'at' ? 0 : (!sender && !qqMatch && !explicitTime
      ? parts.findIndex(part => part?.type === 'at')
      : -1)
    const explicitSender = Boolean(qqMatch) || mentionIndex >= 0
    if (explicitSender) {
      const mention = parts[mentionIndex]
      const userId = String(qqMatch ? qqMatch[1] : mention.qq ?? '').replace(/^0+/, '')
      if (!/^\d+$/.test(userId) || !Number.isSafeInteger(Number(userId))) {
        throw new Error('请 @ 一位群成员或填写有效的 QQ 号码')
      }
      if (protectedSenders.has(userId)) throw new Error('这位发送者是机器人配置的主人，不能用于伪造消息。')
      if (sender || qqMatch) structured = true
      sender = { userId, nickname: mention?.text?.replace(/^@/, '') }
      if (qqMatch) parts[0].text = parts[0].text.slice(qqMatch[0].length)
      else parts.splice(0, mentionIndex + 1)
      trimFirstText(parts)
    }

    let replyTo
    const replyMatch = parts[0]?.type === 'text' && REPLY_PREFIX.exec(parts[0].text)
    if (replyMatch) {
      const value = replyMatch[1]
      replyTo = value === '引用' ? value : Number(value)
      if (replyTo !== '引用') {
        if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(replyTo) || replyTo > rows.length) {
          throw new Error(`第 ${rows.length + 1} 条只能回复前面的消息，例如 回复=1。引用群里的原消息请写 回复=引用`)
        }
      }
      parts[0].text = parts[0].text.slice(replyMatch[0].length)
      trimFirstText(parts)
      structured = true
    }

    const content = parts.filter(part => part?.type === 'image' || (part?.type === 'text' && part.text.trim()))
    if (!content.length && !explicitSender && !explicitTime && !bubbleId && !replyTo) continue
    if (!sender) throw new Error('第一条消息请先指定发送者，可用 @群成员 或 QQ=号码')
    const previous = rows.at(-1)
    if (previous && !explicitSender && !explicitTime && !bubbleId && !replyTo && (lineBreak || !previous.content.length)) {
      if (previous.content.length) previous.content.push({ type: 'text', text: '\n' })
      previous.content.push(...content)
    } else {
      rows.push({ sender, time, bubbleId, replyTo, content })
    }
  }

  if (!rows.length) throw new Error(USAGE)
  const emptyRow = rows.findIndex(row => !row.content.length)
  if (emptyRow >= 0) throw new Error(`第 ${emptyRow + 1} 条缺少正文，请输入文字或附图\n${USAGE}`)
  return { rows, structured }
}

function imageSource (part, fallback) {
  const data = part.data ?? part
  return data.temp_url || data.url || fallback || data.file || data.file_path
}

function messageSegments (event) {
  return event?.message?.segments ?? event?.message ?? event?.segments
}

function imageSources (event) {
  const listed = Array.isArray(event?.img) ? event.img : []
  const segments = messageSegments(event)
  const images = Array.isArray(segments) ? segments.filter(part => part?.type === 'image') : []
  if (!images.length) return listed.filter(Boolean)
  return images.map((part, index) => imageSource(part, listed[index]))
}

async function quotedMessage (e) {
  const hasQuote = e.getReply || e.source || e.reply_id || e.message?.some?.(part => part?.type === 'reply')
  if (!hasQuote) return null

  let quoted
  try {
    if (typeof e.getReply === 'function') {
      const result = await e.getReply()
      if (result?.retcode == null || Number(result.retcode) === 0) quoted = result?.data ?? result
    } else if (Array.isArray(e.source?.message)) {
      quoted = e.source
    } else if (e.source?.seq != null && e.group?.getChatHistory) {
      const [message] = await e.group.getChatHistory(e.source.seq, 1) || []
      if (message?.seq == null || String(message.seq) === String(e.source.seq)) quoted = message
    }
  } catch {
    // Some adapters cannot read withdrawn or expired quoted messages.
  }
  if (!quoted) throw new Error('读取引用消息失败，请重新在 QQ 中引用原消息')
  return quoted
}

function readForwardId (part) {
  const data = part?.data ?? part
  if (part?.type === 'forward') return data.id
  if (part?.type !== 'json') return null

  let card = data.data ?? data
  if (typeof card === 'string') {
    try {
      card = JSON.parse(card)
    } catch {
      return null
    }
  }
  return card?.app === 'com.tencent.multimsg' ? card.meta?.detail?.resid : null
}

async function quotedForward (e, quote) {
  const parts = messageSegments(quote)
  const id = Array.isArray(parts) && parts.map(readForwardId).find(value => typeof value === 'string' && value.trim())
  if (!id) throw new Error('请在 QQ 中回复要嵌入的合并转发卡片，再发送含 [聊天记录] 的指令')

  const nodes = await readSenderInfo(() => e.group.getForwardMsg(id))
  if (!Array.isArray(nodes) || !nodes.length) throw new Error('无法读取这张聊天记录卡片，请重新转发后再引用')
  return { type: 'forward', data: { id } }
}

function messageContents (content, structured, sources, forward) {
  const messages = []
  let text = ''
  const flushText = () => {
    if (text && (structured || text.trim())) messages.push({ type: 'text', text: structured ? text : text.trim() })
    text = ''
  }
  for (const part of content) {
    if (part.type === 'text') {
      let cursor = 0
      if (sources || forward) {
        for (const marker of part.text.matchAll(MEDIA_REFERENCE)) {
          text += part.text.slice(cursor, marker.index)
          flushText()
          const imageNumber = marker[1] ?? marker[2]
          if (imageNumber != null) {
            const source = sources?.[Number(imageNumber) - 1]
            if (!source) throw new Error(`找不到 ${marker[0]}，请核对附图或引用消息里的图片顺序`)
            messages.push(segment.image(source))
          } else {
            messages.push(forward)
          }
          cursor = marker.index + marker[0].length
        }
      }
      text += part.text.slice(cursor)
    } else if (!sources) {
      flushText()
      const source = imageSource(part)
      if (source) messages.push(segment.image(source))
    }
  }
  flushText()
  if (messages.at(-1)?.type === 'text') {
    messages.at(-1).text = messages.at(-1).text.trimEnd()
    if (!messages.at(-1).text) messages.pop()
  }
  if (!structured) return messages.map(item => item.type === 'text' ? item.text : item)
  if (messages.length === 1 && messages[0].type === 'text') return [messages[0].text]
  return messages.length ? [messages] : []
}

function withReply (messages, replyTo, originalId) {
  if (!replyTo || !messages.length) return messages
  const data = replyTo === '引用' ? { id: originalId } : { id: '0', forward_index: replyTo }
  const [message] = messages
  return [[{ type: 'reply', data }, ...[message].flat()]]
}

async function readSenderInfo (lookup) {
  try {
    const result = await lookup()
    if (result?.retcode != null && Number(result.retcode) !== 0) return null
    return result?.data ?? result
  } catch {
    return null
  }
}

function profileAvatar (info) {
  return [info?.avatar_url, info?.avatar].find(url => typeof url === 'string' && /^https?:\/\//i.test(url))
}

function profileName (value) {
  return typeof value === 'string' ? value.trim() : ''
}

async function getSenderProfile (e, sender) {
  const { userId } = sender
  const member = await readSenderInfo(() => e.group.pickMember?.(userId))
  const groupInfo = await readSenderInfo(() => member?.getInfo?.()) || member?.info || member
  let nickname = profileName(groupInfo?.card) || profileName(groupInfo?.nickname)
  let avatarUrl = profileAvatar(groupInfo)

  if (!nickname) {
    const cachedFriend = e.bot?.fl?.get?.(userId)
    nickname = profileName(cachedFriend?.nickname)
    avatarUrl ||= profileAvatar(cachedFriend)
  }
  if (!nickname) {
    const profile = await readSenderInfo(() => e.bot?.get_user_profile?.(userId))
    nickname = profileName(profile?.nickname)
    avatarUrl ||= profileAvatar(profile)
  }
  if (!nickname) {
    const friend = await readSenderInfo(() => e.bot?.pickFriend?.(userId))
    const profile = await readSenderInfo(() => friend?.getInfo?.()) || friend?.info || friend
    nickname = profileName(profile?.nickname)
    avatarUrl ||= profileAvatar(profile)
  }

  return {
    nickname: nickname || sender.nickname || `QQ ${userId}`,
    avatar_url: avatarUrl || `https://q.qlogo.cn/g?b=qq&s=0&nk=${userId}`
  }
}

function isBubbleId (value) {
  return Number.isInteger(value) && value >= 0 && value <= 0xFFFFFFFF
}

async function getSenderBubbles (e, rows) {
  const missing = new Set(rows.filter(row => !row.bubbleId).map(row => row.sender.userId))
  const bubbles = new Map()

  if (typeof e.bot.sendApi === 'function') {
    for (const userId of missing) {
      const profile = await readSenderInfo(() => e.bot.sendApi('get_stranger_info', { user_id: Number(userId) }))
      if (String(profile?.user_id) !== userId || !isBubbleId(profile?.bubble_id)) continue
      bubbles.set(userId, profile.bubble_id)
      missing.delete(userId)
    }
  }

  if (!missing.size || typeof e.group.getChatHistory !== 'function') return bubbles

  const history = await readSenderInfo(() => e.group.getChatHistory(undefined, BUBBLE_HISTORY_COUNT, true))
  if (!Array.isArray(history)) return bubbles

  for (const entry of history) {
    const userId = String(entry?.user_id ?? entry?.sender?.user_id ?? '')
    if (!missing.delete(userId)) continue
    const bubbleId = entry.message_style?.bubble_id
    if (isBubbleId(bubbleId)) bubbles.set(userId, bubbleId)
    if (!missing.size) break
  }
  return bubbles
}

async function sendLLOneBotForward (e, nodes) {
  const bot = e.bot
  const messages = await bot.adapter.makeForwardMsg(nodes)
  for (const [index, node] of nodes.entries()) {
    if (node.bubbleId) {
      messages[index].data.message_style = {
        bubble_id: node.bubbleId,
        pendant_id: 0,
        font_id: 0,
        font_effect_id: 0,
        is_cs_font_effect_enabled: false,
        bubble_diy_text_id: 0
      }
    }
  }
  return bot.sendApi('send_group_forward_msg', { group_id: e.group_id, messages })
}

function forwardReplyIndex (node) {
  const first = node.message?.[0]
  return first?.type === 'reply' ? first.data?.forward_index : undefined
}

function forwardSplitPoint (nodes, start, end) {
  const middle = start + Math.floor((end - start) / 2)
  const margin = Math.max(1, Math.floor((end - start) / 4))
  let split = middle
  let distance = Infinity
  let earliestTarget = end
  for (let boundary = end - 1; boundary >= start + margin; boundary--) {
    const target = forwardReplyIndex(nodes[boundary])
    if (target > start) earliestTarget = Math.min(earliestTarget, target)
    const gap = Math.abs(boundary - middle)
    if (boundary <= end - margin && earliestTarget > boundary && gap < distance) {
      split = boundary
      distance = gap
    }
  }
  return split
}

function forwardChunk (nodes, start, end) {
  const chunk = nodes.slice(start, end)
  const earlier = Array.from(new Set(chunk.map(forwardReplyIndex).filter(index => index <= start)))
    .sort((a, b) => a - b)
  const localIndexes = new Map(earlier.map((index, offset) => [index, offset + 1]))
  const context = earlier.map(index => {
    const node = nodes[index - 1]
    const message = node.message?.[0]?.type === 'reply' ? node.message.slice(1) : node.message
    return { ...node, message }
  })
  return context.concat(chunk.map(node => {
    const target = forwardReplyIndex(node)
    if (target == null) return node
    const [reply, ...body] = node.message
    const forwardIndex = localIndexes.get(target) ?? target - start + context.length
    return { ...node, message: [{ ...reply, data: { ...reply.data, forward_index: forwardIndex } }, ...body] }
  }))
}

function assertForwardSent (result) {
  if (result?.error?.[0]) throw result.error[0]
  if (result === false || (result?.retcode != null && Number(result.retcode) !== 0)) {
    throw new Error(result?.wording || result?.msg || '合并转发接口返回失败')
  }
}

export class example extends plugin {
  constructor () {
    super({
      name: 'ys-伪造消息',
      dsc: '按时间和发送者编排合并转发消息',
      event: 'message',
      priority: 50,
      rule: [
        { reg: /^#?(?:伪造信息|伪造消息)帮助\s*$/, fnc: 'forgeHelp' },
        { reg: '^#伪造消息', fnc: 'forge' }
      ]
    })
  }

  async forgeHelp (e) {
    await e.reply(HELP)
    return true
  }

  async forge (e) {
    if (!e.isGroup) {
      await e.reply('该功能仅限群聊使用')
      return true
    }

    const isLLOneBot = e.bot?.version?.app_name === 'LLOneBot' &&
      typeof e.bot?.adapter?.makeForwardMsg === 'function'
    let prepared
    let usesForward = false
    try {
      const protectedSenders = new Set([...(cfg.master?.[e.self_id] ?? []), ...(cfg.masterQQ ?? [])].map(String))
      const { rows, structured } = parseMessages(Array.isArray(e.message) ? e.message : [], protectedSenders)
      if (!isLLOneBot && rows.some(row => row.bubbleId)) {
        throw new Error('自定义 QQ 气泡需要支持 message_style 的 LLOneBot')
      }
      if (!isLLOneBot && rows.some(row => row.replyTo)) throw new Error('聊天记录内的引用需要使用 LLOneBot')
      if (rows.some(row => Number.isInteger(row.replyTo)) && !e.bot?.version?.forward_reply_index) {
        throw new Error('按条目编号回复需要 LLOneBot 提供 forward_reply_index 能力。适配要求见插件 README。')
      }
      const usesImageNumbers = rows.some(row =>
        row.content.some(part => part.type === 'text' && IMAGE_REFERENCE.test(part.text)),
      )
      usesForward = rows.some(row =>
        row.content.some(part => part.type === 'text' && FORWARD_REFERENCE.test(part.text)),
      )
      if (usesForward && !isLLOneBot) throw new Error('嵌套聊天记录需要使用 LLOneBot')
      const directImages = usesImageNumbers ? imageSources(e) : []
      const replyToOriginal = rows.some(row => row.replyTo === '引用')
      const quote = usesForward || replyToOriginal || (usesImageNumbers && !directImages.length) ? await quotedMessage(e) : null
      const originalId = String(quote?.message_id ?? e.reply_id ?? '')
      if (replyToOriginal && (!quote || !/^-?[1-9]\d*$/.test(originalId))) {
        throw new Error('请在 QQ 中回复要引用的原消息，再发送含 回复=引用 的指令')
      }
      const sources = usesImageNumbers ? (directImages.length ? directImages : imageSources(quote)) : null
      const forward = usesForward ? await quotedForward(e, quote) : null
      prepared = rows.map(({ sender, time, bubbleId, replyTo, content }) => ({
        sender,
        time,
        bubbleId,
        messages: withReply(messageContents(content, structured || usesImageNumbers || usesForward, sources, forward), replyTo, originalId)
      }))
      const emptyRow = prepared.findIndex(row => !row.messages.length)
      if (emptyRow >= 0) throw new Error(`第 ${emptyRow + 1} 条缺少正文，请输入文字或使用图片编号`)
    } catch (err) {
      await e.reply(err.message)
      return true
    }

    const nodes = []
    let sentThrough = 0
    try {
      const profiles = new Map()
      const inferredBubbles = isLLOneBot ? await getSenderBubbles(e, prepared) : new Map()
      for (const { sender, time, bubbleId, messages } of prepared) {
        if (!profiles.has(sender.userId)) profiles.set(sender.userId, await getSenderProfile(e, sender))
        const resolvedBubbleId = bubbleId ?? inferredBubbles.get(sender.userId)
        for (const message of messages) {
          const node = { message, time, user_id: sender.userId, ...profiles.get(sender.userId) }
          if (resolvedBubbleId) node.bubbleId = resolvedBubbleId
          nodes.push(node)
        }
      }

      if (isLLOneBot) {
        const sendRange = async (start, end) => {
          const complete = start === 0 && end === nodes.length
          const chunk = complete ? nodes : forwardChunk(nodes, start, end)
          try {
            assertForwardSent(await sendLLOneBotForward(e, chunk))
          } catch (err) {
            // PMHQ rejects this packet before sending it to QQ, so a split can safely retry it.
            if (!err?.message?.includes(FORWARD_PACKET_TOO_LARGE) || end - start < 2) throw err
            const split = forwardSplitPoint(nodes, start, end)
            await sendRange(start, split)
            await sendRange(split, end)
            return
          }
          sentThrough = end
        }
        await sendRange(0, nodes.length)
      } else {
        assertForwardSent(await e.reply(await e.group.makeForwardMsg(nodes)))
      }
    } catch (err) {
      globalThis.logger?.error?.('伪造消息失败', err?.message ?? String(err))
      let hint = usesForward
        ? '嵌套聊天记录发送失败。如果有旧卡片打不开，请从仍能打开的最内层重新生成。'
        : '合并转发发送失败，请重试'
      if (err?.message?.includes(FORWARD_PACKET_TOO_LARGE)) {
        hint = '单条消息和它引用的内容超过发包限制。请缩短正文或减少附图和嵌套内容。'
      }
      if (sentThrough) {
        const remainingHint = err?.message?.includes(FORWARD_PACKET_TOO_LARGE) ? hint : ''
        hint = `已发送前 ${sentThrough} 条。第 ${sentThrough + 1} 条起发送失败。${remainingHint}`
      }
      await e.reply(hint)
    }
    return true
  }
}
