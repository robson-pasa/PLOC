# PLOC

Marketplace de locação — clientes alugam produtos de vendedores cadastrados, com carrinho, contrato por produto, frete por localização e pagamento (simulado nesta fase) via PIX ou cartão.

## Desenvolvimento local

```bash
npm install
cp .env.example .env   # preencha DATABASE_URL, ADMIN_USER, ADMIN_PASS, SESSION_SECRET
npm run dev:server      # terminal 1 — API em :8080
npm run dev:client      # terminal 2 — Vite em :5173, proxy /api -> :8080
```

## Build de produção

```bash
npm run build
npm start
```

## Pagamento e SMS

Sem configuração, pagamento (PIX/cartão) e verificação por SMS são **simulados** — veja `server/providers/pagamento.js` e `server/providers/sms.js`.

### Pagamento real: Mercado Pago

PIX (QR code) e cartão de crédito (formulário seguro "Card Payment Brick" do
próprio Mercado Pago — o número do cartão nunca passa pelo nosso servidor).
O valor cobrado é sempre calculado no servidor, e a confirmação vem pelo
webhook **e** por reconsulta do pagamento no Mercado Pago (um aviso falso não
aprova nada).

1. Em [mercadopago.com.br/developers](https://www.mercadopago.com.br/developers),
   **Suas integrações → Criar aplicação** (pagamentos online, Checkout
   Transparente / API).
2. Para receber PIX em produção, a conta do Mercado Pago precisa ter uma
   **chave Pix cadastrada**.
3. **Teste primeiro** com as *credenciais de teste* da aplicação
   (Public Key + Access Token de teste) e os cartões de teste do Mercado Pago.
4. Em **Webhooks**, cadastre `https://SEU-DOMINIO/api/checkout/webhook/mercadopago`
   com o evento **Pagamentos**, e copie a **assinatura secreta**.
5. No `.env` (ou nas variáveis da Railway): `PAYMENT_PROVIDER=mercadopago`,
   `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_PUBLIC_KEY`,
   `MERCADOPAGO_WEBHOOK_URL` e `MERCADOPAGO_WEBHOOK_SECRET`.
6. Depois de testado, troque pelas **credenciais de produção**.

Estorno: `estornar()` devolve o pagamento pela API; pagamento estornado ou
contestado (chargeback) no Mercado Pago passa a "estornado" no PLOC.

### Repasse aos fornecedores: Asaas

O admin clica em **Liberar** e o PLOC manda um PIX da conta Asaas do PLOC pra
chave PIX cadastrada pelo fornecedor (o fornecedor **não** precisa ter conta
no Asaas). O repasse fica "processando" até o Asaas confirmar: **DONE** ->
"liberado"; **FAILED/CANCELLED** -> "falhou", com o motivo e o botão "Tentar
de novo". A confirmação chega pelo aviso automático (webhook) e, de reserva,
por reconsulta a cada 10 minutos e ao abrir a lista de repasses.

Por padrão o Asaas segura todo saque feito pela API até alguém aprovar no
painel. Pra sair sozinho, o PLOC usa a **validação de saque via webhook**:
antes de executar, o Asaas pergunta ao PLOC, e o PLOC só aprova
transferências que ele mesmo pediu (referência `ploc-repasse-...`), com o
valor do repasse e pra chave cujo titular tem o CPF/CNPJ do fornecedor.

**O dinheiro sai do saldo da conta Asaas** — o que os clientes pagam cai no
Mercado Pago, então é preciso transferir do Mercado Pago pra conta Asaas
antes de liberar os repasses. O saldo aparece no admin.

1. Crie a conta no Asaas. **Teste primeiro no sandbox**
   (sandbox.asaas.com): Integrações > Chaves de API > gere uma chave
   (`$aact_hmlg_...`).
2. Na Railway: `PAYOUT_PROVIDER=asaas`, `ASAAS_API_KEY`, `ASAAS_SANDBOX=true`
   e `ASAAS_WEBHOOK_TOKEN` (texto aleatório de 32+ caracteres, sem espaços).
3. No admin (Danos e repasses), clique em **"Cadastrar aviso automático
   (webhook) do Asaas"**.
4. No painel do Asaas: Integrações > Mecanismos de segurança > **Validação de
   saque via webhook** — URL
   `https://<seu-dominio>/api/locacoes/webhook/asaas/validacao-saque` e o
   mesmo token do `ASAAS_WEBHOOK_TOKEN`.
5. Teste um repasse. No sandbox, coloque saldo na conta e use as chaves de
   teste do Bacen, ex: `cliente-a00001@pix.bcb.gov.br` (titular CPF
   999.911.111-40 — cadastre esse CPF no fornecedor de teste).
6. Pra produção: chave de produção, `ASAAS_SANDBOX=false`, e repita os passos
   3 e 4 na conta de produção.

### Repasse aos fornecedores: Transfeera (alternativa)

O admin clica em **Liberar** e o PLOC manda um PIX pra chave do fornecedor
pela Transfeera. O repasse fica "processando" até a Transfeera confirmar:
**FINALIZADO** -> "liberado"; **DEVOLVIDO/FALHA** -> "falhou", com o motivo
(ex: "Chave PIX não encontrada") e o botão "Tentar de novo". A confirmação
chega pelo aviso automático (webhook) e, de reserva, por reconsulta a cada
10 minutos e ao abrir a lista de repasses.

**O dinheiro sai do saldo da conta Transfeera** — o que os clientes pagam cai
no Mercado Pago, então é preciso transferir do Mercado Pago pra conta
Transfeera (PIX/TED pros dados da conta mostrados no painel da Transfeera)
antes de liberar os repasses. O saldo aparece no admin.

1. Abra a conta PJ na Transfeera (app.transfeera.com) e conclua o cadastro.
2. **Teste primeiro no sandbox** (app-sandbox.transfeera.com): pegue as
   credenciais de API (Client ID e Client Secret) do sandbox.
3. Na Railway: `PAYOUT_PROVIDER=transfeera`, `TRANSFEERA_CLIENT_ID`,
   `TRANSFEERA_CLIENT_SECRET`, `TRANSFEERA_SANDBOX=true`.
4. No admin (Danos e repasses), clique em **"Cadastrar aviso automático
   (webhook) da Transfeera"** e copie a assinatura secreta pra
   `TRANSFEERA_WEBHOOK_SECRET` (ela aparece uma vez só).
5. Teste um repasse. No sandbox, as chaves `chave.pix15@transfeera.com` e
   `chave.pix25@transfeera.com` simulam falha; qualquer outra, sucesso.
6. Pra produção: credenciais de produção, `TRANSFEERA_SANDBOX=false`, e
   repita o passo 4 (o webhook do sandbox não vale em produção).
