import { useEffect, useState } from "react";
import { Plus, EyeOff, Eye } from "lucide-react";
import { apiJson } from "../../api.js";

export default function AdminCategoriesPage() {
  const [categorias, setCategorias] = useState([]);
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState("");

  function recarregar() {
    apiJson("/categorias/admin").then(setCategorias).catch(() => {});
  }

  useEffect(recarregar, []);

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

      <div className="space-y-2 max-w-sm">
        {categorias.map((c) => (
          <div key={c.id} className="flex items-center justify-between bg-surface border border-border rounded-lg p-3">
            <span className={c.ativo ? "text-ink" : "text-ink-muted line-through"}>{c.nome}</span>
            <button onClick={() => alternarAtivo(c)} className="text-ink-muted hover:text-ink">
              {c.ativo ? <Eye size={16} /> : <EyeOff size={16} />}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
