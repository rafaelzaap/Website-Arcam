# Contrato do catálogo de imagens

O catálogo é somente leitura e usa `schemaVersion: 1`. O endpoint deve responder com `Content-Type: application/json` (ou JavaScript quando usado com `callback`) e `Cache-Control: public, max-age=300, stale-while-revalidate=300`.

## Sucesso com itens

```json
{
  "schemaVersion": 1,
  "catalogVersion": "2026-11-30T12:00:00.000Z",
  "generatedAt": "2026-11-30T12:00:00.000Z",
  "collections": {
    "carousel": {
      "state": "success",
      "items": [{
        "src": "https://lh3.googleusercontent.com/d/FILE_ID=w1600",
        "name": "historia-001.jpg",
        "version": "1732968000000-123456",
        "order": 0,
        "alt": "Imagem da ARCAM"
      }]
    },
    "memorias": { "state": "success", "items": [] }
  }
}
```

`success` com `items: []` é uma publicação editorial válida. O frontend persiste esse estado e não reutiliza imagens antigas.

## Falha

Falhas de leitura, permissão, quota ou upstream devem usar HTTP `502`, `503` ou `429` quando o intermediário suportar status HTTP customizados. O Google Apps Script `ContentService` usado nesta implementação retorna o envelope abaixo com HTTP `200`; o campo `status: "error"` é o sinal de falha e nunca deve ser tratado como catálogo válido:

```json
{
  "schemaVersion": 1,
  "status": "error",
  "code": "CATALOG_UNAVAILABLE",
  "message": "Catálogo temporariamente indisponível"
}
```

O `message` não deve conter tokens, IDs privados ou stack trace. O frontend trata qualquer HTTP não-2xx ou schema inválido como falha e usa snapshot remoto validado dentro de 24 horas; depois usa os manifestos locais.

## Limites e validação

- máximo de 100 imagens por coleção;
- máximo de 30 MiB por coleção;
- somente MIME types `image/*` e arquivos filhos diretos da pasta;
- `src` remoto somente HTTPS e host permitido por `REACT_APP_IMAGE_CATALOG_ALLOWED_HOSTS`;
- `name`, `version` e `alt` limitados a 180 caracteres e sem caracteres de controle ou marcação;
- `order` é inteiro não negativo; empates são resolvidos por nome;
- `version` combina atualização e tamanho do arquivo e deve mudar quando o conteúdo mudar.

## Política de fallback

```text
resposta remota success -> usa e persiste, inclusive vazia
erro/timeout/schema inválido -> snapshot remoto dentro do TTL
snapshot ausente ou expirado -> manifesto local do build
manifesto local ausente ou inválido -> coleção vazia
```
