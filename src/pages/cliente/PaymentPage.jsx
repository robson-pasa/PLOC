import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, CreditCard } from "lucide-react";
import { apiJson, postJson, formatMoney, limparCarrinho, setPagamentoPendente } from "../../api.js";
import PixQrDisplay from "../../components/PixQrDisplay.jsx";

const INTERVALO_POLLING_MS = 3000;

export default function PaymentPage({ resultado, onConcluido, onAlterarPedido }) {
  const [status, setStatus] = useState(resultado.status);
  const [provider, setProvider] = useState(null);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState("");
  const intervaloRef = useRef(null);

  // Pago ou recusado: não reabre mais este PIX ao recarregar a página.
  useEffect(() => {
    if (["aprovado", "pago", "recusado"].includes(status)) setPagamentoPendente(null);
  }, [status]);

  useEffect(() => {
    apiJson("/admin-config/publicas")
      .then((c) => setProvider(c.paymentProvider))
      .catch(() => setProvider("simulado"));
  }, []);

  async function verificarAgora() {
    setErro("");
    try {
      const r = await apiJson(`/checkout/pagamentos/${resultado.pagamentoId}/status`);
      setStatus(r.status);
    } catch (err) {
      setErro(err.message);
    }
  }

  useEffect(() => {
    if (!provider || provider === "simulado" || status === "aprovado" || status === "pago") return;
    intervaloRef.current = setInterval(verificarAgora, INTERVALO_POLLING_MS);
    return () => clearInterval(intervaloRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, status]);

  async function simularAprovacao() {
    setLoading(true);
    setErro("");
    try {
      await postJson(`/checkout/pagamentos/${resultado.pagamentoId}/simular-aprovacao`, {});
      setStatus("pago");
    } catch (err) {
      setErro(err.message);
    } finally {
      setLoading(false);
    }
  }

  if (status === "aprovado" || status === "pago") {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        <CheckCircle2 className="mx-auto text-secondary mb-4" size={56} />
        <h1 className="text-2xl font-bold text-ink mb-2">Locação confirmada!</h1>
        <p className="text-ink-muted mb-6">
          Pagamento de {formatMoney(resultado.valorTotal)} aprovado. Pedido #{resultado.pedidoId}.
        </p>
        <button
          onClick={() => {
            limparCarrinho();
            onConcluido();
          }}
          className="bg-accent text-white font-bold px-6 py-3 rounded-full"
        >
          Ver minhas locações
        </button>
      </div>
    );
  }

  if (status === "recusado") {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-ink mb-2">Pagamento recusado</h1>
        <p className="text-ink-muted mb-6">Não foi possível aprovar o pagamento do pedido #{resultado.pedidoId}. Tente novamente.</p>
        <button onClick={onConcluido} className="bg-accent text-white font-bold px-6 py-3 rounded-full">
          Voltar
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto px-4 py-10">
      <h1 className="text-xl font-bold text-ink mb-1">Pedido #{resultado.pedidoId}</h1>
      <p className="text-ink-muted text-sm mb-6">Total: {formatMoney(resultado.valorTotal)}</p>

      {resultado.linkPagamento ? (
        <div className="bg-surface border border-border rounded-xl p-4 text-center space-y-3">
          <CreditCard className="mx-auto text-accent" size={36} />
          <p className="text-sm text-ink">Pague com cartão na página segura do Asaas. Depois volte para esta tela.</p>
          <a
            href={resultado.linkPagamento}
            target="_blank"
            rel="noopener noreferrer"
            className="block w-full bg-accent text-white font-bold py-3 rounded-full"
          >
            Pagar com cartão
          </a>
        </div>
      ) : (
        <PixQrDisplay qrCodeBase64={resultado.qrCodeBase64} qrCodeTexto={resultado.qrCodeTexto} />
      )}

      {erro && <p className="text-sm text-danger mt-3">{erro}</p>}

      {provider && provider !== "simulado" ? (
        <>
          <button
            onClick={verificarAgora}
            className="w-full mt-4 inline-flex items-center justify-center gap-2 bg-accent text-white font-bold py-3 rounded-full"
          >
            <Loader2 size={16} className="animate-spin" />
            Aguardando confirmação — verificar agora
          </button>
          <p className="text-xs text-ink-muted mt-2 text-center">
            Assim que o pagamento cair, esta tela confirma sozinha. Pode ir ao app do banco e voltar — o pedido continua
            aqui.
          </p>
        </>
      ) : (
        <>
          <button
            onClick={simularAprovacao}
            disabled={loading}
            className="w-full mt-4 bg-accent text-white font-bold py-3 rounded-full disabled:opacity-50"
          >
            {loading ? "Confirmando..." : "Já paguei (simular aprovação)"}
          </button>
          <p className="text-xs text-ink-muted mt-2 text-center">
            Pagamento simulado nesta fase — em produção, isso confirma sozinho quando o PIX cai.
          </p>
        </>
      )}

      {onAlterarPedido && (
        <button
          type="button"
          onClick={() => {
            if (window.confirm("Voltar ao checkout para alterar o pedido? Este PIX deixa de valer e será gerado outro.")) onAlterarPedido();
          }}
          className="w-full mt-6 text-sm text-ink-muted underline"
        >
          Alterar o pedido
        </button>
      )}
    </div>
  );
}
