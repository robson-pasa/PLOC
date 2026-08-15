import { useEffect, useState } from "react";
import { ArrowLeft, MapPin, Weight, Box, Truck, ShoppingCart } from "lucide-react";
import { apiJson, formatMoney, adicionarAoCarrinho } from "../../api.js";
import PhotoCarousel from "../../components/PhotoCarousel.jsx";

export default function ProductDetailPage({ produtoId, onBack, onCarrinhoAtualizado, onIrParaCarrinho }) {
  const [produto, setProduto] = useState(null);
  const [erro, setErro] = useState("");
  const [quantidade, setQuantidade] = useState(1);
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    setProduto(null);
    apiJson(`/produtos/${produtoId}`)
      .then(setProduto)
      .catch(() => setErro("Não foi possível carregar esse produto."));
  }, [produtoId]);

  function adicionar() {
    try {
      adicionarAoCarrinho({
        produtoId: produto.id,
        titulo: produto.titulo,
        valorDiaria: produto.valorDiaria,
        capaPath: produto.fotos[0]?.path || null,
        vendedorId: produto.vendedorId,
        vendedorNome: produto.vendedorNome,
        quantidade,
      });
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
          adicionarAoCarrinho({
            produtoId: produto.id,
            titulo: produto.titulo,
            valorDiaria: produto.valorDiaria,
            capaPath: produto.fotos[0]?.path || null,
            vendedorId: produto.vendedorId,
            vendedorNome: produto.vendedorNome,
            quantidade,
          });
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
          <div className="rounded-xl bg-accent text-white px-3 py-2.5 text-center shadow-pop">
            <p className="text-[11px] font-semibold uppercase opacity-90">Diária</p>
            <p className="text-lg font-extrabold leading-tight">{formatMoney(produto.valorDiaria)}</p>
          </div>
          <div className="rounded-xl bg-accent-light px-3 py-2.5 text-center">
            <p className="text-[11px] font-semibold uppercase text-accent-dark opacity-90">Semanal</p>
            <p className="text-lg font-extrabold leading-tight text-accent-dark">{formatMoney(produto.valorSemanal)}</p>
          </div>
          <div className="rounded-xl bg-accent-light px-3 py-2.5 text-center">
            <p className="text-[11px] font-semibold uppercase text-accent-dark opacity-90">Mensal</p>
            <p className="text-lg font-extrabold leading-tight text-accent-dark">{formatMoney(produto.valorMensal)}</p>
          </div>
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
            <MapPin size={16} /> {produto.vendedorNome} — {produto.enderecoRetirada}
          </p>
          <p className="flex items-center gap-1.5 col-span-2">
            <Truck size={16} /> {produto.aceitaEntrega ? "Este fornecedor faz entrega" : "Somente retirada no local"}
          </p>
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
