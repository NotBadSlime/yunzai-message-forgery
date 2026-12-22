import { Msg } from '@luckylillia-dev/plugin-nt-protocol/api'
import { transformOutgoingSegments } from '@luckylillia-dev/plugin-onebot11/api'
import { createBridge } from './forward.mjs'

export const name = 'luckylillia-plugin-ys-forgery'
export const inject = ['onebot', 'app', 'store', 'qqProtocol', 'ntMsgApi', 'ntGroupApi',
  'ntUserApi', 'ntFileApi', 'ntFriendApi', 'ntWebApi']

export async function apply (ctx) {
  const bridge = createBridge({ Msg, transformOutgoingSegments, sendPrototype: Object.getPrototypeOf(ctx.ntMsgApi) })
  let status = { protocol: 1, ready: false }
  try {
    status = await bridge.check()
  } catch (error) {
    ctx.logger.warn('伪造消息兼容自检失败，切换基础模式：' + error.message)
  }
  if (status.ready) ctx.onebot.registerAction('ys_forgery_forward', payload => bridge.send(ctx, payload))
  ctx.onebot.registerAction('ys_forgery_status', () => status)
}
