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

Nesta fase, pagamento (PIX/cartão) e verificação por SMS são **simulados** — veja `server/providers/pagamento.js` e `server/providers/sms.js`. Para ligar o Mercado Pago de verdade, defina `PAYMENT_PROVIDER=mercadopago` e `MERCADOPAGO_ACCESS_TOKEN` no `.env`.
