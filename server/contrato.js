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

export function montarContratoPlataforma({ vendedor, comissaoPercentual, plataforma }) {
  const razaoSocial = plataforma?.razaoSocial || "PLOC — Plataforma de Locações [razão social a definir]";
  const cnpj = plataforma?.cnpj || "[CNPJ a definir]";
  const endereco = plataforma?.endereco || "[endereço a definir]";

  return `CONTRATO DE INTERMEDIAÇÃO E AUTORIZAÇÃO DE COMISSÃO

PLATAFORMA: ${razaoSocial}
CNPJ: ${cnpj}
Endereço: ${endereco}

FORNECEDOR: ${vendedor.nomeFantasia}
CPF/CNPJ: ${vendedor.cpfCnpj}
Telefone: ${vendedor.telefone}
Email: ${vendedor.email}

TERMOS E CONDIÇÕES:
1. A PLOC atua exclusivamente como plataforma de intermediação entre o FORNECEDOR e os clientes, aproximando as partes e processando pagamentos em nome do FORNECEDOR.
2. O FORNECEDOR autoriza a PLOC a reter, sobre o valor de cada locação realizada através da plataforma, uma comissão de ${Number(comissaoPercentual).toFixed(2)}% (podendo ser atualizada pela PLOC, aplicando-se a partir de então apenas às novas locações).
3. O FORNECEDOR é o único responsável pelo produto anunciado e locado, incluindo seu estado de conservação, funcionamento, adequação ao uso, conformidade com normas legais aplicáveis, e por quaisquer danos, acidentes ou prejuízos causados a terceiros pelo uso do produto.
4. A PLOC não é proprietária, locadora, fabricante nem detentora do produto locado, e não possui qualquer responsabilidade sobre o produto, seu estado ou os termos do contrato de locação firmado entre o FORNECEDOR e o cliente.
5. Eventuais disputas sobre avarias, danos ou cobranças relacionadas ao produto são de responsabilidade do FORNECEDOR perante o cliente, cabendo à PLOC apenas viabilizar a comunicação e o processamento do pagamento entre as partes.
6. Este contrato é aceito eletronicamente no momento do cadastro do FORNECEDOR na plataforma.`;
}
