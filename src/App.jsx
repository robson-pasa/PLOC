import { useEffect, useState } from "react";
import { getToken, setToken, decodeToken, getCarrinho } from "./api.js";
import Header from "./components/Header.jsx";

import HomePage from "./pages/cliente/HomePage.jsx";
import CatalogPage from "./pages/cliente/CatalogPage.jsx";
import ProductDetailPage from "./pages/cliente/ProductDetailPage.jsx";
import CartPage from "./pages/cliente/CartPage.jsx";
import CheckoutPage from "./pages/cliente/CheckoutPage.jsx";
import PaymentPage from "./pages/cliente/PaymentPage.jsx";
import MyRentalsPage from "./pages/cliente/MyRentalsPage.jsx";
import VendorSignupPage from "./pages/cliente/VendorSignupPage.jsx";
import ClientLoginPage from "./pages/cliente/ClientLoginPage.jsx";

import LoginPage from "./pages/LoginPage.jsx";

import VendorDashboardPage from "./pages/vendedor/VendorDashboardPage.jsx";
import VendorProductEditPage from "./pages/vendedor/VendorProductEditPage.jsx";

import AdminDashboardPage from "./pages/admin/AdminDashboardPage.jsx";

function initialAuth() {
  const token = getToken();
  if (!token) return { role: null, id: null };
  const claims = decodeToken(token);
  if (!claims || (claims.exp && claims.exp * 1000 < Date.now())) {
    setToken(null);
    return { role: null, id: null };
  }
  return { role: claims.role, id: claims.id ?? null };
}

export default function App() {
  const [page, setPage] = useState("home");
  const [auth, setAuth] = useState(initialAuth);
  const [carrinho, setCarrinho] = useState(getCarrinho);
  const [selectedProdutoId, setSelectedProdutoId] = useState(null);
  const [categoriaFiltro, setCategoriaFiltro] = useState(null);
  const [buscaFiltro, setBuscaFiltro] = useState(null);
  const [selectedProdutoEditId, setSelectedProdutoEditId] = useState(null);
  const [checkoutResultado, setCheckoutResultado] = useState(null);

  function atualizarCarrinho() {
    setCarrinho(getCarrinho());
  }

  useEffect(() => {
    if (page !== "catalogo" && categoriaFiltro !== null) setCategoriaFiltro(null);
    if (page !== "catalogo" && buscaFiltro !== null) setBuscaFiltro(null);
  }, [page]);

  function abrirProduto(id) {
    setSelectedProdutoId(id);
    setPage("produto");
  }

  function abrirCategoria(categoriaId) {
    setCategoriaFiltro(categoriaId);
    setPage("catalogo");
  }

  function abrirBusca(termo) {
    setBuscaFiltro(termo);
    setPage("catalogo");
  }

  function handleLoggedIn({ role, id }) {
    setAuth({ role, id });
    setPage(role === "admin" ? "adminVendedores" : "vendedorDashboard");
  }

  function handleLoggedInCliente({ role, id }) {
    setAuth({ role, id });
  }

  function handleClienteLoginStandalone({ role, id }) {
    setAuth({ role, id });
    setPage("minhasLocacoes");
  }

  function handleLogout() {
    setToken(null);
    setAuth({ role: null, id: null });
    setPage("home");
  }

  const carrinhoQtd = carrinho ? carrinho.itens.reduce((s, i) => s + i.quantidade, 0) : 0;

  let content;

  if (page === "catalogo") {
    content = <CatalogPage onOpenProduto={abrirProduto} categoriaInicial={categoriaFiltro} buscaInicial={buscaFiltro} />;
  } else if (page === "produto") {
    content = (
      <ProductDetailPage
        produtoId={selectedProdutoId}
        onBack={() => setPage("catalogo")}
        onCarrinhoAtualizado={atualizarCarrinho}
        onIrParaCarrinho={() => setPage("carrinho")}
      />
    );
  } else if (page === "carrinho") {
    content = <CartPage carrinho={carrinho} onCarrinhoAtualizado={atualizarCarrinho} setPage={setPage} />;
  } else if (page === "checkout") {
    content = carrinho ? (
      <CheckoutPage
        carrinho={carrinho}
        auth={auth}
        onLoggedInCliente={handleLoggedInCliente}
        onCheckoutComplete={(resultado) => {
          setCheckoutResultado(resultado);
          setPage("pagamento");
        }}
        setPage={setPage}
      />
    ) : (
      <CartPage carrinho={carrinho} onCarrinhoAtualizado={atualizarCarrinho} setPage={setPage} />
    );
  } else if (page === "pagamento") {
    content = checkoutResultado ? (
      <PaymentPage
        resultado={checkoutResultado}
        onConcluido={() => {
          atualizarCarrinho();
          setCheckoutResultado(null);
          setPage("minhasLocacoes");
        }}
      />
    ) : (
      <HomePage
        setPage={setPage}
        onOpenProduto={abrirProduto}
        onOpenCategoria={abrirCategoria}
        onBuscar={abrirBusca}
        isAuthed={!!auth.role}
        carrinhoQtd={carrinhoQtd}
      />
    );
  } else if (page === "minhasLocacoes") {
    content =
      auth.role === "cliente" ? (
        <MyRentalsPage />
      ) : (
        <ClientLoginPage onLoggedIn={handleClienteLoginStandalone} setPage={setPage} />
      );
  } else if (page === "clienteLogin") {
    content = <ClientLoginPage onLoggedIn={handleClienteLoginStandalone} setPage={setPage} />;
  } else if (page === "vendedorCadastro") {
    content = <VendorSignupPage setPage={setPage} />;
  } else if (page === "login") {
    content = <LoginPage onLoggedIn={handleLoggedIn} setPage={setPage} />;
  } else if (page === "vendedorDashboard") {
    content =
      auth.role === "vendedor" ? (
        <VendorDashboardPage
          vendedorId={auth.id}
          onEditarProduto={(id) => {
            setSelectedProdutoEditId(id);
            setPage("vendedorProdutoEditar");
          }}
          onNovoProduto={() => {
            setSelectedProdutoEditId(null);
            setPage("vendedorProdutoEditar");
          }}
        />
      ) : (
        <LoginPage onLoggedIn={handleLoggedIn} setPage={setPage} />
      );
  } else if (page === "vendedorProdutoEditar") {
    content =
      auth.role === "vendedor" ? (
        <VendorProductEditPage produtoId={selectedProdutoEditId} onBack={() => setPage("vendedorDashboard")} />
      ) : (
        <LoginPage onLoggedIn={handleLoggedIn} setPage={setPage} />
      );
  } else if (page === "adminVendedores") {
    content = auth.role === "admin" ? <AdminDashboardPage /> : <LoginPage onLoggedIn={handleLoggedIn} setPage={setPage} />;
  } else {
    content = (
      <HomePage
        setPage={setPage}
        onOpenProduto={abrirProduto}
        onOpenCategoria={abrirCategoria}
        onBuscar={abrirBusca}
        isAuthed={!!auth.role}
        carrinhoQtd={carrinhoQtd}
      />
    );
  }

  return (
    <div className="min-h-screen bg-bg text-ink">
      <Header page={page} setPage={setPage} role={auth.role} isAuthed={!!auth.role} onLogout={handleLogout} carrinhoQtd={carrinhoQtd} />
      {content}
    </div>
  );
}
