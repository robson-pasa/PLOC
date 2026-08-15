import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { postJson, formatMoney, limparCarrinho } from "../../api.js";
import PixQrDisplay from "../../components/PixQrDisplay.jsx";

export default function PaymentPage({ resultado, onConcluido }) {
  const [status, setStatus] = useState(resultado.status);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState("");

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

  return (
    <div className="max-w-md mx-auto px-4 py-10">
      <h1 className="text-xl font-bold text-ink mb-1">Pedido #{resultado.pedidoId}</h1>
      <p className="text-ink-muted text-sm mb-6">Total: {formatMoney(resultado.valorTotal)}</p>

      <PixQrDisplay qrCodeBase64={resultado.qrCodeBase64} qrCodeTexto={resultado.qrCodeTexto} />

      {erro && <p className="text-sm text-danger mt-3">{erro}</p>}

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
    </div>
  );
}
