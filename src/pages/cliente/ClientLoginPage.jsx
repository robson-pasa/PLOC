import { useState } from "react";
import { Smartphone, ShieldCheck } from "lucide-react";
import { postJson, setToken, decodeToken } from "../../api.js";
import OtpInput from "../../components/OtpInput.jsx";

export default function ClientLoginPage({ onLoggedIn, setPage }) {
  const [telefone, setTelefone] = useState("");
  const [otpEnviado, setOtpEnviado] = useState(false);
  const [otpCodigo, setOtpCodigo] = useState("");
  const [otpSimulado, setOtpSimulado] = useState("");
  const [erro, setErro] = useState("");
  const [loading, setLoading] = useState(false);

  async function solicitarCodigo(e) {
    e.preventDefault();
    setErro("");
    if (!telefone.trim()) return;
    setLoading(true);
    try {
      const resultado = await postJson("/auth/cliente/solicitar-codigo", { telefone });
      setOtpEnviado(true);
      if (resultado.codigoSimulado) setOtpSimulado(resultado.codigoSimulado);
    } catch (err) {
      setErro(err.message || "Não foi possível enviar o código.");
    } finally {
      setLoading(false);
    }
  }

  async function verificarCodigo(e) {
    e.preventDefault();
    setErro("");
    setLoading(true);
    try {
      const data = await postJson("/auth/cliente/verificar-codigo", { telefone, codigo: otpCodigo });
      setToken(data.token);
      const claims = decodeToken(data.token);
      onLoggedIn({ role: claims.role, id: claims.id });
    } catch (err) {
      setErro(err.message || "Código inválido ou expirado.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-sm mx-auto px-4 py-16">
      <div className="w-12 h-12 rounded-2xl bg-accent-light text-accent flex items-center justify-center mb-4">
        {otpEnviado ? <ShieldCheck size={24} /> : <Smartphone size={24} />}
      </div>
      <h1 className="text-2xl font-bold text-ink mb-1">Minha conta</h1>
      <p className="text-ink-muted mb-6 text-sm">
        Entre com seu celular pra ver suas locações, acompanhar entregas e devoluções — sem precisar de senha.
      </p>

      {!otpEnviado ? (
        <form onSubmit={solicitarCodigo} className="space-y-4">
          <label className="block">
            <span className="block text-sm font-semibold text-ink mb-1">Celular</span>
            <input
              required
              autoFocus
              placeholder="(67) 99999-9999"
              className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-ink focus:outline-none focus:ring-2 focus:ring-accent"
              value={telefone}
              onChange={(e) => setTelefone(e.target.value)}
            />
          </label>
          {erro && <p className="text-sm text-danger">{erro}</p>}
          <button type="submit" disabled={loading} className="w-full bg-accent text-white font-bold py-3 rounded-full disabled:opacity-50">
            {loading ? "Enviando..." : "Receber código por SMS"}
          </button>
        </form>
      ) : (
        <form onSubmit={verificarCodigo} className="space-y-4">
          <p className="text-sm text-ink-muted">
            Enviamos um código para <strong className="text-ink">{telefone}</strong>.
          </p>
          {otpSimulado && (
            <p className="text-xs text-accent-dark bg-accent-light rounded-lg p-2">
              Modo simulado — seu código é <strong>{otpSimulado}</strong>
            </p>
          )}
          <OtpInput value={otpCodigo} onChange={setOtpCodigo} />
          {erro && <p className="text-sm text-danger">{erro}</p>}
          <button type="submit" disabled={loading} className="w-full bg-accent text-white font-bold py-3 rounded-full disabled:opacity-50">
            {loading ? "Confirmando..." : "Entrar"}
          </button>
          <button
            type="button"
            onClick={() => {
              setOtpEnviado(false);
              setOtpCodigo("");
              setOtpSimulado("");
            }}
            className="w-full text-sm font-semibold text-ink-muted"
          >
            Trocar número
          </button>
        </form>
      )}

      <p className="text-sm text-ink-muted mt-8 text-center">
        É fornecedor ou administrador?{" "}
        <button onClick={() => setPage("login")} className="text-accent-dark font-semibold underline">
          Entrar aqui
        </button>
      </p>
    </div>
  );
}
