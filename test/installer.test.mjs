import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import test from 'node:test'

test('隔离安装：多实例拒绝猜测、扫描启用、重复安装、保护现有文件、停用', async t => {
  const temp = resolve(tmpdir())
  const root = await mkdtemp(join(temp, 'ys-extension-'))
  const data = join(root, 'data')
  const plugins = join(data, 'plugins')
  const name = 'luckylillia-plugin-ys-forgery'
  const path = '/i/test/api/plugins'
  const writes = []
  const entries = ['plugin-onebot11', 'plugin-nt-protocol'].map(pkg => ({
    name: '@luckylillia-dev/' + pkg, state: 'active'
  }))
  const server = createServer((req, res) => {
    if (req.method === 'POST') writes.push(req.url)
    if (req.url === path + '/scan') entries.push({ name, id: 'mock', disabled: true })
    if (req.url === path + '/mock/enable') Object.assign(entries.at(-1), { disabled: false, state: 'active' })
    if (req.url === path + '/mock/disable') Object.assign(entries.at(-1), { disabled: true, state: 'disposed' })
    const result = req.url === '/api/manager/instances'
      ? { instances: [{ name: 'other', pid: 10 }, { name: 'test', pid: 11 }] }
      : req.url === path + '/directories' ? { roots: [plugins] } : entries
    res.end(JSON.stringify({ success: true, data: result }))
  })
  t.after(async () => {
    server.close()
    if (dirname(root) === temp && basename(root).startsWith('ys-extension-')) await rm(root, { recursive: true, force: true })
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  await mkdir(plugins, { recursive: true })
  await writeFile(join(root, 'llbot-manager.js'), '')
  await writeFile(join(data, 'manager.json'), JSON.stringify({ gateway: { port: server.address().port } }))
  await writeFile(join(data, 'webui_token.txt'), 'local-test-only')
  const script = fileURLToPath(new URL('../llonebot/enable.mjs', import.meta.url))
  const run = (...args) => promisify(execFile)(process.execPath, [script, root, ...args], { encoding: 'utf8' })
  await assert.rejects(run(), /多个实例/)
  assert.equal(writes.length, 0)
  await run('test')
  await run('test')
  assert.deepEqual(writes, [path + '/scan', path + '/mock/enable'])
  const entry = join(plugins, name, 'index.mjs')
  assert.deepEqual(await readFile(entry), await readFile(new URL('../llonebot/bridge/index.mjs', import.meta.url)))
  await writeFile(entry, 'preserve me')
  await assert.rejects(run('test'), /未覆盖/)
  assert.equal(await readFile(entry, 'utf8'), 'preserve me')
  await run('test', '--disable')
  assert.equal(writes.at(-1), path + '/mock/disable')
})
