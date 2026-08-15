import { Home, Search, ShoppingCart, User } from "lucide-react";

const ITEMS = [
  { key: "home", label: "Início", icon: Home },
  { key: "catalogo", label: "Buscar", icon: Search },
  { key: "carrinho", label: "Carrinho", icon: ShoppingCart },
  { key: "conta", label: "Conta", icon: User },
];

export default function BottomNav({ page, setPage, isAuthed, carrinhoQtd }) {
  function goTo(key) {
    if (key === "conta") {
      setPage(isAuthed ? "minhasLocacoes" : "clienteLogin");
      return;
    }
    setPage(key);
  }

  function isActive(key) {
    if (key === "conta") return ["clienteLogin", "minhasLocacoes"].includes(page);
    return page === key;
  }

  return (
    <nav className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-surface border-t border-border pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_-4px_rgb(0_0_0/0.08)]">
      <div className="grid grid-cols-4 px-1.5 py-1.5 gap-1">
        {ITEMS.map(({ key, label, icon: Icon }) => {
          const active = isActive(key);
          return (
            <button
              key={key}
              onClick={() => goTo(key)}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-2 rounded-xl text-xs font-semibold transition ${
                active ? "bg-accent-light text-accent" : "text-ink-muted"
              }`}
            >
              <Icon size={20} />
              {key === "carrinho" && carrinhoQtd > 0 && (
                <span className="absolute top-0.5 right-[22%] bg-accent text-white text-[9px] font-bold rounded-full w-3.5 h-3.5 flex items-center justify-center">
                  {carrinhoQtd}
                </span>
              )}
              {label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
