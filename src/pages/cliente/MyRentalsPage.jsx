import { useEffect, useState } from "react";
import { apiJson, postJson, formatMoney } from "../../api.js";
import RentalStatusBadge from "../../components/RentalStatusBadge.jsx";

export default function MyRentalsPage() {
  const [locacoes, setLocacoes] = useState([]);
  const [loading, setLoading] = useState(true);

  function recarregar() {
    setLoading(true);
    apiJson("/locacoes/minhas")
      .then(setLocacoes)
      .catch(() => setLocacoes([]))
      .finally(() => setLoading(false));
  }

  useEffect(recarregar, []);

  async function solicitarDevolucao(id) {
    await postJson(`/locacoes/${id}/solicitar-devolucao`, {});
    recarregar();
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 pb-24">
      <h1 className="text-2xl font-bold text-ink mb-6">Minhas locações</h1>

      {loading ? (
        <p className="text-ink-muted">Carregando...</p>
      ) : locacoes.length === 0 ? (
        <p className="text-ink-muted">Você ainda não alugou nada.</p>
      ) : (
        <div className="space-y-3">
          {locacoes.map((l) => (
            <div key={l.id} className="bg-surface border border-border rounded-xl p-4">
              <div className="flex items-start justify-between gap-3 mb-2">
                <div>
                  <p className="font-bold text-ink">{l.produtoTitulo}</p>
                  <p className="text-xs text-ink-muted">
                    {l.quantidade}x — {l.dias} dia{l.dias > 1 ? "s" : ""} — {formatMoney(l.valorTotal)}
                  </p>
                </div>
                <RentalStatusBadge status={l.status} />
              </div>
              {l.status === "em_locacao" && (
                <button
                  onClick={() => solicitarDevolucao(l.id)}
                  className="text-sm font-semibold text-accent-dark underline"
                >
                  Solicitar devolução
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
