# Relatório Goldfish — imagens públicas do Google Drive em runtime

## Conclusão

A hipótese é viável, mas não está pronta para implementação. O principal risco não é React: é a ausência de um contrato remoto executável e de uma política operacional para diferenciar coleção vazia, resposta inválida, indisponibilidade do Drive e imagens individuais inacessíveis. Sem essas definições, a mesma falha pode apagar visualmente o carrossel/galeria ou servir dados antigos sem que ninguém saiba.

Recomendação: aprovar apenas uma fase de desenho/POC do carregador remoto, mantendo os assets locais como fallback empacotado. O rollout só deve ocorrer depois de um endpoint público de leitura, contrato versionado, cache persistente de última coleção válida, kill switch e testes automatizados dos quatro estados de origem.

## Fatos observados

- `src/components/Hero.js:16-24` busca somente `PUBLIC_URL/carousel/config.json`; `src/components/Fotos.js:11-16` busca somente `PUBLIC_URL/fotos/config.json`.
- `scripts/generate-carousel-config.js:6-28` varre os diretórios locais e sobrescreve os dois manifestos durante `prebuild` (`package.json:16-23`). Não há integração com Google Drive no repositório.
- Os manifestos atuais são arrays de strings relativas, por exemplo `/carousel/...` e `/fotos/...`; o gerador acrescenta `encodeURIComponent` e uma versão baseada em `mtimeMs`/tamanho (`scripts/generate-carousel-config.js:12-23`).
- `Hero.js:20-22` sempre prefixa `PUBLIC_URL` aos itens. `Fotos.js:47` e `Fotos.js:63` também concatenam `PUBLIC_URL`. URLs absolutas do Drive não são compatíveis com o contrato atual.
- O `Hero` trata lista vazia ou resposta não aproveitável como fallback para quatro nomes fixos (`Hero.js:19-47`); esses nomes não correspondem à coleção local observada, que contém `foto3.jpg` e outros arquivos.
- `Fotos.js` aceita array vazio como galeria vazia, mas, em falha, apenas permanece com o estado inicial vazio (`Fotos.js:18-20`). Não existe persistência da última coleção remota válida.
- A única suíte atual não inicia: `npm test -- --watchAll=false --runInBand` falha em `src/App.test.js:2` por `Cannot find module '../../App'`; nenhum teste foi executado.

## Achados

### [Blocker] Contrato de transporte e URL remoto indefinidos

- **Dimensão:** Migração e compatibilidade retroativa.
- **Risco:** o implementador ainda precisa decidir se o navegador consulta diretamente a API do Drive, um manifesto público intermediário ou outro proxy. Também precisa decidir formato, paginação, ordenação, campos, MIME types, IDs de pasta, CORS e forma estável de entrega da imagem.
- **Evidência:** o contrato atual é apenas `string[]` de caminhos relativos; a concatenação em `Hero.js:21` e `Fotos.js:47` quebra uma URL `https://...`.
- **Requisito:** definir antes do código um contrato versionado, por exemplo um manifesto público com `schemaVersion`, coleção identificada (`carousel`/`memorias`), itens ordenados e URL de imagem já consumível pelo navegador. Definir explicitamente se URLs absolutas são permitidas, como são normalizadas e como nomes com espaço, acento e query string são tratados.

### [Major] “Sem segredo no frontend” não resolve acesso ao Drive

- **Dimensão:** Rollout e compatibilidade operacional.
- **Risco:** uma consulta direta pode depender de API key pública, CORS, quota e regras de compartilhamento; links de visualização do Drive não são automaticamente URLs de imagem estáveis. Uma chave pública pode ser extraída e abusada, mesmo não sendo segredo.
- **Contraponto:** um endpoint/manifesto público intermediário reduz a lógica no React, mas adiciona um componente operacional que precisa de publicação, cache, limites e monitoramento. “Sem deploy do site” não significa “sem atualização de infraestrutura”.
- **Requisito:** escolher uma única arquitetura de leitura e documentar identidade pública, permissões, quota, CORS, limite de itens, timeout e comportamento quando um arquivo deixa de ser público. Fazer uma POC contra uma pasta pública real antes de comprometer a implementação.

### [Major] A política de fallback não existe no código nem define o cache

- **Dimensão:** Migração e compatibilidade retroativa.
- **Risco:** “última coleção remota válida” exige persistência no navegador (por exemplo, `localStorage`/IndexedDB) ou um cache intermediário. Não está definido se coleção vazia também é persistida como válida; pela premissa apresentada, deve ser, caso contrário “vazio é sucesso” vira uma regra inconsistente.
- **Requisito:** especificar a máquina de estados: resposta válida com itens → substitui e persiste; resposta válida vazia → substitui por vazio e persiste; erro, timeout, schema inválido ou acesso negado → usa última coleção válida, inclusive a vazia se essa for a decisão, e só então assets locais. Definir versão do cache, TTL, limite de tamanho, corrupção, quota excedida e limpeza.

### [Major] Resposta vazia pode causar apagamento silencioso

- **Dimensão:** Rollout e rollback.
- **Risco:** uma pasta/ID incorreto, mudança de compartilhamento ou consulta filtrada incorretamente pode retornar `200` com zero itens. Pela premissa, isso é sucesso e o site fica vazio; não há kill switch, alerta ou validação semântica.
- **Contraponto:** rejeitar automaticamente vazio violaria a regra de negócio de permitir coleção vazia. A saída não é inventar fallback: é manter vazio como estado válido e adicionar publicação controlada, preflight e observabilidade.
- **Requisito:** definir um mecanismo explícito de desativação do remoto e um preflight de publicação que valide pasta, contrato e permissões. O rollback deve poder retornar ao local sem depender de o Drive voltar a responder.

### [Major] O gerador de build conflita com a nova fonte de conteúdo

- **Dimensão:** Migração e compatibilidade retroativa.
- **Risco:** `prebuild` sobrescreve `public/carousel/config.json` e `public/fotos/config.json`. Se esses arquivos passarem a ser configuração remota, o build continuará reescrevendo-os a partir dos assets locais. Além disso, a nomenclatura proposta `FotosSite/Carousel` e `FotosSite/Memorias` não coincide com `carousel`/`fotos` no código e no host.
- **Requisito:** separar manifestos locais de configuração da origem remota, ou definir claramente que o gerador só produz o fallback. Fixar a normalização de maiúsculas/minúsculas, o mapeamento `Memorias → fotos` e a compatibilidade com links já publicados.

### [Major] Cache e atualização de imagem não estão especificados

- **Dimensão:** Rollout e manutenção.
- **Risco:** `?_=` + `Date.now()` evita cache apenas do manifesto solicitado pelo navegador; não garante atualização das imagens, nem controla cache de CDN/Google. IDs/links do Drive podem permanecer iguais enquanto o conteúdo muda, ou o link pode deixar de ser válido.
- **Requisito:** definir identidade/versionamento por item (`fileId` + `modifiedTime`/hash quando disponível), política de `Cache-Control`/ETag no endpoint e timeout. O carregador deve ter cancelamento para evitar corrida entre efeitos do React 18/StrictMode e não deve deixar uma resposta antiga sobrescrever uma nova.

### [Major] Testabilidade e evidência de regressão estão ausentes

- **Dimensão:** Rollout e compatibilidade retroativa.
- **Risco:** a suíte atual falha na coleta, portanto não há proteção para a mudança de origem das imagens.
- **Requisito:** extrair/testar um loader puro ou adaptador e cobrir, no mínimo: remoto com itens substitui local; remoto vazio produz vazio; falha usa cache remoto; falha sem cache usa local; JSON inválido; resposta não-2xx; timeout; cache corrompido; URL relativa e absoluta; ordem/duplicidade; erro de uma imagem; `PUBLIC_URL` em subpath; montagem/desmontagem no StrictMode.
- **Evidência de teste atual:** comando executado com falha de import, zero testes executados. Os dois JSONs locais foram lidos com sucesso e confirmados como arrays de strings (17 itens no carrossel e 61 em fotos).

### [Nit] Contrato de conteúdo e experiência visual ainda precisam de limites

- **Risco:** sem limite de quantidade/tamanho/dimensões, a pasta pública pode tornar o carregamento inicial pesado; sem regra de ordenação, a sequência pode mudar quando arquivos são adicionados; sem tratamento por item, uma imagem removida deixa um slide quebrado.
- **Requisito:** fixar ordem, máximo de itens, extensões/MIME aceitos, dimensões recomendadas, comportamento para item inválido e acessibilidade/placeholder.

## Plano de rollout recomendado

1. Recuperar a suíte mínima e adicionar testes do loader sem tocar no Drive real.
2. Fazer POC read-only contra uma pasta pública de teste, comprovando CORS, listagem, URL de imagem, quota, ordenação e vazio legítimo.
3. Introduzir o contrato remoto versionado e o cache de última coleção válida, mantendo os manifestos locais como fallback imutável do build.
4. Liberar remoto por configuração/feature flag com kill switch local; observar carregamento, vazios, falhas e imagens quebradas.
5. Executar teste integrado em ambiente publicado: adicionar, remover, renomear e substituir imagem no Drive; recarregar sem deploy; simular offline/403/500; confirmar cada estado da política.
6. Só então tornar o remoto a fonte padrão. Rollback deve ser: desabilitar remoto ou publicar a versão anterior do bundle, sem alterar nem apagar assets locais.

## Recomendação final

Não iniciar implementação diretamente nos componentes. Aprovar primeiro um design curto contendo: arquitetura de acesso ao Drive, contrato do manifesto, normalização de URL, estados de fallback, persistência/TTL, política de vazio, limites de conteúdo, kill switch, observabilidade e matriz de testes. Depois da POC, a menor implementação segura é um loader compartilhado para `Hero` e `Fotos`, com o gerador mantido exclusivamente para os assets locais de fallback.

## Limites da análise

Foi feita análise estática do repositório e execução da suíte Jest existente. Não houve alteração de código, build, teste de navegador, consulta ao Google Drive, verificação de CORS/quota, deploy ou validação em runtime publicado.
