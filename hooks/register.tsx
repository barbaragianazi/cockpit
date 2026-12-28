import { atom, read, update } from 'claude-code'
import type {
  EngineInterface,
  Register,
  RenderChildren,
  SessionContextUsage,
  Timer,
} from 'claude-code'

import {
  CHECK_MS,
  LOADING,
  classifyError,
  extensionFolder,
  iconFor,
  isIndividualOrg,
  kindOf,
  labelFor,
  maskEmail,
  maskEmailsIn,
  parseAuthStatus,
  planLabel,
  viewOf,
} from './account'
import { contextOf } from './context'
import { colorFor, formatDuration, solid } from './format'
import type { AccountState } from '../types'

const tick = atom({ plugin: 'cockpit', key: 'tick' } as const, 0)
const account = atom({ plugin: 'cockpit', key: 'account' } as const, LOADING, {
  shape: 'account-1',
})
const revealEmail = atom({ plugin: 'cockpit', key: 'revealEmail' } as const, false)

const PANE = 'conta'

const REFRESH_MS = 30_000
const ONE_LINE_MIN_COLUMNS = 90
const TWO_LINES_MIN_COLUMNS = 56
/** Colunas que o nome da conta ocupa à direita, para o layout dos indicadores se ajustar. */
const ACCOUNT_COLUMNS = 18

/**
 * Cada tentativa é um jeito de chamar a CLI. No Windows, o `claude` instalado
 * pelo npm é um atalho `.cmd`, que só roda por dentro do `cmd`.
 */
const COMMANDS: readonly (readonly string[])[] = [
  ['claude', 'auth', 'status'],
  ['cmd', '/c', 'claude', 'auth', 'status'],
]

let generation = 0
let isReading = false

/** O executável que vem na extensão do VS Code, para quem não tem `claude` no PATH. */
async function bundledCommand($: EngineInterface): Promise<readonly string[] | null> {
  try {
    const home = (await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME'))
    const { base } = await $.session.version()

    if (!home || !base) return null

    const extensions = `${home}/.vscode/extensions`
    const folder = extensionFolder((await $.fs.list(extensions)).map(entry => entry.name), base)

    if (!folder) return null

    const binary = `${extensions}/${folder}/resources/native-binary/claude`

    for (const path of [`${binary}.exe`, binary]) {
      if (await $.fs.exists(path)) return [path, 'auth', 'status']
    }
  } catch {
    // Sem acesso à pasta, ficam só os caminhos comuns.
  }

  return null
}

async function readAccount($: EngineInterface, now: number): Promise<AccountState> {
  const failures: string[] = []

  for (const command of [...COMMANDS, null]) {
    // `null` é a última tentativa: só procura a extensão se os caminhos comuns falharem.
    const argv = command ?? (await bundledCommand($))

    if (!argv) continue

    try {
      const run = await $.process.run(argv, { cwd: $.plugin.root, timeoutMs: 15_000 })
      const parsed = parseAuthStatus(run.stdout, now)

      if (parsed) return parsed

      failures.push(run.stderr || run.stdout)
    } catch (error) {
      failures.push(String(error))
    }
  }

  return { status: 'error', reason: classifyError(failures.join('\n')), checkedAt: now }
}

/**
 * Relê a conta. Com `isReset`, antes limpa a leitura anterior: depois de um
 * login ou logout a conta velha nunca fica na tela como se fosse a atual.
 */
async function refreshAccount($: EngineInterface, isReset = false) {
  if (isReading && !isReset) return

  generation += 1
  const mine = generation
  isReading = true

  try {
    if (isReset) await update($, account, () => LOADING)

    const next = await readAccount($, await $.clock.now())

    if (mine === generation) await update($, account, () => next)
  } finally {
    if (mine === generation) isReading = false
  }
}

async function maybeRefresh($: EngineInterface) {
  const now = await $.clock.now()
  const current = await read($, account)

  if (now - current.checkedAt >= CHECK_MS) await refreshAccount($)
}

async function afterAuthCommand($: EngineInterface) {
  await refreshAccount($, true)
  $.clock.after(20_000, () => {
    void refreshAccount($)
  })
}

/**
 * O contexto com o detalhe da janela de compactação. `summary` é uma estimativa
 * local, sem chamadas pagas; se falhar, fica o dado simples que já temos.
 */
async function detailedContext(
  $: EngineInterface,
  basic: SessionContextUsage,
): Promise<SessionContextUsage> {
  if (basic.percent === undefined) return basic

  try {
    return (await $.session.usage({ breakdown: 'summary' })).context
  } catch {
    return basic
  }
}

async function openAccountPane($: EngineInterface) {
  await update($, revealEmail, () => false)
  await $.ui.open({ id: PANE, title: 'Conta' })
  void refreshAccount($, true)
}

const ERRORS = {
  missing:
    'Não consegui ler a conta. Abra o Claude em uma pasta de projeto, não em pastas do sistema, e atualize.',
  failed: 'A leitura da conta falhou. Tente atualizar.',
} as const

export const register: Register = on => {
  let timer: Timer | null = null
  let hasAnswered = false

  on('session.start', async ($, e, next) => {
    timer?.cancel()
    timer = $.clock.every(REFRESH_MS, () => {
      void update($, tick, n => n + 1)
      void maybeRefresh($)
    })
    const started = await next(e)
    void refreshAccount($)

    return started
  })

  on('session.end', ($, e, next) => {
    timer?.cancel()
    timer = null

    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    await update($, tick, n => n + 1)

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    hasAnswered = true
    await update($, tick, n => n + 1)
    void maybeRefresh($)

    return next(e)
  })

  // Só observam: o login e o logout seguem pelo fluxo nativo, e uma falha daqui nunca os atrapalha.
  on('command.run', { command: 'login' }, async ($, e, next) => {
    const ran = await next(e)
    afterAuthCommand($).catch(() => {})

    return ran
  })

  on('command.run', { command: 'logout' }, async ($, e, next) => {
    const ran = await next(e)
    afterAuthCommand($).catch(() => {})

    return ran
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    await read($, tick)

    if (e.props.hasSurvey) {
      return next(e)
    }

    const usage = await $.session.usage()
    const used = contextOf(await detailedContext($, usage.context))
    const now = await $.clock.now()
    const found = await read($, account)
    const { Box, Button, Text } = $.ui.resolve(e)

    const waiting = (key: string, icon: string, label: string) => (
      <Text key={key}>
        <Text>{solid(`${icon} `)}</Text>
        <Text weight="bold" bold>{solid(label)}</Text>
        <Text dimColor>{solid(' aguardando')}</Text>
      </Text>
    )

    const window = (kind: string, icon: string, label: string) => {
      const limit = usage.rateLimits.find(l => l.kind === kind)

      if (!limit) return hasAnswered ? null : waiting(kind, icon, label)

      const color = colorFor(limit.percentUsed)
      const reset = limit.resetsAt
        ? ` ↻ ${formatDuration(Date.parse(limit.resetsAt) - now).replace(/ /g, '')}`
        : ''

      return (
        <Text key={kind}>
          <Text>{solid(`${icon} `)}</Text>
          <Text weight="bold" bold>{solid(`${label} `)}</Text>
          <Text color={color} weight="bold" bold>
            {Math.round(limit.percentUsed)}%
          </Text>
          <Text dimColor>{solid(reset)}</Text>
        </Text>
      )
    }

    const session = (
      <Text key="session">
        <Text>{solid('🕐 ')}</Text>
        <Text weight="bold" bold>{solid('Sessão ')}</Text>
        <Text>{solid(formatDuration(now - usage.startedAt))}</Text>
      </Text>
    )

    const context =
      used ? (
        <Text key="context">
          <Text>{solid('🧠 ')}</Text>
          <Text weight="bold" bold>{solid('Contexto ')}</Text>
          <Text color={colorFor(used.alert)} weight="bold" bold>
            {used.percent}%
          </Text>
        </Text>
      ) : hasAnswered ? null : (
        <Text key="context">
          <Text>{solid('🧠 ')}</Text>
          <Text weight="bold" bold>{solid('Contexto')}</Text>
          <Text dimColor>{solid(' aguardando')}</Text>
        </Text>
      )

    const row = (key: string, items: RenderChildren[]) => (
      <Box
        key={key}
        justifyContent="center"
        alignItems="center"
        width="100%"
        columnGap={4}
      >
        {items.filter(Boolean)}
      </Box>
    )

    const five = window('five_hour', '⚡', '5h')
    const week = window('seven_day', '📅', 'Semanal')
    const columns = (e.viewport?.columns ?? Infinity) - ACCOUNT_COLUMNS

    const view = viewOf(found, now)
    const icon = iconFor(view, kindOf(found))
    const accountLabel = `${icon ? `${icon} ` : ''}${labelFor(view, kindOf(found))}`

    // O nome da conta entra na fila como mais um item, sem cor. No VS Code, o botão sem moldura
    // ganha um sublinhado da própria extensão; com moldura ele não tem.
    const accountItem = (
      <Button
        key="account-open"
        {...(e.surface === 'vscode' ? {} : { plain: true as const })}
        dimColor
        onPress={() => openAccountPane($)}
      >
        <Text weight="bold" bold>{accountLabel}</Text>
      </Button>
    )

    // Tudo agrupado no centro, com o mesmo espaço entre os itens.
    // O VS Code e o app desktop não informam a largura real em colunas de texto (no desktop
    // isso deixava a faixa em duas linhas com espaço de sobra); ali o próprio layout quebra
    // os itens conforme o espaço real. Só o terminal decide por colunas.
    return e.surface !== 'terminal' ? (
      <Box width="100%" flexWrap="wrap" justifyContent="center" alignItems="center" columnGap={4}>
        {[session, five, week, context, accountItem].filter(Boolean)}
      </Box>
    ) : columns >= ONE_LINE_MIN_COLUMNS ? (
      row('all', [session, five, week, context, accountItem])
    ) : columns >= TWO_LINES_MIN_COLUMNS ? (
      <Box flexDirection="column" width="100%">
        {row('top', [five, week])}
        {row('bottom', [session, context, accountItem])}
      </Box>
    ) : (
      <Box flexDirection="column" width="100%">
        {[five, week, session, context, accountItem]
          .filter(Boolean)
          .map((item, i) => row(`r${i}`, [item]))}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    await read($, tick)

    const found = await read($, account)
    const isRevealed = await read($, revealEmail)
    const now = await $.clock.now()
    const { Box, Button, Text } = $.ui.resolve(e)

    const view = viewOf(found, now)
    const age = Math.floor((now - found.checkedAt) / 60_000)

    const org = isIndividualOrg(found.orgName)
      ? 'Conta individual'
      : found.orgName
        ? isRevealed
          ? found.orgName
          : maskEmailsIn(found.orgName)
        : undefined
    const subtitle = [org, planLabel(found.plan)].filter(Boolean).join(' · ')

    const message =
      view === 'loading'
        ? 'Lendo a conta…'
        : view === 'out'
          ? 'Nenhuma conta conectada.'
          : view === 'unsupported'
            ? 'Este Claude Code usa API ou serviço de terceiros. O Cockpit só identifica contas por assinatura.'
            : found.status === 'error'
              ? ERRORS[found.reason ?? 'failed']
              : 'A última leitura é antiga e a conta pode ter mudado. Atualize.'

    const switching = (
      <Box key="switching" flexDirection="column">
        <Text bold>Trocar de conta ou sair</Text>
        <Text dimColor>O Cockpit só mostra a conta. Quem troca é o login do Claude Code.</Text>
        {e.surface === 'terminal' ? (
          <Box flexDirection="column" marginTop={1}>
            <Text>Digite /logout e depois /login.</Text>
            <Box columnGap={1} flexWrap="wrap">
              <Button
                key="copy-logout"
                plain
                dimColor
                label="copiar /logout"
                onPress={press => $.ui.copy({ text: '/logout', surface: press.surface })}
              />
              <Button
                key="copy-login"
                plain
                dimColor
                label="copiar /login"
                onPress={press => $.ui.copy({ text: '/login', surface: press.surface })}
              />
            </Box>
          </Box>
        ) : (
          <Box marginTop={1}>
            <Text>Use a opção de conta do app, ou /login se o seu ambiente aceitar.</Text>
          </Box>
        )}
        <Box marginTop={1}>
          <Text dimColor>Vale para todas as sessões abertas. Reinicie depois.</Text>
        </Box>
      </Box>
    )

    return (
      <Box flexDirection="column" gap={1} padding={1}>
        <Box key="identity" flexDirection="column">
          <Text bold>{labelFor(view, kindOf(found))}</Text>
          {view === 'ok' ? (
            <Box flexDirection="column">
              {subtitle !== '' && <Text dimColor>{subtitle}</Text>}
              {found.email && (
                <Box columnGap={2} alignItems="center">
                  <Text>{isRevealed ? found.email : maskEmail(found.email)}</Text>
                  <Button
                    key="reveal"
                    plain
                    dimColor
                    label={isRevealed ? 'ocultar' : 'revelar'}
                    onPress={() => update($, revealEmail, shown => !shown)}
                  />
                </Box>
              )}
            </Box>
          ) : (
            <Text>{message}</Text>
          )}
        </Box>
        <Box key="footer" columnGap={2} alignItems="center">
          {view === 'ok' && (
            <Text dimColor>
              Lida {age < 1 ? 'agora' : `há ${formatDuration(now - found.checkedAt)}`}
            </Text>
          )}
          <Button
            key="refresh"
            plain
            dimColor
            label="↻ atualizar"
            onPress={() => refreshAccount($, true)}
          />
        </Box>
        {switching}
      </Box>
    )
  })
}
