import { useEffect, useState } from "react";
import { CircleAlert, Phone } from "lucide-react";
import { apiJson, formatMoney } from "../../api.js";
import RentalStatusBadge from "../../components/RentalStatusBadge.jsx";
import WhatsAppLink from "../../components/WhatsAppLink.jsx";
import DeliveryStatus from "../../components/DeliveryStatus.jsx";

export default function VendorRentalsPage() {
  const [locacoes, setLocacoes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [danoAberto, setDanoAberto] = useState(null);
  const [danoDescricao, setDanoDescricao] = useState("");
  const [danoValor, setDanoValor] = useState("");
  const [danoFotos, setDanoFotos] = useState([]);
  const [enviandoDano, setEnviandoDano] = useState(false);

  function recarregar() {
    setLoading(true);
    apiJson("/locacoes/vendedor")
      .then(setLocacoes)
      .catch(() => setLocacoes([]))
      .finally(() => setLoading(false));
  }

  useEffect(recarregar, []);

  async function confirmarRetirada(id) {
    try {
      await apiJson(`/locacoes/${id}/confirmar-retirada`, { method: "POST" });
    } catch (err) {
      alert(err.message);
    }
    recarregar();
  }

  async function confirmarDevolucao(id) {
    await apiJson(`/locacoes/${id}/confirmar-devolucao`, { method: "POST" });
    recarregar();
  }

  async function enviarDano(id) {
    setEnviandoDano(true);
    try {
      const formData = new FormData();
      formData.append("descricao", danoDescricao);
      formData.append("valor", danoValor);
      danoFotos.forEach((f) => formData.append("fotos", f));
      await apiJson(`/locacoes/${id}/reportar-dano`, { method: "POST", body: formData });
      setDanoAberto(null);
      setDanoDescricao("");
      setDanoValor("");
      setDanoFotos([]);
      recarregar();
    } finally {
      setEnviandoDano(false);
    }
  }

  const locacoesOrdenadas = [...locacoes].sort(
    (a, b) => (b.recebimentoAvariaReportada ? 1 : 0) - (a.recebimentoAvariaReportada ? 1 : 0)
  );

  return (
    <div>
      <h2 className="text-lg font-bold text-ink mb-4">Locações recebidas</h2>
      {loading ? (
        <p className="text-ink-muted">Carregando...</p>
      ) : locacoes.length === 0 ? (
        <p className="text-ink-muted">Nenhuma locação ainda.</p>
      ) : (
        <div className="space-y-3">
          {locacoesOrdenadas.map((l) => (
            <div key={l.id} className="bg-surface border border-border rounded-xl p-3">
              <div className="flex items-start justify-between gap-3 mb-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-accent-dark">
                    Pedido #{l.pedidoId} · {new Date(l.pedidoCriadoEm).toLocaleDateString("pt-BR")}
                  </p>
                  <p className="font-semibold text-ink">{l.produtoTitulo}</p>
                  <p className="text-xs text-ink-muted">
                    {l.clienteNome ? `${l.clienteNome} · ` : ""}
                    {l.quantidade}x · {l.dias} dia{l.dias > 1 ? "s" : ""} · {l.tipoEntregaIda === "entrega" ? "Entrega" : "Retirada"}
                  </p>
                  {l.enderecoEntrega && <p className="text-xs text-ink-muted">Entregar em: {l.enderecoEntrega}</p>}
                </div>
                <RentalStatusBadge status={l.status} />
              </div>

              <DeliveryStatus entrega={l.entrega} quem="fornecedor" onPrazoAcabou={recarregar} />

              <div className={`grid ${l.valorDescontoCupom ? "grid-cols-4" : "grid-cols-3"} gap-2 text-xs bg-bg rounded-lg p-2 mb-2`}>
                <div>
                  <p className="text-ink-muted">Aluguel</p>
                  <p className="font-semibold text-ink">{formatMoney(l.valorAluguel)}</p>
                </div>
                <div>
                  <p className="text-ink-muted">Comissão ({l.comissaoPercentual}%)</p>
                  <p className="font-semibold text-ink">− {formatMoney(l.valorComissao)}</p>
                </div>
                {l.valorDescontoCupom > 0 && (
                  <div>
                    <p className="text-ink-muted">Cupom</p>
                    <p className="font-semibold text-ink">− {formatMoney(l.valorDescontoCupom)}</p>
                  </div>
                )}
                <div>
                  <p className="text-ink-muted">Você recebe</p>
                  <p className="font-bold text-secondary">{formatMoney(l.valorAReceber)}</p>
                </div>
              </div>

              {l.recebimentoAvariaReportada && (
                <div className="bg-accent-light rounded-lg px-2 py-1.5 mb-2">
                  <p className="flex items-center gap-1.5 text-xs text-accent-dark">
                    <CircleAlert size={13} />
                    O cliente reportou uma avaria já no recebimento — confira antes de contestar dano na devolução.
                  </p>
                  <div className="flex items-center gap-3 mt-1 text-xs text-accent-dark">
                    <span className="inline-flex items-center gap-1">
                      <Phone size={12} /> {l.clienteNome}: {l.clienteTelefone}
                    </span>
                    <WhatsAppLink telefone={l.clienteTelefone} texto="Responder no WhatsApp" />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {l.status === "pago" && (!l.entrega || l.entrega.responsavel === "fornecedor") && (
                  <button onClick={() => confirmarRetirada(l.id)} className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-secondary text-white">
                    {l.entrega ? "Confirmar que entreguei" : "Confirmar retirada/entrega"}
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

              {l.fotosDevolucao.length > 0 && (
                <div className="flex gap-2 mt-2">
                  {l.fotosDevolucao.map((f) => (
                    <img key={f.id} src={`/api/uploads/${f.path}`} alt="" className="w-14 h-14 rounded-lg object-cover border border-border" />
                  ))}
                </div>
              )}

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
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => setDanoFotos(Array.from(e.target.files || []))}
                    className="text-sm"
                  />
                  <div className="flex gap-2">
                    <button onClick={() => setDanoAberto(null)} className="flex-1 text-sm py-2 rounded-lg border border-border">
                      Cancelar
                    </button>
                    <button
                      onClick={() => enviarDano(l.id)}
                      disabled={enviandoDano}
                      className="flex-1 text-sm py-2 rounded-lg bg-danger text-white disabled:opacity-50"
                    >
                      {enviandoDano ? "Enviando..." : "Enviar"}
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
