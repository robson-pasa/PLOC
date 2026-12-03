// Confere se a pessoa dona de uma chave PIX (nome + CPF mascarado, como o
// Asaas informa: "***.143.689-**") é sócia/titular de um CNPJ, pelo quadro
// de sócios público da Receita Federal (via BrasilAPI, que também mascara o
// CPF do sócio: "***143689**"). Usado pra autorizar repasse a chave PIX do
// sócio quando o fornecedor está cadastrado com o CNPJ da empresa.

const BRASIL_API = "https://brasilapi.com.br/api/cnpj/v1";

function digitos(s) {
  return String(s || "").replace(/\D/g, "");
}

function normalizarNome(nome) {
  return String(nome || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z ]/g, " ")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

// Mesma pessoa? Nome igual, ou mesmo primeiro e último nome com todos os
// nomes do mais curto presentes no mais longo (o banco às vezes abrevia).
export function nomesConferem(a, b) {
  const x = normalizarNome(a).split(" ").filter(Boolean);
  const y = normalizarNome(b).split(" ").filter(Boolean);
  if (!x.length || !y.length) return false;
  if (x.join(" ") === y.join(" ")) return true;
  if (x[0] !== y[0] || x[x.length - 1] !== y[y.length - 1]) return false;
  const [curto, longo] = x.length <= y.length ? [x, y] : [y, x];
  return curto.every((n) => longo.includes(n));
}

// Dois CPFs mascarados (ou um completo) batem nos dígitos visíveis dos dois?
// Exige pelo menos 6 dígitos comparados. null = sem dígitos pra comparar.
export function cpfsConferem(a, b) {
  const pa = String(a || "").replace(/[^0-9*]/g, "");
  const pb = String(b || "").replace(/[^0-9*]/g, "");
  if (pa.length !== 11 || pb.length !== 11) return null;
  let comparados = 0;
  for (let i = 0; i < 11; i++) {
    if (pa[i] === "*" || pb[i] === "*") continue;
    if (pa[i] !== pb[i]) return false;
    comparados++;
  }
  return comparados >= 6 ? true : null;
}

async function consultarCnpj(cnpj) {
  const res = await fetch(`${BRASIL_API}/${digitos(cnpj)}`, { headers: { "User-Agent": "PLOC/1.0" } });
  if (res.status === 404) throw Object.assign(new Error("CNPJ não encontrado na Receita Federal."), { status: 404 });
  if (!res.ok) throw Object.assign(new Error("Consulta à Receita (BrasilAPI) indisponível agora — tente de novo."), { status: 502 });
  return res.json();
}

// -> { confere, motivo, empresa, socio: { nome, qualificacao, cpf }, soPeloNome }
export async function titularEhSocioDoCnpj({ cnpj, titularNome, titularCpf }) {
  if (digitos(cnpj).length !== 14) {
    return { confere: false, motivo: "o cadastro do fornecedor não é um CNPJ — só dá pra conferir sócio de empresa." };
  }
  const titularDigitos = String(titularCpf || "").replace(/[^0-9*]/g, "");
  if (titularDigitos.length !== 11) {
    return { confere: false, motivo: "a chave PIX não é de pessoa física (CPF) — não dá pra conferir como sócio." };
  }
  if (!titularNome) return { confere: false, motivo: "o Asaas não informou o nome do dono da chave." };

  const dados = await consultarCnpj(cnpj);
  const empresa = { razaoSocial: dados.razao_social, cnpj: digitos(cnpj), situacao: dados.descricao_situacao_cadastral };
  if (dados.descricao_situacao_cadastral && dados.descricao_situacao_cadastral !== "ATIVA") {
    return { confere: false, empresa, motivo: `CNPJ com situação "${dados.descricao_situacao_cadastral}" na Receita.` };
  }

  for (const s of dados.qsa || []) {
    if (!nomesConferem(s.nome_socio, titularNome)) continue;
    const cpf = cpfsConferem(s.cnpj_cpf_do_socio, titularDigitos);
    if (cpf === false) continue;
    return {
      confere: true,
      empresa,
      socio: { nome: s.nome_socio, qualificacao: s.qualificacao_socio, cpf: s.cnpj_cpf_do_socio },
      soPeloNome: cpf === null,
    };
  }

  // Empresário individual / MEI: a Receita não lista sócios; o dono é o nome
  // da razão social (às vezes com o CPF dele no fim).
  if (!(dados.qsa || []).length) {
    const cpfNaRazao = (String(dados.razao_social).match(/(\d{11})\s*$/) || [])[1];
    const nomeNaRazao = String(dados.razao_social).replace(/[\d./-]+/g, " ");
    const cpf = cpfNaRazao ? cpfsConferem(cpfNaRazao, titularDigitos) : null;
    if (nomesConferem(nomeNaRazao, titularNome) && cpf !== false) {
      return {
        confere: true,
        empresa,
        socio: { nome: normalizarNome(nomeNaRazao), qualificacao: "Titular (empresário individual/MEI)", cpf: cpfNaRazao || null },
        soPeloNome: cpf === null,
      };
    }
  }

  return { confere: false, empresa, motivo: `${titularNome} não aparece como sócio(a) de ${dados.razao_social} na Receita Federal.` };
}
