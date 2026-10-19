import { atom, read, update } from 'claude-code'
import type { Register, RenderChildren, Timer } from 'claude-code'

import { colorFor, formatDuration, solid } from './format'

const tick = atom({ plugin: 'cockpit', key: 'tick' } as const, 0)

const REFRESH_MS = 30_000
const ONE_LINE_MIN_COLUMNS = 100
const TWO_LINES_MIN_COLUMNS = 78

export const register: Register = on => {
  let timer: Timer | null = null
  let hasAnswered = false

  on('session.start', ($, e, next) => {
    timer?.cancel()
    timer = $.clock.every(REFRESH_MS, () => {
      void update($, tick, n => n + 1)
    })

    return next(e)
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

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    await read($, tick)

    if (e.props.hasSurvey) {
      return next(e)
    }

    const usage = await $.session.usage()
    const now = await $.clock.now()
    const { Box, Text } = $.ui.resolve(e)

    const isCompact = e.surface === 'vscode'

    const waiting = (key: string, icon: string, label: string) => (
      <Text key={key}>
        <Text>{solid(`${icon} `)}</Text>
        <Text bold>{solid(label)}</Text>
        <Text dimColor>{solid(' - aguardando dados')}</Text>
      </Text>
    )

    const window = (kind: string, icon: string, label: string) => {
      const limit = usage.rateLimits.find(l => l.kind === kind)

      if (!limit) return hasAnswered ? null : waiting(kind, icon, label)

      const color = colorFor(limit.percentUsed)
      const reset = limit.resetsAt
        ? `${isCompact ? ' ' : '  '}↻ ${formatDuration(Date.parse(limit.resetsAt) - now).replace(/ /g, '')}`
        : ''

      return (
        <Text key={kind}>
          <Text>{solid(`${icon} `)}</Text>
          <Text bold>{solid(label)}</Text>
          <Text dimColor>{solid(isCompact ? ' Usados: ' : ' - Usados: ')}</Text>
          <Text color={color} bold>
            {Math.round(limit.percentUsed)}%
          </Text>
          <Text dimColor>{solid(reset)}</Text>
        </Text>
      )
    }

    const session = (
      <Text key="session">
        <Text>{solid('🕐 ')}</Text>
        <Text bold>{solid('Sessão ')}</Text>
        <Text>{solid(formatDuration(now - usage.startedAt))}</Text>
      </Text>
    )

    const context =
      usage.context.percent !== undefined ? (
        <Text key="context">
          <Text>{solid('🧠 ')}</Text>
          <Text bold>{solid('Contexto ')}</Text>
          <Text color={colorFor(usage.context.percent)} bold>
            {usage.context.percent}%
          </Text>
        </Text>
      ) : hasAnswered ? null : (
        <Text key="context">
          <Text>{solid('🧠 ')}</Text>
          <Text bold>{solid('Contexto')}</Text>
          <Text dimColor>{solid(' - aguardando dados')}</Text>
        </Text>
      )

    const row = (key: string, items: RenderChildren[], isFull = true) => (
      <Box
        key={key}
        justifyContent="center"
        width={isFull ? '100%' : undefined}
        columnGap={4}
      >
        {items.filter(Boolean)}
      </Box>
    )

    const five = window('five_hour', '⚡', '5h')
    const week = window('seven_day', '📅', 'Semanal')
    const columns = e.viewport?.columns ?? Infinity

    // A extensão do VS Code informa uma largura fixa que não acompanha o redimensionamento;
    // ali o próprio layout quebra os blocos conforme o espaço real.
    if (e.surface === 'vscode') {
      return (
        <Box flexWrap="wrap" justifyContent="center" width="100%" columnGap={3}>
          <Box flexWrap="wrap" justifyContent="center" columnGap={3}>
            {[session, five].filter(Boolean)}
          </Box>
          <Box flexWrap="wrap" justifyContent="center" columnGap={3}>
            {[week, context].filter(Boolean)}
          </Box>
        </Box>
      )
    }

    if (columns >= ONE_LINE_MIN_COLUMNS) {
      return row('all', [session, five, week, context])
    }

    if (columns >= TWO_LINES_MIN_COLUMNS) {
      return (
        <Box flexDirection="column" width="100%">
          {row('top', [five, week])}
          {row('bottom', [session, context])}
        </Box>
      )
    }

    return (
      <Box flexDirection="column" width="100%">
        {[five, week, session, context].filter(Boolean).map((item, i) => row(`r${i}`, [item]))}      </Box>
    )
  })
}
