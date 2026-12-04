import { useEffect, useRef, useState } from "react";
import { CircleAlert, Phone, Loader2 } from "lucide-react";
import { apiJson, postJson, formatMoney } from "../../api.js";
import RentalStatusBadge from "../../components/RentalStatusBadge.jsx";
import WhatsAppLink from "../../components/WhatsAppLink.jsx";
import PixQrDisplay from "../../components/PixQrDisplay.jsx";
import CartaoMercadoPago from "../../components/CartaoMercadoPago.jsx";
import DeliveryStatus from "../../components/DeliveryStatus.jsx";

const STATUS_COM_FORNECEDOR = ["pago", "aguardando_retirada_entrega", "em_locacao", "devolucao_solicitada", "devolvido"];
const INTERVALO_POLLING_MS = 3000;

function BlocoDano({ locacao, onAtualizado, config }) {
  const [formaPagamento, setFormaPagamento] = useState("pix");
  const [pagando, setPagando] = useState(false);
  const [simulando, setSimulando] = useState(false);
  const [erro, setErro] = useState("");
  const intervaloRef = useRef(null);

  const provider = config?.paymentProvider || "simulado";

  useEffect(() => {
    if (provider !== "mercadopago" || locacao.danoStatus !== "cobranca_gerada" || !locacao.danoPagamento) return;
    intervaloRef.current = setInterval(async () => {
      try {
        const r = await apiJson(`/locacoes/danos-pagamentos/${locacao.danoPagamento.id}/status`);
        if (r.danoStatus !== locacao.danoStatus) onAtualizado();
      } catch {
        /* tenta de novo no próximo ciclo */
      }
    }, INTERVALO_POLLING_MS);
    return () => clearInterval(intervaloRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, locacao.danoStatus, locacao.danoPagamento?.id]);

  if (!locacao.danoReportado) return null;

  async function pagar(dadosCartao) {
    setErro("");
    setPagando(true);
    try {
      await postJson(`/locacoes/${locacao.id}/pagar-dano`, { formaPagamento, dadosCartao });
      onAtualizado();
    } catch (err) {
      setErro(err.message);
    } finally {
      setPagando(false);
    }
  }

  async function verificarAgora() {
    try {
      const r = await apiJson(`/locacoes/danos-pagamentos/${locacao.danoPagamento.id}/status`);
      if (r.danoStatus !== locacao.danoStatus) onAtualizado();
    } catch (err) {
      setErro(err.message);
    }
  }

  async function simularAprovacao() {
    setSimulando(true);
    try {
      await postJson(`/locacoes/danos-pagamentos/${locacao.danoPagamento.id}/simular-aprovacao`, {});
      onAtualizado();
    } finally {
      setSimulando(false);
    }
  }

  return (
    <div className="mt-3 border-t border-border pt-3">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-danger mb-1">
        <CircleAlert size={15} />
        Avaria reportada pelo fornecedor
      </p>
      <p className="text-sm text-ink-muted mb-1">{locacao.danoDescricao}</p>
      <p className="text-sm font-semibold text-ink mb-2">Valor: {formatMoney(locacao.danoValor)}</p>
      {locacao.fotosDevolucao.length > 0 && (
        <div className="flex gap-2 mb-2">
          {locacao.fotosDevolucao.map((f) => (
            <img key={f.id} src={`/api/uploads/${f.path}`} alt="" className="w-16 h-16 rounded-lg object-cover border border-border" />
          ))}
        </div>
      )}

      {locacao.danoStatus === "reportado" && (
        <p className="text-xs text-ink-muted bg-bg border border-border rounded-lg p-2">
          A PLOC está analisando esse pedido de cobrança. Assim que for aprovado, você poderá pagar por aqui.
        </p>
      )}

      {locacao.danoStatus === "aprovado_admin" && (
        <div className="space-y-2">
          <div className="flex gap-2">
            <button
              onClick={() => setFormaPagamento("pix")}
              className={`flex-1 py-2 rounded-lg text-sm font-semibold border ${formaPagamento === "pix" ? "bg-accent text-white border-accent" : "border-border text-ink-muted"}`}
            >
              PIX
            </button>
            <button
              onClick={() => setFormaPagamento("cartao")}
              className={`flex-1 py-2 rounded-lg text-sm font-semibold border ${formaPagamento === "cartao" ? "bg-accent text-white border-accent" : "border-border text-ink-muted"}`}
            >
              Cartão de crédito
            </button>
          </div>
          {erro && <p className="text-sm text-danger">{erro}</p>}
          {formaPagamento === "pix" ? (
            <button onClick={() => pagar()} disabled={pagando} className="w-full py-2.5 rounded-lg bg-danger text-white font-semibold disabled:opacity-50">
              {pagando ? "Processando..." : `Pagar ${formatMoney(locacao.danoValor)}`}
            </button>
          ) : (
            <CartaoMercadoPago
              key={locacao.id}
              publicKey={config?.mercadoPagoPublicKey || ""}
              valor={Number(locacao.danoValor)}
              onToken={pagar}
              onErro={setErro}
            />
          )}
        </div>
      )}

      {locacao.danoStatus === "cobranca_gerada" && locacao.danoPagamento && (
        <div className="space-y-2">
          {locacao.danoPagamento.metodo === "pix" && <PixQrDisplay qrCodeTexto={locacao.danoPagamento.qrCodeTexto} />}
          {provider === "mercadopago" ? (
            <button
              onClick={verificarAgora}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-accent text-white font-semibold"
            >
              <Loader2 size={16} className="animate-spin" />
              Aguardando confirmação — verificar agora
            </button>
          ) : locacao.danoPagamento.metodo === "pix" ? (
            <button
              onClick={simularAprovacao}
              disabled={simulando}
              className="w-full py-2.5 rounded-lg bg-accent text-white font-semibold disabled:opacity-50"
            >
              {simulando ? "Confirmando..." : "Já paguei (simular aprovação)"}
            </button>
          ) : (
            <p className="text-sm text-ink-muted">Pagamento com cartão em processamento...</p>
          )}
        </div>
      )}

      {locacao.danoStatus === "pago" && <p className="text-sm font-semibold text-secondary">Cobrança de avaria paga. Obrigado.</p>}
    </div>
  );
}

export default function MyRentalsPage() {
  const [locacoes, setLocacoes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [avariaAberta, setAvariaAberta] = useState(null);
  const [avariaDescricao, setAvariaDescricao] = useState("");
  const [avariaFotos, setAvariaFotos] = useState([]);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [config, setConfig] = useState(null);

  function recarregar() {
    setLoading(true);
    apiJson("/locacoes/minhas")
      .then(setLocacoes)
      .catch(() => setLocacoes([]))
      .finally(() => setLoading(false));
  }

  useEffect(recarregar, []);
  useEffect(() => {
    apiJson("/admin-config/publicas").then(setConfig).catch(() => {});
  }, []);

  async function confirmarRecebimento(pedidoId) {
    if (!window.confirm("Confirmar que você recebeu o produto? Isso libera o pagamento de quem fez a entrega.")) return;
    try {
      await postJson(`/locacoes/pedidos/${pedidoId}/confirmar-recebimento`, {});
      recarregar();
    } catch (err) {
      alert(err.message);
    }
  }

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

              <DeliveryStatus entrega={l.entrega} quem="cliente" onPrazoAcabou={recarregar} />
              {l.entrega?.status === "entregue" && (
                <button
                  onClick={() => confirmarRecebimento(l.pedidoId)}
                  className="w-full mb-2 bg-secondary text-white text-sm font-bold py-2.5 rounded-full"
                >
                  Recebi o produto
                </button>
              )}

              {STATUS_COM_FORNECEDOR.includes(l.status) && (
                <div className="flex items-center gap-3 text-xs text-ink-muted mb-2">
                  <span className="inline-flex items-center gap-1">
                    <Phone size={13} /> {l.vendedorNome}: {l.vendedorTelefone}
                  </span>
                  <WhatsAppLink telefone={l.vendedorTelefone} texto="Fale com o fornecedor" />
                </div>
              )}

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

              <BlocoDano locacao={l} onAtualizado={recarregar} config={config} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
