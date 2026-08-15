import { useEffect, useState } from "react";
import { Package, Search, TrendingUp } from "lucide-react";
import { apiJson } from "../../api.js";
import ProductCard from "../../components/ProductCard.jsx";
import BottomNav from "../../components/BottomNav.jsx";

export default function HomePage({ setPage, onOpenProduto, isAuthed, carrinhoQtd }) {
  const [destaques, setDestaques] = useState([]);

  useEffect(() => {
    apiJson("/produtos/destaques").then(setDestaques).catch(() => {});
  }, []);

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 pb-24 sm:pb-8">
      <div className="text-center py-8">
        <div className="flex justify-center gap-3 text-accent mb-4">
          <Package size={28} />
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-ink mb-3">Alugue o que precisar, sem comprar</h1>
        <p className="text-ink-muted max-w-xl mx-auto mb-6">
          Ferramentas, eletrônicos, equipamentos e muito mais, direto com quem já tem — perto de você.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            onClick={() => setPage("catalogo")}
            className="inline-flex items-center gap-2 bg-accent text-white font-bold px-6 py-3 rounded-full"
          >
            <Search size={18} />
            Buscar produtos
          </button>
          <button
            onClick={() => setPage("vendedorCadastro")}
            className="inline-flex items-center gap-2 border border-accent text-accent-dark font-bold px-6 py-3 rounded-full"
          >
            Seja um fornecedor
          </button>
        </div>
      </div>

      {destaques.length > 0 && (
        <div className="pt-4">
          <h2 className="text-xl font-bold text-ink mb-4 flex items-center gap-2">
            <TrendingUp className="text-accent" size={20} />
            Mais alugados
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {destaques.map((produto) => (
              <ProductCard key={produto.id} produto={produto} onClick={() => onOpenProduto(produto.id)} />
            ))}
          </div>
        </div>
      )}

      <BottomNav page="home" setPage={setPage} isAuthed={isAuthed} carrinhoQtd={carrinhoQtd} />
    </div>
  );
}
