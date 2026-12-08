import { Router } from "express";
import { pool } from "../db.js";
import { requireAdmin } from "../auth.js";
import * as repasse from "../providers/repasse.js";
import { CATEGORIAS, periodoEmMs, resultado, contas, fluxoDeCaixa, extrato, completarValoresLiquidos } from "../financeiro.js";

const router = Router();
router.use(requireAdmin);

function periodo(req) {
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const de = req.query.de || `${hoje.slice(0, 7)}-01`;
  const ate = req.query.ate || hoje;
  return { de, ate, ...periodoEmMs(de, ate) };
}

router.get("/resumo", async (req, res) => {
  try {
    const p = periodo(req);
    // Pagamentos aprovados antes desta versão ainda sem o valor líquido: completa aos poucos.
    await completarValoresLiquidos(15).catch(() => {});
    const [res1, res2, fluxo] = await Promise.all([resultado(p.inicio, p.fim), contas(), fluxoDeCaixa(p.inicio, p.fim)]);
    let saldoAsaas = null;
    if (repasse.PROVIDER === "asaas") {
      saldoAsaas = await repasse
        .consultarSaldo()
        .then((s) => s.saldoCentavos / 100)
        .catch(() => null);
    }
    res.json({ periodo: { de: p.de, ate: p.ate }, resultado: res1, contas: { ...res2, saldoAsaas }, fluxo });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || "Não foi possível montar o financeiro." });
  }
});

// Extrato em CSV (separador ";" e vírgula decimal, como o Excel em português abre).
router.get("/extrato.csv", async (req, res) => {
  try {
    const p = periodo(req);
    const linhas = await extrato(p.inicio, p.fim);
    const num = (v) => (v == null ? "" : String(v.toFixed(2)).replace(".", ","));
    const texto = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const nomesConta = { mercadopago: "Mercado Pago", asaas: "Asaas", outra: "Outra/por fora" };
    const csv = [
      ["Data", "Conta", "Tipo", "Descrição", "Valor bruto", "Taxa", "Valor no caixa"].join(";"),
      ...linhas.map((m) =>
        [
          new Date(m.em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }),
          nomesConta[m.conta] || m.conta,
          texto(m.tipo),
          texto(m.descricao),
          num(m.bruto),
          num(m.taxa),
          num(m.valor),
        ].join(";")
      ),
    ].join("\r\n");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="ploc-extrato-${p.de}-a-${p.ate}.csv"`);
    res.send("﻿" + csv); // BOM: acentos certos no Excel
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// ---------- Lançamentos manuais ----------

router.get("/lancamentos", async (req, res) => {
  const p = periodo(req);
  const { rows } = await pool.query(`SELECT * FROM lancamentos WHERE data BETWEEN $1 AND $2 ORDER BY data DESC, id DESC`, [p.inicio, p.fim]);
  res.json({
    categorias: CATEGORIAS,
    lancamentos: rows.map((l) => ({
      id: l.id,
      data: Number(l.data),
      tipo: l.tipo,
      conta: l.conta,
      contaDestino: l.conta_destino,
      categoria: l.categoria,
      descricao: l.descricao || "",
      valor: Number(l.valor),
    })),
  });
});

router.post("/lancamentos", async (req, res) => {
  const { data, tipo, conta, contaDestino, categoria, descricao, valor } = req.body || {};
  const contas = ["mercadopago", "asaas", "outra"];
  if (!CATEGORIAS[tipo]) return res.status(400).json({ error: "Tipo inválido." });
  if (!CATEGORIAS[tipo].includes(categoria)) return res.status(400).json({ error: "Categoria inválida." });
  if (!contas.includes(conta)) return res.status(400).json({ error: "Conta inválida." });
  if (tipo === "transferencia" && (!contas.includes(contaDestino) || contaDestino === conta)) {
    return res.status(400).json({ error: "Escolha a conta de destino (diferente da de origem)." });
  }
  const v = Number(valor);
  if (!(v > 0)) return res.status(400).json({ error: "Informe o valor." });
  const quando = new Date(`${data}T12:00:00-03:00`).getTime();
  if (!Number.isFinite(quando)) return res.status(400).json({ error: "Data inválida." });
  const { rows } = await pool.query(
    `INSERT INTO lancamentos (data, tipo, conta, conta_destino, categoria, descricao, valor, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [quando, tipo, conta, tipo === "transferencia" ? contaDestino : null, categoria, String(descricao || "").trim() || null, v, Date.now()]
  );
  res.status(201).json({ id: rows[0].id });
});

router.delete("/lancamentos/:id", async (req, res) => {
  const { rowCount } = await pool.query(`DELETE FROM lancamentos WHERE id = $1`, [req.params.id]);
  if (!rowCount) return res.status(404).json({ error: "Lançamento não encontrado." });
  res.status(204).end();
});

export default router;
