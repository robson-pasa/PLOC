import { useState } from "react";
import VendorProductsPage from "./VendorProductsPage.jsx";
import VendorRentalsPage from "./VendorRentalsPage.jsx";
import VendorProfilePage from "./VendorProfilePage.jsx";

const TABS = [
  { key: "produtos", label: "Produtos" },
  { key: "locacoes", label: "Locações" },
  { key: "perfil", label: "Perfil e repasses" },
];

export default function VendorDashboardPage({ vendedorId, onEditarProduto, onNovoProduto }) {
  const [tab, setTab] = useState("produtos");

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-ink mb-4">Painel do fornecedor</h1>

      <div className="flex gap-1 mb-6 border-b border-border">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px transition ${
              tab === t.key ? "border-accent text-accent-dark" : "border-transparent text-ink-muted hover:text-ink"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "produtos" && <VendorProductsPage onEditar={onEditarProduto} onNovo={onNovoProduto} />}
      {tab === "locacoes" && <VendorRentalsPage />}
      {tab === "perfil" && <VendorProfilePage vendedorId={vendedorId} />}
    </div>
  );
}
