import { Router } from "express";
import { pool } from "../db.js";
import { requireAdmin } from "../auth.js";

const router = Router();

router.get("/", async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, nome, ordem FROM categorias WHERE ativo = true ORDER BY ordem, nome`
  );
  res.json(rows);
});

router.get("/admin", requireAdmin, async (req, res) => {
  const { rows } = await pool.query(`SELECT id, nome, ativo, ordem FROM categorias ORDER BY ordem, nome`);
  res.json(rows);
});

router.post("/", requireAdmin, async (req, res) => {
  const { nome, ordem } = req.body || {};
  if (!nome || !nome.trim()) return res.status(400).json({ error: "Informe o nome da categoria." });
  try {
    const { rows } = await pool.query(
      `INSERT INTO categorias (nome, ordem) VALUES ($1, $2) RETURNING id, nome, ativo, ordem`,
      [nome.trim(), ordem || 0]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === "23505") return res.status(409).json({ error: "Já existe uma categoria com esse nome." });
    throw err;
  }
});

router.patch("/:id", requireAdmin, async (req, res) => {
  const { nome, ativo, ordem } = req.body || {};
  const sets = [];
  const params = [];
  if (nome !== undefined) {
    params.push(nome);
    sets.push(`nome = $${params.length}`);
  }
  if (ativo !== undefined) {
    params.push(ativo);
    sets.push(`ativo = $${params.length}`);
  }
  if (ordem !== undefined) {
    params.push(ordem);
    sets.push(`ordem = $${params.length}`);
  }
  if (!sets.length) return res.status(400).json({ error: "Nenhum campo para atualizar." });
  params.push(req.params.id);
  const { rows } = await pool.query(
    `UPDATE categorias SET ${sets.join(", ")} WHERE id = $${params.length} RETURNING id, nome, ativo, ordem`,
    params
  );
  if (!rows.length) return res.status(404).json({ error: "Categoria não encontrada." });
  res.json(rows[0]);
});

router.delete("/:id", requireAdmin, async (req, res) => {
  const { rows: emUso } = await pool.query(`SELECT count(*) FROM produtos WHERE categoria_id = $1`, [req.params.id]);
  if (Number(emUso[0].count) > 0) {
    await pool.query(`UPDATE categorias SET ativo = false WHERE id = $1`, [req.params.id]);
    return res.json({ desativada: true, motivo: "Categoria tem produtos vinculados; foi desativada em vez de excluída." });
  }
  await pool.query(`DELETE FROM categorias WHERE id = $1`, [req.params.id]);
  res.status(204).end();
});

export default router;
