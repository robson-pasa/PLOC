import { Router } from "express";
import { pool } from "../db.js";
import { requireCliente, usuarioOpcional } from "../auth.js";
import { calcularFrete, geocodificarEndereco, distanciaExcedeRaio } from "../frete.js";
import { montarContratoDoItem, SQL_PRODUTO_CONTRATO } from "../contrato.js";
import * as pagamento from "../providers/pagamento.js";
import {
  aplicarStatusPagamento,
  buscarPagamentoPorProviderPaymentId,
  reconsultarPagamento,
  atualizarDetalhesFinanceiros,
} from "../pagamentoStatus.js";
import { cpfCnpjValido } from "./vendedores.js";
import { avisoAutenticado } from "../providers/asaas.js";
import { criarOfertaDeEntrega } from "../entregas.js";
import { webhookAssinadoCorretamente } from "../providers/mercadopago.js";
import {
  buscarCupomValido,
  calcularDesconto,
  distribuirDesconto,
  descricaoDoCupom,
  bloqueadoPorTentativas,
  registrarTentativaErrada,
  liberarCupomDePedidosAnteriores,
} from "../cupons.js";

const RESERVA_TTL_MS = 15 * 60 * 1000;

const router = Router();

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

router.post("/", requireCliente, async (req, res) => {
  const {
    itens, // [{ produtoId, quantidade }]
    dias,
    tipoEntregaIda,
    tipoEntregaVolta,
    enderecoEntrega,
    enderecoLat,
    enderecoLng,
    clienteNomeCompleto,
    clienteCpf,
    clienteEmail,
    clienteRg,
    clienteEndereco,
    contratoAceito, // { [produtoId]: true }
    formaPagamento,
    dadosCartao,
    cupomCodigo,
  } = req.body || {};

  if (!Array.isArray(itens) || !itens.length || !dias) {
    return res.status(400).json({ error: "Informe os itens do carrinho e os dias de locação." });
  }
  if (!["retirada", "entrega"].includes(tipoEntregaIda) || !["cliente_devolve", "busca_agendada"].includes(tipoEntregaVolta)) {
    return res.status(400).json({ error: "Escolha as opções de retirada/entrega e devolução." });
  }
  if (!clienteNomeCompleto || !clienteCpf) {
    return res.status(400).json({ error: "Preencha nome completo e CPF/CNPJ para o contrato." });
  }
  if (!cpfCnpjValido(clienteCpf)) {
    return res.status(400).json({ error: "CPF/CNPJ inválido — confira os números." });
  }
  if (!clienteEndereco || !String(clienteEndereco).trim()) {
    return res.status(400).json({ error: "Preencha seu endereço para o contrato." });
  }
  if (!itens.every((i) => contratoAceito?.[i.produtoId])) {
    return res.status(400).json({ error: "É preciso aceitar o contrato de cada produto do carrinho." });
  }
  if (!["pix", "cartao"].includes(formaPagamento)) {
    return res.status(400).json({ error: "Escolha a forma de pagamento." });
  }
  if (cupomCodigo && bloqueadoPorTentativas(req.ip)) {
    return res.status(429).json({ error: "Muitas tentativas de cupom. Tente de novo mais tarde." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const produtoIds = itens.map((i) => i.produtoId);

    // Expira reservas antigas destes produtos antes de contar o disponível.
    await client.query(
      `UPDATE pedidos SET status = 'cancelado_expirado', updated_at = $1
       WHERE status = 'aguardando_pagamento' AND reservado_expira_em < $1
         AND id IN (SELECT pedido_id FROM locacao_itens WHERE produto_id = ANY($2::int[]))`,
      [Date.now(), produtoIds]
    );
    await client.query(
      `UPDATE locacao_itens SET status = 'cancelado_expirado', updated_at = $1
       WHERE produto_id = ANY($2::int[]) AND status = 'aguardando_pagamento'
         AND pedido_id IN (SELECT id FROM pedidos WHERE status = 'cancelado_expirado')`,
      [Date.now(), produtoIds]
    );

    const { rows: produtoRows } = await client.query(
      `SELECT p.*, v.status AS vendedor_status, v.endereco_lat AS vendedor_lat, v.endereco_lng AS vendedor_lng,
              v.raio_entrega_km AS vendedor_raio_entrega_km,
              v.nome_fantasia AS vendedor_nome_fantasia, v.cpf_cnpj AS vendedor_cpf_cnpj, v.telefone AS vendedor_telefone,
              v.email AS vendedor_email, v.endereco_retirada AS vendedor_endereco
       FROM produtos p JOIN vendedores v ON v.id = p.vendedor_id
       WHERE p.id = ANY($1::int[]) AND p.status = 'publicado' FOR UPDATE OF p`,
      [produtoIds]
    );
    if (produtoRows.length !== produtoIds.length || produtoRows.some((p) => p.vendedor_status !== "aprovado")) {
      throw httpError(404, "Um ou mais produtos do carrinho não estão mais disponíveis.");
    }
    const vendedorIds = new Set(produtoRows.map((p) => p.vendedor_id));
    if (vendedorIds.size > 1) {
      throw httpError(400, "O carrinho só pode ter produtos do mesmo vendedor.");
    }
    const produtosPorId = new Map(produtoRows.map((p) => [p.id, p]));

    if (tipoEntregaIda === "entrega" && produtoRows.some((p) => !p.aceita_entrega)) {
      throw httpError(400, "Este vendedor não faz entrega para algum item do carrinho.");
    }

    for (const item of itens) {
      const produto = produtosPorId.get(item.produtoId);
      const { rows: reservaRows } = await client.query(
        `SELECT COALESCE(SUM(li.quantidade),0) AS reservado
         FROM locacao_itens li JOIN pedidos pe ON pe.id = li.pedido_id
         WHERE li.produto_id = $1
           AND li.status NOT IN ('cancelado','cancelado_expirado','devolvido')
           AND (pe.status = 'pago' OR (pe.status = 'aguardando_pagamento' AND pe.reservado_expira_em > $2))`,
        [item.produtoId, Date.now()]
      );
      const disponivel = produto.quantidade_total - Number(reservaRows[0].reservado);
      if (disponivel < item.quantidade) {
        throw httpError(400, `"${produto.titulo}": só há ${Math.max(disponivel, 0)} unidade(s) disponível(is) agora.`);
      }
    }

    const precisaEndereco = tipoEntregaIda === "entrega" || tipoEntregaVolta === "busca_agendada";
    let destino = null;
    if (precisaEndereco) {
      if (enderecoLat != null && enderecoLng != null) {
        destino = { lat: Number(enderecoLat), lng: Number(enderecoLng) };
      } else {
        if (!enderecoEntrega) throw httpError(400, "Informe o endereço de entrega.");
        destino = await geocodificarEndereco(enderecoEntrega);
        if (!destino) throw httpError(400, "Não foi possível localizar esse endereço.");
      }

      for (const produto of produtoRows) {
        const raioMaximoKm = produto.raio_entrega_km_override ?? produto.vendedor_raio_entrega_km;
        const distancia = distanciaExcedeRaio({
          origemLat: produto.endereco_lat ?? produto.vendedor_lat,
          origemLng: produto.endereco_lng ?? produto.vendedor_lng,
          destinoLat: destino.lat,
          destinoLng: destino.lng,
          raioMaximoKm,
        });
        if (distancia) {
          throw httpError(
            400,
            `"${produto.titulo}" não entrega nesse endereço (raio máximo: ${raioMaximoKm} km, distância: ${distancia} km).`
          );
        }
      }
    }

    const { rows: configRows } = await client.query(`SELECT * FROM configuracoes WHERE id = 1`);
    const config = configRows[0];
    const primeiroProduto = produtoRows[0];
    const origemLat = primeiroProduto.endereco_lat ?? primeiroProduto.vendedor_lat;
    const origemLng = primeiroProduto.endereco_lng ?? primeiroProduto.vendedor_lng;

    const pesoTotal = itens.reduce((soma, i) => soma + Number(produtosPorId.get(i.produtoId).peso_kg) * i.quantidade, 0);
    const volumeTotal = itens.reduce((soma, i) => soma + Number(produtosPorId.get(i.produtoId).volume_m3) * i.quantidade, 0);
    const baseFrete = { pesoKg: pesoTotal, volumeM3: volumeTotal, quantidade: 1, config };

    const FRETE_ZERO = { distanciaKm: 0, valorBase: 0, valorDistancia: 0, valorPeso: 0, valorVolume: 0, valor: 0 };
    const freteIda =
      tipoEntregaIda === "entrega"
        ? calcularFrete({ origemLat, origemLng, destinoLat: destino.lat, destinoLng: destino.lng, ...baseFrete })
        : FRETE_ZERO;
    const freteVolta =
      tipoEntregaVolta === "busca_agendada"
        ? calcularFrete({ origemLat, origemLng, destinoLat: destino?.lat, destinoLng: destino?.lng, ...baseFrete })
        : FRETE_ZERO;

    const valorProdutos = itens.reduce(
      (soma, i) => soma + Number(produtosPorId.get(i.produtoId).valor_diaria) * dias * i.quantidade,
      0
    );
    const valorFreteIda = freteIda.valor;
    const valorFreteVolta = freteVolta.valor;

    // Cupom: conferido de novo aqui, com a linha travada (dois pedidos ao mesmo tempo não usam o mesmo cupom único).
    let cupom = null;
    let desconto = 0;
    if (cupomCodigo) {
      try {
        cupom = await buscarCupomValido(client, cupomCodigo, { lock: true, clienteId: req.user.id });
      } catch (e) {
        if (e.status === 404) registrarTentativaErrada(req.ip);
        throw httpError(e.status || 400, e.message);
      }
      await liberarCupomDePedidosAnteriores(client, cupom, req.user.id);
      desconto = calcularDesconto(cupom, valorProdutos, valorFreteIda + valorFreteVolta);
    }
    const descontosItens = distribuirDesconto(
      desconto,
      itens.map((i) => Number(produtosPorId.get(i.produtoId).valor_diaria) * dias * i.quantidade)
    );

    const valorTotal = Math.round((valorProdutos - desconto + valorFreteIda + valorFreteVolta) * 100) / 100;
    const now = Date.now();

    const { rows: pedidoRows } = await client.query(
      `INSERT INTO pedidos (
         cliente_id, vendedor_id, status, forma_pagamento, valor_produtos, valor_frete_ida, valor_frete_volta,
         valor_total, comissao_percentual_aplicada, tipo_entrega_ida, tipo_entrega_volta,
         endereco_entrega, endereco_entrega_lat, endereco_entrega_lng, cliente_nome_completo, cliente_cpf,
         reservado_expira_em, created_at, updated_at, cliente_endereco, cliente_rg, cliente_email,
         cupom_id, desconto_valor, cupom_repassa_fornecedor
       ) VALUES ($1,$2,'aguardando_pagamento',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$17,$18,$19,$20,$21,$22,$23)
       RETURNING id`,
      [
        req.user.id,
        primeiroProduto.vendedor_id,
        formaPagamento,
        valorProdutos,
        valorFreteIda,
        valorFreteVolta,
        valorTotal,
        config.comissao_percentual,
        tipoEntregaIda,
        tipoEntregaVolta,
        enderecoEntrega || null,
        destino?.lat ?? null,
        destino?.lng ?? null,
        clienteNomeCompleto,
        clienteCpf,
        now + RESERVA_TTL_MS,
        now,
        clienteEndereco.trim(),
        clienteRg || null,
        clienteEmail || null,
        cupom?.id ?? null,
        desconto,
        !!cupom?.repassar_fornecedor,
      ]
    );
    const pedidoId = pedidoRows[0].id;

    const { rows: clienteRows } = await client.query(`SELECT telefone FROM clientes WHERE id = $1`, [req.user.id]);
    const cliente = {
      nome: clienteNomeCompleto,
      documento: clienteCpf,
      rg: clienteRg || null,
      endereco: clienteEndereco.trim(),
      telefone: clienteRows[0]?.telefone,
      email: clienteEmail || null,
    };

    for (const [indice, item] of itens.entries()) {
      const produto = produtosPorId.get(item.produtoId);
      const descontoItem = descontosItens[indice];
      const contratoCompleto = montarContratoDoItem({
        produto,
        descontoItem,
        quantidade: item.quantidade,
        dias,
        cliente,
        tipoEntregaIda,
        tipoEntregaVolta,
        enderecoEntrega: enderecoEntrega || null,
        numero: `${pedidoId}-${item.produtoId}`,
        aceitoEm: now,
      });
      await client.query(
        `INSERT INTO locacao_itens (
           pedido_id, produto_id, vendedor_id, quantidade, valor_diaria_aplicada, dias,
           contrato_texto_snapshot, contrato_aceito_em, status, created_at, updated_at, desconto_valor
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'aguardando_pagamento',$9,$9,$10)`,
        [pedidoId, item.produtoId, produto.vendedor_id, item.quantidade, produto.valor_diaria, dias, contratoCompleto, now, now, descontoItem]
      );
    }

    // Provedor mais barato pra este pagamento (cortes no admin); o front mostra o formulário pela mesma regra.
    const provedor = await pagamento.escolherProvedor({
      metodo: formaPagamento === "pix" ? "pix" : "cartao",
      valorCentavos: Math.round(valorTotal * 100),
    });
    if (formaPagamento === "cartao" && provedor === "mercadopago" && !dadosCartao?.token) {
      throw httpError(409, "A forma de pagamento com cartão mudou — atualize a página e tente de novo.");
    }
    const dadosCobranca = {
      pedidoId,
      valorCentavos: Math.round(valorTotal * 100),
      descricao: `Locação #${pedidoId}`,
      referenciaExterna: String(pedidoId),
      clienteEmail,
      clienteNomeCompleto,
      clienteCpf,
      clienteTelefone: cliente.telefone,
    };
    const cobranca =
      formaPagamento === "pix"
        ? await pagamento.criarCobrancaPix(dadosCobranca, provedor)
        : await pagamento.criarCobrancaCartao({ ...dadosCobranca, dadosCartao, parcelas: 1 }, provedor);

    const { rows: pagamentoRows } = await client.query(
      `INSERT INTO pagamentos (pedido_id, provider, metodo, provider_payment_id, status, valor, qr_code_texto, payload_bruto, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9) RETURNING id`,
      [
        pedidoId,
        provedor,
        formaPagamento,
        cobranca.providerPaymentId,
        cobranca.status,
        valorTotal,
        cobranca.qrCodeTexto || null,
        JSON.stringify(cobranca),
        now,
      ]
    );

    if (cobranca.status === "aprovado") {
      await client.query(`UPDATE pedidos SET status = 'pago', updated_at = $2 WHERE id = $1`, [pedidoId, Date.now()]);
      await client.query(`UPDATE locacao_itens SET status = 'pago', updated_at = $2 WHERE pedido_id = $1`, [
        pedidoId,
        Date.now(),
      ]);
    }

    await client.query("COMMIT");
    if (cobranca.status === "aprovado") {
      // Cartão aprovado na hora: registra a aprovação e busca o valor líquido.
      await pool.query(`UPDATE pagamentos SET aprovado_em = $2 WHERE id = $1`, [pagamentoRows[0].id, Date.now()]);
      atualizarDetalhesFinanceiros(pagamentoRows[0].id).catch(() => {});
      criarOfertaDeEntrega(pedidoId).catch((err) => console.error(`Falha ao ofertar a entrega do pedido ${pedidoId}:`, err.message));
    }

    res.status(201).json({
      pedidoId,
      pagamentoId: pagamentoRows[0].id,
      valorTotal,
      desconto,
      valorFreteIda,
      valorFreteVolta,
      freteIdaComposicao: freteIda,
      freteVoltaComposicao: freteVolta,
      status: cobranca.status,
      qrCodeBase64: cobranca.qrCodeBase64 || null,
      qrCodeTexto: cobranca.qrCodeTexto || null,
      linkPagamento: cobranca.linkPagamento || null,
      provedor,
      expiraEm: cobranca.expiraEm || null,
    });
  } catch (err) {
    await client.query("ROLLBACK");
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: err.message || "Não foi possível concluir o checkout." });
  } finally {
    client.release();
  }
});

// "Tem um cupom de desconto?" — confere o código e mostra o desconto. O
// pedido confere de novo ao pagar (o cupom pode ter sido usado/revogado).
router.post("/cupom", async (req, res) => {
  if (bloqueadoPorTentativas(req.ip)) {
    return res.status(429).json({ error: "Muitas tentativas de cupom. Tente de novo mais tarde." });
  }
  const { codigo, itens, dias, valorFrete } = req.body || {};
  try {
    const usuario = usuarioOpcional(req);
    const cupom = await buscarCupomValido(pool, codigo, { clienteId: usuario?.role === "cliente" ? usuario.id : null });
    const diasNum = Math.max(1, Number(dias) || 1);
    const ids = (Array.isArray(itens) ? itens : []).map((i) => Number(i.produtoId));
    const { rows } = await pool.query(`SELECT id, valor_diaria FROM produtos WHERE id = ANY($1::int[]) AND status = 'publicado'`, [ids]);
    const preco = new Map(rows.map((p) => [p.id, Number(p.valor_diaria)]));
    const valorProdutos = (itens || []).reduce(
      (s, i) => s + (preco.get(Number(i.produtoId)) || 0) * diasNum * Math.max(1, Number(i.quantidade) || 1),
      0
    );
    res.json({
      codigo: cupom.codigo,
      resumo: descricaoDoCupom(cupom),
      desconto: calcularDesconto(cupom, valorProdutos, Number(valorFrete) || 0),
    });
  } catch (e) {
    if (e.status === 404) registrarTentativaErrada(req.ip);
    res.status(e.status || 500).json({ error: e.message || "Não foi possível conferir o cupom." });
  }
});

// Dados do cliente logado pra já preencher o checkout (editáveis): os do
// último pedido, ou os do cadastro feito na confirmação do celular.
router.get("/meus-dados", requireCliente, async (req, res) => {
  const { rows: cliente } = await pool.query(`SELECT nome, cpf, email, telefone FROM clientes WHERE id = $1`, [req.user.id]);
  const { rows: ultimo } = await pool.query(
    `SELECT cliente_nome_completo, cliente_cpf, cliente_email, cliente_rg, cliente_endereco
     FROM pedidos WHERE cliente_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [req.user.id]
  );
  const c = cliente[0] || {};
  const p = ultimo[0] || {};
  res.json({
    nomeCompleto: p.cliente_nome_completo || c.nome || "",
    cpf: p.cliente_cpf || c.cpf || "",
    email: p.cliente_email || c.email || "",
    rg: p.cliente_rg || "",
    endereco: p.cliente_endereco || "",
    telefone: c.telefone || "",
  });
});

// Prévia do contrato de cada item, com os dados que o cliente já digitou no
// checkout — o texto oficial é montado de novo no POST / com os mesmos dados.
router.post("/contrato-preview", async (req, res) => {
  const {
    itens,
    dias,
    tipoEntregaIda,
    tipoEntregaVolta,
    enderecoEntrega,
    clienteNomeCompleto,
    clienteCpf,
    clienteRg,
    clienteEndereco,
    clienteEmail,
    cupomCodigo,
  } = req.body || {};
  if (!Array.isArray(itens) || !itens.length || itens.length > 20) return res.status(400).json({ error: "Informe os itens." });
  const diasNum = Math.max(1, Math.min(365, Number(dias) || 1));

  const { rows } = await pool.query(
    `SELECT ${SQL_PRODUTO_CONTRATO}
     FROM produtos p JOIN vendedores v ON v.id = p.vendedor_id
     WHERE p.id = ANY($1::int[]) AND p.status = 'publicado'`,
    [itens.map((i) => Number(i.produtoId))]
  );
  const porId = new Map(rows.map((p) => [p.id, p]));

  let telefone = null;
  const usuario = usuarioOpcional(req);
  if (usuario?.role === "cliente") {
    const { rows: c } = await pool.query(`SELECT telefone FROM clientes WHERE id = $1`, [usuario.id]);
    telefone = c[0]?.telefone || null;
  }

  // Desconto do cupom (se válido) distribuído entre os itens, como no pedido.
  const itensValidos = itens.filter((i) => porId.get(Number(i.produtoId)));
  const alugueis = itensValidos.map(
    (i) => Number(porId.get(Number(i.produtoId)).valor_diaria) * diasNum * Math.max(1, Number(i.quantidade) || 1)
  );
  let descontos = alugueis.map(() => 0);
  if (cupomCodigo) {
    try {
      const cupom = await buscarCupomValido(pool, cupomCodigo);
      descontos = distribuirDesconto(calcularDesconto(cupom, alugueis.reduce((s, v) => s + v, 0)), alugueis);
    } catch {
      /* cupom inválido não impede a prévia */
    }
  }

  const contratos = {};
  for (const [indice, item] of itensValidos.entries()) {
    const produto = porId.get(Number(item.produtoId));
    contratos[item.produtoId] = montarContratoDoItem({
      produto,
      descontoItem: descontos[indice],
      quantidade: Math.max(1, Number(item.quantidade) || 1),
      dias: diasNum,
      cliente: {
        nome: clienteNomeCompleto,
        documento: clienteCpf,
        rg: clienteRg,
        endereco: clienteEndereco,
        telefone,
        email: clienteEmail,
      },
      tipoEntregaIda,
      tipoEntregaVolta,
      enderecoEntrega: enderecoEntrega || null,
    });
  }
  res.json({ contratos });
});

router.post("/pagamentos/:id/simular-aprovacao", requireCliente, async (req, res) => {
  if (pagamento.nomeProvider() !== "simulado") {
    return res.status(400).json({ error: "Disponível apenas em modo de pagamento simulado." });
  }
  const { rows } = await pool.query(
    `SELECT pg.id, pg.pedido_id FROM pagamentos pg
     JOIN pedidos pe ON pe.id = pg.pedido_id
     WHERE pg.id = $1 AND pe.cliente_id = $2`,
    [req.params.id, req.user.id]
  );
  if (!rows.length) return res.status(404).json({ error: "Pagamento não encontrado." });

  await aplicarStatusPagamento(req.params.id, "aprovado");
  res.json({ pedidoId: rows[0].pedido_id, status: "pago" });
});

// Rota que o front consulta enquanto espera o Pix cair / cartão ser confirmado — reconsulta
// a operadora na hora se ainda estiver pendente, sem depender só do webhook chegar a tempo.
router.get("/pagamentos/:id/status", requireCliente, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT pg.id, pg.pedido_id, pg.status, pg.provider_payment_id, pg.provider FROM pagamentos pg
     JOIN pedidos pe ON pe.id = pg.pedido_id
     WHERE pg.id = $1 AND pe.cliente_id = $2`,
    [req.params.id, req.user.id]
  );
  if (!rows.length) return res.status(404).json({ error: "Pagamento não encontrado." });
  const registro = rows[0];

  let statusAtual = registro.status;
  if (statusAtual === "pendente" && registro.provider !== "simulado") {
    try {
      const consulta = await pagamento.consultarStatus(registro.provider_payment_id, registro.provider);
      if (consulta.status !== statusAtual) {
        await aplicarStatusPagamento(registro.id, consulta.status);
        statusAtual = consulta.status;
      }
    } catch (err) {
      console.error("Falha ao reconsultar pagamento:", err.message);
    }
  }

  res.json({ pedidoId: registro.pedido_id, status: statusAtual === "aprovado" ? "pago" : statusAtual });
});

// Notificação assíncrona do Mercado Pago — configurada como notification_url na criação da cobrança.
router.post("/webhook/mercadopago", async (req, res) => {
  try {
    const paymentId = req.body?.data?.id || req.query?.["data.id"];
    if (!paymentId) return res.status(200).end();
    const assinaturaOk = webhookAssinadoCorretamente({
      assinatura: req.get("x-signature"),
      requestId: req.get("x-request-id"),
      dataId: req.query?.["data.id"] || paymentId,
    });
    if (!assinaturaOk) {
      console.warn("Webhook do Mercado Pago com assinatura inválida — ignorado (pagamento", paymentId + ").");
      return res.status(401).end();
    }

    const registro = await buscarPagamentoPorProviderPaymentId(paymentId);
    if (registro) {
      const consulta = await pagamento.consultarStatus(paymentId, "mercadopago");
      await aplicarStatusPagamento(registro.id, consulta.status);
    }
  } catch (err) {
    console.error("Falha ao processar webhook do Mercado Pago:", err.message);
  }
  res.status(200).end();
});

// Aviso de pagamento do Asaas (eventos PAYMENT_*), com o token ASAAS_WEBHOOK_TOKEN.
// O aviso das transferências (/api/locacoes/webhook/asaas) também aceita estes eventos.
router.post("/webhook/asaas", async (req, res) => {
  if (!avisoAutenticado(req.get("asaas-access-token"))) return res.status(401).end();
  res.status(200).end();
  const id = req.body?.payment?.id;
  if (id) reconsultarPagamento(id, "asaas").catch((err) => console.error("Falha no aviso de pagamento do Asaas:", err.message));
});

export default router;
