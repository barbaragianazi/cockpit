import { expect, test } from 'claude-code/testing'

import { RELEASED, REPOSITORY, VERSION } from './version'

const PANE = {
  plugin: 'cockpit',
  component: 'Pane',
  requestId: 'personalizar',
  props: {
    title: 'Personalizar',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 24 },
    view: {},
  },
} as const

const NOW = 1_000_000_000_000

const work = {
  status: 'ok',
  email: 'ana@empresa.example',
  orgName: 'Empresa Exemplo',
  orgId: 'org-work',
  plan: 'team',
  method: 'claude.ai',
  checkedAt: NOW,
}

// Cada chave do estado responde o seu valor; o `account` vem com a etiqueta de forma do átomo.
const seed = (account: unknown, isRevealed = false, hidden: string[] = []) => (_: unknown, e: any) => {
  const key = e?.key

  if (key === 'account') {
    return { value: { value: { shape: 'account-1', value: account }, version: 1 } }
  }

  if (key === 'hidden') {
    return { value: { value: { shape: 'hidden-1', value: hidden }, version: 1 } }
  }

  if (key === 'revealEmail') return { value: { value: isRevealed, version: 1 } }

  return { value: { value: 0, version: 1 } }
}

const plainUsage = (() => ({
  value: {
    startedAt: NOW,
    rateLimits: [
      { kind: 'five_hour', percentUsed: 13 },
      { kind: 'seven_day', percentUsed: 3 },
    ],
    context: { tokens: 110_000, window: 1_000_000, percent: 11 },
  },
})) as any

test('o painel mostra a conta corporativa e mascara o e-mail, em todas as superfícies', async ($, on) => {
  on('state.get', seed(work))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', plainUsage)

  for (const surface of ['terminal', 'desktop', 'vscode'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })

    expect((await ui.find({ type: 'Text', text: /^Corporativa$/ }))?.text).toBe('Corporativa')
    expect(await ui.find({ type: 'Text', text: /a\*\*\*@empresa\.example/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /ana@empresa\.example/ })).toBeFalsy()
    expect(await ui.find({ type: 'Text', text: /Empresa Exemplo/ })).toBeTruthy()
    await ui.unmount()
  }
})

test('o painel revela o e-mail só quando a pessoa pede', async ($, on) => {
  on('state.get', seed(work, true))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', plainUsage)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  expect(await ui.find({ type: 'Text', text: /ana@empresa\.example/ })).toBeTruthy()
  await ui.unmount()
})

test('a conta individual não mostra o e-mail que vem no nome da organização', async ($, on) => {
  on(
    'state.get',
    seed({
      ...work,
      email: 'ana@gmail.com',
      orgName: "ana@gmail.com's Organization",
      plan: 'pro',
    }),
  )
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', plainUsage)

  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })

  expect(await ui.find({ type: 'Text', text: /^Pessoal$/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Conta individual/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /ana@gmail\.com/ })).toBeFalsy()
  await ui.unmount()
})

test('um erro de leitura nunca mostra a conta antiga como confirmada', async ($, on) => {
  on('state.get', seed({ status: 'error', reason: 'missing', checkedAt: NOW }))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', plainUsage)

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect(await ui.find({ type: 'Text', text: /Não verificada/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Empresa Exemplo|empresa/ })).toBeFalsy()
  await ui.unmount()
})

test('uma leitura velha deixa de ser confirmada', async ($, on) => {
  on('state.get', seed({ ...work, checkedAt: NOW - 11 * 60_000 }))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', plainUsage)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  expect(await ui.find({ type: 'Text', text: /Não verificada/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /a\*\*\*@empresa\.example/ })).toBeFalsy()
  await ui.unmount()
})

test('a faixa mostra o contexto sobre a janela de compactação, em todas as superfícies', async ($, on) => {
  const context = { tokens: 363_500, window: 1_000_000, percent: 36 }

  on('state.get', seed(work))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', ((_: unknown, e: any) => ({
    value: {
      startedAt: NOW,
      rateLimits: [],
      context: e.breakdown
        ? {
            ...context,
            breakdown: {
              totalTokens: 363_500,
              rawMaxTokens: 400_000,
              autoCompactThreshold: 367_000,
              isAutoCompactEnabled: true,
            },
          }
        : context,
    },
  })) as any)

  for (const surface of ['terminal', 'desktop', 'vscode'] as const) {
    const ui = await $.ui.mount({
      plugin: 'cockpit',
      component: 'AbovePrompt',
      surface,
      props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10 },
    } as any)

    expect(await ui.find({ type: 'Text', text: /^91%$/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /^36%$/ })).toBeFalsy()
    await ui.unmount()
  }
})

const BAR = {
  plugin: 'cockpit',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10 },
} as any

test('a faixa só mostra os itens escolhidos, e a engrenagem sempre', async ($, on) => {
  on('state.get', seed(work, false, ['sessao', 'semanal', 'conta']))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', plainUsage)

  for (const surface of ['terminal', 'desktop', 'vscode'] as const) {
    const ui = await $.ui.mount({ ...BAR, surface })

    expect(await ui.find({ type: 'Text', text: /13%/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /11%/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /Sessão|Semanal|Corporativa/ })).toBeFalsy()
    expect(await ui.find({ type: 'Button', key: 'settings-open' })).toBeTruthy()
    await ui.unmount()
  }
})

test('com tudo oculto, sobra a engrenagem', async ($, on) => {
  on('state.get', seed(work, false, ['sessao', 'cinco-horas', 'semanal', 'contexto', 'conta']))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', plainUsage)

  const ui = await $.ui.mount({ ...BAR, surface: 'terminal' })

  expect(await ui.find({ type: 'Button', key: 'settings-open' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /%/ })).toBeFalsy()
  await ui.unmount()
})

test('clicar em um item no painel oculta, mostra de novo e guarda a escolha', async ($, on) => {
  const saved: unknown[] = []

  on('clock.now', () => ({ value: NOW }))
  on('session.usage', plainUsage)
  on('store.set', ((_: unknown, e: any) => {
    saved.push(e.value)

    return { value: undefined }
  }) as any)

  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })

  await ui.press({ key: 'toggle-contexto' })
  await ui.press({ key: 'toggle-contexto' })
  expect(saved).toEqual([['contexto'], []])
  expect(await ui.find({ type: 'Text', text: /Mostrar tudo/ })).toBeFalsy()
  await ui.unmount()
})

test('o painel único traz os quatro blocos, mesmo com itens ocultos na faixa', async ($, on) => {
  on('state.get', seed(work, false, ['contexto', 'conta']))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', plainUsage)

  for (const surface of ['terminal', 'desktop', 'vscode'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })

    for (const title of [/^Itens exibidos$/, /^Contexto$/, /^Tipo de conta$/, /^Sobre o Cockpit$/]) {
      expect(await ui.find({ type: 'Text', text: title })).toBeTruthy()
    }
    expect(await ui.find({ type: 'Text', text: /110 mil de 1 milhão/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /^Corporativa$/ })).toBeTruthy()
    await ui.unmount()
  }
})

test('o painel mostra a versão, a data e o botão que abre a página do projeto', async ($, on) => {
  const opened: string[] = []

  on('state.get', seed(work))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', plainUsage)
  // O primeiro comando não existe neste sistema: vale o seguinte.
  on('process.run', ((_: unknown, e: any) => {
    const argv: string[] = e.argv ?? e.command
    if (argv[0] === 'rundll32') throw new Error('ENOENT')
    opened.push(argv.join(' '))

    return { value: { exitCode: 0, stdout: '', stderr: '' } }
  }) as any)

  for (const surface of ['terminal', 'desktop', 'vscode'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })

    expect(await ui.find({ type: 'Text', text: `Versão ${VERSION}` })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: `· ${RELEASED}` })).toBeTruthy()
    expect((await ui.findAll({ type: 'Svg' })).length).toBe(surface === 'terminal' ? 0 : 1)
    await ui.press({ key: 'project' })
    await ui.unmount()
  }

  expect(opened).toEqual(Array(3).fill(`xdg-open ${REPOSITORY}`))
})

test('sem espaço, cada item vira um bloco, com o título da conta', async ($, on) => {
  on('state.get', seed(work))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', plainUsage)

  for (const surface of ['terminal', 'vscode'] as const) {
    const ui = await $.ui.mount({
      ...BAR,
      surface,
      props: { ...BAR.props, bodyColumns: surface === 'terminal' ? 75 : 50 },
    })

    expect(await ui.find({ type: 'Text', text: /^Conta$/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /Corporativa/ })).toBeTruthy()
    expect(await ui.find({ type: 'Button', key: 'settings-open' })).toBeTruthy()
    await ui.unmount()
  }
})

test('clicar de novo na engrenagem fecha o painel', async ($, on) => {
  const calls: string[] = []
  let open: string[] = []

  on('clock.now', () => ({ value: NOW }))
  on('session.usage', plainUsage)
  on('ui.panes' as any, (() => ({
    value: open.map(id => ({ id, title: id, isShown: true, isFocused: false, isPlaced: true })),
  })) as any)
  on('ui.open', ((_: unknown, e: any) => {
    calls.push(`abre ${e.id}`)
    open = [e.id]

    return { value: { isPlaced: true } }
  }) as any)
  on('ui.close', ((_: unknown, e: any) => {
    calls.push(`fecha ${e.id}`)
    open = []

    return { value: undefined }
  }) as any)

  const ui = await $.ui.mount({ ...BAR, surface: 'vscode' })

  for (const key of ['settings-open', 'settings-open']) {
    await ui.press({ key })
  }

  expect(calls).toEqual(['abre personalizar', 'fecha personalizar'])
  await ui.unmount()
})

test('no VS Code, a linha nunca quebra entre itens: cada um quebra por dentro', async ($, on) => {
  on('state.get', seed(work))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', plainUsage)

  const ui = await $.ui.mount({
    ...BAR,
    surface: 'vscode',
    props: { ...BAR.props, bodyColumns: 100 },
  })
  const boxes = await ui.findAll({ type: 'Box' })

  expect(boxes[0]?.props.flexWrap).toBe('nowrap')
  // É o corte que esconde o título "Conta" na linha única.
  const clip = boxes.filter(box => box.props.overflow === 'hidden')
  expect(clip.length).toBe(1)
  expect(clip[0]?.text).toMatch(/Conta/)
  // A engrenagem fica fora dele: mais alta que o texto, ela deixaria o título aparecer.
  expect(clip[0]?.text).not.toMatch(/⚙/)
  expect(boxes.filter(box => box.props.flexWrap === 'wrap' && box.props.flexShrink === 1).length).toBe(4)
  await ui.unmount()
})

const contextUsage = (() => ({
  value: {
    startedAt: NOW,
    rateLimits: [],
    context: {
      tokens: 312_200,
      window: 1_000_000,
      percent: 31,
      breakdown: {
        totalTokens: 312_200,
        rawMaxTokens: 400_000,
        autoCompactThreshold: 367_000,
        isAutoCompactEnabled: true,
      },
    },
  },
})) as any

const sessionIs = (status: string) => (() => ({ value: { state: { status } } })) as any

test('o painel do contexto pede confirmação e compacta uma vez só', async ($, on) => {
  let runs = 0
  let finish = () => {}
  const wait = new Promise<void>(resolve => (finish = resolve))

  on('clock.now', () => ({ value: NOW }))
  on('session.usage', contextUsage)
  on('session.info' as any, sessionIs('idle'))
  on('command.run', { command: 'compact' }, (async () => {
    await ($ as any).session.compact({ trigger: 'manual', messages: [{ role: 'user', text: 'oi', toolUses: [] }] })

    return { text: '' }
  }) as any)
  on('session.compact', (async () => {
    runs += 1
    await wait

    return { messages: [{ role: 'user', text: 'resumo', toolUses: [] }], tokensBefore: 312_200, tokensAfter: 40_000 }
  }) as any)

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect(await ui.find({ type: 'Text', text: /312 mil de 400 mil tokens/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /perto de 367 mil/ })).toBeTruthy()
  await ui.press({ key: 'compact-ask' })
  expect(runs).toBe(0)
  await ui.press({ key: 'compact-no' })
  expect(runs).toBe(0)
  await ui.press({ key: 'compact-ask' })
  await ui.press({ key: 'compact-yes' })
  expect(await ui.find({ type: 'Text', text: /Compactando/ })).toBeTruthy()
  expect((await ui.findAll({ type: 'Button' })).filter(b => String(b.key).startsWith('compact-'))).toEqual([])
  finish()
  await ui.advance(50)
  expect(runs).toBe(1)
  expect(await ui.find({ type: 'Text', text: /de 312 mil para 40 mil/ })).toBeTruthy()
  await ui.unmount()
})

test('durante uma resposta, o painel não oferece compactar', async ($, on) => {
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', contextUsage)
  on('session.info' as any, sessionIs('busy'))

  for (const surface of ['terminal', 'desktop', 'vscode'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })

    expect((await ui.findAll({ type: 'Button' })).filter(b => String(b.key).startsWith('compact-'))).toEqual([])
    expect(await ui.find({ type: 'Text', text: /quando o Claude terminar/ })).toBeTruthy()
    await ui.unmount()
  }
})

test('se a compactação falha, o painel avisa e deixa tentar de novo', async ($, on) => {
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', contextUsage)
  on('session.info' as any, sessionIs('idle'))
  on('command.run', { command: 'compact' }, (async () => {
    throw new Error('a turn is running')
  }) as any)

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  await ui.press({ key: 'compact-ask' })
  await ui.press({ key: 'compact-yes' })
  await ui.advance(50)
  expect(await ui.find({ type: 'Text', text: /Não consegui compactar/ })).toBeTruthy()
  expect(await ui.find({ type: 'Button', key: 'compact-ask' })).toBeTruthy()
  await ui.unmount()
})

test('a engrenagem é o único botão da faixa', async ($, on) => {
  on('state.get', seed(work))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', contextUsage)

  for (const surface of ['terminal', 'desktop', 'vscode'] as const) {
    const ui = await $.ui.mount({ ...BAR, surface })

    expect((await ui.findAll({ type: 'Button' })).map(button => button.key)).toEqual(['settings-open'])
    await ui.unmount()
  }
})

test('no terminal, a caixa de marcar usa só letras, para não cobrir o ícone', async ($, on) => {
  on('state.get', seed(work, false, ['semanal']))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', plainUsage)

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect((await ui.find({ key: 'toggle-sessao' }))?.text).toMatch(/^\[x\] 🕐 Sessão/)
  expect((await ui.find({ key: 'toggle-semanal' }))?.text).toMatch(/^\[ \] 📅 Semanal/)
  await ui.unmount()
})
