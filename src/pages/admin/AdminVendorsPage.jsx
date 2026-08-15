import { useEffect, useState } from "react";
import { Check, X, Pause, Play } from "lucide-react";
import { apiJson } from "../../api.js";

const STATUS_STYLE = {
  pendente: "bg-accent-light text-accent-dark",
  aprovado: "bg-secondary-light text-secondary",
  rejeitado: "bg-danger-light text-danger",
  suspenso: "bg-danger-light text-danger",
};

export default function AdminVendorsPage() {
  const [vendedores, setVendedores] = useState([]);
  const [loading, setLoading] = useState(true);

  function recarregar() {
    setLoading(true);
    apiJson("/vendedores/admin")
      .then(setVendedores)
      .catch(() => setVendedores([]))
      .finally(() => setLoading(false));
  }

  useEffect(recarregar, []);

  async function acao(id, rota) {
    await apiJson(`/vendedores/${id}/${rota}`, { method: "POST" });
    recarregar();
  }

  const pendentes = vendedores.filter((v) => v.status === "pendente");
  const outros = vendedores.filter((v) => v.status !== "pendente");

  return (
    <div>
      <h2 className="text-lg font-bold text-ink mb-4">Fornecedores pendentes ({pendentes.length})</h2>
      <div className="space-y-2 mb-8">
        {pendentes.length === 0 && <p className="text-ink-muted text-sm">Nenhum cadastro pendente.</p>}
        {pendentes.map((v) => (
          <div key={v.id} className="bg-surface border border-border rounded-xl p-4">
            <p className="font-bold text-ink">{v.nomeFantasia}</p>
            <p className="text-xs text-ink-muted">
              {v.email} · {v.telefone} · {v.cpfCnpj}
            </p>
            <p className="text-xs text-ink-muted mb-3">{v.enderecoRetirada}</p>
            <div className="flex gap-2">
              <button onClick={() => acao(v.id, "aprovar")} className="inline-flex items-center gap-1 text-sm font-semibold px-3 py-1.5 rounded-lg bg-secondary text-white">
                <Check size={14} /> Aprovar
              </button>
              <button onClick={() => acao(v.id, "rejeitar")} className="inline-flex items-center gap-1 text-sm font-semibold px-3 py-1.5 rounded-lg border border-danger text-danger">
                <X size={14} /> Rejeitar
              </button>
            </div>
          </div>
        ))}
      </div>

      <h2 className="text-lg font-bold text-ink mb-4">Todos os fornecedores</h2>
      {loading ? (
        <p className="text-ink-muted">Carregando...</p>
      ) : (
        <div className="space-y-2">
          {outros.map((v) => (
            <div key={v.id} className="flex items-center justify-between gap-3 bg-surface border border-border rounded-xl p-3">
              <div className="min-w-0">
                <p className="font-semibold text-ink truncate">{v.nomeFantasia}</p>
                <p className="text-xs text-ink-muted truncate">{v.email}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className={`text-xs font-semibold px-2 py-1 rounded-full ${STATUS_STYLE[v.status]}`}>{v.status}</span>
                {v.status === "aprovado" && (
                  <button onClick={() => acao(v.id, "suspender")} title="Suspender" className="p-1.5 rounded-lg text-ink-muted hover:text-danger hover:bg-danger-light">
                    <Pause size={16} />
                  </button>
                )}
                {v.status === "suspenso" && (
                  <button onClick={() => acao(v.id, "reativar")} title="Reativar" className="p-1.5 rounded-lg text-ink-muted hover:text-secondary hover:bg-secondary-light">
                    <Play size={16} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
