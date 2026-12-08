import { useEffect, useState } from "react";
import {
  getToken,
  setToken,
  decodeToken,
  getCarrinho,
  getLocalizacao,
  setLocalizacao,
  getPagamentoPendente,
  setPagamentoPendente,
} from "./api.js";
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
import CourierSignupPage from "./pages/entregador/CourierSignupPage.jsx";
import CourierPanelPage from "./pages/entregador/CourierPanelPage.jsx";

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
  // Link do SMS de entrega (?entrega=ID) abre o painel do entregador; PIX gerado e
  // ainda não pago abre direto na tela do QR Code (ver getPagamentoPendente).
  const [entregaDestaque] = useState(() => new URLSearchParams(window.location.search).get("entrega"));
  const [page, setPage] = useState(() =>
    new URLSearchParams(window.location.search).get("entrega") ? "entregadorPainel" : getPagamentoPendente() ? "pagamento" : "home"
  );
  const [auth, setAuth] = useState(initialAuth);
  const [carrinho, setCarrinho] = useState(getCarrinho);
  const [selectedProdutoId, setSelectedProdutoId] = useState(null);
  const [categoriaFiltro, setCategoriaFiltro] = useState(null);
  const [buscaFiltro, setBuscaFiltro] = useState(null);
  const [selectedProdutoEditId, setSelectedProdutoEditId] = useState(null);
  const [checkoutResultado, setCheckoutResultado] = useState(getPagamentoPendente);
  const [localizacao, setLocalizacaoState] = useState(getLocalizacao);

  function atualizarCarrinho() {
    setCarrinho(getCarrinho());
  }

  function aplicarLocalizacao(loc) {
    setLocalizacao(loc);
    setLocalizacaoState(loc);
  }

  // Navegação empurra estado pro histórico do navegador — sem isso, o gesto/botão nativo de
  // "voltar" saía do app inteiro (reload) em vez de navegar dentro dele.
  function navegar(novaPagina, extra = {}) {
    setPage(novaPagina);
    if ("produtoId" in extra) setSelectedProdutoId(extra.produtoId);
    if ("categoriaId" in extra) setCategoriaFiltro(extra.categoriaId);
    if ("busca" in extra) setBuscaFiltro(extra.busca);
    if ("produtoEditId" in extra) setSelectedProdutoEditId(extra.produtoEditId);
    window.history.pushState({ page: novaPagina, ...extra }, "");
  }

  useEffect(() => {
    window.history.replaceState({ page: entregaDestaque ? "entregadorPainel" : getPagamentoPendente() ? "pagamento" : "home" }, "");
    function aoVoltar(e) {
      const state = e.state || { page: "home" };
      setPage(state.page);
      if ("produtoId" in state) setSelectedProdutoId(state.produtoId);
      if ("categoriaId" in state) setCategoriaFiltro(state.categoriaId);
      if ("busca" in state) setBuscaFiltro(state.busca);
      if ("produtoEditId" in state) setSelectedProdutoEditId(state.produtoEditId);
    }
    window.addEventListener("popstate", aoVoltar);
    return () => window.removeEventListener("popstate", aoVoltar);
  }, []);

  useEffect(() => {
    if (page !== "catalogo" && categoriaFiltro !== null) setCategoriaFiltro(null);
    if (page !== "catalogo" && buscaFiltro !== null) setBuscaFiltro(null);
  }, [page]);

  function abrirProduto(id) {
    navegar("produto", { produtoId: id });
  }

  function abrirCategoria(categoriaId) {
    navegar("catalogo", { categoriaId });
  }

  function abrirBusca(termo) {
    navegar("catalogo", { busca: termo });
  }

  function handleLoggedIn({ role, id }) {
    setAuth({ role, id });
    navegar(role === "admin" ? "adminVendedores" : role === "entregador" ? "entregadorPainel" : "vendedorDashboard");
  }

  function handleLoggedInCliente({ role, id }) {
    setAuth({ role, id });
  }

  function handleClienteLoginStandalone({ role, id }) {
    setAuth({ role, id });
    navegar("minhasLocacoes");
  }

  function encerrarPagamento() {
    setPagamentoPendente(null);
    setCheckoutResultado(null);
  }

  function handleLogout() {
    setToken(null);
    setAuth({ role: null, id: null });
    navegar("home");
  }

  const carrinhoQtd = carrinho ? carrinho.itens.reduce((s, i) => s + i.quantidade, 0) : 0;

  let content;

  if (page === "catalogo") {
    content = (
      <CatalogPage
        onOpenProduto={abrirProduto}
        categoriaInicial={categoriaFiltro}
        buscaInicial={buscaFiltro}
        localizacao={localizacao}
      />
    );
  } else if (page === "produto") {
    content = (
      <ProductDetailPage
        produtoId={selectedProdutoId}
        onBack={() => navegar("catalogo")}
        onCarrinhoAtualizado={atualizarCarrinho}
        onIrParaCarrinho={() => navegar("carrinho")}
      />
    );
  } else if (page === "carrinho") {
    content = <CartPage carrinho={carrinho} onCarrinhoAtualizado={atualizarCarrinho} setPage={navegar} />;
  } else if (page === "checkout" && checkoutResultado) {
    // Voltar (gesto do celular) da tela do PIX cai aqui: mostra o mesmo pedido em vez de um checkout novo.
    content = (
      <PaymentPage
        resultado={checkoutResultado}
        onConcluido={() => {
          atualizarCarrinho();
          encerrarPagamento();
          navegar("minhasLocacoes");
        }}
        onAlterarPedido={() => {
          encerrarPagamento();
          navegar("checkout");
        }}
      />
    );
  } else if (page === "checkout") {
    content = carrinho ? (
      <CheckoutPage
        carrinho={carrinho}
        auth={auth}
        onLoggedInCliente={handleLoggedInCliente}
        onCheckoutComplete={(resultado) => {
          if (resultado.status === "pendente" && (resultado.qrCodeTexto || resultado.linkPagamento)) setPagamentoPendente(resultado);
          setCheckoutResultado(resultado);
          navegar("pagamento");
        }}
        setPage={navegar}
      />
    ) : (
      <CartPage carrinho={carrinho} onCarrinhoAtualizado={atualizarCarrinho} setPage={navegar} />
    );
  } else if (page === "pagamento") {
    content = checkoutResultado ? (
      <PaymentPage
        resultado={checkoutResultado}
        onConcluido={() => {
          atualizarCarrinho();
          encerrarPagamento();
          navegar("minhasLocacoes");
        }}
        onAlterarPedido={() => {
          encerrarPagamento();
          navegar("checkout");
        }}
      />
    ) : (
      <HomePage
        setPage={navegar}
        onOpenProduto={abrirProduto}
        onOpenCategoria={abrirCategoria}
        onBuscar={abrirBusca}
        isAuthed={!!auth.role}
        carrinhoQtd={carrinhoQtd}
        localizacao={localizacao}
      />
    );
  } else if (page === "minhasLocacoes") {
    content =
      auth.role === "cliente" ? (
        <MyRentalsPage />
      ) : (
        <ClientLoginPage onLoggedIn={handleClienteLoginStandalone} setPage={navegar} />
      );
  } else if (page === "clienteLogin") {
    content = <ClientLoginPage onLoggedIn={handleClienteLoginStandalone} setPage={navegar} />;
  } else if (page === "entregadorCadastro") {
    content = <CourierSignupPage setPage={navegar} />;
  } else if (page === "entregadorPainel") {
    content =
      auth.role === "entregador" ? (
        <CourierPanelPage entregaDestaque={entregaDestaque} />
      ) : (
        <LoginPage onLoggedIn={handleLoggedIn} setPage={navegar} />
      );
  } else if (page === "vendedorCadastro") {
    content = <VendorSignupPage setPage={navegar} />;
  } else if (page === "login") {
    content = <LoginPage onLoggedIn={handleLoggedIn} setPage={navegar} />;
  } else if (page === "vendedorDashboard") {
    content =
      auth.role === "vendedor" ? (
        <VendorDashboardPage
          vendedorId={auth.id}
          onEditarProduto={(id) => navegar("vendedorProdutoEditar", { produtoEditId: id })}
          onNovoProduto={() => navegar("vendedorProdutoEditar", { produtoEditId: null })}
        />
      ) : (
        <LoginPage onLoggedIn={handleLoggedIn} setPage={navegar} />
      );
  } else if (page === "vendedorProdutoEditar") {
    content =
      auth.role === "vendedor" ? (
        <VendorProductEditPage produtoId={selectedProdutoEditId} onBack={() => navegar("vendedorDashboard")} />
      ) : (
        <LoginPage onLoggedIn={handleLoggedIn} setPage={navegar} />
      );
  } else if (page === "adminVendedores") {
    content = auth.role === "admin" ? <AdminDashboardPage /> : <LoginPage onLoggedIn={handleLoggedIn} setPage={navegar} />;
  } else {
    content = (
      <HomePage
        setPage={navegar}
        onOpenProduto={abrirProduto}
        onOpenCategoria={abrirCategoria}
        onBuscar={abrirBusca}
        isAuthed={!!auth.role}
        carrinhoQtd={carrinhoQtd}
        localizacao={localizacao}
      />
    );
  }

  return (
    <div className="min-h-screen bg-bg text-ink">
      <Header
        page={page}
        setPage={navegar}
        role={auth.role}
        isAuthed={!!auth.role}
        onLogout={handleLogout}
        carrinhoQtd={carrinhoQtd}
        localizacao={localizacao}
        onLocalizacaoChange={aplicarLocalizacao}
      />
      {content}
    </div>
  );
}
