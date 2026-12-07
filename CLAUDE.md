# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Projeto

EscalaFácil: gerador de escala mensal de plantões de enfermagem. Toda a interface, os textos e os testes estão em português (pt-BR). Mantenha esse idioma em UI, mensagens de erro e asserts.

Não há `package.json`, build script nem CI. `work/node_modules/` está no `.gitignore` e precisa ser instalado à mão (`playwright`, e `@oai/artifact-tool` para os scripts de planilha).

## Arquitetura

O produto é **um único HTML autocontido**, `outputs/escala-enfermagem.html` (~400 KB, CSS + JS inline, sem requisições externas; o teste falha se houver qualquer `http(s)`). Ele roda de dois jeitos:

1. **Arquivo local no navegador**: dados ficam em `localStorage` sob a chave `escala-enfermagem-v1`. Se o conteúdo salvo não passar em `validateData`, a página guarda o texto original em `escala-enfermagem-v1-ilegivel` antes que o próximo salvamento o sobrescreva.
2. **Dentro do `.exe` Windows** (`work/EscalaFacilWindows.cs`): o C# embute o HTML como recurso `EscalaFacil.html`, sobe um `HttpListener` em `127.0.0.1:<porta aleatória>/app/<segredo de 64 hex>/` e abre o navegador. Antes de servir, troca o marcador vazio `<script id="desktop-state" type="application/json"></script>` pelo estado salvo. O HTML detecta esse modo (`desktopState` + `http:` + `127.0.0.1`) e grava via `PUT <rota>database` com cabeçalhos `X-EscalaFacil: database`, `Origin` igual ao host e `If-Match` (ETag SHA-256). Revisão divergente → 412. Dados em `%LOCALAPPDATA%\EscalaFacil\Dados\escala.json`, com backup em `escala-anterior.json` (troca atômica via `File.Replace`). Um mutex impede uma segunda instância, que só reabre a sessão de `sessao.txt`.
   - Compilado com `#define VALIDATION`, o exe vira `work/EscalaFacil-Verificacao.exe`: recebe a pasta de dados em `argv[0]`, imprime a URL no stdout e encerra ao fechar o stdin. É o que `test-escala-windows.cjs` usa.

Se você mudar o marcador `desktop-state`, o contrato do `PUT` ou os IDs `#escala-facil-logo` / `#team-template-source`, ajuste o HTML, o C# e os scripts juntos.

### Recursos embutidos

`work/embutir-logo-e-planilha.mjs <logo.png>` reescreve o HTML in place: põe o logo como data URI em `#escala-facil-logo` e o modelo `outputs/modelo-equipe-escalafacil.xlsx` em base64 dentro de `#team-template-source`. Rode depois de alterar o modelo de planilha. Use um logo pequeno (o atual tem 600×200 px, ~100 KB): ele entra duas vezes no HTML, no cabeçalho e dentro do modelo. O teste confere que o modelo baixado pela página é byte a byte igual ao arquivo em `outputs/`.

### Planilhas (`@oai/artifact-tool`)

- `work/planilha-equipe.mjs <logo.png>` gera o modelo de importação da equipe (aba `Equipe`, dados a partir da linha 9, colunas B–K).
- `work/fixture-roster.mjs` gera as fixtures `work/planilha-importacao-exemplo.xlsx` e `work/planilha-importacao-invalida.xlsx` (esta com matrícula duplicada).

## Comandos

Rode tudo a partir da raiz do repositório (os scripts usam caminhos relativos `outputs/` e `work/`). Os testes usam o Chrome instalado em `C:/Program Files/Google/Chrome/Application/chrome.exe`.

```powershell
node work/test-escala.cjs           # teste E2E do HTML (Playwright, headless)
node work/test-escala-windows.cjs   # teste do servidor local via EscalaFacil-Verificacao.exe
node work/fixture-roster.mjs        # regenera as fixtures .xlsx
node work/embutir-logo-e-planilha.mjs <logo.png>
powershell -ExecutionPolicy Bypass -File work\compilar-exe.ps1   # recompila os dois .exe com o HTML atual
```

Instale o Playwright com `npm install --no-save --no-package-lock playwright` dentro de `work/` (ele usa o Chrome já instalado, sem baixar navegador).

Não há runner de testes: cada arquivo é um script único com `node:assert`; para isolar um caso, comente ou edite o trecho no próprio script.

Cada `.exe` carrega uma cópia do HTML. **Depois de qualquer mudança no HTML, rode `compilar-exe.ps1` antes do teste Windows**, senão o teste e os usuários do Windows ficam com a página antiga. Os testes geram capturas e um PDF em `work/`, que estão no `.gitignore`.

## Requisitos visuais

`work/escalafacil-contrato-visual.md` é o contrato de UI: telas de verificação 1440×900, 768×900, 375×900 e 320×900, sem rolagem horizontal na página, foco visível e navegação por teclado, além dos estados exigidos (importação, equipe vazia, busca sem resultados, erro de importação, desfazer). Respeite-o ao mexer no layout.
