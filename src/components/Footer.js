import React from 'react';

function Footer() {
  return (
    <footer className="site-footer bg-blue-800 text-yellow-300 py-10">
      <div className="site-shell px-5 text-center">
        <div className="flex justify-center space-x-6 mb-4">
          <button type="button" aria-label="Facebook da ARCAM indisponível" disabled className="hover:text-yellow-100 transition disabled:opacity-70">
            <i className="fab fa-facebook text-2xl"></i>
          </button>
          <button type="button" aria-label="Instagram da ARCAM indisponível" disabled className="hover:text-yellow-100 transition disabled:opacity-70">
            <i className="fab fa-instagram text-2xl"></i>
          </button>
          <button type="button" aria-label="YouTube da ARCAM indisponível" disabled className="hover:text-yellow-100 transition disabled:opacity-70">
            <i className="fab fa-youtube text-2xl"></i>
          </button>
        </div>
        <p className="text-yellow-100">
          © {new Date().getFullYear()} ARCAM - Associação dos Radioamadores de Campos dos Goytacazes
        </p>
        <p className="text-yellow-300 text-sm mt-2">
          73! - Saudações Radioamadorísticas
        </p>
      </div>
    </footer>
  );
}

export default Footer;
