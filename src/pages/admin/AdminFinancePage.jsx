import { useEffect, useRef, useState } from "react";
import { Download, Trash2, Plus, Info, FileText, Receipt } from "lucide-react";
import { apiJson, formatMoney, getToken } from "../../api.js";

const inputClass = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink";
// Campo de data do filtro: largura própria (com w-full ele encolhia e os botões ficavam por cima).
const dateClass = "w-[9.5rem] rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink";
const NOMES_CONTA = { mercadopago: "Mercado Pago", asaas: "Asaas", outra: "Outra / por fora" };
const NOMES_PROVEDOR = { mercadopago: "Mercado Pago", asaas: "Asaas", simulado: "Simulado" };

function hojeSP() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

function atalhos() {
  const hoje = hojeSP();
  const [a, m] = hoje.split("-").map(Number);
  const pad = (n) => String(n).padStart(2, "0");
  const ultimoDia = (ano, mes) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const mesPassado = m === 1 ? [a - 1, 12] : [a, m - 1];
  const trinta = new Date(Date.now() - 29 * 86400000);
  return [
    { rotulo: "Este mês", de: `${a}-${pad(m)}-01`, ate: hoje },
    { rotulo: "Mês passado", de: `${mesPassado[0]}-${pad(mesPassado[1])}-01`, ate: `${mesPassado[0]}-${pad(mesPassado[1])}-${pad(ultimoDia(...mesPassado))}` },
    { rotulo: "Últimos 30 dias", de: new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(trinta), ate: hoje },
    { rotulo: "Este ano", de: `${a}-01-01`, ate: hoje },
  ];
}

const dataBR = (ms) => new Date(ms).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
const diaBR = (iso) => iso.split("-").reverse().join("/");

function Cartao({ titulo, valor, detalhe, destaque }) {
  return (
    <div className="bg-surface border border-border rounded-xl p-3">
      <p className="text-xs text-ink-muted">{titulo}</p>
      <p className={`text-xl font-extrabold ${destaque === "bom" ? "text-secondary" : destaque === "ruim" ? "text-danger" : "text-ink"}`}>
        {formatMoney(valor)}
      </p>
      {detalhe && <p className="text-[11px] text-ink-muted mt-0.5">{detalhe}</p>}
    </div>
  );
}

function Linha({ rotulo, valor, sinal = "", forte, recuo, nota }) {
  return (
    <tr className={forte ? "font-bold border-t border-border" : ""}>
      <td className={`py-1.5 ${recuo ? "pl-4 text-ink-muted" : "text-ink"}`}>
        {rotulo}
        {nota && <span className="block text-[11px] font-normal text-ink-muted">{nota}</span>}
      </td>
      <td className={`py-1.5 text-right tabular-nums ${forte ? "" : "text-ink"}`}>
        {sinal}
        {formatMoney(valor)}
      </td>
    </tr>
  );
}

function Lancamentos({ periodo, onMudou, pedido }) {
  const [dados, setDados] = useState({ categorias: {}, lancamentos: [] });
  const formRef = useRef(null);
  const [form, setForm] = useState({ data: hojeSP(), tipo: "transferencia", conta: "mercadopago", contaDestino: "asaas", categoria: "Transferência entre contas", descricao: "", valor: "" });
  const [erro, setErro] = useState("");
  const update = (c, v) => setForm((f) => ({ ...f, [c]: v }));

  function carregar() {
    apiJson(`/financeiro/lancamentos?de=${periodo.de}&ate=${periodo.ate}`).then(setDados).catch(() => {});
  }
  useEffect(carregar, [periodo.de, periodo.ate]);

  function trocarTipo(tipo) {
    setForm((f) => ({ ...f, tipo, categoria: dados.categorias[tipo]?.[0] || "" }));
  }

  // Botão "+ Despesa" do topo: abre o formulário já como despesa.
  useEffect(() => {
    if (!pedido || !dados.categorias.saida) return;
    setForm((f) => ({ ...f, tipo: "saida", conta: "asaas", categoria: dados.categorias.saida[0] }));
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido, dados.categorias.saida]);

  async function salvar(e) {
    e.preventDefault();
    setErro("");
    try {
      await apiJson("/financeiro/lancamentos", { method: "POST", body: JSON.stringify(form), headers: { "Content-Type": "application/json" } });
      setForm((f) => ({ ...f, descricao: "", valor: "" }));
      carregar();
      onMudou();
    } catch (err) {
      setErro(err.message);
    }
  }

  async function apagar(id) {
    if (!window.confirm("Apagar este lançamento?")) return;
    await apiJson(`/financeiro/lancamentos/${id}`, { method: "DELETE" });
    carregar();
    onMudou();
  }

  return (
    <div>
      <h3 className="text-base font-bold text-ink mb-1">Lançamentos manuais</h3>
      <p className="text-xs text-ink-muted mb-3">
        O que acontece fora do PLOC: transferir do Mercado Pago para o Asaas (para pagar os repasses), despesas (Railway,
        SMS, contador, impostos), aportes e retiradas. Sem eles o saldo calculado não bate com o das contas.
      </p>
      <form ref={formRef} onSubmit={salvar} className="bg-surface border border-border rounded-xl p-3 grid grid-cols-2 sm:grid-cols-3 gap-2 mb-3">
        <label className="text-xs font-semibold text-ink">
          Tipo
          <select className={inputClass} value={form.tipo} onChange={(e) => trocarTipo(e.target.value)}>
            <option value="saida">Despesa / saída</option>
            <option value="transferencia">Transferência entre contas</option>
            <option value="entrada">Entrada</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-ink">
          Data
          <input type="date" className={inputClass} value={form.data} onChange={(e) => update("data", e.target.value)} />
        </label>
        <label className="text-xs font-semibold text-ink">
          Valor (R$)
          <input type="number" step="0.01" min="0.01" className={inputClass} value={form.valor} onChange={(e) => update("valor", e.target.value)} />
        </label>
        <label className="text-xs font-semibold text-ink">
          {form.tipo === "transferencia" ? "Da conta" : "Conta"}
          <select className={inputClass} value={form.conta} onChange={(e) => update("conta", e.target.value)}>
            {Object.entries(NOMES_CONTA).map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
        </label>
        {form.tipo === "transferencia" ? (
          <label className="text-xs font-semibold text-ink">
            Para a conta
            <select className={inputClass} value={form.contaDestino} onChange={(e) => update("contaDestino", e.target.value)}>
              {Object.entries(NOMES_CONTA).map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label className="text-xs font-semibold text-ink">
            Categoria
            <select className={inputClass} value={form.categoria} onChange={(e) => update("categoria", e.target.value)}>
              {(dados.categorias[form.tipo] || []).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="text-xs font-semibold text-ink col-span-2 sm:col-span-1">
          Descrição
          <input className={inputClass} placeholder="Ex.: Railway dezembro" value={form.descricao} onChange={(e) => update("descricao", e.target.value)} />
        </label>
        {erro && <p className="text-xs text-danger col-span-2 sm:col-span-3">{erro}</p>}
        <button type="submit" className="col-span-2 sm:col-span-3 inline-flex items-center justify-center gap-1.5 bg-accent text-white font-bold py-2 rounded-full text-sm">
          <Plus size={16} /> Lançar
        </button>
      </form>
      {dados.lancamentos.length === 0 ? (
        <p className="text-sm text-ink-muted">Nenhum lançamento no período.</p>
      ) : (
        <div className="space-y-1.5">
          {dados.lancamentos.map((l) => (
            <div key={l.id} className="flex items-center justify-between gap-2 bg-surface border border-border rounded-lg px-3 py-2 text-xs">
              <span className="text-ink-muted w-20 shrink-0">{dataBR(l.data)}</span>
              <span className="flex-1 min-w-0 truncate text-ink">
                {l.tipo === "transferencia" ? `${NOMES_CONTA[l.conta]} → ${NOMES_CONTA[l.contaDestino]}` : `${l.categoria} · ${NOMES_CONTA[l.conta]}`}
                {l.descricao ? ` — ${l.descricao}` : ""}
              </span>
              <span className={`font-semibold tabular-nums ${l.tipo === "saida" ? "text-danger" : l.tipo === "entrada" ? "text-secondary" : "text-ink"}`}>
                {l.tipo === "saida" ? "−" : l.tipo === "entrada" ? "+" : ""}
                {formatMoney(l.valor)}
              </span>
              <button onClick={() => apagar(l.id)} className="p-1 text-ink-muted hover:text-danger" aria-label="Apagar lançamento">
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// DRE no formato contábil, num documento à parte pronto pra imprimir / salvar em PDF.
export function linhasDoDre(r) {
  const g = r.despesasPorGrupo || {};
  const receitaBruta = r.comissaoAluguel + r.comissaoFrete;
  const deducoes = r.cuponsAbsorvidos + (g.deducoes || 0);
  const receitaLiquida = receitaBruta - deducoes;
  const custos = r.taxasPagamento + r.taxasTransferencia;
  const lucroBruto = receitaLiquida - custos;
  const despesasOperacionais = (g.administrativas || 0) + (g.comerciais || 0);
  const resultadoOperacional = lucroBruto - despesasOperacionais;
  const outras = r.outrasReceitas - (g.outras || 0);
  const antesDosImpostos = resultadoOperacional + outras;
  const liquido = antesDosImpostos - (g.impostosLucro || 0);
  return [
    { rotulo: "RECEITA OPERACIONAL BRUTA", valor: receitaBruta, nivel: 0 },
    { rotulo: "Comissões de intermediação (aluguéis)", valor: r.comissaoAluguel, nivel: 1 },
    { rotulo: "Comissões sobre fretes", valor: r.comissaoFrete, nivel: 1 },
    { rotulo: "(−) DEDUÇÕES DA RECEITA", valor: -deducoes, nivel: 0 },
    { rotulo: "Descontos concedidos (cupons absorvidos)", valor: -r.cuponsAbsorvidos, nivel: 1 },
    { rotulo: "Impostos sobre a receita", valor: -(g.deducoes || 0), nivel: 1 },
    { rotulo: "(=) RECEITA OPERACIONAL LÍQUIDA", valor: receitaLiquida, nivel: 0, total: true },
    { rotulo: "(−) CUSTOS DOS SERVIÇOS", valor: -custos, nivel: 0 },
    { rotulo: "Taxas dos meios de pagamento", valor: -r.taxasPagamento, nivel: 1 },
    { rotulo: "Tarifas das transferências de repasse", valor: -r.taxasTransferencia, nivel: 1 },
    { rotulo: "(=) LUCRO BRUTO", valor: lucroBruto, nivel: 0, total: true },
    { rotulo: "(−) DESPESAS OPERACIONAIS", valor: -despesasOperacionais, nivel: 0 },
    { rotulo: "Despesas administrativas", valor: -(g.administrativas || 0), nivel: 1 },
    { rotulo: "Despesas comerciais (publicidade e marketing)", valor: -(g.comerciais || 0), nivel: 1 },
    { rotulo: "(=) RESULTADO OPERACIONAL", valor: resultadoOperacional, nivel: 0, total: true },
    { rotulo: "(+/−) OUTRAS RECEITAS E DESPESAS", valor: outras, nivel: 0 },
    { rotulo: "(=) RESULTADO ANTES DOS IMPOSTOS SOBRE O LUCRO", valor: antesDosImpostos, nivel: 0, total: true },
    { rotulo: "(−) IRPJ e CSLL", valor: -(g.impostosLucro || 0), nivel: 0 },
    { rotulo: "(=) RESULTADO LÍQUIDO DO PERÍODO", valor: liquido, nivel: 0, total: true, final: true },
  ];
}

function abrirDre(dados) {
  const r = dados.resultado;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const fmt = (v) => (v < 0 ? `(${formatMoney(-v)})` : formatMoney(v));
  const linhas = linhasDoDre(r)
    .map(
      (l) =>
        `<tr class="${l.total ? "total" : ""} ${l.final ? "final" : ""}"><td style="padding-left:${l.nivel * 18 + 6}px">${esc(l.rotulo)}</td><td class="v">${fmt(l.valor)}</td></tr>`
    )
    .join("");
  const gerado = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>DRE PLOC ${dados.periodo.de} a ${dados.periodo.ate}</title>
<style>
  body{font-family:Arial,Helvetica,sans-serif;color:#111827;max-width:760px;margin:32px auto;padding:0 16px}
  h1{font-size:18px;margin:0}h2{font-size:14px;font-weight:normal;margin:4px 0 20px;color:#475467}
  table{width:100%;border-collapse:collapse;font-size:13px}td{padding:6px;border-bottom:1px solid #E4E8F0}
  td.v{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
  tr.total td{font-weight:bold;background:#F4F6FA}tr.final td{font-size:14px;border-top:2px solid #111827}
  .info{font-size:11px;color:#475467;margin-top:20px;line-height:1.5}
  button{margin-bottom:16px;padding:8px 16px;font-size:13px;cursor:pointer}
  @media print{button{display:none}body{margin:0}}
</style></head><body>
<button onclick="window.print()">Imprimir / salvar em PDF</button>
<h1>PLOC — Demonstração do Resultado do Exercício (DRE)</h1>
<h2>Período: ${dados.periodo.de.split("-").reverse().join("/")} a ${dados.periodo.ate.split("-").reverse().join("/")} · gerado em ${esc(gerado)}</h2>
<table>${linhas}</table>
<div class="info">
  Informativo (não compõe a receita da PLOC): volume transacionado de ${formatMoney(r.totalCobrado)} em ${r.pedidos} pedido(s);
  parte repassada aos fornecedores ${formatMoney(r.repasseFornecedores)} e a quem fez as entregas ${formatMoney(r.freteRepassado)}.
  ${r.estornos.quantidade ? `Estornos: ${formatMoney(r.estornos.total)} (${r.estornos.quantidade}), fora da receita.` : ""}
  ${r.pagamentosSemTaxaInformada ? `Atenção: ${r.pagamentosSemTaxaInformada} pagamento(s) sem a taxa informada pelo provedor — taxas podem estar subestimadas.` : ""}<br>
  Regime de competência gerencial: receitas pelos pedidos pagos no período; despesas pelos lançamentos do período.
  Valores entre parênteses são negativos. Documento gerencial — confira com o seu contador.
</div></body></html>`;
  const janela = window.open("", "_blank");
  if (!janela) {
    alert("Permita pop-ups deste site para abrir o DRE.");
    return;
  }
  janela.document.write(html);
  janela.document.close();
}

export default function AdminFinancePage() {
  const [periodo, setPeriodo] = useState(() => atalhos()[0]);
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState("");
  const [baixando, setBaixando] = useState(false);
  const [pedidoDespesa, setPedidoDespesa] = useState(0);

  function carregar() {
    setErro("");
    apiJson(`/financeiro/resumo?de=${periodo.de}&ate=${periodo.ate}`)
      .then(setDados)
      .catch((err) => setErro(err.message));
  }
  useEffect(carregar, [periodo.de, periodo.ate]);

  async function baixarCsv() {
    setBaixando(true);
    try {
      const res = await fetch(`/api/financeiro/extrato.csv?de=${periodo.de}&ate=${periodo.ate}`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (!res.ok) throw new Error("Não foi possível gerar o extrato.");
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `ploc-extrato-${periodo.de}-a-${periodo.ate}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setErro(err.message);
    } finally {
      setBaixando(false);
    }
  }

  const r = dados?.resultado;
  const c = dados?.contas;
  const taxasTotais = r ? r.taxasPagamento + r.taxasTransferencia : 0;

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-lg font-bold text-ink mb-3">Financeiro</h2>
        <div className="flex flex-wrap items-end gap-2">
          {atalhos().map((a) => (
            <button
              key={a.rotulo}
              onClick={() => setPeriodo(a)}
              className={`text-xs font-semibold px-3 py-1.5 rounded-full border ${
                periodo.de === a.de && periodo.ate === a.ate ? "bg-accent text-white border-accent" : "border-border text-ink-muted"
              }`}
            >
              {a.rotulo}
            </button>
          ))}
          <label className="flex shrink-0 flex-col gap-1 text-xs text-ink-muted">
            de
            <input type="date" className={dateClass} value={periodo.de} onChange={(e) => setPeriodo((p) => ({ ...p, de: e.target.value }))} />
          </label>
          <label className="flex shrink-0 flex-col gap-1 text-xs text-ink-muted">
            até
            <input type="date" className={dateClass} value={periodo.ate} onChange={(e) => setPeriodo((p) => ({ ...p, ate: e.target.value }))} />
          </label>
          <button
            onClick={() => setPedidoDespesa((n) => n + 1)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg bg-accent text-white"
          >
            <Receipt size={14} /> + Despesa
          </button>
          <button
            onClick={() => dados && abrirDre(dados)}
            disabled={!dados}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg bg-brand text-white disabled:opacity-50"
          >
            <FileText size={14} /> Gerar DRE
          </button>
          <button
            onClick={baixarCsv}
            disabled={baixando}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg border border-border text-ink disabled:opacity-50"
          >
            <Download size={14} /> {baixando ? "Gerando..." : "Extrato CSV (contador)"}
          </button>
        </div>
        {erro && <p className="text-sm text-danger mt-2">{erro}</p>}
      </div>

      {!dados ? (
        !erro && <p className="text-ink-muted text-sm">Carregando...</p>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            <Cartao titulo="Recebido de clientes" valor={r.totalCobrado} detalhe={`${r.pedidos} pedido(s) pago(s)`} />
            <Cartao titulo="Receita da PLOC" valor={r.receitaPloc} detalhe="comissões − cupons absorvidos" />
            <Cartao titulo="Taxas (pagamento + PIX de repasse)" valor={taxasTotais} />
            <Cartao titulo="Resultado do período" valor={r.resultado} destaque={r.resultado >= 0 ? "bom" : "ruim"} />
          </div>

          <div>
            <h3 className="text-base font-bold text-ink mb-2">Contas</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="bg-surface border border-border rounded-xl p-3 text-sm space-y-1">
                <p className="font-semibold text-ink">Asaas</p>
                {c.saldoAsaas != null && (
                  <p>
                    Saldo na conta (agora): <b>{formatMoney(c.saldoAsaas)}</b>
                  </p>
                )}
                <p className="text-ink-muted">Calculado pelo PLOC: {formatMoney(c.saldoCalculado.asaas || 0)}</p>
                {c.saldoAsaas != null && Math.abs(c.saldoAsaas - (c.saldoCalculado.asaas || 0)) >= 0.01 && (
                  <p className="text-[11px] text-accent-dark flex gap-1">
                    <Info size={12} className="shrink-0 mt-0.5" />
                    Diferença de {formatMoney(c.saldoAsaas - (c.saldoCalculado.asaas || 0))}: falta lançar algo (aporte, transferência,
                    tarifa) ou houve movimento antes do PLOC.
                  </p>
                )}
              </div>
              <div className="bg-surface border border-border rounded-xl p-3 text-sm space-y-1">
                <p className="font-semibold text-ink">Mercado Pago</p>
                <p>
                  Saldo estimado: <b>{formatMoney(c.saldoCalculado.mercadopago || 0)}</b>
                </p>
                <p className="text-[11px] text-ink-muted">
                  Recebido líquido − transferências e saídas lançadas. Confira com o saldo no app do Mercado Pago.
                </p>
              </div>
              <div className="bg-surface border border-border rounded-xl p-3 text-sm space-y-1">
                <p className="font-semibold text-ink">A receber</p>
                {c.aReceber.length === 0 ? (
                  <p className="text-ink-muted">Nada a liberar.</p>
                ) : (
                  c.aReceber.map((x) => (
                    <p key={x.provedor}>
                      {NOMES_PROVEDOR[x.provedor]}: <b>{formatMoney(x.total)}</b>{" "}
                      <span className="text-ink-muted text-xs">(próximo em {dataBR(x.proxima)})</span>
                    </p>
                  ))
                )}
              </div>
              <div className="bg-surface border border-border rounded-xl p-3 text-sm space-y-1">
                <p className="font-semibold text-ink">A pagar (repasses pendentes)</p>
                {c.aPagar.length === 0 ? (
                  <p className="text-ink-muted">Nenhum.</p>
                ) : (
                  c.aPagar.map((x) => (
                    <p key={x.para}>
                      {x.para === "entregadores" ? "Entregadores" : "Fornecedores"}: <b>{formatMoney(x.total)}</b>{" "}
                      <span className="text-ink-muted text-xs">({x.quantidade})</span>
                    </p>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div>
              <h3 className="text-base font-bold text-ink mb-1">Demonstrativo do resultado</h3>
              <p className="text-xs text-ink-muted mb-2">Pedidos pagos no período (competência).</p>
              <table className="w-full text-sm">
                <tbody>
                  <Linha rotulo="Aluguéis vendidos" valor={r.vendasAluguel} />
                  <Linha rotulo="Frete cobrado" valor={r.freteCobrado} />
                  <Linha rotulo="Descontos de cupom" valor={r.descontos} sinal="− " />
                  <Linha rotulo="Total cobrado dos clientes" valor={r.totalCobrado} forte />
                  <Linha rotulo="Parte dos fornecedores (aluguel)" valor={r.repasseFornecedores} sinal="− " recuo />
                  <Linha rotulo="Frete de quem entregou" valor={r.freteRepassado} sinal="− " recuo />
                  <Linha rotulo="Comissão sobre aluguel" valor={r.comissaoAluguel} />
                  <Linha rotulo="Parte da PLOC no frete" valor={r.comissaoFrete} />
                  <Linha rotulo="Cupons absorvidos pela PLOC" valor={r.cuponsAbsorvidos} sinal="− " />
                  <Linha rotulo="Receita da PLOC" valor={r.receitaPloc} forte />
                  <Linha
                    rotulo="Taxas dos meios de pagamento"
                    valor={r.taxasPagamento}
                    sinal="− "
                    nota={r.pagamentosSemTaxaInformada ? `${r.pagamentosSemTaxaInformada} pagamento(s) ainda sem taxa informada pelo provedor` : null}
                  />
                  <Linha rotulo="Taxas dos PIX de repasse" valor={r.taxasTransferencia} sinal="− " />
                  {Object.entries(r.despesasPorCategoria).map(([cat, v]) => (
                    <Linha key={cat} rotulo={cat} valor={v} sinal="− " />
                  ))}
                  {r.outrasReceitas > 0 && <Linha rotulo="Outras receitas" valor={r.outrasReceitas} sinal="+ " />}
                  <Linha rotulo="Resultado" valor={r.resultado} forte />
                </tbody>
              </table>
              {(r.avarias.quantidade > 0 || r.estornos.quantidade > 0) && (
                <p className="text-xs text-ink-muted mt-2">
                  {r.avarias.quantidade > 0 && `Avarias pagas pelos clientes: ${formatMoney(r.avarias.total)} (${r.avarias.quantidade}) — a repassar aos fornecedores. `}
                  {r.estornos.quantidade > 0 && `Estornados: ${formatMoney(r.estornos.total)} (${r.estornos.quantidade}), fora da receita.`}
                </p>
              )}

              {r.porProvedor.length > 0 && (
                <>
                  <h3 className="text-base font-bold text-ink mt-5 mb-2">Por meio de pagamento</h3>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-ink-muted text-left">
                        <th className="font-semibold py-1">Meio</th>
                        <th className="font-semibold py-1 text-right">Qtd</th>
                        <th className="font-semibold py-1 text-right">Bruto</th>
                        <th className="font-semibold py-1 text-right">Taxas</th>
                        <th className="font-semibold py-1 text-right">Taxa média</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.porProvedor.map((p) => (
                        <tr key={`${p.provedor}${p.metodo}`} className="border-t border-border">
                          <td className="py-1">
                            {NOMES_PROVEDOR[p.provedor] || p.provedor} · {p.metodo === "pix" ? "PIX" : "Cartão"}
                          </td>
                          <td className="py-1 text-right tabular-nums">{p.quantidade}</td>
                          <td className="py-1 text-right tabular-nums">{formatMoney(p.bruto)}</td>
                          <td className="py-1 text-right tabular-nums">{formatMoney(p.taxas)}</td>
                          <td className="py-1 text-right tabular-nums">{p.bruto ? `${((p.taxas / p.bruto) * 100).toFixed(2).replace(".", ",")}%` : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </div>

            <div>
              <h3 className="text-base font-bold text-ink mb-1">Fluxo de caixa</h3>
              <p className="text-xs text-ink-muted mb-2">
                Dinheiro que entrou e saiu das contas (na data em que ficou disponível), somando Mercado Pago, Asaas e
                lançamentos. Transferências entre contas não entram.
              </p>
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-ink-muted text-left">
                    <th className="font-semibold py-1">Dia</th>
                    <th className="font-semibold py-1 text-right">Entradas</th>
                    <th className="font-semibold py-1 text-right">Saídas</th>
                    <th className="font-semibold py-1 text-right">Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="text-ink-muted">
                    <td className="py-1">Saldo inicial</td>
                    <td />
                    <td />
                    <td className="py-1 text-right tabular-nums">{formatMoney(dados.fluxo.saldoInicial)}</td>
                  </tr>
                  {dados.fluxo.linhas.map((l) => (
                    <tr key={l.dia} className="border-t border-border">
                      <td className="py-1">{diaBR(l.dia)}</td>
                      <td className="py-1 text-right tabular-nums text-secondary">{l.entradas ? formatMoney(l.entradas) : ""}</td>
                      <td className="py-1 text-right tabular-nums text-danger">{l.saidas ? `−${formatMoney(l.saidas)}` : ""}</td>
                      <td className="py-1 text-right tabular-nums font-semibold">{formatMoney(l.acumulado)}</td>
                    </tr>
                  ))}
                  <tr className="border-t border-border font-bold">
                    <td className="py-1">Saldo final</td>
                    <td />
                    <td />
                    <td className="py-1 text-right tabular-nums">{formatMoney(dados.fluxo.saldoFinal)}</td>
                  </tr>
                </tbody>
              </table>
              {dados.fluxo.linhas.length === 0 && <p className="text-xs text-ink-muted mt-2">Nenhum movimento no período.</p>}
            </div>
          </div>

          <Lancamentos periodo={periodo} onMudou={carregar} pedido={pedidoDespesa} />
        </>
      )}
    </div>
  );
}
