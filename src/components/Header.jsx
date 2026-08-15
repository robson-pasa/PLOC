import { ShoppingCart, User, LogOut } from "lucide-react";

export default function Header({ page, setPage, role, isAuthed, onLogout, carrinhoQtd }) {
  return (
    <header className="sticky top-0 z-40 bg-bg/95 backdrop-blur border-b border-border">
      <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
        <button onClick={() => setPage("home")} className="flex items-center gap-2 font-extrabold text-ink text-lg shrink-0">
          <span className="bg-accent rounded-lg p-1.5 flex items-center justify-center">
            <img src="/logo.gif" alt="PLOC" className="h-6 w-auto" />
          </span>
          PLOC
        </button>

        <nav className="hidden sm:flex items-center gap-1">
          <button
            onClick={() => setPage("catalogo")}
            className={`px-3 py-2 rounded-lg text-sm font-semibold transition ${
              page === "catalogo" ? "bg-accent-light text-accent-dark" : "text-ink-muted hover:text-ink"
            }`}
          >
            Catálogo
          </button>
          <button
            onClick={() => setPage("vendedorCadastro")}
            className={`px-3 py-2 rounded-lg text-sm font-semibold transition ${
              page === "vendedorCadastro" ? "bg-accent-light text-accent-dark" : "text-ink-muted hover:text-ink"
            }`}
          >
            Seja um fornecedor
          </button>
        </nav>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setPage("carrinho")}
            title="Carrinho"
            className={`relative p-2 rounded-lg transition ${
              page === "carrinho" ? "bg-accent-light text-accent-dark" : "text-ink-muted hover:text-ink"
            }`}
          >
            <ShoppingCart size={20} />
            {carrinhoQtd > 0 && (
              <span className="absolute -top-1 -right-1 bg-accent text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                {carrinhoQtd}
              </span>
            )}
          </button>

          {isAuthed && (
            <button onClick={onLogout} title="Sair" className="p-2 rounded-lg text-ink-muted hover:text-danger hover:bg-danger-light">
              <LogOut size={20} />
            </button>
          )}

          <button
            onClick={() => setPage(isAuthed ? (role === "cliente" ? "minhasLocacoes" : role === "admin" ? "adminVendedores" : "vendedorDashboard") : "login")}
            title="Minha conta"
            className={`p-2 rounded-lg transition ${
              ["login", "minhasLocacoes", "adminVendedores", "vendedorDashboard"].includes(page)
                ? "bg-accent-light text-accent-dark"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            <User size={20} />
          </button>
        </div>
      </div>
    </header>
  );
}
