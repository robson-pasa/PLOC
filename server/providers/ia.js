const OPENAI_URL = "https://api.openai.com/v1/chat/completions";
const MODEL = "gpt-4o-mini";

function erro(status, mensagem, detalhe) {
  const e = new Error(mensagem);
  e.status = status;
  if (detalhe) e.detalhe = detalhe;
  return e;
}

async function chamarOpenAI(messages, { maxTokens = 700 } = {}) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw erro(503, "Integração com IA não configurada — falta a chave da OpenAI (OPENAI_API_KEY).");
  }

  const res = await fetch(OPENAI_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model: MODEL, messages, max_tokens: maxTokens, temperature: 0.6 }),
  });

  if (!res.ok) {
    const texto = await res.text().catch(() => "");
    throw erro(502, "A IA não conseguiu responder agora. Tente de novo em instantes.", texto);
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content?.trim() || "";
}

function conteudoImagens(fotosBase64) {
  return fotosBase64.slice(0, 4).map((url) => ({ type: "image_url", image_url: { url } }));
}

export async function gerarDescricao({ fotosBase64, categoriaNome }) {
  if (!fotosBase64?.length) throw erro(400, "Envie pelo menos uma foto antes de gerar a descrição.");

  const texto = await chamarOpenAI([
    {
      role: "system",
      content:
        'Você ajuda fornecedores de um marketplace de locação (estilo iFood, mas pra alugar produtos) a cadastrar itens. ' +
        'Responda SEMPRE em JSON válido, só o JSON, sem markdown, no formato {"titulo": "...", "descricao": "..."}. ' +
        "O título tem no máximo 60 caracteres e chama atenção do cliente. A descrição tem de 2 a 4 frases em português do Brasil, " +
        "descrevendo o item com base no que aparece nas fotos (tipo, estado de conservação aparente, características visíveis).",
    },
    {
      role: "user",
      content: [
        {
          type: "text",
          text: `Categoria do produto: ${categoriaNome || "não informada"}. Gere um título e uma descrição pra esse produto de locação com base nas fotos.`,
        },
        ...conteudoImagens(fotosBase64),
      ],
    },
  ]);

  try {
    const json = JSON.parse(texto.replace(/```json|```/g, "").trim());
    return { titulo: (json.titulo || "").slice(0, 120), descricao: json.descricao || "" };
  } catch {
    return { titulo: "", descricao: texto };
  }
}

export async function gerarContrato({ fotosBase64, titulo, categoriaNome, pesoKg, volumeM3 }) {
  if (!fotosBase64?.length) throw erro(400, "Envie pelo menos uma foto antes de gerar o contrato.");

  const texto = await chamarOpenAI([
    {
      role: "system",
      content:
        "Você ajuda fornecedores de um marketplace de locação a redigir as condições do contrato de locação de um produto, " +
        "pela lei brasileira (locação de coisas, arts. 565 a 578 do Código Civil; CDC quando o cliente é consumidor). " +
        "Responda em texto simples (sem markdown), em português do Brasil, em cláusulas numeradas no formato " +
        '"Cláusula 1 – Título. Texto.", uma por parágrafo, de 8 a 14 cláusulas, adaptadas ao tipo de produto das fotos. ' +
        "Chame o fornecedor de LOCADORA e o cliente de LOCATÁRIO. Cubra: objeto (o bem descrito no Quadro Resumo), entrega e " +
        "vistoria por fotos, uso adequado e proibições, capacidade técnica/habilitação e EPIs quando o produto exigir, guarda e " +
        "conservação, responsabilidade do LOCATÁRIO por danos, perda, furto e acidentes durante a locação, valor de reposição " +
        "(o indicado no Quadro Resumo), atraso na devolução (diária + 20%), defeitos e manutenção, rescisão, e foro. " +
        "Multas proporcionais: no máximo 2% de mora se o LOCATÁRIO for consumidor. " +
        "NÃO escreva nomes, CPF, CNPJ, endereços, telefones, valores em reais, datas nem prazo da locação — tudo isso fica no " +
        'Quadro Resumo que o sistema coloca no topo; refira-se a ele ("indicado no Quadro Resumo"). ' +
        "NÃO escreva nada sobre a plataforma PLOC — as cláusulas dela são acrescentadas automaticamente.",
    },
    {
      role: "user",
      content: [
        {
          type: "text",
          text: `Produto: ${titulo || "produto para locação"}. Categoria: ${categoriaNome || "não informada"}. Peso: ${
            pesoKg || "não informado"
          }kg. Volume: ${volumeM3 || "não informado"}m³. Use as fotos pra entender o tipo e o estado do item.`,
        },
        ...conteudoImagens(fotosBase64),
      ],
    },
  ], { maxTokens: 2500 });

  return { contratoTexto: texto };
}
