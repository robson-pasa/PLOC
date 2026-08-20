import { useEffect, useState } from "react";
import { CircleAlert } from "lucide-react";
import { apiJson, postJson, formatMoney } from "../../api.js";
import RentalStatusBadge from "../../components/RentalStatusBadge.jsx";

export default function MyRentalsPage() {
  const [locacoes, setLocacoes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [avariaAberta, setAvariaAberta] = useState(null);
  const [avariaDescricao, setAvariaDescricao] = useState("");
  const [avariaFotos, setAvariaFotos] = useState([]);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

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

  async function enviarAvaria(id) {
    if (!avariaDescricao.trim()) {
      setErro("Descreva a avaria encontrada.");
      return;
    }
    setEnviando(true);
    setErro("");
    try {
      const formData = new FormData();
      formData.append("descricao", avariaDescricao);
      avariaFotos.forEach((f) => formData.append("fotos", f));
      await apiJson(`/locacoes/${id}/reportar-avaria-recebimento`, { method: "POST", body: formData });
      setAvariaAberta(null);
      setAvariaDescricao("");
      setAvariaFotos([]);
      recarregar();
    } catch (err) {
      setErro(err.message);
    } finally {
      setEnviando(false);
    }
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

              <div className="flex flex-wrap gap-3">
                {l.status === "em_locacao" && (
                  <button onClick={() => solicitarDevolucao(l.id)} className="text-sm font-semibold text-accent-dark underline">
                    Solicitar devolução
                  </button>
                )}
                {l.status === "em_locacao" && !l.recebimentoAvariaReportada && (
                  <button
                    onClick={() => setAvariaAberta(avariaAberta === l.id ? null : l.id)}
                    className="inline-flex items-center gap-1 text-sm font-semibold text-danger underline"
                  >
                    <CircleAlert size={14} />
                    Reportar avaria no recebimento
                  </button>
                )}
              </div>

              {l.recebimentoAvariaReportada && (
                <div className="mt-3 border-t border-border pt-3">
                  <p className="text-xs font-semibold text-danger mb-1">Avaria reportada no recebimento</p>
                  <p className="text-sm text-ink-muted mb-2">{l.recebimentoAvariaDescricao}</p>
                  {l.fotosRecebimento.length > 0 && (
                    <div className="flex gap-2">
                      {l.fotosRecebimento.map((f) => (
                        <img key={f.id} src={`/api/uploads/${f.path}`} alt="" className="w-16 h-16 rounded-lg object-cover border border-border" />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {avariaAberta === l.id && (
                <div className="mt-3 border-t border-border pt-3 space-y-2">
                  <p className="text-xs text-ink-muted">
                    Registre aqui qualquer avaria que o produto já tinha ao chegar, com fotos — isso te protege de ser
                    cobrado por um dano que não foi seu.
                  </p>
                  <textarea
                    placeholder="Descreva o que encontrou de errado"
                    className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm"
                    value={avariaDescricao}
                    onChange={(e) => setAvariaDescricao(e.target.value)}
                  />
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => setAvariaFotos(Array.from(e.target.files || []))}
                    className="text-sm"
                  />
                  {erro && <p className="text-sm text-danger">{erro}</p>}
                  <div className="flex gap-2">
                    <button onClick={() => setAvariaAberta(null)} className="flex-1 text-sm py-2 rounded-lg border border-border">
                      Cancelar
                    </button>
                    <button
                      onClick={() => enviarAvaria(l.id)}
                      disabled={enviando}
                      className="flex-1 text-sm py-2 rounded-lg bg-danger text-white disabled:opacity-50"
                    >
                      {enviando ? "Enviando..." : "Enviar"}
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
