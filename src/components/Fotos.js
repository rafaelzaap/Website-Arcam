import React, { useEffect, useState } from 'react';
import { loadImageCatalog } from '../services/imageCatalog';

function Fotos() {
  const [fotos, setFotos] = useState([]);
  const [indiceAtual, setIndiceAtual] = useState(0);
  const [fotoAberta, setFotoAberta] = useState(false);

  useEffect(() => {
    let ativo = true;
    const carregarFotos = async () => {
      try {
        const catalogo = await loadImageCatalog();
        if (ativo) setFotos(catalogo.collections.memorias.items);
      } catch (erro) {
        if (ativo) setFotos([]);
      }
    };

    carregarFotos();
    return () => { ativo = false; };
  }, []);

  useEffect(() => {
    if (fotos.length <= 1) return undefined;

    const intervalo = setInterval(() => {
      setIndiceAtual((indice) => (indice + 1) % fotos.length);
    }, 3000);

    return () => clearInterval(intervalo);
  }, [fotos.length]);

  return (
    <div className="fotos-galeria" aria-label="Galeria de fotos históricas da ARCAM">
      <div className="fotos-galeria-cabecalho">
        <h3 className="text-xl font-bold text-blue-800">Memórias da ARCAM</h3>
        <span>{fotos.length} fotos</span>
      </div>

      {fotos.length > 0 ? (
        <button type="button" className="fotos-galeria-janela" onClick={() => setFotoAberta(true)} aria-label="Ampliar foto da galeria">
          <div className="fotos-galeria-trilho" key={indiceAtual}>
            <img
              src={fotos[indiceAtual].src}
              alt={fotos[indiceAtual].alt}
              loading="lazy"
              decoding="async"
            />
          </div>
        </button>
      ) : (
        <p className="fotos-galeria-vazia">
          Adicione as fotos históricas à pasta <code>FotosSite/Memorias</code> no Google Drive para exibi-las aqui.
        </p>
      )}

      {fotoAberta && (
        <div className="foto-lightbox" role="dialog" aria-modal="true" aria-label="Foto ampliada" onClick={() => setFotoAberta(false)}>
          <button type="button" className="foto-lightbox-fechar" onClick={() => setFotoAberta(false)} aria-label="Fechar foto">×</button>
          <img src={fotos[indiceAtual].src} alt={fotos[indiceAtual].alt} onClick={(evento) => evento.stopPropagation()} />
        </div>
      )}
    </div>
  );
}

export default Fotos;
