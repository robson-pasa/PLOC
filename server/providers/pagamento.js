import crypto from "crypto";
import QRCode from "qrcode";
import * as mercadopago from "./mercadopago.js";
import * as asaasCobranca from "./asaasCobranca.js";
import { pool } from "../db.js";

// Recebimento dos clientes. PAYMENT_PROVIDER=simulado: tudo simulado (testes).
// Senão o PLOC escolhe, a cada cobrança, o mais barato pelos cortes do admin
// (configuracoes.asaas_pix_a_partir_de / asaas_cartao_a_partir_de): a partir
// do corte vai pelo Asaas (taxa fixa no PIX), abaixo pelo Mercado Pago (%).
// Cada pagamento guarda o provedor usado (pagamentos.provider) — consulta de
// status e estorno vão sempre ao provedor daquele pagamento.
const MODO = process.env.PAYMENT_PROVIDER || "simulado";

export function nomeProvider() {
  return MODO;
}

export function provedoresDisponiveis() {
  return {
    mercadopago: !!process.env.MERCADOPAGO_ACCESS_TOKEN,
    asaas: !!process.env.ASAAS_API_KEY,
  };
}

// Regra pura (o front usa a mesma, pra mostrar o formulário certo de cartão).
export function regraDoProvedor({ metodo, valor, cortes, disponiveis, cpfValido = true, permiteLinkCartao = true }) {
  if (!disponiveis.asaas) return "mercadopago";
  // Asaas exige CPF/CNPJ válido; cartão no Asaas é por link (fora do PLOC).
  const podeAsaas = cpfValido && (metodo === "pix" || permiteLinkCartao);
  const corte = metodo === "pix" ? cortes.pix : cortes.cartao;
  if (podeAsaas && (Number(valor) >= Number(corte) || !disponiveis.mercadopago)) return "asaas";
  return disponiveis.mercadopago ? "mercadopago" : "asaas";
}

export async function cortesAtuais() {
  const { rows } = await pool.query(`SELECT asaas_pix_a_partir_de, asaas_cartao_a_partir_de FROM configuracoes WHERE id = 1`);
  return { pix: Number(rows[0]?.asaas_pix_a_partir_de ?? 160), cartao: Number(rows[0]?.asaas_cartao_a_partir_de ?? 50) };
}

export async function escolherProvedor({ metodo, valorCentavos, cpfValido, permiteLinkCartao }) {
  if (MODO === "simulado") return "simulado";
  return regraDoProvedor({
    metodo,
    valor: valorCentavos / 100,
    cortes: await cortesAtuais(),
    disponiveis: provedoresDisponiveis(),
    cpfValido,
    permiteLinkCartao,
  });
}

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

function modulo(provedor) {
  if (provedor === "mercadopago") return mercadopago;
  if (provedor === "asaas") return asaasCobranca;
  throw new Error(`Provedor de pagamento "${provedor}" desconhecido.`);
}

export async function criarCobrancaPix(params, provedor) {
  if (provedor === "simulado") return criarCobrancaPixSimulada(params);
  return modulo(provedor).criarCobrancaPix(params);
}

export async function criarCobrancaCartao(params, provedor) {
  if (provedor === "simulado") return criarCobrancaCartaoSimulada(params);
  return modulo(provedor).criarCobrancaCartao(params);
}

export async function consultarStatus(providerPaymentId, provedor) {
  if (provedor === "simulado") return { status: "pendente", providerPaymentId };
  return modulo(provedor).consultarStatus(providerPaymentId);
}

export async function detalhesFinanceiros(providerPaymentId, provedor) {
  if (provedor === "simulado") return { valorLiquido: null, liberacaoEm: null };
  return modulo(provedor).detalhesFinanceiros(providerPaymentId);
}

export async function estornar(providerPaymentId, provedor) {
  if (provedor === "simulado") return { status: "estornado", providerPaymentId };
  return modulo(provedor).estornar(providerPaymentId);
}
