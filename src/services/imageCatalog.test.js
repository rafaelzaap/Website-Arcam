import {
  CATALOG_SCHEMA_VERSION,
  SNAPSHOT_STORAGE_KEY,
  loadImageCatalog,
  normalizeCatalog,
} from './imageCatalog';

function response(body, ok = true, status = 200) {
  return Promise.resolve({ ok, status, json: () => Promise.resolve(body) });
}

function catalog(carouselItems = [], memoriaItems = []) {
  return {
    schemaVersion: CATALOG_SCHEMA_VERSION,
    catalogVersion: '2026-11-30T12:00:00.000Z',
    generatedAt: '2026-11-30T12:00:00.000Z',
    collections: {
      carousel: { state: 'success', items: carouselItems },
      memorias: { state: 'success', items: memoriaItems },
    },
  };
}

test('normaliza itens remotos HTTPS e rejeita host não autorizado', () => {
  const result = normalizeCatalog(catalog(
    [{ src: 'https://drive.google.com/uc?id=1', name: '<hero>', order: 2 }],
    [],
  ), { allowedHosts: ['drive.google.com'] });

  expect(result.collections.carousel.items).toHaveLength(1);
  expect(result.collections.carousel.items[0].alt).toBe('hero');
  expect(result.collections.memorias.items).toHaveLength(0);
});

test('rejeita URLs remotas sem allowlist e ordens fora do contrato', () => {
  const result = normalizeCatalog(catalog(
    [{ src: 'data:image/png;base64,abc', name: 'data', order: 0 }],
    [{ src: 'https://drive.google.com/foto.jpg', name: 'ordem', order: -1 }],
  ));

  expect(result).toBeNull();
});

test('rejeita coleções acima do limite de itens', () => {
  const items = Array.from({ length: 101 }, (_, index) => ({
    src: `https://drive.google.com/foto-${index}.jpg`,
    name: `foto-${index}.jpg`,
    order: index,
  }));

  expect(normalizeCatalog(catalog(items), { allowedHosts: ['drive.google.com'] })).toBeNull();
});

test('preserva catálogo remoto vazio como sucesso editorial', async () => {
  const result = await loadImageCatalog({
    endpoint: 'https://catalogo.test',
    fetchImpl: () => response(catalog()),
    storage: { getItem: jest.fn(), setItem: jest.fn() },
    allowedHosts: ['drive.google.com'],
  });

  expect(result.collections.carousel.items).toEqual([]);
  expect(result.collections.memorias.items).toEqual([]);
});

test('usa snapshot remoto dentro do TTL quando o endpoint falha', async () => {
  const remote = catalog([{ src: 'https://drive.google.com/hero.jpg', name: 'hero', order: 0 }]);
  const storage = {
    getItem: jest.fn(() => JSON.stringify({ savedAt: 1000, catalog: remote })),
    setItem: jest.fn(),
  };

  const result = await loadImageCatalog({
    endpoint: 'https://catalogo.test',
    fetchImpl: () => response({}, false, 503),
    storage,
    now: () => 2000,
    allowedHosts: ['drive.google.com'],
  });

  expect(result.collections.carousel.items[0].name).toBe('hero');
  expect(storage.getItem).toHaveBeenCalledWith(SNAPSHOT_STORAGE_KEY);
});

test('trata envelope de erro do Apps Script como falha', async () => {
  const fetchImpl = jest.fn()
    .mockImplementationOnce(() => response({ status: 'error', code: 'CATALOG_UNAVAILABLE' }))
    .mockImplementationOnce(() => response(['/carousel/local.jpg']))
    .mockImplementationOnce(() => response([]));

  const result = await loadImageCatalog({
    endpoint: 'https://catalogo.test',
    fetchImpl,
    storage: null,
  });

  expect(result.catalogVersion).toBe('local');
  expect(fetchImpl).toHaveBeenCalledTimes(3);
});

test('cai para os manifestos locais quando não há remoto válido', async () => {
  const fetchImpl = jest.fn()
    .mockImplementationOnce(() => response(['/carousel/local.jpg?v=1']))
    .mockImplementationOnce(() => response(['/fotos/memoria.jpg?v=2']));

  const result = await loadImageCatalog({ fetchImpl, storage: null });

  expect(result.catalogVersion).toBe('local');
  expect(result.collections.carousel.items[0].src).toContain('/carousel/local.jpg');
  expect(result.collections.memorias.items[0].src).toContain('/fotos/memoria.jpg');
});

test('descarta snapshot expirado e usa o fallback local', async () => {
  const fetchImpl = jest.fn()
    .mockImplementationOnce(() => response(['/carousel/local.jpg']))
    .mockImplementationOnce(() => response([]));
  const storage = {
    getItem: jest.fn(() => JSON.stringify({ savedAt: 0, catalog: catalog([{ src: 'https://drive.google.com/old.jpg', order: 0 }]) })),
    setItem: jest.fn(),
  };

  const result = await loadImageCatalog({ fetchImpl, storage, now: () => 24 * 60 * 60 * 1000 + 1 });

  expect(result.catalogVersion).toBe('local');
  expect(result.collections.carousel.items[0].name).toBe('local.jpg');
});

test('descarta snapshot com timestamp futuro', async () => {
  const fetchImpl = jest.fn()
    .mockImplementationOnce(() => response(['/carousel/local.jpg']))
    .mockImplementationOnce(() => response([]));
  const storage = {
    getItem: jest.fn(() => JSON.stringify({ savedAt: 3000, catalog: catalog([{ src: 'https://drive.google.com/future.jpg', order: 0 }]) })),
    setItem: jest.fn(),
  };

  const result = await loadImageCatalog({ fetchImpl, storage, now: () => 2000 });

  expect(result.catalogVersion).toBe('local');
  expect(result.collections.carousel.items[0].name).toBe('local.jpg');
});
