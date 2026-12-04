import { Router } from "express";
import { pool } from "../db.js";
import { requireAdmin, requireEntregador, hashPassword } from "../auth.js";
import { geocodificarEndereco, haversineKm } from "../frete.js";
import { cpfCnpjValido } from "./vendedores.js";
import { VEICULOS, SQL_ENTREGA, entregadorPodeVer, marcarEntregue, expirarOfertas } from "../entregas.js";

const router = Router();
const TIPOS_CHAVE_PIX = ["CPF", "CNPJ", "EMAIL", "TELEFONE", "ALEATORIA"];

function rowToEntregador(e) {
  return {
    id: e.id,
    nome: e.nome,
    cpf: e.cpf,
    email: e.email,
    telefone: e.telefone,
    veiculo: e.veiculo,
    placa: e.placa || "",
    enderecoBase: e.endereco_base || "",
    enderecoLat: e.endereco_lat,
    enderecoLng: e.endereco_lng,
    raioAtuacaoKm: Number(e.raio_atuacao_km),
    chavePix: e.chave_pix || "",
    chavePixTipo: e.chave_pix_tipo || "",
    disponivel: e.disponivel,
    status: e.status,
    criadoEm: Number(e.created_at),
  };
}

// Mapa da oferta: antes de aceitar, só a região (centro deslocado até ~350 m,
// sempre o mesmo pra mesma entrega, e um círculo de 600 m que contém o ponto
// real) — o endereço exato não sai daqui. Depois de aceitar, pontos exatos.
const RAIO_REGIAO_M = 600;
const DESLOCAMENTO_MAX_M = 350;

function deslocar(lat, lng, semente) {
  const x = Math.sin(semente * 12.9898) * 43758.5453;
  const r = x - Math.floor(x);
  const y = Math.sin(semente * 78.233) * 12345.6789;
  const angulo = (y - Math.floor(y)) * 2 * Math.PI;
  const metros = 120 + r * (DESLOCAMENTO_MAX_M - 120);
  const dLat = (metros * Math.cos(angulo)) / 111320;
  const dLng = (metros * Math.sin(angulo)) / (111320 * Math.cos((lat * Math.PI) / 180));
  return { lat: Math.round((lat + dLat) * 1e5) / 1e5, lng: Math.round((lng + dLng) * 1e5) / 1e5 };
}

function mapaDaEntrega(e, completo) {
  const temOrigem = e.vendedor_lat != null && e.vendedor_lng != null;
  const temDestino = e.endereco_entrega_lat != null && e.endereco_entrega_lng != null;
  if (!temOrigem || !temDestino) return null;
  const origem = { lat: Number(e.vendedor_lat), lng: Number(e.vendedor_lng) };
  const destino = { lat: Number(e.endereco_entrega_lat), lng: Number(e.endereco_entrega_lng) };
  const distanciaKm = Math.round(haversineKm(origem.lat, origem.lng, destino.lat, destino.lng) * 10) / 10;
  if (completo) return { aproximado: false, origem, destino, distanciaKm };
  return {
    aproximado: true,
    raioM: RAIO_REGIAO_M,
    origem: deslocar(origem.lat, origem.lng, e.id * 2 + 1),
    destino: deslocar(destino.lat, destino.lng, e.id * 2 + 2),
    distanciaKm,
  };
}

// Entrega como o entregador vê: antes de aceitar, só bairros, valor e
// veículo; depois de aceitar, endereços e contatos completos.
function rowToEntrega(e, { completo = false } = {}) {
  const base = {
    id: e.id,
    pedidoId: e.pedido_id,
    status: e.status,
    responsavel: e.responsavel,
    veiculoMinimo: e.veiculo_minimo,
    pesoKg: Number(e.peso_kg),
    volumeM3: Number(e.volume_m3),
    valorLiquido: Number(e.valor_liquido),
    expiraEm: Number(e.expira_em),
    origemResumo: e.vendedor_bairro || String(e.vendedor_endereco || "").split(",").slice(-3).join(",").trim(),
    destinoResumo: String(e.endereco_entrega || "").split(",").slice(1, 3).join(",").trim() || "—",
    aceitaEm: e.aceita_em ? Number(e.aceita_em) : null,
    coletadaEm: e.coletada_em ? Number(e.coletada_em) : null,
    entregueEm: e.entregue_em ? Number(e.entregue_em) : null,
    recebidaEm: e.recebida_em ? Number(e.recebida_em) : null,
    mapa: mapaDaEntrega(e, completo),
  };
  if (!completo) return base;
  return {
    ...base,
    retirada: { nome: e.vendedor_nome, endereco: e.vendedor_endereco, telefone: e.vendedor_telefone },
    destino: { nome: e.cliente_nome_completo, endereco: e.endereco_entrega, telefone: e.cliente_telefone },
    itens: e.itens || [],
  };
}

// ---------- Cadastro ----------

router.post("/cadastro", async (req, res) => {
  const b = req.body || {};
  const obrigatorios = ["nome", "cpf", "email", "senha", "telefone", "veiculo", "enderecoBase", "chavePix", "chavePixTipo"];
  if (obrigatorios.some((c) => !String(b[c] || "").trim())) {
    return res.status(400).json({ error: "Preencha todos os campos obrigatórios." });
  }
  if (!cpfCnpjValido(b.cpf) || String(b.cpf).replace(/\D/g, "").length !== 11) {
    return res.status(400).json({ error: "CPF inválido — confira os números." });
  }
  if (!VEICULOS.includes(b.veiculo)) return res.status(400).json({ error: "Escolha o tipo de veículo." });
  if (!TIPOS_CHAVE_PIX.includes(b.chavePixTipo)) return res.status(400).json({ error: "Escolha o tipo da chave PIX." });
  if (String(b.senha).length < 6) return res.status(400).json({ error: "A senha precisa ter pelo menos 6 caracteres." });
  if (b.termosAceitos !== true) return res.status(400).json({ error: "É preciso aceitar os termos do entregador." });
  if (["moto", "carro", "pickup", "caminhao"].includes(b.veiculo) && !String(b.placa || "").trim()) {
    return res.status(400).json({ error: "Informe a placa do veículo." });
  }

  const { rows: existe } = await pool.query(
    `SELECT 1 FROM entregadores WHERE lower(email) = lower($1)
     UNION SELECT 1 FROM vendedores WHERE lower(email) = lower($1)`,
    [b.email]
  );
  if (existe.length) return res.status(409).json({ error: "Já existe um cadastro com esse email." });

  let lat = b.enderecoLat != null ? Number(b.enderecoLat) : null;
  let lng = b.enderecoLng != null ? Number(b.enderecoLng) : null;
  if (lat == null || lng == null) {
    try {
      const geo = await geocodificarEndereco(b.enderecoBase);
      if (geo) ({ lat, lng } = geo);
    } catch {
      /* best-effort */
    }
  }
  const raio = Math.min(100, Math.max(1, Number(b.raioAtuacaoKm) || 15));
  const agora = Date.now();
  const { rows } = await pool.query(
    `INSERT INTO entregadores (nome, cpf, email, senha_hash, telefone, veiculo, placa, endereco_base, endereco_lat, endereco_lng,
                               raio_atuacao_km, chave_pix, chave_pix_tipo, termos_aceitos_em, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$14,$14) RETURNING id`,
    [
      b.nome.trim(),
      b.cpf.trim(),
      b.email.trim(),
      await hashPassword(b.senha),
      b.telefone.trim(),
      b.veiculo,
      String(b.placa || "").trim().toUpperCase() || null,
      b.enderecoBase.trim(),
      lat,
      lng,
      raio,
      b.chavePix.trim(),
      b.chavePixTipo,
      agora,
    ]
  );
  res.status(201).json({ id: rows[0].id });
});

// ---------- Painel do entregador ----------

router.get("/me", requireEntregador, async (req, res) => {
  const { rows } = await pool.query(`SELECT * FROM entregadores WHERE id = $1`, [req.user.id]);
  if (!rows.length) return res.status(404).json({ error: "Entregador não encontrado." });
  res.json(rowToEntregador(rows[0]));
});

// O próprio entregador ajusta disponibilidade, raio, endereço base e chave PIX.
// Veículo e CPF mudam só pelo admin (mudam o que ele pode pegar / quem recebe).
router.patch("/me", requireEntregador, async (req, res) => {
  const b = req.body || {};
  const sets = [];
  const params = [];
  const set = (coluna, valor) => {
    params.push(valor);
    sets.push(`${coluna} = $${params.length}`);
  };
  if (b.disponivel !== undefined) set("disponivel", !!b.disponivel);
  if (b.raioAtuacaoKm !== undefined) set("raio_atuacao_km", Math.min(100, Math.max(1, Number(b.raioAtuacaoKm) || 15)));
  if (b.telefone !== undefined) set("telefone", String(b.telefone).trim());
  if (b.chavePix !== undefined) set("chave_pix", String(b.chavePix).trim());
  if (b.chavePixTipo !== undefined) {
    if (!TIPOS_CHAVE_PIX.includes(b.chavePixTipo)) return res.status(400).json({ error: "Tipo de chave PIX inválido." });
    set("chave_pix_tipo", b.chavePixTipo);
  }
  if (b.enderecoBase !== undefined) {
    set("endereco_base", String(b.enderecoBase).trim());
    let lat = b.enderecoLat != null ? Number(b.enderecoLat) : null;
    let lng = b.enderecoLng != null ? Number(b.enderecoLng) : null;
    if (lat == null) {
      const geo = await geocodificarEndereco(b.enderecoBase).catch(() => null);
      if (geo) ({ lat, lng } = geo);
    }
    if (lat != null) {
      set("endereco_lat", lat);
      set("endereco_lng", lng);
    }
  }
  if (!sets.length) return res.status(400).json({ error: "Nenhum campo para atualizar." });
  set("updated_at", Date.now());
  params.push(req.user.id);
  const { rows } = await pool.query(`UPDATE entregadores SET ${sets.join(", ")} WHERE id = $${params.length} RETURNING *`, params);
  res.json(rowToEntregador(rows[0]));
});

async function entregadorAtual(id) {
  const { rows } = await pool.query(`SELECT * FROM entregadores WHERE id = $1`, [id]);
  return rows[0];
}

// Entregas disponíveis pra este entregador (veículo e raio), ainda no prazo.
router.get("/ofertas", requireEntregador, async (req, res) => {
  await expirarOfertas().catch(() => {});
  const eu = await entregadorAtual(req.user.id);
  if (!eu || eu.status !== "aprovado") return res.json([]);
  const { rows } = await pool.query(`${SQL_ENTREGA} WHERE en.status = 'ofertada' AND en.expira_em > $1 ORDER BY en.ofertada_em`, [
    Date.now(),
  ]);
  const minhas = [];
  for (const e of rows) if (await entregadorPodeVer(e, eu)) minhas.push(rowToEntrega(e));
  res.json(minhas);
});

router.post("/ofertas/:id/aceitar", requireEntregador, async (req, res) => {
  const eu = await entregadorAtual(req.user.id);
  if (!eu || eu.status !== "aprovado") return res.status(403).json({ error: "Cadastro não aprovado." });
  const { rows } = await pool.query(`${SQL_ENTREGA} WHERE en.id = $1`, [req.params.id]);
  if (!rows.length) return res.status(404).json({ error: "Entrega não encontrada." });
  if (!(await entregadorPodeVer(rows[0], eu))) {
    return res.status(403).json({ error: "Esta entrega precisa de um veículo maior ou está fora do seu raio." });
  }
  // O primeiro que chegar leva: só aceita se ainda estiver ofertada e no prazo.
  const { rowCount } = await pool.query(
    `UPDATE entregas SET status = 'aceita', responsavel = 'entregador', entregador_id = $2, aceita_em = $3
     WHERE id = $1 AND status = 'ofertada' AND expira_em > $3`,
    [req.params.id, req.user.id, Date.now()]
  );
  if (!rowCount) return res.status(409).json({ error: "Que pena — esta entrega já foi aceita por outro entregador ou o prazo acabou." });
  res.json({ id: Number(req.params.id), status: "aceita" });
});

const SQL_ENTREGA_COMPLETA = `
  SELECT x.*, c.telefone AS cliente_telefone,
    (SELECT json_agg(json_build_object('titulo', p.titulo, 'quantidade', li.quantidade))
       FROM locacao_itens li JOIN produtos p ON p.id = li.produto_id WHERE li.pedido_id = x.pedido_id) AS itens
  FROM (${SQL_ENTREGA}) x JOIN clientes c ON c.id = x.cliente_id`;

router.get("/minhas", requireEntregador, async (req, res) => {
  const { rows } = await pool.query(`${SQL_ENTREGA_COMPLETA} WHERE x.entregador_id = $1 ORDER BY x.aceita_em DESC LIMIT 100`, [
    req.user.id,
  ]);
  res.json(rows.map((e) => rowToEntrega(e, { completo: true })));
});

router.post("/entregas/:id/coletei", requireEntregador, async (req, res) => {
  const { rows } = await pool.query(
    `UPDATE entregas SET status = 'coletada', coletada_em = $3 WHERE id = $1 AND entregador_id = $2 AND status = 'aceita' RETURNING id`,
    [req.params.id, req.user.id, Date.now()]
  );
  if (!rows.length) return res.status(404).json({ error: "Entrega não encontrada ou já retirada." });
  res.json({ id: rows[0].id, status: "coletada" });
});

router.post("/entregas/:id/entreguei", requireEntregador, async (req, res) => {
  const { rows } = await pool.query(`SELECT id FROM entregas WHERE id = $1 AND entregador_id = $2`, [req.params.id, req.user.id]);
  if (!rows.length) return res.status(404).json({ error: "Entrega não encontrada." });
  if (!(await marcarEntregue(req.params.id))) return res.status(400).json({ error: "Esta entrega não pode ser marcada como entregue agora." });
  res.json({ id: Number(req.params.id), status: "entregue" });
});

router.get("/repasses", requireEntregador, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, pedido_id, valor, status, liberado_em, created_at FROM repasses WHERE entregador_id = $1 ORDER BY created_at DESC`,
    [req.user.id]
  );
  res.json(
    rows.map((r) => ({
      id: r.id,
      pedidoId: r.pedido_id,
      valor: Number(r.valor),
      status: r.status,
      liberadoEm: r.liberado_em ? Number(r.liberado_em) : null,
      criadoEm: Number(r.created_at),
    }))
  );
});

// ---------- Admin ----------

router.get("/admin", requireAdmin, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT * FROM entregadores ORDER BY CASE status WHEN 'pendente' THEN 0 ELSE 1 END, created_at DESC`
  );
  res.json(rows.map(rowToEntregador));
});

for (const [rota, status] of [
  ["aprovar", "aprovado"],
  ["rejeitar", "rejeitado"],
  ["suspender", "suspenso"],
  ["reativar", "aprovado"],
]) {
  router.post(`/admin/:id/${rota}`, requireAdmin, async (req, res) => {
    const { rows } = await pool.query(`UPDATE entregadores SET status = $2, updated_at = $3 WHERE id = $1 RETURNING id`, [
      req.params.id,
      status,
      Date.now(),
    ]);
    if (!rows.length) return res.status(404).json({ error: "Entregador não encontrado." });
    res.json({ id: rows[0].id, status });
  });
}

// Admin corrige o cadastro (inclusive CPF, veículo e chave PIX).
router.patch("/admin/:id", requireAdmin, async (req, res) => {
  const b = req.body || {};
  const sets = [];
  const params = [];
  const set = (coluna, valor) => {
    params.push(valor);
    sets.push(`${coluna} = $${params.length}`);
  };
  if (b.nome !== undefined) set("nome", String(b.nome).trim());
  if (b.telefone !== undefined) set("telefone", String(b.telefone).trim());
  if (b.cpf !== undefined) {
    if (!cpfCnpjValido(b.cpf) || String(b.cpf).replace(/\D/g, "").length !== 11) return res.status(400).json({ error: "CPF inválido." });
    set("cpf", String(b.cpf).trim());
  }
  if (b.veiculo !== undefined) {
    if (!VEICULOS.includes(b.veiculo)) return res.status(400).json({ error: "Veículo inválido." });
    set("veiculo", b.veiculo);
  }
  if (b.placa !== undefined) set("placa", String(b.placa).trim().toUpperCase() || null);
  if (b.chavePix !== undefined) set("chave_pix", String(b.chavePix).trim());
  if (b.chavePixTipo !== undefined) {
    if (!TIPOS_CHAVE_PIX.includes(b.chavePixTipo)) return res.status(400).json({ error: "Tipo de chave PIX inválido." });
    set("chave_pix_tipo", b.chavePixTipo);
  }
  if (b.raioAtuacaoKm !== undefined) set("raio_atuacao_km", Math.min(100, Math.max(1, Number(b.raioAtuacaoKm) || 15)));
  if (!sets.length) return res.status(400).json({ error: "Nenhum campo para atualizar." });
  set("updated_at", Date.now());
  params.push(req.params.id);
  const { rows } = await pool.query(`UPDATE entregadores SET ${sets.join(", ")} WHERE id = $${params.length} RETURNING *`, params);
  if (!rows.length) return res.status(404).json({ error: "Entregador não encontrado." });
  res.json(rowToEntregador(rows[0]));
});

// Últimas entregas (acompanhamento).
router.get("/admin/entregas", requireAdmin, async (req, res) => {
  await expirarOfertas().catch(() => {});
  const { rows } = await pool.query(
    `SELECT en.*, et.nome AS entregador_nome, v.nome_fantasia AS vendedor_nome
     FROM entregas en JOIN pedidos pe ON pe.id = en.pedido_id JOIN vendedores v ON v.id = pe.vendedor_id
     LEFT JOIN entregadores et ON et.id = en.entregador_id
     ORDER BY en.ofertada_em DESC LIMIT 50`
  );
  res.json(
    rows.map((e) => ({
      id: e.id,
      pedidoId: e.pedido_id,
      status: e.status,
      responsavel: e.responsavel,
      entregadorNome: e.entregador_nome,
      vendedorNome: e.vendedor_nome,
      veiculoMinimo: e.veiculo_minimo,
      valorFrete: Number(e.valor_frete),
      valorLiquido: Number(e.valor_liquido),
      avisados: e.avisados,
      ofertadaEm: Number(e.ofertada_em),
    }))
  );
});

export default router;
