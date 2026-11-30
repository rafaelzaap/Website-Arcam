# Imagens do site via Google Drive

* **Autor:** Rafael
* **Data:** 2026-11-30
* **Modo:** EGM BRAINSTORM
* **Lentes Goldfish concluídas:** codebase-details, comprehension, structural, zoom-out, inventive-catalyst e implementation-readiness
* **Lente não concluída:** design-critic pediu nova confirmação e não entregou relatório final
* **Natureza da revisão:** síntese de relatórios Goldfish independentes; nenhum código foi alterado

## Overview

O site React da ARCAM deve carregar imagens em tempo de execução, sem novo deploy quando o conteúdo mudar. A organização editorial desejada é:

```text
FotosSite/
├── Carousel/   # imagens principais do hero
└── Memorias/   # imagens históricas da galeria
```

As imagens serão públicas para os visitantes. O objetivo não é permitir que o navegador altere o Drive; a atualização será feita por uma pessoa responsável no Google Drive, e o site apenas consultará o conteúdo publicado.

## Premissas operacionais aprovadas

- Consulta remota válida com itens: exibir a coleção remota e persistir a última coleção conhecida.
- Consulta remota válida vazia: exibir estado vazio e persistir a coleção vazia; não reutilizar imagens antigas.
- Drive, catálogo ou rede indisponível: usar a última coleção remota válida.
- Sem coleção remota válida persistida: usar a coleção local empacotada.

“Última coleção conhecida” deve ser um estado concreto do cliente, preferencialmente um catálogo normalizado persistido por categoria, contendo metadados e URLs, sem credenciais nem blobs de imagem.

## Elephant: fatos confirmados

### Código atual

- O projeto usa React 18, `react-scripts` 5.0.1 e `gh-pages`; o `prebuild` executa `scripts/generate-carousel-config.js` antes do build (`package.json:16-23`).
- `Hero.js` faz `fetch` de `/carousel/config.json` com cache-buster, converte caminhos relativos em URLs do site e usa gradiente se o manifesto/fallback falhar (`src/components/Hero.js:13-51` e `60-87`).
- `Fotos.js` faz `fetch` de `/fotos/config.json`, mostra somente uma imagem por vez, alterna a cada três segundos e deixa a galeria vazia quando a consulta falha (`src/components/Fotos.js:8-24` e `43-64`).
- O gerador local enumera extensões conhecidas, ordena por nome e acrescenta `mtime`/tamanho como versão de cache (`scripts/generate-carousel-config.js:4-23`).
- Não há referência a Google Drive, `googleapis`, `webContentLink`, `apiKey` ou IDs de pastas em `src`, `scripts`, `public` ou `package.json`.
- O repositório está em `master`, adiantado em um commit em relação a `origin/master`, sem alterações não commitadas observadas durante a análise.

### Google Drive

- O Drive permite acesso anônimo quando o item é compartilhado como “qualquer pessoa com o link”; isso torna o conteúdo baixável e público para quem obtiver o link.
- A documentação oficial mostra que uma pasta pública pode ser listada com `files.list`, filtrando por `FOLDER_ID in parents`, usando API key em vez de OAuth.
- `files.list` é paginado e a documentação atual atribui 100 unidades de quota ao método de listagem; limites de projeto/usuário e respostas 403/429 precisam ser tratados.
- `webContentLink` é um link de download para conteúdo binário e a documentação não o define como CDN, transformação de imagem ou contrato de disponibilidade.
- Não há evidência local de integração com o Drive; os quatro pontos acima são capacidades/documentação externas, não prova de que as pastas da ARCAM já estejam configuradas.

Fontes oficiais: [listar arquivos em pasta pública](https://developers.google.com/workspace/drive/api/guides/search-files), [campos do recurso File](https://developers.google.com/workspace/drive/api/reference/rest/v3/files), [quotas da Drive API](https://developers.google.com/workspace/drive/api/guides/quotas), [restrições de API keys por HTTP referrer](https://cloud.google.com/docs/authentication/api-keys) e [compartilhamento público](https://support.google.com/drive/answer/7166529).

## Hipóteses que não estão comprovadas

- O tráfego da ARCAM será baixo o suficiente para que cada visitante faça duas listagens diretas sem atingir quota, abuso ou latência perceptível.
- O endpoint de conteúdo retornado pelo Drive carregará de forma confiável como `src` de `<img>` em desktop e mobile, incluindo redirects, `Content-Type`, tamanho e cache.
- A propagação de inclusão, exclusão, renomeação e substituição de arquivos será rápida o suficiente para o significado de “sem novo deploy”.
- A conta/organização que possuirá as pastas permite compartilhamento externo e uso da Drive API pelo projeto Google Cloud.
- Nomes de arquivo são uma convenção aceitável para ordenar o hero e a galeria; o requisito ainda não define prioridade, legenda ou texto alternativo por imagem.

## Goldfish: achados independentes de Design/Arquitetura

O host desta execução não expôs `spawn_agent`; portanto, não foi possível executar revisores Goldfish isolados em paralelo. Os achados abaixo aplicam a persona `design_critic.md` diretamente, com severidade explícita, e não alegam uma revisão paralela que não ocorreu.

1. **[Major | Quota] Listagem direta no navegador multiplica dependências por visita.** Com duas pastas, a página faz no mínimo duas chamadas de catálogo; bots e recarregamentos também consomem quota. A API key pública identifica o projeto, mas não é autorização de negócio nem proteção contra uso abusivo.
2. **[Major | Contrato] Pasta pública não é manifesto editorial.** A aplicação ainda precisa filtrar MIME/extensão, ignorar lixeira e subpastas, paginar, ordenar e decidir o que fazer com nomes duplicados, arquivos incompletos e formatos não suportados.
3. **[Major | Disponibilidade] Link do Drive não é contrato de CDN.** Redirects, limites de download, mudanças de compartilhamento, throttling e indisponibilidade podem quebrar imagens mesmo quando a listagem funciona. O design precisa de timeout, fallback e monitoramento.
4. **[Major | Cache] “Sem deploy” não implica “sem cache”.** Um arquivo substituído com o mesmo ID pode permanecer em caches; um arquivo apagado e reenviado terá outro ID. O catálogo deve expor uma versão estável (`modifiedTime`, `etag` ou revisão) e ter uma política explícita de frescor.
5. **[Major | Segurança] Conteúdo público é uma decisão de governança, não só de implementação.** Qualquer foto vira acessível e potencialmente baixável. EXIF, rostos, documentos ao fundo e autorização de publicação precisam ser tratados antes da carga.
6. **[Major | UX] A falha atual é silenciosa demais para uma origem remota.** O hero cai para gradiente e a galeria fica vazia, mas não há distinção entre pasta vazia, API bloqueada, quota excedida, manifesto inválido e imagem quebrada. O site precisa continuar utilizável e a equipe precisa saber por que o conteúdo sumiu.
7. **[Major | Acessibilidade] Os metadados atuais são genéricos.** Todas as fotos usam texto alternativo semelhante; ao tornar a coleção editorial dinâmica, é necessário definir se haverá legenda/alt por arquivo, convenção de nome ou metadado externo.
8. **[Major | Operação] A estrutura obrigatória não define identidade técnica.** `FotosSite/Carousel` e `FotosSite/Memorias` devem ser nomes humanos; a integração precisa fixar IDs de pasta e validar que esses IDs continuam no escopo esperado.
9. **[Nit | Performance] A galeria rotativa pode solicitar imagens grandes do Drive sem transformação.** É necessário limitar dimensões/tamanho no processo editorial ou aceitar que a experiência móvel pagará esse custo.

## Contra-argumentos às abordagens fáceis

- **“A API key pode ficar no frontend porque é pública.”** Parcialmente verdadeiro: uma chave de navegador pode ser exposta, mas precisa de restrição por referrer, quota e escopo de API. Isso reduz abuso; não transforma a chave em segredo.
- **“O site é pequeno, então quota não importa.”** Tráfego nominal baixo não cobre crawlers, refreshes, compartilhamentos e picos. O custo deve ser medido por page views e chamadas, não por tamanho atual da galeria.
- **“Basta copiar o link de compartilhamento de cada imagem.”** Isso remove a listagem, mas cria manutenção manual, não define ordem e acopla o app a links que podem abrir uma visualização/download em vez de uma imagem adequada para `<img>`.
- **“Se o Drive mudar, fazemos deploy.”** Isso contradiz o objetivo. A origem remota precisa de um contrato próprio e de fallback; caso contrário, cada mudança de comportamento do Drive vira incidente ou deploy emergencial.

## Recomendação

Usar o Google Drive como origem editorial, mas fazer o React consumir um catálogo público normalizado, com cache curto e fallback. Não acoplar os componentes diretamente à página de compartilhamento do Drive nem espalhar regras de listagem pelos componentes.

### Direção recomendada: índice remoto pequeno sobre o Drive

1. Manter as pastas `FotosSite/Carousel` e `FotosSite/Memorias` no Drive.
2. Identificar cada pasta por ID, não somente pelo caminho textual.
3. Criar um pequeno endpoint intermediário — Google Apps Script, Cloud Run/Function ou função serverless do provedor — que:
   - lista somente arquivos de imagem dentro das duas pastas;
   - retorna um único manifesto com coleções `carousel` e `memorias`;
   - inclui `id`, `name`, `mimeType`, `modifiedTime`, `url`, `order` e `alt` quando disponíveis;
   - aplica ordenação determinística, paginação, filtros e limites;
   - usa cache curto/stale-while-revalidate e não expõe credenciais administrativas.
4. Adaptar `Hero.js` e `Fotos.js` para consumir um adaptador de mídia remoto, mantendo o fallback local existente ou um último manifesto válido.
5. Versionar URLs por `modifiedTime`/revisão e registrar falhas de catálogo, imagem quebrada, quota e conteúdo inválido.

Essa opção mantém a atualização sem deploy e deixa a integração substituível. O custo é introduzir uma pequena camada operacional; eliminá-la apenas para economizar infraestrutura desloca quota, ordenação, segurança e tratamento de erro para o navegador.

### Alternativa aceitável para MVP: `files.list` direto no browser

Usar a Drive API diretamente com uma API key restrita ao domínio, IDs fixos das pastas, duas consultas paginadas e URLs públicas de conteúdo. É tecnicamente viável para tráfego baixo e reduz infraestrutura, mas deve ser tratado como MVP condicionado a uma prova de quota, CORS/redirect, cache e carga. Não é a direção preferida para um contrato de produção.

### Alternativa de menor custo operacional

Manter dois manifestos JSON públicos e fixos no Drive, um para `Carousel` e outro para `Memorias`. A pessoa responsável atualiza os manifestos ao adicionar, remover ou ordenar imagens. O React busca esses JSONs em runtime.

É mais simples e adequado para poucas alterações, mas deixa a manutenção manual sujeita a erro. A existência das pastas não seria suficiente para o site descobrir automaticamente novos arquivos.

### Alternativas rejeitadas para esta hipótese

- **Manifesto gerado no `prebuild`:** preserva o desenho atual, mas falha explicitamente no requisito de mudança sem deploy.
- **Links copiados da interface do Drive:** acoplam o app a URLs de compartilhamento, não definem catálogo nem ordem e dificultam cache e diagnóstico.
- **Migração imediata para storage/CDN próprio:** pode ser tecnicamente superior para mídia, mas muda a origem editorial obrigatória e não deve ser assumida sem decisão de produto.

## Goals vs. Non-Goals

### In-Scope Goals

- Atualizar imagens do `Carousel` sem novo deploy.
- Atualizar imagens de `Memorias` sem novo deploy.
- Preservar a separação editorial das duas pastas.
- Manter fallback quando o Drive ou o catálogo estiver indisponível.
- Impedir que credenciais administrativas sejam publicadas no frontend.
- Definir ordenação, cache, permissões e comportamento de erro.

### Out-of-Scope Non-Goals

- Criar um painel administrativo completo no site.
- Permitir upload de imagens pelo visitante.
- Tornar o Drive um sistema de backup ou CDN.
- Alterar a identidade visual mostrada nas imagens anexadas.
- Migrar imediatamente todas as fotos atuais sem uma prova de conceito.

## Requisitos mínimos

- IDs fixos e confirmados das pastas `Carousel` e `Memorias`; nomes duplicados ou movimentação da pasta devem falhar de forma detectável.
- Contrato de catálogo versionado, com duas coleções, ordem explícita, URL de conteúdo, versão de cache e metadados de acessibilidade.
- Filtro de MIME/extensão, exclusão de lixeira/subpastas, paginação, limite de quantidade e limite de bytes/dimensões.
- Nenhum OAuth, service account ou credencial de escrita no bundle React; API key, se usada no browser, restrita por website/referrer e somente à Drive API.
- Timeout, retry limitado com backoff onde aplicável, fallback visual, preservação do último catálogo válido e tratamento de coleção vazia/parcial.
- Política de cache que defina o atraso máximo aceitável entre alteração no Drive e exibição pública.
- Processo editorial para upload, renomeação, substituição, exclusão, ordenação, texto alternativo e revisão de privacidade.
- Telemetria mínima para falhas do catálogo, respostas 403/404/429/5xx, imagens quebradas e idade do último catálogo bem-sucedido.

## Evidências necessárias antes de implementar

1. Criar as pastas exatas, registrar IDs, conta proprietária, tipo de Drive e política de compartilhamento.
2. Publicar duas ou três imagens válidas, uma extensão inválida, um arquivo grande e uma subpasta para confirmar filtros.
3. Confirmar, a partir do domínio real, listagem anônima, CORS, redirects, `Content-Type`, tamanho e renderização em `<img>`.
4. Testar adição, renomeação, substituição do mesmo arquivo, exclusão e reenvio com novo ID; medir tempo de propagação e cache.
5. Fazer um teste de carga com o número esperado de page views/minuto, duas listas por visita e imagens simultâneas; comparar com quotas configuradas.
6. Revogar temporariamente o compartilhamento, provocar 403/404/429/5xx e confirmar fallback sem tela quebrada.
7. Testar custom domain e GitHub Pages, desktop/mobile, rede lenta, cache frio/quente, `prefers-reduced-motion` e teclado.
8. Revisar EXIF, rostos, documentos ao fundo e autorização de publicação das imagens.

## Key Decisions & Staging for Next Steps

- **Decisão de organização:** usar `FotosSite/Carousel` e `FotosSite/Memorias`.
- **Decisão de atualização:** refletir mudanças sem novo deploy.
- **Decisão de segurança:** somente conteúdo público; nenhuma credencial administrativa no React.
- **Decisão recomendada:** adotar um índice remoto normalizado sobre o Drive; aceitar `files.list` direto no browser apenas como MVP experimental com quota e fallback comprovados.
- **Decisão pendente:** escolher o provedor do pequeno endpoint e definir o atraso máximo aceitável para atualização.
- **Próximo passo:** executar a prova de conceito listada acima; só depois alterar `Hero.js`, `Fotos.js` ou remover arquivos locais.
- **Limite da análise:** não foram executados build, testes, navegador, carga, chamada real à Drive API ou validação das pastas públicas. As conclusões de integração permanecem condicionadas às evidências.

## Revisão Goldfish consolidada — rodada 2

### Resultado por lente

| Lente | Status | Conclusão principal |
| --- | --- | --- |
| Codebase details | concluída | O contrato atual aceita apenas caminhos locais; é necessário um adaptador de catálogo remoto. |
| Comprehension | concluída | O requisito ainda representa três arquiteturas diferentes: API direta, manifesto público ou endpoint intermediário. |
| Structural | concluída | O React deve consumir um catálogo normalizado, não a semântica do Drive. |
| Zoom out / YAGNI | concluída | Não implementar ainda; validar se “sem deploy” justifica quota, cache e operação extra. |
| Inventive catalyst | concluída | Resolver a contradição com catálogo versionado, estados explícitos e fallback em camadas. |
| Implementation readiness | concluída | Viável, mas bloqueado até definir contrato, URLs, cache, rollback e evidências de runtime. |
| Design critic | não concluída | Não entregou relatório final nesta rodada. |

### Consenso dos Goldfishes

- **Decisão:** não iniciar a implementação de produção ainda.
- **POC obrigatória:** testar pastas públicas reais, listagem anônima, URLs em `<img>`/`background-image`, cache, adição, substituição, remoção e quota.
- **Arquitetura preferida:** Drive como origem editorial e um catálogo remoto versionado, de preferência servido por um pequeno intermediário com cache.
- **MVP possível:** chamada direta à Drive API somente como experimento de baixo tráfego, com API key restrita ao domínio e à API necessária; não deve ser assumida como solução definitiva.
- **Fallback:** remoto vazio é sucesso vazio; falha remota usa último catálogo válido e depois assets locais. Essa distinção deve ser implementada explicitamente.
- **Identidade:** os caminhos `FotosSite/Carousel` e `FotosSite/Memorias` são organização humana; a integração deve usar IDs estáveis.
- **Mídia:** Drive não deve ser tratado como CDN. Tamanho, redirects, cache, `Content-Type` e limites de download precisam de prova real.
- **Editorial:** publicar no Drive significa publicar para qualquer visitante; autorização, EXIF, rostos e dados visíveis precisam de revisão.

### Nova evidência de validação

O relatório de prontidão registrou que `npm test -- --watchAll=false --runInBand` falhou na coleta porque há uma referência a `../../App` inexistente; foram executados zero testes. Essa evidência pertence ao Goldfish e não foi reproduzida pelo Elephant nesta rodada. Não deve ser tratada como falha causada pela integração do Drive, mas precisa ser corrigida ou explicitamente isolada antes da implementação.

### Artefatos Goldfish

- [codebase_details_report.md](D:/Estudos/Workspace/SiteArcam/my-app/codebase_details_report.md)
- [comprehension_report.md](D:/Estudos/Workspace/SiteArcam/my-app/comprehension_report.md)
- [structural_brainstorm_report.md](D:/Estudos/Workspace/SiteArcam/my-app/structural_brainstorm_report.md)
- [zoom_out_brainstorm_report.md](D:/Estudos/Workspace/SiteArcam/my-app/zoom_out_brainstorm_report.md)
- [inventive_catalyst_report.md](D:/Estudos/Workspace/SiteArcam/my-app/inventive_catalyst_report.md)
- [implementation_readiness_report.md](D:/Estudos/Workspace/SiteArcam/my-app/implementation_readiness_report.md)

## Evidência real da pasta fornecida

Inspeção visual somente leitura realizada em 2026-11-30 no link informado:

- A pasta raiz `FotosSite` existe e contém exatamente `Carousel` e `Memorias`.
- `Carousel` foi aberto e estava vazio.
- `Memorias` foi aberto e estava vazio.
- O ID observado para `Carousel` foi `1VQWYdGvs4VsAdTL_NnlpEY_ht3qtVvuY`.
- O ID observado para `Memorias` foi `1DwMMz5YGAM6ureYFoTSqyrHwGxcDLsSN`.
- A interface do Drive exibiu o acesso geral da raiz como “qualquer pessoa na Internet com o link pode editar (login necessário)”. Essa permissão não foi alterada.

### Impacto

Os IDs das subpastas já podem ser usados como configuração da POC, sem depender da busca textual por nomes. Antes de publicar imagens, a permissão deve ser revista: visitantes precisam apenas conseguir ler o conteúdo, enquanto a edição deve permanecer limitada à conta ou grupo responsável. Não foi feita nenhuma alteração de compartilhamento.

O fato de as pastas estarem vazias não indica falha da ideia; indica que a POC ainda não tem arquivos para validar listagem, URL de imagem, cache, ordenação ou acesso anônimo. O próximo teste deve publicar poucas imagens não sensíveis, validar leitura em janela anônima e só então testar a integração.

## Relatório independente de prontidão de implementação

### Veredito

**Não pronto para implementação imediata.** A hipótese é viável, mas a decisão crítica ainda é o contrato do catálogo remoto. O problema não é “fazer dois `fetch`”: é definir uma fonte pública estável, uma URL de imagem testada, ordenação, cache, quota, persistência do último catálogo e rollback para um bundle estático.

### Achados prioritários

1. **[Blocker] Catálogo não especificado.** Ainda falta escolher entre Drive API direta, endpoint intermediário ou manifesto público. Essa escolha altera autenticação, CORS, paginação, quota, observabilidade e formato da URL.
2. **[Blocker] Última coleção conhecida não existe no código atual.** `Hero.js` e `Fotos.js` não persistem catálogo remoto. É necessário definir armazenamento por categoria e diferenciar falha remota de resposta remota vazia.
3. **[Major] O fallback local atual é insuficiente.** O hero tenta apenas `foto1.jpg` a `foto4.jpg`; a árvore atual confirma `foto3.jpg`, mas não os demais. `Fotos.js` não tenta o manifesto local quando a consulta falha. O requisito aprovado exige tornar os manifestos locais o fallback efetivo.
4. **[Major] A estrutura por nome não é identidade de integração.** A implementação deve receber IDs estáveis das pastas `Carousel` e `Memorias`, definir filhos diretos versus recursão e filtrar somente imagens válidas.
5. **[Major] A ordem editorial precisa ser determinística.** Recomenda-se prefixo numérico (`01_`, `02_`, ...) e desempate por nome natural/ID. Não deixar a ordem depender de listagem incidental do Drive.
6. **[Major] Links públicos do Drive não equivalem a CDN.** `webContentLink`, thumbnail e link de visualização têm contratos diferentes; a URL precisa ser validada como `src` de `<img>` no domínio publicado e em navegador móvel.
7. **[Major] O frontend não pode carregar credencial administrativa.** Uma API key pública só seria aceitável com restrições de API e referrer, quota monitorada e risco explicitamente aceito. OAuth/service account não podem ir para o bundle.
8. **[Major] Bundle e catálogo evoluem separadamente.** O catálogo precisa de `schemaVersion`, compatibilidade retroativa e rejeição segura de JSON inválido para evitar que um bundle antigo quebre com uma alteração remota.
9. **[Major] Cache e quota precisam de política.** O código atual força consulta do manifesto com `Date.now()`. Repetir isso no Drive pode provocar chamadas desnecessárias. Definir TTL, stale-while-revalidate, tentativas limitadas e comportamento para 403, 404, 429 e 5xx.
10. **[Major] Pasta pública é publicação editorial.** Todo arquivo pode ser acessado por visitantes. É necessário responsável, autorização de uso, limites de MIME/tamanho e processo de remoção.

### Contra-argumentos

- **“Os links públicos bastam.”** Não necessariamente: link de visualização, download e thumbnail não têm o mesmo comportamento; a URL de conteúdo precisa de prova no navegador real.
- **“Uma API key no React é proibida.”** Não de forma absoluta para dados públicos; uma chave restrita pode funcionar em baixo volume. O limite inegociável é não expor permissão privada ou de escrita.
- **“Endpoint intermediário é excesso.”** Pode ser para tráfego muito baixo. Por isso, manifesto público versionado é a alternativa de menor custo. O endpoint só deve vencer se a descoberta automática das pastas for requisito indispensável.
- **“O fallback local resolve rollback.”** Não com o código atual. O hero tem fallback parcial, a galeria não tem fallback local no erro e reverter o bundle não reverte uma alteração editorial feita no Drive.

### Requisitos mínimos para liberar implementação

- contrato remoto com `schemaVersion`, categoria, itens, ID, nome, MIME, versão, tamanho e URL;
- IDs das duas pastas e regra de profundidade;
- lista de MIME types/extensões e limites de tamanho;
- ordenação determinística e política para nomes sem prefixo;
- armazenamento da última coleção válida por categoria;
- semântica explícita: remoto vazio é sucesso vazio; falha remota aciona último remoto e depois local;
- fallback local baseado nos manifestos gerados, preservando `public/carousel`, `public/fotos` e o gerador durante rollout;
- feature flag/configuração de desligamento remoto e rollback para modo local;
- TTL/cache, backoff limitado, monitoramento de quota e motivo do fallback;
- tratamento de item quebrado sem derrubar a coleção inteira;
- política editorial para conteúdo público.

### Evidências obrigatórias antes do código

1. Listar as pastas públicas reais e obter seus IDs.
2. Carregar arquivos de teste anônimos como `<img>` no domínio publicado.
3. Testar adição, substituição, renomeação e remoção de arquivo.
4. Testar paginação, duplicidade de nome, subpasta, atalho, MIME inválido e JSON inválido.
5. Medir propagação/cache e chamadas por visita.
6. Simular rede indisponível, 403, 404, 429, 5xx e URL quebrada.
7. Testar primeiro acesso sem cache, último catálogo persistido, fallback local e pasta remota vazia.
8. Confirmar restrições da chave ou ausência de credencial administrativa no cliente.

### Recomendação

Manter o Google Drive como origem editorial, mas não acoplar `Hero.js` e `Fotos.js` diretamente ao formato do Drive. Preferir um catálogo intermediário pequeno e versionado — endpoint controlado ou manifesto público atualizado por automação — e fazer o React consumir apenas o contrato normalizado. Implementar a prova de conceito primeiro, preservar os assets locais como fallback real e liberar o código somente após as evidências acima.

**Conclusão:** avançar para prova de conceito de catálogo/URL; não iniciar ainda a alteração dos componentes.

