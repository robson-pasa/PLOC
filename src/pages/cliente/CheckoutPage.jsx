import { useEffect, useState } from "react";
import { apiJson, postJson, formatMoney, setToken, decodeToken } from "../../api.js";
import ContractAcceptBox from "../../components/ContractAcceptBox.jsx";
import AddressForm from "../../components/AddressForm.jsx";
import OtpInput from "../../components/OtpInput.jsx";

const inputClass =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 text-ink focus:outline-none focus:ring-2 focus:ring-accent";

const DIAS_POR_PLANO = { diaria: 1, semanal: 7, mensal: 30 };

function diasSugeridos(carrinho) {
  const planos = new Set(carrinho.itens.map((i) => i.plano || "diaria"));
  if (planos.size === 1) return DIAS_POR_PLANO[[...planos][0]] || 1;
  return 1;
}

export default function CheckoutPage({ carrinho, auth, onLoggedInCliente, onCheckoutComplete, setPage }) {
  const [clienteNomeCompleto, setClienteNomeCompleto] = useState("");
  const [clienteCpf, setClienteCpf] = useState("");
  const [tipoEntregaIda, setTipoEntregaIda] = useState("retirada");
  const [tipoEntregaVolta, setTipoEntregaVolta] = useState("cliente_devolve");
  const [enderecoEntrega, setEnderecoEntrega] = useState("");
  const [dias, setDias] = useState(() => diasSugeridos(carrinho));
  const [contratos, setContratos] = useState({});
  const [aceitos, setAceitos] = useState({});
  const [frete, setFrete] = useState(null);
  const [freteLoading, setFreteLoading] = useState(false);

  const [telefone, setTelefone] = useState("");
  const [otpEnviado, setOtpEnviado] = useState(false);
  const [otpCodigo, setOtpCodigo] = useState("");
  const [otpErro, setOtpErro] = useState("");
  const [otpSimulado, setOtpSimulado] = useState("");

  const [formaPagamento, setFormaPagamento] = useState("pix");
  const [cartao, setCartao] = useState({ numero: "", validade: "", cvv: "", nome: "" });

  const [erro, setErro] = useState("");
  const [loading, setLoading] = useState(false);

  const clienteVerificado = auth.role === "cliente";
  const precisaEndereco = tipoEntregaIda === "entrega" || tipoEntregaVolta === "busca_agendada";

  useEffect(() => {
    Promise.all(carrinho.itens.map((i) => apiJson(`/produtos/${i.produtoId}`))).then((produtos) => {
      const textos = {};
      produtos.forEach((p) => (textos[p.id] = p.contratoTexto));
      setContratos(textos);
    });
  }, [carrinho]);

  useEffect(() => {
    if (!precisaEndereco || !enderecoEntrega) {
      setFrete(null);
      return;
    }
    const timeout = setTimeout(() => {
      setFreteLoading(true);
      postJson("/frete/calcular", {
        itens: carrinho.itens.map((i) => ({ produtoId: i.produtoId, quantidade: i.quantidade })),
        enderecoEntrega,
        tipoEntregaIda,
        tipoEntregaVolta,
      })
        .then(setFrete)
        .catch(() => setFrete(null))
        .finally(() => setFreteLoading(false));
    }, 600);
    return () => clearTimeout(timeout);
  }, [enderecoEntrega, tipoEntregaIda, tipoEntregaVolta, precisaEndereco, carrinho]);

  const totalProdutos = carrinho.itens.reduce((s, i) => s + i.valorDiaria * i.quantidade, 0) * dias;
  const totalFrete = frete?.valorFreteTotal || 0;
  const totalGeral = totalProdutos + totalFrete;
  const todosContratosAceitos = carrinho.itens.every((i) => aceitos[i.produtoId]);

  async function solicitarCodigo() {
    setOtpErro("");
    try {
      const resultado = await postJson("/auth/cliente/solicitar-codigo", { telefone });
      setOtpEnviado(true);
      if (resultado.codigoSimulado) setOtpSimulado(resultado.codigoSimulado);
    } catch (err) {
      setOtpErro(err.message);
    }
  }

  async function verificarCodigo() {
    setOtpErro("");
    try {
      const data = await postJson("/auth/cliente/verificar-codigo", {
        telefone,
        codigo: otpCodigo,
        nome: clienteNomeCompleto,
        cpf: clienteCpf,
      });
      setToken(data.token);
      const claims = decodeToken(data.token);
      onLoggedInCliente({ role: claims.role, id: claims.id });
    } catch (err) {
      setOtpErro(err.message);
    }
  }

  async function finalizar() {
    setErro("");
    if (!clienteVerificado) {
      setErro("Confirme seu telefone com o código SMS antes de continuar.");
      return;
    }
    if (!todosContratosAceitos) {
      setErro("Aceite o contrato de todos os produtos do carrinho.");
      return;
    }
    setLoading(true);
    try {
      const resultado = await postJson("/checkout", {
        itens: carrinho.itens.map((i) => ({ produtoId: i.produtoId, quantidade: i.quantidade })),
        dias,
        tipoEntregaIda,
        tipoEntregaVolta,
        enderecoEntrega: precisaEndereco ? enderecoEntrega : null,
        clienteNomeCompleto,
        clienteCpf,
        contratoAceito: aceitos,
        formaPagamento,
        dadosCartao: formaPagamento === "cartao" ? cartao : undefined,
      });
      onCheckoutComplete(resultado);
    } catch (err) {
      setErro(err.message || "Não foi possível concluir o checkout.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 pb-24 space-y-6">
      <h1 className="text-2xl font-bold text-ink">Checkout</h1>

      <section className="space-y-3">
        <p className="text-sm font-semibold text-ink-muted">Seus dados</p>
        <label className="block">
          <span className="block text-sm font-semibold text-ink mb-1">Nome completo</span>
          <input className={inputClass} value={clienteNomeCompleto} onChange={(e) => setClienteNomeCompleto(e.target.value)} />
        </label>
        <label className="block">
          <span className="block text-sm font-semibold text-ink mb-1">CPF</span>
          <input className={inputClass} value={clienteCpf} onChange={(e) => setClienteCpf(e.target.value)} />
        </label>
      </section>

      <section className="space-y-3">
        <p className="text-sm font-semibold text-ink-muted">Retirada ou entrega</p>
        <div className="flex gap-2">
          <button
            onClick={() => setTipoEntregaIda("retirada")}
            className={`flex-1 py-2.5 rounded-lg text-sm font-semibold border ${tipoEntregaIda === "retirada" ? "bg-accent text-white border-accent" : "border-border text-ink-muted"}`}
          >
            Retirar no local
          </button>
          <button
            onClick={() => setTipoEntregaIda("entrega")}
            className={`flex-1 py-2.5 rounded-lg text-sm font-semibold border ${tipoEntregaIda === "entrega" ? "bg-accent text-white border-accent" : "border-border text-ink-muted"}`}
          >
            Receber em casa
          </button>
        </div>

        <p className="text-sm font-semibold text-ink-muted pt-2">Devolução</p>
        <div className="flex gap-2">
          <button
            onClick={() => setTipoEntregaVolta("cliente_devolve")}
            className={`flex-1 py-2.5 rounded-lg text-sm font-semibold border ${tipoEntregaVolta === "cliente_devolve" ? "bg-accent text-white border-accent" : "border-border text-ink-muted"}`}
          >
            Eu devolvo no local
          </button>
          <button
            onClick={() => setTipoEntregaVolta("busca_agendada")}
            className={`flex-1 py-2.5 rounded-lg text-sm font-semibold border ${tipoEntregaVolta === "busca_agendada" ? "bg-accent text-white border-accent" : "border-border text-ink-muted"}`}
          >
            Agendar busca
          </button>
        </div>

        {precisaEndereco && <AddressForm value={enderecoEntrega} onChange={setEnderecoEntrega} />}

        <label className="block">
          <span className="block text-sm font-semibold text-ink mb-1">Quantos dias de locação?</span>
          <input
            type="number"
            min={1}
            className={inputClass}
            value={dias}
            onChange={(e) => setDias(Math.max(1, Number(e.target.value)))}
          />
        </label>
      </section>

      <section className="space-y-3">
        <p className="text-sm font-semibold text-ink-muted">Contrato de cada produto</p>
        {carrinho.itens.map((item) => (
          <div key={item.produtoId}>
            <p className="text-sm font-semibold text-ink mb-1">{item.titulo}</p>
            <ContractAcceptBox
              contratoTexto={contratos[item.produtoId]}
              aceito={!!aceitos[item.produtoId]}
              onChange={(v) => setAceitos((a) => ({ ...a, [item.produtoId]: v }))}
            />
          </div>
        ))}
      </section>

      {!clienteVerificado && (
        <section className="space-y-3 bg-surface border border-border rounded-xl p-4">
          <p className="text-sm font-semibold text-ink">Confirme seu celular</p>
          {!otpEnviado ? (
            <div className="flex gap-2">
              <input
                className={inputClass}
                placeholder="(67) 99999-9999"
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
              />
              <button onClick={solicitarCodigo} className="shrink-0 px-4 py-2 rounded-lg bg-accent text-white text-sm font-semibold">
                Enviar código
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {otpSimulado && (
                <p className="text-xs text-accent-dark bg-accent-light rounded-lg p-2">
                  Modo simulado — seu código é <strong>{otpSimulado}</strong>
                </p>
              )}
              <OtpInput value={otpCodigo} onChange={setOtpCodigo} />
              <button onClick={verificarCodigo} className="w-full py-2.5 rounded-lg bg-accent text-white text-sm font-semibold">
                Confirmar código
              </button>
            </div>
          )}
          {otpErro && <p className="text-sm text-danger">{otpErro}</p>}
        </section>
      )}

      <section className="space-y-3">
        <p className="text-sm font-semibold text-ink-muted">Pagamento</p>
        <div className="flex gap-2">
          <button
            onClick={() => setFormaPagamento("pix")}
            className={`flex-1 py-2.5 rounded-lg text-sm font-semibold border ${formaPagamento === "pix" ? "bg-accent text-white border-accent" : "border-border text-ink-muted"}`}
          >
            PIX
          </button>
          <button
            onClick={() => setFormaPagamento("cartao")}
            className={`flex-1 py-2.5 rounded-lg text-sm font-semibold border ${formaPagamento === "cartao" ? "bg-accent text-white border-accent" : "border-border text-ink-muted"}`}
          >
            Cartão de crédito
          </button>
        </div>
        {formaPagamento === "cartao" && (
          <div className="grid grid-cols-2 gap-2">
            <input
              className={`${inputClass} col-span-2`}
              placeholder="Número do cartão"
              value={cartao.numero}
              onChange={(e) => setCartao((c) => ({ ...c, numero: e.target.value }))}
            />
            <input
              className={inputClass}
              placeholder="Validade"
              value={cartao.validade}
              onChange={(e) => setCartao((c) => ({ ...c, validade: e.target.value }))}
            />
            <input
              className={inputClass}
              placeholder="CVV"
              value={cartao.cvv}
              onChange={(e) => setCartao((c) => ({ ...c, cvv: e.target.value }))}
            />
          </div>
        )}
      </section>

      <section className="bg-surface border border-border rounded-xl p-4 space-y-1.5">
        <div className="flex justify-between text-sm text-ink-muted">
          <span>Produtos ({dias} dia{dias > 1 ? "s" : ""})</span>
          <span>{formatMoney(totalProdutos)}</span>
        </div>
        <div className="flex justify-between text-sm text-ink-muted">
          <span>Frete {freteLoading && "(calculando...)"}</span>
          <span>{formatMoney(totalFrete)}</span>
        </div>
        <div className="flex justify-between text-base font-bold text-ink pt-1.5 border-t border-border">
          <span>Total</span>
          <span>{formatMoney(totalGeral)}</span>
        </div>
      </section>

      {erro && <p className="text-sm text-danger">{erro}</p>}

      <button
        onClick={finalizar}
        disabled={loading}
        className="w-full bg-accent text-white font-bold py-3 rounded-full disabled:opacity-50"
      >
        {loading ? "Processando..." : `Pagar ${formatMoney(totalGeral)}`}
      </button>
    </div>
  );
}
