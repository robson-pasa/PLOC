import { ShoppingCart } from "lucide-react";
import { formatMoney, getCarrinho, removerDoCarrinho, atualizarQuantidadeCarrinho } from "../../api.js";
import CartItemRow from "../../components/CartItemRow.jsx";

export default function CartPage({ carrinho, onCarrinhoAtualizado, setPage }) {
  function atualizar(produtoId, quantidade) {
    atualizarQuantidadeCarrinho(produtoId, quantidade);
    onCarrinhoAtualizado();
  }

  function remover(produtoId) {
    removerDoCarrinho(produtoId);
    onCarrinhoAtualizado();
  }

  if (!carrinho || !carrinho.itens.length) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <ShoppingCart className="mx-auto text-ink-muted mb-4" size={48} />
        <h1 className="text-xl font-bold text-ink mb-2">Seu carrinho está vazio</h1>
        <button onClick={() => setPage("catalogo")} className="text-accent-dark font-semibold underline">
          Ver catálogo
        </button>
      </div>
    );
  }

  const totalDiario = carrinho.itens.reduce((s, i) => s + i.valorDiaria * i.quantidade, 0);

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 pb-24">
      <h1 className="text-2xl font-bold text-ink mb-1">Carrinho</h1>
      <p className="text-sm text-ink-muted mb-6">Fornecedor: {carrinho.vendedorNome}</p>

      <div className="space-y-3 mb-6">
        {carrinho.itens.map((item) => (
          <CartItemRow
            key={item.produtoId}
            item={item}
            onQuantidadeChange={(q) => atualizar(item.produtoId, q)}
            onRemover={() => remover(item.produtoId)}
          />
        ))}
      </div>

      <div className="bg-surface border border-border rounded-xl p-4 mb-6 flex items-center justify-between">
        <span className="text-sm font-semibold text-ink-muted">Total por dia de locação</span>
        <span className="text-lg font-bold text-accent-dark">{formatMoney(totalDiario)}</span>
      </div>

      <button
        onClick={() => setPage("checkout")}
        className="w-full bg-accent text-white font-bold py-3 rounded-full"
      >
        Continuar para o checkout
      </button>
    </div>
  );
}
