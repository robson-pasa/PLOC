import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { initDb } from "./db.js";
import authRoutes from "./routes/auth.js";
import categoriasRoutes from "./routes/categorias.js";
import produtosRoutes from "./routes/produtos.js";
import vendedoresRoutes from "./routes/vendedores.js";
import freteRoutes from "./routes/frete.js";
import checkoutRoutes from "./routes/checkout.js";
import locacoesRoutes, { iniciarAcompanhamentoDeRepasses } from "./routes/locacoes.js";
import adminConfigRoutes from "./routes/admin-config.js";
import uploadsRoutes from "./routes/uploads.js";
import cuponsRoutes from "./routes/cupons.js";
import entregadoresRoutes from "./routes/entregadores.js";
import financeiroRoutes from "./routes/financeiro.js";
import { iniciarAcompanhamentoDeEntregas } from "./entregas.js";

// Rotas async sem try/catch rejeitam sem handler quando uma query falha (ex.: instabilidade
// de conexão com o banco) — sem isso, o processo inteiro cai a cada soluço de rede.
process.on("unhandledRejection", (err) => {
  console.error("Rejeição não tratada:", err);
});

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
// Atrás do proxy da Railway: req.ip passa a ser o IP real do cliente (usado
// no limite de tentativas de cupom).
app.set("trust proxy", 1);

// Guarda o corpo cru da requisição: a assinatura do webhook da Transfeera é
// calculada sobre o texto exato recebido (não sobre o JSON reserializado).
app.use(
  express.json({
    verify: (req, res, buf) => {
      req.rawBody = buf.toString("utf8");
    },
  })
);

app.use("/api/auth", authRoutes);
app.use("/api/categorias", categoriasRoutes);
app.use("/api/produtos", produtosRoutes);
app.use("/api/vendedores", vendedoresRoutes);
app.use("/api/frete", freteRoutes);
app.use("/api/checkout", checkoutRoutes);
app.use("/api/locacoes", locacoesRoutes);
app.use("/api/admin-config", adminConfigRoutes);
app.use("/api/uploads", uploadsRoutes);
app.use("/api/cupons", cuponsRoutes);
app.use("/api/entregadores", entregadoresRoutes);
app.use("/api/financeiro", financeiroRoutes);

const distDir = path.join(__dirname, "..", "dist");
app.use(express.static(distDir));
app.get(/^(?!\/api\/).*/, (req, res) => {
  res.sendFile(path.join(distDir, "index.html"));
});

const PORT = process.env.PORT || 8080;

initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Servidor rodando na porta ${PORT}`);
    });
    iniciarAcompanhamentoDeRepasses();
    iniciarAcompanhamentoDeEntregas();
  })
  .catch((err) => {
    console.error("Falha ao inicializar o banco de dados:", err);
    process.exit(1);
  });
