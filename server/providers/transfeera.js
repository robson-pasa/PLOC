import crypto from "crypto";

const SANDBOX = process.env.TRANSFEERA_SANDBOX === "true";
const LOGIN_URL = SANDBOX ? "https://login-api-sandbox.transfeera.com" : "https://login-api.transfeera.com";
const API_URL = SANDBOX ? "https://api-sandbox.transfeera.com" : "https://api.transfeera.com";
const USER_AGENT = "PLOC (contato via app)";

let tokenCache = null; // { accessToken, expiraEm }

function erro(status, mensagem, detalhe) {
  const e = new Error(mensagem);
  e.status = status;
  if (detalhe) e.detalhe = detalhe;
  return e;
}

async function autenticarTransfeera() {
  if (tokenCache && tokenCache.expiraEm > Date.now() + 30_000) return tokenCache.accessToken;

  const clientId = process.env.TRANSFEERA_CLIENT_ID;
  const clientSecret = process.env.TRANSFEERA_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw erro(503, "Repasse automático não configurado — falta TRANSFEERA_CLIENT_ID/TRANSFEERA_CLIENT_SECRET.");
  }

  const res = await fetch(`${LOGIN_URL}/authorization`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": USER_AGENT },
    body: JSON.stringify({ grant_type: "client_credentials", client_id: clientId, client_secret: clientSecret }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("Falha ao autenticar na Transfeera:", res.status, JSON.stringify(data));
    throw erro(502, "Não foi possível autenticar com a Transfeera agora.", data);
  }

  tokenCache = { accessToken: data.access_token, expiraEm: Date.now() + (data.expires_in || 1800) * 1000 };
  return tokenCache.accessToken;
}

async function chamarTransfeera(path, options = {}) {
  const token = await autenticarTransfeera();
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "User-Agent": USER_AGENT,
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`Falha na Transfeera (${path}):`, res.status, JSON.stringify(data));
    throw erro(502, mensagemErroTransfeera(data), data);
  }
  return data;
}

function mensagemErroTransfeera(data) {
  const detalhe = data?.message || data?.error_description || data?.errors?.[0]?.message;
  return detalhe ? `Transfeera: ${detalhe}` : "A Transfeera não conseguiu processar a transferência agora.";
}

export async function criarTransferenciaPix({ valorCentavos, pixKey, pixKeyType, cpfCnpjTitular, descricao, idempotencyKey }) {
  if (!pixKey || !pixKeyType) {
    throw erro(400, "Fornecedor não tem chave PIX (ou tipo da chave) cadastrada.");
  }

  // Cria o lote, adiciona a transferência, e fecha o lote pra processar.
  const lote = await chamarTransfeera("/batch", { method: "POST", body: JSON.stringify({}) });
  const transferencia = await chamarTransfeera(`/batch/${lote.id}/transfer`, {
    method: "POST",
    body: JSON.stringify({
      value: Math.round(valorCentavos) / 100,
      pix_key_type: pixKeyType,
      pix_key: pixKey,
      pix_description: (descricao || "Repasse PLOC").slice(0, 140),
      idempotency_key: idempotencyKey || crypto.randomUUID(),
      pix_key_validation: cpfCnpjTitular ? { cpf_cnpj: cpfCnpjTitular.replace(/\D/g, "") } : undefined,
    }),
  });
  await chamarTransfeera(`/batch/${lote.id}/send`, { method: "POST" });

  return { providerTransferId: String(transferencia.id), status: "processando" };
}

export async function consultarSaldoTransfeera() {
  const data = await chamarTransfeera("/statement/balance");
  return { saldoCentavos: Math.round((data.balance ?? data.available_balance ?? 0) * 100) };
}
