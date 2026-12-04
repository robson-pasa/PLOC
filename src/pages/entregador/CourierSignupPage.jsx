import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { apiJson, postJson } from "../../api.js";
import AddressAutocomplete from "../../components/AddressAutocomplete.jsx";
import DeliveryRadiusMap from "../../components/DeliveryRadiusMap.jsx";
import ContractAcceptBox from "../../components/ContractAcceptBox.jsx";
import { VehiclePicker } from "../../components/VehicleIcon.jsx";

const EMPTY = { nome: "", cpf: "", email: "", senha: "", telefone: "", veiculo: "", placa: "", chavePix: "", chavePixTipo: "" };

const TIPOS_CHAVE_PIX = [
  { value: "", label: "Selecione..." },
  { value: "CPF", label: "CPF" },
  { value: "EMAIL", label: "E-mail" },
  { value: "TELEFONE", label: "Telefone" },
  { value: "ALEATORIA", label: "Chave aleatória" },
];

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

function termos(percentual) {
  return `TERMOS DO ENTREGADOR PARCEIRO PLOC

1. O ENTREGADOR é profissional autônomo e independente. Não há vínculo de emprego, subordinação, exclusividade nem horário com a PLOC: ele aceita só as entregas que quiser.
2. A PLOC é apenas a plataforma que oferece as entregas e repassa o pagamento; não é transportadora nem responde pelo transporte.
3. O ENTREGADOR é o único responsável pelo seu veículo, documentos (CNH quando exigida), manutenção, combustível, multas, seguro e pela própria segurança, e por respeitar as leis de trânsito.
4. Ao aceitar uma entrega, o ENTREGADOR passa a ser responsável pela guarda do produto desde a retirada no fornecedor até a entrega ao cliente, e responde por perda, furto ou dano que causar nesse período.
5. O ENTREGADOR só aceita entregas que o seu veículo comporta com segurança, e confere o produto na retirada.
6. Pagamento: o ENTREGADOR recebe o valor do frete menos ${Number(percentual ?? 15).toLocaleString("pt-BR")}% da PLOC, por PIX na chave cadastrada (que deve estar no seu CPF), depois que o cliente confirmar que recebeu o produto.
7. Os dados de clientes e fornecedores são usados só para a entrega e não podem ser guardados nem usados para outros fins (Lei 13.709/2018).
8. A PLOC pode suspender o cadastro em caso de reclamações, fraude ou descumprimento destes termos.`;
}

export default function CourierSignupPage({ setPage }) {
  const [form, setForm] = useState(EMPTY);
  const [endereco, setEndereco] = useState(null);
  const [raio, setRaio] = useState(15);
  const [config, setConfig] = useState(null);
  const [aceito, setAceito] = useState(false);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState("");
  const [feito, setFeito] = useState(false);

  useEffect(() => {
    apiJson("/admin-config/publicas").then(setConfig).catch(() => {});
  }, []);

  const update = (campo, valor) => setForm((f) => ({ ...f, [campo]: valor }));
  const precisaPlaca = ["moto", "carro", "pickup", "caminhao"].includes(form.veiculo);

  async function submit(e) {
    e.preventDefault();
    setErro("");
    if (!form.veiculo) return setErro("Escolha o tipo de veículo.");
    if (!endereco?.lat) return setErro("Selecione o seu endereço base na lista de sugestões.");
    if (!aceito) return setErro("É preciso aceitar os termos do entregador.");
    setLoading(true);
    try {
      await postJson("/entregadores/cadastro", {
        ...form,
        enderecoBase: endereco.endereco,
        enderecoLat: endereco.lat,
        enderecoLng: endereco.lng,
        raioAtuacaoKm: raio,
        termosAceitos: true,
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
          A PLOC vai conferir seus dados. Quando for aprovado, você entra com seu email e senha e começa a receber avisos de
          entrega por SMS.
        </p>
        <button onClick={() => setPage("login")} className="text-accent-dark font-semibold underline">
          Ir para o login
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-10">
      <h1 className="text-2xl font-bold text-ink mb-1">Seja entregador</h1>
      <p className="text-ink-muted mb-6">
        Receba por SMS as entregas da sua região que cabem no seu veículo. O primeiro que aceitar leva.
      </p>

      <form onSubmit={submit} className="space-y-4">
        <div>
          <span className="block text-sm font-semibold text-ink mb-2">Seu veículo</span>
          <VehiclePicker value={form.veiculo} onChange={(v) => update("veiculo", v)} />
          <p className="text-xs text-ink-muted mt-1">
            Você recebe as entregas que cabem no seu veículo — quem tem carro também recebe as de moto e bicicleta.
          </p>
        </div>
        {precisaPlaca && (
          <Field label="Placa do veículo">
            <input required className={inputClass} value={form.placa} onChange={(e) => update("placa", e.target.value.toUpperCase())} />
          </Field>
        )}
        <Field label="Nome completo">
          <input required className={inputClass} value={form.nome} onChange={(e) => update("nome", e.target.value)} />
        </Field>
        <Field label="CPF">
          <input required inputMode="numeric" className={inputClass} value={form.cpf} onChange={(e) => update("cpf", e.target.value)} />
        </Field>
        <Field label="Celular (recebe os avisos de entrega)">
          <input required inputMode="tel" className={inputClass} placeholder="(67) 99999-9999" value={form.telefone} onChange={(e) => update("telefone", e.target.value)} />
        </Field>
        <Field label="Email">
          <input required type="email" className={inputClass} value={form.email} onChange={(e) => update("email", e.target.value)} />
        </Field>
        <Field label="Senha (mínimo 6 caracteres)">
          <input required type="password" minLength={6} className={inputClass} value={form.senha} onChange={(e) => update("senha", e.target.value)} />
        </Field>
        <AddressAutocomplete value={endereco} onSelect={setEndereco} label="Endereço base (de onde você costuma sair)" />
        <DeliveryRadiusMap
          origem={endereco}
          raioKm={raio}
          onChange={(v) => setRaio(v ?? 15)}
          label="Até que distância você aceita buscar entregas (km)"
        />
        <div className="grid grid-cols-2 gap-2">
          <Field label="Chave PIX (no seu CPF)">
            <input required className={inputClass} value={form.chavePix} onChange={(e) => update("chavePix", e.target.value)} />
          </Field>
          <Field label="Tipo de chave PIX">
            <select required className={inputClass} value={form.chavePixTipo} onChange={(e) => update("chavePixTipo", e.target.value)}>
              {TIPOS_CHAVE_PIX.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <ContractAcceptBox
          contratoTexto={termos(config?.freteComissaoPercentual)}
          aceito={aceito}
          onChange={setAceito}
          titulo="Termos do entregador"
          textoAceite="Li e aceito os termos do entregador parceiro, incluindo que sou autônomo e responsável pelo produto durante a entrega."
        />

        {erro && <p className="text-sm text-danger">{erro}</p>}
        <button type="submit" disabled={loading} className="w-full bg-accent text-white font-bold py-3 rounded-full disabled:opacity-50">
          {loading ? "Enviando..." : "Enviar cadastro"}
        </button>
      </form>
    </div>
  );
}
