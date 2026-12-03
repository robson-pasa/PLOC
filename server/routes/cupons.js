import { Router } from "express";
import { pool } from "../db.js";
import { requireAdmin } from "../auth.js";
import { gerarCodigo, descricaoDoCupom } from "../cupons.js";

const router = Router();

function rowToCupom(r) {
  return {
    id: r.id,
    codigo: r.codigo,
    descricao: r.descricao || "",
    tipo: r.tipo,
    valor: Number(r.valor),
    resumo: descricaoDoCupom(r),
    uso: r.uso,
    repassarFornecedor: r.repassar_fornecedor,
    ativo: r.ativo,
    revogadoEm: r.revogado_em ? Number(r.revogado_em) : null,
    criadoEm: Number(r.created_at),
    pedidosPagos: Number(r.pedidos_pagos || 0),
    descontoConcedido: Number(r.desconto_concedido || 0),
    reservado: !!r.reservado,
  };
}

const SQL_LISTA = `
  SELECT c.*,
    (SELECT count(*) FROM pedidos p WHERE p.cupom_id = c.id AND p.status = 'pago') AS pedidos_pagos,
    (SELECT COALESCE(SUM(p.desconto_valor), 0) FROM pedidos p WHERE p.cupom_id = c.id AND p.status = 'pago') AS desconto_concedido,
    EXISTS (SELECT 1 FROM pedidos p WHERE p.cupom_id = c.id AND p.status = 'aguardando_pagamento'
              AND p.reservado_expira_em > $1) AS reservado
  FROM cupons c`;

router.get("/admin", requireAdmin, async (req, res) => {
  const { rows } = await pool.query(`${SQL_LISTA} ORDER BY c.created_at DESC`, [Date.now()]);
  res.json(rows.map(rowToCupom));
});

router.post("/admin", requireAdmin, async (req, res) => {
  const { prefixo, descricao, tipo, valor, uso, repassarFornecedor } = req.body || {};
  const v = Number(valor);
  if (!["percentual", "valor"].includes(tipo)) return res.status(400).json({ error: "Escolha desconto em % ou em R$." });
  if (!(v > 0)) return res.status(400).json({ error: "Informe o valor do desconto." });
  if (tipo === "percentual" && v > 100) return res.status(400).json({ error: "O percentual vai até 100%." });
  if (!["unico", "continuo"].includes(uso)) return res.status(400).json({ error: "Escolha uso único ou contínuo." });

  // Código aleatório; em caso (raríssimo) de repetir, gera outro.
  for (let tentativa = 0; tentativa < 5; tentativa++) {
    try {
      const { rows } = await pool.query(
        `INSERT INTO cupons (codigo, descricao, tipo, valor, uso, repassar_fornecedor, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [gerarCodigo(prefixo), String(descricao || "").trim() || null, tipo, v, uso, !!repassarFornecedor, Date.now()]
      );
      return res.status(201).json(rowToCupom(rows[0]));
    } catch (err) {
      if (err.code !== "23505") throw err;
    }
  }
  res.status(500).json({ error: "Não foi possível gerar um código único — tente de novo." });
});

router.post("/admin/:id/revogar", requireAdmin, async (req, res) => {
  const { rows } = await pool.query(
    `UPDATE cupons SET ativo = false, revogado_em = $2 WHERE id = $1 RETURNING id`,
    [req.params.id, Date.now()]
  );
  if (!rows.length) return res.status(404).json({ error: "Cupom não encontrado." });
  res.json({ id: rows[0].id, ativo: false });
});

router.post("/admin/:id/reativar", requireAdmin, async (req, res) => {
  const { rows } = await pool.query(`UPDATE cupons SET ativo = true, revogado_em = NULL WHERE id = $1 RETURNING id`, [
    req.params.id,
  ]);
  if (!rows.length) return res.status(404).json({ error: "Cupom não encontrado." });
  res.json({ id: rows[0].id, ativo: true });
});

// Apagar só cupom que nenhum pedido usou; usado, só revoga (o histórico dos pedidos aponta pra ele).
router.delete("/admin/:id", requireAdmin, async (req, res) => {
  const { rows: usos } = await pool.query(`SELECT 1 FROM pedidos WHERE cupom_id = $1 LIMIT 1`, [req.params.id]);
  if (usos.length) return res.status(409).json({ error: "Este cupom já foi usado em pedido — revogue em vez de apagar." });
  const { rowCount } = await pool.query(`DELETE FROM cupons WHERE id = $1`, [req.params.id]);
  if (!rowCount) return res.status(404).json({ error: "Cupom não encontrado." });
  res.status(204).end();
});

export default router;
