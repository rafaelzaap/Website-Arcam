# Relatório independente — imagens em runtime via Google Drive

* **Destinatário:** Elephant
* **Data:** 2026-11-30
* **Modo:** EGM BRAINSTORM
* **Persona:** Codebase Details
* **Escopo:** análise estática do código existente; nenhuma implementação foi feita.

## Resumo executivo

A hipótese resolve uma necessidade real — atualizar imagens sem publicar um novo bundle —, mas não é uma troca simples de `public/` por URLs do Drive. O código atual tem um contrato local de manifestos, falhas silenciosas e fallback assimétrico. Recomendo manter o Google Drive como origem editorial apenas se houver um catálogo runtime bem definido, uma camada de adaptação e fallback local; não recomendo fazer `Hero.js` e `Fotos.js` consumirem diretamente a interface ou links copiados de pastas do Drive.

## Fatos confirmados no código

- O projeto usa React 18.2, `react-scripts` 5.0.1 e publicação estática via `gh-pages` (`package.json:18-21`).
- O deploy executa `npm run build`; o `prebuild` executa `scripts/generate-carousel-config.js` (`package.json:18-21`). O script enumera arquivos locais em `public/carousel` e `public/fotos`, filtra extensões de imagem e grava arrays JSON com caminhos locais, `mtime` e tamanho como versão (`scripts/generate-carousel-config.js:4-24`).
- `Hero.js` busca `./carousel/config.json` em runtime e transforma cada item em caminho relativo ao site. Se o manifesto falhar, testa somente `foto1.jpg` a `foto4.jpg` no diretório local (`src/components/Hero.js:16-40`).
- `Fotos.js` busca `./fotos/config.json`, aceita um array e usa seus valores diretamente como caminhos relativos. Em falha, deixa a galeria vazia; não há fallback remoto/local equivalente (`src/components/Fotos.js:9-23`, `43-63`).
- Os componentes não tratam URLs absolutas. Um item `https://...` seria prefixado por `PUBLIC_URL`, quebrando o endereço; o contrato remoto precisa ser normalizado antes de chegar ao JSX (`Hero.js:21`, `Fotos.js:47`, `63`).
- Não há integração com Google, Drive, catálogo remoto, timeout, `AbortController`, `onError` de imagem, telemetria ou retry identificável no código pesquisado.
- A árvore local contém 17 imagens de carousel, total aproximado de 13,46 MiB, com uma imagem de aproximadamente 7,08 MiB; contém 61 imagens históricas, aproximadamente 5,31 MiB. O maior arquivo do hero já é um risco de carregamento, independentemente do provedor.
- O deploy é deliberadamente controlado por `deploy.bat`: exige `master`, checkout limpo, `git pull --ff-only`, `npm ci` e publicação do build (`deploy.bat:17-64`). Isso confirma que a mudança proposta é para evitar publicação de conteúdo, não para alterar o modelo atual de entrega do bundle.
- A única suíte de teste encontrada é `src/App.test.js`; ela aparenta estar desatualizada, pois importa `../../App` e procura “learn react”, enquanto o aplicativo atual não usa esse texto. Não há teste de manifesto, carregamento de imagem, fallback ou origem externa.

## Achados objetivos

### Major — o contrato de dados atual é incompatível com o Drive

Hoje os manifestos são arrays de strings como `/carousel/nome.jpg?v=...`. A API ou um catálogo do Drive tende a retornar `id`, `name`, `mimeType`, `modifiedTime` e uma URL de conteúdo. Inserir esses objetos ou URLs absolutas diretamente nos componentes quebra o resolver atual. A primeira decisão deve ser um contrato agnóstico de origem, por exemplo: item normalizado com `src`, `name`, `version` e, se necessário, `alt` e `order`.

### Major — o catálogo não pode depender apenas do nome visual da pasta

`FotosSite/Carousel` e `FotosSite/Memorias` são bons nomes editoriais, mas não são identidade técnica suficiente: podem existir nomes duplicados, movimentação de pastas e mudanças de permissão. O catálogo deve usar IDs fixos das duas pastas e tratar o caminho textual como convenção humana.

### Major — a galeria pode desaparecer sem diagnóstico

`Fotos.js` captura qualquer erro e apresenta estado vazio. Uma falha de API, CORS, permissão, quota ou URL inválida será indistinguível de “não existem fotos”. O hero possui um fallback local, mas também não trata erro de cada imagem já listada. Isso cria dois comportamentos operacionais diferentes para a mesma dependência.

### Major — `Date.now()` não é estratégia de atualização controlada

Os dois manifestos locais são buscados com query string variável em cada carregamento. Isso força uma nova consulta ao catálogo e, no desenho remoto, pode impedir cache útil ou aumentar chamadas à API. A atualização precisa de política explícita: TTL, `ETag`/`Last-Modified`, versão do catálogo ou cache curto no endpoint intermediário.

### Major — Drive introduz dependência pública e operacional fora do deploy

Mover imagens para Drive elimina o deploy de conteúdo, mas transforma permissões, IDs, quota, links de download, latência e cache do Drive em parte do caminho crítico do site. Qualquer pessoa que possa alterar ou remover arquivos publicados passa a ter capacidade de alterar a experiência pública sem revisão de código.

### Nit — ordenação e metadados não estão definidos para a nova origem

O script local ordena alfabeticamente. O contrato do Drive precisa exigir ordenação determinística — por nome, prefixo numérico ou manifesto explícito — e definir `alt`, tipos aceitos, arquivos ocultos/duplicados e tratamento de nomes iguais.

## Contra-argumentos

- **“As pastas são públicas, então basta usar a URL da pasta.”** Uma página visual do Drive não é um catálogo JSON estável. Para descoberta automática, é necessário um catálogo próprio ou uma chamada à Drive API com IDs e filtros.
- **“Uma API key resolve.”** Ela pode viabilizar leitura pública em um cenário restrito, mas fica exposta no bundle e precisa de restrição por HTTP referrer, quota monitorada e prova de que a origem publicada consegue listar e baixar os arquivos. Credencial OAuth ou service account não pode ir para o React.
- **“Sem deploy compensa a complexidade.”** Só se a disponibilidade do Drive, a propagação de cache e o fallback forem aceitáveis. Caso contrário, o site ganha independência editorial e perde previsibilidade operacional — uma troca ruim para uma página institucional.
- **“As imagens são poucas.”** O catálogo é pequeno, mas o tráfego é multiplicado por visitantes anônimos. A listagem e os downloads precisam ser medidos; tamanho de arquivo, especialmente no hero, continua sendo problema de performance.

## Requisitos mínimos

1. Pastas públicas e estáveis, com IDs fixos para `Carousel` e `Memorias`; somente imagens permitidas.
2. Catálogo runtime com schema versionado, URLs de imagem válidas, ordenação determinística, versão por arquivo e filtragem de MIME/extensão.
3. Resolver de origem separado dos componentes; `Hero` e `Fotos` devem receber itens normalizados, não conhecer detalhes da Drive API.
4. Fallback local ou último catálogo válido, estado vazio somente quando confirmado, timeout e tratamento por imagem quebrada.
5. Política de cache definida e testada; evitar invalidação indiscriminada por `Date.now()`.
6. Nenhuma credencial administrativa no bundle; se houver API key pública, restrição por origem e limites monitorados.
7. Telemetria mínima: falha de listagem por coleção, latência, quantidade de itens, falha de imagem e uso do fallback, sem registrar dados pessoais desnecessários.
8. Limite de tamanho/dimensão e compressão para novas imagens; o arquivo local de aproximadamente 7 MiB no hero não deve virar padrão editorial.
9. Critérios de publicação: uma foto pública no Drive é conteúdo público do site; a permissão e a autorização de uso devem ser responsabilidade explícita do editor.

## Evidências necessárias antes de implementar

1. Criar exatamente `FotosSite/Carousel` e `FotosSite/Memorias`, obter os IDs e publicar duas ou três imagens de teste em cada uma.
2. A partir da origem real do site, comprovar listagem anônima, CORS, paginação, filtros e retorno de metadados. A documentação oficial da Drive API usa `files.list` com a consulta `'<folderId>' in parents and trashed = false`; isso é uma direção técnica, não prova de que a configuração pública planejada já funciona.
3. Comprovar que a URL de conteúdo retorna a imagem com `Content-Type` apropriado, sem login interativo, em desktop e celular, incluindo redirects e cache.
4. Adicionar, substituir e remover arquivos; medir o tempo até a alteração aparecer em uma nova visita e em uma visita com cache.
5. Simular API indisponível, quota excedida, pasta sem permissão e uma imagem removida; comprovar fallback e mensagem operacionalmente distinguível de “zero fotos”.
6. Fazer um teste de carga pequeno com listagem e imagens, registrando latência e respostas `403`/`429`. A documentação atual do Drive lista custos de quota para `files.list` e downloads e recomenda backoff para limites; o orçamento real precisa ser medido no projeto utilizado.
7. Criar testes de componente para manifestos locais/remotos, URLs absolutas, ordenação, erro parcial e fallback; corrigir ou substituir o teste legado de `App.test.js` antes de tratar a integração como coberta.

## Direção recomendada

Aprovar a hipótese apenas de forma condicional: Google Drive pode ser a origem editorial, mas o React não deve consumir diretamente a semântica do Drive. A direção preferida é um pequeno catálogo intermediário ou manifesto público versionado, com IDs fixos das pastas, cache curto, ordenação e normalização; `Hero.js` e `Fotos.js` continuam dependentes de um contrato simples de imagens e mantêm fallback local durante a transição.

Se a prova de conceito mostrar que o acesso direto anônimo atende CORS, cache, quota e disponibilidade para o tráfego esperado, a camada intermediária pode ser reduzida a um adaptador de catálogo com API key restrita. Se qualquer um desses pontos falhar, a alternativa mais segura é storage/CDN próprio ou sincronização automatizada para os assets estáticos. O critério não deve ser “consegue abrir um link”, e sim “o site continua utilizável quando o Drive está lento, desconfigurado ou temporariamente indisponível”.

## Limites desta análise

Nenhum arquivo de código foi alterado, nenhum deploy foi executado e não foram realizados testes de navegador, CORS, Drive, quota ou runtime. O `concepts_brief.md` não rastreado já existente foi preservado sem modificação.

### Evidência externa consultada

- [Google Drive API — pesquisar arquivos e pastas](https://developers.google.com/workspace/drive/api/guides/search-files)
- [Google Drive API — recurso `files`](https://developers.google.com/workspace/drive/api/reference/rest/v3/files)
- [Google Drive API — quotas e limites](https://developers.google.com/workspace/drive/api/guides/quotas)
