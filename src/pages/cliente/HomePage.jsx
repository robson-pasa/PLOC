import { useEffect, useState } from "react";
import { Search, TrendingUp, Sparkles, Zap, Wrench, Sofa, Tv, Baby, ShoppingBag, Home as HomeIcon, Cog } from "lucide-react";
import { apiJson, getLocalizacao, setLocalizacao } from "../../api.js";
import ProductCard from "../../components/ProductCard.jsx";
import BottomNav from "../../components/BottomNav.jsx";
import LocationPicker from "../../components/LocationPicker.jsx";

const ICONES_CATEGORIA = {
  Eletrônicos: Tv,
  Eletrodomésticos: Zap,
  Ferramentas: Wrench,
  Móveis: Sofa,
  Equipamentos: Cog,
  Brinquedos: Baby,
  Acessórios: ShoppingBag,
  Casa: HomeIcon,
};

export default function HomePage({ setPage, onOpenProduto, onOpenCategoria, onBuscar, isAuthed, carrinhoQtd }) {
  const [destaques, setDestaques] = useState([]);
  const [aleatorios, setAleatorios] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [busca, setBusca] = useState("");
  const [localizacao, setLocalizacaoState] = useState(getLocalizacao);

  function aplicarLocalizacao(loc) {
    setLocalizacao(loc);
    setLocalizacaoState(loc);
  }

  useEffect(() => {
    const qs = localizacao ? `?lat=${localizacao.lat}&lng=${localizacao.lng}` : "";
    apiJson(`/produtos/destaques${qs}`).then(setDestaques).catch(() => {});
    apiJson(`/produtos/aleatorios${qs}`).then(setAleatorios).catch(() => {});
    apiJson("/categorias").then(setCategorias).catch(() => {});
  }, [localizacao]);

  function handleBuscar(e) {
    e.preventDefault();
    onBuscar(busca.trim());
  }

  return (
    <div className="pb-24 sm:pb-8">
      <div className="bg-gradient-to-br from-brand via-brand to-brand-dark relative overflow-hidden">
        <div className="absolute -right-10 -top-16 w-64 h-64 rounded-full bg-accent/20 blur-2xl" />
        <div className="absolute -left-16 bottom-0 w-56 h-56 rounded-full bg-white/5 blur-2xl" />
        <div className="max-w-6xl mx-auto px-4 py-14 sm:py-20 relative text-center">
          <span className="inline-block text-xs font-bold tracking-wide uppercase text-accent bg-white/10 px-3 py-1 rounded-full mb-4">
            Alugue em minutos
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold text-white mb-4 leading-tight">
            Precisou, alugou. <span className="text-accent">Simples assim.</span>
          </h1>
          <p className="text-white/80 max-w-xl mx-auto mb-8 text-base sm:text-lg">
            Ferramentas, eletrônicos, equipamentos e muito mais, direto com quem já tem — perto de você.
          </p>
          <form onSubmit={handleBuscar} className="max-w-lg mx-auto relative mb-4">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted" size={18} />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="O que você precisa alugar hoje?"
              className="w-full rounded-full border-0 bg-white pl-11 pr-28 py-3.5 text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent shadow-pop"
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 bg-accent hover:brightness-110 text-white font-bold px-5 py-2 rounded-full transition"
            >
              Buscar
            </button>
          </form>
          <div className="flex flex-wrap justify-center gap-3">
            <LocationPicker value={localizacao} onChange={aplicarLocalizacao} />
            <button
              onClick={() => setPage("vendedorCadastro")}
              className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 ring-1 ring-white/30 text-white font-bold px-7 py-3.5 rounded-full transition"
            >
              Seja um fornecedor
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4">
        {categorias.length > 0 && (
          <div className="-mt-7 relative flex gap-3 overflow-x-auto pb-2 pt-2">
            {categorias.map((c) => {
              const Icone = ICONES_CATEGORIA[c.nome] || ShoppingBag;
              return (
                <button
                  key={c.id}
                  onClick={() => onOpenCategoria(c.id)}
                  className="shrink-0 flex flex-col items-center gap-2 bg-surface border border-border rounded-2xl shadow-pop px-4 py-3 hover:-translate-y-0.5 hover:shadow-lg transition"
                >
                  <span className="w-10 h-10 rounded-full bg-accent-light text-accent flex items-center justify-center">
                    <Icone size={20} />
                  </span>
                  <span className="text-xs font-semibold text-ink whitespace-nowrap">{c.nome}</span>
                </button>
              );
            })}
          </div>
        )}

        {destaques.length > 0 && (
          <div className="pt-8">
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

        {aleatorios.length > 0 && (
          <div className="pt-8">
            <h2 className="text-xl font-bold text-ink mb-4 flex items-center gap-2">
              <Sparkles className="text-accent" size={20} />
              Descubra
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {aleatorios.map((produto) => (
                <ProductCard key={produto.id} produto={produto} onClick={() => onOpenProduto(produto.id)} />
              ))}
            </div>
          </div>
        )}
      </div>

      <BottomNav page="home" setPage={setPage} isAuthed={isAuthed} carrinhoQtd={carrinhoQtd} />
    </div>
  );
}
