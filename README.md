<h1 align="center">Claude Cockpit</h1>

<p align="center">
  <b>Pilote suas sessões sem tirar os olhos do prompt.</b>
</p>

<p align="center">
  <img src="docs/img/desktop-cores.png" alt="Claude Cockpit acima do prompt no app desktop do Claude Code" width="780">
</p>

Piloto não tira os olhos da pista, e o volante já traz tudo o que ele precisa saber. O Claude Cockpit faz o mesmo pelo seu Claude Code: põe o painel acima do prompt, com quanto falta para o limite de 5h reiniciar, quanto da semana você já gastou e se a conversa está perto de estourar o contexto. Em vez de digitar um comando para descobrir, **os dados ficam fixos na tela**, em uma única linha:

```
🕐 Sessão 9m   ⚡ 5h - Usados: 13%  ↻ 3h18   📅 Semanal - Usados: 3%  ↻ 5d15h   🧠 Contexto 11%
```

- ⏱️ **Atualiza sozinha.** A cada 30 segundos, sem você enviar mensagem: o tempo da sessão e as contagens de reinício (`↻`) andam em tempo real.
- 🚦 **Cores que avisam.** Azul, amarelo e vermelho mostram de relance se você está tranquilo ou perto do limite.
- 📐 **Se adapta à janela.** Uma linha quando há espaço, duas ou mais quando a janela é estreita.
- 🖥️ **Funciona onde você usa.** Terminal, app desktop e extensão do VS Code.
- 📦 **Largada em um comando.** [Veja como](#instalação).

## Como fica

### Cores por nível de uso

Na imagem do topo: 13% em azul, 75% em amarelo e 95% em vermelho.

### Em janelas estreitas

Quebra em duas linhas, sem partir nenhum bloco no meio:

<p align="center">
  <img src="docs/img/desktop-duas-linhas.png" alt="Barra em duas linhas no app desktop" width="560">
</p>

### Extensão do VS Code

<p align="center">
  <img src="docs/img/vscode.png" alt="Barra na extensão do VS Code" width="720">
</p>

### Terminal

<p align="center">
  <img src="docs/img/terminal.png" alt="Barra no terminal" width="900">
</p>

## O que cada item mostra

| Item | O que mostra |
| --- | --- |
| 🕐 Sessão | Há quanto tempo a sessão atual começou |
| ⚡ 5h | Percentual usado do limite de 5 horas e quando ele reinicia (`↻`) |
| 📅 Semanal | Percentual usado do limite semanal e quando ele reinicia (`↻`) |
| 🧠 Contexto | Quanto da janela de contexto já foi preenchida |

## Onde funciona

O Claude Cockpit funciona em todos os lugares onde você usa o Claude Code:

- 💻 **Terminal** (`claude`)
- 🖥️ **App desktop** do Claude Code
- 🧩 **Extensão do Claude Code no VS Code**

Em todos eles o painel é **responsivo**: ele se ajusta à largura da janela, então fica legível tanto em telas largas quanto em janelas estreitas. 

## Layout responsivo

A barra se adapta à largura disponível:

- **100 colunas ou mais:** tudo em uma linha.
- **De 78 a 99 colunas:** duas linhas (limites em cima; sessão e contexto embaixo).
- **Menos de 78 colunas:** um item por linha.

Os blocos nunca se partem no meio, e tudo fica centralizado. No VS Code, que não informa a largura real, os itens simplesmente quebram conforme o espaço, em pares quando possível.

## Cores

Os percentuais mudam de cor conforme o uso:

| Uso | Cor |
| --- | --- |
| abaixo de 70% | azul `#3b82f6` |
| de 70% a 89% | amarelo `#f59e0b` |
| 90% ou mais | vermelho `#ef4444` |

As cores e os limites ficam em [`hooks/format.ts`](hooks/format.ts) (`COLORS` e `LEVELS`).

## Instalação

No prompt do Claude Code (terminal, app desktop ou VS Code):

```
/plugin install cockpit --marketplace barbaragianazi/cockpit
```

Aceite adicionar o marketplace (`y`) e escolha o escopo (veja [Escolhendo o escopo](#escolhendo-o-escopo)). Depois reinicie a sessão.

Se preferir, faça em dois passos:

```
/plugin marketplace add barbaragianazi/cockpit
/plugin install cockpit@barbaragianazi-mods
```

### Instalação facilitada com IA

Prefere deixar o Claude fazer isso por você? Cole esta instrução em uma sessão do Claude Code:

```
Instale o plugin cockpit a partir do repositório https://github.com/barbaragianazi/cockpit, no escopo de usuário
```

O Claude roda os comandos de instalação por você. Quando terminar, reinicie a sessão para o painel aparecer.

### Escolhendo o escopo

O escopo define **onde** o plugin fica ativo:

| Escopo | Onde vale | Quando usar |
| --- | --- | --- |
| **Usuário** (`user`) ⭐ | Todos os seus projetos, no terminal, no VS Code e no app desktop | **Recomendado.** Instale uma vez e o painel aparece em toda sessão nova |
| Projeto (`project`) | Só naquele projeto, para todos que o usam | Quando a equipe quer o plugin em um repositório específico |
| Local (`local`) | Só você, só naquele projeto | Para testar em um projeto sem afetar os outros |

**Para o Claude Cockpit, escolha o escopo de usuário:** é o único que faz o painel aparecer em todos os projetos sem reinstalar. Os outros dois exigem instalar de novo em cada projeto.

Como escolher:

- **Pelo menu interativo:** ao rodar `/plugin install ...`, o Claude Code pergunta o escopo. Selecione **user**.
- **Pela linha de comando**, com a opção `--scope` (o padrão já é `user`):

  ```
  claude plugin install cockpit@barbaragianazi-mods --scope user
  ```

## Atualização

Para atualizar na hora:

```
claude plugin update cockpit
```

### Atualização automática (recomendado)

Marketplaces de terceiros vêm com a atualização automática **desligada**. Ligue uma vez e o Claude Cockpit passa a se atualizar sozinho a cada nova versão, no início da sessão seguinte:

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

- **Limites de 5h e semanal exigem assinatura.** Eles só aparecem para quem usa o Claude Code com uma assinatura (Pro, Max etc.). Sem assinatura, o Claude Code não informa esses limites e a barra mostra apenas **Sessão** e **Contexto**.
- **"Aguardando dados":** logo no início de uma sessão, antes da primeira resposta, o Claude Code ainda não informou os limites e o contexto. A barra mostra "aguardando dados" até lá.
- **Não existe limite de tempo de sessão.** O tempo da sessão é só informativo; os limites de verdade são os de 5h e semanal.
- **Idioma:** os textos da barra estão em **português** e não há opção de idioma por enquanto. Para trocar, edite os rótulos em [`hooks/register.tsx`](hooks/register.tsx) ("Sessão", "Usados", "Semanal", "Contexto").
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
