import { useEffect, useState } from "react";
import { Plus, Pencil, Play, Pause, Trash2 } from "lucide-react";
import { apiJson } from "../../api.js";

const STATUS_LABEL = {
  rascunho: "Rascunho",
  em_analise: "Em análise",
  publicado: "Publicado",
  pausado: "Pausado",
  reprovado: "Reprovado",
};
const STATUS_STYLE = {
  rascunho: "bg-accent-light text-accent-dark",
  em_analise: "bg-brand-light text-brand",
  publicado: "bg-secondary-light text-secondary",
  pausado: "bg-border text-ink-muted",
  reprovado: "bg-danger-light text-danger",
};

export default function VendorProductsPage({ onEditar, onNovo }) {
  const [produtos, setProdutos] = useState([]);
  const [loading, setLoading] = useState(true);

  function recarregar() {
    setLoading(true);
    apiJson("/produtos/vendedor/meus")
      .then(setProdutos)
      .catch(() => setProdutos([]))
      .finally(() => setLoading(false));
  }

  useEffect(recarregar, []);

  async function publicar(id) {
    try {
      const { status } = await apiJson(`/produtos/${id}/publicar`, { method: "POST" });
      if (status === "em_analise") alert("Produto enviado para aprovação. Ele aparece no site assim que a PLOC aprovar.");
      recarregar();
    } catch (err) {
      alert(err.message);
    }
  }

  async function pausar(id) {
    await apiJson(`/produtos/${id}/pausar`, { method: "POST" });
    recarregar();
  }

  async function excluir(id) {
    if (!window.confirm("Excluir este produto e todas as fotos dele?")) return;
    await apiJson(`/produtos/${id}`, { method: "DELETE" });
    recarregar();
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-ink">Meus produtos</h2>
        <button onClick={onNovo} className="inline-flex items-center gap-1.5 text-sm font-semibold px-3 py-2 rounded-lg bg-accent text-white">
          <Plus size={16} />
          Novo produto
        </button>
      </div>

      {loading ? (
        <p className="text-ink-muted">Carregando...</p>
      ) : produtos.length === 0 ? (
        <p className="text-ink-muted">Você ainda não cadastrou nenhum produto.</p>
      ) : (
        <div className="space-y-2">
          {produtos.map((p) => (
            <div key={p.id} className="bg-surface border border-border rounded-xl p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-ink truncate">{p.titulo}</p>
                <p className="text-xs text-ink-muted">
                  {p.categoriaNome} · {p.totalFotos} foto(s) · estoque {p.quantidadeTotal}
                </p>
                {p.status === "reprovado" && p.motivoReprovacao && (
                  <p className="text-xs text-danger mt-0.5">Motivo: {p.motivoReprovacao} — corrija e envie de novo.</p>
                )}
                {p.status === "em_analise" && <p className="text-xs text-ink-muted mt-0.5">Aguardando aprovação da PLOC.</p>}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className={`text-xs font-semibold px-2 py-1 rounded-full ${STATUS_STYLE[p.status]}`}>{STATUS_LABEL[p.status]}</span>
                <button onClick={() => onEditar(p.id)} title="Editar" className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-accent-light">
                  <Pencil size={16} />
                </button>
                {p.status === "em_analise" ? null : p.status !== "publicado" ? (
                  <button onClick={() => publicar(p.id)} title={p.status === "reprovado" ? "Enviar de novo para aprovação" : "Publicar"} className="p-1.5 rounded-lg text-ink-muted hover:text-secondary hover:bg-secondary-light">
                    <Play size={16} />
                  </button>
                ) : (
                  <button onClick={() => pausar(p.id)} title="Pausar" className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-accent-light">
                    <Pause size={16} />
                  </button>
                )}
                <button onClick={() => excluir(p.id)} title="Excluir" className="p-1.5 rounded-lg text-ink-muted hover:text-danger hover:bg-danger-light">
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
