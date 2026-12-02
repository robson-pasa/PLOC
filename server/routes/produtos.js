import { Router } from "express";
import multer from "multer";
import { pool } from "../db.js";
import { requireVendedor, requireAdmin } from "../auth.js";
import { salvarArquivo, excluirArquivo, lerComoDataUrl } from "../storage/index.js";
import { geocodificarEndereco, geocodificarReverso, distanciaExcedeRaio } from "../frete.js";
import { gerarDescricao, gerarContrato } from "../providers/ia.js";
import { textoDoModelo } from "../contratosModelo.js";

const uploadFotos = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 6 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) return cb(new Error("Envie apenas arquivos de imagem."));
    cb(null, true);
  },
});

const uploadVideo = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 60 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith("video/")) return cb(new Error("Envie apenas arquivo de vídeo."));
    cb(null, true);
  },
});

const router = Router();

const PUBLIC_LIST_SQL = `
  SELECT p.id, p.titulo, p.valor_diaria, p.categoria_id, c.nome AS categoria_nome,
         p.vendedor_id, v.nome_fantasia AS vendedor_nome, v.horario_funcionamento AS vendedor_horario_funcionamento,
         p.aceita_entrega, COALESCE(p.endereco_lat, v.endereco_lat) AS origem_lat,
         COALESCE(p.endereco_lng, v.endereco_lng) AS origem_lng,
         p.raio_entrega_km_override, v.raio_entrega_km AS vendedor_raio_entrega_km,
         (SELECT arquivo_path FROM produto_fotos WHERE produto_id = p.id ORDER BY capa DESC, ordem LIMIT 1) AS capa_path
  FROM produtos p
  JOIN vendedores v ON v.id = p.vendedor_id AND v.status = 'aprovado'
  JOIN categorias c ON c.id = p.categoria_id
  WHERE p.status = 'publicado'
`;

// Mantém a linha se ela não tiver entrega (retirada no local sempre aparece) ou se a entrega alcançar o destino.
function dentroDoRaioOuSemEntrega(row, lat, lng) {
  if (lat == null || lng == null) return true;
  if (!row.aceita_entrega) return true;
  const raioMaximoKm = row.raio_entrega_km_override ?? row.vendedor_raio_entrega_km;
  return (
    distanciaExcedeRaio({
      origemLat: row.origem_lat,
      origemLng: row.origem_lng,
      destinoLat: lat,
      destinoLng: lng,
      raioMaximoKm,
    }) === null
  );
}

function normalizarBusca(texto) {
  return Array.from(texto.normalize("NFD"))
    .filter((ch) => {
      const code = ch.codePointAt(0);
      return code < 0x300 || code > 0x36f;
    })
    .join("")
    .toLowerCase();
}

function rowToListItem(r) {
  return {
    id: r.id,
    titulo: r.titulo,
    valorDiaria: Number(r.valor_diaria),
    categoriaId: r.categoria_id,
    categoriaNome: r.categoria_nome,
    vendedorId: r.vendedor_id,
    vendedorNome: r.vendedor_nome,
    vendedorHorarioFuncionamento: r.vendedor_horario_funcionamento,
    capaPath: r.capa_path || null,
  };
}

// ---------- Público ----------

router.get("/destaques", async (req, res) => {
  const lat = req.query.lat != null ? Number(req.query.lat) : null;
  const lng = req.query.lng != null ? Number(req.query.lng) : null;
  const seteDiasAtras = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const { rows } = await pool.query(
    `WITH mais_alugados AS (
       SELECT produto_id, count(*) AS total
       FROM locacao_itens
       WHERE created_at > $1 AND status <> 'cancelado' AND status <> 'cancelado_expirado'
       GROUP BY produto_id
       ORDER BY total DESC
       LIMIT 8
     )
     ${PUBLIC_LIST_SQL} AND p.id IN (SELECT produto_id FROM mais_alugados)`,
    [seteDiasAtras]
  );
  const filtradas = rows.filter((r) => dentroDoRaioOuSemEntrega(r, lat, lng));
  if (filtradas.length > 0) return res.json(filtradas.map(rowToListItem));

  const { rows: recentes } = await pool.query(`${PUBLIC_LIST_SQL} ORDER BY p.created_at DESC LIMIT 8`);
  res.json(recentes.filter((r) => dentroDoRaioOuSemEntrega(r, lat, lng)).map(rowToListItem));
});

router.get("/aleatorios", async (req, res) => {
  const lat = req.query.lat != null ? Number(req.query.lat) : null;
  const lng = req.query.lng != null ? Number(req.query.lng) : null;
  const { rows } = await pool.query(`${PUBLIC_LIST_SQL} ORDER BY RANDOM() LIMIT 4`);
  res.json(rows.filter((r) => dentroDoRaioOuSemEntrega(r, lat, lng)).map(rowToListItem));
});

router.get("/", async (req, res) => {
  const { categoria, vendedor, busca } = req.query;
  const lat = req.query.lat != null ? Number(req.query.lat) : null;
  const lng = req.query.lng != null ? Number(req.query.lng) : null;
  const conditions = [];
  const params = [];
  if (categoria) {
    params.push(categoria);
    conditions.push(`p.categoria_id = $${params.length}`);
  }
  if (vendedor) {
    params.push(vendedor);
    conditions.push(`p.vendedor_id = $${params.length}`);
  }
  const extra = conditions.length ? ` AND ${conditions.join(" AND ")}` : "";
  const { rows } = await pool.query(`${PUBLIC_LIST_SQL}${extra} ORDER BY p.titulo`, params);
  const itens = rows.filter((r) => dentroDoRaioOuSemEntrega(r, lat, lng)).map(rowToListItem);
  if (!busca) return res.json(itens);
  const termo = normalizarBusca(busca);
  res.json(itens.filter((p) => normalizarBusca(p.titulo).includes(termo)));
});

router.get("/:id", async (req, res) => {
  const { rows } = await pool.query(
    `SELECT p.*, c.nome AS categoria_nome, v.nome_fantasia AS vendedor_nome,
            v.cpf_cnpj AS vendedor_cpf_cnpj, v.telefone AS vendedor_telefone,
            v.endereco_retirada AS vendedor_endereco, v.endereco_lat AS vendedor_lat, v.endereco_lng AS vendedor_lng,
            v.endereco_bairro AS vendedor_bairro,
            v.raio_entrega_km AS vendedor_raio_entrega_km, v.horario_funcionamento AS vendedor_horario_funcionamento
     FROM produtos p
     JOIN vendedores v ON v.id = p.vendedor_id AND v.status = 'aprovado'
     JOIN categorias c ON c.id = p.categoria_id
     WHERE p.id = $1 AND p.status = 'publicado'`,
    [req.params.id]
  );
  if (!rows.length) return res.status(404).json({ error: "Produto não encontrado." });
  const p = rows[0];

  const { rows: fotos } = await pool.query(
    `SELECT id, arquivo_path, ordem, capa FROM produto_fotos WHERE produto_id = $1 ORDER BY capa DESC, ordem`,
    [p.id]
  );

  const enderecoRetirada = p.endereco_retirada_override || p.vendedor_endereco;
  const lat = p.endereco_lat ?? p.vendedor_lat;
  const lng = p.endereco_lng ?? p.vendedor_lng;
  const raioEntregaKm = p.raio_entrega_km_override ?? p.vendedor_raio_entrega_km;
  let vendedorBairro = p.endereco_bairro_override || p.vendedor_bairro;

  // Fornecedores cadastrados antes do campo de bairro existir não têm esse dado salvo —
  // completa uma vez via geocodificação reversa e persiste, pra não precisar refazer depois.
  if (!vendedorBairro && lat != null && lng != null) {
    try {
      const reverso = await geocodificarReverso(lat, lng);
      vendedorBairro = reverso.label;
      if (p.endereco_retirada_override) {
        await pool.query(`UPDATE produtos SET endereco_bairro_override = $2 WHERE id = $1`, [p.id, vendedorBairro]);
      } else {
        await pool.query(`UPDATE vendedores SET endereco_bairro = $2 WHERE id = $1`, [p.vendedor_id, vendedorBairro]);
      }
    } catch {
      /* best-effort — sem bairro salvo, só não completa dessa vez */
    }
  }

  res.json({
    id: p.id,
    titulo: p.titulo,
    descricao: p.descricao || "",
    pesoKg: Number(p.peso_kg),
    volumeM3: Number(p.volume_m3),
    valorDiaria: Number(p.valor_diaria),
    valorSemanal: p.valor_semanal ? Number(p.valor_semanal) : Number(p.valor_diaria) * 4,
    valorMensal: p.valor_mensal ? Number(p.valor_mensal) : Number(p.valor_diaria) * 10,
    aceitaEntrega: p.aceita_entrega,
    contratoTexto: p.contrato_texto || "",
    videoPath: p.video_path,
    categoriaId: p.categoria_id,
    categoriaNome: p.categoria_nome,
    vendedorId: p.vendedor_id,
    vendedorNome: p.vendedor_nome,
    vendedorCpfCnpj: p.vendedor_cpf_cnpj,
    vendedorTelefone: p.vendedor_telefone,
    vendedorHorarioFuncionamento: p.vendedor_horario_funcionamento,
    vendedorBairro,
    enderecoRetirada,
    enderecoLat: lat,
    enderecoLng: lng,
    raioEntregaKm: raioEntregaKm != null ? Number(raioEntregaKm) : null,
    fotos: fotos.map((f) => ({ id: f.id, path: f.arquivo_path, capa: f.capa })),
  });
});

// ---------- Vendedor ----------

// Conteúdo que o admin revisa: mudou depois de aprovado, volta pra análise
// (fotos e vídeo também, nas rotas deles). Preço, estoque e endereço não.
const CAMPOS_REVISADOS = ["titulo", "descricao", "categoria_id", "contrato_texto"];

async function voltarParaAnalise(produtoId) {
  await pool.query(
    `UPDATE produtos SET aprovado_em = NULL,
       status = CASE WHEN status = 'publicado' THEN 'em_analise' ELSE status END
     WHERE id = $1 AND (aprovado_em IS NOT NULL OR status = 'publicado')`,
    [produtoId]
  );
}

router.get("/vendedor/meus", requireVendedor, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT p.*, c.nome AS categoria_nome,
            (SELECT count(*) FROM produto_fotos WHERE produto_id = p.id) AS total_fotos
     FROM produtos p JOIN categorias c ON c.id = p.categoria_id
     WHERE p.vendedor_id = $1 ORDER BY p.updated_at DESC`,
    [req.user.id]
  );
  res.json(
    rows.map((p) => ({
      id: p.id,
      titulo: p.titulo,
      status: p.status,
      motivoReprovacao: p.motivo_reprovacao || null,
      valorDiaria: Number(p.valor_diaria),
      categoriaNome: p.categoria_nome,
      quantidadeTotal: p.quantidade_total,
      totalFotos: Number(p.total_fotos),
    }))
  );
});

router.get("/vendedor/:id/editar", requireVendedor, async (req, res) => {
  const { rows } = await pool.query(`SELECT * FROM produtos WHERE id = $1 AND vendedor_id = $2`, [
    req.params.id,
    req.user.id,
  ]);
  if (!rows.length) return res.status(404).json({ error: "Produto não encontrado." });
  const p = rows[0];
  const { rows: fotos } = await pool.query(
    `SELECT id, arquivo_path, ordem, capa FROM produto_fotos WHERE produto_id = $1 ORDER BY capa DESC, ordem`,
    [p.id]
  );
  res.json({
    id: p.id,
    titulo: p.titulo,
    descricao: p.descricao || "",
    categoriaId: p.categoria_id,
    pesoKg: Number(p.peso_kg),
    volumeM3: Number(p.volume_m3),
    quantidadeTotal: p.quantidade_total,
    valorDiaria: Number(p.valor_diaria),
    valorSemanal: p.valor_semanal ? Number(p.valor_semanal) : "",
    valorMensal: p.valor_mensal ? Number(p.valor_mensal) : "",
    aceitaEntrega: p.aceita_entrega,
    enderecoRetiradaOverride: p.endereco_retirada_override || "",
    enderecoLat: p.endereco_lat,
    enderecoLng: p.endereco_lng,
    enderecoBairroOverride: p.endereco_bairro_override || "",
    raioEntregaKmOverride: p.raio_entrega_km_override != null ? Number(p.raio_entrega_km_override) : null,
    contratoTexto: p.contrato_texto || "",
    valorReposicao: p.valor_reposicao != null ? Number(p.valor_reposicao) : "",
    status: p.status,
    aprovado: p.aprovado_em != null,
    motivoReprovacao: p.motivo_reprovacao || null,
    videoPath: p.video_path,
    fotos: fotos.map((f) => ({ id: f.id, path: f.arquivo_path, capa: f.capa })),
  });
});

const CAMPOS_PRODUTO = {
  titulo: "titulo",
  descricao: "descricao",
  categoriaId: "categoria_id",
  pesoKg: "peso_kg",
  volumeM3: "volume_m3",
  quantidadeTotal: "quantidade_total",
  valorDiaria: "valor_diaria",
  valorSemanal: "valor_semanal",
  valorMensal: "valor_mensal",
  aceitaEntrega: "aceita_entrega",
  raioEntregaKmOverride: "raio_entrega_km_override",
  contratoTexto: "contrato_texto",
  valorReposicao: "valor_reposicao",
};

// Modelo de contrato da categoria (texto editável) — o produto novo já nasce
// com ele, e o fornecedor pode restaurá-lo depois de mexer.
async function contratoModeloDaCategoria(categoriaId) {
  const { rows } = await pool.query(`SELECT nome, modelo_contrato FROM categorias WHERE id = $1`, [categoriaId]);
  if (!rows.length) return null;
  return { categoriaNome: rows[0].nome, texto: textoDoModelo(rows[0].modelo_contrato) };
}

router.get("/vendedor/modelo-contrato/:categoriaId", requireVendedor, async (req, res) => {
  const modelo = await contratoModeloDaCategoria(req.params.categoriaId);
  if (!modelo) return res.status(404).json({ error: "Categoria não encontrada." });
  res.json(modelo);
});

router.post("/", requireVendedor, async (req, res) => {
  const body = req.body || {};
  if (!body.categoriaId) {
    return res.status(400).json({ error: "Escolha uma categoria pra começar." });
  }
  const contratoInicial = body.contratoTexto || (await contratoModeloDaCategoria(body.categoriaId))?.texto || null;
  const now = Date.now();
  const { rows } = await pool.query(
    `INSERT INTO produtos (vendedor_id, categoria_id, titulo, descricao, peso_kg, volume_m3, quantidade_total, valor_diaria, valor_semanal, valor_mensal, aceita_entrega, contrato_texto, status, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'rascunho',$13,$13) RETURNING id`,
    [
      req.user.id,
      body.categoriaId,
      body.titulo || "Novo produto",
      body.descricao || null,
      body.pesoKg || null,
      body.volumeM3 || null,
      body.quantidadeTotal || null,
      body.valorDiaria || null,
      body.valorSemanal || null,
      body.valorMensal || null,
      body.aceitaEntrega !== false,
      contratoInicial,
      now,
    ]
  );
  res.status(201).json({ id: rows[0].id });
});

router.patch("/:id", requireVendedor, async (req, res) => {
  const { rows: dono } = await pool.query(`SELECT * FROM produtos WHERE id = $1 AND vendedor_id = $2`, [
    req.params.id,
    req.user.id,
  ]);
  if (!dono.length) return res.status(404).json({ error: "Produto não encontrado." });
  const atual = dono[0];

  const body = req.body || {};
  const sets = [];
  const params = [];
  let mudouConteudo = false;
  const OPCIONAIS_NUMERICOS = new Set([
    "valorSemanal",
    "valorMensal",
    "pesoKg",
    "volumeM3",
    "quantidadeTotal",
    "valorDiaria",
    "raioEntregaKmOverride",
    "valorReposicao",
  ]);
  for (const [key, coluna] of Object.entries(CAMPOS_PRODUTO)) {
    if (body[key] !== undefined) {
      const valor = OPCIONAIS_NUMERICOS.has(key) && body[key] === "" ? null : body[key];
      if (CAMPOS_REVISADOS.includes(coluna) && String(atual[coluna] ?? "").trim() !== String(valor ?? "").trim()) {
        mudouConteudo = true;
      }
      params.push(valor);
      sets.push(`${coluna} = $${params.length}`);
    }
  }
  if (body.enderecoRetiradaOverride !== undefined) {
    params.push(body.enderecoRetiradaOverride || null);
    sets.push(`endereco_retirada_override = $${params.length}`);
    if (body.enderecoRetiradaOverride) {
      let geo = null;
      let bairro = body.enderecoRetiradaOverrideBairro || null;
      if (body.enderecoRetiradaOverrideLat != null && body.enderecoRetiradaOverrideLng != null) {
        geo = { lat: Number(body.enderecoRetiradaOverrideLat), lng: Number(body.enderecoRetiradaOverrideLng) };
      } else {
        try {
          geo = await geocodificarEndereco(body.enderecoRetiradaOverride);
          bairro = bairro || geo?.bairro;
        } catch {
          /* best-effort */
        }
      }
      if (geo) {
        params.push(geo.lat);
        sets.push(`endereco_lat = $${params.length}`);
        params.push(geo.lng);
        sets.push(`endereco_lng = $${params.length}`);
      }
      params.push(bairro);
      sets.push(`endereco_bairro_override = $${params.length}`);
    } else {
      params.push(null);
      sets.push(`endereco_bairro_override = $${params.length}`);
    }
  }
  if (!sets.length) return res.status(400).json({ error: "Nenhum campo para atualizar." });
  params.push(Date.now());
  sets.push(`updated_at = $${params.length}`);
  params.push(req.params.id);

  await pool.query(`UPDATE produtos SET ${sets.join(", ")} WHERE id = $${params.length}`, params);
  if (mudouConteudo) await voltarParaAnalise(req.params.id);
  const { rows: depois } = await pool.query(`SELECT status FROM produtos WHERE id = $1`, [req.params.id]);
  res.json({ id: Number(req.params.id), status: depois[0].status, voltouParaAnalise: mudouConteudo && atual.status === "publicado" });
});

router.delete("/:id", requireVendedor, async (req, res) => {
  const { rows } = await pool.query(`SELECT id FROM produtos WHERE id = $1 AND vendedor_id = $2`, [
    req.params.id,
    req.user.id,
  ]);
  if (!rows.length) return res.status(404).json({ error: "Produto não encontrado." });

  const { rows: fotos } = await pool.query(`SELECT arquivo_path FROM produto_fotos WHERE produto_id = $1`, [
    req.params.id,
  ]);
  await pool.query(`DELETE FROM produtos WHERE id = $1`, [req.params.id]);
  await Promise.all(fotos.map((f) => excluirArquivo(f.arquivo_path).catch(() => {})));
  res.status(204).end();
});

router.post("/:id/publicar", requireVendedor, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT p.id, p.titulo, p.status, p.aprovado_em, p.contrato_texto, p.peso_kg, p.volume_m3, p.quantidade_total, p.valor_diaria
     FROM produtos p WHERE p.id = $1 AND p.vendedor_id = $2`,
    [req.params.id, req.user.id]
  );
  if (!rows.length) return res.status(404).json({ error: "Produto não encontrado." });
  const produto = rows[0];

  if (!produto.titulo || produto.titulo === "Novo produto") {
    return res.status(400).json({ error: "Preencha o título do produto antes de publicar." });
  }
  if (produto.peso_kg == null || produto.volume_m3 == null || produto.quantidade_total == null || produto.valor_diaria == null) {
    return res.status(400).json({ error: "Preencha peso, volume, quantidade em estoque e valor da diária antes de publicar." });
  }

  const { rows: fotos } = await pool.query(`SELECT count(*) FROM produto_fotos WHERE produto_id = $1`, [
    req.params.id,
  ]);
  const totalFotos = Number(fotos[0].count);
  if (totalFotos < 3) return res.status(400).json({ error: "Envie pelo menos 3 fotos antes de publicar." });
  if (totalFotos > 10) return res.status(400).json({ error: "No máximo 10 fotos por produto." });
  if (!produto.contrato_texto || !produto.contrato_texto.trim()) {
    return res.status(400).json({ error: "Preencha o contrato de locação antes de publicar." });
  }

  if (produto.status === "publicado" || produto.status === "em_analise") {
    return res.json({ id: Number(req.params.id), status: produto.status });
  }
  // Já aprovado e sem mudança de conteúdo desde então (ex.: estava pausado) volta direto;
  // o resto espera a aprovação do admin.
  const novoStatus = produto.aprovado_em != null ? "publicado" : "em_analise";
  await pool.query(`UPDATE produtos SET status = $2, motivo_reprovacao = NULL, updated_at = $3 WHERE id = $1`, [
    req.params.id,
    novoStatus,
    Date.now(),
  ]);
  res.json({ id: Number(req.params.id), status: novoStatus });
});

router.post("/:id/pausar", requireVendedor, async (req, res) => {
  const { rows } = await pool.query(
    `UPDATE produtos SET status = 'pausado', updated_at = $2
     WHERE id = $1 AND vendedor_id = $3 AND status IN ('publicado','em_analise') RETURNING id`,
    [req.params.id, Date.now(), req.user.id]
  );
  if (!rows.length) return res.status(404).json({ error: "Produto não encontrado ou não está publicado." });
  res.json({ id: rows[0].id, status: "pausado" });
});

// ---------- IA (descrição e contrato a partir das fotos) ----------

router.post("/:id/gerar-descricao", requireVendedor, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT p.id, c.nome AS categoria_nome FROM produtos p JOIN categorias c ON c.id = p.categoria_id WHERE p.id = $1 AND p.vendedor_id = $2`,
    [req.params.id, req.user.id]
  );
  if (!rows.length) return res.status(404).json({ error: "Produto não encontrado." });

  const { rows: fotos } = await pool.query(
    `SELECT arquivo_path FROM produto_fotos WHERE produto_id = $1 ORDER BY capa DESC, ordem`,
    [req.params.id]
  );
  if (!fotos.length) return res.status(400).json({ error: "Envie pelo menos uma foto antes de gerar a descrição." });

  try {
    const fotosBase64 = await Promise.all(fotos.map((f) => lerComoDataUrl(f.arquivo_path)));
    const resultado = await gerarDescricao({ fotosBase64, categoriaNome: rows[0].categoria_nome });
    res.json(resultado);
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message || "Falha ao gerar descrição." });
  }
});

router.post("/:id/gerar-contrato", requireVendedor, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT p.id, p.titulo, p.peso_kg, p.volume_m3, c.nome AS categoria_nome
     FROM produtos p JOIN categorias c ON c.id = p.categoria_id WHERE p.id = $1 AND p.vendedor_id = $2`,
    [req.params.id, req.user.id]
  );
  if (!rows.length) return res.status(404).json({ error: "Produto não encontrado." });

  const { rows: fotos } = await pool.query(
    `SELECT arquivo_path FROM produto_fotos WHERE produto_id = $1 ORDER BY capa DESC, ordem`,
    [req.params.id]
  );
  if (!fotos.length) return res.status(400).json({ error: "Envie pelo menos uma foto antes de gerar o contrato." });

  try {
    const fotosBase64 = await Promise.all(fotos.map((f) => lerComoDataUrl(f.arquivo_path)));
    const produto = rows[0];
    const resultado = await gerarContrato({
      fotosBase64,
      titulo: produto.titulo,
      categoriaNome: produto.categoria_nome,
      pesoKg: produto.peso_kg,
      volumeM3: produto.volume_m3,
    });
    res.json(resultado);
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message || "Falha ao gerar contrato." });
  }
});

// ---------- Fotos e vídeo ----------

router.post("/:id/fotos", requireVendedor, uploadFotos.array("fotos", 10), async (req, res) => {
  const { rows } = await pool.query(`SELECT id FROM produtos WHERE id = $1 AND vendedor_id = $2`, [
    req.params.id,
    req.user.id,
  ]);
  if (!rows.length) return res.status(404).json({ error: "Produto não encontrado." });
  if (!req.files?.length) return res.status(400).json({ error: "Envie ao menos uma foto." });

  const { rows: existentes } = await pool.query(`SELECT count(*) FROM produto_fotos WHERE produto_id = $1`, [
    req.params.id,
  ]);
  if (Number(existentes[0].count) + req.files.length > 10) {
    return res.status(400).json({ error: "No máximo 10 fotos por produto." });
  }

  const salvas = [];
  for (const file of req.files) {
    const { path: arquivoPath } = await salvarArquivo({
      buffer: file.buffer,
      mimetype: file.mimetype,
      pasta: `produtos/${req.params.id}`,
    });
    const { rows: inserida } = await pool.query(
      `INSERT INTO produto_fotos (produto_id, arquivo_path, ordem) VALUES ($1,$2,
         (SELECT COALESCE(MAX(ordem),-1)+1 FROM produto_fotos WHERE produto_id = $1))
       RETURNING id, arquivo_path, ordem, capa`,
      [req.params.id, arquivoPath]
    );
    salvas.push(inserida[0]);
  }
  await voltarParaAnalise(req.params.id);
  res.status(201).json(salvas.map((f) => ({ id: f.id, path: f.arquivo_path, capa: f.capa })));
});

router.delete("/:id/fotos/:fotoId", requireVendedor, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT pf.id, pf.arquivo_path FROM produto_fotos pf
     JOIN produtos p ON p.id = pf.produto_id
     WHERE pf.id = $1 AND pf.produto_id = $2 AND p.vendedor_id = $3`,
    [req.params.fotoId, req.params.id, req.user.id]
  );
  if (!rows.length) return res.status(404).json({ error: "Foto não encontrada." });
  await pool.query(`DELETE FROM produto_fotos WHERE id = $1`, [req.params.fotoId]);
  await excluirArquivo(rows[0].arquivo_path).catch(() => {});
  await voltarParaAnalise(req.params.id);
  res.status(204).end();
});

router.post("/:id/video", requireVendedor, uploadVideo.single("video"), async (req, res) => {
  const { rows } = await pool.query(`SELECT id, video_path FROM produtos WHERE id = $1 AND vendedor_id = $2`, [
    req.params.id,
    req.user.id,
  ]);
  if (!rows.length) return res.status(404).json({ error: "Produto não encontrado." });
  if (!req.file) return res.status(400).json({ error: "Envie um arquivo de vídeo." });

  const { path: videoPath } = await salvarArquivo({
    buffer: req.file.buffer,
    mimetype: req.file.mimetype,
    pasta: `produtos/${req.params.id}`,
  });
  if (rows[0].video_path) await excluirArquivo(rows[0].video_path).catch(() => {});
  await pool.query(`UPDATE produtos SET video_path = $2, updated_at = $3 WHERE id = $1`, [
    req.params.id,
    videoPath,
    Date.now(),
  ]);
  await voltarParaAnalise(req.params.id);
  res.json({ videoPath });
});

// ---------- Admin ----------

router.get("/admin/todos", requireAdmin, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT p.id, p.titulo, p.status, v.nome_fantasia AS vendedor_nome, c.nome AS categoria_nome
     FROM produtos p JOIN vendedores v ON v.id = p.vendedor_id JOIN categorias c ON c.id = p.categoria_id
     ORDER BY p.updated_at DESC`
  );
  res.json(rows);
});

// Fila de aprovação: produtos 'em_analise' (padrão), 'publicado' ou 'reprovado'.
router.get("/admin/analise", requireAdmin, async (req, res) => {
  const status = ["em_analise", "publicado", "reprovado"].includes(req.query.status) ? req.query.status : "em_analise";
  const { rows } = await pool.query(
    `SELECT p.*, c.nome AS categoria_nome, v.nome_fantasia AS vendedor_nome, v.telefone AS vendedor_telefone
     FROM produtos p JOIN vendedores v ON v.id = p.vendedor_id JOIN categorias c ON c.id = p.categoria_id
     WHERE p.status = $1 ORDER BY p.updated_at ${status === "em_analise" ? "ASC" : "DESC"} LIMIT 200`,
    [status]
  );
  const ids = rows.map((p) => p.id);
  const { rows: fotos } = ids.length
    ? await pool.query(
        `SELECT id, produto_id, arquivo_path FROM produto_fotos WHERE produto_id = ANY($1::int[]) ORDER BY capa DESC, ordem`,
        [ids]
      )
    : { rows: [] };
  const { rows: contagem } = await pool.query(`SELECT count(*) FROM produtos WHERE status = 'em_analise'`);
  res.json({
    aguardando: Number(contagem[0].count),
    produtos: rows.map((p) => ({
      id: p.id,
      titulo: p.titulo,
      descricao: p.descricao || "",
      status: p.status,
      categoriaNome: p.categoria_nome,
      vendedorNome: p.vendedor_nome,
      vendedorTelefone: p.vendedor_telefone,
      valorDiaria: Number(p.valor_diaria),
      quantidadeTotal: p.quantidade_total,
      contratoTexto: p.contrato_texto || "",
      motivoReprovacao: p.motivo_reprovacao || null,
      videoPath: p.video_path,
      enviadoEm: Number(p.updated_at),
      fotos: fotos.filter((f) => f.produto_id === p.id).map((f) => ({ id: f.id, path: f.arquivo_path })),
    })),
  });
});

router.post("/admin/:id/aprovar", requireAdmin, async (req, res) => {
  const agora = Date.now();
  const { rows } = await pool.query(
    `UPDATE produtos SET status = 'publicado', aprovado_em = $2, motivo_reprovacao = NULL, updated_at = $2
     WHERE id = $1 AND status IN ('em_analise','reprovado') RETURNING id`,
    [req.params.id, agora]
  );
  if (!rows.length) return res.status(404).json({ error: "Produto não encontrado ou não está aguardando aprovação." });
  res.json({ id: rows[0].id, status: "publicado" });
});

// Reprova um produto em análise ou tira do ar um já publicado — o motivo aparece pro fornecedor.
router.post("/admin/:id/reprovar", requireAdmin, async (req, res) => {
  const motivo = String(req.body?.motivo || "").trim();
  if (!motivo) return res.status(400).json({ error: "Escreva o motivo — o fornecedor vai ver." });
  const { rows } = await pool.query(
    `UPDATE produtos SET status = 'reprovado', aprovado_em = NULL, motivo_reprovacao = $2, updated_at = $3
     WHERE id = $1 AND status IN ('em_analise','publicado','pausado') RETURNING id`,
    [req.params.id, motivo.slice(0, 500), Date.now()]
  );
  if (!rows.length) return res.status(404).json({ error: "Produto não encontrado." });
  res.json({ id: rows[0].id, status: "reprovado" });
});

export default router;
