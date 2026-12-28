'use strict'

const vscode = require('vscode')
const cockpit = require('./lib/cockpit')

const CLAUDE_CODE = 'anthropic.claude-code'
/** A pessoa pediu para não ser perguntada de novo sobre instalar. */
const QUIET = 'quiet'
/** A pessoa instalou por aqui e aceitou que as atualizações acompanhem a extensão. */
const MANAGED = 'managed'
/** Já avisamos que falta o Claude Code; o aviso aparece uma vez só. */
const WARNED = 'warned'

let isBusy = false

const run = args =>
  cockpit.runIn(
    cockpit.commandIn(vscode.extensions.getExtension(CLAUDE_CODE)?.extensionPath),
  )(args)

const working = (title, work) =>
  vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title }, work)

/** Uma operação por vez: dois comandos seguidos não mexem no Claude Code ao mesmo tempo. */
const alone = work => async () => {
  if (isBusy) {
    vscode.window.showInformationMessage('O Cockpit já está trabalhando. Aguarde terminar.')
    return
  }

  isBusy = true

  try {
    await work()
  } finally {
    isBusy = false
  }
}

const offerReload = async message => {
  const reload = 'Recarregar janela'
  const picked = await vscode.window.showInformationMessage(
    `${message} Recarregue a janela e abra uma conversa nova no Claude Code.`,
    reload,
  )

  if (picked === reload) await vscode.commands.executeCommand('workbench.action.reloadWindow')
}

const explain = async (result, action) => {
  if (result.status !== 'missing') {
    const detail = result.reason ? ` ${result.reason}` : ''
    vscode.window.showErrorMessage(`Não consegui ${action} o Cockpit.${detail}`)
    return
  }

  const open = 'Ver Claude Code'
  const picked = await vscode.window.showWarningMessage(
    'O Cockpit funciona dentro do Claude Code, que não foi encontrado neste computador.',
    open,
  )

  if (picked === open) await vscode.commands.executeCommand('extension.open', CLAUDE_CODE)
}

const installNow = async context => {
  const result = await working('Instalando o Cockpit no Claude Code…', () => cockpit.install(run))

  if (result.status !== 'done') return void explain(result, 'instalar')

  await context.globalState.update(MANAGED, true)
  await context.globalState.update(QUIET, undefined)
  // Sem esperar: a trava não pode ficar presa a um aviso aberto na tela.
  void offerReload('Cockpit instalado.')
}

/** Sozinha, ao abrir o VS Code, só fala quando atualizou: sem rede ou sem novidade, fica quieta. */
const updateNow = async (isAutomatic = false) => {
  const result = await working('Atualizando o Cockpit…', () => cockpit.update(run))

  if (isAutomatic && result.status !== 'done') return

  if (result.status === 'current') {
    vscode.window.showInformationMessage('O Cockpit já está na versão mais recente.')
  } else if (result.status === 'done') {
    void offerReload(`Cockpit atualizado${result.version ? ` para a ${result.version}` : ''}.`)
  } else {
    void explain(result, 'atualizar')
  }
}

const removeNow = async context => {
  const confirm = 'Remover'
  const picked = await vscode.window.showWarningMessage(
    'Remover o Cockpit do Claude Code?',
    { modal: true, detail: 'Ele sai também do terminal e do app desktop deste computador.' },
    confirm,
  )

  if (picked !== confirm) return

  const result = await working('Removendo o Cockpit…', () => cockpit.remove(run))

  if (result.status !== 'done') return void explain(result, 'remover')

  await context.globalState.update(MANAGED, undefined)
  await context.globalState.update(QUIET, true)
  void offerReload('Cockpit removido.')
}

/** Ao abrir o VS Code: oferece instalar, ou acompanha a versão da extensão. */
const greet = async context => {
  const found = await cockpit.inspect(run)

  if (found.status === 'absent') {
    if (context.globalState.get(QUIET)) return

    const yes = 'Instalar'
    const never = 'Não perguntar mais'
    const picked = await vscode.window.showInformationMessage(
      'Instalar o Cockpit no Claude Code? Ele aparece também no terminal e no app desktop, e se atualiza junto com esta extensão.',
      yes,
      'Agora não',
      never,
    )

    if (picked === yes) await alone(() => installNow(context))()
    if (picked === never) await context.globalState.update(QUIET, true)
    return
  }

  if (found.status === 'missing' && !context.globalState.get(WARNED)) {
    await context.globalState.update(WARNED, true)
    return explain(found, 'instalar')
  }

  if (found.status !== 'installed') return
  if (!cockpit.isOlder(found.version, context.extension.packageJSON.version)) return

  if (context.globalState.get(MANAGED)) return alone(() => updateNow(true))()

  const yes = 'Atualizar'
  const picked = await vscode.window.showInformationMessage(
    `Há uma versão nova do Cockpit. A sua é a ${found.version}.`,
    yes,
    'Agora não',
  )

  if (picked === yes) await alone(() => updateNow())()
}

exports.activate = context => {
  const command = (name, work) =>
    context.subscriptions.push(vscode.commands.registerCommand(`claudeCockpit.${name}`, work))

  command('install', alone(() => installNow(context)))
  command('update', alone(() => updateNow()))
  command('remove', alone(() => removeNow(context)))

  // Uma falha aqui não atrapalha ninguém: os comandos continuam disponíveis.
  greet(context).catch(() => {})
}

exports.deactivate = () => {}
