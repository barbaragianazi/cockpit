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
import { contextOf, detailsOf } from './context'
import { colorFor, formatDuration, formatTokens, solid } from './format'
import { ITEMS, layoutFor, parseHidden, toggled } from './items'
import type { Measure } from './items'
import { BROWSERS, GITHUB_ICON, RELEASED, REPOSITORY, VERSION } from './version'
import type { AccountState, CompactState, ItemId } from '../types'

const tick = atom({ plugin: 'cockpit', key: 'tick' } as const, 0)
const account = atom({ plugin: 'cockpit', key: 'account' } as const, LOADING, {
  shape: 'account-1',
})
const revealEmail = atom({ plugin: 'cockpit', key: 'revealEmail' } as const, false)

const hidden = atom({ plugin: 'cockpit', key: 'hidden' } as const, [], { shape: 'hidden-1' })

const IDLE: CompactState = { step: 'idle' }
const compact = atom({ plugin: 'cockpit', key: 'compact' } as const, IDLE, { shape: 'compact-1' })

const PANE = 'personalizar'
/** Onde a escolha fica guardada entre as sessões. */
const HIDDEN_KEY = 'hidden'

/** Quantos traços tem a barrinha de uso do painel. */
const BAR = 15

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
let isCompacting = false
/** O resultado da última compactação da conversa, como o Claude Code a informou. */
let lastCompaction: CompactState | null = null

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

/** Se o Claude está respondendo ou esperando a pessoa: aí ele recusa compactar. */
async function isBusy($: EngineInterface): Promise<boolean> {
  try {
    const { state } = await $.session.info()

    return state !== undefined && state.status !== 'idle'
  } catch {
    return false
  }
}

async function compactNow($: EngineInterface) {
  // A trava vem antes de qualquer espera: dois cliques seguidos compactam uma vez só.
  if (isCompacting) return
  isCompacting = true

  try {
    lastCompaction = null
    await update($, compact, () => ({ step: 'running' }))

    // `$.session.compact()` é recusado no VS Code e no app desktop; o comando vale em todos.
    // Quem diz se deu certo é o evento `session.compact`, que chega antes de o comando voltar.
    const ran = await $.command.run({ command: 'compact' })
    const outcome: CompactState = lastCompaction ?? { step: 'failed', reason: ran.text }

    await update($, compact, () => outcome)
  } catch {
    await update($, compact, () => ({ step: 'failed' }))
  } finally {
    isCompacting = false
    await update($, tick, n => n + 1)
  }
}

async function openPane($: EngineInterface) {
  await loadHidden($)
  await update($, revealEmail, () => false)
  // O resultado ou a pergunta de antes não valem para quem abre o painel de novo.
  if (!isCompacting) await update($, compact, () => IDLE)
  await $.ui.open({ id: PANE, title: 'Personalizar Cockpit' })
  // Sem limpar a leitura anterior, para a conta não piscar na faixa a cada abertura.
  void refreshAccount($)
}

/** Fecha o painel se ele está à vista. Atrás de outra aba, o clique o traz para a frente. */
async function togglePane($: EngineInterface) {
  const isShown = (await $.ui.panes()).some(pane => pane.id === PANE && pane.isShown)

  if (isShown) await $.ui.close({ id: PANE })
  else await openPane($)
}

/** Abre a página do projeto no navegador; se nenhum comando servir, mostra o endereço. */
async function openProject($: EngineInterface) {
  for (const command of BROWSERS) {
    try {
      const run = await $.process.run(command, { cwd: $.plugin.root, timeoutMs: 15_000 })

      if (run.exitCode === 0) return
    } catch {
      // Este comando é de outro sistema.
    }
  }

  $.ui.toast(`Página do projeto: ${REPOSITORY}`)
}

async function registerCommand($: EngineInterface) {
  try {
    await $.command.register({
      name: 'cockpit',
      description: 'Abrir o painel do Cockpit: itens da faixa, contexto e conta',
      immediate: true,
    })
  } catch {
    // Sem o comando, a engrenagem da faixa continua funcionando.
  }
}

const ERRORS = {
  missing:
    'Não consegui ler a conta. Abra o Claude em uma pasta de projeto, não em pastas do sistema, e atualize.',
  failed: 'A leitura da conta falhou. Tente atualizar.',
} as const

export const register: Register = on => {
  let timer: Timer | null = null
  let hasAnswered = false
  // Depois de compactar, o uso do contexto só volta a ser informado na próxima resposta.
  let hasUsage = false

  on('session.start', async ($, e, next) => {
    timer?.cancel()
    timer = $.clock.every(REFRESH_MS, () => {
      void update($, tick, n => n + 1)
      void loadHidden($)
      void maybeRefresh($)
    })
    await update($, compact, () => IDLE)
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
    hasUsage = true
    await update($, tick, n => n + 1)
    void maybeRefresh($)

    return next(e)
  })

  // O painel do contexto só oferece compactar com o Claude parado.
  on('session.state', async ($, e, next) => {
    await update($, tick, n => n + 1)

    return next(e)
  })

  // Também vale para o /compact e para a compactação automática: a faixa mostra o novo uso.
  on('session.compact', async ($, e, next) => {
    const result = await next(e)

    if (e.trigger !== 'precompute' && !e.agentId) {
      lastCompaction =
        result.skip === undefined
          ? { step: 'done', before: result.tokensBefore, after: result.tokensAfter }
          : { step: 'failed', reason: result.skip }
      if (result.skip === undefined) hasUsage = false
      await update($, tick, n => n + 1)
    }

    return result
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
    await openPane($)

    return { text: 'Painel do Cockpit aberto.' }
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
      (id === 'contexto' ? hasUsage : hasAnswered) ? null : item(id, 'aguardando', <Text dimColor>aguardando</Text>)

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
      ? [{ hasIcon: accountIcon !== '', label: 'Conta', value: accountName, isAccount: true }]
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

    const accountText = (label: string) => (
      <Text key="account" weight="bold" bold>
        {solid(label)}
      </Text>
    )

    const cells: RenderChildren[] = items.map(({ id, icon, label, node }) =>
      isBlocks ? (
        block(id, icon, label, node)
      ) : (
        <Box key={id} columnGap={1} flexShrink={0} alignItems="center">
          {title(icon, label)}
          {node}
        </Box>
      ),
    )

    const accountFull = accountText(`${accountIcon ? `${accountIcon} ` : ''}${accountName}`)

    if (isOn('conta')) {
      cells.push(
        !isBlocks
          ? accountFull
          : e.surface === 'vscode'
            ? block('conta', '', 'Conta', accountFull)
            : block('conta', accountIcon || '👤', 'Conta', accountText(accountName)),
      )
    }

    // No VS Code, só `dimColor` dá um botão discreto: sem ele vem a cor principal do tema, e
    // `plain` é ignorado no visual padrão e sublinhado no novo.
    const settingsButton = (
      <Button
        key="settings-open"
        {...(e.surface === 'vscode' ? {} : { plain: true as const })}
        dimColor
        label={e.surface === 'terminal' ? '⚙' : '⚙️'}
        onPress={() => togglePane($)}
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
          alignItems="center"
          columnGap={1.2}
        >
          {/* A engrenagem fica fora do corte: no visual novo do Claude Code ela é mais alta que o
              texto, e a sobra deixaria aparecer um pedaço do título "Conta". */}
          {cells.length > 0 && (
            <Box
              key="items"
              flexShrink={1}
              flexWrap="nowrap"
              justifyContent="center"
              alignItems="flex-end"
              columnGap={1.2}
              overflow="hidden"
            >
              {items.map(({ id, icon, label, node }) => fluid(id, icon, label, node))}
              {/* "Conta" fica acima da altura da caixa: na linha única a caixa o corta; quando os
                  vizinhos viram blocos, a caixa cresce e ele aparece. */}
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

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    await read($, tick)

    const off = await read($, hidden)
    const { step, before, after, reason } = await read($, compact)
    const details = detailsOf(await detailedContext($, (await $.session.usage()).context))
    const busy = await isBusy($)
    const found = await read($, account)
    const isRevealed = await read($, revealEmail)
    const now = await $.clock.now()
    const ui = $.ui.resolve(e)
    const { Box, Button, Text } = ui
    const isVscode = e.surface === 'vscode'
    const gap = e.surface === 'terminal' ? 0 : 0.5
    // O botão do VS Code tem altura fixa e as letras que descem (p, g) encostam na borda de
    // baixo; em maiúsculas o texto fica centralizado.
    const caption = (text: string) => (isVscode ? text.toUpperCase() : text)

    // A extensão do VS Code já põe uma moldura em volta de todo o painel (não dá para tirar);
    // ali os blocos se separam só pelo espaço, para não empilhar molduras.
    const section = (key: string, title: string, body: RenderChildren) => (
      <Box
        key={key}
        flexDirection="column"
        {...(isVscode
          ? {}
          : { borderStyle: 'round' as const, borderDimColor: true, paddingX: 1, paddingY: gap })}
        gap={gap}
      >
        <Text bold>{title}</Text>
        {body}
      </Box>
    )

    // No terminal, ☑ sai como emoji em algumas fontes, ocupa duas colunas e cobre o espaço ao lado.
    const [checked, unchecked] = e.surface === 'terminal' ? ['[x]', '[ ]'] : ['☑', '☐']

    const itemRows = ITEMS.map(item => {
      const isHidden = off.includes(item.id)
      const name = `${item.icon} ${item.label}`

      // A altura do botão no VS Code é fixa e aperta o texto; ali ele é só a caixa de marcar.
      return (
        <Box key={item.id} columnGap={2} alignItems="center">
          <Button
            key={`toggle-${item.id}`}
            {...(isVscode ? {} : { plain: true as const })}
            dimColor={isHidden}
            label={isVscode ? (isHidden ? '–' : '✓') : `${isHidden ? unchecked : checked} ${name}`}
            onPress={() => toggleItem($, item.id)}
          />
          {isVscode && <Text bold={!isHidden}>{solid(name)}</Text>}
          <Text dimColor>{item.hint}</Text>
        </Box>
      )
    })

    const filled = details ? Math.min(BAR, Math.max(0, Math.round((details.percent / 100) * BAR))) : 0

    const usageRows = details ? (
      <Box key="usage" flexDirection="column">
        <Box columnGap={1} flexWrap="wrap">
          <Text>
            <Text color={colorFor(details.alert)}>{'▰'.repeat(filled)}</Text>
            <Text dimColor>{'▱'.repeat(BAR - filled)}</Text>
          </Text>
          <Text bold color={colorFor(details.alert)}>{`${details.percent}%`}</Text>
        </Box>
        <Text>{`${formatTokens(details.used)} de ${formatTokens(details.window)} tokens`}</Text>
        {details.compactsAt !== undefined && (
          <Text dimColor>{`Compacta sozinho perto de ${formatTokens(details.compactsAt)}`}</Text>
        )}
        {details.isAutoOff && <Text dimColor>A compactação automática está desligada.</Text>}
        {!details.isExact && (
          <Text dimColor>Sobre a capacidade do modelo: a janela real não foi informada.</Text>
        )}
      </Box>
    ) : (
      <Text key="usage" dimColor>
        O uso aparece depois da próxima resposta do Claude.
      </Text>
    )

    const compactRows = (
      <Box key="compact" flexDirection="column" gap={gap}>
        {step === 'running' && <Text>Compactando… pode levar alguns minutos.</Text>}
        {step === 'done' && (
          <Text>
            {before !== undefined && after !== undefined
              ? `✓ Pronto: de ${formatTokens(before)} para ${formatTokens(after)} tokens.`
              : '✓ Pronto, conversa compactada.'}
          </Text>
        )}
        {step === 'failed' && (
          <Text>
            {reason
              ? `Não compactou: ${reason}`
              : 'Não consegui compactar. Tente de novo ou digite /compact.'}
          </Text>
        )}
        {step === 'confirm' && (
          <Text>
            Compactar? A conversa vira um resumo e os detalhes antigos somem. Seus arquivos não
            mudam.
          </Text>
        )}
        {step !== 'running' && busy && (
          <Text dimColor>Compactar fica disponível quando o Claude terminar.</Text>
        )}
        {step === 'confirm' && !busy && (
          <Box columnGap={2} flexWrap="wrap">
            <Button key="compact-yes" label={caption('Compactar')} onPress={() => void compactNow($)} />
            <Button
              key="compact-no"
              dimColor
              label={caption('Cancelar')}
              onPress={() => update($, compact, () => IDLE)}
            />
          </Box>
        )}
        {step !== 'running' && step !== 'confirm' && !busy && details && (
          <Box>
            <Button
              key="compact-ask"
              label={caption('Compactar agora')}
              onPress={() => update($, compact, () => ({ step: 'confirm' }))}
            />
          </Box>
        )}
      </Box>
    )

    const view = viewOf(found, now)
    const age = Math.floor((now - found.checkedAt) / 60_000)
    const icon = iconFor(view, kindOf(found))
    const plan = view === 'ok' ? planLabel(found.plan) : undefined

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

    const identityRows = (
      <Box key="identity" flexDirection="column">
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
    )

    const switchRows = (
      <Box key="switching" flexDirection="column">
        <Text>Trocar de conta</Text>
        <Text dimColor>
          {e.surface === 'terminal'
            ? 'Digite /logout e depois /login. Reinicie as sessões abertas.'
            : 'Use a opção de conta do app ou /login. Reinicie as sessões abertas.'}
        </Text>
        {e.surface === 'terminal' && (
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
        )}
      </Box>
    )

    const refreshRow = (
      <Box key="refresh-row" columnGap={2} alignItems="center" flexWrap="wrap">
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
    )

    const aboutRows = (
      <Box key="about-rows" flexDirection="column" gap={gap}>
        <Box columnGap={1} flexWrap="wrap">
          <Text>{`Versão ${VERSION}`}</Text>
          <Text dimColor>{`· ${RELEASED}`}</Text>
        </Box>
        <Text dimColor>Dúvidas, sugestões ou problemas? Abra uma issue no GitHub.</Text>
        <Box columnGap={1} alignItems="center">
          {/* O terminal não desenha SVG. */}
          {'Svg' in ui && <ui.Svg source={GITHUB_ICON} alt="GitHub" width={16} height={16} />}
          <Button key="project" label={caption('Página do projeto')} onPress={() => openProject($)} />
        </Box>
      </Box>
    )

    return (
      <Box flexDirection="column" gap={isVscode ? 1.8 : 1} padding={1}>
        {section('items', 'Itens exibidos', itemRows)}
        {section('context', 'Contexto', [usageRows, compactRows])}
        {section('account', 'Tipo de conta', [identityRows, switchRows, refreshRow])}
        {section('about', 'Sobre o Cockpit', aboutRows)}
      </Box>
    )
  })
}
