import { useEffect, useState } from "react";
import { ArrowLeft, UploadCloud, Star, X, Video, Sparkles, Loader2, Clock, FileText } from "lucide-react";
import { apiJson, formatarPrevisaoDespacho } from "../../api.js";
import AddressAutocomplete from "../../components/AddressAutocomplete.jsx";
import DeliveryRadiusMap from "../../components/DeliveryRadiusMap.jsx";

const inputClass =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 text-ink focus:outline-none focus:ring-2 focus:ring-accent";

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="block text-sm font-semibold text-ink mb-1">{label}</span>
      {children}
    </label>
  );
}

const EMPTY = {
  titulo: "",
  descricao: "",
  categoriaId: "",
  pesoKg: "",
  volumeM3: "",
  quantidadeTotal: 1,
  valorDiaria: "",
  valorSemanal: "",
  valorMensal: "",
  aceitaEntrega: true,
  enderecoRetiradaOverride: "",
  contratoTexto: "",
  valorReposicao: "",
};

export default function VendorProductEditPage({ produtoId, onBack, onSalvo }) {
  const [id, setId] = useState(produtoId);
  const [form, setForm] = useState(EMPTY);
  const [endereco, setEndereco] = useState(null);
  const [raioEntregaKmOverride, setRaioEntregaKmOverride] = useState(null);
  const [enderecoVendedor, setEnderecoVendedor] = useState(null);
  const [horarioFuncionamentoVendedor, setHorarioFuncionamentoVendedor] = useState(null);
  const [categorias, setCategorias] = useState([]);
  const [categoriaInicial, setCategoriaInicial] = useState("");
  const [fotos, setFotos] = useState([]);
  const [videoPath, setVideoPath] = useState(null);
  const [status, setStatus] = useState("rascunho");
  const [motivoReprovacao, setMotivoReprovacao] = useState(null);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [criandoRascunho, setCriandoRascunho] = useState(false);
  const [gerandoDescricao, setGerandoDescricao] = useState(false);
  const [gerandoContrato, setGerandoContrato] = useState(false);
  const [carregandoModelo, setCarregandoModelo] = useState(false);

  useEffect(() => {
    apiJson("/categorias").then(setCategorias).catch(() => {});
    apiJson("/vendedores/me")
      .then((v) => {
        setEnderecoVendedor({ endereco: v.enderecoRetirada, lat: v.enderecoLat, lng: v.enderecoLng });
        setHorarioFuncionamentoVendedor(v.horarioFuncionamento);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!id) return;
    apiJson(`/produtos/vendedor/${id}/editar`).then((p) => {
      setForm({
        titulo: p.titulo === "Novo produto" ? "" : p.titulo,
        descricao: p.descricao,
        categoriaId: p.categoriaId,
        pesoKg: p.pesoKg ?? "",
        volumeM3: p.volumeM3 ?? "",
        quantidadeTotal: p.quantidadeTotal ?? 1,
        valorDiaria: p.valorDiaria ?? "",
        valorSemanal: p.valorSemanal,
        valorMensal: p.valorMensal,
        aceitaEntrega: p.aceitaEntrega,
        enderecoRetiradaOverride: p.enderecoRetiradaOverride,
        contratoTexto: p.contratoTexto,
        valorReposicao: p.valorReposicao ?? "",
      });
      setEndereco(
        p.enderecoRetiradaOverride
          ? { endereco: p.enderecoRetiradaOverride, lat: p.enderecoLat, lng: p.enderecoLng, bairro: p.enderecoBairroOverride }
          : null
      );
      setRaioEntregaKmOverride(p.raioEntregaKmOverride);
      setFotos(p.fotos);
      setVideoPath(p.videoPath);
      setStatus(p.status);
      setMotivoReprovacao(p.motivoReprovacao);
    });
  }, [id]);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function comecarRascunho() {
    if (!categoriaInicial) {
      setErro("Escolha uma categoria pra começar.");
      return;
    }
    setErro("");
    setCriandoRascunho(true);
    try {
      const { id: novoId } = await apiJson("/produtos", {
        method: "POST",
        body: JSON.stringify({ categoriaId: categoriaInicial }),
        headers: { "Content-Type": "application/json" },
      });
      setId(novoId);
    } catch (err) {
      setErro(err.message || "Não foi possível começar o cadastro.");
    } finally {
      setCriandoRascunho(false);
    }
  }

  // Mudar fotos, vídeo ou textos de um produto aprovado manda ele de volta pra análise no servidor.
  function atualizarStatus() {
    apiJson(`/produtos/vendedor/${id}/editar`)
      .then((p) => {
        setStatus(p.status);
        setMotivoReprovacao(p.motivoReprovacao);
      })
      .catch(() => {});
  }

  async function salvar() {
    setErro("");
    setSalvando(true);
    try {
      await apiJson(`/produtos/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          ...form,
          enderecoRetiradaOverride: endereco?.endereco || "",
          enderecoRetiradaOverrideLat: endereco?.lat,
          enderecoRetiradaOverrideLng: endereco?.lng,
          enderecoRetiradaOverrideBairro: endereco?.bairro,
          raioEntregaKmOverride,
        }),
        headers: { "Content-Type": "application/json" },
      });
      atualizarStatus();
    } catch (err) {
      setErro(err.message || "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function enviarFotos(files) {
    const formData = new FormData();
    Array.from(files).forEach((f) => formData.append("fotos", f));
    try {
      const novas = await apiJson(`/produtos/${id}/fotos`, { method: "POST", body: formData });
      setFotos((f) => [...f, ...novas]);
      atualizarStatus();
    } catch (err) {
      setErro(err.message);
    }
  }

  async function removerFoto(fotoId) {
    await apiJson(`/produtos/${id}/fotos/${fotoId}`, { method: "DELETE" });
    setFotos((f) => f.filter((foto) => foto.id !== fotoId));
    atualizarStatus();
  }

  async function enviarVideo(file) {
    const formData = new FormData();
    formData.append("video", file);
    try {
      const { videoPath: novoPath } = await apiJson(`/produtos/${id}/video`, { method: "POST", body: formData });
      setVideoPath(novoPath);
      atualizarStatus();
    } catch (err) {
      setErro(err.message);
    }
  }

  async function gerarDescricao() {
    setErro("");
    setGerandoDescricao(true);
    try {
      const { titulo, descricao } = await apiJson(`/produtos/${id}/gerar-descricao`, { method: "POST" });
      setForm((f) => ({ ...f, titulo: titulo || f.titulo, descricao: descricao || f.descricao }));
    } catch (err) {
      setErro(err.message || "Não foi possível gerar a descrição.");
    } finally {
      setGerandoDescricao(false);
    }
  }

  function podeSubstituirContrato(oque) {
    return !form.contratoTexto.trim() || window.confirm(`Substituir o contrato atual ${oque}? O texto que está no campo será trocado.`);
  }

  async function usarModeloDaCategoria() {
    if (!podeSubstituirContrato("pelo modelo da categoria")) return;
    setErro("");
    setCarregandoModelo(true);
    try {
      const { texto, categoriaNome } = await apiJson(`/produtos/vendedor/modelo-contrato/${form.categoriaId}`);
      if (!texto) setErro(`A categoria ${categoriaNome} não tem modelo de contrato — escreva o seu ou gere com IA.`);
      else setForm((f) => ({ ...f, contratoTexto: texto }));
    } catch (err) {
      setErro(err.message || "Não foi possível carregar o modelo.");
    } finally {
      setCarregandoModelo(false);
    }
  }

  async function gerarContrato() {
    if (!podeSubstituirContrato("por um gerado com IA")) return;
    setErro("");
    setGerandoContrato(true);
    try {
      const { contratoTexto } = await apiJson(`/produtos/${id}/gerar-contrato`, { method: "POST" });
      setForm((f) => ({ ...f, contratoTexto: contratoTexto || f.contratoTexto }));
    } catch (err) {
      setErro(err.message || "Não foi possível gerar o contrato.");
    } finally {
      setGerandoContrato(false);
    }
  }

  async function publicar() {
    setErro("");
    try {
      const resultado = await apiJson(`/produtos/${id}/publicar`, { method: "POST" });
      setStatus(resultado.status);
      setMotivoReprovacao(null);
      onSalvo?.();
    } catch (err) {
      setErro(err.message);
    }
  }

  if (!id) {
    return (
      <div className="max-w-md mx-auto px-4 py-10">
        <button onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-ink mb-4">
          <ArrowLeft size={16} />
          Voltar
        </button>
        <h1 className="text-2xl font-bold text-ink mb-2">Novo produto</h1>
        <p className="text-ink-muted mb-6">
          Escolha a categoria pra começar — no próximo passo você envia as fotos e a gente ajuda a escrever o resto.
        </p>
        <Field label="Categoria">
          <select className={inputClass} value={categoriaInicial} onChange={(e) => setCategoriaInicial(e.target.value)}>
            <option value="">Selecione...</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </Field>
        {erro && <p className="text-sm text-danger mt-3">{erro}</p>}
        <button
          onClick={comecarRascunho}
          disabled={criandoRascunho}
          className="w-full mt-4 bg-accent text-white font-bold py-3 rounded-full disabled:opacity-50"
        >
          {criandoRascunho ? "Criando..." : "Começar"}
        </button>
      </div>
    );
  }

  const totalFotos = fotos.length;

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 pb-16">
      <button onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-ink mb-4">
        <ArrowLeft size={16} />
        Voltar
      </button>

      <h1 className="text-2xl font-bold text-ink mb-1">Editar produto</h1>
      <p className="text-ink-muted text-sm mb-4">
        Envie as fotos primeiro — elas são usadas pra gerar o nome e a descrição automaticamente.
      </p>
      {status === "em_analise" && (
        <p className="text-sm bg-brand-light text-ink rounded-lg p-3 mb-4">
          <b>Em análise:</b> a PLOC está conferindo este produto. Ele aparece no site assim que for aprovado.
        </p>
      )}
      {status === "reprovado" && (
        <p className="text-sm bg-danger-light text-danger rounded-lg p-3 mb-4">
          <b>Reprovado:</b> {motivoReprovacao || "fale com a PLOC."} Corrija e envie de novo para aprovação.
        </p>
      )}
      {status === "publicado" && (
        <p className="text-xs text-ink-muted mb-4">
          Este produto está no ar. Se mudar título, descrição, categoria, fotos, vídeo ou o texto do contrato, ele volta
          para a aprovação da PLOC e sai do site até ser aprovado de novo. Preço, estoque e endereço podem mudar à vontade.
        </p>
      )}

      <h2 className="text-lg font-bold text-ink mb-2">1. Fotos ({totalFotos}/10 — mínimo 3)</h2>
      <div className="grid grid-cols-3 gap-2 mb-3">
        {fotos.map((f) => (
          <div key={f.id} className="relative aspect-square rounded-lg overflow-hidden bg-accent-light">
            <img src={`/api/uploads/${f.path}`} alt="" className="w-full h-full object-cover" />
            {f.capa && <Star className="absolute top-1 left-1 text-accent fill-accent" size={16} />}
            <button onClick={() => removerFoto(f.id)} className="absolute top-1 right-1 bg-surface/90 rounded-full p-1 text-danger">
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
      <label className="inline-flex items-center gap-1.5 text-sm font-semibold px-3 py-2 rounded-lg border border-border text-ink cursor-pointer">
        <UploadCloud size={16} />
        Enviar fotos
        <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => enviarFotos(e.target.files)} />
      </label>

      <h2 className="text-lg font-bold text-ink mt-6 mb-2">Vídeo (opcional)</h2>
      {videoPath && <video controls className="w-full rounded-lg mb-2" src={`/api/uploads/${videoPath}`} />}
      <label className="inline-flex items-center gap-1.5 text-sm font-semibold px-3 py-2 rounded-lg border border-border text-ink cursor-pointer">
        <Video size={16} />
        {videoPath ? "Trocar vídeo" : "Enviar vídeo"}
        <input type="file" accept="video/*" className="hidden" onChange={(e) => e.target.files[0] && enviarVideo(e.target.files[0])} />
      </label>

      <hr className="border-border my-6" />

      <h2 className="text-lg font-bold text-ink mb-2">2. Gerar com IA</h2>
      <p className="text-xs text-ink-muted mb-3">Usa as fotos enviadas acima — precisa de pelo menos 1 foto.</p>
      <div className="flex flex-wrap gap-2 mb-6">
        <button
          type="button"
          onClick={gerarDescricao}
          disabled={gerandoDescricao || totalFotos === 0}
          className="inline-flex items-center gap-1.5 text-sm font-semibold px-3 py-2 rounded-lg bg-secondary text-white disabled:opacity-50"
        >
          {gerandoDescricao ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
          Gerar nome e descrição
        </button>
      </div>

      <h2 className="text-lg font-bold text-ink mb-2">3. Revise e complete</h2>
      <div className="space-y-4">
        <Field label="Título">
          <input className={inputClass} value={form.titulo} onChange={(e) => update("titulo", e.target.value)} />
        </Field>
        <Field label="Descrição">
          <textarea rows={3} className={inputClass} value={form.descricao} onChange={(e) => update("descricao", e.target.value)} />
        </Field>
        <Field label="Categoria">
          <select className={inputClass} value={form.categoriaId} onChange={(e) => update("categoriaId", e.target.value)}>
            <option value="">Selecione...</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Peso (kg)">
            <input type="number" step="0.1" className={inputClass} value={form.pesoKg} onChange={(e) => update("pesoKg", e.target.value)} />
          </Field>
          <Field label="Volume (m³)">
            <input type="number" step="0.01" className={inputClass} value={form.volumeM3} onChange={(e) => update("volumeM3", e.target.value)} />
          </Field>
          <Field label="Quantidade em estoque">
            <input type="number" min={1} className={inputClass} value={form.quantidadeTotal} onChange={(e) => update("quantidadeTotal", e.target.value)} />
          </Field>
          <Field label="Valor da diária (R$)">
            <input type="number" step="0.01" className={inputClass} value={form.valorDiaria} onChange={(e) => update("valorDiaria", e.target.value)} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Valor semanal (R$) — opcional">
            <input
              type="number"
              step="0.01"
              className={inputClass}
              value={form.valorSemanal}
              onChange={(e) => update("valorSemanal", e.target.value)}
              placeholder={form.valorDiaria ? `Padrão: ${(form.valorDiaria * 4).toFixed(2)}` : ""}
            />
          </Field>
          <Field label="Valor mensal (R$) — opcional">
            <input
              type="number"
              step="0.01"
              className={inputClass}
              value={form.valorMensal}
              onChange={(e) => update("valorMensal", e.target.value)}
              placeholder={form.valorDiaria ? `Padrão: ${(form.valorDiaria * 10).toFixed(2)}` : ""}
            />
          </Field>
        </div>
        <p className="text-xs text-ink-muted -mt-2">
          Deixe em branco pra usar o cálculo automático (diária × 4 pra semanal, diária × 10 pra mensal). Preencha se
          quiser oferecer um desconto pra quem aluga por mais tempo.
        </p>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={form.aceitaEntrega} onChange={(e) => update("aceitaEntrega", e.target.checked)} />
          Faço entrega deste produto (além de retirada no local)
        </label>
        {(() => {
          const previsao = formatarPrevisaoDespacho(horarioFuncionamentoVendedor);
          return previsao ? (
            <p className="flex items-center gap-1.5 text-sm text-ink-muted bg-surface border border-border rounded-lg px-3 py-2">
              <Clock size={16} /> É assim que o cliente vai ver a previsão: "{previsao}"
            </p>
          ) : (
            <p className="text-xs text-ink-muted">
              Configure os dias e horários de despacho no seu perfil pra mostrar a previsão de entrega ao cliente.
            </p>
          );
        })()}
        <AddressAutocomplete
          value={endereco}
          onSelect={setEndereco}
          label="Endereço de retirada específico deste produto (opcional)"
          placeholder="Deixe em branco pra usar o endereço do seu cadastro"
        />
        <DeliveryRadiusMap
          origem={endereco || enderecoVendedor}
          raioKm={raioEntregaKmOverride}
          onChange={setRaioEntregaKmOverride}
          label="Raio de entrega deste produto (opcional — deixe em branco pra usar o padrão do seu cadastro)"
        />
        <Field label="Valor de reposição por unidade (R$) — opcional">
          <input
            type="number"
            step="0.01"
            className={inputClass}
            value={form.valorReposicao}
            onChange={(e) => update("valorReposicao", e.target.value)}
            placeholder="Quanto custa comprar um igual hoje"
          />
        </Field>
        <p className="text-xs text-ink-muted -mt-2">
          Vai no contrato como valor cobrado em caso de perda, furto ou destruição. Use um valor honesto — valor acima
          do real pode ser reduzido pelo juiz.
        </p>
        <div className="space-y-2">
          <span className="block text-sm font-semibold text-ink">Contrato de locação deste produto</span>
          <p className="text-xs text-ink-muted">
            Já vem com o modelo da PLOC para a categoria. Edite à vontade, troque pelo seu ou gere um com IA. Você pode
            escrever "LOCADORA" (você) e "LOCATÁRIO" (o cliente): os nomes, documentos, endereços, valores, período e
            local entram sozinhos no <b>Quadro Resumo</b> no topo do contrato, na hora do aluguel. A PLOC também
            acrescenta, sem poder editar, as cláusulas de que ela é só intermediária e o registro do aceite do cliente.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={usarModeloDaCategoria}
              disabled={carregandoModelo || !form.categoriaId}
              className="inline-flex items-center gap-1.5 text-sm font-semibold px-3 py-2 rounded-lg border border-border text-ink disabled:opacity-50"
            >
              {carregandoModelo ? <Loader2 size={16} className="animate-spin" /> : <FileText size={16} />}
              Usar o modelo da categoria
            </button>
            <button
              type="button"
              onClick={gerarContrato}
              disabled={gerandoContrato || totalFotos === 0}
              title={totalFotos === 0 ? "Envie pelo menos 1 foto antes" : ""}
              className="inline-flex items-center gap-1.5 text-sm font-semibold px-3 py-2 rounded-lg bg-secondary text-white disabled:opacity-50"
            >
              {gerandoContrato ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
              Gerar contrato com IA
            </button>
          </div>
          <textarea
            rows={14}
            className={`${inputClass} text-sm`}
            value={form.contratoTexto}
            onChange={(e) => update("contratoTexto", e.target.value)}
            aria-label="Contrato de locação deste produto"
          />
        </div>

        {erro && <p className="text-sm text-danger">{erro}</p>}

        <button onClick={salvar} disabled={salvando} className="w-full bg-accent text-white font-bold py-3 rounded-full disabled:opacity-50">
          {salvando ? "Salvando..." : "Salvar"}
        </button>

        {!["publicado", "em_analise"].includes(status) && (
          <button onClick={publicar} className="w-full bg-secondary text-white font-bold py-3 rounded-full">
            {status === "reprovado" ? "Enviar de novo para aprovação" : "Enviar para aprovação"}
          </button>
        )}
      </div>
    </div>
  );
}
