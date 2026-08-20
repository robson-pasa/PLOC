import { Router } from "express";
import { pool } from "../db.js";
import { calcularFrete, geocodificarEndereco, buscarEnderecos } from "../frete.js";

const router = Router();

const FRETE_ZERO = { distanciaKm: 0, valorBase: 0, valorDistancia: 0, valorPeso: 0, valorVolume: 0, valor: 0 };

router.get("/buscar-endereco", async (req, res) => {
  const q = req.query.q;
  if (!q || q.trim().length < 5) return res.json([]);
  try {
    const resultados = await buscarEnderecos(q.trim());
    res.json(resultados);
  } catch (err) {
    res.status(502).json({ error: err.message || "Falha ao buscar endereços." });
  }
});

router.post("/calcular", async (req, res) => {
  const { itens, enderecoEntrega, enderecoLat, enderecoLng, tipoEntregaIda, tipoEntregaVolta } = req.body || {};
  if (!Array.isArray(itens) || !itens.length) {
    return res.status(400).json({ error: "Informe os itens do carrinho." });
  }

  const produtoIds = itens.map((i) => i.produtoId);
  const { rows } = await pool.query(
    `SELECT p.id, p.peso_kg, p.volume_m3, p.aceita_entrega,
            COALESCE(p.endereco_lat, v.endereco_lat) AS lat, COALESCE(p.endereco_lng, v.endereco_lng) AS lng
     FROM produtos p JOIN vendedores v ON v.id = p.vendedor_id
     WHERE p.id = ANY($1::int[]) AND p.status = 'publicado' AND v.status = 'aprovado'`,
    [produtoIds]
  );
  if (rows.length !== produtoIds.length) return res.status(404).json({ error: "Um ou mais produtos não encontrados." });

  const porId = new Map(rows.map((r) => [r.id, r]));
  if (tipoEntregaIda === "entrega" && rows.some((r) => !r.aceita_entrega)) {
    return res.status(400).json({ error: "Este vendedor não faz entrega para algum item do carrinho." });
  }

  const precisaEndereco = tipoEntregaIda === "entrega" || tipoEntregaVolta === "busca_agendada";
  let destino = null;
  if (precisaEndereco) {
    if (enderecoLat != null && enderecoLng != null) {
      destino = { lat: Number(enderecoLat), lng: Number(enderecoLng) };
    } else {
      if (!enderecoEntrega) return res.status(400).json({ error: "Informe o endereço de entrega." });
      destino = await geocodificarEndereco(enderecoEntrega);
      if (!destino) return res.status(400).json({ error: "Não foi possível localizar esse endereço." });
    }
  }

  const { rows: configRows } = await pool.query(`SELECT * FROM configuracoes WHERE id = 1`);
  const config = configRows[0];
  const primeiro = porId.get(produtoIds[0]);

  const pesoTotal = itens.reduce((s, i) => s + Number(porId.get(i.produtoId).peso_kg) * i.quantidade, 0);
  const volumeTotal = itens.reduce((s, i) => s + Number(porId.get(i.produtoId).volume_m3) * i.quantidade, 0);
  const base = { pesoKg: pesoTotal, volumeM3: volumeTotal, quantidade: 1, config };

  const freteIda =
    tipoEntregaIda === "entrega"
      ? calcularFrete({ origemLat: primeiro.lat, origemLng: primeiro.lng, destinoLat: destino.lat, destinoLng: destino.lng, ...base })
      : FRETE_ZERO;

  const freteVolta =
    tipoEntregaVolta === "busca_agendada"
      ? calcularFrete({ origemLat: primeiro.lat, origemLng: primeiro.lng, destinoLat: destino?.lat, destinoLng: destino?.lng, ...base })
      : FRETE_ZERO;

  res.json({
    distanciaKm: destino ? freteIda.distanciaKm || freteVolta.distanciaKm : 0,
    ida: freteIda,
    volta: freteVolta,
    valorFreteIda: freteIda.valor,
    valorFreteVolta: freteVolta.valor,
    valorFreteTotal: Math.round((freteIda.valor + freteVolta.valor) * 100) / 100,
  });
});

export default router;
