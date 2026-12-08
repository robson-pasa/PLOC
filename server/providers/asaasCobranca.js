// Recebimento de pagamentos pelo Asaas (o repasse aos fornecedores fica em
// asaas.js). Docs: docs.asaas.com (consultado em 2026-12).
// - Toda cobrança precisa de um cliente Asaas (POST /customers, com CPF/CNPJ).
// - PIX: POST /payments (billingType PIX) + GET /payments/{id}/pixQrCode
//   (QR Code em base64 + copia-e-cola), mostrado dentro do PLOC.
// - Cartão: POST /payments (billingType CREDIT_CARD) e o cliente paga na
//   página do Asaas (invoiceUrl) — o número do cartão nunca passa pelo PLOC.
// - Status: PENDING/OVERDUE (aguardando), RECEIVED/CONFIRMED (pago),
//   REFUNDED/REFUND_*/CHARGEBACK_* (estornado).
import { chamarAsaas } from "./asaas.js";

function digitos(s) {
  return String(s || "").replace(/\D/g, "");
}

function hojeEmSaoPaulo() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()); // AAAA-MM-DD
}

// Cliente do Asaas pelo CPF/CNPJ (reaproveita se já existir).
async function clienteAsaas({ nome, cpfCnpj, email, telefone }) {
  const doc = digitos(cpfCnpj);
  const busca = await chamarAsaas(`/customers?cpfCnpj=${doc}&limit=1`);
  if (busca?.data?.[0]?.id) return busca.data[0].id;
  let fone = digitos(telefone);
  if (fone.length >= 12 && fone.startsWith("55")) fone = fone.slice(2);
  const criado = await chamarAsaas("/customers", {
    method: "POST",
    body: {
      name: String(nome || "Cliente PLOC").slice(0, 100),
      cpfCnpj: doc,
      email: email || undefined,
      mobilePhone: fone || undefined,
      notificationDisabled: true, // quem avisa o cliente é o PLOC
    },
  });
  return criado.id;
}

async function criarCobranca(billingType, { pedidoId, valorCentavos, descricao, referenciaExterna, clienteNomeCompleto, clienteCpf, clienteEmail, clienteTelefone }) {
  const customer = await clienteAsaas({ nome: clienteNomeCompleto, cpfCnpj: clienteCpf, email: clienteEmail, telefone: clienteTelefone });
  return chamarAsaas("/payments", {
    method: "POST",
    body: {
      customer,
      billingType,
      value: Math.round(valorCentavos) / 100,
      dueDate: hojeEmSaoPaulo(),
      description: (descricao || `Pedido #${pedidoId}`).slice(0, 500),
      externalReference: `ploc-${referenciaExterna || pedidoId}`,
    },
  });
}

export async function criarCobrancaPix(params) {
  const cobranca = await criarCobranca("PIX", params);
  const qr = await chamarAsaas(`/payments/${cobranca.id}/pixQrCode`);
  return {
    providerPaymentId: String(cobranca.id),
    qrCodeBase64: qr.encodedImage ? `data:image/png;base64,${qr.encodedImage}` : null,
    qrCodeTexto: qr.payload || null,
    expiraEm: qr.expirationDate ? new Date(qr.expirationDate.replace(" ", "T") + "-03:00").getTime() : Date.now() + 30 * 60 * 1000,
    status: "pendente",
    descricao: params.descricao,
  };
}

// Cartão: devolve o link da página de pagamento do Asaas.
export async function criarCobrancaCartao(params) {
  const cobranca = await criarCobranca("CREDIT_CARD", params);
  return { providerPaymentId: String(cobranca.id), status: "pendente", linkPagamento: cobranca.invoiceUrl };
}

export function mapearStatus(statusAsaas) {
  const s = String(statusAsaas || "").toUpperCase();
  if (s === "RECEIVED" || s === "CONFIRMED" || s === "RECEIVED_IN_CASH") return "aprovado";
  if (s.startsWith("REFUND") || s.startsWith("CHARGEBACK") || s === "REFUNDED") return "estornado";
  return "pendente"; // PENDING, OVERDUE, AWAITING_RISK_ANALYSIS...
}

export async function consultarStatus(providerPaymentId) {
  const data = await chamarAsaas(`/payments/${encodeURIComponent(providerPaymentId)}`);
  if (data.deleted) return { status: "recusado", providerPaymentId };
  return { status: mapearStatus(data.status), providerPaymentId: String(data.id) };
}

// Valor que de fato entra (netValue) e a data de crédito na conta (cartão: D+32).
export async function detalhesFinanceiros(providerPaymentId) {
  const data = await chamarAsaas(`/payments/${encodeURIComponent(providerPaymentId)}`);
  const dataCredito = data.creditDate || data.estimatedCreditDate;
  return {
    valorLiquido: data.netValue != null ? Number(data.netValue) : null,
    liberacaoEm: dataCredito ? new Date(`${dataCredito}T12:00:00-03:00`).getTime() : null,
  };
}

export async function estornar(providerPaymentId) {
  await chamarAsaas(`/payments/${encodeURIComponent(providerPaymentId)}/refund`, { method: "POST", body: {} });
  return { status: "estornado", providerPaymentId };
}
