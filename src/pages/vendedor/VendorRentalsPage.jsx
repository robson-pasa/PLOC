import { useEffect, useState } from "react";
import { apiJson, formatMoney } from "../../api.js";
import RentalStatusBadge from "../../components/RentalStatusBadge.jsx";

export default function VendorRentalsPage() {
  const [locacoes, setLocacoes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [danoAberto, setDanoAberto] = useState(null);
  const [danoDescricao, setDanoDescricao] = useState("");
  const [danoValor, setDanoValor] = useState("");

  function recarregar() {
    setLoading(true);
    apiJson("/locacoes/vendedor")
      .then(setLocacoes)
      .catch(() => setLocacoes([]))
      .finally(() => setLoading(false));
  }

  useEffect(recarregar, []);

  async function confirmarRetirada(id) {
    await apiJson(`/locacoes/${id}/confirmar-retirada`, { method: "POST" });
    recarregar();
  }

  async function confirmarDevolucao(id) {
    await apiJson(`/locacoes/${id}/confirmar-devolucao`, { method: "POST" });
    recarregar();
  }

  async function enviarDano(id) {
    await apiJson(`/locacoes/${id}/reportar-dano`, {
      method: "POST",
      body: JSON.stringify({ descricao: danoDescricao, valor: danoValor }),
      headers: { "Content-Type": "application/json" },
    });
    setDanoAberto(null);
    setDanoDescricao("");
    setDanoValor("");
    recarregar();
  }

  return (
    <div>
      <h2 className="text-lg font-bold text-ink mb-4">Locações recebidas</h2>
      {loading ? (
        <p className="text-ink-muted">Carregando...</p>
      ) : locacoes.length === 0 ? (
        <p className="text-ink-muted">Nenhuma locação ainda.</p>
      ) : (
        <div className="space-y-3">
          {locacoes.map((l) => (
            <div key={l.id} className="bg-surface border border-border rounded-xl p-3">
              <div className="flex items-start justify-between gap-3 mb-2">
                <div>
                  <p className="font-semibold text-ink">{l.produtoTitulo}</p>
                  <p className="text-xs text-ink-muted">
                    {l.quantidade}x · {l.dias}d · {formatMoney(l.valorTotal)} · {l.tipoEntregaIda === "entrega" ? "Entrega" : "Retirada"}
                  </p>
                  {l.enderecoEntrega && <p className="text-xs text-ink-muted">Entregar em: {l.enderecoEntrega}</p>}
                </div>
                <RentalStatusBadge status={l.status} />
              </div>

              <div className="flex flex-wrap gap-2">
                {l.status === "pago" && (
                  <button onClick={() => confirmarRetirada(l.id)} className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-secondary text-white">
                    Confirmar retirada/entrega
                  </button>
                )}
                {["em_locacao", "devolucao_solicitada"].includes(l.status) && (
                  <button onClick={() => confirmarDevolucao(l.id)} className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-secondary text-white">
                    Confirmar devolução
                  </button>
                )}
                {l.status === "em_locacao" && !l.danoReportado && (
                  <button
                    onClick={() => setDanoAberto(l.id)}
                    className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-danger text-danger"
                  >
                    Reportar dano
                  </button>
                )}
                {l.danoReportado && (
                  <span className="text-xs text-danger font-semibold">
                    Dano reportado ({l.danoStatus}) — {formatMoney(l.danoValor)}
                  </span>
                )}
              </div>

              {danoAberto === l.id && (
                <div className="mt-3 border-t border-border pt-3 space-y-2">
                  <textarea
                    placeholder="Descreva o dano"
                    className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm"
                    value={danoDescricao}
                    onChange={(e) => setDanoDescricao(e.target.value)}
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Valor do dano (R$)"
                    className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm"
                    value={danoValor}
                    onChange={(e) => setDanoValor(e.target.value)}
                  />
                  <div className="flex gap-2">
                    <button onClick={() => setDanoAberto(null)} className="flex-1 text-sm py-2 rounded-lg border border-border">
                      Cancelar
                    </button>
                    <button onClick={() => enviarDano(l.id)} className="flex-1 text-sm py-2 rounded-lg bg-danger text-white">
                      Enviar
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
