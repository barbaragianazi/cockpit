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
import { ITEMS, layoutFor, parseHidden, toggled } from './items'
import type { Measure } from './items'
import type { AccountState, ItemId } from '../types'

const tick = atom({ plugin: 'cockpit', key: 'tick' } as const, 0)
const account = atom({ plugin: 'cockpit', key: 'account' } as const, LOADING, {
  shape: 'account-1',
})
const revealEmail = atom({ plugin: 'cockpit', key: 'revealEmail' } as const, false)

const hidden = atom({ plugin: 'cockpit', key: 'hidden' } as const, [], { shape: 'hidden-1' })

const PANE = 'conta'
const SETTINGS_PANE = 'personalizar'
/** Onde a escolha fica guardada entre as sessões. */
const HIDDEN_KEY = 'hidden'

const REFRESH_MS = 30_000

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
  // Com a conta oculta, ninguém vê a leitura: não há por que fazê-la.
  if ((await read($, hidden)).includes('conta')) return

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

async function loadHidden($: EngineInterface) {
  try {
    const saved = parseHidden(await $.store.get(HIDDEN_KEY))
    await update($, hidden, () => saved)
  } catch {
    // Sem a escolha guardada, a faixa segue como está.
  }
}

async function saveHidden($: EngineInterface) {
  try {
    await $.store.set(HIDDEN_KEY, await read($, hidden))
  } catch {
    $.ui.toast('Cockpit: não consegui salvar a escolha para as próximas sessões.')
  }
}

async function toggleItem($: EngineInterface, id: ItemId) {
  await update($, hidden, now => toggled(now, id))
  await saveHidden($)

  // A conta pode ter mudado enquanto estava oculta.
  if (id === 'conta' && !(await read($, hidden)).includes('conta')) void refreshAccount($, true)
}

async function showAll($: EngineInterface) {
  const hadAccount = !(await read($, hidden)).includes('conta')
  await update($, hidden, () => [])
  await saveHidden($)

  if (!hadAccount) void refreshAccount($, true)
}

/** Fecha o painel se ele está à vista. Atrás de outra aba, não conta: o clique o traz para a frente. */
async function closedPane($: EngineInterface, id: string): Promise<boolean> {
  const isShown = (await $.ui.panes()).some(pane => pane.id === id && pane.isShown)

  if (isShown) await $.ui.close({ id })

  return isShown
}

async function toggleSettingsPane($: EngineInterface) {
  if (!(await closedPane($, SETTINGS_PANE))) await openSettingsPane($)
}

async function toggleAccountPane($: EngineInterface) {
  if (!(await closedPane($, PANE))) await openAccountPane($)
}

async function openSettingsPane($: EngineInterface) {
  await loadHidden($)
  await $.ui.open({ id: SETTINGS_PANE, title: 'Personalizar' })
}

async function registerCommand($: EngineInterface) {
  try {
    await $.command.register({
      name: 'cockpit',
      description: 'Escolher o que aparece na faixa do Cockpit',
      immediate: true,
    })
  } catch {
    // Sem o comando, a engrenagem da faixa continua funcionando.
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
      void loadHidden($)
      void maybeRefresh($)
    })
    await loadHidden($)
    await registerCommand($)
    const started = await next(e)
    void maybeRefresh($)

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

  on('command.run', { command: 'cockpit' }, async $ => {
    await openSettingsPane($)

    return { text: 'Painel de personalização do Cockpit aberto.' }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    await read($, tick)

    if (e.props.hasSurvey) {
      return next(e)
    }

    const usage = await $.session.usage()
    const off = await read($, hidden)
    const isOn = (id: ItemId) => !off.includes(id)
    const used = isOn('contexto') ? contextOf(await detailedContext($, usage.context)) : null
    const now = await $.clock.now()
    const found = await read($, account)
    const { Box, Button, Text } = $.ui.resolve(e)

    type Item = Measure & { id: ItemId; icon: string; node: RenderChildren }

    const item = (id: ItemId, value: string, node: RenderChildren): Item | null => {
      const { icon, label } = ITEMS.find(known => known.id === id)!

      return isOn(id) ? { id, icon, label, hasIcon: true, value, node } : null
    }

    // Antes da primeira resposta o dado ainda não existe; depois dela, se faltar, o item some.
    const pending = (id: ItemId) =>
      hasAnswered ? null : item(id, 'aguardando', <Text dimColor>aguardando</Text>)

    const percentText = (percent: number, alert: number) => (
      <Text color={colorFor(alert)} weight="bold" bold>
        {percent}%
      </Text>
    )

    const window = (kind: string, id: ItemId) => {
      const limit = usage.rateLimits.find(l => l.kind === kind)

      if (!limit) return pending(id)

      const percent = Math.round(limit.percentUsed)
      const reset = limit.resetsAt
        ? ` ↻ ${formatDuration(Date.parse(limit.resetsAt) - now).replace(/ /g, '')}`
        : ''

      return item(
        id,
        `${percent}%${reset}`,
        <Text>
          {percentText(percent, limit.percentUsed)}
          <Text dimColor>{solid(reset)}</Text>
        </Text>,
      )
    }

    const elapsed = formatDuration(now - usage.startedAt)
    const items = [
      item('sessao', elapsed, <Text>{solid(elapsed)}</Text>),
      window('five_hour', 'cinco-horas'),
      window('seven_day', 'semanal'),
      used
        ? item('contexto', `${used.percent}%`, percentText(used.percent, used.alert))
        : pending('contexto'),
    ].filter(found => found !== null)

    const view = viewOf(found, now)
    const accountIcon = iconFor(view, kindOf(found))
    const accountName = labelFor(view, kindOf(found))
    const accountMeasure: Measure[] = isOn('conta')
      ? [{ hasIcon: accountIcon !== '', label: 'Conta', value: accountName, isButton: true }]
      : []

    // O VS Code e o terminal medem a faixa. A medida do app desktop não é confiável (dava
    // duas linhas com espaço de sobra), então ali o próprio layout quebra conforme o espaço.
    const layout =
      e.surface === 'terminal' || e.surface === 'vscode'
        ? layoutFor(
            [...items, ...accountMeasure],
            e.props.bodyColumns || e.viewport?.columns,
            e.surface,
          )
        : 'linha'
    const isBlocks = layout === 'blocos'

    const title = (icon: string, label: string) => (
      <Text>
        {icon !== '' && <Text>{solid(`${icon} `)}</Text>}
        <Text weight="bold" bold>{solid(label)}</Text>
      </Text>
    )

    const block = (key: string, icon: string, label: string, value: RenderChildren) => (
      <Box key={key} flexDirection="column" alignItems="center">
        {title(icon, label)}
        {value}
      </Box>
    )

    // No VS Code, só `dimColor` dá um botão discreto: sem ele vem a cor principal do tema, e
    // `plain` é ignorado no visual padrão e sublinhado no novo.
    const accountButton = (label: string) => (
      <Button
        key="account-open"
        {...(e.surface === 'vscode' ? {} : { plain: true as const })}
        dimColor
        onPress={() => toggleAccountPane($)}
      >
        <Text weight="bold" bold>{solid(label)}</Text>
      </Button>
    )

    const cells: RenderChildren[] = items.map(({ id, icon, label, node }) =>
      isBlocks ? (
        block(id, icon, label, node)
      ) : (
        <Text key={id}>
          {title(icon, label)}
          <Text>{solid(' ')}</Text>
          {node}
        </Text>
      ),
    )

    const accountFull = accountButton(`${accountIcon ? `${accountIcon} ` : ''}${accountName}`)

    if (isOn('conta')) {
      cells.push(
        !isBlocks
          ? accountFull
          : e.surface === 'vscode'
            ? block('conta', '', 'Conta', accountFull)
            : block('conta', accountIcon || '👤', 'Conta', accountButton(accountName)),
      )
    }

    const settingsButton = (
      <Button
        key="settings-open"
        {...(e.surface === 'vscode' ? {} : { plain: true as const })}
        dimColor
        label={e.surface === 'terminal' ? '⚙' : '⚙️'}
        onPress={() => toggleSettingsPane($)}
      />
    )

    // No VS Code, os itens encolhem juntos assim que falta espaço, e cada um quebra por dentro:
    // todos viram blocos ao mesmo tempo, no ponto exato, seja qual for a fonte.
    if (e.surface === 'vscode' && !isBlocks) {
      const fluid = (key: string, icon: string, label: string, value: RenderChildren) => (
        <Box
          key={key}
          flexShrink={1}
          flexWrap="wrap"
          justifyContent="center"
          alignItems="center"
          columnGap={0.6}
        >
          {title(icon, label)}
          {value}
        </Box>
      )

      return (
        <Box
          width="100%"
          flexWrap="nowrap"
          justifyContent="center"
          alignItems="flex-end"
          columnGap={1.2}
          overflow="hidden"
        >
          {items.map(({ id, icon, label, node }) => fluid(id, icon, label, node))}
          {/* "Conta" fica acima da altura da caixa: na linha única a faixa o corta; quando os
              vizinhos viram blocos, a faixa cresce e ele aparece. */}
          {isOn('conta') && (
            <Box
              key="conta"
              flexDirection="column"
              justifyContent="flex-end"
              alignItems="center"
              flexShrink={0}
              height={1.1}
            >
              {title('', 'Conta')}
              {accountFull}
            </Box>
          )}
          <Box key="settings" flexShrink={0}>
            {settingsButton}
          </Box>
        </Box>
      )
    }

    // A engrenagem é sempre visível (é o caminho de volta para quem ocultou tudo) e anda
    // colada ao último item, para nunca ir sozinha para outra linha.
    const last = (
      <Box key="last" alignItems="center" columnGap={e.surface === 'terminal' ? 3 : isBlocks ? 2 : 1}>
        {cells.pop()}
        <Box alignSelf="center">{settingsButton}</Box>
      </Box>
    )

    return layout === 'lista' ? (
      <Box flexDirection="column" alignItems="center" width="100%">
        {cells}
        {last}
      </Box>
    ) : (
      <Box
        width="100%"
        flexWrap="wrap"
        justifyContent={isBlocks ? 'space-evenly' : 'center'}
        alignItems={isBlocks ? 'flex-start' : 'center'}
        columnGap={isBlocks ? 3 : 4}
        // O terminal só tem linhas inteiras; ali a folga entre as linhas de blocos não cabe.
        rowGap={isBlocks && e.surface !== 'terminal' ? 0.3 : 0}
      >
        {cells}
        {last}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: SETTINGS_PANE }, async ($, e) => {
    const off = await read($, hidden)
    const { Box, Button, Text } = $.ui.resolve(e)

    return (
      <Box flexDirection="column" gap={1} padding={1}>
        <Box key="intro" flexDirection="column">
          <Text bold>O que aparece na faixa</Text>
          <Text dimColor>Clique para mostrar ou ocultar.</Text>
        </Box>
        <Box key="items" flexDirection="column" gap={e.surface === 'terminal' ? 0 : 1}>
          {ITEMS.map(item => {
            const isHidden = off.includes(item.id)

            const name = `${item.icon} ${item.label}`

            // A altura do botão no VS Code é fixa e aperta o texto; ali ele é só a caixa de marcar.
            return (
              <Box
                key={item.id}
                columnGap={2}
                alignItems="center"
              >
                <Button
                  key={`toggle-${item.id}`}
                  {...(e.surface === 'vscode' ? {} : { plain: true as const })}
                  dimColor={isHidden}
                  label={
                    e.surface === 'vscode'
                      ? isHidden ? '–' : '✓'
                      : `${isHidden ? '☐' : '☑'} ${name}`
                  }
                  onPress={() => toggleItem($, item.id)}
                />
                {e.surface === 'vscode' && <Text bold={!isHidden}>{solid(name)}</Text>}
                <Text dimColor>{item.hint}</Text>
              </Box>
            )
          })}
        </Box>
        {off.includes('contexto') && (
          <Text key="warning" dimColor>
            Sem o Contexto, você não vê quando a conversa está perto de ser compactada.
          </Text>
        )}
        {off.length > 0 && (
          <Box key="footer">
            <Button key="show-all" label="Mostrar tudo" onPress={() => showAll($)} />
          </Box>
        )}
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

    const icon = iconFor(view, kindOf(found))
    const plan = view === 'ok' ? planLabel(found.plan) : undefined
    const card = {
      flexDirection: 'column',
      borderStyle: 'round',
      borderDimColor: true,
      paddingX: 1,
    } as const

    return (
      <Box flexDirection="column" gap={1} padding={1}>
        <Box key="identity" {...card}>
          <Box columnGap={1} flexWrap="wrap">
            {icon !== '' && <Text>{icon}</Text>}
            <Text bold>{labelFor(view, kindOf(found))}</Text>
            {plan && <Text dimColor>{`· ${plan}`}</Text>}
          </Box>
          {view !== 'ok' && <Text>{message}</Text>}
          {view === 'ok' && org && <Text dimColor>{org}</Text>}
          {view === 'ok' && found.email && (
            <Box columnGap={2} alignItems="center" flexWrap="wrap">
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
        <Box key="switching" {...card}>
          <Text bold>Trocar de conta</Text>
          {e.surface === 'terminal' ? (
            <Box flexDirection="column">
              <Text dimColor>Digite /logout e depois /login. Reinicie as sessões abertas.</Text>
              <Box columnGap={2} flexWrap="wrap">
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
            <Text dimColor>Use a opção de conta do app ou /login. Reinicie as sessões abertas.</Text>
          )}
        </Box>
        <Box key="footer" columnGap={2} alignItems="center" flexWrap="wrap">
          {view === 'ok' && (
            <Text dimColor>
              {age < 1 ? 'Lida agora' : `Lida há ${formatDuration(now - found.checkedAt)}`}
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
      </Box>
    )
  })
}
