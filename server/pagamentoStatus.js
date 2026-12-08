import { pool } from "./db.js";
import { criarOfertaDeEntrega } from "./entregas.js";

// Centraliza o que fazer quando um pagamento muda de status — usado tanto pelo webhook do
// Mercado Pago quanto pelas rotas de consulta (polling do front) e pelo modo simulado.
// pagamento.locacao_item_id nulo = pagamento do aluguel (pedido); preenchido = cobrança de avaria.
export async function aplicarStatusPagamento(pagamentoId, novoStatus) {
  const { rows } = await pool.query(
    `SELECT id, pedido_id, locacao_item_id, status FROM pagamentos WHERE id = $1`,
    [pagamentoId]
  );
  if (!rows.length) return null;
  const pagamento = rows[0];
  if (pagamento.status === novoStatus) return pagamento;
  // Pagamento já aprovado nunca volta a "pendente"/"recusado" (ex: reconsulta
  // atrasada); só pode virar "estornado" (devolvido ou contestado no cartão).
  if (pagamento.status === "aprovado" && novoStatus !== "estornado") return pagamento;

  const now = Date.now();
  await pool.query(
    `UPDATE pagamentos SET status = $2, updated_at = $3,
            aprovado_em = CASE WHEN $2 = 'aprovado' THEN COALESCE(aprovado_em, $3) ELSE aprovado_em END
     WHERE id = $1`,
    [pagamentoId, novoStatus, now]
  );

  if (novoStatus !== "aprovado") return pagamento;
  atualizarDetalhesFinanceiros(pagamentoId).catch((err) =>
    console.error(`Falha ao buscar o valor líquido do pagamento ${pagamentoId}:`, err.message)
  );

  if (pagamento.locacao_item_id) {
    await pool.query(`UPDATE locacao_itens SET dano_status = 'pago', updated_at = $2 WHERE id = $1`, [
      pagamento.locacao_item_id,
      now,
    ]);
  } else {
    await pool.query(`UPDATE pedidos SET status = 'pago', updated_at = $2 WHERE id = $1`, [pagamento.pedido_id, now]);
    await pool.query(`UPDATE locacao_itens SET status = 'pago', updated_at = $2 WHERE pedido_id = $1`, [
      pagamento.pedido_id,
      now,
    ]);
    // Pedido com "Receber em casa": oferece a entrega aos entregadores (5 min pra aceitar).
    criarOfertaDeEntrega(pagamento.pedido_id).catch((err) =>
      console.error(`Falha ao ofertar a entrega do pedido ${pagamento.pedido_id}:`, err.message)
    );
  }
  return pagamento;
}

// Valor líquido (depois da taxa) e data em que o dinheiro fica disponível,
// direto do provedor — base do financeiro. Simulado: sem taxa.
export async function atualizarDetalhesFinanceiros(pagamentoId) {
  const { rows } = await pool.query(
    `SELECT id, provider, provider_payment_id, valor, aprovado_em FROM pagamentos WHERE id = $1`,
    [pagamentoId]
  );
  const p = rows[0];
  if (!p) return null;
  if (p.provider === "simulado") {
    await pool.query(`UPDATE pagamentos SET valor_liquido = valor, liberacao_em = aprovado_em WHERE id = $1`, [p.id]);
    return { valorLiquido: Number(p.valor) };
  }
  const { detalhesFinanceiros } = await import("./providers/pagamento.js");
  const d = await detalhesFinanceiros(p.provider_payment_id, p.provider);
  await pool.query(
    `UPDATE pagamentos SET valor_liquido = COALESCE($2, valor_liquido), liberacao_em = COALESCE($3, liberacao_em) WHERE id = $1`,
    [p.id, d.valorLiquido, d.liberacaoEm]
  );
  return d;
}

// Aviso de um provedor (webhook): não confia no conteúdo, reconsulta o status.
export async function reconsultarPagamento(providerPaymentId, provedor) {
  const { rows } = await pool.query(`SELECT id, provider FROM pagamentos WHERE provider_payment_id = $1`, [
    String(providerPaymentId),
  ]);
  const registro = rows[0];
  if (!registro || (provedor && registro.provider !== provedor)) return null;
  const { consultarStatus } = await import("./providers/pagamento.js");
  const consulta = await consultarStatus(providerPaymentId, registro.provider);
  return aplicarStatusPagamento(registro.id, consulta.status);
}

export async function buscarPagamentoPorProviderPaymentId(providerPaymentId) {
  const { rows } = await pool.query(`SELECT id FROM pagamentos WHERE provider_payment_id = $1`, [
    String(providerPaymentId),
  ]);
  return rows[0] || null;
}
