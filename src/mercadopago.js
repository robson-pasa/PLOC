let sdkPromise = null;
let instancia = null;

function carregarScript() {
  if (window.MercadoPago) return Promise.resolve();
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://sdk.mercadopago.com/js/v2";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Não foi possível carregar o SDK do Mercado Pago."));
    document.head.appendChild(script);
  });
  return sdkPromise;
}

export async function getMercadoPago(publicKey) {
  await carregarScript();
  if (!instancia) {
    instancia = new window.MercadoPago(publicKey, { locale: "pt-BR" });
  }
  return instancia;
}
