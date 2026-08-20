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
        "Você ajuda fornecedores de um marketplace de locação a redigir os termos e condições de uso de um produto alugado. " +
        "Responda em texto simples (sem markdown, sem títulos numerados em negrito), em português do Brasil, com uma lista curta " +
        "de 5 a 8 itens cobrindo: estado de conservação esperado na devolução, uso adequado do item, responsabilidade do locatário " +
        "por danos causados durante o uso, prazo e forma de devolução, e o que acontece em caso de atraso ou avaria. " +
        "NÃO inclua nome, CPF, CNPJ ou telefone de ninguém — essa parte é preenchida automaticamente pelo sistema depois deste texto.",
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
  ]);

  return { contratoTexto: texto };
}
