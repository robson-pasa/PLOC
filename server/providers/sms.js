import crypto from "crypto";
import bcrypt from "bcryptjs";
import { pool } from "../db.js";

const SMS_MODO = process.env.SMS_MODO || "simulado";
const CODIGO_TTL_MS = 5 * 60 * 1000;
const JANELA_RATE_LIMIT_MS = 10 * 60 * 1000;
const MAX_CODIGOS_POR_JANELA = 3;

function gerarCodigo() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, "0");
}

export async function enviarCodigo({ telefone }) {
  const desde = Date.now() - JANELA_RATE_LIMIT_MS;
  const { rows } = await pool.query(
    `SELECT count(*) FROM verificacoes_sms WHERE telefone = $1 AND created_at > $2`,
    [telefone, desde]
  );
  if (Number(rows[0].count) >= MAX_CODIGOS_POR_JANELA) {
    const erro = new Error("Muitas tentativas. Aguarde alguns minutos antes de pedir um novo código.");
    erro.status = 429;
    throw erro;
  }

  const codigo = gerarCodigo();
  const codigoHash = await bcrypt.hash(codigo, 8);
  const expiraEm = Date.now() + CODIGO_TTL_MS;

  await pool.query(
    `INSERT INTO verificacoes_sms (telefone, codigo_hash, expira_em, created_at) VALUES ($1,$2,$3,$4)`,
    [telefone, codigoHash, expiraEm, Date.now()]
  );

  if (SMS_MODO === "simulado") {
    console.log(`[SMS SIMULADO] Código para ${telefone}: ${codigo}`);
    return { enviado: true, expiraEm, codigoSimulado: codigo };
  }

  throw new Error(`Provider de SMS ainda não implementado para modo "${SMS_MODO}".`);
}

export async function verificarCodigo({ telefone, codigo }) {
  const { rows } = await pool.query(
    `SELECT id, codigo_hash, expira_em, verificado, tentativas FROM verificacoes_sms
     WHERE telefone = $1 ORDER BY created_at DESC LIMIT 1`,
    [telefone]
  );
  const registro = rows[0];
  if (!registro || registro.verificado || Number(registro.expira_em) < Date.now()) {
    return { valido: false };
  }
  if (registro.tentativas >= 5) {
    return { valido: false };
  }

  const ok = await bcrypt.compare(codigo, registro.codigo_hash);
  await pool.query(`UPDATE verificacoes_sms SET tentativas = tentativas + 1 WHERE id = $1`, [registro.id]);
  if (!ok) return { valido: false };

  await pool.query(`UPDATE verificacoes_sms SET verificado = true WHERE id = $1`, [registro.id]);
  return { valido: true };
}
