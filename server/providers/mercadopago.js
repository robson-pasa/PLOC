import crypto from "crypto";

const API_URL = "https://api.mercadopago.com/v1/payments";

function erro(status, mensagem, detalhe) {
  const e = new Error(mensagem);
  e.status = status;
  if (detalhe) e.detalhe = detalhe;
  return e;
}

function accessToken() {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!token) throw erro(503, "Pagamento não configurado — falta MERCADOPAGO_ACCESS_TOKEN.");
  return token;
}

function primeiroUltimoNome(nomeCompleto) {
  const partes = String(nomeCompleto || "Cliente PLOC").trim().split(/\s+/);
  return { firstName: partes[0], lastName: partes.slice(1).join(" ") || partes[0] };
}

function emailPagador(email, telefone) {
  if (email) return email;
  const digitos = String(telefone || "cliente").replace(/\D/g, "") || "cliente";
  return `cliente-${digitos}@ploc-pagamentos.app`;
}

async function chamarMercadoPago(body) {
  const res = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken()}`,
      "X-Idempotency-Key": crypto.randomUUID(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("Falha ao chamar Mercado Pago:", res.status, JSON.stringify(data));
    throw erro(502, mensagemErroMp(data), data);
  }
  return data;
}

const MOTIVOS_RECUSA = {
  cc_rejected_insufficient_amount: "Cartão recusado por saldo/limite insuficiente.",
  cc_rejected_bad_filled_card_number: "Número do cartão incorreto.",
  cc_rejected_bad_filled_date: "Data de validade incorreta.",
  cc_rejected_bad_filled_security_code: "Código de segurança (CVV) incorreto.",
  cc_rejected_bad_filled_other: "Dados do cartão incorretos.",
  cc_rejected_call_for_authorize: "O banco emissor exige autorização — entre em contato com ele.",
  cc_rejected_card_disabled: "Cartão desabilitado — entre em contato com o banco emissor.",
  cc_rejected_duplicated_payment: "Já existe um pagamento igual recente para esse cartão.",
  cc_rejected_high_risk: "Pagamento recusado por segurança.",
  cc_rejected_max_attempts: "Excedeu o número de tentativas permitidas.",
};

function mensagemErroMp(data) {
  const detalhe = data?.cause?.[0]?.description || data?.message;
  return detalhe ? `Mercado Pago: ${detalhe}` : "A operadora de pagamento não conseguiu processar agora. Tente de novo.";
}

function mapearStatus(statusMp) {
  if (statusMp === "approved") return "aprovado";
  if (statusMp === "rejected" || statusMp === "cancelled") return "recusado";
  // Devolvido (estorno feito por nós ou pelo painel) ou contestado pelo cliente no cartão.
  if (statusMp === "refunded" || statusMp === "charged_back") return "estornado";
  return "pendente"; // pending, in_process, authorized, in_mediation
}

// Confere a assinatura do webhook (header x-signature), quando
// MERCADOPAGO_WEBHOOK_SECRET estiver configurada — é a "assinatura secreta"
// mostrada em Suas integrações > Webhooks no painel do Mercado Pago.
// Formato documentado pelo MP: x-signature = "ts=...,v1=<hmac>", e o hmac
// (SHA-256, em hex) é sobre "id:<data.id>;request-id:<x-request-id>;ts:<ts>;".
// Sem a variável configurada, devolve true (o webhook já é seguro porque
// sempre reconsulta o pagamento no MP antes de mudar o status).
export function webhookAssinadoCorretamente({ assinatura, requestId, dataId }) {
  const segredo = process.env.MERCADOPAGO_WEBHOOK_SECRET;
  if (!segredo) return true;
  const partes = Object.fromEntries(
    String(assinatura || "")
      .split(",")
      .map((p) => p.trim().split("="))
      .filter((p) => p.length === 2)
  );
  if (!partes.ts || !partes.v1) return false;
  let manifesto = "";
  if (dataId) manifesto += `id:${String(dataId).toLowerCase()};`;
  if (requestId) manifesto += `request-id:${requestId};`;
  manifesto += `ts:${partes.ts};`;
  const esperado = crypto.createHmac("sha256", segredo).update(manifesto).digest("hex");
  const a = Buffer.from(esperado);
  const b = Buffer.from(String(partes.v1));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function criarCobrancaPix({ pedidoId, valorCentavos, descricao, clienteEmail, clienteNomeCompleto, clienteCpf }) {
  const { firstName, lastName } = primeiroUltimoNome(clienteNomeCompleto);
  const cpf = String(clienteCpf || "").replace(/\D/g, "");
  const data = await chamarMercadoPago({
    transaction_amount: Math.round(valorCentavos) / 100,
    description: descricao,
    payment_method_id: "pix",
    notification_url: process.env.MERCADOPAGO_WEBHOOK_URL || undefined,
    payer: {
      email: emailPagador(clienteEmail, clienteCpf),
      first_name: firstName,
      last_name: lastName,
      identification: cpf ? { type: "CPF", number: cpf } : undefined,
    },
  });

  const dadosPix = data.point_of_interaction?.transaction_data || {};
  return {
    providerPaymentId: String(data.id),
    qrCodeBase64: dadosPix.qr_code_base64 ? `data:image/png;base64,${dadosPix.qr_code_base64}` : null,
    qrCodeTexto: dadosPix.qr_code || null,
    expiraEm: data.date_of_expiration ? new Date(data.date_of_expiration).getTime() : Date.now() + 30 * 60 * 1000,
    status: mapearStatus(data.status),
    descricao,
  };
}

export async function criarCobrancaCartao({ pedidoId, valorCentavos, dadosCartao, descricao }) {
  if (!dadosCartao?.token) {
    throw erro(400, "Token do cartão não recebido — pague de novo pelo formulário de cartão.");
  }
  const cpf = String(dadosCartao.payerDocNumber || "").replace(/\D/g, "");
  const data = await chamarMercadoPago({
    transaction_amount: Math.round(valorCentavos) / 100,
    token: dadosCartao.token,
    description: descricao || `Pedido #${pedidoId}`,
    installments: Number(dadosCartao.installments) || 1,
    payment_method_id: dadosCartao.paymentMethodId,
    issuer_id: dadosCartao.issuerId || undefined,
    notification_url: process.env.MERCADOPAGO_WEBHOOK_URL || undefined,
    payer: {
      email: emailPagador(dadosCartao.payerEmail, null),
      identification: cpf ? { type: dadosCartao.payerDocType || "CPF", number: cpf } : undefined,
    },
  });

  const status = mapearStatus(data.status);
  if (status === "recusado") {
    throw erro(402, MOTIVOS_RECUSA[data.status_detail] || mensagemErroMp(data) || "Pagamento recusado pela operadora do cartão.");
  }

  return {
    providerPaymentId: String(data.id),
    status,
    ultimosDigitos: data.card?.last_four_digits || null,
  };
}

export async function consultarStatus(providerPaymentId) {
  const res = await fetch(`${API_URL}/${providerPaymentId}`, {
    headers: { Authorization: `Bearer ${accessToken()}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw erro(502, mensagemErroMp(data), data);
  return { status: mapearStatus(data.status), providerPaymentId: String(data.id) };
}

// Valor que de fato entra (depois da taxa) e quando fica disponível.
export async function detalhesFinanceiros(providerPaymentId) {
  const res = await fetch(`${API_URL}/${providerPaymentId}`, {
    headers: { Authorization: `Bearer ${accessToken()}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw erro(502, mensagemErroMp(data), data);
  const liquido = data.transaction_details?.net_received_amount;
  return {
    valorLiquido: liquido != null ? Number(liquido) : null,
    liberacaoEm: data.money_release_date ? new Date(data.money_release_date).getTime() : null,
  };
}

export async function estornar(providerPaymentId) {
  const res = await fetch(`${API_URL}/${providerPaymentId}/refunds`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken()}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw erro(502, mensagemErroMp(data), data);
  return { status: "estornado", providerPaymentId };
}
