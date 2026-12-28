import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'cockpit',
  component: 'Pane',
  requestId: 'conta',
  props: {
    title: 'Conta ativa',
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
const seed = (account: unknown, isRevealed = false) => (_: unknown, e: any) => {
  const key = e?.key

  if (key === 'account') {
    return { value: { value: { shape: 'account-1', value: account }, version: 1 } }
  }

  if (key === 'revealEmail') return { value: { value: isRevealed, version: 1 } }

  return { value: { value: 0, version: 1 } }
}

test('o painel mostra a conta corporativa e mascara o e-mail, em todas as superfícies', async ($, on) => {
  on('state.get', seed(work))
  on('clock.now', () => ({ value: NOW }))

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

  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })

  expect(await ui.find({ type: 'Text', text: /^Pessoal$/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Conta individual/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /ana@gmail\.com/ })).toBeFalsy()
  await ui.unmount()
})

test('um erro de leitura nunca mostra a conta antiga como confirmada', async ($, on) => {
  on('state.get', seed({ status: 'error', reason: 'missing', checkedAt: NOW }))
  on('clock.now', () => ({ value: NOW }))

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect(await ui.find({ type: 'Text', text: /Não verificada/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Empresa Exemplo|empresa/ })).toBeFalsy()
  await ui.unmount()
})

test('uma leitura velha deixa de ser confirmada', async ($, on) => {
  on('state.get', seed({ ...work, checkedAt: NOW - 11 * 60_000 }))
  on('clock.now', () => ({ value: NOW }))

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
