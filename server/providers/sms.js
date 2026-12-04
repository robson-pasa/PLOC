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

function normalizarTelefone(telefone) {
  const digitos = String(telefone || "").replace(/\D/g, "");
  return digitos.startsWith("55") ? digitos : `55${digitos}`;
}

async function enviarSmsZenvia({ telefone, mensagem }) {
  const token = process.env.ZENVIA_API_TOKEN;
  const from = process.env.ZENVIA_FROM;
  if (!token || !from) {
    const erro = new Error("Envio de SMS não configurado — falta ZENVIA_API_TOKEN/ZENVIA_FROM.");
    erro.status = 503;
    throw erro;
  }

  const res = await fetch("https://api.zenvia.com/v2/channels/sms/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-API-TOKEN": token },
    body: JSON.stringify({
      from,
      to: normalizarTelefone(telefone),
      contents: [{ type: "text", text: mensagem }],
    }),
  });

  if (!res.ok) {
    const texto = await res.text().catch(() => "");
    console.error("Falha ao enviar SMS via Zenvia:", res.status, texto);
    const erro = new Error("Não foi possível enviar o SMS agora. Tente de novo em instantes.");
    erro.status = 502;
    throw erro;
  }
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

  if (SMS_MODO === "zenvia") {
    await enviarSmsZenvia({ telefone, mensagem: `Seu código de verificação PLOC: ${codigo}` });
    return { enviado: true, expiraEm };
  }

  throw new Error(`Provider de SMS ainda não implementado para modo "${SMS_MODO}".`);
}

// Aviso avulso (entregas disponíveis, entrega sem entregador...). Em modo
// simulado só registra no log.
export async function enviarSms({ telefone, mensagem }) {
  if (SMS_MODO === "zenvia") return enviarSmsZenvia({ telefone, mensagem });
  console.log(`[SMS SIMULADO] Para ${telefone}: ${mensagem}`);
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
