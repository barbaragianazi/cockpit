<h1 align="center">GNZ Cockpit</h1>

<p align="center">
  <b>Pilote suas sessões sem tirar os olhos do prompt.</b>
</p>

<p align="center">
  <img src="docs/img/vscode-cockpit.png" alt="GNZ Cockpit acima do prompt na extensão do Claude Code no VS Code" width="780">
</p>

Piloto não tira os olhos da pista, e o volante já traz tudo o que ele precisa saber. O GNZ Cockpit faz o mesmo pelo seu Claude Code: põe o painel acima do prompt, com quanto falta para o limite de 5h reiniciar, quanto da semana você já gastou, se a conversa está perto de estourar o contexto e **qual conta do Claude está ativa** (pessoal ou corporativa). Em vez de digitar um comando para descobrir, **os dados ficam fixos na tela**, em uma única linha:

```
🕐 Sessão 9m   ⚡ 5h 13% ↻ 3h18   📅 Semanal 3% ↻ 5d15h   🧠 Contexto 11%   👤 Pessoal
```

- ⏱️ **Atualiza sozinha.** A cada 30 segundos, sem você enviar mensagem: o tempo da sessão e as contagens de reinício (`↻`) andam em tempo real.
- 🚦 **Cores que avisam.** Azul, amarelo e vermelho mostram de relance se você está tranquilo ou perto do limite.
- 📐 **Se adapta à janela.** Uma linha quando há espaço, duas ou mais quando a janela é estreita.
- 🖥️ **Funciona onde você usa.** Terminal, app desktop e extensão do VS Code.
- ⚙️ **Do seu jeito.** Clique na engrenagem para escolher o que aparece, compactar a conversa e ver a conta. [Veja como](#personalizar).
- 📦 **Largada em um comando.** [Veja como](#instalação).

## Como fica

### Extensão do VS Code

Na imagem do topo, a faixa em uma linha: azul para uso tranquilo e amarelo para o contexto em 72%. Em painéis estreitos, cada item vira um bloco:

<p align="center">
  <img src="docs/img/vscode-responsivo.png" alt="Faixa em blocos no VS Code" width="600">
</p>

### App desktop

<p align="center">
  <img src="docs/img/desktop-cockpit.png" alt="Faixa no app desktop" width="780">
</p>

### Terminal

<p align="center">
  <img src="docs/img/terminal-cockpit.png" alt="Faixa no terminal" width="780">
</p>

### Painel da engrenagem

| VS Code | App desktop | Terminal |
| :---: | :---: | :---: |
| <img src="docs/img/vscode-painel.png" alt="Painel no VS Code" width="260"> | <img src="docs/img/desktop-painel.png" alt="Painel no app desktop" width="260"> | <img src="docs/img/terminal-painel.png" alt="Painel no terminal" width="260"> |

## O que cada item mostra

| Item | O que mostra |
| --- | --- |
| 🕐 Sessão | Há quanto tempo a sessão atual começou |
| ⚡ 5h | Percentual usado do limite de 5 horas e quando ele reinicia (`↻`) |
| 📅 Semanal | Percentual usado do limite semanal e quando ele reinicia (`↻`) |
| 🧠 Contexto | Quanto da conversa já ocupa a janela em que o Claude Code compacta (veja [Contexto](#contexto)) |
| 👤 Pessoal / 💼 Corporativa | A conta do Claude que está ativa (veja [Conta ativa](#conta-ativa)) |

## Personalizar

Clique em **⚙️** no fim da faixa (ou digite `/cockpit`) para abrir o painel lateral. Outro clique fecha. Ele tem quatro blocos:

- **Itens exibidos:** marque o que quer ver na faixa: Sessão, 5h, Semanal, Contexto e Conta.
- **Contexto:** o uso em tokens e o botão **Compactar agora** (veja [Contexto](#contexto)).
- **Tipo de conta:** os detalhes da conta e como trocar (veja [Conta ativa](#conta-ativa)).
- **Sobre o Cockpit:** a versão instalada, a data e o botão **Página do projeto**, para abrir uma issue com dúvidas, sugestões ou problemas.

Sobre os itens exibidos:

- A faixa muda na hora, e a escolha vale para as próximas sessões, em todos os ambientes do mesmo computador. Outras sessões abertas se ajustam em até 30 segundos.
- A engrenagem fica sempre visível, mesmo com tudo oculto.
- Com a Conta oculta, o Cockpit só a consulta quando você abre o painel.

## Onde funciona

O GNZ Cockpit funciona em todos os lugares onde você usa o Claude Code:

- 💻 **Terminal** (`claude`)
- 🖥️ **App desktop** do Claude Code
- 🧩 **Extensão do Claude Code no VS Code**

Em todos eles o painel é **responsivo**: ele se ajusta à largura da janela, então fica legível tanto em telas largas quanto em janelas estreitas. 

## Layout responsivo

A barra se adapta à largura disponível:

- **Com espaço:** tudo em uma linha.
- **Sem espaço:** cada item vira um bloco, com o título em cima e o dado embaixo.
- **Terminal muito estreito:** um item por linha.

A troca é automática e considera só os itens visíveis: ao ocultar algum, a linha única volta a caber em janelas menores. No VS Code, os blocos que não couberem passam inteiros para a linha de baixo. No app desktop, que não informa uma largura confiável, os itens apenas quebram conforme o espaço.

## Cores

Os percentuais mudam de cor conforme o uso:

| Uso | Cor |
| --- | --- |
| abaixo de 70% | azul `#3b82f6` |
| de 70% a 89% | amarelo `#f59e0b` |
| 90% ou mais | vermelho `#ef4444` |

As cores e os limites ficam em [`hooks/format.ts`](hooks/format.ts) (`COLORS` e `LEVELS`).

No **Contexto**, a cor segue a proximidade da compactação, então pode mudar antes desses percentuais.

## Contexto

O percentual é calculado sobre a janela em que o Claude Code compacta a conversa, que pode ser menor que a capacidade do modelo. Exemplo: com 363,5 mil tokens em um modelo de 1M que compacta em uma janela de 400 mil, o Cockpit mostra **91%**, não 36%.

No painel da engrenagem, o bloco **Contexto** mostra:

- **Uso:** tokens usados, tamanho da janela e em que ponto o Claude Code compacta sozinho.
- **Compactar agora:** resume a conversa para liberar espaço, como o `/compact`. Pede confirmação e só fica disponível quando o Claude não está respondendo. Os detalhes antigos da conversa somem; seus arquivos não mudam.

Como o percentual é calculado:

- A janela é detectada automaticamente.
- A compactação começa um pouco antes de a janela encher. Por isso a cor fica amarela a 70% e vermelha a 90% **do ponto de compactação**.
- Se o Claude Code não informar essa janela, o percentual volta a ser sobre a capacidade do modelo.

## Conta ativa

A faixa mostra a conta do Claude em uso, para você nunca misturar a conta pessoal com a corporativa:

- **👤 Pessoal** (planos Pro, Max, Free) ou **💼 Corporativa** (planos Team, Enterprise). O tipo vem do plano da assinatura; plano desconhecido aparece como **Conta Claude**, sem chute.
- Outros estados, sempre honestos: **Lendo conta…**, **Sem login**, **Conta via API** (uso por API ou terceiros, que o Cockpit não identifica) e **Não verificada** (a leitura falhou ou ficou velha, com mais de 10 minutos). Uma conta antiga nunca é mostrada como confirmada.
- No painel da engrenagem, o bloco **Tipo de conta** mostra: organização, plano, e-mail (mascarado, com botão *revelar*), há quanto tempo foi lida e *atualizar*.
- O painel só **orienta** como trocar de conta ou sair (`/logout` e `/login`). O Cockpit não faz login nem logout.

**Como funciona:** o Cockpit roda `claude auth status` (a própria CLI do Claude Code) no início da sessão, a cada 5 minutos (só se a leitura estiver velha), ao fim de cada resposta e logo depois de `/login` ou `/logout`. Não guarda tokens nem senhas e não envia o e-mail a ninguém.

**Limites:**

- No terminal, abra o Claude em uma **pasta de projeto**. Em pastas do sistema (como `C:\Windows\System32`) a leitura falha e a conta aparece como *Não verificada*.
- No VS Code, se não houver um `claude` no terminal, o Cockpit usa o que vem na própria extensão do Claude Code.
- No Windows, o `claude` instalado pelo npm é um atalho `.cmd`; o Cockpit tenta também por `cmd /c` automaticamente.
- A conta vale para todas as sessões abertas. Depois de trocar, reinicie as sessões.
- Não há foto da conta (a CLI não fornece).

## Visual novo do Claude no VS Code (importante ao reinstalar)

A extensão do Claude Code no VS Code tem um *visual novo*, ligado pela configuração `claudeCode.newLook`. Ele foi usado e aprovado com o Cockpit, e o layout da faixa foi ajustado para ele. Se você reinstalar o VS Code ou a extensão, ou usar outro computador, repita:

1. Abra as configurações do VS Code (`Ctrl+,`) e procure por `claudeCode.newLook`.
2. Marque a opção (ela só existe nas configurações de **usuário**; o padrão é desligada).
3. Rode **Developer: Reload Window** (`Ctrl+Shift+P`).

O que muda com ele ligado: os botões ficam sem moldura (a engrenagem no VS Code é a exceção e mantém a moldura, para não ganhar sublinhado), e o botão principal (ex.: *Submit Answer*) usa um tom neutro em vez do verde do tema. Isso é da extensão, não do Cockpit. Com a opção desligada, o Cockpit continua funcionando; só a aparência dos botões muda.

**Rótulo "From the cockpit plugin":** o texto pequeno acima da faixa no VS Code é colocado pela própria extensão em qualquer plugin e não dá para esconder.

## Instalação

### Pelo VS Code (recomendado)

1. No VS Code, abra a aba de extensões (`Ctrl+Shift+X` ou `Cmd+Shift+X`) e procure por **GNZ Cockpit**.

<p align="center">
  <img src="docs/img/search.png" alt="Busca por GNZ Cockpit na aba de extensões do VS Code" width="420">
</p>

2. Na página da extensão, deixe **Atualização Automática** marcada e clique em **Instalar**.

<p align="center">
  <img src="docs/img/extension-install.png" alt="Página da extensão com a opção Atualização Automática marcada e o botão Instalar" width="700">
</p>

3. Aparece um aviso perguntando se pode instalar o Cockpit no Claude Code. Clique em **Instalar**.
4. Recarregue a janela e abra uma conversa nova no Claude Code.

O Cockpit passa a aparecer também no terminal e no app desktop do mesmo computador.

**Com a Atualização Automática marcada, você não precisa fazer mais nada:** quando sai uma versão nova, o VS Code atualiza a extensão, e ela atualiza o Cockpit. Depois é só recarregar a janela.

### Pelo Claude Code

Se você não usa o VS Code, instale pelo prompt do Claude Code (terminal ou app desktop):

```
/plugin install cockpit --marketplace barbaragianazi/gnz-cockpit
```

Aceite adicionar o marketplace (`y`) e escolha o escopo (veja [Escolhendo o escopo](#escolhendo-o-escopo)). Depois reinicie a sessão.

Se preferir, faça em dois passos:

```
/plugin marketplace add barbaragianazi/gnz-cockpit
/plugin install cockpit@barbaragianazi-mods
```

### Instalação facilitada com IA

Prefere deixar o Claude fazer isso por você? Cole esta instrução em uma sessão do Claude Code:

```
Instale o plugin cockpit a partir do repositório https://github.com/barbaragianazi/gnz-cockpit, no escopo de usuário
```

O Claude roda os comandos de instalação por você. Quando terminar, reinicie a sessão para o painel aparecer.

### Escolhendo o escopo

O escopo define **onde** o plugin fica ativo:

| Escopo | Onde vale | Quando usar |
| --- | --- | --- |
| **Usuário** (`user`) ⭐ | Todos os seus projetos, no terminal, no VS Code e no app desktop | **Recomendado.** Instale uma vez e o painel aparece em toda sessão nova |
| Projeto (`project`) | Só naquele projeto, para todos que o usam | Quando a equipe quer o plugin em um repositório específico |
| Local (`local`) | Só você, só naquele projeto | Para testar em um projeto sem afetar os outros |

**Para o GNZ Cockpit, escolha o escopo de usuário:** é o único que faz o painel aparecer em todos os projetos sem reinstalar. Os outros dois exigem instalar de novo em cada projeto.

Como escolher:

- **Pelo menu interativo:** ao rodar `/plugin install ...`, o Claude Code pergunta o escopo. Selecione **user**.
- **Pela linha de comando**, com a opção `--scope` (o padrão já é `user`):

  ```
  claude plugin install cockpit@barbaragianazi-mods --scope user
  ```

## Atualização

Instalou pela extensão do VS Code, com a **Atualização Automática** marcada? Então o Cockpit já se atualiza sozinho. O que vem abaixo é para quem instalou pelo Claude Code.

Para atualizar na hora:

```
claude plugin update cockpit
```

### Atualização automática (recomendado)

Marketplaces de terceiros vêm com a atualização automática **desligada**. Ligue uma vez e o GNZ Cockpit passa a se atualizar sozinho a cada nova versão, no início da sessão seguinte:

1. No Claude Code, abra `/plugin`.
2. Vá até a aba de marketplaces e selecione `barbaragianazi-mods`.
3. Ative **Enable auto-update**.

## Remoção

Para remover o plugin:

```
claude plugin uninstall cockpit
```

Depois reinicie a sessão. Se você instalou em outro escopo, informe qual com `--scope`:

```
claude plugin uninstall cockpit --scope project
```

Para remover também o catálogo (marketplace) que foi adicionado na instalação:

```
claude plugin marketplace remove barbaragianazi-mods
```

Se só quiser desligar o painel por um tempo, sem desinstalar:

```
claude plugin disable cockpit
```

Para ligar de novo: `claude plugin enable cockpit`.

## Importante saber

- **Limites de 5h e semanal exigem assinatura.** Eles só aparecem para quem usa o Claude Code com uma assinatura (Pro, Max etc.). Sem assinatura, o Claude Code não informa esses limites e a barra mostra apenas **Sessão** e **Contexto** (a conta é identificada só para assinaturas).
- **"Aguardando":** logo no início de uma sessão, antes da primeira resposta, o Claude Code ainda não informou os limites e o contexto. A barra mostra "aguardando" até lá.
- **Não existe limite de tempo de sessão.** O tempo da sessão é só informativo; os limites de verdade são os de 5h e semanal.
- **Idioma:** os textos da barra estão em **português** e não há opção de idioma por enquanto. Para trocar, edite os rótulos em [`hooks/register.tsx`](hooks/register.tsx) ("Sessão", "Semanal", "Contexto") e em [`hooks/account.ts`](hooks/account.ts) (nomes da conta).
- **Emojis:** a aparência depende da fonte do seu ambiente. Se algum emoji ficar desalinhado, troque-o em `hooks/register.tsx`.

## Se a barra sumir

1. **Mande uma mensagem.** Depois de uma atualização do mod, ele recarrega ao fim do turno; a barra volta sozinha.
2. **Pesquisas do Claude Code:** enquanto o Claude Code mostra uma pesquisa de satisfação acima do prompt, a barra se esconde de propósito e volta quando ela some.
3. **Reinicie a sessão.** Feche e abra o Claude Code (ou o VS Code) de novo.
4. **Confira se está instalado e ativo:**
   ```
   claude plugin list
   claude plugin enable cockpit
   ```
5. **Ainda nada?** Abra uma issue neste repositório contando o ambiente (terminal, app desktop ou VS Code) e, se puder, um print.



## Licença

MIT. Veja [LICENSE](LICENSE).

---

<sub>Projeto independente, criado por Bárbara Gianazi. Não é afiliado, endossado nem mantido pela Anthropic. </sub>
