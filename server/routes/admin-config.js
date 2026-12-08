import { Router } from "express";
import { pool } from "../db.js";
import { requireAdmin } from "../auth.js";
import { capacidadesDaConfig, VEICULOS } from "../entregas.js";
import { provedoresDisponiveis } from "../providers/pagamento.js";

const router = Router();

function rowToConfig(r) {
  return {
    comissaoPercentual: Number(r.comissao_percentual),
    freteTaxaBase: Number(r.frete_taxa_base),
    freteTaxaPorKm: Number(r.frete_taxa_por_km),
    freteTaxaPorKg: Number(r.frete_taxa_por_kg),
    freteTaxaPorM3: Number(r.frete_taxa_por_m3),
    plataformaRazaoSocial: r.plataforma_razao_social || "",
    plataformaCnpj: r.plataforma_cnpj || "",
    plataformaEndereco: r.plataforma_endereco || "",
    freteComissaoPercentual: Number(r.frete_comissao_percentual ?? 15),
    veiculosCapacidade: capacidadesDaConfig(r),
    asaasPixAPartirDe: Number(r.asaas_pix_a_partir_de ?? 160),
    asaasCartaoAPartirDe: Number(r.asaas_cartao_a_partir_de ?? 50),
  };
}

router.get("/", requireAdmin, async (req, res) => {
  const { rows } = await pool.query(`SELECT * FROM configuracoes WHERE id = 1`);
  res.json(rowToConfig(rows[0]));
});

router.get("/publicas", async (req, res) => {
  const { rows } = await pool.query(`SELECT * FROM configuracoes WHERE id = 1`);
  const c = rowToConfig(rows[0]);
  const paymentProvider = process.env.PAYMENT_PROVIDER || "simulado";
  res.json({
    comissaoPercentual: c.comissaoPercentual,
    freteComissaoPercentual: c.freteComissaoPercentual,
    plataforma: {
      razaoSocial: c.plataformaRazaoSocial,
      cnpj: c.plataformaCnpj,
      endereco: c.plataformaEndereco,
    },
    paymentProvider,
    mercadoPagoPublicKey: paymentProvider === "simulado" ? "" : process.env.MERCADOPAGO_PUBLIC_KEY || "",
    // Mesma regra do servidor (pagamento.js), pro checkout mostrar o formulário certo de cartão.
    recebimento: {
      cortes: { pix: c.asaasPixAPartirDe, cartao: c.asaasCartaoAPartirDe },
      disponiveis: provedoresDisponiveis(),
    },
  });
});

router.patch("/", requireAdmin, async (req, res) => {
  const campos = {
    comissaoPercentual: "comissao_percentual",
    freteTaxaBase: "frete_taxa_base",
    freteTaxaPorKm: "frete_taxa_por_km",
    freteTaxaPorKg: "frete_taxa_por_kg",
    freteTaxaPorM3: "frete_taxa_por_m3",
    plataformaRazaoSocial: "plataforma_razao_social",
    plataformaCnpj: "plataforma_cnpj",
    plataformaEndereco: "plataforma_endereco",
    freteComissaoPercentual: "frete_comissao_percentual",
    asaasPixAPartirDe: "asaas_pix_a_partir_de",
    asaasCartaoAPartirDe: "asaas_cartao_a_partir_de",
  };
  const sets = [];
  const params = [];
  for (const [key, coluna] of Object.entries(campos)) {
    if (req.body?.[key] !== undefined) {
      params.push(req.body[key]);
      sets.push(`${coluna} = $${params.length}`);
    }
  }
  if (req.body?.veiculosCapacidade !== undefined) {
    const cap = {};
    for (const v of VEICULOS) {
      const c = req.body.veiculosCapacidade?.[v] || {};
      cap[v] = { pesoKg: Number(c.pesoKg) || 0, volumeM3: Number(c.volumeM3) || 0 };
    }
    params.push(JSON.stringify(cap));
    sets.push(`veiculos_capacidade = $${params.length}`);
  }
  if (!sets.length) return res.status(400).json({ error: "Nenhum campo para atualizar." });
  await pool.query(`UPDATE configuracoes SET ${sets.join(", ")} WHERE id = 1`, params);
  const { rows } = await pool.query(`SELECT * FROM configuracoes WHERE id = 1`);
  res.json(rowToConfig(rows[0]));
});

export default router;
