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
