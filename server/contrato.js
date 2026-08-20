export function montarContratoTexto({ vendedor, produto, clienteNomeCompleto, clienteCpf, dias, valorDiariaAplicada }) {
  const cabecalho = `CONTRATO DE LOCAÇÃO

LOCADOR (Fornecedor): ${vendedor.nomeFantasia}
CPF/CNPJ: ${vendedor.cpfCnpj}
Telefone: ${vendedor.telefone}

LOCATÁRIO (Cliente): ${clienteNomeCompleto}
CPF: ${clienteCpf}

PRODUTO: ${produto.titulo}
PERÍODO: ${dias} dia${dias > 1 ? "s" : ""}
VALOR DA DIÁRIA APLICADA: R$ ${Number(valorDiariaAplicada).toFixed(2)}

TERMOS E CONDIÇÕES:`;

  const corpo = (produto.contratoTexto || produto.contrato_texto || "").trim();
  return corpo ? `${cabecalho}\n${corpo}` : cabecalho;
}
