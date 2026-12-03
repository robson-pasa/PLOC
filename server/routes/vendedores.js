import { Router } from "express";
import { pool } from "../db.js";
import { requireAdmin, requireVendedor, requireVendedorDonoOuAdmin } from "../auth.js";
import { geocodificarEndereco } from "../frete.js";

const router = Router();

router.get("/", async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, nome_fantasia FROM vendedores WHERE status = 'aprovado' ORDER BY nome_fantasia`
  );
  res.json(rows.map((r) => ({ id: r.id, nomeFantasia: r.nome_fantasia })));
});

router.get("/admin", requireAdmin, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, nome_fantasia, cpf_cnpj, email, telefone, endereco_retirada, endereco_lat, endereco_lng,
            raio_entrega_km, horario_funcionamento, chave_pix, chave_pix_tipo, status, created_at
     FROM vendedores ORDER BY CASE status WHEN 'pendente' THEN 0 ELSE 1 END, created_at DESC`
  );
  res.json(
    rows.map((r) => ({
      id: r.id,
      nomeFantasia: r.nome_fantasia,
      cpfCnpj: r.cpf_cnpj,
      email: r.email,
      telefone: r.telefone,
      enderecoRetirada: r.endereco_retirada,
      enderecoLat: r.endereco_lat,
      enderecoLng: r.endereco_lng,
      raioEntregaKm: r.raio_entrega_km ? Number(r.raio_entrega_km) : null,
      horarioFuncionamento: r.horario_funcionamento,
      chavePix: r.chave_pix,
      chavePixTipo: r.chave_pix_tipo,
      status: r.status,
      createdAt: Number(r.created_at),
    }))
  );
});

router.get("/me", requireVendedor, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, nome_fantasia, cpf_cnpj, email, telefone, endereco_retirada, endereco_lat, endereco_lng, endereco_bairro, raio_entrega_km, chave_pix, chave_pix_tipo, horario_funcionamento, status
     FROM vendedores WHERE id = $1`,
    [req.user.id]
  );
  if (!rows.length) return res.status(404).json({ error: "Vendedor não encontrado." });
  const v = rows[0];
  res.json({
    id: v.id,
    nomeFantasia: v.nome_fantasia,
    cpfCnpj: v.cpf_cnpj,
    email: v.email,
    telefone: v.telefone,
    enderecoRetirada: v.endereco_retirada,
    enderecoLat: v.endereco_lat,
    enderecoLng: v.endereco_lng,
    enderecoBairro: v.endereco_bairro,
    raioEntregaKm: v.raio_entrega_km ? Number(v.raio_entrega_km) : null,
    chavePix: v.chave_pix,
    chavePixTipo: v.chave_pix_tipo,
    horarioFuncionamento: v.horario_funcionamento,
    status: v.status,
  });
});

router.get("/:id", async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, nome_fantasia, endereco_retirada, horario_funcionamento FROM vendedores WHERE id = $1 AND status = 'aprovado'`,
    [req.params.id]
  );
  if (!rows.length) return res.status(404).json({ error: "Vendedor não encontrado." });
  const v = rows[0];
  res.json({
    id: v.id,
    nomeFantasia: v.nome_fantasia,
    enderecoRetirada: v.endereco_retirada,
    horarioFuncionamento: v.horario_funcionamento,
  });
});

// CPF (11) ou CNPJ (14) com dígitos verificadores corretos.
export function cpfCnpjValido(valor) {
  const d = String(valor || "").replace(/\D/g, "");
  if (!/^(\d{11}|\d{14})$/.test(d) || /^(\d)\1+$/.test(d)) return false;
  const dv = (base, pesos) => {
    const soma = pesos.reduce((s, p, i) => s + Number(base[i]) * p, 0);
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  if (d.length === 11) {
    const p1 = [10, 9, 8, 7, 6, 5, 4, 3, 2];
    const p2 = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
    return dv(d, p1) === Number(d[9]) && dv(d, p2) === Number(d[10]);
  }
  const p1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const p2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  return dv(d, p1) === Number(d[12]) && dv(d, p2) === Number(d[13]);
}

function horarioFuncionamentoValido(horario) {
  if (!Array.isArray(horario) || horario.length !== 7) return false;
  const horaValida = /^([01]\d|2[0-3]):[0-5]\d$/;
  return horario.every(
    (d) =>
      d &&
      typeof d.ativo === "boolean" &&
      (!d.ativo || (horaValida.test(d.inicio) && horaValida.test(d.fim) && d.inicio < d.fim))
  );
}

router.patch("/:id", requireVendedorDonoOuAdmin, async (req, res) => {
  const {
    nomeFantasia,
    telefone,
    enderecoRetirada,
    enderecoRetiradaLat,
    enderecoRetiradaLng,
    enderecoRetiradaBairro,
    raioEntregaKm,
    chavePix,
    chavePixTipo,
    horarioFuncionamento,
    cpfCnpj,
  } = req.body || {};
  const sets = [];
  const params = [];

  // CPF/CNPJ só o admin muda: é com ele que o repasse confere o dono da chave PIX.
  if (cpfCnpj !== undefined) {
    if (req.user.role !== "admin") return res.status(403).json({ error: "Para alterar o CPF/CNPJ, fale com a PLOC." });
    if (!cpfCnpjValido(cpfCnpj)) return res.status(400).json({ error: "CPF/CNPJ inválido — confira os números." });
    params.push(String(cpfCnpj).trim());
    sets.push(`cpf_cnpj = $${params.length}`);
  }

  if (nomeFantasia !== undefined) {
    params.push(nomeFantasia);
    sets.push(`nome_fantasia = $${params.length}`);
  }
  if (telefone !== undefined) {
    params.push(telefone);
    sets.push(`telefone = $${params.length}`);
  }
  if (raioEntregaKm !== undefined) {
    params.push(raioEntregaKm === "" || raioEntregaKm === null ? null : raioEntregaKm);
    sets.push(`raio_entrega_km = $${params.length}`);
  }
  if (chavePix !== undefined) {
    params.push(chavePix);
    sets.push(`chave_pix = $${params.length}`);
  }
  if (chavePixTipo !== undefined) {
    params.push(chavePixTipo || null);
    sets.push(`chave_pix_tipo = $${params.length}`);
  }
  if (horarioFuncionamento !== undefined) {
    if (horarioFuncionamento !== null && !horarioFuncionamentoValido(horarioFuncionamento)) {
      return res.status(400).json({ error: "Horário de funcionamento inválido." });
    }
    params.push(horarioFuncionamento === null ? null : JSON.stringify(horarioFuncionamento));
    sets.push(`horario_funcionamento = $${params.length}`);
  }
  if (enderecoRetirada !== undefined) {
    params.push(enderecoRetirada);
    sets.push(`endereco_retirada = $${params.length}`);
    let geo = null;
    let bairro = enderecoRetiradaBairro || null;
    if (enderecoRetiradaLat != null && enderecoRetiradaLng != null) {
      geo = { lat: Number(enderecoRetiradaLat), lng: Number(enderecoRetiradaLng) };
    } else {
      try {
        geo = await geocodificarEndereco(enderecoRetirada);
        bairro = bairro || geo?.bairro;
      } catch {
        /* geocodificação best-effort */
      }
    }
    if (geo) {
      params.push(geo.lat);
      sets.push(`endereco_lat = $${params.length}`);
      params.push(geo.lng);
      sets.push(`endereco_lng = $${params.length}`);
    }
    params.push(bairro);
    sets.push(`endereco_bairro = $${params.length}`);
  }

  if (!sets.length) return res.status(400).json({ error: "Nenhum campo para atualizar." });
  params.push(Date.now());
  sets.push(`updated_at = $${params.length}`);
  params.push(req.params.id);

  const { rows } = await pool.query(
    `UPDATE vendedores SET ${sets.join(", ")} WHERE id = $${params.length} RETURNING id`,
    params
  );
  if (!rows.length) return res.status(404).json({ error: "Vendedor não encontrado." });
  res.json({ id: rows[0].id });
});

async function mudarStatus(req, res, novoStatus) {
  const { rows } = await pool.query(
    `UPDATE vendedores SET status = $2, updated_at = $3 WHERE id = $1 RETURNING id, status`,
    [req.params.id, novoStatus, Date.now()]
  );
  if (!rows.length) return res.status(404).json({ error: "Vendedor não encontrado." });
  res.json(rows[0]);
}

router.post("/:id/aprovar", requireAdmin, (req, res) => mudarStatus(req, res, "aprovado"));
router.post("/:id/rejeitar", requireAdmin, (req, res) => mudarStatus(req, res, "rejeitado"));
router.post("/:id/suspender", requireAdmin, (req, res) => mudarStatus(req, res, "suspenso"));
router.post("/:id/reativar", requireAdmin, (req, res) => mudarStatus(req, res, "aprovado"));

export default router;
