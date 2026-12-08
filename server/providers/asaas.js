// Repasse aos fornecedores via Asaas: PIX da conta Asaas do PLOC direto pra
// chave PIX cadastrada pelo fornecedor (o fornecedor NÃO precisa ter conta no
// Asaas). Docs: docs.asaas.com (consultado em 2026-12).
//
// - API v3, chave no header "access_token" (+ User-Agent obrigatório).
//   Produção https://api.asaas.com/v3 · sandbox https://api-sandbox.asaas.com/v3
// - Transferência: POST /transfers (operationType PIX, pixAddressKey,
//   pixAddressKeyType CPF|CNPJ|EMAIL|PHONE|EVP). Status: PENDING,
//   BANK_PROCESSING, DONE, CANCELLED, FAILED (motivo em failReason).
// - Por padrão o Asaas segura todo saque feito pela API pra aprovação manual
//   ("evento crítico"). Pra ser automático, o PLOC usa o "Mecanismo de
//   validação de saque via webhook": antes de executar, o Asaas pergunta ao
//   PLOC se pode aprovar, e o PLOC só aprova o que ele mesmo pediu, com o
//   valor certo e pro titular certo (ver validarSaque em routes/locacoes.js).
// - Os avisos (webhook de status e de validação) chegam com o header
//   "asaas-access-token" = ASAAS_WEBHOOK_TOKEN.
import crypto from "crypto";

const SANDBOX = process.env.ASAAS_SANDBOX === "true";
const API_URL = SANDBOX ? "https://api-sandbox.asaas.com/v3" : "https://api.asaas.com/v3";
const USER_AGENT = "PLOC/1.0";

function erro(status, mensagem, detalhe) {
  const e = new Error(mensagem);
  e.status = status;
  if (detalhe) e.detalhe = detalhe;
  return e;
}

function apiKey() {
  const chave = process.env.ASAAS_API_KEY;
  if (!chave) throw erro(503, "Repasse automático não configurado — falta ASAAS_API_KEY.");
  return chave;
}

export async function chamarAsaas(path, { method = "GET", body } = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      "User-Agent": USER_AGENT,
      access_token: apiKey(),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`Falha no Asaas (${method} ${path}):`, res.status, JSON.stringify(data));
    const detalhe = data?.errors?.[0]?.description;
    throw erro(502, detalhe ? `Asaas: ${detalhe}` : "O Asaas não conseguiu processar agora.", data);
  }
  return data;
}

// Tipos de chave do cadastro do PLOC -> tipos do Asaas, e a chave no
// formato do DICT (CPF/CNPJ só dígitos; telefone +55DDDNÚMERO).
const TIPOS = { CPF: "CPF", CNPJ: "CNPJ", EMAIL: "EMAIL", TELEFONE: "PHONE", ALEATORIA: "EVP" };

export function normalizarChavePix(chave, tipoPloc) {
  const tipo = TIPOS[String(tipoPloc || "").toUpperCase()];
  if (!tipo) throw erro(400, `Tipo de chave PIX não suportado: ${tipoPloc}`);
  let valor = String(chave || "").trim();
  if (tipo === "CPF" || tipo === "CNPJ") valor = valor.replace(/\D/g, "");
  if (tipo === "PHONE") {
    const d = valor.replace(/\D/g, "");
    valor = "+" + (d.length <= 11 ? "55" + d : d);
  }
  if (tipo === "EMAIL") valor = valor.toLowerCase();
  if (!valor) throw erro(400, "Fornecedor não tem chave PIX cadastrada.");
  return { tipo, valor };
}

// Referência que vai em externalReference — é por ela que a validação de
// saque reconhece que a transferência foi pedida pelo PLOC.
export function referenciaDoRepasse(repasseId, tentativa) {
  return `ploc-repasse-${repasseId}-${tentativa}`;
}

export function repasseDaReferencia(ref) {
  const m = String(ref || "").match(/^ploc-repasse-(\d+)-/);
  return m ? Number(m[1]) : null;
}

export async function criarTransferenciaPix({ valorCentavos, pixKey, pixKeyType, descricao, idempotencyKey }) {
  if (!pixKey || !pixKeyType) throw erro(400, "Fornecedor não tem chave PIX (ou tipo da chave) cadastrada.");
  const chave = normalizarChavePix(pixKey, pixKeyType);
  const data = await chamarAsaas("/transfers", {
    method: "POST",
    body: {
      value: Math.round(valorCentavos) / 100,
      operationType: "PIX",
      pixAddressKey: chave.valor,
      pixAddressKeyType: chave.tipo,
      description: (descricao || "Repasse PLOC").slice(0, 140),
      externalReference: idempotencyKey,
    },
  });
  return { providerTransferId: String(data.id), status: "processando" };
}

export function statusDoRepasse(statusAsaas) {
  const s = String(statusAsaas || "").toUpperCase();
  if (s === "DONE") return "liberado";
  if (s === "FAILED" || s === "CANCELLED") return "falhou";
  return "processando"; // PENDING, BANK_PROCESSING
}

export async function consultarTransferencia(transferId) {
  const data = await chamarAsaas(`/transfers/${encodeURIComponent(transferId)}`);
  return {
    statusProvider: data.status,
    status: statusDoRepasse(data.status),
    motivo: data.failReason || (data.status === "CANCELLED" ? "transferência cancelada" : null),
    comprovanteUrl: data.transactionReceiptUrl || null,
    taxa: data.transferFee != null ? Number(data.transferFee) : null,
  };
}

export async function consultarSaldo() {
  const data = await chamarAsaas("/finance/balance");
  return { saldoCentavos: Math.round(Number(data.balance ?? 0) * 100) };
}

// Cadastra o webhook de status das transferências apontando pro PLOC, com o
// ASAAS_WEBHOOK_TOKEN como authToken (o Asaas manda de volta no header).
export async function registrarWebhook(url) {
  const token = tokenDosAvisos();
  if (!token) throw erro(400, "Cadastre antes a variável ASAAS_WEBHOOK_TOKEN (32 a 255 caracteres, sem espaços).");
  const data = await chamarAsaas("/webhooks", {
    method: "POST",
    body: {
      name: "PLOC — repasses",
      url,
      email: process.env.ASAAS_WEBHOOK_EMAIL || undefined,
      enabled: true,
      interrupted: false,
      apiVersion: 3,
      authToken: token,
      sendType: "SEQUENTIALLY",
      events: [
        "TRANSFER_DONE",
        "TRANSFER_FAILED",
        "TRANSFER_CANCELLED",
        "TRANSFER_BLOCKED",
        "TRANSFER_IN_BANK_PROCESSING",
        "PAYMENT_RECEIVED",
        "PAYMENT_CONFIRMED",
        "PAYMENT_REFUNDED",
        "PAYMENT_DELETED",
        "PAYMENT_CHARGEBACK_REQUESTED",
      ],
    },
  });
  return { id: data.id, url };
}

function tokenDosAvisos() {
  return (process.env.ASAAS_WEBHOOK_TOKEN || "").trim();
}

// Confere o header "asaas-access-token". Aqui o token é OBRIGATÓRIO: a
// validação de saque aprova dinheiro saindo, não dá pra aceitar sem ele.
export function avisoAutenticado(tokenRecebido) {
  const esperado = tokenDosAvisos();
  if (!esperado || !tokenRecebido) return false;
  const a = Buffer.from(esperado);
  const b = Buffer.from(String(tokenRecebido));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// "***.143.689-**" (mascarado pelo Asaas) bate com "123.143.689-10"? Compara
// dígito a dígito ignorando os "*". Sem dado pra comparar, devolve null.
export function documentoConfere(mascarado, documentoCompleto) {
  const m = String(mascarado || "").replace(/[^0-9*]/g, "");
  const d = String(documentoCompleto || "").replace(/\D/g, "");
  if (!m || !d) return null;
  if (m.length !== d.length) return false;
  for (let i = 0; i < m.length; i++) if (m[i] !== "*" && m[i] !== d[i]) return false;
  return true;
}
