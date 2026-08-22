import { useEffect, useState } from "react";
import { ArrowLeft, MapPin, Weight, Box, Truck, ShoppingCart, Clock } from "lucide-react";
import { apiJson, formatMoney, adicionarAoCarrinho, formatarPrevisaoDespacho } from "../../api.js";
import PhotoCarousel from "../../components/PhotoCarousel.jsx";

export default function ProductDetailPage({ produtoId, onBack, onCarrinhoAtualizado, onIrParaCarrinho }) {
  const [produto, setProduto] = useState(null);
  const [erro, setErro] = useState("");
  const [quantidade, setQuantidade] = useState(1);
  const [plano, setPlano] = useState("diaria");
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    setProduto(null);
    setPlano("diaria");
    apiJson(`/produtos/${produtoId}`)
      .then(setProduto)
      .catch(() => setErro("Não foi possível carregar esse produto."));
  }, [produtoId]);

  const PLANOS = {
    diaria: { label: "Diária", dias: 1, valorTotal: produto?.valorDiaria },
    semanal: { label: "Semanal", dias: 7, valorTotal: produto?.valorSemanal },
    mensal: { label: "Mensal", dias: 30, valorTotal: produto?.valorMensal },
  };

  function montarItemCarrinho() {
    const { dias, valorTotal } = PLANOS[plano];
    return {
      produtoId: produto.id,
      titulo: produto.titulo,
      valorDiaria: valorTotal / dias,
      plano,
      capaPath: produto.fotos[0]?.path || null,
      vendedorId: produto.vendedorId,
      vendedorNome: produto.vendedorNome,
      quantidade,
    };
  }

  function adicionar() {
    try {
      adicionarAoCarrinho(montarItemCarrinho());
      onCarrinhoAtualizado();
      setAviso("Adicionado ao carrinho!");
      setTimeout(() => setAviso(""), 2000);
    } catch (err) {
      if (err.message === "VENDEDOR_DIFERENTE") {
        const trocar = window.confirm(
          "Seu carrinho tem itens de outro fornecedor. O carrinho só pode ter um fornecedor por vez — deseja esvaziar e adicionar este item?"
        );
        if (trocar) {
          localStorage.removeItem("ploc_carrinho");
          adicionarAoCarrinho(montarItemCarrinho());
          onCarrinhoAtualizado();
        }
      }
    }
  }

  if (erro) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10">
        <p className="text-danger">{erro}</p>
        <button onClick={onBack} className="mt-4 text-accent-dark font-semibold">
          Voltar
        </button>
      </div>
    );
  }

  if (!produto) return <div className="max-w-3xl mx-auto px-4 py-10 text-ink-muted">Carregando...</div>;

  const previsaoDespacho = formatarPrevisaoDespacho(produto.vendedorHorarioFuncionamento);

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 pb-24">
      <button onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-ink mb-4">
        <ArrowLeft size={16} />
        Voltar
      </button>

      <PhotoCarousel fotos={produto.fotos} />

      {produto.videoPath && (
        <video controls className="w-full rounded-2xl mt-4 border border-border" src={`/api/uploads/${produto.videoPath}`} />
      )}

      <div className="mt-6">
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-secondary-light text-secondary">
          {produto.categoriaNome}
        </span>
        <h1 className="text-2xl font-extrabold text-ink mt-2 mb-4">{produto.titulo}</h1>

        <div className="grid grid-cols-3 gap-2 mb-5">
          {Object.entries(PLANOS).map(([chave, info]) => {
            const selecionado = plano === chave;
            return (
              <button
                key={chave}
                type="button"
                onClick={() => setPlano(chave)}
                aria-pressed={selecionado}
                className={`rounded-xl px-3 py-2.5 text-center transition ${
                  selecionado
                    ? "bg-accent text-white shadow-pop ring-2 ring-accent ring-offset-1"
                    : "bg-accent-light text-accent-dark hover:brightness-95"
                }`}
              >
                <p className="text-[11px] font-semibold uppercase opacity-90">{info.label}</p>
                <p className="text-lg font-extrabold leading-tight">{formatMoney(info.valorTotal)}</p>
              </button>
            );
          })}
        </div>

        {produto.descricao && <p className="text-ink mb-4 whitespace-pre-line">{produto.descricao}</p>}

        <div className="grid grid-cols-2 gap-3 text-sm text-ink-muted mb-4">
          <p className="flex items-center gap-1.5">
            <Weight size={16} /> {produto.pesoKg} kg
          </p>
          <p className="flex items-center gap-1.5">
            <Box size={16} /> {produto.volumeM3} m³
          </p>
          <p className="flex items-center gap-1.5 col-span-2">
            <MapPin size={16} /> {produto.vendedorNome}
            {produto.vendedorBairro && ` — ${produto.vendedorBairro}`}
          </p>
          <p className="flex items-center gap-1.5 col-span-2">
            <Truck size={16} />
            {produto.aceitaEntrega
              ? produto.raioEntregaKm
                ? `Este fornecedor faz entrega (até ${produto.raioEntregaKm} km)`
                : "Este fornecedor faz entrega"
              : "Somente retirada no local"}
          </p>
          {previsaoDespacho && (
            <p className="flex items-center gap-1.5 col-span-2">
              <Clock size={16} /> {previsaoDespacho}
            </p>
          )}
        </div>

        <div className="flex items-center gap-3 mb-4">
          <span className="text-sm font-semibold text-ink">Quantidade:</span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setQuantidade((q) => Math.max(1, q - 1))}
              className="w-8 h-8 rounded-full border border-border flex items-center justify-center"
            >
              -
            </button>
            <span className="w-6 text-center font-semibold">{quantidade}</span>
            <button
              onClick={() => setQuantidade((q) => q + 1)}
              className="w-8 h-8 rounded-full border border-border flex items-center justify-center"
            >
              +
            </button>
          </div>
        </div>

        {aviso && <p className="text-sm text-secondary mb-2">{aviso}</p>}

        <div className="flex flex-wrap gap-3">
          <button
            onClick={adicionar}
            className="inline-flex items-center gap-2 bg-accent text-white font-bold px-6 py-3 rounded-full"
          >
            <ShoppingCart size={18} />
            Adicionar ao carrinho
          </button>
          <button onClick={onIrParaCarrinho} className="text-sm font-semibold text-accent-dark underline">
            Ver carrinho
          </button>
        </div>
      </div>
    </div>
  );
}
