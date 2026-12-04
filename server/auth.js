import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

function secret() {
  return process.env.SESSION_SECRET || "dev-secret";
}

export function checkAdminLogin(user, pass) {
  const okUser = user === (process.env.ADMIN_USER || "admin");
  const okPass = pass === (process.env.ADMIN_PASS || "troque-por-uma-senha-forte");
  return okUser && okPass;
}

export function signToken(payload) {
  return jwt.sign(payload, secret(), { expiresIn: "7d" });
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Não autorizado" });
  try {
    req.user = jwt.verify(token, secret());
    next();
  } catch {
    return res.status(401).json({ error: "Não autorizado" });
  }
}

// Usuário do token, se vier um válido; rotas públicas que só mostram algo a
// mais pra quem está logado.
export function usuarioOpcional(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return null;
  try {
    return jwt.verify(token, secret());
  } catch {
    return null;
  }
}

export function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== "admin") return res.status(403).json({ error: "Acesso restrito ao administrador" });
    next();
  });
}

export function requireVendedor(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== "vendedor") return res.status(403).json({ error: "Acesso restrito ao vendedor" });
    next();
  });
}

export function requireCliente(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== "cliente") return res.status(403).json({ error: "Acesso restrito ao cliente" });
    next();
  });
}

export function requireEntregador(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== "entregador") return res.status(403).json({ error: "Acesso restrito ao entregador" });
    next();
  });
}

export function requireVendedorDonoOuAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role === "admin") return next();
    if (req.user.role === "vendedor" && req.user.id === Number(req.params.vendedorId || req.params.id)) {
      return next();
    }
    return res.status(403).json({ error: "Acesso negado" });
  });
}

export async function hashPassword(plain) {
  return bcrypt.hash(plain, 10);
}

export async function comparePassword(plain, hash) {
  return bcrypt.compare(plain, hash);
}
