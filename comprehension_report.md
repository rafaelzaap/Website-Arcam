# ARCAM — Relatório independente de Compreensão

* **Modo:** EGM BRAINSTORM
* **Perspectiva:** Compreensão Goldfish, para o Elephant
* **Data:** 2026-11-30
* **Escopo:** analisar a hipótese e as lacunas de produto, UX e ergonomia de desenvolvimento. Nenhuma mudança de código foi implementada.

## Hipótese compreendida

O site institucional da ARCAM, hoje um React 18 estático, deve manter o código implantado e consultar o Google Drive no navegador ou por um serviço público intermediário. As imagens do hero devem vir de `FotosSite/Carousel`; as imagens históricas devem vir de `FotosSite/Memorias`. Visitantes podem ler essas imagens publicamente. Quando uma pessoa autorizada adicionar, remover ou trocar imagens no Drive, o site deve refletir a mudança sem novo deploy do React.

O objetivo é reduzir a dependência entre edição de conteúdo visual e publicação de código. Não está sendo proposto que visitantes escrevam no Drive.

## Como o sistema funciona hoje — fatos confirmados

- O `package.json` confirma React 18.2, `react-scripts` 5.0.1, build estático e publicação por `gh-pages -d build` (`package.json:5-23`).
- O `prebuild` executa `scripts/generate-carousel-config.js` antes do build (`package.json:16-23`).
- O script lê arquivos locais de `public/carousel` e `public/fotos`, filtra extensões de imagem, ordena por nome, calcula uma versão com `mtime` e tamanho e sobrescreve `config.json` (`scripts/generate-carousel-config.js:4-28`). Portanto, o manifesto atual é gerado em build; ele não é um catálogo consultado no Drive.
- `Hero.js` busca `/carousel/config.json` no runtime, transforma cada caminho relativo em URL sob `PUBLIC_URL` e usa um gradiente caso a carga falhe ou não haja imagens (`src/components/Hero.js:13-47`, `53-87`).
- `Fotos.js` busca `/fotos/config.json` no runtime, prefixa `PUBLIC_URL` aos caminhos, alterna a imagem a cada três segundos e deixa a galeria vazia em caso de erro (`src/components/Fotos.js:8-34`, `36-65`). A mensagem de vazio ainda instrui a pessoa a usar `public/fotos` (`src/components/Fotos.js:54-57`).
- O snapshot local contém 17 imagens em `public/carousel` e 61 em `public/fotos`; esses números são evidência do conteúdo versionado local, não uma exigência futura do Drive.
- Não foi encontrada dependência, código ou configuração do Google Drive no repositório. O README apenas descreve o site React e a integração EmailJS (`README.md:1-3`).
- O Git estava sem alterações rastreadas; havia um `concepts_brief.md` não rastreado preexistente, preservado por este trabalho. O presente relatório é separado.

## Fatos externos confirmados

- O Google Drive permite acesso de leitura por “qualquer pessoa com o link”, sem login, sujeito às políticas da conta ou organização. Isso torna o conteúdo público por design; não transforma a pasta em um endpoint de aplicação ([Google Drive — compartilhar e gerenciar acesso](https://support.google.com/drive/answer/7166529?hl=pt-BR)).
- A Drive API documenta a listagem de arquivos em uma pasta pública usando `files.list`, filtrando pelo ID da pasta em `parents`; a documentação também mostra API key para esse caso ([Drive API — listar arquivos](https://developers.google.com/workspace/drive/api/guides/search-files)).
- Para arquivos binários, a API expõe `webContentLink` como link de conteúdo no navegador, desde que o usuário tenha acesso para download. O campo não é o mesmo que o link visual da pasta e não existe para pastas ([Drive API — baixar e exportar](https://developers.google.com/workspace/drive/api/guides/manage-downloads), [recurso `files`](https://developers.google.com/workspace/drive/api/reference/rest/v3/files)).
- A Drive API documenta respostas 403 e 429 para permissões, limites e excesso de requisições; recomenda tratamento de erro e backoff ([Drive API — resolver erros](https://developers.google.com/workspace/drive/api/guides/handle-errors)).
- Uma API key usada no navegador deve ter restrições de aplicação por HTTP referrer e API; uma key pública não deve ser confundida com segredo ([Google Cloud — gerenciar API keys](https://docs.cloud.google.com/docs/authentication/api-keys)).

Esses fatos confirmam que a integração é possível em princípio. Eles não confirmam que as pastas, arquivos, permissões, CORS, URLs de conteúdo e quotas do projeto da ARCAM funcionarão no domínio real.

## Achados objetivos

### C1 — A estrutura textual do Drive não é um contrato técnico suficiente

**Severidade:** Blocker  
**Dimensão:** UX e ergonomia de desenvolvimento  
**Fricção:** `FotosSite/Carousel` e `FotosSite/Memorias` descrevem uma organização humana, mas não dizem como o cliente localizará essas pastas. Nomes podem se repetir, mudar ou existir em unidades diferentes. A listagem documentada usa `folderId`, não um caminho textual.

**Requisito ergonômico:** o contrato precisa registrar os IDs das pastas filhas — ou um ID raiz mais uma regra inequívoca de descoberta — e validar que cada ID aponta para a pasta esperada. Nome é rótulo editorial; ID é identidade operacional.

### C2 — “Carregar do Drive em runtime” ainda representa três arquiteturas diferentes

**Severidade:** Blocker  
**Dimensão:** UX e ergonomia de desenvolvimento  
**Fricção:** a hipótese não decide entre: (a) React chamar diretamente a Drive API; (b) React consumir um JSON público mantido por processo externo; ou (c) React chamar um endpoint intermediário que lista o Drive. Cada opção muda credenciais, CORS, cache, quotas, observabilidade e rollback.

**Requisito ergonômico:** antes da implementação, escolher uma fonte de catálogo e documentar um único contrato de resposta. A UI não deve saber se o item veio de arquivo local, Drive ou proxy.

### C3 — Público para visitantes não significa “URL de imagem pronta”

**Severidade:** Major  
**Dimensão:** UX e ergonomia de desenvolvimento  
**Fricção:** compartilhar uma pasta não prova que um visitante anônimo conseguirá listar seus filhos nem que cada arquivo fornecerá uma URL adequada para `<img>`. Download pode estar bloqueado; links podem exigir resource key; `webViewLink`, `webContentLink` e thumbnail não têm o mesmo uso.

**Requisito ergonômico:** o contrato deve distinguir `fileId`, nome, MIME type, versão, URL de conteúdo e erro de acesso. A prova de conceito deve ser executada em janela anônima no domínio publicado, não apenas autenticada na conta proprietária.

### C4 — A frescura da imagem está indefinida

**Severidade:** Major  
**Dimensão:** UX e ergonomia de desenvolvimento  
**Fricção:** “sem novo deploy” não informa se a troca deve aparecer em segundos, minutos ou no próximo carregamento após expiração de cache. O código atual usa um query parameter com `Date.now()` somente no manifesto local; isso não define cache para os binários remotos.

**Requisito ergonômico:** estabelecer SLA de atualização, TTL, estratégia de invalidação e comportamento de troca. `modifiedTime`, revisão ou versão do arquivo deve participar da URL lógica quando aplicável. Também é necessário distinguir “arquivo substituído mantendo ID” de “arquivo apagado e reenviado com novo ID”.

### C5 — A ordenação atual é conhecida, mas a futura não

**Severidade:** Major  
**Dimensão:** UX e ergonomia de desenvolvimento  
**Fricção:** o build atual ordena nomes com `localeCompare`. A Drive API pode retornar paginação e uma ordem que não representa a intenção visual. Sem regra, o hero pode mudar de sequência e a galeria histórica pode embaralhar a narrativa.

**Requisito ergonômico:** definir ordem determinística: prefixo numérico no nome, `createdTime`, `modifiedTime` ou manifesto editorial explícito. A mesma regra deve ser usada nos dois conjuntos, salvo decisão documentada.

### C6 — O comportamento de falha muda de “fallback visual” para “dependência de rede”

**Severidade:** Major  
**Dimensão:** UX e ergonomia de desenvolvimento  
**Fricção:** hoje o hero cai para gradiente e a galeria fica vazia. Com Drive, erros de quota, permissão, CORS, rede, arquivo inválido e resposta parcial terão causas diferentes, mas a UI atual não as distingue. A mensagem de `Fotos.js` ainda aponta para uma pasta local que deixaria de ser a fonte editorial.

**Requisito ergonômico:** especificar estados de carregamento, vazio, erro recuperável e catálogo parcialmente inválido. Definir se o site usa fallback local versionado, último catálogo válido ou apenas placeholder. O texto apresentado ao visitante deve falar de “galeria” e não de uma operação interna do desenvolvedor.

### C7 — O esquema atual é específico demais para caminhos locais

**Severidade:** Major  
**Dimensão:** UX e ergonomia de desenvolvimento  
**Fricção:** os manifests atuais são arrays de strings como `/fotos/nome.jpg?v=...`. `Hero.js` converte essa string em URL; `Fotos.js` concatena `PUBLIC_URL`. Um catálogo remoto com URLs absolutas, IDs, MIME e metadados não cabe nesse contrato sem uma camada de normalização. Alterar cada componente separadamente tende a criar dois comportamentos divergentes.

**Requisito ergonômico:** definir uma estrutura única, versionada e mínima, por exemplo `items[]` com `id`, `url`, `name`, `mimeType`, `version` e, se necessário, `alt` e `order`. O consumidor deve receber URLs prontas ou um objeto normalizado, nunca decidir como montar links do Drive.

### C8 — A solução direta no navegador expõe uma decisão de segurança e escala

**Severidade:** Major  
**Dimensão:** UX e ergonomia de desenvolvimento  
**Fricção:** chamadas diretas exigiriam uma credencial pública de API ou uma forma de acesso sem credencial. Uma API key pode ser visível no bundle e deve ser restringida por referrer; OAuth, service account ou credencial de escrita não podem ser publicados. Além disso, cada visitante pode gerar chamadas de listagem e downloads contra quotas do Drive.

**Requisito ergonômico:** documentar o modelo de credencial, restringir a key ao domínio e APIs necessárias, definir cache e medir carga por page view. Se o tráfego ou a confiabilidade exigida superar o uso casual, usar uma camada intermediária com cache e controle de erros.

### C9 — A política editorial e de privacidade está implícita

**Severidade:** Major  
**Dimensão:** UX e ergonomia de desenvolvimento  
**Fricção:** uma foto publicada no Drive será acessível a qualquer pessoa que obtenha o link. O requisito não define revisão, autorização de uso, dados pessoais visíveis, remoção urgente ou responsável por permissões. O Drive também pode revelar informações do proprietário em contexto de compartilhamento.

**Requisito ergonômico:** definir responsável editorial, checklist de publicação, política de remoção e proibição explícita de conteúdo restrito nas pastas públicas. “Público” precisa ser uma decisão de conteúdo, não apenas uma configuração técnica.

## Contra-argumentos fortes

1. **“O tráfego da ARCAM é pequeno; chamar a Drive API direto é suficiente.”** Pode ser verdade e reduz infraestrutura. É uma opção aceitável para a prova de conceito, desde que a key seja restrita e a carga anônima seja medida. Não elimina a necessidade de IDs, ordenação, cache e fallback.
2. **“Um endpoint intermediário cria complexidade desnecessária em um site estático.”** O argumento é válido. Ele adiciona um componente para manter, publicar e observar. A recomendação de endpoint só se justifica se a estabilidade, o controle de cache ou a proteção de quotas forem mais importantes que zero infraestrutura adicional.
3. **“Um JSON manual no Drive resolve tudo.”** É o caminho de menor código e pode ser suficiente para poucas atualizações. Porém, a exigência de que a estrutura de pastas seja a fonte editorial perde força: a pessoa passa a manter imagens e manifesto. Isso deve ser aceito explicitamente, não descoberto depois do primeiro arquivo esquecido.
4. **“Links públicos copiados do Drive são mais simples.”** Eles evitam a listagem da API, mas não descobrem novas imagens, não garantem ordenação e acoplam a aplicação à forma de compartilhamento. Servem como teste de carregamento de um arquivo, não como contrato de galeria.

## Riscos principais

| Risco | Consequência | Mitigação exigida |
|---|---|---|
| Pasta ou arquivo deixa de ser público | Hero/galeria quebrados para todos | teste anônimo, alerta e fallback |
| API key sem restrição | uso indevido e quota consumida por terceiros | restrição por domínio/API e monitoramento |
| Listagem sem cache | 403/429 ou latência variável | cache curto, backoff e limite de chamadas |
| URL de conteúdo muda ou expira | imagens antigas falham após catálogo ser salvo | gerar/renovar URLs e validar no carregamento |
| Ordem implícita | narrativa visual muda sem decisão editorial | regra de ordenação documentada |
| Reenvio cria novo ID | troca esperada não aparece ou item duplicado | tratar ID, nome e versão separadamente |
| Foto inadequada publicada | exposição de conteúdo ou pessoa sem autorização | governança editorial e remoção testada |
| Drive indisponível | página sem imagens ou experiência degradada | fallback local/último catálogo e estado claro |

## Requisitos mínimos antes de implementar

### Produto e operação

- Definir tempo máximo aceitável para uma alteração do Drive aparecer no site.
- Definir a regra de ordem e a ação esperada para arquivos sem ordem válida.
- Definir fallback para falha, catálogo vazio, item removido e erro parcial.
- Definir quem administra o Drive, o projeto Google Cloud e a revisão de conteúdo.
- Definir limites de quantidade, tamanho, dimensões, formato e peso total das imagens.

### Contrato técnico

- Fixar IDs de `Carousel` e `Memorias` ou uma descoberta determinística equivalente.
- Filtrar somente MIME types de imagem permitidos; rejeitar pastas, atalhos e arquivos incompatíveis.
- Retornar catálogo versionado e ordenado, com `id`, `name`, `mimeType`, `modifiedTime`/versão e URL de leitura.
- Manter o consumidor da UI independente do mecanismo de origem.
- Não publicar OAuth, service account, segredo ou permissão de escrita no bundle.
- Definir cache, backoff, limite de chamadas e observabilidade mínima.

### UX e acessibilidade

- Hero não deve bloquear o restante da página esperando o Drive.
- A falha do Drive deve ter fallback visual previsível.
- A galeria deve informar vazio/erro sem instruir o visitante a editar o repositório.
- A estratégia de `alt` deve ser definida: texto editorial por imagem ou indicação de imagem decorativa.

## Evidências necessárias para fechar a hipótese

1. **Identidade e permissão:** IDs reais de `FotosSite`, `Carousel` e `Memorias`; confirmação de que pastas e arquivos podem ser lidos sem login no domínio publicado.
2. **Listagem:** resposta real de `files.list` com filtro por pasta, paginação, MIME type, nome e data de alteração; confirmação da ordem observada.
3. **Conteúdo:** carregamento real de pelo menos uma imagem de cada pasta em `<img>` e em background do hero, incluindo arquivo grande e nome com acento/espaço.
4. **Mudanças:** adicionar, remover, renomear, substituir conteúdo mantendo o ID e apagar/reenviar criando novo ID; medir o tempo até cada mudança aparecer.
5. **Rede:** teste em anônimo, celular, navegador sem cache, rede lenta e domínio HTTPS real; registrar 403, 404, 429, CORS e redirecionamentos.
6. **Carga:** medir chamadas de API, tamanho do catálogo, bytes de imagens e comportamento com múltiplos carregamentos; comparar com quota e orçamento de latência aceitáveis.
7. **Resiliência:** bloquear temporariamente a API ou tornar uma imagem indisponível e verificar fallback, estado visual e recuperação.
8. **Editorial:** validar que a remoção de uma foto pública realmente revoga o acesso esperado e que não há dados pessoais ou conteúdo não autorizado.

## Direção recomendada

Adotar o Drive como origem editorial, mas definir antes um catálogo remoto estável e agnóstico à UI. Para produção, a direção preferível é um endpoint público somente leitura, com cache curto, que consulta as duas pastas por ID, filtra e ordena os arquivos e devolve URLs de leitura. Ele evita colocar credenciais administrativas no React e centraliza tratamento de quota, paginação, versões e erros.

Se o volume e o tráfego forem comprovadamente baixos, a primeira prova de conceito pode chamar diretamente a Drive API com uma API key restrita ao domínio. Isso deve ser tratado como validação da hipótese, não como decisão automática de produção. Se a equipe escolher o JSON manual, precisa aceitar explicitamente que a atualização sem deploy depende de manter um segundo artefato editorial.

O próximo passo correto é a prova de conceito anônima com IDs e arquivos reais. Só depois dela devem ser decididos o endpoint final, o fallback e a migração de `Hero.js`/`Fotos.js`. A hipótese sobrevive à análise, mas ainda não está suficientemente especificada para implementação segura.

## Limites desta análise

- Não houve alteração de código, build, deploy ou teste de runtime.
- Não foram fornecidos IDs, links ou permissões reais do Google Drive; portanto, o acesso anônimo e a estabilidade das URLs continuam não comprovados.
- A recomendação é arquitetural preliminar. Ela não prova que Apps Script, Cloud Run, uma Function ou outro provedor seja o melhor intermediário sem dados de tráfego, ownership e operação.
