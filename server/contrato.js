import { montarContrato } from "./contratosModelo.js";

// Colunas que montarContratoDoItem espera em `produto` (ver SQL_PRODUTO_CONTRATO).
export const SQL_PRODUTO_CONTRATO = `
  p.id, p.titulo, p.valor_diaria, p.valor_reposicao, p.contrato_texto, p.endereco_retirada_override,
  v.nome_fantasia AS vendedor_nome_fantasia, v.cpf_cnpj AS vendedor_cpf_cnpj, v.telefone AS vendedor_telefone,
  v.email AS vendedor_email, v.endereco_retirada AS vendedor_endereco`;

// Contrato de um item do pedido: Quadro Resumo (fornecedor, cliente e
// locação) + condições escritas pelo fornecedor no produto + Cláusulas da
// Plataforma + aceite. Ver contratosModelo.js.
export function montarContratoDoItem({
  produto,
  descontoItem = 0,
  quantidade,
  dias,
  cliente,
  tipoEntregaIda,
  tipoEntregaVolta,
  enderecoEntrega,
  numero,
  aceitoEm,
}) {
  const valorDiaria = Number(produto.valor_diaria);
  return montarContrato({
    numero,
    aceitoEm,
    locadora: {
      nome: produto.vendedor_nome_fantasia,
      documento: produto.vendedor_cpf_cnpj,
      endereco: produto.vendedor_endereco,
      telefone: produto.vendedor_telefone,
      email: produto.vendedor_email,
    },
    locatario: cliente,
    produto: {
      titulo: produto.titulo,
      quantidade,
      valorDiaria,
      valorReposicao: produto.valor_reposicao != null ? Number(produto.valor_reposicao) : null,
    },
    dias,
    valorTotal: Math.round(valorDiaria * dias * quantidade * 100) / 100,
    desconto: Number(descontoItem) || 0,
    entrega: tipoEntregaIda === "entrega",
    buscaAgendada: tipoEntregaVolta === "busca_agendada",
    enderecoEntrega,
    enderecoRetirada: produto.endereco_retirada_override || produto.vendedor_endereco,
    condicoes: produto.contrato_texto,
  });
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
