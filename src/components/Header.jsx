import { ShoppingCart, User, LogOut } from "lucide-react";
import LocationPicker from "./LocationPicker.jsx";

export default function Header({ page, setPage, role, isAuthed, onLogout, carrinhoQtd, localizacao, onLocalizacaoChange }) {
  return (
    <header className="sticky top-0 z-40 bg-gradient-to-r from-brand to-brand-dark shadow-pop">
      <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
        <button onClick={() => setPage("home")} className="flex items-center gap-2 font-extrabold text-white text-lg shrink-0">
          <span className="bg-white/15 ring-1 ring-white/25 rounded-xl p-1.5 flex items-center justify-center">
            <img src="/logo.gif" alt="PLOC" className="h-6 w-auto" />
          </span>
          PLOC
        </button>

        <nav className="hidden sm:flex items-center gap-1">
          <button
            onClick={() => setPage("catalogo")}
            className={`px-3.5 py-2 rounded-full text-sm font-semibold transition ${
              page === "catalogo" ? "bg-accent text-white shadow-pop" : "text-white/80 hover:text-white hover:bg-white/10"
            }`}
          >
            Catálogo
          </button>
          <button
            onClick={() => setPage("vendedorCadastro")}
            className={`px-3.5 py-2 rounded-full text-sm font-semibold transition ${
              page === "vendedorCadastro" ? "bg-accent text-white shadow-pop" : "text-white/80 hover:text-white hover:bg-white/10"
            }`}
          >
            Seja um fornecedor
          </button>
          <button
            onClick={() => setPage("entregadorCadastro")}
            className={`px-3.5 py-2 rounded-full text-sm font-semibold transition ${
              page === "entregadorCadastro" ? "bg-accent text-white shadow-pop" : "text-white/80 hover:text-white hover:bg-white/10"
            }`}
          >
            Seja entregador
          </button>
        </nav>

        <div className="flex items-center gap-1">
          <LocationPicker value={localizacao} onChange={onLocalizacaoChange} />
          <button
            onClick={() => setPage("carrinho")}
            title="Carrinho"
            className={`relative p-2 rounded-full transition ${
              page === "carrinho" ? "bg-accent text-white shadow-pop" : "text-white/80 hover:text-white hover:bg-white/10"
            }`}
          >
            <ShoppingCart size={20} />
            {carrinhoQtd > 0 && (
              <span className="absolute -top-1 -right-1 bg-white text-accent text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                {carrinhoQtd}
              </span>
            )}
          </button>

          {isAuthed && (
            <button onClick={onLogout} title="Sair" className="p-2 rounded-full text-white/80 hover:text-white hover:bg-white/10">
              <LogOut size={20} />
            </button>
          )}

          <button
            onClick={() =>
              setPage(
                isAuthed
                  ? role === "cliente"
                    ? "minhasLocacoes"
                    : role === "admin"
                    ? "adminVendedores"
                    : role === "entregador"
                    ? "entregadorPainel"
                    : "vendedorDashboard"
                  : "clienteLogin"
              )
            }
            title="Minha conta"
            className={`p-2 rounded-full transition ${
              ["clienteLogin", "login", "minhasLocacoes", "adminVendedores", "vendedorDashboard", "entregadorPainel"].includes(page)
                ? "bg-accent text-white shadow-pop"
                : "text-white/80 hover:text-white hover:bg-white/10"
            }`}
          >
            <User size={20} />
          </button>
        </div>
      </div>
    </header>
  );
}
