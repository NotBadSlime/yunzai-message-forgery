// 云崽伪造消息 · 单文件通用版。放入 plugins/example/，无需额外依赖。
import plugin from '../../lib/plugins/plugin.js'
import cfg from '../../lib/config/config.js'
import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const RESOURCE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'resources/ys-forgery')
const DEFAULT_STICKER_DIR = path.join(RESOURCE_DIR, 'stickers')
const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp'])
const STICKER_CACHE_MS = 5000

const FACE_BY_NAME = new Map([["微笑","14"],["撇嘴","1"],["色","2"],["发呆","3"],["得意","4"],["流泪","5"],["害羞","6"],["闭嘴","7"],["睡","8"],["大哭","9"],["尴尬","10"],["发怒","11"],["调皮","12"],["呲牙","13"],["惊讶","0"],["难过","15"],["酷","16"],["冷汗","96"],["抓狂","18"],["吐","19"],["偷笑","20"],["可爱","21"],["白眼","22"],["傲慢","23"],["饥饿","24"],["困","25"],["惊恐","26"],["流汗","27"],["憨笑","28"],["悠闲","29"],["奋斗","30"],["咒骂","31"],["疑问","32"],["嘘","33"],["晕","34"],["折磨","35"],["衰","36"],["骷髅","37"],["敲打","38"],["再见","39"],["擦汗","97"],["抠鼻","98"],["鼓掌","99"],["糗大了","100"],["坏笑","101"],["左哼哼","102"],["右哼哼","103"],["哈欠","104"],["鄙视","105"],["委屈","106"],["快哭了","107"],["阴险","108"],["右亲亲","305"],["左亲亲","109"],["吓","110"],["可怜","111"],["眨眼睛","172"],["笑哭","182"],["doge","179"],["泪奔","173"],["无奈","174"],["托腮","212"],["卖萌","175"],["斜眼笑","178"],["喷血","177"],["惊喜","180"],["骚扰","181"],["小纠结","176"],["我最美","183"],["加油必胜","245"],["口罩护体","247"],["搬砖中","260"],["忙到飞起","261"],["脑阔疼","262"],["沧桑","263"],["捂脸","264"],["辣眼睛","265"],["哦哟","266"],["头秃","267"],["问号脸","268"],["暗中观察","269"],["emm","270"],["吃瓜","271"],["呵呵哒","272"],["汪汪","277"],["牛转钱坤","307"],["牛气冲天","306"],["无眼笑","281"],["敬礼","282"],["狂笑","283"],["面无表情","284"],["摸鱼","285"],["摸锦鲤","293"],["魔鬼笑","286"],["哦","287"],["请","288"],["睁眼","289"],["期待","294"],["拜谢","297"],["元宝","298"],["牛啊","299"],["胖三斤","300"],["好闪","301"],["打call","311"],["变形","312"],["仔细分析","314"],["加油","315"],["菜汪","317"],["崇拜","318"],["比心","319"],["庆祝","320"],["吃糖","324"],["花朵脸","337"],["我想开了","338"],["舔屏","339"],["打招呼","341"],["酸Q","342"],["我方了","343"],["大怨种","344"],["红包多多","345"],["你真棒棒","346"],["大展宏兔","347"],["福萝卜","348"],["我酸了","273"],["举牌牌","332"],["豹富","336"],["虎虎生威","334"],["绿马护体","335"],["右拜年","303"],["左拜年","302"],["拿到红包","295"],["嗨皮牛耶","137"],["烟花","333"],["太南了","274"],["菜刀","112"],["西瓜","89"],["辣椒酱","276"],["啤酒","113"],["篮球","114"],["乒乓","115"],["茶","171"],["咖啡","60"],["饭","61"],["猪头","46"],["玫瑰","63"],["凋谢","64"],["示爱","116"],["爱心","66"],["心碎","67"],["蛋糕","53"],["闪电","54"],["炸弹","55"],["刀","56"],["祈祷","145"],["足球","57"],["瓢虫","117"],["便便","59"],["月亮","75"],["太阳","74"],["礼物","69"],["拥抱","49"],["赞","76"],["踩","77"],["握手","78"],["胜利","79"],["抱拳","118"],["勾引","119"],["拳头","120"],["差劲","121"],["爱你","122"],["NO","123"],["OK","124"],["爱情","42"],["飞吻","85"],["跳跳","43"],["发抖","41"],["怄火","86"],["转圈","125"],["磕头","126"],["回头","127"],["跳绳","128"],["挥手","129"],["激动","130"],["街舞","131"],["献吻","132"],["左太极","133"],["右太极","134"],["双喜","136"],["灯笼","138"],["K歌","140"],["喝彩","144"],["爆筋","146"],["棒棒糖","147"],["喝奶","148"],["飞机","151"],["钞票","158"],["药","168"],["手枪","169"],["蛋","188"],["红包","192"],["河蟹","184"],["羊驼","185"],["菊花","190"],["幽灵","187"],["大笑","193"],["不开心","194"],["冷漠","197"],["呃","198"],["好棒","199"],["拜托","200"],["点赞","201"],["无聊","202"],["托脸","203"],["吃","204"],["送花","205"],["害怕","206"],["花痴","207"],["小样儿","208"],["飙泪","210"],["我不看","211"],["汗","278"],["打脸","279"],["击掌","280"],["头撞击","242"],["甩头","243"],["扔狗","244"],["糊脸","215"],["偷看","237"],["拍桌","226"],["啵啵","214"],["扯一扯","217"],["喷脸","240"],["拍头","216"],["舔一舔","218"],["干杯","229"],["扇脸","238"],["蹭一蹭","219"],["撩一撩","225"],["哼","231"],["掐一掐","233"],["顶呱呱","221"],["抱抱","222"],["原谅","239"],["佛系","232"],["拽炸天","220"],["颤抖","235"],["生日快乐","241"],["嘲讽","230"],["开枪","224"],["啃头","236"],["恭喜","228"],["惊呆","234"],["暴击","223"],["拍手","227"],["狗头","277"],["滑稽","178"],["亲亲","109"],["裂开","312"]])

function resolveFaceId (token) {
  const key = String(token ?? '').trim()
  if (!key) return null
  if (/^\d+$/.test(key)) return key
  return FACE_BY_NAME.get(key) ?? null
}

const stickerCache = new Map()

function scanStickers (rootDir) {
  if (!rootDir || !fs.existsSync(rootDir)) return []
  const items = []
  const walk = (dir, relDir) => {
    let entries
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    entries.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
    for (const ent of entries) {
      const full = path.join(dir, ent.name)
      const rel = relDir ? `${relDir}/${ent.name}` : ent.name
      if (ent.isDirectory()) {
        walk(full, rel)
      } else if (ent.isFile()) {
        const ext = path.extname(ent.name).toLowerCase()
        if (!IMAGE_EXTS.has(ext)) continue
        const stem = path.basename(ent.name, ext)
        const relStem = rel.slice(0, -ext.length)
        items.push({
          file: full,
          name: stem,
          nameLower: stem.toLowerCase(),
          relStem,
          relStemLower: relStem.toLowerCase(),
          category: relDir || '默认',
          categoryLower: (relDir || '默认').toLowerCase()
        })
      }
    }
  }
  walk(rootDir, '')
  return items
}

function listStickers (rootDir = DEFAULT_STICKER_DIR, { force = false } = {}) {
  const now = Date.now()
  const cached = stickerCache.get(rootDir)
  if (!force && cached && now - cached.at < STICKER_CACHE_MS) return cached.items
  const items = scanStickers(rootDir)
  stickerCache.set(rootDir, { at: now, items })
  return items
}

function getStickerSummary (rootDir = DEFAULT_STICKER_DIR) {
  const items = listStickers(rootDir, { force: true })
  const categories = new Map()
  for (const item of items) {
    categories.set(item.category, (categories.get(item.category) || 0) + 1)
  }
  return { total: items.length, categories, rootDir }
}

function pickOne (list, random = Math.random) {
  if (!list.length) return null
  const idx = Math.min(list.length - 1, Math.floor(random() * list.length))
  return list[idx]
}

function resolveSticker (query, { rootDir = DEFAULT_STICKER_DIR, random = Math.random } = {}) {
  const items = listStickers(rootDir)
  if (!items.length) {
    throw new Error('本地表情包库为空，请先由管理员添加表情包，或改用 [狗头] 等 QQ 表情。')
  }

  const raw = String(query ?? '').trim().replace(/\\/g, '/')
  if (!raw || raw === '随机' || raw.toLowerCase() === 'random') {
    return pickOne(items, random).file
  }

  if (/^[1-9]\d*$/.test(raw)) {
    const index = Number(raw) - 1
    if (index < items.length) return items[index].file
  }

  const lower = raw.toLowerCase()
  const exactRel = items.find(item => item.relStemLower === lower)
  if (exactRel) return exactRel.file

  const exactName = items.filter(item => item.nameLower === lower)
  if (exactName.length) return pickOne(exactName, random).file

  const exactCategory = items.filter(item =>
    item.categoryLower === lower || item.categoryLower.split('/').includes(lower)
  )
  if (exactCategory.length) return pickOne(exactCategory, random).file

  const fuzzy = items.filter(item =>
    item.nameLower.includes(lower) || item.categoryLower.includes(lower)
  )
  if (fuzzy.length) return pickOne(fuzzy, random).file

  throw new Error(`找不到本地表情包「${raw}」，发送 #伪造表情库 查看可用分类与数量`)
}

const BRACKET_TOKEN = /(?:\[([^\[\]\r\n]{1,48})\]|【([^【】\r\n]{1,48})】)/g

function parseBracketToken (rawToken, options = {}) {
  const token = String(rawToken ?? '').trim()
  if (!token) return null

  const imageMatch = /^图(\d+)$/.exec(token)
  if (imageMatch) return { kind: 'imageRef', index: Number(imageMatch[1]) }

  if (token === '聊天记录') return { kind: 'forwardRef' }

  const explicitFace = /^(?:face|小黄脸|qq表情)\s*[:：]\s*(\S+)$/i.exec(token)
  if (explicitFace) {
    const id = resolveFaceId(explicitFace[1])
    if (!id) throw new Error(`未知的 QQ 小黄脸「${explicitFace[1]}」，可填数字 ID 或常见名称如 [狗头] [捂脸]`)
    return { kind: 'face', id }
  }

  if (token === '表情' || token === '表情包' || token === '随机表情') {
    return { kind: 'sticker', file: resolveSticker('随机', options) }
  }

  const stickerMatch = /^(?:表情|表情包|贴纸|sticker)\s*[:：]\s*(.+)$/i.exec(token)
  if (stickerMatch) {
    return { kind: 'sticker', file: resolveSticker(stickerMatch[1], options) }
  }

  const faceId = FACE_BY_NAME.get(token)
  if (faceId) return { kind: 'face', id: faceId }

  return null
}

const dressPage = 'https://zb.vip.qq.com/v2/pages/aioDressPage'
// QQ serves its mobile dress page to the in-app browser.
const mobileQQ = 'Mozilla/5.0 (Linux; Android 13; 2109119BC Build/TKQ1.221114.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/121.0.6167.71 MQQBrowser/6.2 TBS/047925 Mobile Safari/537.36 V1_AND_SQ_9.2.66_13188_YYB_D QQ/9.2.66.33870 NetType/WIFI WebP/0.3.0 AppId/537339358'
const fields = new Map([[2, 'bubbleId'], [4, 'pendantId'], [5, 'fontId']])
const accountCaches = new WeakMap()
const cacheLifetime = 3 * 60_000
const retryDelay = 15_000

async function vipSession (bot) {
  // Prefer a current session. The adapter also keeps a domain-scoped copy on connect.
  let timer
  try {
    const reply = await Promise.race([
      bot.sendApi?.('get_cookies', { domain: 'vip.qq.com' }),
      new Promise(resolve => { timer = setTimeout(resolve, 2000) })
    ])
    const cookie = reply?.data?.cookies ?? reply?.cookies
    if (typeof cookie === 'string' && cookie.trim()) return cookie
  } catch {} finally {
    clearTimeout(timer)
  }
  const cached = await bot.getCookies?.('vip.qq.com')
  return typeof cached === 'string' ? cached.trim() : ''
}

function readAppearance (html, userId) {
  const block = /window\.__INITIAL_ASYNCDATA__\s*=\s*(\{[\s\S]*?\})\s*;?\s*(?=\(function\b|<\/script\s*>)/i.exec(html)
  if (!block) return null
  const data = JSON.parse(block[1])
  if (String(data?.targetUin) !== userId || !Array.isArray(data.rawUsingList)) return null

  const appearance = {}
  for (const item of data.rawUsingList) {
    const field = fields.get(Number(item?.appId))
    if (!field || !/^\d+$/.test(String(item.itemId))) continue
    const id = Number(item.itemId)
    // LLOneBot writes the plain font ID into two bytes.
    if (id <= (field === 'fontId' ? 0xFFFF : 0xFFFFFFFF)) appearance[field] = id
  }
  return Object.freeze(appearance)
}

async function requestAppearance (userId, getSession) {
  try {
    const cookie = await getSession()
    if (!cookie) return null
    const url = new URL(dressPage)
    url.searchParams.set('targetUin', userId)
    const response = await fetch(url, {
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'zh-CN,zh;q=0.9',
        'User-Agent': mobileQQ,
        Cookie: cookie
      },
      redirect: 'error',
      signal: AbortSignal.timeout(5000)
    })
    if (response.ok) return readAppearance(await response.text(), userId)
    await response.body?.cancel()
  } catch {
    // Dress data is optional. An expired session or an unavailable page must not block forwarding.
  }
  return null
}

function cachedAppearance (cache, userId, getSession) {
  const previous = cache.get(userId)
  if (previous && previous.expires > Date.now()) return previous.result
  const entry = { expires: Infinity }
  entry.result = requestAppearance(userId, getSession).then(appearance => {
    entry.expires = Date.now() + (appearance ? cacheLifetime : retryDelay)
    return appearance
  })
  cache.delete(userId)
  if (cache.size >= 256) cache.delete(cache.keys().next().value)
  cache.set(userId, entry)
  return entry.result
}

async function getSenderAppearances (bot, userIds) {
  let cache = accountCaches.get(bot)
  if (!cache) {
    cache = new Map()
    accountCaches.set(bot, cache)
  }
  const ids = new Set(userIds)
  const remaining = ids.values()
  const appearances = new Map()
  let session
  const getSession = () => (session ??= vipSession(bot))
  async function worker () {
    for (const userId of remaining) {
      const appearance = await cachedAppearance(cache, userId, getSession)
      if (appearance) appearances.set(userId, appearance)
    }
  }
  await Promise.all(Array.from({ length: Math.min(ids.size, 4) }, worker))
  return appearances
}

function forwardMessageStyle (appearance, bubbleId = appearance?.bubbleId) {
  const { pendantId = 0, fontId = 0 } = appearance ?? {}
  if (!bubbleId && !pendantId && !fontId) return
  return {
    bubble_id: bubbleId ?? 0,
    pendant_id: pendantId,
    font_id: fontId,
    font_effect_id: 0,
    is_cs_font_effect_enabled: false,
    bubble_diy_text_id: 0
  }
}

const USAGE = [
  '#伪造消息 QQ=123456789 第一条 || 第二条',
  '发送 #伪造信息帮助 查看换人、时间和插图的写法。'
].join('\n')
const HELP = [
  '伪造消息 · 使用帮助',
  '主人和受保护白名单中的 QQ 不可作为发送者。机器人主人可用 #伪造白名单 帮助 管理。',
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
  '回复或引用消息',
  '#伪造消息 QQ=123456789 吃饭了吗 || QQ=987654321 回复=1 吃过了',
  '回复=1 引用当前记录的第一条。要引用群里的原消息，先在 QQ 里回复它，再写 回复=引用。',
  '不支持原生引用框时，自动显示「引用第 1 条 · 昵称：摘要」，写法不变。',
  '长记录超过单卡发包限制时会自动分卡。引用编号仍按整段输入计算。跨卡引用时，后一张卡会补入被引用的原条目。',
  '',
  '带图或引用图片',
  '#伪造消息 QQ=123456789 第一张在这里[图1] || 这里放第二张[图2]',
  '同条附图或回复图片消息，按图片出现顺序编号。指令消息里的图片优先。',
  '',
  'QQ 原生小黄脸与本地表情包库',
  '#伪造消息 QQ=123456789 哈哈[狗头] || [捂脸] || [表情:害羞] || [表情:贴贴] || [随机表情]',
  '支持直接在指令中发送 QQ 小黄脸，或写 [狗头] [捂脸] [face:277]。',
  '本地表情包支持 [随机表情]、[表情:分类/关键词/序号]（如 [表情:开心]、[表情:无语]、[表情:猫猫]），发送 #伪造表情库 查看全部分类。',
  '',
  '嵌套聊天记录',
  '回复一条合并转发卡片，在指令正文中写 [聊天记录]。',
  '#伪造消息 QQ=123456789 看这段记录 || QQ=987654321 [聊天记录]',
  '多层嵌套请从里往外逐层引用。旧卡片里有打不开的记录时，从仍能打开的最内层重新生成。',
  '不支持原生嵌套时显示可读取的记录摘要。',
  '',
  'QQ 装扮和兼容模式',
  '发送 #伪造消息状态 查看当前适配器。普通适配器不需要 LLOneBot，气泡等不支持的样式会忽略。',
  '个性字体仅在兼容扩展自检通过后开启，未安装时使用默认字体。没有合并转发接口时只发一条文字预览。',
  '#伪造消息 QQ=123456789 第一条 || QQ=987654321 第二条',
  '使用 LLOneBot 时按每位发送者查询气泡、头像挂件和个性字体。装扮查询结果缓存 3 分钟。',
  '气泡先查 QQ 资料，再查装扮页。仍缺少编号时取该发送者在本群最近 120 条消息中的最后一次发言。查不到的装扮使用默认样式。',
  '#伪造消息 时间=[20:00] 气泡=57 QQ=123456789 自定义正文 || 气泡=62 第二条',
  '气泡=编号 只覆盖当前这条的气泡，挂件和字体仍自动匹配。写在时间之后、QQ 号或 @ 之前。编号可在气泡分享链接里的 item_id 或 bubbleId 找到。',
  '使用默认字体时，在 #伪造消息 后加 字体=默认。整张卡片仍保留气泡和头像挂件。',
  '#伪造消息 字体=默认 QQ=123456789 第一条 || QQ=987654321 第二条',
  '',
  '使用 || 或 ｜｜ 分隔新消息，正文回车照常保留。群外 QQ 会尝试查询昵称，头像由 QQ 转发服务和客户端显示。'
].join('\n')
const COMMAND = /^\s*[#＃井/]伪造消息/
const FONT_MODE_PREFIX = /^\s*字体\s*[=＝]\s*(默认|个性)(?=\s|$)/
const TIME_FIELD = /^时间\s*[=＝]\s*/
const TIME_PREFIX = /^(?:\[([^\]]*)\]|【([^】]*)】)/
const BUBBLE_PREFIX = /^气泡\s*[=＝]\s*(\S*)/
const QQ_PREFIX = /^QQ\s*[=＝]\s*(\S*)(?=\s|$)/i
const REPLY_PREFIX = /^回复\s*[=＝]\s*(\S*)/
const IMAGE_REFERENCE = /\[图(\d+)\]|【图(\d+)】/
const FORWARD_REFERENCE = /\[聊天记录\]|【聊天记录】/
const MEDIA_REFERENCE = new RegExp(`${IMAGE_REFERENCE.source}|${FORWARD_REFERENCE.source}`, 'g')
const EXTRA_PROTECTED = []
const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000
const WHITELIST_FILE = new URL('../../config/config/ys-forgery.json', import.meta.url)
const WHITELIST_COMMAND = /^#?伪造(?:消息|信息)?白名单\s*(添加|删除|移除|查看|列表|帮助)?\s*([\s\S]*)$/
const WHITELIST_HELP = [
  '伪造消息 · 受保护白名单（仅机器人主人）',
  '#伪造白名单 添加 60101 60102',
  '#伪造白名单 删除 60101',
  '#伪造白名单 查看（完整号码仅私聊显示）',
  '也可以直接 @ 群成员。名单对所有群生效，保护的是发送者身份，不限制谁能用指令。'
].join('\n')
const BUBBLE_HISTORY_COUNT = 120
const FORWARD_PACKET_TOO_LARGE = 'PMHQ send failed: cmd=trpc.group.long_msg_interface.MsgService.SsoSendLongMsg code=-2 build scratch failed pb=<empty>'

function whitelistId (value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const id = String(value).trim().replace(/^0+/, '')
  return /^\d+$/.test(id) && Number.isSafeInteger(Number(id)) ? id : null
}

// Both installation layouts use the host's private config directory. An invalid
// file must never silently remove protection or get overwritten by a command.
function readWhitelist () {
  try {
    const config = JSON.parse(readFileSync(WHITELIST_FILE, 'utf8').replace(/^\uFEFF/, ''))
    if (!Array.isArray(config?.whitelist)) throw new Error()
    const ids = new Set(config.whitelist.map(whitelistId))
    if (ids.has(null)) throw new Error()
    return { config, ids }
  } catch (err) {
    if (err.code === 'ENOENT') return { config: {}, ids: new Set() }
    throw new Error('伪造消息白名单配置异常，已暂停发送。请机器人主人检查 config/config/ys-forgery.json。')
  }
}

function saveWhitelist ({ config, ids }) {
  const temp = new URL('./ys-forgery-' + randomUUID() + '.tmp', WHITELIST_FILE)
  try {
    mkdirSync(new URL('.', WHITELIST_FILE), { recursive: true })
    const json = JSON.stringify({ ...config, whitelist: [...ids] }, null, 2)
    writeFileSync(temp, json + '\n', { flag: 'wx', mode: 0o600 })
    renameSync(temp, WHITELIST_FILE)
  } catch {
    try { unlinkSync(temp) } catch {}
    throw new Error('白名单未保存，请检查云崽配置目录的写入权限。')
  }
}

function manageWhitelist (e) {
  const match = WHITELIST_COMMAND.exec(e.msg?.trim())
  if (!match || match[1] === '帮助') return WHITELIST_HELP
  const [, action, args] = match
  const state = readWhitelist()
  const { ids } = state
  if (!action || action === '查看' || action === '列表') {
    if (args) return WHITELIST_HELP
    const title = '伪造消息受保护白名单：' + ids.size + ' 个 QQ（不含自动保护的主人）'
    if (!e.isPrivate || e.isGroup) return title + '\n请私聊机器人查看完整号码。'
    return [title, ...ids].join('\n')
  }
  const mentions = (e.message ?? []).filter(p => p.type === 'at' && String(p.qq) !== String(e.self_id))
  const values = args.split(/[\s,，、]+/).filter(Boolean).map(v => v.replace(/^QQ[=＝]/i, ''))
  const targets = [...values, ...mentions.map(p => p.qq)].map(whitelistId)
  if (!targets.length || targets.includes(null)) return '请填写有效的 QQ 号或 @ 群成员。名单未修改。\n' + WHITELIST_HELP
  const before = ids.size
  const add = action === '添加'
  for (const id of targets) add ? ids.add(id) : ids.delete(id)
  const changed = Math.abs(ids.size - before)
  if (changed) saveWhitelist(state)
  return '受保护白名单：' + (add ? '新增' : '移除') + changed + ' 个 QQ，当前共 ' + ids.size + ' 个。主人始终受保护。'
}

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
  const fontOption = command[0]?.type === 'text' && FONT_MODE_PREFIX.exec(command[0].text)
  if (fontOption) {
    command[0].text = command[0].text.slice(fontOption[0].length)
    trimFirstText(command)
  }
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

    const content = parts.filter(part =>
      part?.type === 'image' || part?.type === 'face' || part?.type === 'mface' ||
      (part?.type === 'text' && part.text.trim())
    )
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
  return { rows, structured, defaultFont: fontOption?.[1] === '默认' }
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

async function quotedForward (e, quote, native) {
  const parts = messageSegments(quote)
  const id = Array.isArray(parts) && parts.map(readForwardId).find(value => typeof value === 'string' && value.trim())
  if (!id) throw new Error('请在 QQ 中回复要嵌入的合并转发卡片，再发送含 [聊天记录] 的指令')

  const nodes = await readSenderInfo(() => e.group?.getForwardMsg?.(id))
  if (!native) {
    if (!Array.isArray(nodes) || !nodes.length) return { type: 'text', text: '[聊天记录 · 当前适配器无法读取内容]' }
    const lines = nodes.slice(0, 3).map(item => {
      const name = item.sender?.nickname || item.nickname || item.sender_name || '成员'
      return name + '：' + summaryOf(messageSegments(item) ?? item.content)
    })
    return { type: 'text', text: ['[聊天记录 · 共 ' + nodes.length + ' 条]', ...lines, ...(nodes.length > 3 ? ['…'] : [])].join('\n') }
  }
  if (!Array.isArray(nodes) || !nodes.length) throw new Error('无法读取这张聊天记录卡片，请重新转发后再引用')
  return { type: 'forward', data: { id } }
}

function makeImageSegment (source) {
  return typeof globalThis.segment?.image === 'function'
    ? globalThis.segment.image(source)
    : { type: 'image', data: { file: source } }
}

function makeFaceSegment (id) {
  return { type: 'face', data: { id: String(id) } }
}

function messageContents (content, structured, sources, forward, stickerOptions) {
  const messages = []
  let text = ''
  let hasRichToken = false
  const flushText = () => {
    if (text && (structured || hasRichToken || text.trim())) {
      messages.push({ type: 'text', text: structured || hasRichToken ? text : text.trim() })
    }
    text = ''
  }
  for (const part of content) {
    if (part.type === 'text') {
      let cursor = 0
      for (const marker of part.text.matchAll(BRACKET_TOKEN)) {
        const parsed = parseBracketToken(marker[1] ?? marker[2], stickerOptions)
        if (!parsed) continue
        if (parsed.kind === 'imageRef') {
          if (!sources) continue
          text += part.text.slice(cursor, marker.index)
          hasRichToken = true
          flushText()
          const source = sources?.[parsed.index - 1]
          if (!source) throw new Error(`找不到 ${marker[0]}，请核对附图或引用消息里的图片顺序`)
          messages.push(makeImageSegment(source))
          cursor = marker.index + marker[0].length
        } else if (parsed.kind === 'forwardRef') {
          if (!forward) continue
          text += part.text.slice(cursor, marker.index)
          hasRichToken = true
          flushText()
          messages.push(forward)
          cursor = marker.index + marker[0].length
        } else if (parsed.kind === 'face') {
          text += part.text.slice(cursor, marker.index)
          hasRichToken = true
          flushText()
          messages.push(makeFaceSegment(parsed.id))
          cursor = marker.index + marker[0].length
        } else if (parsed.kind === 'sticker') {
          text += part.text.slice(cursor, marker.index)
          hasRichToken = true
          flushText()
          messages.push(makeImageSegment(parsed.file))
          cursor = marker.index + marker[0].length
        }
      }
      text += part.text.slice(cursor)
    } else if (part.type === 'face') {
      const id = part.data?.id ?? part.id
      if (id != null) {
        hasRichToken = true
        flushText()
        messages.push(makeFaceSegment(id))
      }
    } else if (part.type === 'mface') {
      hasRichToken = true
      flushText()
      const data = part.data ? { ...part.data } : { ...part, type: undefined }
      messages.push({ type: 'mface', data })
    } else if (part.type === 'image' && !sources) {
      hasRichToken = true
      flushText()
      const source = imageSource(part)
      if (source) messages.push(makeImageSegment(source))
    }
  }
  flushText()
  if (messages.at(-1)?.type === 'text') {
    messages.at(-1).text = messages.at(-1).text.trimEnd()
    if (!messages.at(-1).text) messages.pop()
  }
  if (!structured && !hasRichToken) return messages.map(item => item.type === 'text' ? item.text : item)
  if (messages.length === 1 && messages[0].type === 'text') return [messages[0].text]
  return messages.length ? [messages] : []
}

function segmentText (part) {
  if (typeof part === 'string') return part
  if (part?.type === 'text') return String(part.data?.text ?? part.text ?? '')
  if (part?.type === 'reply') return ''
  return { image: '[图片]', face: '[表情]', mface: '[表情包]', forward: '[聊天记录]' }[part?.type] || '[消息]'
}

function summaryOf (message) {
  const value = [message].flat(2).map(segmentText).join('').replace(/\s+/g, ' ').trim()
  const chars = Array.from(value || '[消息]')
  return chars.slice(0, 42).join('') + (chars.length > 42 ? '…' : '')
}

async function capabilities (e) {
  const { bot } = e
  const adapter = bot?.adapter?.name ?? bot?.version?.name
  const name = bot?.version?.app_name || adapter || '通用适配器'
  const ll = /^LLOneBot$/i.test(name) && typeof bot?.adapter?.makeForwardMsg === 'function' &&
    typeof bot?.sendApi === 'function'
  // Some TRSS adapters implement node by sending each item separately. Avoid flooding the group.
  const direct = ll || (typeof e.group?.makeForwardMsg !== 'function' && adapter === 'OneBotv11' &&
    typeof bot?.adapter?.makeForwardMsg === 'function' && typeof bot?.sendApi === 'function')
  const grouped = direct || (typeof e.group?.makeForwardMsg === 'function' &&
    !['OPQBot', 'ComWeChat', '标准输入', '早柚核心', 'Satori'].includes(adapter))
  const status = ll && await readSenderInfo(() => bot.sendApi('ys_forgery_status'))
  const enhanced = status?.protocol === 1 && status.ready === true && status.font === true && status.indexed_reply === true
  const indexed = enhanced || (ll && bot.version?.forward_reply_index === true)
  return { name, ll, direct, grouped, enhanced, indexed }
}

function replySegment (row, prepared, profiles, mode, quote, originalId) {
  const target = row.replyTo
  if (!target) return
  if (target === '引用') {
    if (mode.ll && /^-?[1-9]\d*$/.test(originalId)) return { type: 'reply', data: { id: originalId } }
    const sender = quote.sender?.card || quote.sender?.nickname || quote.sender_name || '原消息'
    return { type: 'text', text: '「引用 · ' + sender + '：' + summaryOf(messageSegments(quote)) + '」\n' }
  }
  if (mode.indexed) return { type: 'reply', data: { id: '0', forward_index: target } }
  const source = prepared[target - 1]
  const name = profiles.get(source.sender.userId).nickname
  return { type: 'text', text: '「引用第 ' + target + ' 条 · ' + name + '：' + summaryOf(source.messages) + '」\n' }
}

// Generic Yunzai adapters (including Milky) read fields directly, not OneBot's nested data.
function portableMessage (message) {
  if (!Array.isArray(message)) return message
  return message.map(part => {
    if (part?.type === 'face') return { type: 'face', id: Number(part.data?.id ?? part.id) }
    if (part?.type === 'image' && part.data) return { ...part.data, type: 'image' }
    if (part?.type === 'mface') return { type: 'text', text: '[表情包]' }
    return part
  })
}

function textPreview (nodes) {
  const lines = ['【模拟聊天记录 · 文字预览】']
  for (const node of nodes) {
    const time = new Date(node.time * 1000 + BEIJING_OFFSET_MS).toISOString().slice(5, 16).replace('T', ' ')
    lines.push(time + ' ' + node.nickname + '：' + [node.message].flat().map(segmentText).join(''))
  }
  const chars = Array.from(lines.join('\n'))
  return chars.slice(0, 1600).join('') + (chars.length > 1600 ? '\n…预览已截断' : '')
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

async function getSenderBubbles (e, rows, appearances) {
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

  for (const userId of missing) {
    const bubbleId = appearances.get(userId)?.bubbleId
    if (bubbleId === undefined) continue
    bubbles.set(userId, bubbleId)
    missing.delete(userId)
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

async function sendOneBotForward (e, nodes, enhanced) {
  const bot = e.bot
  const messages = await bot.adapter.makeForwardMsg(nodes)
  for (const [index, node] of nodes.entries()) {
    if (node.messageStyle) messages[index].data.message_style = node.messageStyle
  }
  return bot.sendApi(enhanced ? 'ys_forgery_forward' : 'send_group_forward_msg', { group_id: e.group_id, messages })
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
        { reg: /^#?伪造(?:信息|消息)状态\s*$/, fnc: 'forgeStatus' },
        { reg: /^#?伪造(?:消息|信息)?表情(?:库|列表)\s*$/, fnc: 'stickerList' },
        { reg: WHITELIST_COMMAND, fnc: 'forgeWhitelist', permission: 'master' },
        { reg: '^#伪造消息', fnc: 'forge' }
      ]
    })
  }

  async forgeHelp (e) {
    await e.reply(HELP)
    return true
  }

  async forgeWhitelist (e) {
    let reply = '仅机器人主人可以管理伪造消息白名单。'
    if (e.isMaster === true) {
      try { reply = manageWhitelist(e) } catch (err) { reply = err.message }
    }
    await e.reply(reply)
    return true
  }

  async forgeStatus (e) {
    if (!e.isGroup) return e.reply('请在要使用的群里查看伪造消息状态')
    const mode = await capabilities(e)
    await e.reply([
      '伪造消息 · ' + mode.name,
      '发送：' + (mode.grouped ? '合并转发' : '单条文字预览'),
      '编号回复：' + (mode.indexed ? '原生引用框' : '文字摘要'),
      '个性字体：' + (mode.enhanced ? '兼容扩展自检通过' : '使用默认字体'),
      '气泡和头像挂件：' + (mode.ll ? '按可用装扮信息匹配' : '适配器默认样式'),
      '用法：#伪造消息帮助'
    ].join('\n'))
    return true
  }

  async stickerList (e) {
    const { total, categories } = getStickerSummary()
    const lines = [
      `伪造消息 · 本地表情包库（共 ${total} 张）`,
      ...Array.from(categories.entries()).map(([name, count]) => `- ${name}：${count} 张`),
      '',
      '用法示例：',
      '[随机表情] / [表情:开心] / [表情:害羞] / [表情:贴贴] / [表情:无语] / [表情:猫猫]',
      'QQ 小黄脸：[狗头] [捂脸] [偷笑] [face:277]',
      '本地表情包库可选，未安装时也可用 QQ 小黄脸或直接附图。'
    ]
    await e.reply(lines.join('\n'))
    return true
  }

  async forge (e) {
    if (!e.isGroup) {
      await e.reply('该功能仅限群聊使用')
      return true
    }

    let prepared, mode, quote, originalId
    let defaultFont
    let usesForward = false
    try {
      const scoped = Array.isArray(cfg.master) ? cfg.master : cfg.master?.[e.self_id ?? e.bot?.uin]
      const admins = [EXTRA_PROTECTED, scoped ?? [], cfg.masterQQ ?? []]
      const protectedSenders = new Set(admins.flat().map(id => String(id).trim().replace(/^0+/, '')))
      const parsed = parseMessages(Array.isArray(e.message) ? e.message : [], protectedSenders)
      const { rows, structured } = parsed
      const { ids } = readWhitelist()
      if (rows.some(row => ids.has(row.sender.userId))) {
        throw new Error('发送者在受保护白名单中，整段消息未发送。')
      }
      mode = await capabilities(e)
      defaultFont = parsed.defaultFont || !mode.enhanced
      const usesImageNumbers = rows.some(row =>
        row.content.some(part => part.type === 'text' && IMAGE_REFERENCE.test(part.text)),
      )
      usesForward = rows.some(row =>
        row.content.some(part => part.type === 'text' && FORWARD_REFERENCE.test(part.text)),
      )
      const directImages = usesImageNumbers ? imageSources(e) : []
      const replyToOriginal = rows.some(row => row.replyTo === '引用')
      quote = usesForward || replyToOriginal || (usesImageNumbers && !directImages.length) ? await quotedMessage(e) : null
      originalId = String(quote?.message_id ?? e.reply_id ?? '')
      if (replyToOriginal && !quote) {
        throw new Error('请在 QQ 中回复要引用的原消息，再发送含 回复=引用 的指令')
      }
      const sources = usesImageNumbers ? (directImages.length ? directImages : imageSources(quote)) : null
      const forward = usesForward ? await quotedForward(e, quote, mode.ll) : null
      prepared = rows.map(({ sender, time, bubbleId, replyTo, content }) => ({
        sender,
        time,
        bubbleId,
        replyTo,
        messages: messageContents(content, structured || usesImageNumbers || usesForward, sources, forward)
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
      const appearances = mode.ll
        ? await getSenderAppearances(e.bot, prepared.map(row => row.sender.userId))
        : new Map()
      const inferredBubbles = mode.ll ? await getSenderBubbles(e, prepared, appearances) : new Map()
      for (const row of prepared) {
        const { sender, time, bubbleId, messages } = row
        if (!profiles.has(sender.userId)) profiles.set(sender.userId, await getSenderProfile(e, sender))
        const appearance = appearances.get(sender.userId)
        const style = mode.ll && forwardMessageStyle(
          defaultFont && appearance?.fontId ? { ...appearance, fontId: 0 } : appearance,
          bubbleId ?? inferredBubbles.get(sender.userId),
        )
        const reply = replySegment(row, prepared, profiles, mode, quote, originalId)
        for (const body of messages) {
          let message = reply ? [reply, ...[body].flat()] : body
          if (!mode.direct) message = portableMessage(message)
          const node = { message, time, user_id: sender.userId, ...profiles.get(sender.userId) }
          if (style) node.messageStyle = style
          nodes.push(node)
        }
      }

      if (mode.direct) {
        const sendRange = async (start, end) => {
          const complete = start === 0 && end === nodes.length
          const chunk = complete ? nodes : forwardChunk(nodes, start, end)
          try {
            assertForwardSent(await sendOneBotForward(e, chunk, mode.enhanced))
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
      } else if (mode.grouped) {
        assertForwardSent(await e.reply(await e.group.makeForwardMsg(nodes)))
      } else {
        assertForwardSent(await e.reply(textPreview(nodes)))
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
