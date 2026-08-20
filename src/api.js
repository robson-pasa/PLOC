const TOKEN_KEY = "ploc_token";
const CART_KEY = "ploc_carrinho";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function decodeToken(token) {
  try {
    const payload = token.split(".")[1];
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export async function apiJson(url, options = {}) {
  const isFormData = options.body instanceof FormData;
  const headers = { ...(options.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (!isFormData && options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch("/api" + url, { ...options, headers });
  if (!res.ok) {
    let msg = "Erro na requisição";
    try {
      const data = await res.json();
      msg = data.error || msg;
    } catch {
      /* resposta sem corpo JSON */
    }
    throw new Error(msg);
  }
  if (res.status === 204) return null;
  return res.json();
}

export function postJson(url, body, options = {}) {
  return apiJson(url, { ...options, method: "POST", body: JSON.stringify(body) });
}

export function patchJson(url, body, options = {}) {
  return apiJson(url, { ...options, method: "PATCH", body: JSON.stringify(body) });
}

export function formatMoney(valor) {
  return Number(valor || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

// Espelha server/contrato.js — só pra pré-visualização antes do checkout.
// O servidor sempre monta a versão oficial de novo na hora de gravar.
export function montarContratoPreview({ vendedorNome, vendedorCpfCnpj, vendedorTelefone, produtoTitulo, contratoTexto, clienteNomeCompleto, clienteCpf, dias, valorDiaria }) {
  const cabecalho = `CONTRATO DE LOCAÇÃO

LOCADOR (Fornecedor): ${vendedorNome || "—"}
CPF/CNPJ: ${vendedorCpfCnpj || "—"}
Telefone: ${vendedorTelefone || "—"}

LOCATÁRIO (Cliente): ${clienteNomeCompleto || "(preencha seu nome acima)"}
CPF: ${clienteCpf || "(preencha seu CPF acima)"}

PRODUTO: ${produtoTitulo}
PERÍODO: ${dias} dia${dias > 1 ? "s" : ""}
VALOR DA DIÁRIA APLICADA: ${formatMoney(valorDiaria)}

TERMOS E CONDIÇÕES:`;
  const corpo = (contratoTexto || "").trim();
  return corpo ? `${cabecalho}\n${corpo}` : cabecalho;
}

// ---------- Carrinho (client-side, um vendedor por vez) ----------

export function getCarrinho() {
  try {
    return JSON.parse(localStorage.getItem(CART_KEY)) || null;
  } catch {
    return null;
  }
}

function saveCarrinho(carrinho) {
  localStorage.setItem(CART_KEY, JSON.stringify(carrinho));
  return carrinho;
}

export function limparCarrinho() {
  localStorage.removeItem(CART_KEY);
}

export function adicionarAoCarrinho(item) {
  const atual = getCarrinho();
  if (atual && atual.vendedorId !== item.vendedorId) {
    throw new Error("VENDEDOR_DIFERENTE");
  }
  const itens = atual ? [...atual.itens] : [];
  const existente = itens.find((i) => i.produtoId === item.produtoId);
  if (existente) {
    existente.quantidade += item.quantidade;
  } else {
    itens.push(item);
  }
  return saveCarrinho({ vendedorId: item.vendedorId, vendedorNome: item.vendedorNome, itens });
}

export function removerDoCarrinho(produtoId) {
  const atual = getCarrinho();
  if (!atual) return null;
  const itens = atual.itens.filter((i) => i.produtoId !== produtoId);
  if (!itens.length) {
    limparCarrinho();
    return null;
  }
  return saveCarrinho({ ...atual, itens });
}

export function atualizarQuantidadeCarrinho(produtoId, quantidade) {
  const atual = getCarrinho();
  if (!atual) return null;
  const itens = atual.itens.map((i) => (i.produtoId === produtoId ? { ...i, quantidade } : i));
  return saveCarrinho({ ...atual, itens });
}
