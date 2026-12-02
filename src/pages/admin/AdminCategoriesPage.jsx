import { useEffect, useState } from "react";
import { Plus, EyeOff, Eye } from "lucide-react";
import { apiJson } from "../../api.js";

export default function AdminCategoriesPage() {
  const [categorias, setCategorias] = useState([]);
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState("");
  const [modelos, setModelos] = useState([]);

  function recarregar() {
    apiJson("/categorias/admin").then(setCategorias).catch(() => {});
  }

  useEffect(recarregar, []);
  useEffect(() => {
    apiJson("/categorias/modelos-contrato").then(setModelos).catch(() => {});
  }, []);

  async function trocarModelo(cat, modeloContrato) {
    setErro("");
    try {
      await apiJson(`/categorias/${cat.id}`, {
        method: "PATCH",
        body: JSON.stringify({ modeloContrato }),
        headers: { "Content-Type": "application/json" },
      });
      recarregar();
    } catch (err) {
      setErro(err.message);
    }
  }

  async function adicionar(e) {
    e.preventDefault();
    setErro("");
    if (!nome.trim()) return;
    try {
      await apiJson("/categorias", { method: "POST", body: JSON.stringify({ nome }), headers: { "Content-Type": "application/json" } });
      setNome("");
      recarregar();
    } catch (err) {
      setErro(err.message);
    }
  }

  async function alternarAtivo(cat) {
    await apiJson(`/categorias/${cat.id}`, {
      method: "PATCH",
      body: JSON.stringify({ ativo: !cat.ativo }),
      headers: { "Content-Type": "application/json" },
    });
    recarregar();
  }

  return (
    <div>
      <h2 className="text-lg font-bold text-ink mb-4">Categorias</h2>

      <form onSubmit={adicionar} className="flex gap-2 mb-4 max-w-sm">
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          placeholder="Nova categoria"
          className="flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm"
        />
        <button type="submit" className="inline-flex items-center gap-1.5 text-sm font-semibold px-3 py-2 rounded-lg bg-accent text-white">
          <Plus size={16} />
          Adicionar
        </button>
      </form>
      {erro && <p className="text-sm text-danger mb-3">{erro}</p>}

      <p className="text-xs text-ink-muted mb-3 max-w-xl">
        Modelo de contrato que já vem preenchido nos produtos novos de cada categoria. O fornecedor pode editar à vontade
        ou gerar outro com IA. O quadro com os dados do fornecedor, do cliente e da locação e as cláusulas de que a PLOC é
        só intermediária entram sempre, sem poder ser editados.
      </p>
      <div className="space-y-2 max-w-xl">
        {categorias.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-2 bg-surface border border-border rounded-lg p-3">
            <span className={`flex-1 min-w-[8rem] ${c.ativo ? "text-ink" : "text-ink-muted line-through"}`}>{c.nome}</span>
            <select
              value={c.modeloContrato}
              onChange={(e) => trocarModelo(c, e.target.value)}
              className="rounded-lg border border-border bg-surface px-2 py-1.5 text-xs text-ink max-w-full"
              aria-label={`Contrato da categoria ${c.nome}`}
            >
              {modelos.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                </option>
              ))}
            </select>
            <button onClick={() => alternarAtivo(c)} className="text-ink-muted hover:text-ink">
              {c.ativo ? <Eye size={16} /> : <EyeOff size={16} />}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
