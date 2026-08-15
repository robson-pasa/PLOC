import { useState } from "react";
import AdminVendorsPage from "./AdminVendorsPage.jsx";
import AdminCategoriesPage from "./AdminCategoriesPage.jsx";
import AdminRentalsReportPage from "./AdminRentalsReportPage.jsx";
import AdminSettingsPage from "./AdminSettingsPage.jsx";
import AdminDamagesPage from "./AdminDamagesPage.jsx";

const TABS = [
  { key: "vendedores", label: "Fornecedores" },
  { key: "categorias", label: "Categorias" },
  { key: "relatorio", label: "Relatório" },
  { key: "config", label: "Comissão e frete" },
  { key: "danos", label: "Danos e repasses" },
];

export default function AdminDashboardPage() {
  const [tab, setTab] = useState("vendedores");

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-ink mb-4">Administração</h1>

      <div className="flex gap-1 mb-6 border-b border-border overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`shrink-0 px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px transition ${
              tab === t.key ? "border-accent text-accent-dark" : "border-transparent text-ink-muted hover:text-ink"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "vendedores" && <AdminVendorsPage />}
      {tab === "categorias" && <AdminCategoriesPage />}
      {tab === "relatorio" && <AdminRentalsReportPage />}
      {tab === "config" && <AdminSettingsPage />}
      {tab === "danos" && <AdminDamagesPage />}
    </div>
  );
}
