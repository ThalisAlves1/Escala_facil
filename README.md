# EscalaFácil

Monte a escala mensal de plantões da equipe de enfermagem: cadastre ou importe a equipe, preencha os turnos (um por vez ou em lote), revise a cobertura e imprima.

## Como usar

- **No navegador:** abra `outputs/escala-enfermagem.html`. Funciona sem internet, e os dados ficam salvos no próprio navegador.
- **No Windows:** execute `outputs/EscalaFacil-Windows.exe`. A escala abre no navegador e é salva automaticamente em `%LOCALAPPDATA%\EscalaFacil\Dados\escala.json`, com uma cópia da versão anterior em `escala-anterior.json`.

### Importar a equipe

Baixe o modelo pela própria página (ou use `outputs/modelo-equipe-escalafacil.xlsx`), preencha uma linha por profissional e importe o arquivo. Antes de gravar, a página mostra uma prévia e aponta os erros, como uma matrícula duplicada.

## Estrutura

| Caminho | Conteúdo |
|---|---|
| `outputs/` | Arquivos para distribuir: HTML, executável Windows e modelos de planilha |
| `work/EscalaFacilWindows.cs` | Código do executável (servidor local que salva em disco) |
| `work/*.mjs` | Scripts que geram as planilhas e embutem o logo e o modelo no HTML |
| `work/test-*.cjs` | Testes automatizados (Playwright) |
| `work/escalafacil-contrato-visual.md` | Requisitos visuais e de acessibilidade |

## Desenvolvimento

Requisitos: Node.js, Google Chrome e, na pasta `work/`, os pacotes `playwright` e `@oai/artifact-tool`.

```powershell
cd work; npm install --no-save --no-package-lock playwright; cd ..
node work/test-escala.cjs           # testa o HTML
powershell -ExecutionPolicy Bypass -File work\compilar-exe.ps1   # recompila os .exe após mudar o HTML
node work/test-escala-windows.cjs   # testa o executável (modo verificação)
```

Os testes gravam capturas de tela e um PDF em `work/` (ignorados pelo git).
