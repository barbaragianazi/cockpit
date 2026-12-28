import { expect, test } from 'claude-code/testing'

import {
  STALE_MS,
  classifyError,
  isIndividualOrg,
  kindOf,
  iconFor,
  labelFor,
  maskEmail,
  maskEmailsIn,
  parseAuthStatus,
  planLabel,
  viewOf,
  extensionFolder,
} from './account'

const status = (extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    loggedIn: true,
    authMethod: 'claude.ai',
    apiProvider: 'firstParty',
    email: 'ana@gmail.com',
    orgId: 'org-1',
    orgName: "ana@gmail.com's Organization",
    subscriptionType: 'pro',
    ...extra,
  })

test('parseAuthStatus: conta por assinatura', () => {
  const found = parseAuthStatus(status(), 100)

  expect(found?.status).toBe('ok')
  expect(found?.plan).toBe('pro')
  expect(found?.orgId).toBe('org-1')
  expect(found?.checkedAt).toBe(100)
})

test('parseAuthStatus: sem login, API/terceiros e saída que não é JSON', () => {
  expect(parseAuthStatus(JSON.stringify({ loggedIn: false }), 1)?.status).toBe('out')
  expect(parseAuthStatus(status({ authMethod: 'api_key' }), 1)?.status).toBe('unsupported')
  expect(parseAuthStatus(status({ apiProvider: 'bedrock' }), 1)?.status).toBe('unsupported')
  expect(parseAuthStatus('erro do shell', 1)).toBe(null)
  expect(parseAuthStatus('[]', 1)).toBe(null)
  expect(parseAuthStatus('null', 1)).toBe(null)
})

test('kindOf: o plano define, o que não se conhece não é chutado', () => {
  const kind = (plan?: string) => kindOf({ status: 'ok', plan, checkedAt: 0 })

  expect(kind('team')).toBe('work')
  expect(kind('enterprise')).toBe('work')
  expect(kind('pro')).toBe('personal')
  expect(kind('max')).toBe('personal')
  expect(kind('free')).toBe('personal')
  expect(kind('misterio')).toBe('unknown')
  expect(kind(undefined)).toBe('unknown')
})

test('viewOf: leitura velha ou com erro nunca é confirmada', () => {
  const ok = { status: 'ok' as const, checkedAt: 1000 }

  expect(viewOf(ok, 1000 + STALE_MS)).toBe('ok')
  expect(viewOf(ok, 1000 + STALE_MS + 1)).toBe('unverified')
  expect(viewOf({ status: 'error', reason: 'failed', checkedAt: 1 }, 2)).toBe('unverified')
  expect(viewOf({ status: 'loading', checkedAt: 0 }, 5)).toBe('loading')
  expect(viewOf({ status: 'out', checkedAt: 1 }, 2)).toBe('out')
  expect(viewOf({ status: 'unsupported', checkedAt: 1 }, 2)).toBe('unsupported')
})

test('classifyError', () => {
  expect(classifyError("ENOENT: Command 'claude' not found or is in an unsafe location")).toBe(
    'missing',
  )
  expect(classifyError('timeout')).toBe('failed')
})

test('maskEmail e maskEmailsIn', () => {
  expect(maskEmail('ana@gmail.com')).toBe('a***@gmail.com')
  expect(maskEmail('sem-arroba')).toBe('***')
  expect(maskEmail('@x.com')).toBe('***')
  expect(maskEmailsIn("ana@gmail.com's Organization")).toBe("a***@gmail.com's Organization")
  expect(maskEmailsIn('Empresa Exemplo')).toBe('Empresa Exemplo')
})

test('isIndividualOrg e planLabel', () => {
  expect(isIndividualOrg("ana@gmail.com's Organization")).toBe(true)
  expect(isIndividualOrg('Empresa Exemplo')).toBe(false)
  expect(isIndividualOrg(undefined)).toBe(false)
  expect(planLabel('team')).toBe('Team')
  expect(planLabel('claude_x')).toBe('claude_x')
  expect(planLabel(undefined)).toBe(undefined)
})

test('labelFor: sempre diz quando a conta não é confirmada', () => {
  expect(labelFor('ok', 'work')).toBe('Corporativa')
  expect(labelFor('ok', 'personal')).toBe('Pessoal')
  expect(labelFor('ok', 'unknown')).toBe('Conta Claude')
  expect(labelFor('unverified', 'work')).toBe('Não verificada')
  expect(labelFor('out', 'work')).toBe('Sem login')
  expect(labelFor('unsupported', 'work')).toBe('Conta via API')
  expect(labelFor('loading', 'work')).toBe('Lendo conta…')
})

test('iconFor: emoji só para conta pessoal ou corporativa confirmada', () => {
  expect(iconFor('ok', 'personal')).toBe('👤')
  expect(iconFor('ok', 'work')).toBe('💼')
  expect(iconFor('ok', 'unknown')).toBe('')
  expect(iconFor('unverified', 'work')).toBe('')
  expect(iconFor('out', 'personal')).toBe('')
})

test('extensionFolder: só a versão em uso, sem confundir versões parecidas', () => {
  const names = ['anthropic.claude-code-2.1.35-win32-x64', 'anthropic.claude-code-2.1.358-win32-x64']

  expect(extensionFolder(names, '2.1.358')).toBe(names[1])
  expect(extensionFolder(names, '2.1.35')).toBe(names[0])
  expect(extensionFolder(names, '2.1.3')).toBe(undefined)
})
