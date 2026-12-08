import { Router } from "express";
import multer from "multer";
import { pool } from "../db.js";
import { requireCliente, requireVendedor, requireAdmin } from "../auth.js";
import { salvarArquivo } from "../storage/index.js";
import * as pagamento from "../providers/pagamento.js";
import { aplicarStatusPagamento, reconsultarPagamento } from "../pagamentoStatus.js";
import { cpfCnpjValido } from "./vendedores.js";
import * as repasse from "../providers/repasse.js";
import * as asaas from "../providers/asaas.js";
import { titularEhSocioDoCnpj } from "../cnpj.js";
import { registrarWebhook as registrarWebhookTransfeera, assinaturaWebhookValida } from "../providers/transfeera.js";
import { marcarEntregue, confirmarRecebimento, expirarOfertas } from "../entregas.js";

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
  pe.comissao_percentual_aplicada, li.desconto_valor, pe.cupom_repassa_fornecedor,
  (SELECT json_agg(json_build_object('id', f.id, 'path', f.arquivo_path) ORDER BY f.criado_em)
     FROM locacao_fotos f WHERE f.locacao_item_id = li.id AND f.tipo = 'recebimento') AS fotos_recebimento,
  (SELECT json_agg(json_build_object('id', f.id, 'path', f.arquivo_path) ORDER BY f.criado_em)
     FROM locacao_fotos f WHERE f.locacao_item_id = li.id AND f.tipo = 'devolucao') AS fotos_devolucao,
  (SELECT json_build_object('id', pg.id, 'status', pg.status, 'metodo', pg.metodo, 'valor', pg.valor, 'qrCodeTexto', pg.qr_code_texto)
     FROM pagamentos pg WHERE pg.locacao_item_id = li.id ORDER BY pg.created_at DESC LIMIT 1) AS dano_pagamento,
  (SELECT json_build_object('id', en.id, 'status', en.status, 'responsavel', en.responsavel, 'expiraEm', en.expira_em,
            'veiculoMinimo', en.veiculo_minimo, 'valorLiquido', en.valor_liquido, 'entregadorNome', et.nome,
            'entregadorTelefone', et.telefone, 'entregadorVeiculo', et.veiculo, 'entregadorPlaca', et.placa)
     FROM entregas en LEFT JOIN entregadores et ON et.id = en.entregador_id WHERE en.pedido_id = li.pedido_id) AS entrega
`;

// Valor do aluguel deste item e a parte do fornecedor (sem frete, que é
// repassado à parte) — o mesmo cálculo do repasse na devolução. Cupom com
// "repassar ao fornecedor": ele recebe a parte dele menos o desconto do item;
// sem repasse, a PLOC absorve e ele recebe integral.
function valoresDoItem(valorDiaria, dias, quantidade, comissaoPercentual, descontoItem = 0, repassaDesconto = false) {
  const aluguel = Math.round(Number(valorDiaria) * dias * quantidade * 100) / 100;
  const comissao = Math.round(aluguel * (Number(comissaoPercentual) / 100) * 100) / 100;
  const descontoFornecedor = repassaDesconto ? Number(descontoItem) || 0 : 0;
  const aReceber = Math.max(0, Math.round((aluguel - comissao - descontoFornecedor) * 100) / 100);
  return { aluguel, comissao, descontoFornecedor, aReceber };
}

function rowToItem(r) {
  const valores = valoresDoItem(
    r.valor_diaria_aplicada,
    r.dias,
    r.quantidade,
    r.comissao_percentual_aplicada,
    r.desconto_valor,
    r.cupom_repassa_fornecedor
  );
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
    comissaoPercentual: Number(r.comissao_percentual_aplicada),
    valorAluguel: valores.aluguel,
    valorComissao: valores.comissao,
    valorDescontoCupom: valores.descontoFornecedor,
    valorAReceber: valores.aReceber,
    entrega: r.entrega
      ? { ...r.entrega, expiraEm: Number(r.entrega.expiraEm), valorLiquido: Number(r.entrega.valorLiquido) }
      : null,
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
  await expirarOfertas().catch(() => {});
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

// Cliente confirma que recebeu a entrega: libera o frete pra quem entregou.
router.post("/pedidos/:pedidoId/confirmar-recebimento", requireCliente, async (req, res) => {
  try {
    res.json(await confirmarRecebimento(req.params.pedidoId, req.user.id));
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || "Não foi possível confirmar." });
  }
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

  // Avaria: PIX pode ir pelo Asaas (QR Code no PLOC); cartão fica no formulário do Mercado Pago.
  const provedor = await pagamento.escolherProvedor({
    metodo: formaPagamento === "pix" ? "pix" : "cartao",
    valorCentavos: Math.round(Number(item.dano_valor) * 100),
    cpfValido: cpfCnpjValido(item.cliente_cpf),
    permiteLinkCartao: false,
  });
  const dadosCobranca = {
    pedidoId: item.pedido_id,
    valorCentavos: Math.round(Number(item.dano_valor) * 100),
    descricao: `Cobrança de avaria — locação #${item.id}`,
    referenciaExterna: `dano-${item.id}`,
    clienteNomeCompleto: item.cliente_nome_completo,
    clienteCpf: item.cliente_cpf,
  };
  let cobranca;
  try {
    cobranca =
      formaPagamento === "pix"
        ? await pagamento.criarCobrancaPix(dadosCobranca, provedor)
        : await pagamento.criarCobrancaCartao({ ...dadosCobranca, dadosCartao, parcelas: 1 }, provedor);
  } catch (err) {
    return res.status(err.status || 502).json({ error: err.message || "Não foi possível gerar a cobrança." });
  }

  const now = Date.now();
  const { rows: pagamentoRows } = await pool.query(
    `INSERT INTO pagamentos (pedido_id, locacao_item_id, provider, metodo, provider_payment_id, status, valor, qr_code_texto, payload_bruto, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10) RETURNING id`,
    [
      item.pedido_id,
      item.id,
      provedor,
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
    `SELECT pg.id, pg.locacao_item_id, pg.status, pg.provider_payment_id, pg.provider, li.dano_status
     FROM pagamentos pg
     JOIN locacao_itens li ON li.id = pg.locacao_item_id
     JOIN pedidos pe ON pe.id = li.pedido_id
     WHERE pg.id = $1 AND pe.cliente_id = $2`,
    [req.params.id, req.user.id]
  );
  if (!rows.length) return res.status(404).json({ error: "Pagamento não encontrado." });
  const registro = rows[0];

  let danoStatus = registro.dano_status;
  if (registro.status === "pendente" && registro.provider !== "simulado") {
    try {
      const consulta = await pagamento.consultarStatus(registro.provider_payment_id, registro.provider);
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
  await expirarOfertas().catch(() => {});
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
    `SELECT li.id, li.dias, en.id AS entrega_id, en.status AS entrega_status, en.responsavel
     FROM locacao_itens li LEFT JOIN entregas en ON en.pedido_id = li.pedido_id
     WHERE li.id = $1 AND li.vendedor_id = $2 AND li.status = 'pago'`,
    [req.params.id, req.user.id]
  );
  if (!rows.length) return res.status(404).json({ error: "Locação não encontrada ou não está paga." });
  const r = rows[0];
  if (r.entrega_id) {
    // Entrega pelo app: o entregador marca a entrega; o fornecedor só quando ficou com ela.
    if (r.entrega_status === "ofertada") {
      return res.status(409).json({ error: "Aguardando um entregador aceitar a entrega (até 5 minutos)." });
    }
    if (r.responsavel !== "fornecedor") {
      return res.status(409).json({ error: "Esta entrega está com o entregador — ele confirma quando entregar." });
    }
    await marcarEntregue(r.entrega_id);
    return res.json({ id: Number(req.params.id), status: "em_locacao" });
  }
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
    `SELECT li.id, li.pedido_id, li.valor_diaria_aplicada, li.dias, li.quantidade, li.desconto_valor,
            pe.comissao_percentual_aplicada, pe.cupom_repassa_fornecedor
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

  // Repasse é só sobre o aluguel DESTE item (um pedido pode ter vários, cada um devolvido na sua vez) —
  // o frete é repassado à parte, manualmente, pelo admin a quem entregou.
  const { aReceber } = valoresDoItem(
    item.valor_diaria_aplicada,
    item.dias,
    item.quantidade,
    item.comissao_percentual_aplicada,
    item.desconto_valor,
    item.cupom_repassa_fornecedor
  );

  await pool.query(
    `INSERT INTO repasses (vendedor_id, pedido_id, valor, status, created_at) VALUES ($1,$2,$3,'pendente',$4)`,
    [req.user.id, item.pedido_id, aReceber, now]
  );

  // Busca agendada: o fornecedor busca o produto e recebe o frete da volta (menos a % da PLOC), uma vez por pedido.
  const { rows: volta } = await pool.query(
    `SELECT pe.valor_frete_volta, c.frete_comissao_percentual FROM pedidos pe, configuracoes c
     WHERE pe.id = $1 AND c.id = 1 AND pe.tipo_entrega_volta = 'busca_agendada' AND pe.valor_frete_volta > 0
       AND NOT EXISTS (SELECT 1 FROM repasses r WHERE r.pedido_id = pe.id AND r.tipo = 'frete_volta')`,
    [item.pedido_id]
  );
  if (volta.length) {
    const valor = Math.round(Number(volta[0].valor_frete_volta) * (1 - Number(volta[0].frete_comissao_percentual) / 100) * 100) / 100;
    await pool.query(
      `INSERT INTO repasses (vendedor_id, pedido_id, valor, status, tipo, created_at) VALUES ($1,$2,$3,'pendente','frete_volta',$4)`,
      [req.user.id, item.pedido_id, valor, now]
    );
  }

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
// Repasse aos fornecedores: PIX da conta do PLOC (Asaas ou Transfeera,
// PAYOUT_PROVIDER) pra chave PIX cadastrada pelo fornecedor. Depois de
// criada, a transferência fica "processando" até o serviço confirmar
// (-> "liberado") ou devolver/cancelar (-> "falhou", com o motivo, pra
// corrigir a chave e tentar de novo). A confirmação chega pelo aviso
// automático (webhook) e, de reserva, por reconsulta periódica e ao abrir a
// lista de repasses no admin.
async function atualizarRepasse(r) {
  if (!r.provider_transfer_id) return null;
  const t = await repasse.consultarTransferencia(r.provider_transfer_id);
  if (t.status === "liberado") {
    await pool.query(
      `UPDATE repasses SET status = 'liberado', liberado_em = $2, erro = NULL, taxa_valor = COALESCE($3, taxa_valor)
       WHERE id = $1 AND status = 'processando'`,
      [r.id, Date.now(), t.taxa ?? null]
    );
  } else if (t.status === "falhou") {
    await pool.query(
      `UPDATE repasses SET status = 'falhou', erro = COALESCE(erro, $2) WHERE id = $1 AND status = 'processando'`,
      [r.id, `${repasse.nome()}: ${t.motivo || "transferência não concluída"}`]
    );
  }
  return t;
}

async function atualizarRepassesProcessando(limite = 30) {
  if (!repasse.automatico()) return;
  const { rows } = await pool.query(
    `SELECT id, provider_transfer_id FROM repasses WHERE status = 'processando' AND provider_transfer_id IS NOT NULL
     ORDER BY created_at LIMIT $1`,
    [limite]
  );
  for (const r of rows) {
    try {
      await atualizarRepasse(r);
    } catch (err) {
      console.error(`Falha ao consultar repasse ${r.id} no ${repasse.nome()}:`, err.message);
    }
  }
}

// Reserva pro caso de o aviso não chegar: reconsulta a cada 10 minutos.
export function iniciarAcompanhamentoDeRepasses() {
  if (!repasse.automatico()) return;
  setInterval(() => atualizarRepassesProcessando().catch(() => {}), 10 * 60 * 1000);
}

async function atualizarPorIdDaTransferencia(transferId) {
  if (!transferId) return;
  const { rows } = await pool.query(
    `SELECT id, provider_transfer_id FROM repasses WHERE provider_transfer_id = $1 AND status = 'processando'`,
    [String(transferId)]
  );
  if (rows[0]) await atualizarRepasse(rows[0]);
}

// Aviso da Transfeera (object_type "Transfer"). Não confia no conteúdo: usa
// só o id e reconsulta o status na API.
router.post("/webhook/transfeera", async (req, res) => {
  if (!assinaturaWebhookValida(req.rawBody, req.get("Transfeera-Signature"))) {
    console.warn("Webhook da Transfeera com assinatura inválida — ignorado.");
    return res.status(401).end();
  }
  res.status(200).end(); // responde logo (a Transfeera só tenta de novo 2 vezes)
  try {
    await atualizarPorIdDaTransferencia(req.body?.object === "Transfer" ? req.body?.data?.id : null);
  } catch (err) {
    console.error("Falha ao processar webhook da Transfeera:", err.message);
  }
});

// Aviso de status do Asaas (eventos TRANSFER_*). Mesmo esquema: reconsulta.
router.post("/webhook/asaas", async (req, res) => {
  if (!asaas.avisoAutenticado(req.get("asaas-access-token"))) {
    console.warn("Aviso do Asaas sem o token certo — ignorado.");
    return res.status(401).end();
  }
  res.status(200).end();
  try {
    if (req.body?.payment?.id) await reconsultarPagamento(req.body.payment.id, "asaas"); // PAYMENT_*
    else await atualizarPorIdDaTransferencia(req.body?.transfer?.id); // TRANSFER_*
  } catch (err) {
    console.error("Falha ao processar aviso do Asaas:", err.message);
  }
});

// Validação de saque do Asaas ("Mecanismo de validação de saque via
// webhook"): ANTES de executar qualquer saque feito pela API, o Asaas
// pergunta aqui se pode aprovar. Só aprova o que o PLOC pediu: um repasse
// que está sendo enviado, com o mesmo valor, e — quando o Asaas informa o
// titular da chave — com o CPF/CNPJ do fornecedor. Qualquer outra coisa é
// recusada (e o dinheiro não sai).
// Repasse da transferência perguntada: pela referência do PLOC
// (externalReference) ou, se ela não vier, pelo id da transferência já gravado.
async function repasseDaValidacao(t) {
  const porReferencia = asaas.repasseDaReferencia(t?.externalReference);
  if (porReferencia) return porReferencia;
  if (!t?.id) return null;
  const { rows } = await pool.query(`SELECT id FROM repasses WHERE provider_transfer_id = $1`, [String(t.id)]);
  return rows[0]?.id || null;
}

router.post("/webhook/asaas/validacao-saque", async (req, res) => {
  if (!asaas.avisoAutenticado(req.get("asaas-access-token"))) {
    console.warn("Validação de saque do Asaas sem o token certo — recusada.");
    // Deixa a causa visível no admin (texto fixo: o pedido não é confiável).
    const repasseId = await repasseDaValidacao(req.body?.transfer).catch(() => null);
    if (repasseId) {
      await pool
        .query(`UPDATE repasses SET erro = $2 WHERE id = $1 AND status = 'processando'`, [
          repasseId,
          "Recusado: o token da validação de saque cadastrado no Asaas é diferente do ASAAS_WEBHOOK_TOKEN da Railway.",
        ])
        .catch(() => {});
    }
    return res.status(401).json({ status: "REFUSED", refuseReason: "Token inválido." });
  }
  const recusar = async (motivo, repasseId) => {
    console.warn(`Saque recusado na validação (repasse ${repasseId ?? "?"}): ${motivo}`);
    if (repasseId) {
      await pool
        .query(`UPDATE repasses SET erro = $2 WHERE id = $1`, [repasseId, `Recusado na conferência do PLOC: ${motivo}`])
        .catch(() => {});
    }
    return res.json({ status: "REFUSED", refuseReason: motivo });
  };

  try {
    const t = req.body?.transfer;
    if (req.body?.type !== "TRANSFER" || !t) return recusar("operação que não é repasse do PLOC");
    const repasseId = await repasseDaValidacao(t);
    if (!repasseId) return recusar("transferência não foi pedida pelo PLOC");

    const { rows } = await pool.query(
      `SELECT r.id, r.valor, r.status, r.provider_transfer_id, r.titular_autorizado, COALESCE(v.cpf_cnpj, e.cpf) AS cpf_cnpj
       FROM repasses r LEFT JOIN vendedores v ON v.id = r.vendedor_id LEFT JOIN entregadores e ON e.id = r.entregador_id WHERE r.id = $1`,
      [repasseId]
    );
    const r = rows[0];
    if (!r) return recusar("repasse não encontrado", repasseId);
    if (r.status !== "processando") return recusar(`repasse está "${r.status}", não aguardando envio`, repasseId);
    if (r.provider_transfer_id && t.id && String(r.provider_transfer_id) !== String(t.id)) {
      return recusar("transferência diferente da registrada pro repasse", repasseId);
    }
    if (Math.abs(Number(t.value) - Number(r.valor)) > 0.005) {
      return recusar(`valor ${t.value} diferente do repasse (${r.valor})`, repasseId);
    }
    if (asaas.documentoConfere(t.bankAccount?.cpfCnpj, r.cpf_cnpj) === false) {
      // O admin pode ter autorizado este titular (sócio do CNPJ, conferido na Receita) — vale só pra ele.
      const doc = String(t.bankAccount?.cpfCnpj || "").replace(/[^0-9*]/g, "");
      if (!r.titular_autorizado || r.titular_autorizado !== doc) {
        await pool
          .query(`UPDATE repasses SET titular_chave_nome = $2, titular_chave_documento = $3 WHERE id = $1`, [
            repasseId,
            t.bankAccount?.ownerName || null,
            doc || null,
          ])
          .catch(() => {});
        return recusar("a chave PIX é de outro titular (CPF/CNPJ não bate com o do fornecedor)", repasseId);
      }
      console.log(`Repasse ${repasseId}: titular diferente, mas autorizado pelo admin (sócio do CNPJ).`);
    }
    console.log(`Saque aprovado na validação (repasse ${repasseId}).`);
    return res.json({ status: "APPROVED" });
  } catch (err) {
    console.error("Falha na validação de saque do Asaas:", err.message);
    return res.json({ status: "REFUSED", refuseReason: "erro ao conferir no PLOC" });
  }
});

// Cadastra o aviso automático no serviço de repasse, apontando pra este
// servidor. Transfeera: devolve a assinatura secreta (só agora) pra ir em
// TRANSFEERA_WEBHOOK_SECRET. Asaas: usa o ASAAS_WEBHOOK_TOKEN já cadastrado.
router.post("/admin/repasses/webhook/registrar", requireAdmin, async (req, res) => {
  try {
    const base = `https://${req.get("host")}/api/locacoes`;
    if (repasse.PROVIDER === "transfeera") {
      const { id, signatureSecret } = await registrarWebhookTransfeera(`${base}/webhook/transfeera`);
      return res.json({ id, url: `${base}/webhook/transfeera`, signatureSecret });
    }
    if (repasse.PROVIDER === "asaas") {
      const { id, url } = await asaas.registrarWebhook(`${base}/webhook/asaas`);
      return res.json({ id, url, validacaoSaqueUrl: `${base}/webhook/asaas/validacao-saque` });
    }
    res.status(400).json({ error: "Repasse automático não está ligado (PAYOUT_PROVIDER=asaas ou transfeera)." });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || "Não foi possível cadastrar o aviso." });
  }
});

router.get("/admin/repasses", requireAdmin, async (req, res) => {
  await atualizarRepassesProcessando(10).catch(() => {});
  const { rows } = await pool.query(
    `SELECT r.id, r.vendedor_id, r.entregador_id, r.tipo,
            COALESCE(v.nome_fantasia, e.nome) AS vendedor_nome,
            COALESCE(v.chave_pix, e.chave_pix) AS chave_pix, COALESCE(v.chave_pix_tipo, e.chave_pix_tipo) AS chave_pix_tipo,
            r.pedido_id, r.valor, r.status, r.liberado_em, r.created_at, r.erro,
            r.titular_chave_nome, r.titular_chave_documento, r.titular_autorizado,
            COALESCE(v.cpf_cnpj, e.cpf) AS vendedor_cpf_cnpj
     FROM repasses r LEFT JOIN vendedores v ON v.id = r.vendedor_id LEFT JOIN entregadores e ON e.id = r.entregador_id ORDER BY r.created_at DESC`
  );
  res.json(
    rows.map((r) => ({
      id: r.id,
      vendedorId: r.vendedor_id,
      entregadorId: r.entregador_id,
      tipo: r.tipo,
      vendedorNome: r.vendedor_nome,
      chavePix: r.chave_pix,
      chavePixTipo: r.chave_pix_tipo,
      pedidoId: r.pedido_id,
      valor: Number(r.valor),
      status: r.status,
      liberadoEm: r.liberado_em ? Number(r.liberado_em) : null,
      criadoEm: Number(r.created_at),
      erro: r.erro,
      vendedorCpfCnpj: r.vendedor_cpf_cnpj,
      titularChaveNome: r.titular_chave_nome,
      titularChaveDocumento: r.titular_chave_documento,
      titularAutorizado: !!r.titular_autorizado,
    }))
  );
});

// Chave PIX em nome de outra pessoa: confere na Receita (quadro de sócios)
// se o dono da chave é sócio/titular do CNPJ do fornecedor.
async function conferirTitularDoRepasse(id) {
  const { rows } = await pool.query(
    `SELECT r.titular_chave_nome, r.titular_chave_documento, COALESCE(v.cpf_cnpj, e.cpf) AS cpf_cnpj
     FROM repasses r LEFT JOIN vendedores v ON v.id = r.vendedor_id LEFT JOIN entregadores e ON e.id = r.entregador_id WHERE r.id = $1`,
    [id]
  );
  if (!rows.length) return null;
  const r = rows[0];
  if (!r.titular_chave_documento) {
    return { confere: false, motivo: "ainda não há dados do dono da chave — clique em \"Tentar de novo\" uma vez para o Asaas informar." };
  }
  const resultado = await titularEhSocioDoCnpj({
    cnpj: r.cpf_cnpj,
    titularNome: r.titular_chave_nome,
    titularCpf: r.titular_chave_documento,
  });
  return { ...resultado, titular: { nome: r.titular_chave_nome, documento: r.titular_chave_documento } };
}

router.get("/admin/repasses/:id/conferir-titular", requireAdmin, async (req, res) => {
  try {
    const resultado = await conferirTitularDoRepasse(req.params.id);
    if (!resultado) return res.status(404).json({ error: "Repasse não encontrado." });
    res.json(resultado);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || "Não foi possível consultar a Receita." });
  }
});

// Autoriza este repasse a ir pra chave do sócio — o servidor confere de novo
// na Receita, não confia no que a tela mostrou.
router.post("/admin/repasses/:id/autorizar-titular", requireAdmin, async (req, res) => {
  try {
    const resultado = await conferirTitularDoRepasse(req.params.id);
    if (!resultado) return res.status(404).json({ error: "Repasse não encontrado." });
    if (!resultado.confere) return res.status(400).json({ error: `Não autorizado: ${resultado.motivo}` });
    await pool.query(`UPDATE repasses SET titular_autorizado = titular_chave_documento WHERE id = $1`, [req.params.id]);
    console.log(`Repasse ${req.params.id}: admin autorizou titular ${resultado.titular.nome} (sócio de ${resultado.empresa.razaoSocial}).`);
    res.json({ ok: true });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || "Não foi possível autorizar." });
  }
});

router.get("/admin/repasses/saldo", requireAdmin, async (req, res) => {
  if (!repasse.automatico()) return res.json({ disponivel: false });
  try {
    const { saldoCentavos } = await repasse.consultarSaldo();
    res.json({ disponivel: true, servico: repasse.nome(), saldo: saldoCentavos / 100 });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || "Não foi possível consultar o saldo." });
  }
});

router.post("/admin/repasses/:id/liberar", requireAdmin, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT r.id, r.valor, r.vendedor_id, r.provider_transfer_id, r.status,
            COALESCE(v.chave_pix, e.chave_pix) AS chave_pix, COALESCE(v.chave_pix_tipo, e.chave_pix_tipo) AS chave_pix_tipo,
            COALESCE(v.cpf_cnpj, e.cpf) AS cpf_cnpj
     FROM repasses r LEFT JOIN vendedores v ON v.id = r.vendedor_id LEFT JOIN entregadores e ON e.id = r.entregador_id
     WHERE r.id = $1 AND r.status IN ('pendente','falhou')`,
    [req.params.id]
  );
  if (!rows.length) return res.status(404).json({ error: "Repasse não encontrado ou já liberado." });
  const item = rows[0];

  if (!repasse.automatico()) {
    // Modo manual: o admin já fez o PIX por fora; aqui só registra.
    await pool.query(`UPDATE repasses SET status = 'liberado', liberado_em = $2, erro = NULL WHERE id = $1`, [
      item.id,
      Date.now(),
    ]);
    return res.json({ id: item.id, status: "liberado" });
  }

  // Marca "processando" ANTES de pedir o PIX: a validação de saque do Asaas
  // chega em segundos e só aprova repasse nesse estado. O UPDATE condicional
  // também impede dois cliques de mandarem dois PIX.
  const { rowCount } = await pool.query(
    `UPDATE repasses SET status = 'processando', provider_transfer_id = NULL, chave_pix_snapshot = $2,
            chave_pix_tipo_snapshot = $3, erro = NULL
     WHERE id = $1 AND status IN ('pendente','falhou')`,
    [item.id, item.chave_pix, item.chave_pix_tipo]
  );
  if (!rowCount) return res.status(409).json({ error: "Esse repasse já está sendo enviado." });

  try {
    const { providerTransferId } = await repasse.criarTransferenciaPix({
      valorCentavos: Math.round(Number(item.valor) * 100),
      pixKey: item.chave_pix,
      pixKeyType: item.chave_pix_tipo,
      cpfCnpjTitular: item.cpf_cnpj,
      descricao: `Repasse PLOC #${item.id}`,
      // Referência nova a cada tentativa (a de uma tentativa que falhou já foi usada).
      idempotencyKey: repasse.referenciaDaTentativa(item.id, item.status === "falhou" ? Date.now() : null),
    });
    await pool.query(`UPDATE repasses SET provider_transfer_id = $2 WHERE id = $1`, [item.id, providerTransferId]);
    res.json({ id: item.id, status: "processando" });
  } catch (err) {
    await pool.query(`UPDATE repasses SET status = 'falhou', erro = $2 WHERE id = $1`, [
      item.id,
      err.message || "Falha desconhecida ao transferir.",
    ]);
    res.status(err.status || 500).json({ error: err.message || "Não foi possível transferir o repasse." });
  }
});

export default router;
