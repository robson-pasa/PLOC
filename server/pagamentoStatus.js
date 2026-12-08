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
  await pool.query(`UPDATE pagamentos SET status = $2, updated_at = $3 WHERE id = $1`, [pagamentoId, novoStatus, now]);

  if (novoStatus !== "aprovado") return pagamento;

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
