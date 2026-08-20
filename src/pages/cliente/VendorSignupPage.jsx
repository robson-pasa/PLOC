import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { postJson } from "../../api.js";
import AddressAutocomplete from "../../components/AddressAutocomplete.jsx";
import DeliveryRadiusMap from "../../components/DeliveryRadiusMap.jsx";

const EMPTY = {
  nomeFantasia: "",
  cpfCnpj: "",
  email: "",
  senha: "",
  telefone: "",
  chavePix: "",
};

const inputClass =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent";

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="block text-sm font-semibold text-ink mb-1">{label}</span>
      {children}
    </label>
  );
}

export default function VendorSignupPage({ setPage }) {
  const [form, setForm] = useState(EMPTY);
  const [endereco, setEndereco] = useState(null);
  const [raioEntregaKm, setRaioEntregaKm] = useState(null);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState("");
  const [feito, setFeito] = useState(false);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function submit(e) {
    e.preventDefault();
    setErro("");
    if (!endereco?.lat) {
      setErro("Selecione o endereço de retirada na lista de sugestões.");
      return;
    }
    setLoading(true);
    try {
      await postJson("/auth/vendedor/cadastro", {
        ...form,
        enderecoRetirada: endereco.endereco,
        enderecoRetiradaLat: endereco.lat,
        enderecoRetiradaLng: endereco.lng,
        raioEntregaKm,
      });
      setFeito(true);
    } catch (err) {
      setErro(err.message || "Não foi possível enviar o cadastro.");
    } finally {
      setLoading(false);
    }
  }

  if (feito) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <CheckCircle2 className="mx-auto text-secondary mb-4" size={56} />
        <h1 className="text-2xl font-bold text-ink mb-2">Cadastro enviado!</h1>
        <p className="text-ink-muted mb-6">
          Nossa equipe vai analisar seus dados. Assim que for aprovado, você poderá entrar com seu email e senha.
        </p>
        <button onClick={() => setPage("login")} className="text-accent-dark font-semibold underline">
          Ir para o login
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-10">
      <h1 className="text-2xl font-bold text-ink mb-1">Seja um fornecedor</h1>
      <p className="text-ink-muted mb-6">Cadastre-se para anunciar seus produtos para locação.</p>

      <form onSubmit={submit} className="space-y-4">
        <Field label="Nome fantasia / do negócio">
          <input required className={inputClass} value={form.nomeFantasia} onChange={(e) => update("nomeFantasia", e.target.value)} />
        </Field>
        <Field label="CPF ou CNPJ">
          <input required className={inputClass} value={form.cpfCnpj} onChange={(e) => update("cpfCnpj", e.target.value)} />
        </Field>
        <Field label="Email">
          <input required type="email" className={inputClass} value={form.email} onChange={(e) => update("email", e.target.value)} />
        </Field>
        <Field label="Senha">
          <input required type="password" className={inputClass} value={form.senha} onChange={(e) => update("senha", e.target.value)} />
        </Field>
        <Field label="Telefone">
          <input required className={inputClass} value={form.telefone} onChange={(e) => update("telefone", e.target.value)} />
        </Field>
        <AddressAutocomplete value={endereco} onSelect={setEndereco} label="Endereço de retirada dos produtos" />
        <DeliveryRadiusMap origem={endereco} raioKm={raioEntregaKm} onChange={setRaioEntregaKm} />
        <Field label="Chave PIX para receber os pagamentos">
          <input className={inputClass} value={form.chavePix} onChange={(e) => update("chavePix", e.target.value)} />
        </Field>

        {erro && <p className="text-sm text-danger">{erro}</p>}

        <button type="submit" disabled={loading} className="w-full bg-accent text-white font-bold py-3 rounded-full disabled:opacity-50">
          {loading ? "Enviando..." : "Enviar cadastro"}
        </button>
      </form>
    </div>
  );
}
