# Stardew Valley Companion

[English](README.md) · **Português (Brasil)**

Um diário que abre por cima do Stardew Valley. Aperte **Ctrl+Shift+Tab** durante o jogo para ver o que
importa hoje, consultar algo e voltar para a fazenda. Funciona sem internet e não é um mod.

| Hoje | Mapa | Centro Comunitário |
| --- | --- | --- |
| ![Página Hoje com um aniversário e ideias de presente](docs/screenshots/pt-BR/today.png) | ![Mapa do vale no outono](docs/screenshots/pt-BR/map.png) | ![Conjuntos com os itens doados marcados](docs/screenshots/pt-BR/community-center.png) |
| **Busca** | **Pesca** | **Personagens** |
| ![Resultados da busca por abóbora](docs/screenshots/pt-BR/search.png) | ![Peixes disponíveis na estação](docs/screenshots/pt-BR/fishing.png) | ![Rotina da Leah no dia](docs/screenshots/pt-BR/character.png) |

## O que ele faz

- **Acompanha sua fazenda.** Lê do save a data, as doações ao Centro Comunitário e com quem você se casou.
- **Avisa o que tem hoje:** aniversários com ideias de presente, festivais, receitas da TV, a Carroça Viajante, o fim da estação.
- **Enciclopédia** de itens, receitas, plantações, peixes, lugares e personagens, com busca.
- **Mapa** do vale e da Ilha Gengibre, com lugares clicáveis.
- **Ajuda no planejamento:** peixes da estação, plantações mais lucrativas para plantar hoje, rotinas, lista de tarefas.
- **Português do Brasil e inglês**, com os nomes oficiais do jogo.

## Instalação

Você precisa do Windows 10 ou 11 (64 bits). É recomendado ter o Stardew Valley no mesmo computador: o app
usa os retratos, ícones e descrições dele. Foi feito com a versão 1.6.15.

1. Abra a [versão mais recente](../../releases/latest) e baixe o arquivo que termina em `_x64-setup.exe`.
2. Execute o arquivo. O Windows pode mostrar **"O Windows protegeu o computador"**, porque o instalador não
   tem uma assinatura digital paga. Se você o baixou desta página, escolha **Mais informações** e depois
   **Executar assim mesmo**.
3. Siga as etapas. A instalação vale só para o seu usuário e não pede permissão de administrador.
4. Abra o **Stardew Valley Companion** pelo menu Iniciar. Se o jogo estiver instalado, a arte e os textos
   são importados sozinhos em alguns segundos.
5. O app abre em inglês. Clique na engrenagem e, em **Language**, escolha **Português (Brasil)**.
6. Nas opções do jogo, use o modo **janela sem bordas** ou **janela**. Nada consegue aparecer por cima da
   tela cheia exclusiva.

Para conferir o download, compare o resultado de `Get-FileHash <arquivo>` no PowerShell com o
`SHA256SUMS.txt` da mesma versão.

**Atualizar:** o app avisa quando há uma versão nova e a instala quando você clica em **Atualizar**. Suas
configurações e anotações são mantidas.
**Desinstalar:** Configurações do Windows > Aplicativos. O jogo e seus saves nunca são alterados.

## Como usar

| Teclas | Ação |
| --- | --- |
| Ctrl+Shift+Tab | Mostrar ou esconder (pode ser trocado) |
| Ctrl+Shift+X | Deixar os cliques passarem para o jogo (pode ser trocado) |
| Ctrl+K | Buscar |
| Esc | Voltar e, depois, esconder |

Fechar a janela só a esconde. Para encerrar, clique com o botão direito no ícone da bandeja do Windows.

### Se algo estiver errado

- **A data está errada.** O jogo só salva quando você dorme, então uma fazenda recém-aberta só aparece
  depois da primeira noite. Escolha a fazenda em Configurações ou defina a data à mão. Convidados no
  multiplayer não têm save e sempre definem a data à mão.
- **Faltam retratos e ícones.** O jogo não foi encontrado. Informe a pasta em Configurações > Arte e textos
  do jogo e use Importar do jogo.
- **Um atalho não funciona ou atrapalha outro programa.** Os atalhos valem em todas as janelas. Troque-os em Configurações.
- **A hora não aparece.** Ela não fica no save, então o app não tem como saber.

## Privacidade

O app apenas lê os arquivos do jogo e seus saves, e nunca os altera. O que ele guarda fica em
`%APPDATA%\com.stardewcompanion.overlay`. O único uso da internet é perguntar ao
GitHub se há uma versão nova, o que pode ser desligado em Configurações. Nada sobre você ou sua fazenda é
enviado.

## Desenvolvimento

As instruções para compilar o projeto e publicar versões estão no [README em inglês](README.md#development).

## Licença

[MIT](LICENSE), para o código. Ela não cobre a arte do jogo nas capturas de tela.

---

Projeto de fã, não oficial e sem vínculo com a ConcernedApe. Stardew Valley e sua arte pertencem à
ConcernedApe. O app não inclui arte nem textos do jogo e os lê da sua própria cópia; aqui eles aparecem só
nas capturas de tela, que usam uma fazenda fictícia.
