# Relatório estrutural — imagens do site via Google Drive

* **Autor:** Rafael
* **Data:** 2026-11-30
* **Modo:** EGM BRAINSTORM
* **Persona:** Structural Goldfish
* **Escopo:** estrutura, contrato, acoplamento e manutenção; sem implementação

## Veredito executivo

A hipótese é viável, mas não na forma implícita de “o React lê uma pasta do Drive”. O site precisa de um contrato de catálogo em tempo de execução que descubra, valide, ordene e versiona as imagens. A pasta do Drive é uma fonte editorial; ela não deve virar, por acidente, o contrato interno dos componentes React.

Direção recomendada: manter `FotosSite/Carousel` e `FotosSite/Memorias` como origem de conteúdo e expor um catálogo público, somente leitura, com contrato estável. Esse catálogo pode ser produzido por uma pequena camada intermediária ou, se a escala e a frequência de alteração forem realmente baixas, por dois manifestos JSON mantidos no Drive. O React deve depender do catálogo, não dos detalhes da Drive API.

## Fatos confirmados

### Código e publicação

- O projeto usa React 18.2, `react-scripts` 5.0.1 e `gh-pages`; o deploy é estático (`package.json:5-23`).
- `Hero.js` busca `/carousel/config.json` no próprio site, converte caminhos relativos em URLs locais e só depois tenta quatro nomes fixos como fallback (`src/components/Hero.js:13-51`).
- `Fotos.js` busca `/fotos/config.json`, guarda uma lista de strings de caminho e monta as URLs com `PUBLIC_URL` (`src/components/Fotos.js:8-24`, `36-64`).
- `generate-carousel-config.js` enumera arquivos físicos em `public/carousel` e `public/fotos`, ordena por nome e grava manifestos durante o `prebuild` (`scripts/generate-carousel-config.js:6-28`).
- No estado inspecionado existem 17 imagens no carrossel e 61 na galeria; os dois manifestos locais têm as mesmas quantidades.
- O deploy atual gera o build antes de publicar com `gh-pages`; o batch exige `master`, árvore limpa e executa `npm ci` (`deploy.bat:17-64`).
- O site usa domínio próprio por `public/CNAME`; portanto, o domínio que fará as requisições remotas é conhecido e pode ser usado em restrições de API key (`public/CNAME:1`).
- Não há, no código inspecionado, integração com Drive, catálogo remoto, cache persistente, telemetria de carregamento de imagem ou estado de último catálogo válido.

### Capacidades confirmadas da Google Drive API

- A documentação oficial descreve a listagem de arquivos de uma pasta pública com `files.list`, filtrando por `'<folderId>' in parents and trashed = false`; para uma pasta pública, a chamada pode usar API key em vez de OAuth.
- A resposta da API pode fornecer identidade e metadados úteis, como `id`, `name`, `mimeType`, `modifiedTime`, `size` e `webContentLink` para arquivos binários.
- A listagem é paginada e está sujeita a quotas, respostas `403`/`429` e necessidade de retry com backoff. A quantidade atual de fotos não é um problema estrutural, mas o contrato não deve presumir que a lista sempre caberá em uma única resposta.

Essas são capacidades da API documentadas; ainda não são evidências de que a conta, as pastas ou o projeto Google Cloud da ARCAM estejam configurados dessa forma.

## Hipóteses e pontos ainda não confirmados

- `FotosSite` existe no Drive e contém exatamente uma pasta `Carousel` e uma pasta `Memorias`.
- As pastas e os arquivos serão acessíveis anonimamente sem login, inclusive a partir do domínio público do site.
- Uma API key pública poderá ser restringida por HTTP referrer sem bloquear visitantes legítimos.
- A URL de conteúdo escolhida pelo catálogo responderá com `200`, `Content-Type` de imagem, redirects aceitáveis e comportamento adequado em `<img>` e `background-image`.
- A alteração no Drive precisa aparecer em segundos, minutos ou apenas na próxima visita; essa tolerância muda a estratégia de cache.
- A ordem editorial desejada é a ordem alfabética dos nomes, a data de alteração ou uma ordem escolhida pela pessoa responsável.
- A operação editorial será “substituir o conteúdo do arquivo existente” ou “apagar e reenviar”; isso altera a estabilidade do `id` e da URL.
- O volume total, dimensão e tamanho das imagens são pequenos o bastante para carregar diretamente do Drive. Hoje o build local não impõe limite de dimensão ou peso.
- É aceitável que uma indisponibilidade do Drive deixe o site sem novas imagens, desde que exista um fallback local ou último catálogo válido.

## Achados estruturais

### [Blocker] Não existe contrato de descoberta em runtime

O contrato atual é uma lista de caminhos relativos gerada no build. Adicionar uma imagem no Drive não cria automaticamente um item que `Hero.js` ou `Fotos.js` possa conhecer. Sem API de listagem, manifesto remoto ou endpoint intermediário, o requisito “sem novo deploy” é impossível para inclusão, remoção ou reordenação.

**Requisito de manutenção:** definir um único ponto de descoberta e separar o adaptador Google Drive do modelo consumido pelos componentes.

### [Major] O componente não pode conhecer a semântica do Drive

Se cada componente montar consultas `files.list`, tratar `webContentLink` e interpretar permissões, o provedor ficará espalhado na interface. A troca futura para outro storage exigirá alterar dois ou mais componentes e seus estados de erro.

**Requisito de desacoplamento:** `Hero.js` e `Fotos.js` devem receber um modelo comum de mídia; IDs de pasta, query da API, paginação, filtragem e transformação de URLs pertencem a um loader/adaptador de catálogo.

### [Major] Caminho e nome não são identidade suficiente

`Carousel` e `Memorias` são nomes organizacionais. O contrato de integração deve usar os IDs das pastas e dos arquivos. Nomes podem ser duplicados, renomeados ou codificados; arquivo apagado e reenviado normalmente representa outra identidade.

**Requisito de contrato:** guardar os IDs das duas pastas em configuração não secreta e retornar `id` por item. O nome deve ser metadado editorial, não chave primária.

### [Major] A lista atual de strings é pobre para o novo fluxo

Uma string com caminho local não carrega tipo, tamanho, data de alteração, ordem, texto alternativo, status de publicação nem versão de cache.

**Contrato mínimo sugerido:**

```json
{
  "schemaVersion": 1,
  "catalogVersion": "...",
  "generatedAt": "...",
  "carousel": [
    {
      "id": "drive-file-id",
      "name": "01_hero.jpg",
      "url": "https://...",
      "mimeType": "image/jpeg",
      "modifiedTime": "...",
      "size": 123456,
      "order": 1,
      "alt": "..."
    }
  ],
  "memorias": []
}
```

O catálogo deve ser único ou ter uma versão comum para evitar que hero e galeria exibam snapshots de momentos diferentes.

### [Major] Ordenação incidental produzirá mudanças editoriais inesperadas

O script local ordena por nome. A Drive API permite ordenação, mas a ordem retornada não deve ser tratada como decisão editorial. A ordem precisa ser uma regra explícita: prefixo numérico no nome, propriedade editorial ou manifesto mantido por responsável.

**Requisito de contrato:** itens sem ordem válida devem ser rejeitados ou enviados para uma posição previsível; não devem aparecer em ordem arbitrária.

### [Major] Cache e atualização precisam ser parte do contrato

O código atual adiciona `Date.now()` ao manifesto local, mas isso apenas força uma nova consulta ao servidor do site; não resolve cache do catálogo remoto nem invalidação da URL da imagem. O contrato precisa definir a versão do catálogo e a versão de cada mídia.

**Requisito de contrato:** usar `modifiedTime` ou uma versão equivalente para impedir que um arquivo trocado continue preso no cache; definir `Cache-Control`, TTL aceitável e comportamento após uma troca.

### [Major] Falha remota não pode virar estado silencioso

Hoje os erros são ignorados. No hero isso cai para um gradiente ou para quatro nomes fixos; na galeria, o contador fica em zero. Esse comportamento pode mascarar uma falha de API como “não há fotos”.

**Requisito de manutenção:** diferenciar “catálogo vazio” de “catálogo indisponível”, conservar o último catálogo válido quando existir e manter fallback local durante a migração. Deve haver um sinal operacional, ainda que mínimo, para saber que o catálogo falhou.

### [Major] A origem pública também é uma decisão de privacidade

Se o Drive estiver público, qualquer imagem exibida será acessível a visitantes e poderá ser compartilhada fora do site. Mover uma foto para uma pasta pública pode mudar seu alcance sem passar pelo código.

**Requisito de contrato:** somente imagens aprovadas entram nas pastas; não usar essas pastas para material privado, dados pessoais não necessários ou arquivos em revisão.

### [Major] Drive não substitui CDN ou pipeline de imagens

O Drive resolve armazenamento e edição editorial, mas não oferece automaticamente otimização de dimensões, formatos, thumbnails estáveis, políticas de cache do site, métricas de entrega ou garantia de disponibilidade equivalente a um storage/CDN dedicado.

**Requisito de decisão:** estabelecer limites de peso/dimensão e aceitar explicitamente o trade-off para o tráfego esperado. Caso contrário, a solução transfere o gargalo para o navegador e chama isso de arquitetura.

## Contra-argumentos

### “O site é pequeno; consumir a API diretamente no navegador é suficiente.”

Pode ser suficiente para baixo tráfego e poucas alterações. A API documenta listagem de pastas públicas com API key, portanto essa opção merece uma prova de conceito. Ainda assim, ela expõe detalhes do provedor no frontend, depende de quota compartilhada e torna cada visita potencialmente uma operação de listagem. Deve ser aceita apenas com cache, restrição de API key, tratamento de paginação e fallback.

### “Uma camada intermediária é complexidade desnecessária.”

O contra-argumento é válido se a alternativa for um manifesto JSON manual publicado no Drive. Não é válido se a exigência for descobrir automaticamente inclusões e remoções apenas colocando arquivos nas pastas. Nesse caso, a complexidade não desaparece; ela reaparece em cada componente, em forma de consultas, permissões e tratamento de falhas.

### “Basta copiar os links públicos das imagens.”

Isso resolve somente a exibição de itens já conhecidos. Não resolve catálogo, inclusão, exclusão, ordenação, versionamento nem consistência. Também acopla o site a URLs que podem mudar quando o arquivo é substituído.

### “O script de build já gera o manifesto.”

Ele gera um manifesto a partir do filesystem local durante `prebuild`. Se a fonte de verdade passar a ser o Drive, o script não observa mudanças após o deploy; manter esse mecanismo como fonte primária contradiz o requisito.

## Requisitos mínimos para uma decisão de arquitetura

### Catálogo

- Uma resposta estável para as duas coleções: `carousel` e `memorias`.
- `schemaVersion` e `catalogVersion` explícitos.
- IDs de arquivo e de pasta fora da lógica visual.
- Filtragem por imagem, MIME type aceito e `trashed = false`.
- Paginação completa e ordenação determinística.
- `modifiedTime`/versão por item e, se necessário, texto alternativo editorial.
- Nenhum segredo administrativo no bundle React.

### Comportamento do site

- Primeira carga com catálogo remoto.
- Fallback local ou último catálogo válido se a origem falhar.
- Distinção entre catálogo vazio e falha de consulta.
- Hero priorizando a primeira imagem e galeria carregando imagens sob demanda.
- Regra definida para item quebrado: ignorar apenas o item ou invalidar a coleção inteira.
- Compatibilidade temporária com os manifestos locais durante a migração.

### Operação e segurança

- Pastas e arquivos públicos somente quando aprovados.
- API key, se usada no navegador, restrita ao domínio e somente à Drive API necessária.
- TTL e estratégia de invalidação documentados.
- Métrica ou log de falhas, quantidade de itens e versão do catálogo.
- Limites de tamanho, dimensões, extensões e quantidade de imagens.
- Plano para quota, `403`, `404`, `429`, `5xx` e resposta incompleta.

## Evidências necessárias antes de implementar

1. Criar as pastas com os nomes exatos e registrar os IDs reais de `Carousel` e `Memorias`.
2. Publicar duas ou três imagens de teste em cada pasta e confirmar acesso anônimo em janela sem login.
3. Provar a listagem real com `files.list`, API key restrita e filtro por `parents`; confirmar paginação e campos retornados.
4. Testar a URL de conteúdo real em `<img>` e `background-image`, verificando status, MIME type, redirects, CORS quando aplicável e cache.
5. Adicionar, remover, renomear e substituir uma imagem; medir o tempo até o catálogo e a imagem nova aparecerem.
6. Testar arquivo com extensão de imagem mas MIME type incorreto, item duplicado e nome sem prefixo de ordem.
7. Simular API indisponível, quota excedida e arquivo removido depois da publicação; verificar fallback e ausência de tela vazia enganosa.
8. Medir tamanho total transferido, tempo da primeira imagem do hero e impacto da galeria no celular.
9. Confirmar a política editorial de privacidade e quem pode publicar, substituir e remover imagens.
10. Comparar o custo operacional de API direta, manifesto manual e endpoint intermediário para o tráfego real esperado.

## Direção recomendada e estágio seguinte

Recomendo um catálogo remoto único, somente leitura, com adaptador de Drive fora dos componentes. A implementação pode começar com uma prova de conceito de API direta para validar permissões e URLs; para produção, o contrato deve permanecer independente do provedor, mesmo que o primeiro adaptador seja simples.

Se a organização não aceitar qualquer camada intermediária, a opção segura é um manifesto JSON manual hospedado no próprio Drive, atualizado junto com as fotos. Ela atende “sem deploy” para visitantes, mas não atende “a pasta é o catálogo automático”; essa limitação deve ser registrada como decisão, não escondida no código.

Não recomendo remover imediatamente `public/carousel`, `public/fotos` ou os manifestos locais. Eles são o fallback e a referência de rollback até que as evidências de acesso anônimo, cache, atualização e falha estejam concluídas.

## Decisões pendentes para o Elephant

- “Sem novo deploy” inclui adicionar, remover, substituir e reordenar imagens?
- Qual é o atraso máximo aceitável entre a alteração no Drive e a publicação?
- A ordem será controlada por prefixo de nome ou por metadado separado?
- O site pode depender de uma função/endpoint intermediário?
- Qual é o limite aceitável de tamanho por imagem e de quantidade por pasta?
- O fallback deve ser a última versão local publicada, um catálogo em cache ou uma tela de indisponibilidade?
- A exposição pública do conteúdo é aceitável para todas as imagens que entrarem nessas pastas?

## Fontes e evidências

- Código local: `src/components/Hero.js`, `src/components/Fotos.js`, `scripts/generate-carousel-config.js`, `package.json`, `deploy.bat` e `public/CNAME`.
- [Google Drive API — listar arquivos em pasta pública](https://developers.google.com/workspace/drive/api/guides/search-files).
- [Google Drive API — recurso `files`, IDs, metadados e links de conteúdo](https://developers.google.com/workspace/drive/api/reference/rest/v3/files).
- [Google Drive API — quotas e tratamento de rate limit](https://developers.google.com/workspace/drive/api/guides/quotas).
- [Google Drive API — tratamento de erros](https://developers.google.com/workspace/drive/api/guides/handle-errors).
