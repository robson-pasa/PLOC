import { useEffect, useState } from "react";
import { apiJson } from "../../api.js";
import ProductCard from "../../components/ProductCard.jsx";
import CategoryChip from "../../components/CategoryChip.jsx";

export default function CatalogPage({ onOpenProduto }) {
  const [categorias, setCategorias] = useState([]);
  const [categoriaId, setCategoriaId] = useState(null);
  const [busca, setBusca] = useState("");
  const [produtos, setProdutos] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiJson("/categorias").then(setCategorias).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (categoriaId) params.set("categoria", categoriaId);
    if (busca) params.set("busca", busca);
    const qs = params.toString();
    apiJson(`/produtos${qs ? `?${qs}` : ""}`)
      .then(setProdutos)
      .catch(() => setProdutos([]))
      .finally(() => setLoading(false));
  }, [categoriaId, busca]);

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 pb-24 sm:pb-8">
      <h1 className="text-2xl font-bold text-ink mb-4">Catálogo</h1>

      <input
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Buscar produtos..."
        className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent mb-4"
      />

      <div className="flex gap-2 overflow-x-auto pb-2 mb-6">
        <CategoryChip label="Todas" active={!categoriaId} onClick={() => setCategoriaId(null)} />
        {categorias.map((c) => (
          <CategoryChip key={c.id} label={c.nome} active={categoriaId === c.id} onClick={() => setCategoriaId(c.id)} />
        ))}
      </div>

      {loading ? (
        <p className="text-ink-muted">Carregando...</p>
      ) : produtos.length === 0 ? (
        <p className="text-ink-muted">Nenhum produto encontrado.</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {produtos.map((produto) => (
            <ProductCard key={produto.id} produto={produto} onClick={() => onOpenProduto(produto.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
