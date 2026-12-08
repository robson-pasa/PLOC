import { useEffect, useState } from "react";
import { apiJson } from "../../api.js";
import AdminVendorsPage from "./AdminVendorsPage.jsx";
import AdminCategoriesPage from "./AdminCategoriesPage.jsx";
import AdminRentalsReportPage from "./AdminRentalsReportPage.jsx";
import AdminSettingsPage from "./AdminSettingsPage.jsx";
import AdminDamagesPage from "./AdminDamagesPage.jsx";
import AdminProductsReviewPage from "./AdminProductsReviewPage.jsx";
import AdminCouponsPage from "./AdminCouponsPage.jsx";
import AdminCouriersPage from "./AdminCouriersPage.jsx";
import AdminFinancePage from "./AdminFinancePage.jsx";

const TABS = [
  { key: "financeiro", label: "Financeiro" },
  { key: "vendedores", label: "Fornecedores" },
  { key: "produtos", label: "Produtos" },
  { key: "entregadores", label: "Entregadores" },
  { key: "categorias", label: "Categorias" },
  { key: "relatorio", label: "Relatório" },
  { key: "config", label: "Comissão e frete" },
  { key: "cupons", label: "Cupons" },
  { key: "danos", label: "Danos e repasses" },
];

export default function AdminDashboardPage() {
  const [tab, setTab] = useState("vendedores");
  const [aguardando, setAguardando] = useState(0);

  useEffect(() => {
    apiJson("/produtos/admin/analise")
      .then((d) => setAguardando(d.aguardando))
      .catch(() => {});
  }, []);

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
            {t.key === "produtos" && aguardando > 0 && (
              <span className="ml-1.5 text-xs font-bold px-1.5 py-0.5 rounded-full bg-danger text-white">{aguardando}</span>
            )}
          </button>
        ))}
      </div>

      {tab === "financeiro" && <AdminFinancePage />}
      {tab === "vendedores" && <AdminVendorsPage />}
      {tab === "produtos" && <AdminProductsReviewPage onContagem={setAguardando} />}
      {tab === "categorias" && <AdminCategoriesPage />}
      {tab === "relatorio" && <AdminRentalsReportPage />}
      {tab === "config" && <AdminSettingsPage />}
      {tab === "cupons" && <AdminCouponsPage />}
      {tab === "entregadores" && <AdminCouriersPage />}
      {tab === "danos" && <AdminDamagesPage />}
    </div>
  );
}
