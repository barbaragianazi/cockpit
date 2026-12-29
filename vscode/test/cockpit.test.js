'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')

const cockpit = require('../lib/cockpit')

const ID = 'cockpit@barbaragianazi-mods'
const ok = stdout => ({ ok: true, isMissing: false, stdout, stderr: '' })
const list = plugins => async () => ok(JSON.stringify(plugins))

test('a versão é a mesma no Cockpit, na extensão, no painel e nas novidades', () => {
  const read = file => fs.readFileSync(path.join(__dirname, '..', '..', file), 'utf8')
  const { version } = JSON.parse(read('vscode/package.json'))

  assert.equal(JSON.parse(read('.claude-plugin/plugin.json')).version, version)
  assert.equal(/VERSION = '([^']+)'/.exec(read('hooks/version.ts'))?.[1], version)
  assert.equal(/^## (\S+)/m.exec(read('vscode/CHANGELOG.md'))?.[1], version)
})

test('commandIn: usa o executável da extensão e, sem ele, o do PATH', () => {
  const file = path.join('ext', 'resources', 'native-binary', 'claude')

  assert.equal(cockpit.commandIn('ext', found => found === `${file}.exe`), `${file}.exe`)
  assert.equal(cockpit.commandIn('ext', found => found === file), file)
  assert.equal(cockpit.commandIn('ext', () => false), 'claude')
  assert.equal(cockpit.commandIn(undefined), 'claude')
})

test('inspect: só conta a instalação do usuário', async () => {
  assert.deepEqual(await cockpit.inspect(list([{ id: ID, scope: 'user', version: '0.4.0' }])), {
    status: 'installed',
    version: '0.4.0',
  })
  assert.deepEqual(await cockpit.inspect(list([{ id: ID, scope: 'project' }])), { status: 'absent' })
  assert.deepEqual(await cockpit.inspect(list([])), { status: 'absent' })
  assert.equal((await cockpit.inspect(async () => ok('oi'))).status, 'failed')
})

test('sem o Claude Code, diz que falta, em vez de falhar', async () => {
  const run = cockpit.runIn('claude-que-nao-existe')

  for (const action of ['inspect', 'install', 'update', 'remove']) {
    assert.equal((await cockpit[action](run)).status, 'missing')
  }
})

test('update: renova o catálogo antes e separa "atualizou" de "já estava atual"', async () => {
  const calls = []
  const run = outcome => async args => {
    calls.push(args.slice(0, 3).join(' '))
    return ok(JSON.stringify({ outcome: 'ok', updateOutcome: outcome, newVersion: '0.5.0' }))
  }

  assert.equal((await cockpit.update(run('updated'))).status, 'done')
  assert.equal((await cockpit.update(run('up_to_date'))).status, 'current')
  assert.deepEqual(calls.slice(0, 2), ['plugin marketplace update', `plugin update ${ID}`])
})

test('a falha traz o motivo que o Claude Code deu', async () => {
  const run = async () => ({ ok: false, isMissing: false, stdout: '{"message":"sem rede"}', stderr: '' })

  assert.deepEqual(await cockpit.install(run), { status: 'failed', reason: 'sem rede' })
})

test('install: com o catálogo no endereço antigo, instala pelo que já existe', async () => {
  const calls = []
  const run = async args => {
    calls.push(args.slice(0, 3).join(' '))
    return args.includes('--marketplace')
      ? { ok: false, isMissing: false, stdout: '{"failureCode":"declared","message":"x"}', stderr: '' }
      : ok('{"outcome":"ok"}')
  }

  assert.deepEqual(await cockpit.install(run), { status: 'done' })
  assert.deepEqual(calls, [
    'plugin install cockpit',
    'plugin marketplace update',
    `plugin install ${ID}`,
  ])
})

test('isOlder: compara números, não texto', () => {
  assert.equal(cockpit.isOlder('0.9.0', '0.10.0'), true)
  assert.equal(cockpit.isOlder('0.4.0', '0.4.0'), false)
  assert.equal(cockpit.isOlder('1.0.0', '0.9.9'), false)
  assert.equal(cockpit.isOlder('unknown', '0.4.0'), false)
})

test('a extensão e o plugin têm a mesma versão', () => {
  assert.equal(
    require('../package.json').version,
    require('../../.claude-plugin/plugin.json').version,
  )
})
