import { Router } from "express";
import { pool } from "../db.js";
import { requireAdmin } from "../auth.js";
import { MODELOS_CONTRATO, modeloPadraoDaCategoria } from "../contratosModelo.js";

const router = Router();

function rowToCategoria(r) {
  return { id: r.id, nome: r.nome, ativo: r.ativo, ordem: r.ordem, modeloContrato: r.modelo_contrato || "nenhum" };
}

router.get("/", async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, nome, ordem, modelo_contrato FROM categorias WHERE ativo = true ORDER BY ordem, nome`
  );
  res.json(rows.map((r) => ({ id: r.id, nome: r.nome, ordem: r.ordem, modeloContrato: r.modelo_contrato || "nenhum" })));
});

// Contratos-padrão disponíveis pra ligar a uma categoria.
router.get("/modelos-contrato", (req, res) => {
  res.json([...Object.entries(MODELOS_CONTRATO).map(([id, nome]) => ({ id, nome })), { id: "nenhum", nome: "Nenhum (só o contrato do fornecedor)" }]);
});

router.get("/admin", requireAdmin, async (req, res) => {
  const { rows } = await pool.query(`SELECT id, nome, ativo, ordem, modelo_contrato FROM categorias ORDER BY ordem, nome`);
  res.json(rows.map(rowToCategoria));
});

router.post("/", requireAdmin, async (req, res) => {
  const { nome, ordem } = req.body || {};
  if (!nome || !nome.trim()) return res.status(400).json({ error: "Informe o nome da categoria." });
  try {
    const { rows } = await pool.query(
      `INSERT INTO categorias (nome, ordem, modelo_contrato) VALUES ($1, $2, $3) RETURNING id, nome, ativo, ordem, modelo_contrato`,
      [nome.trim(), ordem || 0, modeloPadraoDaCategoria(nome)]
    );
    res.status(201).json(rowToCategoria(rows[0]));
  } catch (err) {
    if (err.code === "23505") return res.status(409).json({ error: "Já existe uma categoria com esse nome." });
    throw err;
  }
});

router.patch("/:id", requireAdmin, async (req, res) => {
  const { nome, ativo, ordem, modeloContrato } = req.body || {};
  const sets = [];
  const params = [];
  if (modeloContrato !== undefined) {
    if (modeloContrato !== "nenhum" && !MODELOS_CONTRATO[modeloContrato]) {
      return res.status(400).json({ error: "Modelo de contrato inválido." });
    }
    params.push(modeloContrato);
    sets.push(`modelo_contrato = $${params.length}`);
  }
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
    `UPDATE categorias SET ${sets.join(", ")} WHERE id = $${params.length} RETURNING id, nome, ativo, ordem, modelo_contrato`,
    params
  );
  if (!rows.length) return res.status(404).json({ error: "Categoria não encontrada." });
  res.json(rowToCategoria(rows[0]));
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
