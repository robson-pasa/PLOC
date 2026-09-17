import { useEffect, useId, useRef, useState } from "react";
import { getMercadoPago } from "../mercadopago.js";

// Formulário de cartão de teste (dev local, sem MERCADOPAGO_PUBLIC_KEY configurada ainda).
// Nunca usado em produção — lá o Brick da Mercado Pago assume, e o dado do cartão nem passa pelo nosso código.
function CartaoTeste({ onToken }) {
  const [cartao, setCartao] = useState({ numero: "", validade: "", cvv: "", nome: "" });
  return (
    <div className="space-y-2">
      <p className="text-xs text-accent-dark bg-accent-light rounded-lg p-2">
        Modo de teste (sem Mercado Pago configurado) — qualquer dado aprova na hora.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <input
          className="col-span-2 rounded-lg border border-border bg-surface px-3 py-2 text-ink"
          placeholder="Número do cartão"
          value={cartao.numero}
          onChange={(e) => setCartao((c) => ({ ...c, numero: e.target.value }))}
        />
        <input
          className="rounded-lg border border-border bg-surface px-3 py-2 text-ink"
          placeholder="Validade"
          value={cartao.validade}
          onChange={(e) => setCartao((c) => ({ ...c, validade: e.target.value }))}
        />
        <input
          className="rounded-lg border border-border bg-surface px-3 py-2 text-ink"
          placeholder="CVV"
          value={cartao.cvv}
          onChange={(e) => setCartao((c) => ({ ...c, cvv: e.target.value }))}
        />
      </div>
      <button
        type="button"
        onClick={() => onToken(cartao)}
        className="w-full py-2.5 rounded-lg bg-accent text-white font-semibold"
      >
        Usar este cartão de teste
      </button>
    </div>
  );
}

export default function CartaoMercadoPago({ publicKey, valor, onToken, onErro }) {
  const containerId = `mp-card-${useId().replace(/:/g, "")}`;
  const containerRef = useRef(null);
  const brickRef = useRef(null);
  const [carregando, setCarregando] = useState(!!publicKey);

  useEffect(() => {
    if (!publicKey) return;
    let cancelado = false;
    setCarregando(true);

    getMercadoPago(publicKey)
      .then((mp) => {
        if (cancelado) return;
        return mp.bricks().create("cardPayment", containerId, {
          initialization: { amount: valor },
          callbacks: {
            onReady: () => setCarregando(false),
            onSubmit: (dados) =>
              new Promise((resolve) => {
                onToken({
                  token: dados.token,
                  installments: dados.installments,
                  paymentMethodId: dados.payment_method_id,
                  issuerId: dados.issuer_id,
                  payerEmail: dados.payer?.email,
                  payerDocType: dados.payer?.identification?.type,
                  payerDocNumber: dados.payer?.identification?.number,
                });
                resolve();
              }),
            onError: (erro) => {
              console.error("Erro no formulário de cartão:", erro);
              onErro?.("Não foi possível processar o cartão. Confira os dados e tente de novo.");
            },
          },
        });
      })
      .then((brick) => {
        if (!cancelado) brickRef.current = brick;
      })
      .catch((err) => {
        if (!cancelado) onErro?.(err.message || "Não foi possível carregar o formulário de cartão.");
      });

    return () => {
      cancelado = true;
      brickRef.current?.unmount?.();
      brickRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publicKey, containerId]);

  if (!publicKey) return <CartaoTeste onToken={onToken} />;

  return (
    <div>
      {carregando && <p className="text-xs text-ink-muted mb-2">Carregando formulário de pagamento seguro...</p>}
      <div id={containerId} ref={containerRef} />
    </div>
  );
}
