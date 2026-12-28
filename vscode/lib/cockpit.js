'use strict'

const { execFile } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const PLUGIN = 'cockpit@barbaragianazi-mods'
const MARKETPLACE = 'barbaragianazi-mods'
const REPOSITORY = 'barbaragianazi/gnz-cockpit'

/** O executável que vem na extensão do Claude Code; sem ele, o `claude` do PATH. */
const commandIn = (extensionPath, exists = fs.existsSync) => {
  if (extensionPath) {
    const base = path.join(extensionPath, 'resources', 'native-binary', 'claude')

    for (const file of [`${base}.exe`, base]) if (exists(file)) return file
  }

  return 'claude'
}

/** Roda a CLI sem shell e fora de qualquer projeto, para valer só o escopo de usuário. */
const runIn = command => args =>
  new Promise(resolve => {
    const child = execFile(
      command,
      args,
      { cwd: os.homedir(), timeout: 180_000, windowsHide: true, maxBuffer: 16 * 1024 * 1024 },
      (error, stdout, stderr) =>
        resolve({ ok: !error, isMissing: error?.code === 'ENOENT', stdout, stderr }),
    )
    child.stdin?.end()
  })

/** A linha de resultado do `--json`; o que não se entende vira `null`. */
const resultOf = stdout => {
  for (const line of String(stdout).trim().split(/\r?\n/).reverse()) {
    try {
      const value = JSON.parse(line)
      if (value && typeof value === 'object' && !Array.isArray(value)) return value
    } catch {
      // Não é a linha de resultado.
    }
  }

  return null
}

const failure = run =>
  run.isMissing
    ? { status: 'missing' }
    : { status: 'failed', reason: resultOf(run.stdout)?.message ?? (run.stderr.trim() || undefined) }

/** O Cockpit instalado para o usuário: `installed` com a versão, `absent`, `missing` ou `failed`. */
const inspect = async run => {
  const listed = await run(['plugin', 'list', '--json'])

  if (!listed.ok) return failure(listed)

  try {
    const found = JSON.parse(listed.stdout).find(
      plugin => plugin.id === PLUGIN && plugin.scope === 'user',
    )

    return found ? { status: 'installed', version: found.version } : { status: 'absent' }
  } catch {
    return { status: 'failed' }
  }
}

const install = async run => {
  const ran = await run([
    'plugin', 'install', 'cockpit', '--marketplace', REPOSITORY, '--scope', 'user', '--json',
  ])

  if (ran.ok) return { status: 'done' }
  if (resultOf(ran.stdout)?.failureCode !== 'declared') return failure(ran)

  // O catálogo já foi adicionado pelo endereço antigo do repositório, que o GitHub redireciona:
  // a CLI recusa um segundo endereço, então a instalação sai pelo catálogo que ela já conhece.
  const refreshed = await run(['plugin', 'marketplace', 'update', MARKETPLACE])

  if (!refreshed.ok) return failure(refreshed)

  const again = await run(['plugin', 'install', PLUGIN, '--scope', 'user', '--json'])

  return again.ok ? { status: 'done' } : failure(again)
}

const update = async run => {
  // Sem renovar o catálogo, a CLI compararia com a versão que já conhecia.
  const refreshed = await run(['plugin', 'marketplace', 'update', MARKETPLACE])

  if (!refreshed.ok) return failure(refreshed)

  const ran = await run(['plugin', 'update', PLUGIN, '--scope', 'user', '--json'])

  if (!ran.ok) return failure(ran)

  const result = resultOf(ran.stdout)

  return { status: result?.updateOutcome === 'up_to_date' ? 'current' : 'done', version: result?.newVersion }
}

const remove = async run => {
  const ran = await run(['plugin', 'uninstall', PLUGIN, '--scope', 'user', '--json'])

  return ran.ok ? { status: 'done' } : failure(ran)
}

/** Se a versão `a` é anterior a `b`. Versão que não se entende nunca é "anterior". */
const isOlder = (a, b) => {
  const parse = text => /^(\d+)\.(\d+)\.(\d+)/.exec(text ?? '')?.slice(1).map(Number)
  const [left, right] = [parse(a), parse(b)]

  if (!left || !right) return false

  const at = left.findIndex((part, i) => part !== right[i])

  return at !== -1 && left[at] < right[at]
}

module.exports = { commandIn, inspect, install, isOlder, remove, resultOf, runIn, update }
