# Checklist EGM — Catálogo intermediário de imagens do Google Drive

**Escopo aprovado:** opção 2 — o site React consome um catálogo público somente leitura servido por um intermediário, enquanto o Google Drive permanece como origem editorial.

**Branch planejada:** `codex/google-drive-catalogo-intermediario`

**Baseline:** commit `96d1f20dbc546905487445bf3022832cacf677f0`; branch inicial `master`; working tree continha somente os oito relatórios/checklist EGM não rastreados. Preservados nesta branch.

**Spec Review Status:** Findings Goldfish accepted for implementation. The concrete intermediary for this branch is a Google Apps Script Web App, with no Drive write credential in the React bundle.

**Diff Review Status:** Six Goldfish findings applied: Apps Script error envelope, lixeira, allowlist fechada/snapshot, limites de itens/ordenação, seleção determinística e rejeição de snapshots futuros.

## Tarefas de implementação

- [x] Definir o contrato versionado do catálogo público, com JSON Schema, exemplos de sucesso não vazio/vazio/erro, tipos, códigos HTTP, semântica de `version`, limites, validade e `Cache-Control`; itens com `src`, `name`, `version`, `order` e `alt`, sem credenciais administrativas.
- [x] Criar o adaptador/intermediário somente leitura para as pastas fixas `Carousel` (`1VQWYdGvs4VsAdTL_NnlpEY_ht3qtVvuY`) e `Memorias` (`1DwMMz5YGAM6ureYFoTSqyrHwGxcDLsSN`), filtrando imagens, lixeira, subpastas, paginação, ordenação determinística e limites.
- [x] Criar, publicar e documentar o Web App Google Apps Script como intermediário público somente leitura, com configuração server-side dos IDs, limites, logs sem segredos e resposta JSON/JSONP. Publicação validada na versão 1; URL configurada em `.env.local` (arquivo ignorado pelo Git).
- [x] Centralizar em um loader compartilhado a consulta ao catálogo, timeout/cancelamento, validação do schema, allowlist de HTTPS/host, limites de metadados e a máquina de fallback: catálogo remoto válido não vazio → catálogo remoto válido vazio encerra a cadeia → falha usa último catálogo remoto válido dentro do TTL → manifesto local → coleção vazia.
- [x] Persistir somente snapshots remotos validados, limitados por schema, com `catalogVersion`, timestamp e TTL/stale-if-error máximo; catálogo remoto vazio é persistido como estado editorial válido.
- [x] Adaptar [Hero.js](D:/Estudos/Workspace/SiteArcam/my-app/src/components/Hero.js:10) para consumir itens normalizados e aceitar URLs remotas sem prefixá-las.
- [x] Adaptar [Fotos.js](D:/Estudos/Workspace/SiteArcam/my-app/src/components/Fotos.js:3) para consumir itens normalizados e aceitar URLs remotas.
- [x] Preservar [generate-carousel-config.js](D:/Estudos/Workspace/SiteArcam/my-app/scripts/generate-carousel-config.js:1) e os manifestos locais como fallback estrutural; remover as 78 imagens locais após validar o catálogo do Drive.
- [x] Adicionar configuração pública não secreta em `.env.example`; nenhum OAuth, service account ou credencial de escrita foi incluído no bundle.
- [x] Adicionar testes para schema/normalização, URL absoluta, sucesso com itens, sucesso vazio sem fallback, erro, snapshot dentro/fora do TTL, fallback local e host/protocolo inválido.
- [x] Corrigir o teste legado que referenciava `../../App` e substituir a asserção obsoleta por um smoke test da página ARCAM.
- [x] Atualizar [README.md](D:/Estudos/Workspace/SiteArcam/my-app/README.md:1) e [image-catalog-contract.md](D:/Estudos/Workspace/SiteArcam/my-app/docs/image-catalog-contract.md:1) com contrato operacional e publicação do Apps Script.

## Validação empírica obrigatória

- [x] Confirmar que o intermediário consegue listar anonimamente as duas pastas reais e retorna somente imagens válidas: resposta publicada retornou 17 itens em `carousel` e 61 em `memorias`, todos com URL HTTPS de imagem, `name`, `version`, `order` e `alt`.
- [x] Confirmar que URLs de imagem carregam diretamente e no React local: uma URL `lh3.googleusercontent.com` abriu como imagem, o `<img>` da galeria carregou com dimensões reais e o carrossel recebeu backgrounds remotos.
- [ ] Validar adição, remoção, substituição e ordenação de imagens sem novo deploy do React.
- [ ] Simular catálogo vazio, erro de rede, 403/404/429/5xx, schema inválido e imagem individual quebrada; verificar fallback e estado vazio correto.
- [x] Executar build, testes automatizados e verificação de runtime desktop contra o Web App publicado. A branch local consumiu o catálogo remoto via CORS sem erros de console e carregou 61 Memórias/17 backgrounds; mobile ainda não foi testado.

## Verificações executadas nesta etapa

- `npm test -- --watchAll=false --runInBand`: passou, 2 suítes e 10 testes. Permanecem avisos preexistentes de `Footer.js`, React Testing Library/JSDOM e áudio HTML.
- `npm run build`: passou; o gerador encontrou 17 imagens em `carousel` e 61 em `fotos`. Permanecem avisos preexistentes de acessibilidade em `Footer.js` e de Browserslist/Node.
- `Get-Content scripts/google-drive-catalogo.gs -Raw | node --check --input-type=commonjs -`: passou como verificação sintática JavaScript; APIs `DriveApp`/`ContentService` não foram exercitadas localmente.
- Publicação e consulta real do Apps Script foram executadas; a versão 2 responde com URLs `lh3.googleusercontent.com`, e o React local consumiu o catálogo via CORS sem erros. Uma imagem abriu diretamente e outra carregou no `<img>` com dimensões reais. O domínio público ainda está na versão anterior, com assets relativos em `/carousel` e `/fotos`; quota, cache, mobile e alteração editorial sem deploy ainda não foram comprovados nesse domínio.

## Riscos e decisões pendentes

- `[x]` O provedor foi confirmado como Google Apps Script Web App, publicado para qualquer pessoa, executando como `rafael.zaap@gmail.com`, com leitura das duas pastas reais.
- `[x]` CORS foi comprovado no React local; o redirect do Web App para `script.googleusercontent.com` e o carregamento direto de uma imagem foram comprovados. Quota e política de cache do Google permanecem dependentes do serviço e não são garantíveis por um teste pontual.
- `[⚠️ UNVERIFIED]` O limite aceitável entre uma alteração no Drive e sua exibição no site ainda não foi informado; adotar TTL de 5 minutos como hipótese explícita e documentar o impacto.
- `[⚠️ UNVERIFIED]` Ainda falta publicar esta branch no domínio real para comprovar alteração editorial sem novo deploy do site; a publicação do Apps Script já está pronta e separada do deploy React.
- Conteúdo público pode conter rostos, EXIF ou documentos visíveis; a revisão editorial/privacidade permanece responsabilidade do publicador.
- As imagens locais foram removidas por autorização explícita; as pastas do Drive permanecem como origem editorial.

## Exclusões aceitas

- Não criar painel administrativo no site.
- Não permitir upload pelo visitante.
- Não migrar as imagens para storage/CDN próprio.
- Não criar upload pelo visitante nem transformar o Drive em backup; o Drive é a origem editorial das imagens.

---

### 🔍 Assumption Lifecycle Legend:

- `[⚠️ UNVERIFIED]`: contrato externo ou operacional que requer evidência antes de ser tratado como garantido.
- `[⏳ ACK]`: hipótese reconhecida e aceita temporariamente, com teste empírico obrigatório agendado.
