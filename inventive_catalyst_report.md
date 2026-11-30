# Relatório Goldfish — imagens públicas do Google Drive em runtime

## Escopo e veredito

Modo: BRAINSTORM. Persona: Inventive Catalyst Goldfish. Análise independente e somente leitura.

**Veredito:** a hipótese é viável, mas o desenho atual não a suporta. Há uma contradição estrutural entre a origem de dados em runtime e a geração de assets em build. A solução ideal não deve fazer o navegador tratar o Google Drive como se fosse o backend de mídia do site; deve separar o catálogo remoto, a entrega das imagens, o fallback e o snapshot local.

O requisito “sem deploy” precisa significar “alterações de fotos não exigem novo deploy do React”. Ele não pode ser interpretado como “nenhum processo intermediário pode existir”; sem isso, a aplicação terá de depender diretamente dos contratos operacionais do Drive.

## Fatos verificados

- O projeto é React 18 com `react-scripts` 5.0.1, e o `prebuild` executa `scripts/generate-carousel-config.js` antes do build ([package.json](D:/Estudos/Workspace/SiteArcam/my-app/package.json:16-23)).
- O gerador enumera somente `public/carousel` e `public/fotos`, calcula versão por `mtime`/tamanho e grava `config.json` localmente ([generate-carousel-config.js](D:/Estudos/Workspace/SiteArcam/my-app/scripts/generate-carousel-config.js:6-24)). Não há consulta ao Google Drive.
- `Hero` lê apenas `/carousel/config.json` publicado pelo próprio site. Uma lista remota vazia não é aceita como resultado: o código cai no fallback de nomes padrão ([Hero.js](D:/Estudos/Workspace/SiteArcam/my-app/src/components/Hero.js:13-47)).
- O fallback de `Hero` procura `foto1.jpg` a `foto4.jpg`; na árvore atual somente `foto3.jpg` existe. Portanto, esse fallback não representa a coleção local gerada.
- `Fotos` aceita um array vazio como coleção válida, mas em erro apenas mantém o estado inicial vazio; não existe fallback para a última coleção remota nem para o manifesto local ([Fotos.js](D:/Estudos/Workspace/SiteArcam/my-app/src/components/Fotos.js:8-24)).
- Ambos os componentes fazem uma única consulta no mount. Não há `localStorage`, Cache Storage, IndexedDB, polling, revalidação ou snapshot persistente.
- Os manifestos atuais contêm 17 imagens de carrossel e 61 fotos. Isso prova o caminho local atual, não a existência de integração remota.
- O working tree já possuía quatro arquivos Markdown não rastreados (`codebase_details_report.md`, `comprehension_report.md`, `concepts_brief.md` e `structural_brainstorm_report.md`). Eles foram preservados e não foram usados como fonte desta análise independente.

## Achados e contradições

### 1. Build estático versus frescor em runtime

**Severidade:** Blocker  
**Dimensão:** Contradiction Elimination & Inventive Transforms  
**Evidência:** o catálogo nasce do filesystem durante `prebuild`; os componentes somente requisitam os JSONs do próprio site ([package.json](D:/Estudos/Workspace/SiteArcam/my-app/package.json:16-21), [generate-carousel-config.js](D:/Estudos/Workspace/SiteArcam/my-app/scripts/generate-carousel-config.js:6-24), [Hero.js](D:/Estudos/Workspace/SiteArcam/my-app/src/components/Hero.js:16-23)).

**Contradição:** aumentar frescor sem deploy versus manter o site puramente estático e autocontido. Um arquivo no Google Drive não altera o `build` já publicado.

**Resolução inventiva:** usar um **Intermediary**: um catálogo público, read-only e independente do deploy do React, atualizado a partir das pastas do Drive. Aplicar **Inversion** no fluxo: o frontend consome o catálogo publicado, não enumera diretamente a estrutura interna do Drive.

**Trade-offs secundários:** o catálogo vira mais um componente operacional; existe latência de atualização, necessidade de monitoramento e uma possível falha adicional. Se ele usar credenciais do Drive, elas precisam permanecer no servidor/worker, não no bundle.

**IFR:** o site estático continua imutável; a mudança de uma imagem no Drive produz automaticamente um novo snapshot público de catálogo e URLs de mídia, sem novo build ou deploy do React, sem segredo no navegador e sem expor ao frontend detalhes de autenticação do Drive.

### 2. “Remoto vazio é sucesso” versus fallback de coleção

**Severidade:** Major  
**Dimensão:** Contradiction Elimination & Inventive Transforms  
**Evidência:** `Hero` só aceita arrays não vazios e transforma `[]` em fallback ([Hero.js](D:/Estudos/Workspace/SiteArcam/my-app/src/components/Hero.js:17-31)); `Fotos` aceita `[]`, mas trata falha como galeria vazia ([Fotos.js](D:/Estudos/Workspace/SiteArcam/my-app/src/components/Fotos.js:12-20)).

**Contradição:** manter a intenção editorial de “remover tudo” versus proteger a experiência contra falhas de consulta. Lista vazia é uma decisão remota válida; erro de consulta não é.

**Resolução inventiva:** **Segmentation** explícita do resultado em três estados: `success(non-empty)`, `success(empty)` e `failure(invalid/network)`. Combinar com **Beforehand Cushioning** para que somente `failure` acione o snapshot anterior e, depois, o snapshot local.

**Trade-offs secundários:** aumenta a máquina de estados e a matriz de testes. Uma interpretação errada do estado vazio pode ressuscitar imagens que o responsável removeu deliberadamente — um bug de autoridade editorial, não um detalhe visual.

**IFR:** o usuário remove todas as imagens e o site fica vazio após uma resposta remota válida; se a resposta falha ou é inválida, o site usa a última resposta remota válida; se ela ainda não existir, usa o manifesto local; sem coleção em nenhuma camada, exibe o estado vazio.

### 3. Última coleção remota válida versus estado sem persistência

**Severidade:** Major  
**Dimensão:** Contradiction Elimination & Inventive Transforms  
**Evidência:** os componentes mantêm apenas arrays em `useState` e fazem uma leitura única; não há armazenamento de snapshot ([Hero.js](D:/Estudos/Workspace/SiteArcam/my-app/src/components/Hero.js:10-14), [Fotos.js](D:/Estudos/Workspace/SiteArcam/my-app/src/components/Fotos.js:3-9)).

**Contradição:** recuperar continuidade quando o remoto falha versus não adicionar estado persistente ao navegador ou a um serviço.

**Resolução inventiva:** **Beforehand Cushioning** com snapshot versionado. Persistir a última resposta remota validada por coleção (`Carousel` e `Memorias`), incluindo estado vazio válido, versão, timestamp e itens. O snapshot local gerado no build permanece como último nível de fallback.

**Trade-offs secundários:** snapshots podem ficar obsoletos, o navegador pode evictar armazenamento e será necessário limitar tamanho, validar schema e tratar expiração. Persistir somente URLs e metadados reduz o custo, mas não torna as imagens offline.

**IFR:** qualquer falha temporária pode reutilizar uma coleção remota validada anteriormente, sem confundir esse estado com a coleção local de build e sem bloquear a renderização do site.

### 4. Atualização de pasta versus consistência de coleção e cache

**Severidade:** Major  
**Dimensão:** Contradiction Elimination & Inventive Transforms  
**Evidência:** o código atual usa nomes de arquivo e query string derivada do filesystem local ([generate-carousel-config.js](D:/Estudos/Workspace/SiteArcam/my-app/scripts/generate-carousel-config.js:12-20)); não existe contrato para ID estável, ordenação remota, paginação, publicação atômica ou versão da coleção.

**Contradição:** refletir mudanças imediatamente versus entregar uma coleção completa, ordenada e coerente. Uma leitura direta durante upload, remoção ou alteração de permissões pode observar uma pasta intermediária; URL estável de imagem também pode servir conteúdo em cache.

**Resolução inventiva:** **Preliminary Action** e **Intermediary**: enumerar, validar e ordenar os arquivos fora do request do navegador; publicar um manifesto imutável/versionado somente depois de concluir a leitura; referenciar cada arquivo por ID estável e versão de conteúdo, não apenas pelo nome.

**Trade-offs secundários:** o site pode ficar alguns segundos ou minutos atrás do Drive; será preciso definir polling/evento, ordenação editorial, limites de tamanho/formato e política para arquivos removidos. O ganho é evitar coleção parcialmente publicada e imagens silenciosamente stale.

**IFR:** uma mudança no Drive produz uma versão de catálogo atomicamente identificável; cada carregamento usa uma coleção internamente coerente e URLs que mudam quando o conteúdo muda.

### 5. “Nenhum segredo no frontend” versus consulta direta ao Drive

**Severidade:** Major  
**Dimensão:** Contradiction Elimination & Inventive Transforms  
**Evidência:** não há integração atual nem configuração de credenciais no projeto; a hipótese exige descobrir duas pastas e listar seus arquivos em runtime.

**Contradição:** consultar a fonte original diretamente do navegador versus não distribuir credenciais, ampliar superfície de abuso ou acoplar a UI a limites e formatos do Drive.

**Resolução inventiva:** **Extraction**: remover autenticação, descoberta de pastas, paginação e normalização do frontend; concentrar isso em um worker/endpoint público de leitura. O navegador recebe apenas um contrato mínimo de catálogo e URLs de imagem.

**Trade-offs secundários:** há custo operacional e de disponibilidade do intermediário; um endpoint público precisa de cache, rate limit e observabilidade. Se as pastas forem realmente públicas e o tráfego for baixo, a consulta direta pode ser aceitável como MVP, mas deve ser tratada como concessão operacional, não como solução ideal.

**IFR:** nenhum segredo, token OAuth, service-account key ou regra de enumeração do Drive chega ao bundle; o frontend só conhece o catálogo público necessário para renderizar.

## Contra-argumentos relevantes

1. **“Basta usar links públicos do Drive diretamente.”** É a menor implementação inicial e pode funcionar para baixo tráfego. Não resolve sozinho catálogo, ordenação, snapshot, vazio versus falha, cache, atomicidade ou garantia de entrega de imagem. Deve ser aprovado somente se o site aceitar a dependência operacional direta do Drive.

2. **“O build local já é um fallback suficiente.”** Ele é um bom último fallback e deve ser preservado, mas não implementa “última coleção remota válida”. Além disso, `Fotos` atualmente não o utiliza em caso de falha, e `Hero` procura apenas quatro nomes fixos que não correspondem à coleção gerada.

3. **“Sem deploy significa sem backend.”** Essa leitura torna o requisito mais rígido do que o benefício pedido. Um catálogo/worker externo pode ser atualizado sem tocar no bundle nem executar deploy do site; se backend for proibido, a alternativa restante é aceitar as limitações do acesso direto ao Drive.

4. **“Cache-busting com `Date.now()` resolve.”** Ele força uma nova requisição do manifesto, mas não cria histórico, não torna a publicação atômica e não garante que uma imagem remota alterada sob a mesma URL não venha do cache intermediário.

## Recomendação

Adotar a arquitetura **site estático + catálogo remoto versionado + fallback em camadas**:

1. Drive público é a origem editorial; usar IDs estáveis das pastas `Carousel` e `Memorias`, não busca por nome.
2. Um worker/endpoint read-only enumera, valida e ordena os arquivos, gera um manifesto por coleção e publica a versão somente quando o snapshot estiver completo.
3. O manifesto contém schema/version, coleção, versão, timestamp, estado (`success`), itens e referência de conteúdo. Array vazio é uma resposta válida.
4. O frontend tenta o remoto. Em `success`, inclusive vazio, ele substitui a coleção. Em falha de rede/schema/conteúdo, usa a última resposta remota validada; depois usa o manifesto local; por fim, estado vazio.
5. URLs de imagem devem ter identidade/versionamento derivados do arquivo remoto, para que substituições sejam observáveis sem depender de filename ou cache acidental.
6. Nenhuma credencial fica no bundle. O endpoint público deve ter cache controlado, rate limit, logs de falha e métrica de idade do catálogo.

### Critérios mínimos antes de implementar

- Adicionar uma imagem ao Drive aparece numa nova sessão do site sem deploy dentro do SLA definido.
- Remover todas as imagens produz resposta remota vazia e o site realmente fica vazio.
- Simular indisponibilidade do catálogo usa a última coleção remota validada.
- Apagar o snapshot remoto local usa os assets do build; falhar também esse caminho deixa a UI vazia sem quebrar a página.
- Manifesto inválido, item não-imagem, duplicidade e arquivo removido não derrubam o catálogo inteiro sem diagnóstico.
- Inspeção do bundle confirma ausência de segredo.

## Conclusão Goldfish

Existe compromisso técnico real; não é uma simples troca de `config.json` por URL. A solução ideal elimina a contradição deslocando descoberta e publicação para um intermediário, segmentando vazio de falha e tratando snapshots como proteção explícita. O custo inevitável é um pequeno componente operacional; tentar eliminá-lo empurrando tudo para o navegador apenas troca complexidade visível por dependência frágil do Drive.

## Validação executada

Somente análise estática: leitura da persona, instruções do projeto fornecidas pelo usuário, `package.json`, componentes, gerador, manifestos públicos, árvore de assets e `git status`. Nenhum código foi alterado, nenhum build, teste, deploy ou acesso ao Google Drive foi executado.
