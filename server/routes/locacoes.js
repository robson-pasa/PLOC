import { Router } from "express";
import multer from "multer";
import { pool } from "../db.js";
import { requireCliente, requireVendedor, requireAdmin } from "../auth.js";
import { salvarArquivo } from "../storage/index.js";
import * as pagamento from "../providers/pagamento.js";
import { aplicarStatusPagamento } from "../pagamentoStatus.js";
import {
  criarTransferenciaPix,
  consultarSaldoTransfeera,
  consultarTransferencia,
  registrarWebhook,
  assinaturaWebhookValida,
} from "../providers/transfeera.js";

const PAYOUT_PROVIDER = process.env.PAYOUT_PROVIDER || "simulado";

const uploadFotos = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 6 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) return cb(new Error("Envie apenas arquivos de imagem."));
    cb(null, true);
  },
});

const router = Router();

const ITEM_SELECT = `
  li.id, li.pedido_id, li.produto_id, li.vendedor_id, li.quantidade, li.valor_diaria_aplicada, li.dias,
  li.data_inicio, li.data_fim, li.status, li.entregue_em, li.devolvido_em,
  li.dano_reportado, li.dano_descricao, li.dano_valor, li.dano_status,
  li.recebimento_avaria_reportada, li.recebimento_avaria_descricao, li.recebimento_avaria_reportada_em,
  p.titulo AS produto_titulo, pe.tipo_entrega_ida, pe.tipo_entrega_volta, pe.endereco_entrega,
  pe.valor_total, pe.valor_frete_ida, pe.valor_frete_volta, pe.status AS pedido_status, pe.created_at AS pedido_created_at,
  (SELECT json_agg(json_build_object('id', f.id, 'path', f.arquivo_path) ORDER BY f.criado_em)
     FROM locacao_fotos f WHERE f.locacao_item_id = li.id AND f.tipo = 'recebimento') AS fotos_recebimento,
  (SELECT json_agg(json_build_object('id', f.id, 'path', f.arquivo_path) ORDER BY f.criado_em)
     FROM locacao_fotos f WHERE f.locacao_item_id = li.id AND f.tipo = 'devolucao') AS fotos_devolucao,
  (SELECT json_build_object('id', pg.id, 'status', pg.status, 'metodo', pg.metodo, 'valor', pg.valor, 'qrCodeTexto', pg.qr_code_texto)
     FROM pagamentos pg WHERE pg.locacao_item_id = li.id ORDER BY pg.created_at DESC LIMIT 1) AS dano_pagamento
`;

function rowToItem(r) {
  return {
    id: r.id,
    pedidoId: r.pedido_id,
    produtoId: r.produto_id,
    produtoTitulo: r.produto_titulo,
    vendedorId: r.vendedor_id,
    quantidade: r.quantidade,
    valorDiariaAplicada: Number(r.valor_diaria_aplicada),
    dias: r.dias,
    dataInicio: r.data_inicio ? Number(r.data_inicio) : null,
    dataFim: r.data_fim ? Number(r.data_fim) : null,
    status: r.status,
    entregueEm: r.entregue_em ? Number(r.entregue_em) : null,
    devolvidoEm: r.devolvido_em ? Number(r.devolvido_em) : null,
    danoReportado: r.dano_reportado,
    danoDescricao: r.dano_descricao,
    danoValor: r.dano_valor ? Number(r.dano_valor) : null,
    danoStatus: r.dano_status,
    fotosDevolucao: r.fotos_devolucao || [],
    recebimentoAvariaReportada: r.recebimento_avaria_reportada,
    recebimentoAvariaDescricao: r.recebimento_avaria_descricao,
    recebimentoAvariaReportadaEm: r.recebimento_avaria_reportada_em ? Number(r.recebimento_avaria_reportada_em) : null,
    fotosRecebimento: r.fotos_recebimento || [],
    danoPagamento: r.dano_pagamento || null,
    tipoEntregaIda: r.tipo_entrega_ida,
    tipoEntregaVolta: r.tipo_entrega_volta,
    enderecoEntrega: r.endereco_entrega,
    valorTotal: Number(r.valor_total),
    valorFreteIda: Number(r.valor_frete_ida),
    valorFreteVolta: Number(r.valor_frete_volta),
    pedidoStatus: r.pedido_status,
    pedidoCriadoEm: Number(r.pedido_created_at),
  };
}

async function salvarFotosLocacao(locacaoItemId, files, tipo) {
  for (const file of files || []) {
    const { path: arquivoPath } = await salvarArquivo({
      buffer: file.buffer,
      mimetype: file.mimetype,
      pasta: `locacoes/${locacaoItemId}/${tipo}`,
    });
    await pool.query(
      `INSERT INTO locacao_fotos (locacao_item_id, tipo, arquivo_path, criado_em) VALUES ($1,$2,$3,$4)`,
      [locacaoItemId, tipo, arquivoPath, Date.now()]
    );
  }
}

// ---------- Cliente ----------

router.get("/minhas", requireCliente, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT ${ITEM_SELECT}, v.nome_fantasia AS vendedor_nome, v.telefone AS vendedor_telefone
     FROM locacao_itens li
     JOIN pedidos pe ON pe.id = li.pedido_id
     JOIN produtos p ON p.id = li.produto_id
     JOIN vendedores v ON v.id = li.vendedor_id
     WHERE pe.cliente_id = $1 ORDER BY pe.created_at DESC`,
    [req.user.id]
  );
  res.json(rows.map((r) => ({ ...rowToItem(r), vendedorNome: r.vendedor_nome, vendedorTelefone: r.vendedor_telefone })));
});

router.post("/:id/solicitar-devolucao", requireCliente, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT li.id FROM locacao_itens li JOIN pedidos pe ON pe.id = li.pedido_id
     WHERE li.id = $1 AND pe.cliente_id = $2 AND li.status = 'em_locacao'`,
    [req.params.id, req.user.id]
  );
  if (!rows.length) return res.status(404).json({ error: "Locação não encontrada ou não está em andamento." });
  await pool.query(`UPDATE locacao_itens SET status = 'devolucao_solicitada', updated_at = $2 WHERE id = $1`, [
    req.params.id,
    Date.now(),
  ]);
  res.json({ id: Number(req.params.id), status: "devolucao_solicitada" });
});

router.post(
  "/:id/reportar-avaria-recebimento",
  requireCliente,
  uploadFotos.array("fotos", 8),
  async (req, res) => {
    const { descricao } = req.body || {};
    if (!descricao) return res.status(400).json({ error: "Descreva a avaria encontrada." });

    const { rows } = await pool.query(
      `SELECT li.id FROM locacao_itens li JOIN pedidos pe ON pe.id = li.pedido_id
       WHERE li.id = $1 AND pe.cliente_id = $2 AND li.status = 'em_locacao'`,
      [req.params.id, req.user.id]
    );
    if (!rows.length) {
      return res.status(404).json({ error: "Locação não encontrada ou o produto ainda não foi retirado/entregue." });
    }

    const now = Date.now();
    await salvarFotosLocacao(req.params.id, req.files, "recebimento");
    await pool.query(
      `UPDATE locacao_itens SET recebimento_avaria_reportada = true, recebimento_avaria_descricao = $2, recebimento_avaria_reportada_em = $3, updated_at = $3
       WHERE id = $1`,
      [req.params.id, descricao, now]
    );
    res.json({ id: Number(req.params.id), recebimentoAvariaReportada: true });
  }
);

router.post("/:id/pagar-dano", requireCliente, async (req, res) => {
  const { formaPagamento, dadosCartao } = req.body || {};
  if (!["pix", "cartao"].includes(formaPagamento)) {
    return res.status(400).json({ error: "Escolha a forma de pagamento (pix ou cartão)." });
  }
  const { rows } = await pool.query(
    `SELECT li.id, li.pedido_id, li.dano_valor, li.dano_status,
            pe.cliente_nome_completo, pe.cliente_cpf
     FROM locacao_itens li
     JOIN pedidos pe ON pe.id = li.pedido_id
     WHERE li.id = $1 AND pe.cliente_id = $2`,
    [req.params.id, req.user.id]
  );
  if (!rows.length || rows[0].dano_status !== "aprovado_admin") {
    return res.status(400).json({ error: "Não há cobrança de avaria liberada para pagamento nessa locação." });
  }
  const item = rows[0];

  let cobranca;
  if (formaPagamento === "pix") {
    cobranca = await pagamento.criarCobrancaPix({
      pedidoId: item.pedido_id,
      valorCentavos: Math.round(Number(item.dano_valor) * 100),
      descricao: `Cobrança de avaria — locação #${item.id}`,
      referenciaExterna: `dano-${item.id}`,
      clienteNomeCompleto: item.cliente_nome_completo,
      clienteCpf: item.cliente_cpf,
    });
  } else {
    cobranca = await pagamento.criarCobrancaCartao({
      pedidoId: item.pedido_id,
      valorCentavos: Math.round(Number(item.dano_valor) * 100),
      dadosCartao,
      parcelas: 1,
      referenciaExterna: `dano-${item.id}`,
      descricao: `Cobrança de avaria — locação #${item.id}`,
    });
  }

  const now = Date.now();
  const { rows: pagamentoRows } = await pool.query(
    `INSERT INTO pagamentos (pedido_id, locacao_item_id, provider, metodo, provider_payment_id, status, valor, qr_code_texto, payload_bruto, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10) RETURNING id`,
    [
      item.pedido_id,
      item.id,
      pagamento.nomeProvider(),
      formaPagamento,
      cobranca.providerPaymentId,
      cobranca.status,
      item.dano_valor,
      cobranca.qrCodeTexto || null,
      JSON.stringify({ tipo: "dano", ...cobranca }),
      now,
    ]
  );
  await pool.query(`UPDATE locacao_itens SET dano_status = 'cobranca_gerada', updated_at = $2 WHERE id = $1`, [
    item.id,
    now,
  ]);
  if (cobranca.status === "aprovado") {
    await pool.query(`UPDATE locacao_itens SET dano_status = 'pago', updated_at = $2 WHERE id = $1`, [item.id, now]);
  }

  res.status(201).json({
    pagamentoId: pagamentoRows[0].id,
    status: cobranca.status,
    qrCodeBase64: cobranca.qrCodeBase64 || null,
    qrCodeTexto: cobranca.qrCodeTexto || null,
    expiraEm: cobranca.expiraEm || null,
  });
});

router.post("/danos-pagamentos/:id/simular-aprovacao", requireCliente, async (req, res) => {
  if (pagamento.nomeProvider() !== "simulado") {
    return res.status(400).json({ error: "Disponível apenas em modo de pagamento simulado." });
  }
  const { rows } = await pool.query(
    `SELECT pg.id, pg.locacao_item_id FROM pagamentos pg
     JOIN locacao_itens li ON li.id = pg.locacao_item_id
     JOIN pedidos pe ON pe.id = li.pedido_id
     WHERE pg.id = $1 AND pe.cliente_id = $2`,
    [req.params.id, req.user.id]
  );
  if (!rows.length) return res.status(404).json({ error: "Pagamento não encontrado." });

  await aplicarStatusPagamento(req.params.id, "aprovado");
  res.json({ id: rows[0].locacao_item_id, danoStatus: "pago" });
});

router.get("/danos-pagamentos/:id/status", requireCliente, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT pg.id, pg.locacao_item_id, pg.status, pg.provider_payment_id, li.dano_status
     FROM pagamentos pg
     JOIN locacao_itens li ON li.id = pg.locacao_item_id
     JOIN pedidos pe ON pe.id = li.pedido_id
     WHERE pg.id = $1 AND pe.cliente_id = $2`,
    [req.params.id, req.user.id]
  );
  if (!rows.length) return res.status(404).json({ error: "Pagamento não encontrado." });
  const registro = rows[0];

  let danoStatus = registro.dano_status;
  if (registro.status === "pendente" && pagamento.nomeProvider() !== "simulado") {
    try {
      const consulta = await pagamento.consultarStatus(registro.provider_payment_id);
      if (consulta.status !== registro.status) {
        await aplicarStatusPagamento(registro.id, consulta.status);
        if (consulta.status === "aprovado") danoStatus = "pago";
      }
    } catch (err) {
      console.error("Falha ao reconsultar pagamento de avaria:", err.message);
    }
  }

  res.json({ id: registro.locacao_item_id, danoStatus });
});

// ---------- Vendedor ----------

router.get("/vendedor", requireVendedor, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT ${ITEM_SELECT}, c.nome AS cliente_nome, c.telefone AS cliente_telefone
     FROM locacao_itens li
     JOIN pedidos pe ON pe.id = li.pedido_id
     JOIN produtos p ON p.id = li.produto_id
     JOIN clientes c ON c.id = pe.cliente_id
     WHERE li.vendedor_id = $1 ORDER BY pe.created_at DESC`,
    [req.user.id]
  );
  res.json(rows.map((r) => ({ ...rowToItem(r), clienteNome: r.cliente_nome, clienteTelefone: r.cliente_telefone })));
});

router.post("/:id/confirmar-retirada", requireVendedor, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT li.id, li.dias FROM locacao_itens li
     WHERE li.id = $1 AND li.vendedor_id = $2 AND li.status = 'pago'`,
    [req.params.id, req.user.id]
  );
  if (!rows.length) return res.status(404).json({ error: "Locação não encontrada ou não está paga." });
  const now = Date.now();
  const dataFim = now + rows[0].dias * 24 * 60 * 60 * 1000;
  await pool.query(
    `UPDATE locacao_itens SET status = 'em_locacao', data_inicio = $2, data_fim = $3, entregue_em = $2, updated_at = $2 WHERE id = $1`,
    [req.params.id, now, dataFim]
  );
  res.json({ id: Number(req.params.id), status: "em_locacao" });
});

router.post("/:id/confirmar-devolucao", requireVendedor, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT li.id, li.pedido_id, pe.valor_produtos, pe.comissao_percentual_aplicada
     FROM locacao_itens li JOIN pedidos pe ON pe.id = li.pedido_id
     WHERE li.id = $1 AND li.vendedor_id = $2 AND li.status IN ('em_locacao','devolucao_solicitada')`,
    [req.params.id, req.user.id]
  );
  if (!rows.length) return res.status(404).json({ error: "Locação não encontrada ou não pode ser devolvida agora." });
  const item = rows[0];
  const now = Date.now();

  await pool.query(`UPDATE locacao_itens SET status = 'devolvido', devolvido_em = $2, updated_at = $2 WHERE id = $1`, [
    req.params.id,
    now,
  ]);

  // Repasse é só sobre o valor do produto — o frete é repassado à parte, manualmente, pelo admin a quem entregou.
  const valorVendedor = Number(item.valor_produtos) * (1 - Number(item.comissao_percentual_aplicada) / 100);

  await pool.query(
    `INSERT INTO repasses (vendedor_id, pedido_id, valor, status, created_at) VALUES ($1,$2,$3,'pendente',$4)`,
    [req.user.id, item.pedido_id, Math.round(valorVendedor * 100) / 100, now]
  );

  res.json({ id: Number(req.params.id), status: "devolvido" });
});

router.post("/:id/reportar-dano", requireVendedor, uploadFotos.array("fotos", 8), async (req, res) => {
  const { descricao, valor } = req.body || {};
  if (!descricao || !valor) return res.status(400).json({ error: "Descreva o dano e informe o valor." });
  const { rows } = await pool.query(`SELECT id FROM locacao_itens WHERE id = $1 AND vendedor_id = $2`, [
    req.params.id,
    req.user.id,
  ]);
  if (!rows.length) return res.status(404).json({ error: "Locação não encontrada." });

  await salvarFotosLocacao(req.params.id, req.files, "devolucao");
  await pool.query(
    `UPDATE locacao_itens SET dano_reportado = true, dano_descricao = $2, dano_valor = $3, dano_status = 'reportado', updated_at = $4
     WHERE id = $1`,
    [req.params.id, descricao, valor, Date.now()]
  );
  res.json({ id: Number(req.params.id), danoStatus: "reportado" });
});

router.get("/vendedor/repasses", requireVendedor, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, pedido_id, valor, status, liberado_em, created_at FROM repasses WHERE vendedor_id = $1 ORDER BY created_at DESC`,
    [req.user.id]
  );
  res.json(
    rows.map((r) => ({
      id: r.id,
      pedidoId: r.pedido_id,
      valor: Number(r.valor),
      status: r.status,
      liberadoEm: r.liberado_em ? Number(r.liberado_em) : null,
      criadoEm: Number(r.created_at),
    }))
  );
});

// ---------- Admin ----------

router.get("/admin/relatorio", requireAdmin, async (req, res) => {
  const { status, vendedorId } = req.query;
  const conditions = [];
  const params = [];
  if (status) {
    params.push(status);
    conditions.push(`li.status = $${params.length}`);
  }
  if (vendedorId) {
    params.push(vendedorId);
    conditions.push(`li.vendedor_id = $${params.length}`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const { rows } = await pool.query(
    `SELECT ${ITEM_SELECT}, v.nome_fantasia AS vendedor_nome, c.nome AS cliente_nome, c.telefone AS cliente_telefone
     FROM locacao_itens li
     JOIN pedidos pe ON pe.id = li.pedido_id
     JOIN produtos p ON p.id = li.produto_id
     JOIN vendedores v ON v.id = li.vendedor_id
     JOIN clientes c ON c.id = pe.cliente_id
     ${where} ORDER BY pe.created_at DESC`,
    params
  );
  res.json(
    rows.map((r) => ({ ...rowToItem(r), vendedorNome: r.vendedor_nome, clienteNome: r.cliente_nome, clienteTelefone: r.cliente_telefone }))
  );
});

router.post("/admin/:id/cancelar", requireAdmin, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, pedido_id, status FROM locacao_itens WHERE id = $1`,
    [req.params.id]
  );
  if (!rows.length) return res.status(404).json({ error: "Locação não encontrada." });
  if (["em_locacao", "devolucao_solicitada", "devolvido"].includes(rows[0].status)) {
    return res.status(400).json({ error: "Não é possível cancelar depois da retirada do produto." });
  }
  const now = Date.now();
  await pool.query(`UPDATE locacao_itens SET status = 'cancelado', updated_at = $2 WHERE id = $1`, [req.params.id, now]);
  await pool.query(`UPDATE pedidos SET status = 'cancelado', updated_at = $2 WHERE id = $1`, [rows[0].pedido_id, now]);
  res.json({ id: rows[0].id, status: "cancelado" });
});

router.post("/admin/danos/:id/aprovar", requireAdmin, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT li.id, li.dano_status FROM locacao_itens li WHERE li.id = $1`,
    [req.params.id]
  );
  if (!rows.length || rows[0].dano_status !== "reportado") {
    return res.status(400).json({ error: "Não há dano reportado pendente de aprovação para essa locação." });
  }
  await pool.query(`UPDATE locacao_itens SET dano_status = 'aprovado_admin', updated_at = $2 WHERE id = $1`, [
    req.params.id,
    Date.now(),
  ]);
  res.json({ id: rows[0].id, danoStatus: "aprovado_admin" });
});

// ---------------------------------------------------------------------------
// Acompanhamento dos repasses enviados pela Transfeera: depois de criada, a
// transferência fica "processando" até a Transfeera dizer FINALIZADO
// (-> liberado) ou DEVOLVIDO/FALHA (-> falhou, com o motivo, pra corrigir a
// chave PIX e tentar de novo). Chega pelo webhook e, de reserva, por
// reconsulta periódica e ao abrir a lista de repasses no admin.
async function atualizarRepasseTransfeera(repasse) {
  if (!repasse.provider_transfer_id) return null;
  const t = await consultarTransferencia(repasse.provider_transfer_id);
  if (t.status === "liberado") {
    await pool.query(
      `UPDATE repasses SET status = 'liberado', liberado_em = $2, erro = NULL WHERE id = $1 AND status = 'processando'`,
      [repasse.id, Date.now()]
    );
  } else if (t.status === "falhou") {
    await pool.query(`UPDATE repasses SET status = 'falhou', erro = $2 WHERE id = $1 AND status = 'processando'`, [
      repasse.id,
      `Transfeera: ${t.motivo || "transferência devolvida"}`,
    ]);
  }
  return t;
}

async function atualizarRepassesProcessando(limite = 30) {
  if (PAYOUT_PROVIDER !== "transfeera") return;
  const { rows } = await pool.query(
    `SELECT id, provider_transfer_id FROM repasses WHERE status = 'processando' AND provider_transfer_id IS NOT NULL
     ORDER BY created_at LIMIT $1`,
    [limite]
  );
  for (const r of rows) {
    try {
      await atualizarRepasseTransfeera(r);
    } catch (err) {
      console.error(`Falha ao consultar repasse ${r.id} na Transfeera:`, err.message);
    }
  }
}

// Reserva pro caso de o webhook não chegar: reconsulta a cada 10 minutos.
export function iniciarAcompanhamentoDeRepasses() {
  if (PAYOUT_PROVIDER !== "transfeera") return;
  setInterval(() => atualizarRepassesProcessando().catch(() => {}), 10 * 60 * 1000);
}

// Webhook da Transfeera (object_type "Transfer"). Não confia no conteúdo:
// usa só o id da transferência e reconsulta o status na API.
router.post("/webhook/transfeera", async (req, res) => {
  if (!assinaturaWebhookValida(req.rawBody, req.get("Transfeera-Signature"))) {
    console.warn("Webhook da Transfeera com assinatura inválida — ignorado.");
    return res.status(401).end();
  }
  res.status(200).end(); // responde logo (a Transfeera só tenta de novo 2 vezes)
  try {
    const transferId = req.body?.object === "Transfer" ? req.body?.data?.id : null;
    if (!transferId) return;
    const { rows } = await pool.query(
      `SELECT id, provider_transfer_id FROM repasses WHERE provider_transfer_id = $1 AND status = 'processando'`,
      [String(transferId)]
    );
    if (rows[0]) await atualizarRepasseTransfeera(rows[0]);
  } catch (err) {
    console.error("Falha ao processar webhook da Transfeera:", err.message);
  }
});

// Cadastra o webhook na Transfeera apontando pra este servidor. A
// Transfeera devolve a assinatura secreta só agora — o admin copia pra
// variável TRANSFEERA_WEBHOOK_SECRET.
router.post("/admin/repasses/webhook/registrar", requireAdmin, async (req, res) => {
  if (PAYOUT_PROVIDER !== "transfeera") {
    return res.status(400).json({ error: "Repasse automático não está ligado (PAYOUT_PROVIDER=transfeera)." });
  }
  try {
    const url = `https://${req.get("host")}/api/locacoes/webhook/transfeera`;
    const { id, signatureSecret } = await registrarWebhook(url);
    res.json({ id, url, signatureSecret });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || "Não foi possível cadastrar o webhook." });
  }
});

router.get("/admin/repasses", requireAdmin, async (req, res) => {
  await atualizarRepassesProcessando(10).catch(() => {});
  const { rows } = await pool.query(
    `SELECT r.id, r.vendedor_id, v.nome_fantasia AS vendedor_nome, v.chave_pix, v.chave_pix_tipo,
            r.pedido_id, r.valor, r.status, r.liberado_em, r.created_at, r.erro
     FROM repasses r JOIN vendedores v ON v.id = r.vendedor_id ORDER BY r.created_at DESC`
  );
  res.json(
    rows.map((r) => ({
      id: r.id,
      vendedorId: r.vendedor_id,
      vendedorNome: r.vendedor_nome,
      chavePix: r.chave_pix,
      chavePixTipo: r.chave_pix_tipo,
      pedidoId: r.pedido_id,
      valor: Number(r.valor),
      status: r.status,
      liberadoEm: r.liberado_em ? Number(r.liberado_em) : null,
      criadoEm: Number(r.created_at),
      erro: r.erro,
    }))
  );
});

router.get("/admin/repasses/saldo", requireAdmin, async (req, res) => {
  if (PAYOUT_PROVIDER !== "transfeera") return res.json({ disponivel: false });
  try {
    const { saldoCentavos } = await consultarSaldoTransfeera();
    res.json({ disponivel: true, saldo: saldoCentavos / 100 });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || "Não foi possível consultar o saldo." });
  }
});

router.post("/admin/repasses/:id/liberar", requireAdmin, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT r.id, r.valor, r.vendedor_id, r.provider_transfer_id, v.chave_pix, v.chave_pix_tipo, v.cpf_cnpj
     FROM repasses r JOIN vendedores v ON v.id = r.vendedor_id
     WHERE r.id = $1 AND r.status IN ('pendente','falhou')`,
    [req.params.id]
  );
  if (!rows.length) return res.status(404).json({ error: "Repasse não encontrado ou já liberado." });
  const repasse = rows[0];

  if (PAYOUT_PROVIDER === "simulado") {
    await pool.query(`UPDATE repasses SET status = 'liberado', liberado_em = $2, erro = NULL WHERE id = $1`, [
      repasse.id,
      Date.now(),
    ]);
    return res.json({ id: repasse.id, status: "liberado" });
  }

  try {
    const { providerTransferId } = await criarTransferenciaPix({
      valorCentavos: Math.round(Number(repasse.valor) * 100),
      pixKey: repasse.chave_pix,
      pixKeyType: repasse.chave_pix_tipo,
      cpfCnpjTitular: repasse.cpf_cnpj,
      descricao: `Repasse PLOC — pedido/repasse #${repasse.id}`,
      // Mesma chave em cliques repetidos (evita PIX duplicado); chave nova
      // ao tentar de novo depois de uma falha (a anterior já foi usada).
      idempotencyKey: `repasse-${repasse.id}-${repasse.provider_transfer_id || "1"}`,
    });
    await pool.query(
      `UPDATE repasses SET status = 'processando', provider_transfer_id = $2, chave_pix_snapshot = $3, chave_pix_tipo_snapshot = $4, erro = NULL WHERE id = $1`,
      [repasse.id, providerTransferId, repasse.chave_pix, repasse.chave_pix_tipo]
    );
    res.json({ id: repasse.id, status: "processando" });
  } catch (err) {
    await pool.query(`UPDATE repasses SET status = 'falhou', erro = $2 WHERE id = $1`, [
      repasse.id,
      err.message || "Falha desconhecida ao transferir.",
    ]);
    res.status(err.status || 500).json({ error: err.message || "Não foi possível transferir o repasse." });
  }
});

export default router;
