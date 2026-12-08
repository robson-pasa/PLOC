import pg from "pg";
import { modeloPadraoDaCategoria } from "./contratosModelo.js";

const { Pool } = pg;

const isLocalDb = /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL || "");

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: isLocalDb ? false : { rejectUnauthorized: false },
});

// Sem isso, um erro num client ocioso (ex.: túnel SSH caindo em dev) derruba o processo inteiro.
pool.on("error", (err) => {
  console.error("Erro inesperado no pool do Postgres:", err.message);
});

export async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS vendedores (
      id SERIAL PRIMARY KEY,
      nome_fantasia TEXT NOT NULL,
      cpf_cnpj TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      senha_hash TEXT NOT NULL,
      telefone TEXT NOT NULL,
      endereco_retirada TEXT NOT NULL,
      endereco_lat DOUBLE PRECISION,
      endereco_lng DOUBLE PRECISION,
      raio_entrega_km NUMERIC(6,1),
      chave_pix TEXT,
      horario_funcionamento JSONB,
      status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','aprovado','rejeitado','suspenso')),
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_vendedores_status ON vendedores (status);`);
  await pool.query(`ALTER TABLE vendedores ADD COLUMN IF NOT EXISTS raio_entrega_km NUMERIC(6,1);`);
  // Dias e horários de despacho, usados pra estimar quando o pedido sai pro cliente.
  await pool.query(`ALTER TABLE vendedores ADD COLUMN IF NOT EXISTS horario_funcionamento JSONB;`);
  // Contrato de plataforma (PLOC <-> fornecedor) aceito no cadastro — snapshot, nunca recalculado depois.
  await pool.query(`ALTER TABLE vendedores ADD COLUMN IF NOT EXISTS contrato_plataforma_texto_snapshot TEXT;`);
  await pool.query(`ALTER TABLE vendedores ADD COLUMN IF NOT EXISTS contrato_plataforma_aceito_em BIGINT;`);
  // Bairro/cidade estruturados (vindos do Nominatim) — usados na vitrine em vez do endereço completo, por privacidade.
  await pool.query(`ALTER TABLE vendedores ADD COLUMN IF NOT EXISTS endereco_bairro TEXT;`);
  // Tipo da chave PIX — exigido pela API de repasse (Transfeera) pra saber como validar a chave.
  await pool.query(`ALTER TABLE vendedores ADD COLUMN IF NOT EXISTS chave_pix_tipo TEXT;`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS categorias (
      id SERIAL PRIMARY KEY,
      nome TEXT NOT NULL UNIQUE,
      ativo BOOLEAN NOT NULL DEFAULT true,
      ordem INTEGER NOT NULL DEFAULT 0
    );
  `);

  // Modelo de contrato que já vem preenchido (editável) nos produtos novos da
  // categoria (ver contratosModelo.js); "nenhum" = contrato começa em branco.
  await pool.query(`ALTER TABLE categorias ADD COLUMN IF NOT EXISTS modelo_contrato TEXT;`);
  const { rows: semModelo } = await pool.query(`SELECT id, nome FROM categorias WHERE modelo_contrato IS NULL`);
  for (const cat of semModelo) {
    await pool.query(`UPDATE categorias SET modelo_contrato = $2 WHERE id = $1`, [cat.id, modeloPadraoDaCategoria(cat.nome)]);
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS produtos (
      id SERIAL PRIMARY KEY,
      vendedor_id INTEGER NOT NULL REFERENCES vendedores(id) ON DELETE CASCADE,
      categoria_id INTEGER NOT NULL REFERENCES categorias(id),
      titulo TEXT NOT NULL,
      descricao TEXT,
      peso_kg NUMERIC(10,2),
      volume_m3 NUMERIC(10,3),
      quantidade_total INTEGER CHECK (quantidade_total IS NULL OR quantidade_total >= 0),
      valor_diaria NUMERIC(10,2),
      valor_semanal NUMERIC(10,2),
      valor_mensal NUMERIC(10,2),
      aceita_entrega BOOLEAN NOT NULL DEFAULT true,
      endereco_retirada_override TEXT,
      endereco_lat DOUBLE PRECISION,
      endereco_lng DOUBLE PRECISION,
      raio_entrega_km_override NUMERIC(6,1),
      contrato_texto TEXT,
      video_path TEXT,
      status TEXT NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho','publicado','pausado')),
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_produtos_status ON produtos (status);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_produtos_vendedor ON produtos (vendedor_id);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_produtos_categoria ON produtos (categoria_id);`);
  // Migração pra bancos já existentes (criados antes desses campos existirem)
  await pool.query(`ALTER TABLE produtos ADD COLUMN IF NOT EXISTS valor_semanal NUMERIC(10,2);`);
  await pool.query(`ALTER TABLE produtos ADD COLUMN IF NOT EXISTS valor_mensal NUMERIC(10,2);`);
  // Rascunho passa a poder existir só com categoria — completude é exigida na hora de publicar, não no cadastro.
  await pool.query(`ALTER TABLE produtos ALTER COLUMN peso_kg DROP NOT NULL;`);
  await pool.query(`ALTER TABLE produtos ALTER COLUMN volume_m3 DROP NOT NULL;`);
  await pool.query(`ALTER TABLE produtos ALTER COLUMN quantidade_total DROP NOT NULL;`);
  await pool.query(`ALTER TABLE produtos ALTER COLUMN valor_diaria DROP NOT NULL;`);
  await pool.query(`ALTER TABLE produtos ADD COLUMN IF NOT EXISTS raio_entrega_km_override NUMERIC(6,1);`);
  await pool.query(`ALTER TABLE produtos ADD COLUMN IF NOT EXISTS endereco_bairro_override TEXT;`);
  // Valor de reposição (Anexo B do contrato-padrão) — opcional.
  await pool.query(`ALTER TABLE produtos ADD COLUMN IF NOT EXISTS valor_reposicao NUMERIC(10,2);`);
  // Aprovação do admin: "Publicar" manda pra 'em_analise'; só vai ao ar depois
  // de aprovado. aprovado_em some quando o conteúdo (fotos, textos) muda.
  const { rows: colAprovacao } = await pool.query(
    `SELECT 1 FROM information_schema.columns WHERE table_name = 'produtos' AND column_name = 'aprovado_em'`
  );
  await pool.query(`ALTER TABLE produtos ADD COLUMN IF NOT EXISTS aprovado_em BIGINT;`);
  await pool.query(`ALTER TABLE produtos ADD COLUMN IF NOT EXISTS motivo_reprovacao TEXT;`);
  await pool.query(`ALTER TABLE produtos DROP CONSTRAINT IF EXISTS produtos_status_check;`);
  await pool.query(
    `ALTER TABLE produtos ADD CONSTRAINT produtos_status_check CHECK (status IN ('rascunho','em_analise','publicado','pausado','reprovado'));`
  );
  if (!colAprovacao.length) {
    // Uma vez só, ao criar a coluna: o que já estava no ar conta como aprovado.
    await pool.query(`UPDATE produtos SET aprovado_em = updated_at WHERE status IN ('publicado','pausado')`);
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS produto_fotos (
      id SERIAL PRIMARY KEY,
      produto_id INTEGER NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
      arquivo_path TEXT NOT NULL,
      ordem INTEGER NOT NULL DEFAULT 0,
      capa BOOLEAN NOT NULL DEFAULT false
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_produto_fotos_produto ON produto_fotos (produto_id);`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS clientes (
      id SERIAL PRIMARY KEY,
      telefone TEXT NOT NULL UNIQUE,
      nome TEXT,
      cpf TEXT,
      email TEXT,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS verificacoes_sms (
      id SERIAL PRIMARY KEY,
      telefone TEXT NOT NULL,
      codigo_hash TEXT NOT NULL,
      expira_em BIGINT NOT NULL,
      verificado BOOLEAN NOT NULL DEFAULT false,
      tentativas INTEGER NOT NULL DEFAULT 0,
      created_at BIGINT NOT NULL
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_verificacoes_telefone ON verificacoes_sms (telefone);`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS configuracoes (
      id INTEGER PRIMARY KEY DEFAULT 1,
      comissao_percentual NUMERIC(5,2) NOT NULL DEFAULT 20,
      frete_taxa_base NUMERIC(10,2) NOT NULL DEFAULT 5,
      frete_taxa_por_km NUMERIC(10,2) NOT NULL DEFAULT 1.5,
      frete_taxa_por_kg NUMERIC(10,2) NOT NULL DEFAULT 0.5,
      frete_taxa_por_m3 NUMERIC(10,2) NOT NULL DEFAULT 20,
      plataforma_razao_social TEXT,
      plataforma_cnpj TEXT,
      plataforma_endereco TEXT,
      CONSTRAINT configuracoes_singleton CHECK (id = 1)
    );
  `);
  await pool.query(`
    INSERT INTO configuracoes (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
  `);
  await pool.query(`ALTER TABLE configuracoes ADD COLUMN IF NOT EXISTS plataforma_razao_social TEXT;`);
  await pool.query(`ALTER TABLE configuracoes ADD COLUMN IF NOT EXISTS plataforma_cnpj TEXT;`);
  await pool.query(`ALTER TABLE configuracoes ADD COLUMN IF NOT EXISTS plataforma_endereco TEXT;`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS pedidos (
      id SERIAL PRIMARY KEY,
      cliente_id INTEGER NOT NULL REFERENCES clientes(id),
      vendedor_id INTEGER NOT NULL REFERENCES vendedores(id),
      status TEXT NOT NULL DEFAULT 'aguardando_pagamento' CHECK (status IN ('aguardando_pagamento','pago','cancelado','cancelado_expirado')),
      forma_pagamento TEXT CHECK (forma_pagamento IN ('pix','cartao')),
      valor_produtos NUMERIC(10,2) NOT NULL,
      valor_frete_ida NUMERIC(10,2) NOT NULL DEFAULT 0,
      valor_frete_volta NUMERIC(10,2) NOT NULL DEFAULT 0,
      valor_total NUMERIC(10,2) NOT NULL,
      comissao_percentual_aplicada NUMERIC(5,2) NOT NULL,
      tipo_entrega_ida TEXT NOT NULL CHECK (tipo_entrega_ida IN ('retirada','entrega')),
      tipo_entrega_volta TEXT NOT NULL CHECK (tipo_entrega_volta IN ('cliente_devolve','busca_agendada')),
      endereco_entrega TEXT,
      endereco_entrega_lat DOUBLE PRECISION,
      endereco_entrega_lng DOUBLE PRECISION,
      cliente_nome_completo TEXT NOT NULL,
      cliente_cpf TEXT NOT NULL,
      reservado_expira_em BIGINT,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_pedidos_cliente ON pedidos (cliente_id);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_pedidos_vendedor ON pedidos (vendedor_id);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_pedidos_status ON pedidos (status);`);
  // Qualificação do locatário no contrato-padrão (preenchida no checkout).
  await pool.query(`ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS cliente_endereco TEXT;`);
  await pool.query(`ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS cliente_rg TEXT;`);
  await pool.query(`ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS cliente_email TEXT;`);

  // Cupons de desconto (ver cupons.js).
  await pool.query(`
    CREATE TABLE IF NOT EXISTS cupons (
      id SERIAL PRIMARY KEY,
      codigo TEXT NOT NULL UNIQUE,
      descricao TEXT,
      tipo TEXT NOT NULL CHECK (tipo IN ('percentual','valor')),
      valor NUMERIC(10,2) NOT NULL CHECK (valor > 0),
      uso TEXT NOT NULL CHECK (uso IN ('unico','continuo')),
      repassar_fornecedor BOOLEAN NOT NULL DEFAULT false,
      ativo BOOLEAN NOT NULL DEFAULT true,
      revogado_em BIGINT,
      created_at BIGINT NOT NULL
    );
  `);
  await pool.query(`ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS cupom_id INTEGER REFERENCES cupons(id);`);
  await pool.query(`ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS desconto_valor NUMERIC(10,2) NOT NULL DEFAULT 0;`);
  await pool.query(`ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS cupom_repassa_fornecedor BOOLEAN NOT NULL DEFAULT false;`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_pedidos_cupom ON pedidos (cupom_id);`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS locacao_itens (
      id SERIAL PRIMARY KEY,
      pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
      produto_id INTEGER NOT NULL REFERENCES produtos(id),
      vendedor_id INTEGER NOT NULL REFERENCES vendedores(id),
      quantidade INTEGER NOT NULL CHECK (quantidade > 0),
      valor_diaria_aplicada NUMERIC(10,2) NOT NULL,
      dias INTEGER NOT NULL CHECK (dias > 0),
      data_inicio BIGINT,
      data_fim BIGINT,
      contrato_texto_snapshot TEXT,
      contrato_aceito_em BIGINT,
      status TEXT NOT NULL DEFAULT 'aguardando_pagamento' CHECK (status IN (
        'aguardando_pagamento','pago','aguardando_retirada_entrega','em_locacao',
        'devolucao_solicitada','devolvido','cancelado','cancelado_expirado'
      )),
      entregue_em BIGINT,
      devolvido_em BIGINT,
      dano_reportado BOOLEAN NOT NULL DEFAULT false,
      dano_descricao TEXT,
      dano_valor NUMERIC(10,2),
      dano_status TEXT CHECK (dano_status IN ('reportado','aprovado_admin','cobranca_gerada','pago','contestado')),
      recebimento_avaria_reportada BOOLEAN NOT NULL DEFAULT false,
      recebimento_avaria_descricao TEXT,
      recebimento_avaria_reportada_em BIGINT,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_locacao_itens_pedido ON locacao_itens (pedido_id);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_locacao_itens_produto ON locacao_itens (produto_id);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_locacao_itens_vendedor ON locacao_itens (vendedor_id);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_locacao_itens_status ON locacao_itens (status);`);
  // Migração pra bancos já existentes
  await pool.query(`ALTER TABLE locacao_itens ADD COLUMN IF NOT EXISTS recebimento_avaria_reportada BOOLEAN NOT NULL DEFAULT false;`);
  await pool.query(`ALTER TABLE locacao_itens ADD COLUMN IF NOT EXISTS recebimento_avaria_descricao TEXT;`);
  await pool.query(`ALTER TABLE locacao_itens ADD COLUMN IF NOT EXISTS recebimento_avaria_reportada_em BIGINT;`);
  // Parte do desconto do cupom que cabe a este item (proporcional ao aluguel).
  await pool.query(`ALTER TABLE locacao_itens ADD COLUMN IF NOT EXISTS desconto_valor NUMERIC(10,2) NOT NULL DEFAULT 0;`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS locacao_fotos (
      id SERIAL PRIMARY KEY,
      locacao_item_id INTEGER NOT NULL REFERENCES locacao_itens(id) ON DELETE CASCADE,
      tipo TEXT NOT NULL CHECK (tipo IN ('recebimento','devolucao')),
      arquivo_path TEXT NOT NULL,
      criado_em BIGINT NOT NULL
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_locacao_fotos_item ON locacao_fotos (locacao_item_id);`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS pagamentos (
      id SERIAL PRIMARY KEY,
      pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
      locacao_item_id INTEGER REFERENCES locacao_itens(id),
      provider TEXT NOT NULL DEFAULT 'simulado',
      metodo TEXT NOT NULL CHECK (metodo IN ('pix','cartao')),
      provider_payment_id TEXT,
      status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','aprovado','recusado','estornado')),
      valor NUMERIC(10,2) NOT NULL,
      qr_code_texto TEXT,
      payload_bruto JSONB,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_pagamentos_pedido ON pagamentos (pedido_id);`);
  // Vincula um pagamento a um item de locação específico — usado pelas cobranças de avaria (o pagamento do aluguel original fica sem isso).
  await pool.query(`ALTER TABLE pagamentos ADD COLUMN IF NOT EXISTS locacao_item_id INTEGER REFERENCES locacao_itens(id);`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS repasses (
      id SERIAL PRIMARY KEY,
      vendedor_id INTEGER NOT NULL REFERENCES vendedores(id),
      pedido_id INTEGER NOT NULL REFERENCES pedidos(id),
      valor NUMERIC(10,2) NOT NULL,
      status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','liberado','retido_disputa','processando','falhou')),
      liberado_em BIGINT,
      provider_transfer_id TEXT,
      chave_pix_snapshot TEXT,
      chave_pix_tipo_snapshot TEXT,
      erro TEXT,
      created_at BIGINT NOT NULL
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_repasses_vendedor ON repasses (vendedor_id);`);
  // Repasse via API (Transfeera) é assíncrono — ganha estados intermediários e rastro do que foi enviado/deu erro.
  await pool.query(`ALTER TABLE repasses ADD COLUMN IF NOT EXISTS provider_transfer_id TEXT;`);
  await pool.query(`ALTER TABLE repasses ADD COLUMN IF NOT EXISTS chave_pix_snapshot TEXT;`);
  await pool.query(`ALTER TABLE repasses ADD COLUMN IF NOT EXISTS chave_pix_tipo_snapshot TEXT;`);
  await pool.query(`ALTER TABLE repasses ADD COLUMN IF NOT EXISTS erro TEXT;`);
  // Dono da chave PIX informado pelo Asaas na validação de saque, e a
  // autorização do admin pra pagar mesmo com titular diferente (só depois de
  // conferir na Receita que ele é sócio do CNPJ do fornecedor).
  await pool.query(`ALTER TABLE repasses ADD COLUMN IF NOT EXISTS titular_chave_nome TEXT;`);
  await pool.query(`ALTER TABLE repasses ADD COLUMN IF NOT EXISTS titular_chave_documento TEXT;`);
  await pool.query(`ALTER TABLE repasses ADD COLUMN IF NOT EXISTS titular_autorizado TEXT;`);
  await pool.query(`ALTER TABLE repasses DROP CONSTRAINT IF EXISTS repasses_status_check;`);

  // ---------- Entregas (ver entregas.js) ----------
  await pool.query(`
    CREATE TABLE IF NOT EXISTS entregadores (
      id SERIAL PRIMARY KEY,
      nome TEXT NOT NULL,
      cpf TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      senha_hash TEXT NOT NULL,
      telefone TEXT NOT NULL,
      veiculo TEXT NOT NULL CHECK (veiculo IN ('bicicleta','moto','carro','pickup','caminhao')),
      placa TEXT,
      endereco_base TEXT,
      endereco_lat DOUBLE PRECISION,
      endereco_lng DOUBLE PRECISION,
      raio_atuacao_km NUMERIC(6,1) NOT NULL DEFAULT 15,
      chave_pix TEXT,
      chave_pix_tipo TEXT,
      disponivel BOOLEAN NOT NULL DEFAULT true,
      status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','aprovado','rejeitado','suspenso')),
      termos_aceitos_em BIGINT,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS entregas (
      id SERIAL PRIMARY KEY,
      pedido_id INTEGER NOT NULL UNIQUE REFERENCES pedidos(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK (status IN ('ofertada','aceita','coletada','entregue','recebida','cancelada')),
      responsavel TEXT CHECK (responsavel IN ('entregador','fornecedor')),
      entregador_id INTEGER REFERENCES entregadores(id),
      veiculo_minimo TEXT NOT NULL,
      peso_kg NUMERIC(10,2) NOT NULL,
      volume_m3 NUMERIC(10,3) NOT NULL,
      valor_frete NUMERIC(10,2) NOT NULL,
      comissao_percentual NUMERIC(5,2) NOT NULL,
      valor_liquido NUMERIC(10,2) NOT NULL,
      avisados INTEGER NOT NULL DEFAULT 0,
      ofertada_em BIGINT NOT NULL,
      expira_em BIGINT NOT NULL,
      aceita_em BIGINT,
      coletada_em BIGINT,
      entregue_em BIGINT,
      recebida_em BIGINT
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_entregas_status ON entregas (status);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_entregas_entregador ON entregas (entregador_id);`);
  // % da PLOC sobre o frete; o resto vai pra quem entregou. Capacidade de cada veículo (kg e m³).
  await pool.query(`ALTER TABLE configuracoes ADD COLUMN IF NOT EXISTS frete_comissao_percentual NUMERIC(5,2) NOT NULL DEFAULT 15;`);
  await pool.query(`ALTER TABLE configuracoes ADD COLUMN IF NOT EXISTS veiculos_capacidade JSONB;`);
  // ---------- Financeiro (ver financeiro.js) ----------
  // Valor que de fato entrou (depois da taxa do provedor) e quando fica disponível.
  await pool.query(`ALTER TABLE pagamentos ADD COLUMN IF NOT EXISTS aprovado_em BIGINT;`);
  await pool.query(`ALTER TABLE pagamentos ADD COLUMN IF NOT EXISTS valor_liquido NUMERIC(10,2);`);
  await pool.query(`ALTER TABLE pagamentos ADD COLUMN IF NOT EXISTS liberacao_em BIGINT;`);
  await pool.query(`UPDATE pagamentos SET aprovado_em = updated_at WHERE status IN ('aprovado','estornado') AND aprovado_em IS NULL;`);
  // Taxa cobrada pelo provedor na transferência do repasse.
  await pool.query(`ALTER TABLE repasses ADD COLUMN IF NOT EXISTS taxa_valor NUMERIC(10,2);`);
  // Movimentos fora do PLOC: transferência entre contas, despesas, aportes, retiradas.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS lancamentos (
      id SERIAL PRIMARY KEY,
      data BIGINT NOT NULL,
      tipo TEXT NOT NULL CHECK (tipo IN ('entrada','saida','transferencia')),
      conta TEXT NOT NULL CHECK (conta IN ('mercadopago','asaas','outra')),
      conta_destino TEXT CHECK (conta_destino IN ('mercadopago','asaas','outra')),
      categoria TEXT NOT NULL,
      descricao TEXT,
      valor NUMERIC(12,2) NOT NULL CHECK (valor > 0),
      created_at BIGINT NOT NULL
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_lancamentos_data ON lancamentos (data);`);

  // Recebimento: a partir destes valores (R$) a cobrança vai pelo Asaas; abaixo, Mercado Pago.
  await pool.query(`ALTER TABLE configuracoes ADD COLUMN IF NOT EXISTS asaas_pix_a_partir_de NUMERIC(10,2) NOT NULL DEFAULT 160;`);
  await pool.query(`ALTER TABLE configuracoes ADD COLUMN IF NOT EXISTS asaas_cartao_a_partir_de NUMERIC(10,2) NOT NULL DEFAULT 50;`);
  // Repasse também pra entregador (frete), e de que é o repasse.
  await pool.query(`ALTER TABLE repasses ALTER COLUMN vendedor_id DROP NOT NULL;`);
  await pool.query(`ALTER TABLE repasses ADD COLUMN IF NOT EXISTS entregador_id INTEGER REFERENCES entregadores(id);`);
  await pool.query(`ALTER TABLE repasses ADD COLUMN IF NOT EXISTS tipo TEXT NOT NULL DEFAULT 'aluguel';`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_repasses_entregador ON repasses (entregador_id);`);
  await pool.query(
    `ALTER TABLE repasses ADD CONSTRAINT repasses_status_check CHECK (status IN ('pendente','liberado','retido_disputa','processando','falhou'));`
  );
}
