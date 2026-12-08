const TOKEN_KEY = "ploc_token";
const CART_KEY = "ploc_carrinho";
const LOCALIZACAO_KEY = "ploc_localizacao";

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

// ---------- Horário de funcionamento do fornecedor (dias/horas de despacho) ----------

export const DIAS_SEMANA = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
];

export function horarioFuncionamentoPadrao() {
  return Array.from({ length: 7 }, () => ({ ativo: false, inicio: "08:00", fim: "18:00" }));
}

function paraMinutos(hhmm) {
  const [h, m] = (hhmm || "0:0").split(":").map(Number);
  return h * 60 + m;
}

// A partir do horário de funcionamento do fornecedor, acha o próximo dia em que ele despacha
// (hoje, se ainda estiver dentro do expediente; senão o próximo dia ativo dentro de 7 dias).
export function calcularPrevisaoDespacho(horarioFuncionamento, agora = new Date()) {
  if (!Array.isArray(horarioFuncionamento) || horarioFuncionamento.length !== 7) return null;
  if (!horarioFuncionamento.some((d) => d?.ativo)) return null;

  const minutosAgora = agora.getHours() * 60 + agora.getMinutes();

  for (let i = 0; i < 7; i++) {
    const diaIndice = (agora.getDay() + i) % 7;
    const dia = horarioFuncionamento[diaIndice];
    if (!dia?.ativo) continue;
    if (i === 0 && minutosAgora >= paraMinutos(dia.fim)) continue; // já fechou hoje

    const data = new Date(agora);
    data.setDate(data.getDate() + i);
    return {
      diaIndice,
      diaSemana: DIAS_SEMANA[diaIndice],
      hoje: i === 0,
      amanha: i === 1,
      inicio: dia.inicio,
      fim: dia.fim,
      data,
    };
  }
  return null;
}

export function formatarPrevisaoDespacho(horarioFuncionamento, agora = new Date()) {
  const previsao = calcularPrevisaoDespacho(horarioFuncionamento, agora);
  if (!previsao) return null;
  const dataFmt = previsao.data.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const quando = previsao.hoje ? "hoje" : previsao.amanha ? "amanhã" : previsao.diaSemana.toLowerCase();
  return `Despacho ${quando} (${dataFmt}), das ${previsao.inicio} às ${previsao.fim}`;
}

// Espelha server/contrato.js's montarContratoPlataforma — só pra pré-visualização antes do cadastro.
// O servidor sempre monta a versão oficial de novo na hora de gravar.
export function montarContratoPlataformaPreview({ nomeFantasia, cpfCnpj, telefone, email, comissaoPercentual, plataforma }) {
  const razaoSocial = plataforma?.razaoSocial || "PLOC — Plataforma de Locações [razão social a definir]";
  const cnpj = plataforma?.cnpj || "[CNPJ a definir]";
  const endereco = plataforma?.endereco || "[endereço a definir]";

  return `CONTRATO DE INTERMEDIAÇÃO E AUTORIZAÇÃO DE COMISSÃO

PLATAFORMA: ${razaoSocial}
CNPJ: ${cnpj}
Endereço: ${endereco}

FORNECEDOR: ${nomeFantasia || "(preencha seus dados acima)"}
CPF/CNPJ: ${cpfCnpj || "—"}
Telefone: ${telefone || "—"}
Email: ${email || "—"}

TERMOS E CONDIÇÕES:
1. A PLOC atua exclusivamente como plataforma de intermediação entre o FORNECEDOR e os clientes, aproximando as partes e processando pagamentos em nome do FORNECEDOR.
2. O FORNECEDOR autoriza a PLOC a reter, sobre o valor de cada locação realizada através da plataforma, uma comissão de ${Number(comissaoPercentual || 0).toFixed(2)}% (podendo ser atualizada pela PLOC, aplicando-se a partir de então apenas às novas locações).
3. O FORNECEDOR é o único responsável pelo produto anunciado e locado, incluindo seu estado de conservação, funcionamento, adequação ao uso, conformidade com normas legais aplicáveis, e por quaisquer danos, acidentes ou prejuízos causados a terceiros pelo uso do produto.
4. A PLOC não é proprietária, locadora, fabricante nem detentora do produto locado, e não possui qualquer responsabilidade sobre o produto, seu estado ou os termos do contrato de locação firmado entre o FORNECEDOR e o cliente.
5. Eventuais disputas sobre avarias, danos ou cobranças relacionadas ao produto são de responsabilidade do FORNECEDOR perante o cliente, cabendo à PLOC apenas viabilizar a comunicação e o processamento do pagamento entre as partes.
6. Este contrato é aceito eletronicamente no momento do cadastro do FORNECEDOR na plataforma.`;
}

// ---------- Localização do cliente (client-side, pra filtrar a vitrine por raio de entrega) ----------

export function getLocalizacao() {
  try {
    return JSON.parse(localStorage.getItem(LOCALIZACAO_KEY)) || null;
  } catch {
    return null;
  }
}

export function setLocalizacao(localizacao) {
  if (localizacao) localStorage.setItem(LOCALIZACAO_KEY, JSON.stringify(localizacao));
  else localStorage.removeItem(LOCALIZACAO_KEY);
  return localizacao;
}

// Espelha regraDoProvedor (server/providers/pagamento.js): por onde vai a
// cobrança — decide se o checkout mostra o formulário de cartão do Mercado
// Pago ou o botão que leva à página do Asaas. O servidor decide de novo.
export function provedorDoPagamento(config, metodo, valor) {
  if (!config || config.paymentProvider === "simulado") return "simulado";
  const { cortes, disponiveis } = config.recebimento || {};
  if (!disponiveis?.asaas) return "mercadopago";
  const corte = metodo === "pix" ? cortes.pix : cortes.cartao;
  if (Number(valor) >= Number(corte) || !disponiveis.mercadopago) return "asaas";
  return "mercadopago";
}

// ---------- Pagamento pendente (PIX gerado, esperando o cliente pagar) ----------
// Fica salvo no aparelho: se a página recarregar (o celular faz isso ao trocar
// pro app do banco) ou o cliente voltar, o app reabre o mesmo QR Code em vez
// de cair no checkout e gerar outro pedido.

const PAGAMENTO_PENDENTE_KEY = "ploc_pagamento_pendente";

export function getPagamentoPendente() {
  try {
    const p = JSON.parse(localStorage.getItem(PAGAMENTO_PENDENTE_KEY));
    if (!p) return null;
    if (p.expiraEm && p.expiraEm < Date.now()) {
      localStorage.removeItem(PAGAMENTO_PENDENTE_KEY);
      return null;
    }
    return p;
  } catch {
    return null;
  }
}

export function setPagamentoPendente(resultado) {
  try {
    if (resultado) {
      const expiraEm = resultado.expiraEm || Date.now() + 30 * 60 * 1000;
      localStorage.setItem(PAGAMENTO_PENDENTE_KEY, JSON.stringify({ ...resultado, expiraEm }));
    } else {
      localStorage.removeItem(PAGAMENTO_PENDENTE_KEY);
    }
  } catch {
    /* sem armazenamento (aba anônima etc.) — só não sobrevive a um recarregamento */
  }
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
