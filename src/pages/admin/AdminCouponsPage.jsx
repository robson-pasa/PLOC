import { useEffect, useState } from "react";
import { Copy, Check, Trash2, Ban, RotateCcw, Plus } from "lucide-react";
import { apiJson, formatMoney } from "../../api.js";

const inputClass = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink";

const FORM_VAZIO = { prefixo: "", descricao: "", tipo: "percentual", valor: "", uso: "unico", repassarFornecedor: false };

function Opcoes({ valor, onChange, opcoes }) {
  return (
    <div className="flex gap-2">
      {opcoes.map((o) => (
        <button
          key={o.valor}
          type="button"
          onClick={() => onChange(o.valor)}
          className={`flex-1 py-2 rounded-lg text-sm font-semibold border ${
            valor === o.valor ? "bg-accent text-white border-accent" : "border-border text-ink-muted"
          }`}
        >
          {o.rotulo}
        </button>
      ))}
    </div>
  );
}

function statusDoCupom(c) {
  if (!c.ativo) return { texto: "Revogado", classe: "bg-danger-light text-danger" };
  if (c.uso === "unico" && c.pedidosPagos > 0) return { texto: "Usado", classe: "bg-border text-ink-muted" };
  if (c.reservado && c.uso === "unico") return { texto: "Reservado (PIX aguardando)", classe: "bg-accent-light text-accent-dark" };
  return { texto: "Ativo", classe: "bg-secondary-light text-secondary" };
}

export default function AdminCouponsPage() {
  const [cupons, setCupons] = useState([]);
  const [form, setForm] = useState(FORM_VAZIO);
  const [criando, setCriando] = useState(false);
  const [erro, setErro] = useState("");
  const [novo, setNovo] = useState(null); // último cupom criado (destaque pra copiar)
  const [copiado, setCopiado] = useState(null);

  function recarregar() {
    apiJson("/cupons/admin").then(setCupons).catch(() => {});
  }
  useEffect(recarregar, []);

  const update = (campo, valor) => setForm((f) => ({ ...f, [campo]: valor }));

  async function criar(e) {
    e.preventDefault();
    setErro("");
    setCriando(true);
    try {
      const c = await apiJson("/cupons/admin", {
        method: "POST",
        body: JSON.stringify(form),
        headers: { "Content-Type": "application/json" },
      });
      setNovo(c);
      setForm(FORM_VAZIO);
      recarregar();
    } catch (err) {
      setErro(err.message);
    } finally {
      setCriando(false);
    }
  }

  async function copiar(codigo) {
    try {
      await navigator.clipboard.writeText(codigo);
      setCopiado(codigo);
      setTimeout(() => setCopiado(null), 2000);
    } catch {
      window.prompt("Copie o código:", codigo);
    }
  }

  async function acao(c, tipo) {
    if (tipo === "apagar" && !window.confirm(`Apagar o cupom ${c.codigo}?`)) return;
    if (tipo === "revogar" && !window.confirm(`Revogar o cupom ${c.codigo}? Ele deixa de valer na hora.`)) return;
    try {
      if (tipo === "apagar") await apiJson(`/cupons/admin/${c.id}`, { method: "DELETE" });
      else await apiJson(`/cupons/admin/${c.id}/${tipo}`, { method: "POST" });
      if (novo?.id === c.id) setNovo(null);
      recarregar();
    } catch (err) {
      alert(err.message);
    }
  }

  // Exemplo com aluguel de R$ 100: tanto 10% quanto R$ 10 dão R$ 10 de desconto.
  const exemplo = Math.min(100, Number(form.valor) || 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-ink mb-1">Novo cupom</h2>
        <p className="text-xs text-ink-muted mb-3">
          O código é gerado pelo sistema (aleatório, difícil de adivinhar). O desconto vale sobre o aluguel — o frete
          não entra.
        </p>
        <form onSubmit={criar} className="space-y-3 max-w-lg bg-surface border border-border rounded-xl p-4">
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-xs font-semibold text-ink">
              Prefixo (opcional)
              <input
                className={inputClass}
                placeholder="PLOC"
                maxLength={12}
                value={form.prefixo}
                onChange={(e) => update("prefixo", e.target.value.toUpperCase())}
              />
            </label>
            <label className="block text-xs font-semibold text-ink">
              Descrição interna (opcional)
              <input
                className={inputClass}
                placeholder="Ex.: campanha Natal"
                value={form.descricao}
                onChange={(e) => update("descricao", e.target.value)}
              />
            </label>
          </div>

          <div className="space-y-1">
            <span className="block text-xs font-semibold text-ink">Tipo de desconto</span>
            <Opcoes
              valor={form.tipo}
              onChange={(v) => update("tipo", v)}
              opcoes={[
                { valor: "percentual", rotulo: "Porcentagem (%)" },
                { valor: "valor", rotulo: "Valor em R$" },
              ]}
            />
          </div>
          <label className="block text-xs font-semibold text-ink">
            {form.tipo === "percentual" ? "Desconto (%)" : "Desconto (R$)"}
            <input
              type="number"
              step="0.01"
              min="0.01"
              max={form.tipo === "percentual" ? 100 : undefined}
              className={inputClass}
              value={form.valor}
              onChange={(e) => update("valor", e.target.value)}
            />
          </label>

          <div className="space-y-1">
            <span className="block text-xs font-semibold text-ink">Uso</span>
            <Opcoes
              valor={form.uso}
              onChange={(v) => update("uso", v)}
              opcoes={[
                { valor: "unico", rotulo: "Uma vez só" },
                { valor: "continuo", rotulo: "Contínuo (campanha)" },
              ]}
            />
            <p className="text-xs text-ink-muted">
              {form.uso === "unico"
                ? "Vale para um pedido pago. Se o PIX vencer sem pagamento, volta a valer."
                : "Vale para quantos pedidos usarem, até você revogar."}
            </p>
          </div>

          <div className="space-y-1">
            <span className="block text-xs font-semibold text-ink">Repassar o desconto também para o fornecedor?</span>
            <Opcoes
              valor={form.repassarFornecedor}
              onChange={(v) => update("repassarFornecedor", v)}
              opcoes={[
                { valor: false, rotulo: "Não — a PLOC absorve" },
                { valor: true, rotulo: "Sim — o fornecedor arca" },
              ]}
            />
            {exemplo > 0 && (
              <p className="text-xs text-ink-muted">
                Exemplo: aluguel de R$ 100,00 com desconto de {formatMoney(exemplo)}:{" "}
                {form.repassarFornecedor
                  ? "o fornecedor recebe a parte dele menos o desconto; a comissão da PLOC fica igual."
                  : "o fornecedor recebe a parte dele inteira; o desconto sai da comissão da PLOC."}
              </p>
            )}
          </div>

          {erro && <p className="text-sm text-danger">{erro}</p>}
          <button
            type="submit"
            disabled={criando}
            className="inline-flex items-center gap-1.5 bg-accent text-white font-bold px-4 py-2 rounded-full text-sm disabled:opacity-50"
          >
            <Plus size={16} /> {criando ? "Gerando..." : "Gerar cupom"}
          </button>
        </form>

        {novo && (
          <div className="max-w-lg mt-3 bg-secondary-light rounded-xl p-4">
            <p className="text-xs text-ink-muted mb-1">Cupom criado — envie este código ao cliente:</p>
            <div className="flex items-center gap-2">
              <code className="font-mono text-lg font-bold text-ink break-all">{novo.codigo}</code>
              <button onClick={() => copiar(novo.codigo)} className="p-1.5 rounded-lg text-ink-muted hover:text-ink" aria-label="Copiar código">
                {copiado === novo.codigo ? <Check size={18} /> : <Copy size={18} />}
              </button>
            </div>
            <p className="text-xs text-ink-muted mt-1">{novo.resumo}</p>
          </div>
        )}
      </div>

      <div>
        <h2 className="text-lg font-bold text-ink mb-3">Cupons</h2>
        {cupons.length === 0 ? (
          <p className="text-sm text-ink-muted">Nenhum cupom ainda.</p>
        ) : (
          <div className="space-y-2">
            {cupons.map((c) => {
              const st = statusDoCupom(c);
              return (
                <div key={c.id} className="bg-surface border border-border rounded-xl p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <code className="font-mono text-sm font-bold text-ink break-all">{c.codigo}</code>
                        <button onClick={() => copiar(c.codigo)} className="p-1 text-ink-muted hover:text-ink shrink-0" aria-label="Copiar código">
                          {copiado === c.codigo ? <Check size={14} /> : <Copy size={14} />}
                        </button>
                      </div>
                      <p className="text-xs text-ink-muted">
                        {c.resumo} · {c.uso === "unico" ? "uso único" : "contínuo"} ·{" "}
                        {c.repassarFornecedor ? "fornecedor arca" : "PLOC absorve"}
                        {c.descricao ? ` · ${c.descricao}` : ""}
                      </p>
                      <p className="text-xs text-ink-muted">
                        {c.pedidosPagos} pedido(s) pago(s) · {formatMoney(c.descontoConcedido)} de desconto concedido · criado em{" "}
                        {new Date(c.criadoEm).toLocaleDateString("pt-BR")}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span className={`text-xs font-semibold px-2 py-1 rounded-full ${st.classe}`}>{st.texto}</span>
                      <div className="flex gap-1">
                        {c.ativo ? (
                          <button onClick={() => acao(c, "revogar")} title="Revogar" className="p-1.5 rounded-lg text-ink-muted hover:text-danger hover:bg-danger-light">
                            <Ban size={16} />
                          </button>
                        ) : (
                          <button onClick={() => acao(c, "reativar")} title="Reativar" className="p-1.5 rounded-lg text-ink-muted hover:text-secondary hover:bg-secondary-light">
                            <RotateCcw size={16} />
                          </button>
                        )}
                        {c.pedidosPagos === 0 && !c.reservado && (
                          <button onClick={() => acao(c, "apagar")} title="Apagar" className="p-1.5 rounded-lg text-ink-muted hover:text-danger hover:bg-danger-light">
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
