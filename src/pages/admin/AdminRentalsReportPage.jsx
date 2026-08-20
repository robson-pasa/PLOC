import { useEffect, useState } from "react";
import { CircleAlert } from "lucide-react";
import { apiJson, formatMoney } from "../../api.js";
import RentalStatusBadge from "../../components/RentalStatusBadge.jsx";

export default function AdminRentalsReportPage() {
  const [locacoes, setLocacoes] = useState([]);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);

  function recarregar() {
    setLoading(true);
    const qs = status ? `?status=${status}` : "";
    apiJson(`/locacoes/admin/relatorio${qs}`)
      .then(setLocacoes)
      .catch(() => setLocacoes([]))
      .finally(() => setLoading(false));
  }

  useEffect(recarregar, [status]);

  async function cancelar(id) {
    if (!window.confirm("Cancelar esta locação?")) return;
    await apiJson(`/locacoes/admin/${id}/cancelar`, { method: "POST" });
    recarregar();
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-ink">Relatório de locações</h2>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-border bg-surface px-3 py-1.5 text-sm">
          <option value="">Todos os status</option>
          <option value="aguardando_pagamento">Aguardando pagamento</option>
          <option value="pago">Pago</option>
          <option value="em_locacao">Em locação</option>
          <option value="devolvido">Devolvido</option>
          <option value="cancelado">Cancelado</option>
        </select>
      </div>

      {loading ? (
        <p className="text-ink-muted">Carregando...</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-ink-muted border-b border-border">
                <th className="py-2 pr-3">Produto</th>
                <th className="py-2 pr-3">Fornecedor</th>
                <th className="py-2 pr-3">Cliente</th>
                <th className="py-2 pr-3">Valor</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3"></th>
              </tr>
            </thead>
            <tbody>
              {locacoes.map((l) => (
                <tr key={l.id} className="border-b border-border">
                  <td className="py-2 pr-3 font-semibold text-ink">
                    <span className="inline-flex items-center gap-1.5">
                      {l.produtoTitulo}
                      {(l.danoReportado || l.recebimentoAvariaReportada) && (
                        <CircleAlert size={14} className="text-danger" title="Tem avaria reportada" />
                      )}
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-ink-muted">{l.vendedorNome}</td>
                  <td className="py-2 pr-3 text-ink-muted">
                    {l.clienteNome} ({l.clienteTelefone})
                  </td>
                  <td className="py-2 pr-3 text-ink-muted">{formatMoney(l.valorTotal)}</td>
                  <td className="py-2 pr-3">
                    <RentalStatusBadge status={l.status} />
                  </td>
                  <td className="py-2 pr-3">
                    {!["em_locacao", "devolucao_solicitada", "devolvido", "cancelado", "cancelado_expirado"].includes(l.status) && (
                      <button onClick={() => cancelar(l.id)} className="text-xs font-semibold text-danger underline">
                        Cancelar
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
