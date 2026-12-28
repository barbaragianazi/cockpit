'use strict'

const assert = require('node:assert/strict')
const Module = require('node:module')
const { test } = require('node:test')

const cockpit = require('../lib/cockpit')

const ID = 'cockpit@barbaragianazi-mods'

/** Abre a extensão com um VS Code e um Claude Code de mentira; `answers` são os botões clicados. */
const open = async ({ version, saved = {}, answers = [], fails = false, isMissing = false }) => {
  const state = { ...saved }
  const shown = []
  const ran = []
  const commands = {}
  let installed = version

  const show = async (message, ...rest) => {
    shown.push(message)
    const buttons = rest.filter(item => typeof item === 'string')

    return buttons.find(button => answers.includes(button))
  }

  const vscode = {
    ProgressLocation: { Notification: 15 },
    extensions: { getExtension: () => undefined },
    window: {
      showInformationMessage: show,
      showWarningMessage: show,
      showErrorMessage: show,
      withProgress: (_, work) => work(),
    },
    commands: {
      registerCommand: (id, work) => {
        commands[id.split('.')[1]] = work
        return { dispose() {} }
      },
      executeCommand: async id => void ran.push(id),
    },
  }

  const answer = (value, ok = true) => ({ ok, isMissing: false, stdout: JSON.stringify(value), stderr: '' })

  cockpit.runIn = () => async args => {
    const verb = args[1]
    if (isMissing) return { ok: false, isMissing: true, stdout: '', stderr: '' }
    if (verb === 'list') return answer(installed ? [{ id: ID, scope: 'user', version: installed }] : [])
    ran.push(verb)
    if (fails) return answer({ message: 'sem rede' }, false)
    if (verb === 'install') installed = '9.9.9'
    if (verb === 'uninstall') installed = undefined
    if (verb === 'update') installed = '9.9.9'
    return answer({ updateOutcome: 'updated', newVersion: '9.9.9' })
  }

  const load = Module._load
  Module._load = (id, ...rest) => (id === 'vscode' ? vscode : load(id, ...rest))
  delete require.cache[require.resolve('../extension')]

  try {
    require('../extension').activate({
      subscriptions: [],
      extension: { packageJSON: { version: '9.9.9' } },
      globalState: {
        get: key => state[key],
        update: async (key, value) => void (state[key] = value),
      },
    })
  } finally {
    Module._load = load
  }

  const settle = () => new Promise(resolve => setTimeout(resolve, 20))
  await settle()

  return { state, shown, ran, commands, settle }
}

test('nada é instalado sem um clique em Instalar', async () => {
  const seen = await open({})

  assert.match(seen.shown[0], /Instalar o Cockpit/)
  assert.deepEqual(seen.ran, [])
})

test('com o clique, instala e passa a acompanhar as versões', async () => {
  const seen = await open({ answers: ['Instalar'] })

  assert.deepEqual(seen.ran, ['install'])
  assert.equal(seen.state.managed, true)
  assert.match(seen.shown.at(-1), /Cockpit instalado/)
})

test('"Não perguntar mais" vale para as próximas aberturas', async () => {
  const first = await open({ answers: ['Não perguntar mais'] })
  const second = await open({ saved: first.state })

  assert.deepEqual(second.shown, [])
})

test('uma versão antiga: atualiza sozinha só para quem instalou por aqui', async () => {
  const managed = await open({ version: '0.1.0', saved: { managed: true } })
  const other = await open({ version: '0.1.0' })

  assert.ok(managed.ran.includes('update'))
  assert.match(managed.shown.at(-1), /atualizado para a 9\.9\.9/)
  assert.deepEqual(other.ran, [])
  assert.match(other.shown[0], /versão nova/)
})

test('sem rede, a atualização sozinha fica quieta e o comando avisa', async () => {
  const seen = await open({ version: '0.1.0', saved: { managed: true }, fails: true })

  assert.deepEqual(seen.shown, [])
  await seen.commands.update()
  assert.match(seen.shown.at(-1), /Não consegui atualizar o Cockpit\. sem rede/)
})

test('remover só com confirmação, e depois não oferece instalar de novo', async () => {
  const kept = await open({ version: '9.9.9' })
  await kept.commands.remove()
  assert.deepEqual(kept.ran, [])

  const gone = await open({ version: '9.9.9', saved: { managed: true }, answers: ['Remover'] })
  await gone.commands.remove()
  assert.deepEqual(gone.ran, ['uninstall'])
  assert.equal(gone.state.quiet, true)
  assert.equal(gone.state.managed, undefined)
})

test('sem o Claude Code, avisa uma vez só', async () => {
  const first = await open({ isMissing: true })
  const second = await open({ isMissing: true, saved: first.state })

  assert.match(first.shown[0], /não foi encontrado/)
  assert.deepEqual(second.shown, [])
})
