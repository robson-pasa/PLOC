// Repasse aos fornecedores (PIX pra chave cadastrada no PLOC): escolhe o
// serviço pela variável PAYOUT_PROVIDER — "simulado" (admin faz o PIX por
// fora e só marca como liberado), "asaas" ou "transfeera". As rotas usam só
// estas funções, sem saber qual serviço está por trás.
import * as asaas from "./asaas.js";
import * as transfeera from "./transfeera.js";

export const PROVIDER = process.env.PAYOUT_PROVIDER || "simulado";

function servico() {
  if (PROVIDER === "asaas") return "asaas";
  if (PROVIDER === "transfeera") return "transfeera";
  return null;
}

export function automatico() {
  return !!servico();
}

export function nome() {
  return { asaas: "Asaas", transfeera: "Transfeera" }[servico()] || "manual";
}

export async function criarTransferenciaPix(params) {
  if (servico() === "asaas") return asaas.criarTransferenciaPix(params);
  if (servico() === "transfeera") return transfeera.criarTransferenciaPix(params);
  throw new Error("Repasse automático desligado.");
}

// -> { status: 'processando'|'liberado'|'falhou', motivo, comprovanteUrl }
export async function consultarTransferencia(id) {
  if (servico() === "asaas") return asaas.consultarTransferencia(id);
  if (servico() === "transfeera") return transfeera.consultarTransferencia(id);
  throw new Error("Repasse automático desligado.");
}

export async function consultarSaldo() {
  if (servico() === "asaas") return asaas.consultarSaldo();
  if (servico() === "transfeera") return transfeera.consultarSaldoTransfeera();
  throw new Error("Repasse automático desligado.");
}

// Referência de cada tentativa (idempotency_key na Transfeera,
// externalReference no Asaas): "1" na primeira; nova a cada tentativa
// depois de uma falha (a anterior já foi usada).
export function referenciaDaTentativa(repasseId, marcaDaNovaTentativa) {
  return asaas.referenciaDoRepasse(repasseId, marcaDaNovaTentativa ? `r${marcaDaNovaTentativa}` : "1");
}
