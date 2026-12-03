// Cupons de desconto. O código é gerado aqui (aleatório, sem caracteres
// ambíguos) pra não ser adivinhável; tentativas erradas são limitadas por
// IP. O desconto vale só sobre o aluguel (frete fora) e:
// - "único": um pedido só — reservado enquanto o PIX não vence; pago, acabou;
// - "contínuo": quantos pedidos quiser, até o admin revogar.
// "repassar_fornecedor": o fornecedor arca com o desconto (recebe a parte
// dele menos o cupom); senão a PLOC absorve e o fornecedor recebe integral.
import crypto from "crypto";

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sem 0/O, 1/I
export const VALOR_MINIMO_PEDIDO = 1; // a cobrança (PIX/cartão) precisa de algum valor

function erro(status, mensagem) {
  return Object.assign(new Error(mensagem), { status });
}

// PREFIXO-XXXX-XXXX-XXXX: 12 caracteres aleatórios de 32 = 60 bits.
export function gerarCodigo(prefixo) {
  const p = String(prefixo || "PLOC")
    .normalize("NFD")
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase()
    .slice(0, 12) || "PLOC";
  const bytes = crypto.randomBytes(12);
  const s = Array.from(bytes, (b) => ALFABETO[b % 32]).join("");
  return `${p}-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}

export function normalizarCodigo(codigo) {
  return String(codigo || "").trim().toUpperCase().replace(/\s+/g, "");
}

// ---------- Limite de tentativas erradas (por IP) ----------

const TENTATIVAS_MAX = 15;
const JANELA_MS = 60 * 60 * 1000;
const tentativas = new Map(); // ip -> { n, desde }

export function bloqueadoPorTentativas(ip) {
  const t = tentativas.get(ip);
  if (!t || Date.now() - t.desde > JANELA_MS) return false;
  return t.n >= TENTATIVAS_MAX;
}

export function registrarTentativaErrada(ip) {
  const agora = Date.now();
  const t = tentativas.get(ip);
  if (!t || agora - t.desde > JANELA_MS) tentativas.set(ip, { n: 1, desde: agora });
  else t.n++;
  if (tentativas.size > 5000) {
    for (const [k, v] of tentativas) if (agora - v.desde > JANELA_MS) tentativas.delete(k);
  }
}

// ---------- Validação e cálculo ----------

// Cupom válido pra um novo pedido agora. `db` pode ser o pool ou um client
// de transação; com lock=true trava a linha (evita dois pedidos simultâneos
// usarem o mesmo cupom único).
// O pedido ainda não pago do PRÓPRIO cliente (clienteId) não bloqueia: ele
// pode refazer o checkout ("Alterar o pedido") com o mesmo cupom.
export async function buscarCupomValido(db, codigo, { lock = false, clienteId = null } = {}) {
  const cod = normalizarCodigo(codigo);
  if (!cod) throw erro(400, "Digite o código do cupom.");
  const { rows } = await db.query(`SELECT * FROM cupons WHERE codigo = $1 ${lock ? "FOR UPDATE" : ""}`, [cod]);
  const cupom = rows[0];
  if (!cupom) throw erro(404, "Cupom inválido.");
  if (!cupom.ativo) throw erro(400, "Este cupom não está mais valendo.");
  if (cupom.uso === "unico") {
    const { rows: usos } = await db.query(
      `SELECT status FROM pedidos WHERE cupom_id = $1
         AND (status = 'pago' OR (status = 'aguardando_pagamento' AND reservado_expira_em > $2
                                  AND cliente_id IS DISTINCT FROM $3::int)) LIMIT 1`,
      [cupom.id, Date.now(), clienteId]
    );
    if (usos.length) {
      throw erro(400, usos[0].status === "pago" ? "Este cupom já foi usado." : "Este cupom está em uso em outro pedido aguardando pagamento.");
    }
  }
  return cupom;
}

// Ao refazer o checkout com um cupom de uso único, cancela o pedido anterior
// do mesmo cliente que ainda não foi pago (o cupom vai pro pedido novo).
export async function liberarCupomDePedidosAnteriores(db, cupom, clienteId) {
  if (cupom.uso !== "unico") return;
  const agora = Date.now();
  const { rows } = await db.query(
    `UPDATE pedidos SET status = 'cancelado', updated_at = $3
     WHERE cupom_id = $1 AND cliente_id = $2 AND status = 'aguardando_pagamento' RETURNING id`,
    [cupom.id, clienteId, agora]
  );
  if (rows.length) {
    await db.query(
      `UPDATE locacao_itens SET status = 'cancelado', updated_at = $2
       WHERE pedido_id = ANY($1::int[]) AND status = 'aguardando_pagamento'`,
      [rows.map((r) => r.id), agora]
    );
  }
}

const centavos = (v) => Math.round(Number(v) * 100);

// Desconto (em R$) sobre o aluguel, sem deixar o pedido abaixo do mínimo.
export function calcularDesconto(cupom, valorProdutos, valorFrete = 0) {
  const base = centavos(valorProdutos);
  let desc =
    cupom.tipo === "percentual" ? Math.round((base * Number(cupom.valor)) / 100) : centavos(cupom.valor);
  desc = Math.min(desc, base);
  const maximo = base + centavos(valorFrete) - centavos(VALOR_MINIMO_PEDIDO);
  desc = Math.max(0, Math.min(desc, maximo));
  return desc / 100;
}

// Divide o desconto entre os itens, proporcional ao aluguel de cada um (o
// último fica com o resto dos centavos). -> [desconto por item, na ordem]
export function distribuirDesconto(desconto, valoresItens) {
  const total = valoresItens.reduce((s, v) => s + centavos(v), 0);
  const d = centavos(desconto);
  if (!d || !total) return valoresItens.map(() => 0);
  let usado = 0;
  return valoresItens.map((v, i) => {
    if (i === valoresItens.length - 1) return (d - usado) / 100;
    const parte = Math.floor((d * centavos(v)) / total);
    usado += parte;
    return parte / 100;
  });
}

export function descricaoDoCupom(cupom) {
  const valor =
    cupom.tipo === "percentual"
      ? `${Number(cupom.valor).toLocaleString("pt-BR")}%`
      : `R$ ${Number(cupom.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;
  return `${valor} de desconto no aluguel`;
}
