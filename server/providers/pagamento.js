import crypto from "crypto";
import QRCode from "qrcode";
import * as mercadopago from "./mercadopago.js";

// Interface trocável: quando PAYMENT_PROVIDER=mercadopago existir de verdade,
// basta criar um mercadopago.js com a mesma assinatura e trocar aqui.
const PROVIDER = process.env.PAYMENT_PROVIDER || "simulado";

async function criarCobrancaPixSimulada({ pedidoId, valorCentavos, descricao }) {
  const providerPaymentId = `sim_${crypto.randomUUID()}`;
  const qrCodeTexto = `00020126PLOC-SIMULADO-PEDIDO-${pedidoId}-VALOR-${valorCentavos}-${providerPaymentId}5204000053039865802BR5913PLOC SIMULADO6009SAOPAULO`;
  const qrCodeBase64 = await QRCode.toDataURL(qrCodeTexto, { margin: 1, width: 280 });
  return {
    providerPaymentId,
    qrCodeBase64,
    qrCodeTexto,
    expiraEm: Date.now() + 30 * 60 * 1000,
    status: "pendente",
    descricao,
  };
}

async function criarCobrancaCartaoSimulada({ dadosCartao }) {
  const numero = String(dadosCartao?.numero || "").replace(/\D/g, "");
  return {
    providerPaymentId: `sim_${crypto.randomUUID()}`,
    status: "aprovado",
    ultimosDigitos: numero.slice(-4) || "0000",
  };
}

export async function criarCobrancaPix(params) {
  if (PROVIDER === "simulado") return criarCobrancaPixSimulada(params);
  if (PROVIDER === "mercadopago") return mercadopago.criarCobrancaPix(params);
  throw new Error(`Provider de pagamento "${PROVIDER}" ainda não implementado.`);
}

export async function criarCobrancaCartao(params) {
  if (PROVIDER === "simulado") return criarCobrancaCartaoSimulada(params);
  if (PROVIDER === "mercadopago") return mercadopago.criarCobrancaCartao(params);
  throw new Error(`Provider de pagamento "${PROVIDER}" ainda não implementado.`);
}

export async function consultarStatus(providerPaymentId) {
  if (PROVIDER === "simulado") return { status: "pendente", providerPaymentId };
  if (PROVIDER === "mercadopago") return mercadopago.consultarStatus(providerPaymentId);
  throw new Error(`Provider de pagamento "${PROVIDER}" ainda não implementado.`);
}

export async function estornar(providerPaymentId) {
  if (PROVIDER === "simulado") return { status: "estornado", providerPaymentId };
  if (PROVIDER === "mercadopago") return mercadopago.estornar(providerPaymentId);
  throw new Error(`Provider de pagamento "${PROVIDER}" ainda não implementado.`);
}

export function nomeProvider() {
  return PROVIDER;
}
