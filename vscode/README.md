<p align="center"><b>Pilote suas sessões do Claude Code sem tirar os olhos do prompt.</b></p>

<p align="center">
  <img src="https://raw.githubusercontent.com/barbaragianazi/gnz-cockpit/main/docs/img/vscode-cockpit.png" alt="Faixa do Cockpit acima do prompt do Claude Code no VS Code, com sessão, limites, contexto e conta" width="760">
</p>

O **GNZ Cockpit** mostra, acima do prompt do Claude Code, quanto falta para os seus limites, para a conversa ser compactada e qual conta está ativa. Sem digitar comandos.

*[English summary below](#in-english)*

## O que você acompanha

| | |
| --- | --- |
| 🕐 **Sessão** | Há quanto tempo a conversa começou |
| ⚡ **5h** | Quanto do limite de 5 horas você usou e quando ele reinicia |
| 📅 **Semanal** | Quanto do limite da semana você usou e quando ele reinicia |
| 🧠 **Contexto** | Quanto a conversa já ocupa antes de o Claude Code compactar |
| 👤 **Conta** | Se você está na conta pessoal ou na corporativa |

As cores avisam por você: **azul** quando há folga, **amarelo** quando pede atenção e **vermelho** perto do limite.

## Um painel para o resto

Clique na engrenagem para abrir:

<p align="center">
  <img src="https://raw.githubusercontent.com/barbaragianazi/gnz-cockpit/main/docs/img/vscode-painel.png" alt="Painel do Cockpit com itens exibidos, contexto e tipo de conta" width="380">
</p>

- **Itens exibidos:** escolha o que aparece na faixa.
- **Contexto:** veja os tokens usados e **compacte a conversa** com um clique.
- **Tipo de conta:** confira o plano e o e-mail, que fica mascarado.
- **Sobre o Cockpit:** veja a versão instalada e mande dúvidas ou sugestões pela página do projeto.

## Cabe em qualquer largura

Em painéis estreitos, cada item vira um bloco:

<p align="center">
  <img src="https://raw.githubusercontent.com/barbaragianazi/gnz-cockpit/main/docs/img/vscode-responsivo.png" alt="Faixa do Cockpit em blocos, em um painel estreito" width="600">
</p>

## Como instalar

1. No VS Code, abra a aba de extensões (`Ctrl+Shift+X` ou `Cmd+Shift+X`) e procure por **GNZ Cockpit**.

<p align="center">
  <img src="https://raw.githubusercontent.com/barbaragianazi/gnz-cockpit/main/docs/img/search.png" alt="Busca por GNZ Cockpit na aba de extensões do VS Code" width="420">
</p>

2. Na página da extensão, deixe **Atualização Automática** marcada e clique em **Instalar**.

<p align="center">
  <img src="https://raw.githubusercontent.com/barbaragianazi/gnz-cockpit/main/docs/img/extension-install.png" alt="Página da extensão com a opção Atualização Automática marcada e o botão Instalar" width="700">
</p>

3. Aparece um aviso perguntando se pode instalar o Cockpit no Claude Code. Clique em **Instalar**.
4. Recarregue a janela e abra uma conversa nova no Claude Code.

**Com a Atualização Automática marcada, você não precisa fazer mais nada:** quando sai uma versão nova, o VS Code atualiza a extensão, e ela atualiza o Cockpit. Depois é só recarregar a janela.

**Você precisa ter** o [Claude Code](https://marketplace.visualstudio.com/items?itemName=anthropic.claude-code). Os limites de 5h e semanal só aparecem para quem tem assinatura.

## Também no app desktop e no terminal

A extensão instala o Cockpit no próprio Claude Code. Por isso, ele aparece nos três ambientes do mesmo computador:

**App desktop**

<p align="center">
  <img src="https://raw.githubusercontent.com/barbaragianazi/gnz-cockpit/main/docs/img/desktop-cockpit.png" alt="Faixa do Cockpit no app desktop do Claude Code" width="700">
</p>

**Terminal**

<p align="center">
  <img src="https://raw.githubusercontent.com/barbaragianazi/gnz-cockpit/main/docs/img/terminal-cockpit.png" alt="Faixa do Cockpit no terminal" width="700">
</p>

## Comandos

Abra a paleta (`Ctrl+Shift+P` ou `Cmd+Shift+P`) e digite "Cockpit":

| Comando | O que faz |
| --- | --- |
| **Instalar no Claude Code** | Instala o Cockpit |
| **Atualizar** | Busca a versão mais recente |
| **Remover do Claude Code** | Remove o Cockpit |

**Vai desinstalar?** Rode antes **Remover do Claude Code**. Desinstalar só a extensão não remove o Cockpit.

## Transparência

- Nada é instalado sem a sua confirmação.
- Depois disso, o Cockpit se atualiza junto com a extensão.
- O código é aberto e vem do [repositório no GitHub](https://github.com/barbaragianazi/gnz-cockpit).

Dúvidas ou problemas? [Abra uma issue](https://github.com/barbaragianazi/gnz-cockpit/issues).

## In English

**GNZ Cockpit** adds a status band above the Claude Code prompt: session time, 5-hour and weekly limits, context usage and the active account. The gear opens a panel to choose what is shown and to compact the conversation.

Install this extension, click **Instalar** in the notification, reload the window and start a new Claude Code conversation. It also works in the Claude Code desktop app and terminal. **The interface is currently in Brazilian Portuguese only.**

---

<sub>Projeto independente, criado por Bárbara Gianazi. Não é afiliado, endossado nem mantido pela Anthropic. Independent project, not affiliated with or endorsed by Anthropic.</sub>
