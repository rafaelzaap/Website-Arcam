# Relatório Goldfish independente — imagens via Google Drive

* **Data:** 2026-11-30
* **Modo:** EGM BRAINSTORM
* **Persona:** Skeptical Architect / Zoom Out
* **Escopo:** hipótese de refletir, em runtime e sem deploy, alterações nas imagens públicas do Google Drive
* **Restrição:** análise somente leitura; nenhum código foi alterado

## Decisão executiva

**Recomendação: não implementar agora.**

A hipótese é tecnicamente viável, mas não há evidência apresentada de que o custo operacional de uma origem remota supere o processo estático atual. O site já possui um fluxo simples de geração de manifestos no build e publicação por `gh-pages`. Adicionar Drive em runtime criaria uma superfície nova de falhas, cache, quota, permissões, ordenação e suporte sem demonstrar ainda uma necessidade de negócio, uma frequência de atualização ou um SLA de publicação sem deploy.

Se a exigência de edição sem deploy for confirmada, a menor evolução é um **catálogo remoto explícito**, consumido pelo `fetch` já existente e preservando o catálogo local como fallback. A leitura direta de pastas do Drive pelo React deve ser tratada apenas como prova de conceito; não é a decisão padrão de produção.

## Fatos observados

1. O projeto é React 18 com `react-scripts` 5.0.1. O `prebuild` executa `scripts/generate-carousel-config.js`, e o deploy roda `build` antes de publicar com `gh-pages` (`package.json:16-23`).
2. O gerador enumera arquivos físicos em `public/carousel` e `public/fotos`, ordena por nome e grava listas locais versionadas por `mtime` e tamanho (`scripts/generate-carousel-config.js:6-28`). Isso é uma fotografia de build, não uma sincronização em runtime.
3. `Hero.js` consulta `/carousel/config.json`, mas só aceita a resposta como coleção quando ela é um array não vazio. Uma resposta remota vazia cai no fallback de quatro nomes fixos (`src/components/Hero.js:13-48`). Isso contradiz a premissa “remoto vazio é sucesso vazio”.
4. `Fotos.js` aceita um array vazio, mas em falha ou exceção mantém a galeria vazia; não usa a última coleção remota válida nem a coleção local (`src/components/Fotos.js:8-24`, `43-58`).
5. Os componentes atuais esperam caminhos relativos ao próprio site. Não existe integração com Drive, estado persistido de catálogo, adaptador de origem, telemetria ou contrato remoto no código inspecionado.
6. A organização local já contém duas coleções funcionais: o manifesto do carrossel tem 17 itens e o manifesto de fotos tem 61 itens no estado inspecionado. O volume atual não demonstra, por si só, necessidade de uma plataforma editorial remota.
7. O domínio público está declarado em `public/CNAME`, mas isso não comprova que pastas, imagens, URLs de conteúdo ou eventual API do Drive estejam acessíveis anonimamente e com comportamento aceitável no navegador.

## Achados

### [Major] YAGNI: o benefício principal ainda não foi provado

**Dimensão:** Contrarian / YAGNI & Code Minimization

**Risco:** a solução troca um deploy explícito e determinístico por uma dependência remota em toda visita, sem evidência de que imagens mudam com frequência suficiente para justificar isso. O requisito “sem deploy” é uma conveniência operacional; não é automaticamente uma necessidade arquitetural.

**Alternativa/reuso:** manter o gerador e o processo atual. Se o incômodo for apenas o tempo de publicação, melhorar o procedimento de conteúdo/deploy é mais barato do que introduzir descoberta remota.

### [Major] A premissa de fallback exige estado novo e não trivial

**Dimensão:** Contrarian / Code Minimization

**Risco:** “última coleção remota válida” precisa ser persistida. No frontend estático, `localStorage` seria por navegador/dispositivo, não compartilhado entre visitantes. Se o requisito espera um fallback comum para todos, será necessário um catálogo ou serviço persistente no servidor/CDN. Além disso, uma coleção vazia válida precisa ser persistida com status próprio para não ser confundida com ausência de dados.

**Alternativa/reuso:** não adicionar essa máquina de estados até que o requisito de resiliência seja real e mensurável. Para uma primeira versão, um manifesto remoto versionado mais fallback local é o limite simples; ele não deve ser vendido como sincronização automática de pastas.

### [Major] Acesso direto ao Drive acopla a interface a quota, cache e disponibilidade de terceiro

**Dimensão:** Contrarian / YAGNI & Code Minimization

**Risco:** cada visitante pode depender de listagem remota, URLs de conteúdo, limites de chamada, redirects, cache e disponibilidade do Drive. Uma chave pública não é segredo administrativo, mas ainda pode ser extraída e abusada; restringi-la e operar erros continua sendo trabalho. Sem um volume e um orçamento de latência definidos, o custo é especulativo e a experiência pode piorar.

**Alternativa/reuso:** reutilizar o `fetch` nativo existente contra um catálogo público pequeno. Se a carga ou a necessidade de controle crescerem, introduzir depois um endpoint somente leitura ou CDN que normalize a resposta e centralize cache e quota.

### [Major] “Pasta do Drive” não define um catálogo editorial completo

**Dimensão:** Contrarian / Code Minimization

**Risco:** ainda faltam regras para ordem, arquivos duplicados, MIME type, nomes com acento, arquivo removido e reenviado, tamanho máximo, imagem quebrada e publicação acidental de conteúdo. Sem essas regras, a coleção exibida muda por efeitos incidentais da API, não por uma decisão editorial explícita.

**Alternativa/reuso:** se o objetivo for apenas permitir atualização ocasional, um JSON de catálogo mantido junto das imagens torna ordem e seleção explícitas com pouca infraestrutura. Se a pasta tiver de ser o catálogo automático, aceitar que isso é um pequeno produto editorial, não apenas uma alteração de URL.

### [Nit] O cache-buster atual pode criar falsa sensação de sincronização

**Dimensão:** Contrarian / Code Minimization

**Risco:** `?_=${Date.now()}` força uma nova consulta ao manifesto hospedado no site, mas não descobre arquivos novos no Drive nem resolve o cache das imagens. Reaproveitar esse padrão sem um contrato remoto produziria aparência de atualização sem garantia de atualização.

**Alternativa/reuso:** só definir invalidação depois de existir um catálogo remoto com versão ou metadado de alteração por item.

## Contra-argumentos

### “O responsável não técnico precisa atualizar fotos sem depender de deploy.”

Esse é o argumento mais forte a favor da hipótese. Se for uma necessidade recorrente, o valor existe. Ainda assim, ele aponta primeiro para um fluxo editorial simples — catálogo remoto ou ferramenta de publicação — e não necessariamente para consultar a Drive API em cada navegador.

### “O site é pequeno; a API direta será barata.”

Pode ser verdade em baixo tráfego, mas “pequeno” não elimina falhas de permissão, cache e URLs de conteúdo. Uma prova de conceito limitada pode validar isso; transformar a prova em contrato de produção sem medir chamadas e latência seria apenas trocar complexidade visível por complexidade distribuída.

### “O Drive já é o lugar onde as imagens serão administradas.”

Isso resolve armazenamento e edição humana, não descoberta determinística, ordenação, versionamento, fallback ou política de exposição. Fonte editorial e contrato de consumo são responsabilidades diferentes.

### “O fallback local já existe.”

Ele existe apenas parcialmente. O hero tenta nomes fixos, e a galeria fica vazia em falha. Nenhum dos dois implementa a política de última coleção remota válida definida na hipótese.

## Alternativas pesadas

| Opção | Benefício | Custo/risco | Decisão |
|---|---|---|---|
| Manter build e deploy | Determinístico, barato, já funciona | Exige publicação após mudança | **Recomendada agora** |
| Manifesto JSON remoto manual | Sem deploy para visitantes; pouca lógica nova | Editor precisa atualizar manifesto; não descobre pastas sozinho | Primeira opção se o requisito for confirmado |
| Drive API direto no React | Descoberta automática sem backend | Acoplamento, quota pública, cache, URLs e falhas no cliente | Apenas POC, não padrão |
| Endpoint/catalogador intermediário | Contrato estável, cache, filtros, observabilidade e fallback compartilhado | Serviço e operação adicionais | Só quando frequência, tráfego ou SLA justificarem |

## Evidências que faltam antes de investir

- frequência real das alterações e atraso máximo aceitável;
- quem publica, remove e ordena imagens;
- se “última coleção válida” deve ser por navegador ou compartilhada entre visitantes;
- IDs e permissões públicas reais das pastas e arquivos;
- volume, tamanho e dimensões esperados;
- comportamento desejado para arquivo removido, substituído ou quebrado;
- custo aceitável de quota, latência e indisponibilidade;
- confirmação de que todas as imagens colocadas nas pastas podem ser públicas.

## Recomendação final

Registrar a hipótese como **não aprovada para implementação neste momento**. Preservar `public/carousel`, `public/fotos`, os manifestos e o gerador local como fonte operacional atual e fallback natural.

Reabrir a decisão somente quando houver uma necessidade comprovada de atualização sem deploy. Nesse momento:

1. definir o contrato do catálogo e a política de vazio/falha;
2. validar acesso anônimo e entrega de imagens com arquivos reais;
3. medir chamadas, latência e cache em tráfego representativo;
4. começar por manifesto remoto explícito;
5. adotar endpoint intermediário apenas se a operação exigir descoberta automática ou fallback compartilhado.

## Verificações realizadas

- leitura da persona Goldfish Zoom Out e das instruções EGM BRAINSTORM;
- inspeção somente leitura de `package.json`, `scripts/generate-carousel-config.js`, `Hero.js`, `Fotos.js`, `deploy.bat`, `public/CNAME` e manifestos;
- consulta de `git status --short --branch`;
- nenhum build, teste, deploy, chamada ao Google Drive ou alteração de código executado.

