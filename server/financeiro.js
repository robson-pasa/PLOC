// Financeiro do PLOC (admin): resultado, contas, fluxo de caixa e lançamentos.
//
// - Resultado (competência): pedidos cujo pagamento foi aprovado no período.
//   Receita da PLOC = comissão do aluguel + parte da PLOC no frete − cupons
//   que a PLOC absorveu; menos taxas de pagamento (valor − líquido, informado
//   pelo provedor), taxas das transferências dos repasses e despesas lançadas.
// - Caixa: dinheiro na data em que fica disponível (liberacao_em do provedor:
//   PIX na hora, cartão Asaas D+32...), repasses na data em que saíram, e os
//   lançamentos manuais (transferência MP -> Asaas, despesas, aportes...).
// - Contas: saldo do Asaas lido na API; o do Mercado Pago é calculado aqui
//   (entradas líquidas liberadas − saídas lançadas), por isso "estimado".
import { pool } from "./db.js";

// Despesas por grupo do DRE (a ordem aqui é a ordem no formulário).
export const GRUPOS_DESPESA = {
  "Servidor e hospedagem": "administrativas",
  "Software e assinaturas": "administrativas",
  "Contabilidade e jurídico": "administrativas",
  "Tarifas bancárias": "administrativas",
  "Pessoal e pró-labore": "administrativas",
  "Publicidade e marketing": "comerciais",
  "Impostos sobre a receita (Simples, ISS)": "deducoes",
  "Impostos sobre o lucro (IRPJ, CSLL)": "impostosLucro",
  "Outras despesas": "outras",
};

export const CATEGORIAS = {
  entrada: ["Aporte de capital", "Outras receitas"],
  saida: [...Object.keys(GRUPOS_DESPESA), "Retirada de lucro"],
  transferencia: ["Transferência entre contas"],
};
// Não entram no resultado (movimentam o caixa, mas são do sócio, não do negócio).
const FORA_DO_RESULTADO = new Set(["Aporte de capital", "Retirada de lucro", "Transferência entre contas"]);

// Pedidos pagos no modo simulado são testes: nem o pagamento nem os repasses
// deles entram no financeiro (senão o repasse aparece como saída sem entrada).
const REPASSE_REAL = `NOT EXISTS (SELECT 1 FROM pagamentos ps WHERE ps.pedido_id = r.pedido_id AND ps.provider = 'simulado' AND ps.status IN ('aprovado','estornado'))`;

const r2 = (v) => Math.round(Number(v || 0) * 100) / 100;
const DIA_MS = 86400000;

export function periodoEmMs(de, ate) {
  const inicio = new Date(`${de}T00:00:00-03:00`).getTime();
  const fim = new Date(`${ate}T23:59:59.999-03:00`).getTime();
  if (!Number.isFinite(inicio) || !Number.isFinite(fim) || fim < inicio) throw Object.assign(new Error("Período inválido."), { status: 400 });
  if (fim - inicio > 400 * DIA_MS) throw Object.assign(new Error("Período máximo: 400 dias."), { status: 400 });
  return { inicio, fim };
}

function diaSP(ms) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(Number(ms)));
}

async function configFrete() {
  const { rows } = await pool.query(`SELECT frete_comissao_percentual FROM configuracoes WHERE id = 1`);
  return Number(rows[0]?.frete_comissao_percentual ?? 15);
}

// ---------- Resultado (competência) ----------

export async function resultado(inicio, fim) {
  const pctFreteAtual = await configFrete();
  const { rows: pedidos } = await pool.query(
    `SELECT pe.id, pe.valor_produtos, pe.valor_frete_ida, pe.valor_frete_volta, pe.valor_total, pe.desconto_valor,
            pe.cupom_repassa_fornecedor, pe.comissao_percentual_aplicada,
            pg.provider, pg.metodo, pg.valor, pg.valor_liquido, pg.status AS pagamento_status,
            en.comissao_percentual AS frete_pct_entrega
     FROM pagamentos pg JOIN pedidos pe ON pe.id = pg.pedido_id
     LEFT JOIN entregas en ON en.pedido_id = pe.id
     WHERE pg.locacao_item_id IS NULL AND pg.status IN ('aprovado','estornado') AND pg.provider <> 'simulado' AND pg.aprovado_em BETWEEN $1 AND $2`,
    [inicio, fim]
  );

  const t = {
    pedidos: 0,
    vendasAluguel: 0,
    freteCobrado: 0,
    descontos: 0,
    totalCobrado: 0,
    repasseFornecedores: 0,
    freteRepassado: 0,
    comissaoAluguel: 0,
    comissaoFrete: 0,
    cuponsAbsorvidos: 0,
    taxasPagamento: 0,
    pagamentosSemTaxaInformada: 0,
    estornados: 0,
    valorEstornado: 0,
    porProvedor: {},
  };

  for (const p of pedidos) {
    const valor = Number(p.valor);
    if (p.pagamento_status === "estornado") {
      t.estornados++;
      t.valorEstornado += valor;
      continue; // dinheiro devolvido: não entra na receita
    }
    const chave = `${p.provider}:${p.metodo}`;
    t.porProvedor[chave] = t.porProvedor[chave] || { provedor: p.provider, metodo: p.metodo, quantidade: 0, bruto: 0, taxas: 0 };
    t.porProvedor[chave].quantidade++;
    t.porProvedor[chave].bruto += valor;
    t.pedidos++;
    const aluguel = Number(p.valor_produtos);
    const frete = Number(p.valor_frete_ida) + Number(p.valor_frete_volta);
    const desconto = Number(p.desconto_valor || 0);
    const comissaoAluguel = (aluguel * Number(p.comissao_percentual_aplicada)) / 100;
    const descontoFornecedor = p.cupom_repassa_fornecedor ? desconto : 0;
    const pctIda = p.frete_pct_entrega != null ? Number(p.frete_pct_entrega) : pctFreteAtual;
    const comissaoFrete = (Number(p.valor_frete_ida) * pctIda) / 100 + (Number(p.valor_frete_volta) * pctFreteAtual) / 100;

    t.vendasAluguel += aluguel;
    t.freteCobrado += frete;
    t.descontos += desconto;
    t.totalCobrado += Number(p.valor_total);
    t.comissaoAluguel += comissaoAluguel;
    t.repasseFornecedores += Math.max(0, aluguel - comissaoAluguel - descontoFornecedor);
    t.comissaoFrete += comissaoFrete;
    t.freteRepassado += frete - comissaoFrete;
    t.cuponsAbsorvidos += desconto - descontoFornecedor;
    if (p.valor_liquido != null) {
      const taxa = valor - Number(p.valor_liquido);
      t.taxasPagamento += taxa;
      t.porProvedor[chave].taxas += taxa;
    } else t.pagamentosSemTaxaInformada++;
  }

  // Avarias pagas no período (vão para o fornecedor que reportou o dano).
  const { rows: avarias } = await pool.query(
    `SELECT COALESCE(SUM(valor),0) AS total, COALESCE(SUM(valor - COALESCE(valor_liquido, valor)),0) AS taxas, count(*) AS n
     FROM pagamentos WHERE locacao_item_id IS NOT NULL AND status = 'aprovado' AND provider <> 'simulado' AND aprovado_em BETWEEN $1 AND $2`,
    [inicio, fim]
  );
  const { rows: transf } = await pool.query(
    `SELECT COALESCE(SUM(r.taxa_valor),0) AS taxas FROM repasses r WHERE r.status = 'liberado' AND r.liberado_em BETWEEN $1 AND $2 AND ${REPASSE_REAL}`,
    [inicio, fim]
  );
  const { rows: lanc } = await pool.query(`SELECT tipo, categoria, valor FROM lancamentos WHERE data BETWEEN $1 AND $2`, [inicio, fim]);
  let despesas = 0;
  let outrasReceitas = 0;
  const despesasPorCategoria = {};
  for (const l of lanc) {
    if (FORA_DO_RESULTADO.has(l.categoria)) continue;
    if (l.tipo === "saida") {
      despesas += Number(l.valor);
      despesasPorCategoria[l.categoria] = (despesasPorCategoria[l.categoria] || 0) + Number(l.valor);
    } else if (l.tipo === "entrada") outrasReceitas += Number(l.valor);
  }

  const despesasPorGrupo = { administrativas: 0, comerciais: 0, deducoes: 0, impostosLucro: 0, outras: 0 };
  for (const [cat, v] of Object.entries(despesasPorCategoria)) despesasPorGrupo[GRUPOS_DESPESA[cat] || "outras"] += v;

  const taxasAvarias = Number(avarias[0].taxas);
  const receitaPloc = t.comissaoAluguel + t.comissaoFrete - t.cuponsAbsorvidos;
  const taxasTransferencia = Number(transf[0].taxas);
  const resultadoFinal = receitaPloc - t.taxasPagamento - taxasAvarias - taxasTransferencia - despesas + outrasReceitas;

  return {
    pedidos: t.pedidos,
    vendasAluguel: r2(t.vendasAluguel),
    freteCobrado: r2(t.freteCobrado),
    descontos: r2(t.descontos),
    totalCobrado: r2(t.totalCobrado),
    repasseFornecedores: r2(t.repasseFornecedores),
    freteRepassado: r2(t.freteRepassado),
    comissaoAluguel: r2(t.comissaoAluguel),
    comissaoFrete: r2(t.comissaoFrete),
    cuponsAbsorvidos: r2(t.cuponsAbsorvidos),
    receitaPloc: r2(receitaPloc),
    taxasPagamento: r2(t.taxasPagamento + taxasAvarias),
    pagamentosSemTaxaInformada: t.pagamentosSemTaxaInformada,
    taxasTransferencia: r2(taxasTransferencia),
    despesas: r2(despesas),
    despesasPorCategoria: Object.fromEntries(Object.entries(despesasPorCategoria).map(([k, v]) => [k, r2(v)])),
    despesasPorGrupo: Object.fromEntries(Object.entries(despesasPorGrupo).map(([k, v]) => [k, r2(v)])),
    outrasReceitas: r2(outrasReceitas),
    resultado: r2(resultadoFinal),
    avarias: { quantidade: Number(avarias[0].n), total: r2(avarias[0].total) },
    estornos: { quantidade: t.estornados, total: r2(t.valorEstornado) },
    porProvedor: Object.values(t.porProvedor).map((x) => ({ ...x, bruto: r2(x.bruto), taxas: r2(x.taxas) })),
  };
}

// ---------- Movimentos de caixa (base pro saldo das contas e pro fluxo) ----------

// Cada movimento: { em, conta, valor (+entra / −sai), tipo, descricao, bruto?, taxa? }
async function movimentos(ate) {
  const lista = [];
  const { rows: pags } = await pool.query(
    `SELECT id, pedido_id, locacao_item_id, provider, metodo, status, valor, valor_liquido, aprovado_em, liberacao_em, updated_at
     FROM pagamentos WHERE status IN ('aprovado','estornado') AND aprovado_em IS NOT NULL AND provider <> 'simulado'`
  );
  for (const p of pags) {
    const em = Number(p.liberacao_em || p.aprovado_em);
    if (em > ate) continue;
    const liquido = p.valor_liquido != null ? Number(p.valor_liquido) : Number(p.valor);
    lista.push({
      em,
      conta: p.provider,
      valor: liquido,
      tipo: "Recebimento de cliente",
      descricao: `${p.locacao_item_id ? "Avaria" : "Pedido"} #${p.pedido_id} (${p.metodo === "pix" ? "PIX" : "cartão"})`,
      bruto: Number(p.valor),
      taxa: Number(p.valor) - liquido,
    });
    // Estornado: o valor volta pro cliente na data do estorno.
    if (p.status === "estornado" && Number(p.updated_at) <= ate) {
      lista.push({
        em: Number(p.updated_at),
        conta: p.provider,
        valor: -liquido,
        tipo: "Estorno ao cliente",
        descricao: `Pedido #${p.pedido_id}`,
      });
    }
  }
  const { rows: reps } = await pool.query(
    `SELECT r.id, r.pedido_id, r.valor, r.taxa_valor, r.liberado_em, r.tipo, r.provider_transfer_id,
            COALESCE(v.nome_fantasia, e.nome) AS nome
     FROM repasses r LEFT JOIN vendedores v ON v.id = r.vendedor_id LEFT JOIN entregadores e ON e.id = r.entregador_id
     WHERE r.status = 'liberado' AND r.liberado_em <= $1 AND ${REPASSE_REAL}`,
    [ate]
  );
  for (const r of reps) {
    const taxa = Number(r.taxa_valor || 0);
    lista.push({
      em: Number(r.liberado_em),
      // Repasse pela API sai do Asaas; sem transferência registrada, foi pago por fora (manual).
      conta: r.provider_transfer_id ? "asaas" : "outra",
      valor: -(Number(r.valor) + taxa),
      tipo: r.tipo === "aluguel" ? "Repasse ao fornecedor" : "Repasse de frete",
      descricao: `${r.nome || "—"} — pedido #${r.pedido_id}`,
      bruto: -Number(r.valor),
      taxa,
    });
  }
  const { rows: lancs } = await pool.query(`SELECT * FROM lancamentos WHERE data <= $1`, [ate]);
  for (const l of lancs) {
    const v = Number(l.valor);
    const base = { em: Number(l.data), tipo: l.categoria, descricao: l.descricao || l.categoria, lancamentoId: l.id };
    if (l.tipo === "entrada") lista.push({ ...base, conta: l.conta, valor: v });
    else if (l.tipo === "saida") lista.push({ ...base, conta: l.conta, valor: -v });
    else {
      lista.push({ ...base, conta: l.conta, valor: -v, interna: true });
      lista.push({ ...base, conta: l.conta_destino, valor: v, interna: true });
    }
  }
  return lista.sort((a, b) => a.em - b.em);
}

export async function contas() {
  const agora = Date.now();
  const lista = await movimentos(agora);
  const saldo = { mercadopago: 0, asaas: 0, outra: 0 };
  for (const m of lista) saldo[m.conta] = (saldo[m.conta] || 0) + m.valor;

  const { rows: aReceber } = await pool.query(
    `SELECT provider, COALESCE(SUM(COALESCE(valor_liquido, valor)),0) AS total, MIN(liberacao_em) AS proxima
     FROM pagamentos WHERE status = 'aprovado' AND liberacao_em > $1 AND provider <> 'simulado' GROUP BY provider`,
    [agora]
  );
  const { rows: aPagar } = await pool.query(
    `SELECT CASE WHEN r.entregador_id IS NOT NULL THEN 'entregadores' ELSE 'fornecedores' END AS para,
            COALESCE(SUM(r.valor),0) AS total, count(*) AS n
     FROM repasses r WHERE r.status IN ('pendente','processando','falhou') AND ${REPASSE_REAL} GROUP BY 1`
  );
  return {
    saldoCalculado: Object.fromEntries(Object.entries(saldo).map(([k, v]) => [k, r2(v)])),
    aReceber: aReceber.map((x) => ({ provedor: x.provider, total: r2(x.total), proxima: x.proxima ? Number(x.proxima) : null })),
    aPagar: aPagar.map((x) => ({ para: x.para, total: r2(x.total), quantidade: Number(x.n) })),
  };
}

// Fluxo de caixa consolidado (todas as contas) por dia; transferências entre contas não contam.
export async function fluxoDeCaixa(inicio, fim) {
  const lista = (await movimentos(fim)).filter((m) => !m.interna);
  let saldoInicial = 0;
  const dias = new Map();
  for (const m of lista) {
    if (m.em < inicio) {
      saldoInicial += m.valor;
      continue;
    }
    const d = diaSP(m.em);
    const dia = dias.get(d) || { dia: d, entradas: 0, saidas: 0 };
    if (m.valor >= 0) dia.entradas += m.valor;
    else dia.saidas += -m.valor;
    dias.set(d, dia);
  }
  let acumulado = saldoInicial;
  const linhas = [...dias.values()].map((d) => {
    acumulado += d.entradas - d.saidas;
    return { dia: d.dia, entradas: r2(d.entradas), saidas: r2(d.saidas), saldoDoDia: r2(d.entradas - d.saidas), acumulado: r2(acumulado) };
  });
  return { saldoInicial: r2(saldoInicial), linhas, saldoFinal: r2(acumulado) };
}

// Extrato do período (pro CSV do contador), com as transferências entre contas.
export async function extrato(inicio, fim) {
  return (await movimentos(fim))
    .filter((m) => m.em >= inicio)
    .map((m) => ({ ...m, valor: r2(m.valor), bruto: m.bruto != null ? r2(m.bruto) : null, taxa: m.taxa != null ? r2(m.taxa) : null }));
}

// Pagamentos aprovados sem o valor líquido (ex.: aprovados antes desta versão): busca no provedor.
export async function completarValoresLiquidos(limite = 25) {
  const { rows } = await pool.query(
    `SELECT id FROM pagamentos WHERE status = 'aprovado' AND valor_liquido IS NULL AND provider IN ('mercadopago','asaas')
     ORDER BY aprovado_em DESC NULLS LAST LIMIT $1`,
    [limite]
  );
  const { atualizarDetalhesFinanceiros } = await import("./pagamentoStatus.js");
  let ok = 0;
  for (const r of rows) {
    try {
      await atualizarDetalhesFinanceiros(r.id);
      ok++;
    } catch (err) {
      console.error(`Valor líquido do pagamento ${r.id}:`, err.message);
    }
  }
  return { verificados: rows.length, atualizados: ok };
}
