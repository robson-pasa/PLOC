import { useState } from "react";
import { LogIn } from "lucide-react";
import { postJson, setToken, decodeToken } from "../api.js";

export default function LoginPage({ onLoggedIn, setPage }) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setErro("");
    setLoading(true);
    try {
      const data = await postJson("/auth/login", { email, senha });
      setToken(data.token);
      const claims = decodeToken(data.token);
      onLoggedIn({ role: claims.role, id: claims.id });
    } catch (err) {
      setErro(err.message || "Email ou senha inválidos.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-sm mx-auto px-4 py-16">
      <h1 className="text-2xl font-bold text-ink mb-1 flex items-center gap-2">
        <LogIn className="text-accent" size={24} />
        Entrar
      </h1>
      <p className="text-ink-muted mb-6 text-sm">Área do fornecedor, do entregador e do administrador.</p>
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="block text-sm font-semibold text-ink mb-1">Email</span>
          <input
            required
            autoFocus
            type="text"
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-ink focus:outline-none focus:ring-2 focus:ring-accent"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="block text-sm font-semibold text-ink mb-1">Senha</span>
          <input
            required
            type="password"
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-ink focus:outline-none focus:ring-2 focus:ring-accent"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
          />
        </label>
        {erro && <p className="text-sm text-danger">{erro}</p>}
        <button type="submit" disabled={loading} className="w-full bg-accent text-white font-bold py-3 rounded-full disabled:opacity-50">
          {loading ? "Entrando..." : "Entrar"}
        </button>
      </form>
      <p className="text-sm text-ink-muted mt-6 text-center">
        Ainda não vende no PLOC?{" "}
        <button onClick={() => setPage("vendedorCadastro")} className="text-accent-dark font-semibold underline">
          Cadastre-se
        </button>
      </p>
      <p className="text-sm text-ink-muted mt-2 text-center">
        Quer fazer entregas?{" "}
        <button onClick={() => setPage("entregadorCadastro")} className="text-accent-dark font-semibold underline">
          Seja entregador
        </button>
      </p>
    </div>
  );
}
