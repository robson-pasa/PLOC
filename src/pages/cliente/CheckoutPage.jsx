import { useEffect, useState } from "react";
import { ArrowLeft, Clock, TicketPercent, X } from "lucide-react";
import { apiJson, postJson, formatMoney, setToken, decodeToken, formatarPrevisaoDespacho, provedorDoPagamento } from "../../api.js";
import ContractAcceptBox from "../../components/ContractAcceptBox.jsx";
import AddressAutocomplete from "../../components/AddressAutocomplete.jsx";
import OtpInput from "../../components/OtpInput.jsx";
import CartaoMercadoPago from "../../components/CartaoMercadoPago.jsx";

const inputClass =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 text-ink focus:outline-none focus:ring-2 focus:ring-accent";

const DIAS_POR_PLANO = { diaria: 1, semanal: 7, mensal: 30 };

function diasSugeridos(carrinho) {
  const planos = new Set(carrinho.itens.map((i) => i.plano || "diaria"));
  if (planos.size === 1) return DIAS_POR_PLANO[[...planos][0]] || 1;
  return 1;
}

function FreteLinha({ label, valor }) {
  if (!valor) return null;
  return (
    <div className="flex justify-between text-xs text-ink-muted pl-3">
      <span>{label}</span>
      <span>{formatMoney(valor)}</span>
    </div>
  );
}

export default function CheckoutPage({ carrinho, auth, onLoggedInCliente, onCheckoutComplete, setPage }) {
  const [clienteNomeCompleto, setClienteNomeCompleto] = useState("");
  const [clienteCpf, setClienteCpf] = useState("");
  const [clienteEmail, setClienteEmail] = useState("");
  const [clienteRg, setClienteRg] = useState("");
  const [clienteEndereco, setClienteEndereco] = useState("");
  const [contratos, setContratos] = useState({}); // { [produtoId]: texto } — prévia montada pelo servidor
  const [config, setConfig] = useState(null);
  const [tipoEntregaIda, setTipoEntregaIda] = useState("retirada");
  const [tipoEntregaVolta, setTipoEntregaVolta] = useState("cliente_devolve");
  const [endereco, setEndereco] = useState(null); // { endereco, lat, lng }
  const [dias, setDias] = useState(() => diasSugeridos(carrinho));
  const [produtos, setProdutos] = useState({});
  const [aceitos, setAceitos] = useState({});
  const [frete, setFrete] = useState(null);
  const [freteLoading, setFreteLoading] = useState(false);
  const [freteErro, setFreteErro] = useState("");

  const [telefone, setTelefone] = useState("");
  const [otpEnviado, setOtpEnviado] = useState(false);
  const [otpCodigo, setOtpCodigo] = useState("");
  const [otpErro, setOtpErro] = useState("");
  const [otpSimulado, setOtpSimulado] = useState("");

  const [formaPagamento, setFormaPagamento] = useState("pix");

  // Cupom: o servidor confere o código e calcula o desconto (e confere de novo ao pagar).
  const [cupomAberto, setCupomAberto] = useState(false);
  const [cupomDigitado, setCupomDigitado] = useState("");
  const [cupom, setCupom] = useState(null); // { codigo, resumo, desconto }
  const [cupomErro, setCupomErro] = useState("");
  const [aplicandoCupom, setAplicandoCupom] = useState(false);

  const [erro, setErro] = useState("");
  const [loading, setLoading] = useState(false);

  const clienteVerificado = auth.role === "cliente";
  const precisaEndereco = tipoEntregaIda === "entrega" || tipoEntregaVolta === "busca_agendada";

  useEffect(() => {
    Promise.all(carrinho.itens.map((i) => apiJson(`/produtos/${i.produtoId}`))).then((lista) => {
      const porId = {};
      lista.forEach((p) => (porId[p.id] = p));
      setProdutos(porId);
    });
  }, [carrinho]);

  useEffect(() => {
    apiJson("/admin-config/publicas").then(setConfig).catch(() => {});
  }, []);

  // Cliente logado: já preenche com os dados do último pedido (tudo continua editável).
  // Só completa campo vazio — não apaga o que a pessoa já digitou.
  useEffect(() => {
    if (!clienteVerificado) return;
    apiJson("/checkout/meus-dados")
      .then((d) => {
        setClienteNomeCompleto((v) => v || d.nomeCompleto);
        setClienteCpf((v) => v || d.cpf);
        setClienteEmail((v) => v || d.email);
        setClienteRg((v) => v || d.rg);
        setClienteEndereco((v) => v || d.endereco);
      })
      .catch(() => {});
  }, [clienteVerificado]);

  // Quem escolhe receber em casa normalmente mora lá — sugere o mesmo endereço no contrato.
  useEffect(() => {
    if (endereco?.endereco) setClienteEndereco((atual) => atual || endereco.endereco);
  }, [endereco]);

  // Prévia do contrato-padrão de cada item com os dados digitados (espera o
  // cliente parar de digitar). O servidor monta de novo o texto oficial ao pagar.
  useEffect(() => {
    const t = setTimeout(() => {
      postJson("/checkout/contrato-preview", {
        itens: carrinho.itens.map((i) => ({ produtoId: i.produtoId, quantidade: i.quantidade })),
        dias,
        tipoEntregaIda,
        tipoEntregaVolta,
        enderecoEntrega: precisaEndereco ? endereco?.endereco : null,
        clienteNomeCompleto,
        clienteCpf,
        clienteRg,
        clienteEndereco,
        clienteEmail,
        cupomCodigo: cupom?.codigo || undefined,
      })
        .then((r) => setContratos(r.contratos || {}))
        .catch(() => {});
    }, 500);
    return () => clearTimeout(t);
  }, [carrinho, dias, tipoEntregaIda, tipoEntregaVolta, precisaEndereco, endereco, clienteNomeCompleto, clienteCpf, clienteRg, clienteEndereco, clienteEmail, auth.role, cupom?.codigo]);

  useEffect(() => {
    if (!precisaEndereco || !endereco?.lat) {
      setFrete(null);
      return;
    }
    setFreteErro("");
    setFreteLoading(true);
    postJson("/frete/calcular", {
      itens: carrinho.itens.map((i) => ({ produtoId: i.produtoId, quantidade: i.quantidade })),
      enderecoEntrega: endereco.endereco,
      enderecoLat: endereco.lat,
      enderecoLng: endereco.lng,
      tipoEntregaIda,
      tipoEntregaVolta,
    })
      .then(setFrete)
      .catch((err) => {
        setFrete(null);
        setFreteErro(err.message);
      })
      .finally(() => setFreteLoading(false));
  }, [endereco, tipoEntregaIda, tipoEntregaVolta, precisaEndereco, carrinho]);

  const totalProdutos = carrinho.itens.reduce((s, i) => s + i.valorDiaria * i.quantidade, 0) * dias;
  const totalFrete = frete?.valorFreteTotal || 0;
  const desconto = cupom?.desconto || 0;
  const totalGeral = Math.round((totalProdutos - desconto + totalFrete) * 100) / 100;
  // Cartão pelo Asaas = pagamento na página segura do Asaas (sem formulário aqui).
  const cartaoPeloAsaas = formaPagamento === "cartao" && provedorDoPagamento(config, "cartao", totalGeral) === "asaas";

  async function conferirCupom(codigo) {
    return postJson("/checkout/cupom", {
      codigo,
      itens: carrinho.itens.map((i) => ({ produtoId: i.produtoId, quantidade: i.quantidade })),
      dias,
      valorFrete: totalFrete,
    });
  }

  async function aplicarCupom() {
    setCupomErro("");
    setAplicandoCupom(true);
    try {
      setCupom(await conferirCupom(cupomDigitado));
    } catch (err) {
      setCupom(null);
      setCupomErro(err.message || "Cupom inválido.");
    } finally {
      setAplicandoCupom(false);
    }
  }

  // Dias, itens ou frete mudaram: recalcula o desconto do cupom já aplicado.
  useEffect(() => {
    if (!cupom) return;
    conferirCupom(cupom.codigo)
      .then(setCupom)
      .catch((err) => {
        setCupom(null);
        setCupomErro(err.message);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dias, totalFrete, carrinho]);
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

  function validarAntesDoPagamento() {
    if (!clienteVerificado) return "Confirme seu telefone com o código SMS antes de continuar.";
    if (!clienteNomeCompleto.trim() || !clienteCpf.trim()) return "Preencha nome completo e CPF/CNPJ para o contrato.";
    if (!clienteEndereco.trim()) return "Preencha seu endereço para o contrato.";
    if (precisaEndereco && !endereco?.lat) return "Selecione um endereço de entrega da lista de sugestões.";
    if (!todosContratosAceitos) return "Aceite o contrato de todos os produtos do carrinho.";
    return null;
  }

  async function finalizar(dadosCartao) {
    setErro("");
    const problema = validarAntesDoPagamento();
    if (problema) {
      setErro(problema);
      return;
    }
    setLoading(true);
    try {
      const resultado = await postJson("/checkout", {
        itens: carrinho.itens.map((i) => ({ produtoId: i.produtoId, quantidade: i.quantidade })),
        dias,
        tipoEntregaIda,
        tipoEntregaVolta,
        enderecoEntrega: precisaEndereco ? endereco.endereco : null,
        enderecoLat: precisaEndereco ? endereco.lat : null,
        enderecoLng: precisaEndereco ? endereco.lng : null,
        clienteNomeCompleto,
        clienteCpf,
        clienteEmail: clienteEmail || undefined,
        clienteRg: clienteRg || undefined,
        clienteEndereco,
        contratoAceito: aceitos,
        cupomCodigo: cupom?.codigo || undefined,
        formaPagamento,
        dadosCartao: formaPagamento === "cartao" ? dadosCartao : undefined,
      });
      onCheckoutComplete(resultado);
    } catch (err) {
      setErro(err.message || "Não foi possível concluir o checkout.");
    } finally {
      setLoading(false);
    }
  }

  function handleCartaoToken(dadosCartao) {
    const problema = validarAntesDoPagamento();
    if (problema) {
      setErro(problema);
      return;
    }
    finalizar(dadosCartao);
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 pb-24 space-y-6">
      <button
        onClick={() => setPage("carrinho")}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-ink"
      >
        <ArrowLeft size={16} />
        Voltar
      </button>
      <h1 className="text-2xl font-bold text-ink">Checkout</h1>

      <section className="space-y-3">
        <p className="text-sm font-semibold text-ink-muted">Seus dados</p>
        <label className="block">
          <span className="block text-sm font-semibold text-ink mb-1">Nome completo</span>
          <input className={inputClass} value={clienteNomeCompleto} onChange={(e) => setClienteNomeCompleto(e.target.value)} />
        </label>
        <label className="block">
          <span className="block text-sm font-semibold text-ink mb-1">CPF ou CNPJ</span>
          <input className={inputClass} value={clienteCpf} onChange={(e) => setClienteCpf(e.target.value)} />
        </label>
        <label className="block">
          <span className="block text-sm font-semibold text-ink mb-1">RG (opcional)</span>
          <input className={inputClass} value={clienteRg} onChange={(e) => setClienteRg(e.target.value)} />
        </label>
        <label className="block">
          <span className="block text-sm font-semibold text-ink mb-1">Seu endereço (vai no contrato)</span>
          <input
            className={inputClass}
            placeholder="Rua, número, bairro, cidade/UF"
            value={clienteEndereco}
            onChange={(e) => setClienteEndereco(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="block text-sm font-semibold text-ink mb-1">E-mail (opcional, pro recibo do pagamento)</span>
          <input
            type="email"
            className={inputClass}
            value={clienteEmail}
            onChange={(e) => setClienteEmail(e.target.value)}
          />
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

        {precisaEndereco && (
          <AddressAutocomplete value={endereco} onSelect={setEndereco} label="Endereço de entrega" />
        )}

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
        {carrinho.itens.map((item) => {
          const produto = produtos[item.produtoId];
          const contratoTexto = contratos[item.produtoId] || "Carregando contrato...";
          const previsaoDespacho = produto ? formatarPrevisaoDespacho(produto.vendedorHorarioFuncionamento) : null;
          return (
            <div key={item.produtoId}>
              <p className="text-sm font-semibold text-ink mb-1">{item.titulo}</p>
              {previsaoDespacho && (
                <p className="flex items-center gap-1.5 text-xs text-ink-muted mb-2">
                  <Clock size={13} /> {previsaoDespacho}
                </p>
              )}
              <ContractAcceptBox
                contratoTexto={contratoTexto}
                aceito={!!aceitos[item.produtoId]}
                onChange={(v) => setAceitos((a) => ({ ...a, [item.produtoId]: v }))}
              />
            </div>
          );
        })}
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

      <section className="space-y-2">
        {cupom ? (
          <div className="flex items-center justify-between gap-2 bg-secondary-light rounded-lg px-3 py-2 text-sm">
            <span className="inline-flex items-center gap-1.5 text-secondary font-semibold min-w-0">
              <TicketPercent size={16} className="shrink-0" />
              <span className="truncate">
                {cupom.codigo} — {cupom.resumo}
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                setCupom(null);
                setCupomDigitado("");
              }}
              className="text-ink-muted hover:text-ink shrink-0"
              aria-label="Remover cupom"
            >
              <X size={16} />
            </button>
          </div>
        ) : !cupomAberto ? (
          <button
            type="button"
            onClick={() => setCupomAberto(true)}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent-dark"
          >
            <TicketPercent size={16} /> Tem um cupom de desconto?
          </button>
        ) : (
          <div className="flex gap-2">
            <input
              className={inputClass}
              placeholder="Código do cupom"
              value={cupomDigitado}
              onChange={(e) => setCupomDigitado(e.target.value.toUpperCase())}
              autoCapitalize="characters"
              autoComplete="off"
            />
            <button
              type="button"
              onClick={aplicarCupom}
              disabled={aplicandoCupom || !cupomDigitado.trim()}
              className="shrink-0 px-4 py-2 rounded-lg bg-accent text-white text-sm font-semibold disabled:opacity-50"
            >
              {aplicandoCupom ? "..." : "Aplicar"}
            </button>
          </div>
        )}
        {cupomErro && !cupom && <p className="text-sm text-danger">{cupomErro}</p>}
      </section>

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
        {cartaoPeloAsaas && (
          <p className="text-sm text-ink-muted bg-surface border border-border rounded-lg p-3">
            Ao tocar em <b>Pagar</b>, abrimos a página segura do Asaas para você digitar os dados do cartão. Esta tela confirma
            sozinha quando o pagamento for aprovado.
          </p>
        )}
        {formaPagamento === "cartao" && !cartaoPeloAsaas && (
          <CartaoMercadoPago
            key={Math.round(totalGeral * 100)}
            publicKey={config?.mercadoPagoPublicKey || ""}
            valor={totalGeral}
            onToken={handleCartaoToken}
            onErro={setErro}
          />
        )}
      </section>

      <section className="bg-surface border border-border rounded-xl p-4 space-y-1.5">
        <div className="flex justify-between text-sm text-ink-muted">
          <span>Produtos ({dias} dia{dias > 1 ? "s" : ""})</span>
          <span>{formatMoney(totalProdutos)}</span>
        </div>
        {desconto > 0 && (
          <div className="flex justify-between text-sm text-secondary font-semibold">
            <span>Cupom {cupom.codigo}</span>
            <span>− {formatMoney(desconto)}</span>
          </div>
        )}

        <div className="flex justify-between text-sm text-ink-muted">
          <span>Frete {freteLoading && "(calculando...)"}</span>
          <span>{formatMoney(totalFrete)}</span>
        </div>
        {frete?.ida?.valor > 0 && (
          <>
            <p className="text-xs font-semibold text-ink-muted pt-1">Ida (entrega)</p>
            <FreteLinha label="Taxa base" valor={frete.ida.valorBase} />
            <FreteLinha label={`Distância (${frete.ida.distanciaKm} km)`} valor={frete.ida.valorDistancia} />
            <FreteLinha label="Peso" valor={frete.ida.valorPeso} />
            <FreteLinha label="Volume" valor={frete.ida.valorVolume} />
          </>
        )}
        {frete?.volta?.valor > 0 && (
          <>
            <p className="text-xs font-semibold text-ink-muted pt-1">Volta (busca agendada)</p>
            <FreteLinha label="Taxa base" valor={frete.volta.valorBase} />
            <FreteLinha label={`Distância (${frete.volta.distanciaKm} km)`} valor={frete.volta.valorDistancia} />
            <FreteLinha label="Peso" valor={frete.volta.valorPeso} />
            <FreteLinha label="Volume" valor={frete.volta.valorVolume} />
          </>
        )}
        {freteErro && <p className="text-xs text-danger">{freteErro}</p>}

        <div className="flex justify-between text-base font-bold text-ink pt-1.5 border-t border-border">
          <span>Total</span>
          <span>{formatMoney(totalGeral)}</span>
        </div>
      </section>

      {erro && <p className="text-sm text-danger">{erro}</p>}

      {formaPagamento === "pix" || cartaoPeloAsaas ? (
        <button
          onClick={() => finalizar()}
          disabled={loading}
          className="w-full bg-accent text-white font-bold py-3 rounded-full disabled:opacity-50"
        >
          {loading ? "Processando..." : `Pagar ${formatMoney(totalGeral)}`}
        </button>
      ) : (
        loading && <p className="text-center text-sm text-ink-muted">Processando pagamento...</p>
      )}
    </div>
  );
}
