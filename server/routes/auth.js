import { Router } from "express";
import { pool } from "../db.js";
import { checkAdminLogin, signToken, hashPassword, comparePassword } from "../auth.js";
import { geocodificarEndereco } from "../frete.js";
import { montarContratoPlataforma } from "../contrato.js";
import * as sms from "../providers/sms.js";

const router = Router();

// ---------- Login unificado admin + vendedor ----------

router.post("/login", async (req, res) => {
  const { email, senha } = req.body || {};
  if (!email || !senha) return res.status(400).json({ error: "Informe email e senha." });

  if (checkAdminLogin(email, senha)) {
    return res.json({ token: signToken({ role: "admin" }), role: "admin" });
  }

  const { rows } = await pool.query(
    `SELECT id, senha_hash, status FROM vendedores WHERE lower(email) = lower($1)`,
    [email]
  );
  const vendedor = rows[0];
  if (!vendedor) {
    // Não é fornecedor: tenta entregador (mesmo login por email e senha).
    const { rows: ents } = await pool.query(
      `SELECT id, senha_hash, status FROM entregadores WHERE lower(email) = lower($1)`,
      [email]
    );
    const ent = ents[0];
    if (!ent || !(await comparePassword(senha, ent.senha_hash))) {
      return res.status(401).json({ error: "Email ou senha inválidos." });
    }
    if (ent.status !== "aprovado") {
      return res.status(403).json({ error: `Seu cadastro de entregador está com status "${ent.status}". Aguarde aprovação.` });
    }
    return res.json({ token: signToken({ role: "entregador", id: ent.id }), role: "entregador", entregadorId: ent.id });
  }
  if (vendedor.status !== "aprovado") {
    return res.status(403).json({ error: `Seu cadastro está com status "${vendedor.status}". Aguarde aprovação.` });
  }
  const ok = await comparePassword(senha, vendedor.senha_hash);
  if (!ok) return res.status(401).json({ error: "Email ou senha inválidos." });

  return res.json({ token: signToken({ role: "vendedor", id: vendedor.id }), role: "vendedor", vendedorId: vendedor.id });
});

// ---------- Cadastro de vendedor ----------

router.post("/vendedor/cadastro", async (req, res) => {
  const {
    nomeFantasia,
    cpfCnpj,
    email,
    senha,
    telefone,
    enderecoRetirada,
    enderecoRetiradaLat,
    enderecoRetiradaLng,
    enderecoRetiradaBairro,
    raioEntregaKm,
    chavePix,
    chavePixTipo,
    contratoPlataformaAceito,
  } = req.body || {};
  if (!nomeFantasia || !cpfCnpj || !email || !senha || !telefone || !enderecoRetirada) {
    return res.status(400).json({ error: "Preencha todos os campos obrigatórios." });
  }
  if (contratoPlataformaAceito !== true) {
    return res.status(400).json({ error: "É preciso aceitar o contrato com a PLOC para se cadastrar." });
  }

  const { rows: existentes } = await pool.query(`SELECT 1 FROM vendedores WHERE lower(email) = lower($1)`, [email]);
  if (existentes.length) return res.status(409).json({ error: "Já existe um cadastro com esse email." });

  let lat = null;
  let lng = null;
  let bairro = enderecoRetiradaBairro || null;
  if (enderecoRetiradaLat != null && enderecoRetiradaLng != null) {
    lat = Number(enderecoRetiradaLat);
    lng = Number(enderecoRetiradaLng);
  } else {
    try {
      const geo = await geocodificarEndereco(enderecoRetirada);
      if (geo) {
        ({ lat, lng } = geo);
        bairro = bairro || geo.bairro;
      }
    } catch {
      /* geocodificação é best-effort no cadastro; pode ser refeita depois */
    }
  }

  const { rows: configRows } = await pool.query(`SELECT * FROM configuracoes WHERE id = 1`);
  const config = configRows[0];
  const contratoPlataformaTexto = montarContratoPlataforma({
    vendedor: { nomeFantasia, cpfCnpj, telefone, email },
    comissaoPercentual: config.comissao_percentual,
    plataforma: {
      razaoSocial: config.plataforma_razao_social,
      cnpj: config.plataforma_cnpj,
      endereco: config.plataforma_endereco,
    },
  });

  const senhaHash = await hashPassword(senha);
  const now = Date.now();
  const { rows } = await pool.query(
    `INSERT INTO vendedores (
       nome_fantasia, cpf_cnpj, email, senha_hash, telefone, endereco_retirada, endereco_lat, endereco_lng,
       endereco_bairro, raio_entrega_km, chave_pix, chave_pix_tipo, contrato_plataforma_texto_snapshot, contrato_plataforma_aceito_em,
       status, created_at, updated_at
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'pendente',$15,$15) RETURNING id`,
    [
      nomeFantasia,
      cpfCnpj,
      email,
      senhaHash,
      telefone,
      enderecoRetirada,
      lat,
      lng,
      bairro,
      raioEntregaKm || null,
      chavePix || null,
      chavePixTipo || null,
      contratoPlataformaTexto,
      now,
      now,
    ]
  );
  res.status(201).json({ id: rows[0].id });
});

// ---------- Cliente: verificação por SMS (simulada) ----------

router.post("/cliente/solicitar-codigo", async (req, res) => {
  const { telefone } = req.body || {};
  if (!telefone) return res.status(400).json({ error: "Informe o telefone." });
  try {
    const resultado = await sms.enviarCodigo({ telefone });
    res.json(resultado);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || "Não foi possível enviar o código." });
  }
});

router.post("/cliente/verificar-codigo", async (req, res) => {
  const { telefone, codigo, nome, cpf, email } = req.body || {};
  if (!telefone || !codigo) return res.status(400).json({ error: "Informe telefone e código." });

  const { valido } = await sms.verificarCodigo({ telefone, codigo });
  if (!valido) return res.status(401).json({ error: "Código inválido ou expirado." });

  const now = Date.now();
  const { rows } = await pool.query(
    `INSERT INTO clientes (telefone, nome, cpf, email, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$5)
     ON CONFLICT (telefone) DO UPDATE SET
       nome = COALESCE(EXCLUDED.nome, clientes.nome),
       cpf = COALESCE(EXCLUDED.cpf, clientes.cpf),
       email = COALESCE(EXCLUDED.email, clientes.email),
       updated_at = $5
     RETURNING id`,
    [telefone, nome || null, cpf || null, email || null, now]
  );

  const clienteId = rows[0].id;
  res.json({ token: signToken({ role: "cliente", id: clienteId }), role: "cliente", clienteId });
});

export default router;
