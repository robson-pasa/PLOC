// Entrega de ida por entregadores cadastrados.
//
// 1. Pedido com "Receber em casa" é pago -> criarOfertaDeEntrega: soma peso
//    e volume do carrinho, acha o menor veículo que comporta (capacidades no
//    admin) e avisa por SMS os entregadores aprovados e disponíveis com
//    veículo igual ou maior, dentro do raio de atuação deles.
// 2. Por 5 minutos o primeiro que aceitar leva (UPDATE condicional).
// 3. Ninguém aceitou -> a entrega passa ao fornecedor, que é avisado por SMS
//    e providencia o frete por conta própria.
// 4. Quem entregou (entregador ou fornecedor) recebe o frete menos a % da
//    PLOC, num repasse criado quando o cliente confirma que recebeu.
import { pool } from "./db.js";
import { haversineKm } from "./frete.js";
import { enviarSms } from "./providers/sms.js";

export const PRAZO_OFERTA_MS = 5 * 60 * 1000;
const RAIO_PADRAO_KM = 15;

// Do menor pro maior: quem tem veículo maior também pega entrega de menor.
export const VEICULOS = ["bicicleta", "moto", "carro", "pickup", "caminhao"];
export const NOMES_VEICULOS = { bicicleta: "Bicicleta", moto: "Moto", carro: "Carro", pickup: "Picape", caminhao: "Caminhão" };

export const CAPACIDADES_PADRAO = {
  bicicleta: { pesoKg: 8, volumeM3: 0.04 },
  moto: { pesoKg: 20, volumeM3: 0.1 },
  carro: { pesoKg: 150, volumeM3: 0.6 },
  pickup: { pesoKg: 600, volumeM3: 2 },
  caminhao: { pesoKg: 5000, volumeM3: 25 },
};

export function capacidadesDaConfig(config) {
  const salvas = config?.veiculos_capacidade || {};
  const resultado = {};
  for (const v of VEICULOS) {
    const s = salvas[v] || {};
    resultado[v] = {
      pesoKg: Number(s.pesoKg) > 0 ? Number(s.pesoKg) : CAPACIDADES_PADRAO[v].pesoKg,
      volumeM3: Number(s.volumeM3) > 0 ? Number(s.volumeM3) : CAPACIDADES_PADRAO[v].volumeM3,
    };
  }
  return resultado;
}

// Menor veículo que comporta peso e volume; acima de tudo, caminhão.
export function veiculoMinimo(pesoKg, volumeM3, capacidades) {
  return VEICULOS.find((v) => pesoKg <= capacidades[v].pesoKg && volumeM3 <= capacidades[v].volumeM3) || "caminhao";
}

export function veiculoAtende(veiculoEntregador, veiculoMinimoEntrega) {
  return VEICULOS.indexOf(veiculoEntregador) >= VEICULOS.indexOf(veiculoMinimoEntrega);
}

const arred = (v) => Math.round(v * 100) / 100;
const dinheiro = (v) => `R$ ${Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function linkDoPainel(entregaId) {
  const base = (process.env.APP_URL || "https://ploc-production.up.railway.app").replace(/\/$/, "");
  return `${base}/?entrega=${entregaId}`;
}

function resumoEndereco(texto) {
  return String(texto || "").split(",").slice(0, 2).join(",").trim().slice(0, 40);
}

// Dados da entrega + origem/destino (sem os dados do cliente — esses só depois de aceitar).
export const SQL_ENTREGA = `
  SELECT en.*, pe.endereco_entrega, pe.endereco_entrega_lat, pe.endereco_entrega_lng, pe.vendedor_id,
         pe.cliente_nome_completo, pe.cliente_id,
         v.nome_fantasia AS vendedor_nome, v.telefone AS vendedor_telefone, v.endereco_retirada AS vendedor_endereco,
         v.endereco_bairro AS vendedor_bairro, v.endereco_lat AS vendedor_lat, v.endereco_lng AS vendedor_lng
  FROM entregas en
  JOIN pedidos pe ON pe.id = en.pedido_id
  JOIN vendedores v ON v.id = pe.vendedor_id`;

async function entregadoresElegiveis(entrega) {
  const { rows } = await pool.query(
    `SELECT id, nome, telefone, veiculo, endereco_lat, endereco_lng, raio_atuacao_km
     FROM entregadores WHERE status = 'aprovado' AND disponivel = true`
  );
  return rows.filter((e) => {
    if (!veiculoAtende(e.veiculo, entrega.veiculo_minimo)) return false;
    if (e.endereco_lat == null || entrega.vendedor_lat == null) return true;
    const km = haversineKm(e.endereco_lat, e.endereco_lng, entrega.vendedor_lat, entrega.vendedor_lng);
    return km <= Number(e.raio_atuacao_km || RAIO_PADRAO_KM);
  });
}

export async function entregadorPodeVer(entrega, entregador) {
  if (!veiculoAtende(entregador.veiculo, entrega.veiculo_minimo)) return false;
  if (entregador.endereco_lat == null || entrega.vendedor_lat == null) return true;
  const km = haversineKm(entregador.endereco_lat, entregador.endereco_lng, entrega.vendedor_lat, entrega.vendedor_lng);
  return km <= Number(entregador.raio_atuacao_km || RAIO_PADRAO_KM);
}

async function avisarFornecedorSemEntregador(entrega) {
  await enviarSms({
    telefone: entrega.vendedor_telefone,
    mensagem: `PLOC: nenhum entregador aceitou a entrega do pedido #${entrega.pedido_id}. Providencie a entrega; o frete (${dinheiro(
      entrega.valor_liquido
    )}) vai pra voce quando o cliente confirmar o recebimento.`,
  }).catch((err) => console.error(`SMS ao fornecedor (entrega ${entrega.id}) falhou:`, err.message));
}

// Pedido pago com entrega de ida: cria a oferta e avisa os entregadores.
// Idempotente (pedido_id é único) — pode ser chamada de novo sem duplicar.
export async function criarOfertaDeEntrega(pedidoId) {
  const { rows: pedidos } = await pool.query(
    `SELECT pe.id, pe.status, pe.tipo_entrega_ida, pe.valor_frete_ida FROM pedidos pe WHERE pe.id = $1`,
    [pedidoId]
  );
  const pedido = pedidos[0];
  if (!pedido || pedido.status !== "pago" || pedido.tipo_entrega_ida !== "entrega") return null;

  const { rows: itens } = await pool.query(
    `SELECT li.quantidade, p.peso_kg, p.volume_m3 FROM locacao_itens li JOIN produtos p ON p.id = li.produto_id
     WHERE li.pedido_id = $1`,
    [pedidoId]
  );
  const pesoKg = itens.reduce((s, i) => s + Number(i.peso_kg || 0) * i.quantidade, 0);
  const volumeM3 = itens.reduce((s, i) => s + Number(i.volume_m3 || 0) * i.quantidade, 0);
  const { rows: cfg } = await pool.query(`SELECT * FROM configuracoes WHERE id = 1`);
  const veiculo = veiculoMinimo(pesoKg, volumeM3, capacidadesDaConfig(cfg[0]));
  const comissao = Number(cfg[0].frete_comissao_percentual ?? 15);
  const valorFrete = Number(pedido.valor_frete_ida);
  const agora = Date.now();

  const { rows: criadas } = await pool.query(
    `INSERT INTO entregas (pedido_id, status, veiculo_minimo, peso_kg, volume_m3, valor_frete, comissao_percentual,
                           valor_liquido, ofertada_em, expira_em)
     VALUES ($1,'ofertada',$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (pedido_id) DO NOTHING RETURNING id`,
    [pedidoId, veiculo, arred(pesoKg), Math.round(volumeM3 * 1000) / 1000, valorFrete, comissao,
     arred(valorFrete * (1 - comissao / 100)), agora, agora + PRAZO_OFERTA_MS]
  );
  if (!criadas.length) return null;

  const { rows } = await pool.query(`${SQL_ENTREGA} WHERE en.id = $1`, [criadas[0].id]);
  const entrega = rows[0];
  const elegiveis = await entregadoresElegiveis(entrega);
  if (!elegiveis.length) {
    // Ninguém pode levar: vai direto pro fornecedor.
    await pool.query(`UPDATE entregas SET status = 'aceita', responsavel = 'fornecedor', expira_em = $2 WHERE id = $1`, [
      entrega.id,
      agora,
    ]);
    await avisarFornecedorSemEntregador(entrega);
    return entrega.id;
  }

  const mensagem = `PLOC: entrega ${dinheiro(entrega.valor_liquido)} | ${resumoEndereco(
    entrega.vendedor_bairro || entrega.vendedor_endereco
  )} > ${resumoEndereco(entrega.endereco_entrega)} | ${NOMES_VEICULOS[veiculo]} ou maior. Aceite em 5 min: ${linkDoPainel(entrega.id)}`;
  await Promise.all(
    elegiveis.map((e) =>
      enviarSms({ telefone: e.telefone, mensagem }).catch((err) =>
        console.error(`SMS ao entregador ${e.id} falhou:`, err.message)
      )
    )
  );
  await pool.query(`UPDATE entregas SET avisados = $2 WHERE id = $1`, [entrega.id, elegiveis.length]);
  return entrega.id;
}

// Ofertas vencidas sem aceite passam ao fornecedor.
export async function expirarOfertas() {
  const { rows } = await pool.query(
    `UPDATE entregas SET status = 'aceita', responsavel = 'fornecedor'
     WHERE status = 'ofertada' AND expira_em <= $1 RETURNING id`,
    [Date.now()]
  );
  for (const r of rows) {
    const { rows: e } = await pool.query(`${SQL_ENTREGA} WHERE en.id = $1`, [r.id]);
    if (e[0]) await avisarFornecedorSemEntregador(e[0]);
  }
}

export function iniciarAcompanhamentoDeEntregas() {
  setInterval(() => expirarOfertas().catch((err) => console.error("Falha ao expirar ofertas de entrega:", err.message)), 20 * 1000);
}

// Entregue ao cliente (pelo entregador ou pelo fornecedor): a locação começa.
export async function marcarEntregue(entregaId, db = pool) {
  const agora = Date.now();
  const { rows } = await db.query(
    `UPDATE entregas SET status = 'entregue', entregue_em = $2
     WHERE id = $1 AND status IN ('aceita','coletada') RETURNING pedido_id`,
    [entregaId, agora]
  );
  if (!rows.length) return false;
  await db.query(
    `UPDATE locacao_itens SET status = 'em_locacao', data_inicio = $2, data_fim = $2 + dias * 86400000::bigint,
            entregue_em = $2, updated_at = $2
     WHERE pedido_id = $1 AND status = 'pago'`,
    [rows[0].pedido_id, agora]
  );
  return true;
}

// Cliente confirmou que recebeu: fecha a entrega e cria o repasse do frete
// (menos a % da PLOC) pra quem entregou.
export async function confirmarRecebimento(pedidoId, clienteId) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `SELECT en.* FROM entregas en JOIN pedidos pe ON pe.id = en.pedido_id
       WHERE en.pedido_id = $1 AND pe.cliente_id = $2 FOR UPDATE OF en`,
      [pedidoId, clienteId]
    );
    const entrega = rows[0];
    if (!entrega) throw Object.assign(new Error("Entrega não encontrada."), { status: 404 });
    if (entrega.status === "recebida") {
      await client.query("ROLLBACK");
      return { jaConfirmado: true };
    }
    if (entrega.status !== "entregue") {
      throw Object.assign(new Error("A entrega ainda não foi marcada como entregue."), { status: 400 });
    }
    const agora = Date.now();
    await client.query(`UPDATE entregas SET status = 'recebida', recebida_em = $2 WHERE id = $1`, [entrega.id, agora]);
    if (Number(entrega.valor_liquido) > 0) {
      const paraEntregador = entrega.responsavel === "entregador";
      const { rows: ped } = await client.query(`SELECT vendedor_id FROM pedidos WHERE id = $1`, [pedidoId]);
      await client.query(
        `INSERT INTO repasses (vendedor_id, entregador_id, pedido_id, valor, status, tipo, created_at)
         VALUES ($1,$2,$3,$4,'pendente','frete_ida',$5)`,
        [paraEntregador ? null : ped[0].vendedor_id, paraEntregador ? entrega.entregador_id : null, pedidoId, entrega.valor_liquido, agora]
      );
    }
    await client.query("COMMIT");
    return { ok: true };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
