// Contrato de locação do PLOC = partes FIXAS (montadas pelo sistema, ninguém
// edita) + CONDIÇÕES do fornecedor (texto livre do produto).
//
// - Fixas: o Quadro Resumo no topo (fornecedor, cliente e locação, preenchido
//   na hora do aluguel), as Cláusulas da Plataforma (a PLOC é só
//   intermediária) e o registro do aceite eletrônico.
// - Condições: o fornecedor edita à vontade. O produto novo já nasce com o
//   modelo da categoria (pacote "Contratos de Locação de Bens Móveis":
//   contrato específico + Condições Gerais + anexos), que fala "conforme o
//   Quadro Resumo" em vez de repetir nomes e valores — assim o texto serve
//   pra qualquer cliente. Os campos que o pacote deixava em [colchetes] e que
//   o PLOC não sabe (montagem, monitor, seguro, taxas) viraram regras gerais;
//   os números sugeridos pelo pacote ([20]%, [5] dias etc.) foram mantidos.

export const MODELOS_CONTRATO = {
  brinquedos: "Brinquedos (infláveis, cama elástica, piscina de bolinhas...)",
  equipamentos: "Equipamentos (eventos, som, iluminação, andaimes, geradores...)",
  maquinas: "Máquinas e tratores",
  moveis: "Móveis e utensílios (mesas, cadeiras, tendas, louças...)",
  eletronicos: "Eletrodomésticos e eletrônicos",
  ferramentas: "Ferramentas",
};

// Palpite do modelo pelo nome da categoria (usado em categorias novas e na
// migração); o admin pode trocar depois. "nenhum" = produto começa com o
// contrato em branco.
export function modeloPadraoDaCategoria(nome) {
  const n = String(nome || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
  if (/brinquedo|inflav|festa|cama elastica/.test(n)) return "brinquedos";
  if (/maquina|trator|retro|empilhadeira/.test(n)) return "maquinas";
  if (/ferrament/.test(n)) return "ferramentas";
  if (/eletro|eletron|informatica|celular|notebook|tv|camera/.test(n)) return "eletronicos";
  if (/move|casa|utensil|decora|mesa|cadeira|tenda|louca|buffet/.test(n)) return "moveis";
  return "equipamentos";
}

// ---------- Texto editável: modelos por categoria ----------

const OBJETO =
  "pelo período, valor, local de uso e condições de retirada/entrega e devolução indicados no Quadro Resumo. Garantia: sem caução (ver CG 4). Aplicam-se as Condições Gerais abaixo, que o LOCATÁRIO declara ter recebido";

const CONDICOES_GERAIS = `CONDIÇÕES GERAIS DE LOCAÇÃO (parte integrante deste contrato)

Estas Condições Gerais integram o contrato acima. Em caso de conflito, prevalece a cláusula do contrato específico.

CG 1 – Natureza. O contrato é de locação de coisa móvel (arts. 565 e seguintes do Código Civil). O bem é e continua propriedade exclusiva da LOCADORA. É proibido ao LOCATÁRIO sublocar, emprestar, ceder, penhorar, dar em garantia, levar para fora do local indicado no contrato, modificar, desmontar, remover plaquetas, lacres ou proteções, ou permitir o uso por terceiros não autorizados por escrito.

CG 2 – Prazo, entrega e devolução. O prazo e o local de entrega e devolução constam do Quadro Resumo. A devolução só se considera feita após a conferência pela LOCADORA, no mesmo estado da entrega, limpo e completo, com todos os acessórios. Atraso na devolução: o LOCATÁRIO paga, por dia, o valor da diária vigente acrescido de 20%, a título de aluguel arbitrado (art. 575 do Código Civil), até a efetiva devolução, e responde pelo bem inclusive por caso fortuito e força maior durante o atraso.

CG 3 – Preço e pagamento. O aluguel é pago antecipadamente, pela plataforma de intermediação. Atraso em qualquer valor devido: multa de 2% (dois por cento) se o LOCATÁRIO for consumidor, ou de 10% (dez por cento) se a locação for para atividade empresarial, sobre o valor devido, juros de 1% ao mês e correção pelo IPCA. O LOCATÁRIO autoriza a LOCADORA a protestar o título e a registrar a dívida em cadastros de proteção ao crédito após notificação. Este contrato, aceito eletronicamente, é título executivo extrajudicial (art. 784, III e §4º, do CPC), somado às notas de débito e laudos de vistoria que o acompanhem.

CG 4 – Garantia e cobrança de valores. Não há caução nesta locação. Os valores devidos pelo LOCATÁRIO (aluguel arbitrado, multas, reparo, reposição, lucros cessantes) são apurados na vistoria de devolução e pagos em até 5 (cinco) dias da notificação, pela cobrança gerada na plataforma ou por outro meio indicado pela LOCADORA.

CG 5 – Vistoria e recebimento. Na entrega, o estado do bem é registrado com fotos e vídeo (Anexo A), inclusive pelas fotos de recebimento que o LOCATÁRIO envia na plataforma. Ao aceitar este contrato e receber o bem, o LOCATÁRIO declara recebê-lo completo, limpo, funcionando e em bom estado. Defeitos aparentes não anotados no ato ou não comunicados por escrito (inclusive pela plataforma) em até 2 (duas) horas são presumidos inexistentes. Na devolução, a vistoria é feita pela LOCADORA e comparada ao registro inicial; o LOCATÁRIO pode acompanhar, mas sua ausência não impede a vistoria.

CG 6 – Guarda, uso e conservação. Desde a entrega até a devolução conferida, a guarda, a vigilância e a conservação do bem são do LOCATÁRIO. Ele deve usar o bem somente para o fim e nos limites do contrato e do manual, tratando-o com o cuidado de coisa própria (art. 569, II), abrigado de chuva, furto e uso por terceiros. Uso diverso, fora dos limites do manual ou com abuso autoriza a rescisão imediata e perdas e danos (art. 570).

[CLÁUSULA EM DESTAQUE] CG 7 – CAPACIDADE TÉCNICA E CONHECIMENTO DO USO. O LOCATÁRIO declara que: (a) conhece o bem e sabe utilizá-lo, ou designou pessoa habilitada e capacitada para isso; (b) recebeu e leu o manual e as instruções de segurança e se compromete a repassá-las a todos os usuários; (c) as pessoas que usarão o bem têm a idade, a saúde, a habilitação e o treinamento exigidos pela lei e pelo manual (por exemplo, normas regulamentadoras do trabalho, CNH, certificados); (d) não permitirá uso por menores sem supervisão, por pessoas sob efeito de álcool, drogas ou medicamentos que afetem a atenção, nem por quem não tenha sido treinado. A LOCADORA não presta treinamento nem opera o bem, salvo se contratado por escrito e remunerado. A explicação básica de funcionamento no ato da entrega não substitui habilitação ou treinamento.

[CLÁUSULA EM DESTAQUE] CG 8 – RISCO DO BEM: DANO, PERDA, FURTO, ROUBO, INCÊNDIO E CASO FORTUITO. O LOCATÁRIO assume, desde a entrega até a devolução conferida, todos os riscos do bem, inclusive por caso fortuito e força maior, nos termos do art. 393 do Código Civil, e responde pelo bem inclusive quando o dano for causado por terceiros, empregados, prepostos ou convidados dele. Em caso de dano, perda ou extravio, o LOCATÁRIO paga à LOCADORA, em até 5 (cinco) dias da notificação: (a) dano reparável: o custo integral do conserto (peças, mão de obra, frete e deslocamento), comprovado por orçamento ou nota, mais lucros cessantes de uma diária por dia de paralisação do bem, até 30 (trinta) dias; (b) perda total (furto, roubo, extravio, destruição ou conserto superior a 70% do valor de reposição): o valor de reposição do Anexo B, mais lucros cessantes por 15 (quinze) dias. Desgaste normal pelo uso adequado não gera indenização. Em caso de furto ou roubo, o LOCATÁRIO registra boletim de ocorrência e avisa a LOCADORA em até 2 (duas) horas.

[CLÁUSULA EM DESTAQUE] CG 9 – RESPONSABILIDADE CIVIL POR ACIDENTES E DANOS A TERCEIROS. Durante o período de guarda (CG 6 e CG 8), o LOCATÁRIO é o responsável, nos âmbitos civil, trabalhista, previdenciário, ambiental, administrativo e penal, por qualquer dano a pessoas ou bens (incluindo ele próprio, seus empregados, convidados, terceiros e a propriedade deles) decorrente da guarda, transporte, instalação, uso ou operação do bem, inclusive por atos de seus prepostos (art. 932 do Código Civil). A responsabilidade da LOCADORA fica limitada aos defeitos de fabricação ou de manutenção anteriores à entrega, por ela comprovadamente causados. Se a LOCADORA for demandada por vítima ou terceiro, o LOCATÁRIO, em até 10 (dez) dias da comunicação: (a) reembolsa tudo que ela pagar (indenizações, acordos, custas, honorários advocatícios e perícias) e (b) assume, se solicitado, a defesa e os custos da ação, admitindo a denunciação da lide (art. 125, II, do CPC). Esta cláusula não afasta direitos de vítimas previstos em lei; ela regula apenas a relação entre as partes.

CG 10 – Seguro. Quando o contrato específico ou a LOCADORA, por escrito e antes da retirada, exigir, o LOCATÁRIO contrata e mantém, à sua custa, o seguro indicado, tendo a LOCADORA como beneficiária quanto ao bem, e entrega a apólice antes da retirada. A existência de seguro, de taxa de proteção ou de franquia não reduz as obrigações destas Condições Gerais além do valor efetivamente pago pela seguradora ou pela proteção contratada. O LOCATÁRIO responde pela franquia, pelos prejuízos não cobertos e pela perda de cobertura causada por sua culpa.

CG 11 – Defeitos, manutenção e paralisação. Ao notar defeito, ruído, vazamento ou risco, o LOCATÁRIO deve parar o uso e avisar a LOCADORA imediatamente. Defeitos não causados pelo LOCATÁRIO são sanados pela LOCADORA com reparo, troca ou abatimento proporcional do aluguel (art. 567), sem direito a outra indenização, salvo dolo ou culpa grave da LOCADORA. A manutenção corretiva feita por terceiro sem autorização por escrito é proibida. A manutenção de uso diário (limpeza, nível de óleo, combustível, pilhas) é do LOCATÁRIO.

CG 12 – Acidentes. Em qualquer acidente, com ou sem vítima, o LOCATÁRIO deve: (a) socorrer e acionar SAMU (192), Bombeiros (193) e polícia quando cabível; (b) parar o bem e isolar o local; (c) avisar a LOCADORA em até 2 (duas) horas pelo telefone indicado no Quadro Resumo; (d) não remover ou alterar o bem ou o local antes da perícia, salvo para socorro; (e) entregar fotos, nomes de testemunhas e boletim de ocorrência em até 24 (vinte e quatro) horas. A omissão presume culpa e autoriza a LOCADORA a cobrar os prejuízos dela decorrentes.

[CLÁUSULA EM DESTAQUE] CG 13 – RESCISÃO E RETOMADA. A LOCADORA pode rescindir o contrato de pleno direito (cláusula resolutiva expressa, art. 474 do Código Civil) em caso de falta de pagamento, uso indevido, sublocação, risco ao bem ou às pessoas, ou falsidade nas declarações. Após notificação por e-mail, WhatsApp ou pela plataforma, o LOCATÁRIO tem 24 (vinte e quatro) horas para devolver o bem; a LOCADORA pode então buscar o bem no local, o LOCATÁRIO autoriza o ingresso para esse fim e assume as despesas, sem prejuízo da ação de reintegração de posse. Devolução antecipada pelo LOCATÁRIO: multa de 30% sobre o aluguel dos dias restantes (art. 571), proporcional ao período cumprido.

CG 14 – Dados pessoais. O LOCATÁRIO autoriza o tratamento de seus dados (documentos, imagem, contatos, localização do bem quando houver rastreador) para cadastro, cobrança, segurança e cumprimento do contrato (Lei 13.709/2018), e o compartilhamento com a plataforma de intermediação, seguradoras, cobradores e autoridades.

CG 15 – Disposições finais. (a) As multas destas Condições são cláusula penal e não excedem a obrigação principal (art. 412). (b) A tolerância da LOCADORA não significa novação ou renúncia. (c) Comunicações por e-mail, WhatsApp e pela plataforma nos contatos do Quadro Resumo valem como notificação. (d) A nulidade de uma cláusula não anula as demais. (e) As partes aceitam assinatura eletrônica. (f) O LOCATÁRIO declara ter lido, tirado dúvidas e entendido em especial as cláusulas em destaque (CG 7, 8, 9 e 13). (g) Foro: comarca do endereço da LOCADORA indicado no Quadro Resumo; sendo o LOCATÁRIO consumidor, também o foro de seu domicílio.`;

const ANEXO_A =
  "ANEXO A – TERMO DE VISTORIA (entrega e devolução). As fotos e vídeos do bem na entrega e na devolução registrados na plataforma (pela LOCADORA e pelo LOCATÁRIO), com data e hora, valem como Termo de Vistoria, junto com os acessórios, horímetro ou contador de uso e o estado ali registrados.";

const ANEXO_B =
  "ANEXO B – VALORES DE REPOSIÇÃO. Valor de reposição e diária para lucros cessantes: os indicados no Quadro Resumo. Não informado o valor de reposição, vale o valor de mercado de bem equivalente, comprovado por orçamento ou nota. Se o bem tiver mais de 3 (três) anos de uso, aplica-se desconto de 10% ao ano sobre o valor de reposição, até 50%, ou o valor de mercado documentado.";

const ANEXO_C =
  "ANEXO C – AVISO DE SEGURANÇA (fixar junto ao bem ou entregar com a ferramenta). Leia antes de usar. Use apenas conforme o manual. Menores só com um adulto responsável. Não use sob efeito de álcool ou drogas. Use os EPIs indicados. Em caso de defeito, ruído ou risco, pare e ligue para o telefone da LOCADORA indicado no Quadro Resumo. Em acidente, acione o SAMU (192) e os Bombeiros (193). Ao usar este equipamento, você declara que recebeu estas instruções e aceita as regras de uso.";

const ESPECIFICOS = {
  brinquedos: `CONTRATO DE LOCAÇÃO DE BRINQUEDOS

Cláusula 1 – Objeto. Locação do(s) brinquedo(s) descrito(s) no Quadro Resumo, ${OBJETO}. O local de uso indicado no Quadro Resumo é o local do evento. Montagem, desmontagem e monitor, quando oferecidos, conforme o anúncio. Responsável presente no evento: o próprio LOCATÁRIO, maior de 18 anos, ou adulto por ele indicado por escrito à LOCADORA antes da entrega.

Cláusula 2 – Montagem e local. Quando a LOCADORA faz a entrega, a montagem, a fixação e a desmontagem são feitas exclusivamente por equipe da LOCADORA; quando o LOCATÁRIO retira o brinquedo, ele monta e desmonta seguindo o manual e as orientações da LOCADORA e responde pela montagem. O LOCATÁRIO garante, até 2 (duas) horas antes, local plano, limpo e livre de pedras, galhos, objetos cortantes, água parada e redes elétricas próximas, e tomada própria com a tensão do brinquedo, com disjuntor e aterramento, sem extensões improvisadas. Se o local for inadequado, a LOCADORA pode se recusar a montar, sem devolução do valor pago, ou montar em outro ponto indicado por ela. Em caso de vento forte, chuva ou raios, a LOCADORA ou o monitor podem desligar o brinquedo. O LOCATÁRIO não pode mover, esvaziar ou religar o brinquedo sem autorização.

Cláusula 3 – Operação e vigilância. Salvo se o anúncio incluir monitor da LOCADORA, o LOCATÁRIO designa adultos fiscais, que acompanham o brinquedo durante todo o tempo de funcionamento e aplicam as regras da Cláusula 4. Havendo monitor da LOCADORA, ele controla o acesso, o número de usuários e as regras de uso, mas não substitui a vigilância dos pais, dos responsáveis e do LOCATÁRIO. Nos dois casos, o LOCATÁRIO e os pais ou responsáveis continuam responsáveis pela vigilância das crianças.

Cláusula 4 – Regras de uso (o LOCATÁRIO se compromete a divulgar e a fazer cumprir). (a) Idade, peso máximo por usuário e lotação máxima: conforme o manual do fabricante e as orientações da LOCADORA, separando crianças menores das maiores. (b) Descalços, sem objetos pontiagudos, óculos, chaves, celulares, chicletes ou alimentos. (c) Proibido pular de cabeça, fazer cambalhotas, brigar, escalar as paredes, subir pelas saídas, fumar ou usar fogos, sparklers ou espumas perto. (d) Proibido uso por pessoa embriagada ou por criança sem acompanhamento de um responsável. (e) Brinquedos elétricos longe de piscina, água e chuva. (f) O LOCATÁRIO interrompe o uso em caso de queda de energia, vento forte, chuva, murcha ou ruídos, e avisa a LOCADORA.

Cláusula 5 – Declaração do LOCATÁRIO. O LOCATÁRIO declara que leu as regras de uso, recebeu instruções de segurança, entende que brinquedos e atividades físicas envolvem risco de quedas e contusões e que a vigilância das crianças durante o evento é dos pais e responsáveis e dele, LOCATÁRIO, como organizador. Ele se compromete a fixar o aviso de segurança (Anexo C) em local visível junto ao brinquedo e a informar os convidados.

Cláusula 6 – Responsabilidade civil e regresso. O LOCATÁRIO responde pelos danos causados pelos convidados e pelas pessoas que ele autorizar a usar o brinquedo, e pelos acidentes decorrentes de descumprimento das Cláusulas 2, 3 e 4 ou de uso indevido, nos termos da CG 9. Se algum dano decorrer de defeito de fabricação, falha de manutenção ou erro de montagem da LOCADORA, ela responde na medida de sua culpa. Eventual seguro de responsabilidade civil da LOCADORA não reduz as obrigações do LOCATÁRIO quanto à vigilância e ao uso.

Cláusula 7 – Danos ao brinquedo. Rasgos, furos, queimaduras, manchas, perfurações por objetos cortantes, vandalismo, uso com sapatos, uso de tinta, glitter, espuma ou líquidos não autorizados, perda de peças (cabos, motor, extensão, lonas, ancoragens) e furto são de responsabilidade do LOCATÁRIO, nos valores do Anexo B (CG 8). Inclui lucros cessantes de uma diária por dia de indisponibilidade do brinquedo.

Cláusula 8 – Cancelamento e atraso. Cancelamento e reembolso seguem a política da plataforma informada na contratação. Chuva forte não impede a montagem se houver cobertura; sem cobertura, a data pode ser remarcada sem custo, de comum acordo. Se o LOCATÁRIO não liberar o local, o valor é devido integralmente. A retirada ocorre no horário combinado, e o brinquedo deve estar livre de convidados e de obstáculos.`,

  equipamentos: `CONTRATO DE LOCAÇÃO DE EQUIPAMENTOS

Cláusula 1 – Objeto e valor. Locação do(s) equipamento(s) descrito(s) no Quadro Resumo, com acessórios, nº de patrimônio e nº de série registrados no Termo de Vistoria (Anexo A), ${OBJETO}.

Cláusula 2 – Finalidade e local. O equipamento é usado somente para a finalidade compatível com a sua natureza e com o anúncio, e no local de uso indicado no Quadro Resumo. A mudança de local, o transporte para outro endereço ou o uso em outra atividade dependem de autorização por escrito da LOCADORA.

Cláusula 3 – Capacidade técnica e treinamento. O LOCATÁRIO declara que: (a) a pessoa que operar o equipamento tem a qualificação, o treinamento e os EPIs que a lei e o manual exigem (como NR-10 para eletricidade, NR-35 para trabalho em altura, NR-12 para máquinas); (b) o equipamento será instalado e usado nos limites de capacidade, carga, tensão e ambiente descritos no manual; (c) a energia, os pontos de fixação, o piso e a estrutura do local comportam o equipamento. A LOCADORA não realiza projeto, dimensionamento ou laudo da instalação, salvo contratação por escrito.

Cláusula 4 – Equipamentos de risco. Para andaimes, geradores, plataformas, escoras, bombas, compressores e similares, o LOCATÁRIO: (a) mantém profissional responsável pela montagem, inspeção diária e desmontagem, com ART/RRT quando exigida; (b) não ultrapassa a carga máxima nem remove travas, rodapés, guarda-corpos, aterramento ou dispositivos de segurança; (c) interrompe o uso com chuva forte, vento, descargas elétricas ou defeito.

Cláusula 5 – Responsabilidade civil. Nos termos da CG 9, o LOCATÁRIO responde por acidentes, mortes, lesões e danos materiais causados a seus empregados, contratados, visitantes e terceiros em razão do uso do equipamento, inclusive pelas obrigações trabalhistas e previdenciárias dos seus empregados. A LOCADORA responde apenas por defeito prévio de fabricação ou de manutenção que lhe seja imputável, comprovado em perícia.

Cláusula 6 – Danos e reposição. Danos, perdas e furtos seguem a CG 8 e o Anexo B. São danos de responsabilidade do LOCATÁRIO, entre outros: sobrecarga, curto-circuito por ligação errada, tensão inadequada, combustível ou óleo inadequados, umidade, quedas, uso em piso irregular, remoção de lacres, violação, e peças ou cabos perdidos.

Cláusula 7 – Combustíveis, insumos e limpeza. Combustível, lubrificantes, filtros de uso, lonas e consumíveis são do LOCATÁRIO. A devolução sem limpeza gera cobrança do custo da limpeza. A devolução com tanque abaixo do nível da entrega gera cobrança do reabastecimento.

Cláusula 8 – Seguro. Quando a LOCADORA exigir por escrito antes da retirada, o LOCATÁRIO contrata seguro de responsabilidade civil e seguro de riscos do equipamento, na forma da CG 10.

Cláusula 9 – Fiscalização. A LOCADORA pode vistoriar o equipamento no local, com aviso prévio de 2 (duas) horas, e recolhê-lo se constatar uso inadequado, sem devolução proporcional do aluguel.`,

  maquinas: `CONTRATO DE LOCAÇÃO DE MÁQUINA/TRATOR

Cláusula 1 – Objeto e valor. Locação sem operador da máquina descrita no Quadro Resumo, com marca, modelo, ano, nº de série, horímetro inicial e acessórios registrados no Termo de Vistoria (Anexo A), ${OBJETO}. O local de uso indicado no Quadro Resumo é o local de trabalho. Franquia de horas de uso e valor da hora excedente: conforme o anúncio ou acordo por escrito; sem essa previsão, não há limite de horas. Transporte: pela LOCADORA no trecho em que a entrega ou a busca foi contratada na plataforma (frete cobrado à parte); nos demais, por conta e risco do LOCATÁRIO.

[CLÁUSULA EM DESTAQUE] Cláusula 2 – OPERADOR HABILITADO (CLÁUSULA ESSENCIAL). O LOCATÁRIO só permite a operação por operador que, cumulativamente: (a) seja empregado ou contratado dele, maior de 18 anos; (b) tenha treinamento e capacitação compatíveis com o equipamento, conforme a norma regulamentadora aplicável (NR-11 para empilhadeiras e máquinas de movimentação, NR-12, NR-18 para obras, NR-31 para atividades rurais) e porte cartão de identificação do operador, quando exigido; (c) possua CNH na categoria exigida, se a máquina trafegar em via pública; (d) esteja com o ASO válido e com os EPIs. O LOCATÁRIO entrega à LOCADORA, antes da retirada, cópia do certificado, da CNH e do ASO do operador, e informa por escrito qualquer troca de operador. A LOCADORA pode recusar a entrega ou recolher a máquina se o operador não for habilitado, sem devolução do valor pago.

Cláusula 3 – Entrega da máquina e segurança. A LOCADORA entrega a máquina em condições de uso, com manual, proteções, dispositivos de parada e sinalização de segurança instalados, conforme o Termo de Vistoria. O LOCATÁRIO não retira nem neutraliza dispositivos, proteções, cintos, estruturas de proteção (ROPS/FOPS), alarmes ou travas. A inspeção diária antes do uso (nível de óleo, pneus, mangueiras, luzes, freios, vazamentos, trava de segurança) é do LOCATÁRIO.

Cláusula 4 – Condições de uso. (a) Uso apenas para a finalidade compatível com a máquina e com o anúncio, dentro da capacidade de carga, inclinação e profundidade do manual, e em terreno avaliado e sinalizado pelo LOCATÁRIO. (b) O LOCATÁRIO consulta e mapeia redes elétricas, tubulações, cabos enterrados, taludes e pessoas na área de manobra antes de iniciar, e isola o local. (c) Proibido transportar pessoas, usar a máquina como guindaste ou plataforma, trabalhar sem luz adequada ou sob chuva forte, ou deixar a máquina ligada sem vigilância. (d) Em via pública, o LOCATÁRIO responde pelo transporte, pela carga, pela autorização especial e pelas infrações de trânsito, que serão identificadas ao condutor e repassadas ao LOCATÁRIO, acrescidas dos custos administrativos comprovados.

Cláusula 5 – Responsabilidade civil, trabalhista e ambiental. Nos termos da CG 9, o LOCATÁRIO responde sozinho, perante a LOCADORA, por: (a) acidentes com o operador, com seus empregados e com terceiros durante a operação, o transporte e a guarda da máquina; (b) danos a redes de serviços públicos, imóveis, veículos, plantações e meio ambiente, incluindo vazamentos de combustível e óleo, e multas dos órgãos ambientais; (c) reclamações trabalhistas, previdenciárias, indenizações e ações regressivas do INSS envolvendo seus empregados ou contratados; (d) multas e autuações decorrentes da operação. A LOCADORA responde somente por defeito prévio de fabricação, ou de manutenção que lhe seja imputável e que esteja registrado em perícia ou laudo.

Cláusula 6 – Manutenção. A manutenção preventiva conforme o manual é feita pela LOCADORA, que agenda a parada com o LOCATÁRIO, com abatimento proporcional do aluguel se a parada passar de 24 (vinte e quatro) horas. Quebras decorrentes de mau uso, sobrecarga, falta de lubrificação, abastecimento incorreto, impacto, tombamento ou operação inadequada são por conta do LOCATÁRIO. O LOCATÁRIO não autoriza manutenção de terceiros sem permissão por escrito. Combustível, arla, graxa e lubrificação diária são do LOCATÁRIO.

Cláusula 7 – Guarda e rastreamento. A máquina fica no local indicado, guardada em área protegida. O LOCATÁRIO autoriza o uso de rastreador e horímetro pela LOCADORA, e a LOCADORA pode bloquear remotamente a máquina em caso de inadimplência, saída do local, risco ou uso não autorizado, com aviso prévio de 24 (vinte e quatro) horas (não aplicável em caso de risco iminente).

Cláusula 8 – Seguro. Quando a LOCADORA exigir por escrito antes da retirada, o LOCATÁRIO contrata: (a) seguro de responsabilidade civil para danos materiais e corporais; e (b) seguro de riscos de equipamento (incêndio, roubo, colisão, tombamento) pelo valor de reposição do Anexo B, com a LOCADORA como beneficiária. Se o seguro for negado por culpa ou omissão do LOCATÁRIO, ele paga diretamente o valor devido.

Cláusula 9 – Danos à máquina. Aplica-se a CG 8. Incluem-se como danos de responsabilidade do LOCATÁRIO: tombamento, colisão, queda, atolamento, incêndio, pneus, esteiras, caçambas, dentes, lâminas e mangueiras danificados além do desgaste normal, motores e transmissões fundidos por falta de óleo ou sobrecarga, perdas por furto e vandalismo no local de trabalho. Os lucros cessantes são calculados pelo aluguel diário da máquina.

Cláusula 10 – Devolução. A máquina é devolvida limpa, abastecida com o mesmo nível de combustível da entrega, no local indicado, com horímetro conferido. Horas excedentes e abastecimento são cobrados na devolução.

Cláusula 11 – Ciência do operador. O LOCATÁRIO dá ciência das Cláusulas 2, 3 e 4 a cada operador e responde pelo seu cumprimento.`,

  moveis: `CONTRATO DE LOCAÇÃO DE MÓVEIS E UTENSÍLIOS

Cláusula 1 – Objeto. Locação dos itens descritos no Quadro Resumo, com quantidade, estado e fotos registrados no Termo de Vistoria (Anexo A), ${OBJETO}. O local de uso indicado no Quadro Resumo é o local do evento.

Cláusula 2 – Contagem e conferência. O LOCATÁRIO confere a quantidade e o estado dos itens na entrega, em até 2 (duas) horas, e registra eventuais divergências pela plataforma. A devolução é conferida item por item. A diferença na quantidade devolvida é cobrada pelo valor de reposição do Anexo B, por unidade, sem necessidade de prova de furto.

Cláusula 3 – Uso. (a) Uso interno ou, para itens de área externa, em local plano, coberto ou seguro contra chuva, vento e sol direto, quando o item exigir. (b) Proibido uso com peso acima do indicado, subir em mesas e cadeiras, empilhar além do limite, arrastar móveis, apoiar objetos quentes, usar chama ou velas sobre os itens, lavar com produtos agressivos ou usar no mesmo espaço com piscina, areia ou lama. (c) Louças e talheres não são usados para cortar ou como ferramentas e são devolvidos limpos, sem restos de comida. (d) Tendas e estruturas exigem fixação conforme instrução, com lastro ou estacas, e o LOCATÁRIO as desocupa em caso de vento forte ou temporal.

Cláusula 4 – Capacidade e lotação. O LOCATÁRIO declara que a quantidade de móveis e a lotação do evento respeitam o espaço, a ventilação e as normas do local, e que obteve as autorizações (alvará, Bombeiros, som) quando exigidas. A LOCADORA não é responsável por lotação, segurança do evento, intoxicação por alimentos ou condutas dos convidados.

Cláusula 5 – Responsabilidade por acidentes. Nos termos da CG 9, o LOCATÁRIO responde por quedas, quebras e acidentes envolvendo seus convidados e trabalhadores no uso dos itens (por exemplo, cadeira usada de forma indevida, tenda mal fixada, mesa sobrecarregada), ressalvado defeito prévio do item comprovadamente imputável à LOCADORA, por exemplo, peça quebrada não anotada no Termo de Vistoria.

Cláusula 6 – Danos. São danos de responsabilidade do LOCATÁRIO: manchas de vinho, gordura, tinta ou cera não removíveis, queimaduras, riscos profundos, rasgos em toalhas e estofados, louça e cristais quebrados ou trincados, pernas e travessas quebradas, estofados rasgados e perda de itens. Cobra-se o menor valor entre o reparo e a reposição, mais o aluguel dos dias em que o item ficou indisponível. Cobra-se o custo da limpeza especial quando o item é devolvido sujo além do normal.

Cláusula 7 – Montagem e retirada. Quando a LOCADORA entrega e retira, o LOCATÁRIO garante acesso livre, elevador ou escada liberada e o local pronto; esperas superiores a 30 (trinta) minutos podem ser cobradas pelo tempo adicional da equipe. Itens não liberados para retirada no horário geram diária adicional (CG 2).

Cláusula 8 – Cancelamento. Cancelamento e reembolso seguem a política da plataforma informada na contratação. Itens de produção especial não são reembolsáveis.`,

  eletronicos: `CONTRATO DE LOCAÇÃO DE ELETRODOMÉSTICOS E ELETRÔNICOS

Cláusula 1 – Objeto. Locação do(s) aparelho(s) descrito(s) no Quadro Resumo, com marca, modelo, nº de série, IMEI (quando houver), acessórios, cabos, controles e fotos do estado registrados no Termo de Vistoria (Anexo A), ${OBJETO}.

Cláusula 2 – Instalação e energia. A instalação elétrica do local, a voltagem, o aterramento, o disjuntor, a ventilação, o nivelamento e as tomadas são de responsabilidade do LOCATÁRIO. Gelo, gás, água, esgoto, filtros e insumos são do LOCATÁRIO. Aparelhos de gás só são ligados em ambiente ventilado, com mangueira e registro em dia, e o LOCATÁRIO declara que o botijão e a instalação estão em conformidade. Se a LOCADORA fizer a instalação, ela responde apenas pelo que instalou.

[CLÁUSULA EM DESTAQUE] Cláusula 3 – USO E CONSERVAÇÃO. (a) Uso conforme o manual e apenas para o fim informado. (b) Proibido abrir, reparar, atualizar, modificar, "desbloquear" ou instalar programas nos aparelhos, sem autorização por escrito. (c) Proibido usar geladeira, freezer e ar-condicionado em tomada com sobrecarga ou com extensão inadequada; o aparelho é desligado da tomada antes de limpar. (d) Equipamentos eletrônicos ficam protegidos contra água, calor, poeira e queda, e não são deixados no carro ou em local aberto. (e) Os aparelhos são transportados com cuidado, em pé (geladeiras, fogões, lava-louças) e com a embalagem original quando houver; o transporte pelo LOCATÁRIO é por conta e risco dele.

Cláusula 4 – Dados e privacidade. Em eletrônicos com memória ou conta (notebooks, tablets, TVs, câmeras), a LOCADORA entrega o aparelho formatado e o LOCATÁRIO não armazena dados pessoais, senhas ou contas pessoais nele. Ao devolver, ele apaga e sai de todas as contas. Os dados deixados são apagados pela LOCADORA sem obrigação de guarda ou devolução, e a LOCADORA não responde por vazamento de dados que o LOCATÁRIO mantiver no aparelho. É proibido instalar programas piratas ou usar o aparelho para fins ilícitos, e o LOCATÁRIO responde por isso.

[CLÁUSULA EM DESTAQUE] Cláusula 5 – RESPONSABILIDADE POR ACIDENTES. O LOCATÁRIO responde, nos termos da CG 9, por choques elétricos, incêndios, queimaduras, intoxicação por gás, tombamento do aparelho, perda de alimentos ou bens guardados, danos à rede elétrica e danos a terceiros decorrentes de mau uso, de instalação elétrica inadequada ou de falta de atenção às instruções. A LOCADORA responde por defeito de fabricação ou de manutenção prévio, comprovado por laudo técnico. A LOCADORA não responde por perdas de alimentos, medicamentos, vacinas, dados ou lucros decorrentes de pane do aparelho, salvo dolo ou culpa grave dela; se o defeito não for sanado em 24 (vinte e quatro) horas, o LOCATÁRIO tem direito a troca ou abatimento do aluguel.

[CLÁUSULA EM DESTAQUE] Cláusula 6 – DANOS, FURTO E PERDA. Aplica-se a CG 8. Incluem-se como danos de responsabilidade do LOCATÁRIO: tela trincada, líquido derramado, oxidação, queda, amassados, riscos profundos, sobrecarga ou queima por tensão errada, vidro quebrado, resistências e compressores queimados por uso indevido, perda de controles, cabos, fontes, cartões e acessórios, e remoção de etiquetas e lacres. Perda de acessório isolado gera cobrança pelo seu valor de reposição.

Cláusula 7 – Assistência e substituição. A LOCADORA presta assistência técnica em até 24 (vinte e quatro) horas úteis após o aviso, na cidade do seu endereço; fora dela, o deslocamento é cobrado. O LOCATÁRIO não contrata assistência de terceiros. A substituição do aparelho é feita por equivalente.

Cláusula 8 – Rastreamento e acesso. Aparelhos com localização ou bloqueio remoto (notebooks, tablets, celulares) podem ser localizados e bloqueados em caso de inadimplência, furto ou perda, e o LOCATÁRIO concorda com essa medida, ciente de que ela pode apagar dados.`,

  ferramentas: `CONTRATO DE LOCAÇÃO DE FERRAMENTAS

Cláusula 1 – Objeto. Locação da(s) ferramenta(s) descrita(s) no Quadro Resumo, com nº de patrimônio, acessórios (discos, brocas, lâminas, correntes, baterias, carregador, maleta, cabos) e estado registrados no Termo de Vistoria (Anexo A), ${OBJETO}.

[CLÁUSULA EM DESTAQUE] Cláusula 2 – DECLARAÇÃO DE HABILIDADE E TREINAMENTO (CLÁUSULA ESSENCIAL). O LOCATÁRIO declara, sob sua responsabilidade, que: (a) tem idade mínima de 18 anos e capacidade física e técnica para usar a ferramenta com segurança; (b) sabe operar a ferramenta alugada e conhece seus riscos (corte, esmagamento, projeção de fragmentos, choque elétrico, vibração, ruído, queimadura, rebote); (c) recebeu na entrega demonstração básica de liga e desliga e leu o manual e o aviso de segurança (Anexo C); (d) usa os EPIs necessários (óculos, luvas, protetor auricular, máscara, calçado fechado, e, para motosserra e similares, calça de proteção, capacete com viseira e luvas anticorte) e responde pelo uso, pela compra e pelo estado dos EPIs. Quem não sabe usar a ferramenta deve devolvê-la antes de usar, e a LOCADORA devolve o valor, exceto se já usada; ela não aluga a quem não declarar saber operar. A demonstração da LOCADORA não substitui treinamento nem habilitação.

Cláusula 3 – Ferramentas de maior risco. Para motosserra, serra circular, esmerilhadeira, martelete, serra mármore, pistola de pregos, soldadora, roçadeira, lavadora de alta pressão e betoneira, o LOCATÁRIO: (a) mantém proteções, cabos e resguardos instalados, sem desativá-los; (b) usa discos e lâminas compatíveis com a rotação e as dimensões; (c) trabalha afastado de pessoas, crianças, animais e materiais inflamáveis; (d) não trabalha sozinho com motosserra e serra circular e mantém acesso a socorro; (e) não usa a ferramenta em altura sem treinamento (NR-35), sob chuva, em local úmido, ou com a ferramenta elétrica sem aterramento e DR; (f) não permite o uso por terceiros.

[CLÁUSULA EM DESTAQUE] Cláusula 4 – RESPONSABILIDADE CIVIL POR ACIDENTES. Nos termos da CG 9, o LOCATÁRIO responde por qualquer lesão, amputação, queimadura, choque, incêndio ou morte, de si próprio, de seus ajudantes e de terceiros, bem como por danos materiais, decorrentes do uso da ferramenta, assumindo o risco inerente da atividade. A LOCADORA não responde por acidente causado por imperícia, imprudência, falta de EPI, uso fora do manual, uso por terceiros, ou falta de treinamento do usuário, ressalvado defeito de fabricação ou de manutenção prévio, comprovado por perícia. Em acidente com ferramenta, o uso para e a ferramenta fica guardada para perícia (CG 12).

Cláusula 5 – Uso profissional. Se o uso for profissional ou para obra, o LOCATÁRIO também responde pela segurança do trabalho de seus empregados e contratados, e a LOCADORA não é sua contratante, empregadora ou responsável solidária. O LOCATÁRIO indeniza a LOCADORA por reclamações trabalhistas e previdenciárias de seus trabalhadores (CG 9).

Cláusula 6 – Consumíveis e danos. Discos, brocas, lâminas, correntes, fios, lixas e peças de desgaste usadas são do LOCATÁRIO ou cobrados pelo seu valor de reposição. Danos, perda, furto, queima de motor por sobrecarga ou tensão errada, quebra por impacto, queda, uso em material inadequado, quebra de eixos, mandris, baterias e carregadores, e entupimento por sujeira ou concreto (betoneira) são do LOCATÁRIO (CG 8). Baterias são devolvidas sem modificações.

Cláusula 7 – Combustível e limpeza. Combustível (mistura correta para dois tempos), óleo de corrente e lubrificação são por conta do LOCATÁRIO. A devolução suja, com concreto, tinta, barro ou argamassa seca, gera cobrança do custo da limpeza.`,
};

const COM_AVISO_SEGURANCA = new Set(["brinquedos", "ferramentas", "equipamentos", "maquinas"]);

// Texto inicial (editável) do contrato de um produto da categoria. "" quando
// a categoria não tem modelo.
export function textoDoModelo(modelo) {
  const especifico = ESPECIFICOS[modelo];
  if (!especifico) return "";
  return [especifico, CONDICOES_GERAIS, ANEXO_A, ANEXO_B, COM_AVISO_SEGURANCA.has(modelo) ? ANEXO_C : null]
    .filter(Boolean)
    .join("\n\n");
}

// ---------- Partes fixas ----------

function digitos(s) {
  return String(s || "").replace(/\D/g, "");
}

// "5567999857675" -> "(67) 99985-7675"; o que não reconhecer fica como veio.
function telefone(t) {
  let d = digitos(t);
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return t;
}

function dinheiro(v) {
  return `R$ ${Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function dataHoraBrasilia(ms) {
  return new Date(ms).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const FALTA = (oque) => `(${oque})`;

function quadroResumo(c) {
  const { locadora: d, locatario: l, produto: p } = c;
  const plural = (n, s) => `${n} ${s}${n > 1 ? "s" : ""}`;
  const ida = c.entrega ? `entrega pela LOCADORA em ${c.enderecoEntrega}` : `retirada pelo LOCATÁRIO em ${c.enderecoRetirada}`;
  const volta = c.buscaAgendada
    ? `busca pela LOCADORA ${c.enderecoEntrega ? `em ${c.enderecoEntrega}` : "no local de uso"}`
    : `pelo LOCATÁRIO em ${c.enderecoRetirada}`;
  const localDeUso =
    c.entrega && c.enderecoEntrega
      ? c.enderecoEntrega
      : "o endereço do LOCATÁRIO acima, salvo outro comunicado por escrito à LOCADORA";
  return `QUADRO RESUMO – CONTRATO DE LOCAÇÃO Nº ${c.numero}
(preenchido pela plataforma; não pode ser alterado)

LOCADORA: ${d.nome}, CPF/CNPJ ${d.documento}, endereço ${d.endereco}, tel./WhatsApp ${d.telefone}${d.email ? `, e-mail ${d.email}` : ""}.
LOCATÁRIO(A): ${l.nome}, CPF/CNPJ ${l.documento}${l.rg ? `, RG ${l.rg}` : ""}, endereço ${l.endereco}, tel./WhatsApp ${l.telefone}${l.email ? `, e-mail ${l.email}` : ""}.
BEM: ${p.quantidade} × ${p.titulo}.
PERÍODO: ${plural(c.dias, "dia")}, contados da ${c.entrega ? "entrega" : "retirada"} do bem (data registrada na plataforma).
VALOR: ${dinheiro(c.valorTotal)} (diária de ${dinheiro(p.valorDiaria)} × ${plural(c.dias, "dia")} × ${plural(p.quantidade, "unidade")})${
    c.desconto ? `, com desconto de cupom de ${dinheiro(c.desconto)}: ${dinheiro(c.valorTotal - c.desconto)}` : ""
  }, pago antecipadamente pela plataforma; frete, quando houver, cobrado à parte.
RETIRADA/ENTREGA: ${ida}. DEVOLUÇÃO: ${volta}.
LOCAL DE USO: ${localDeUso}.
VALOR DE REPOSIÇÃO: ${p.valorReposicao ? `${dinheiro(p.valorReposicao)} por unidade` : "não informado (vale o valor de mercado de bem equivalente)"}. DIÁRIA PARA LUCROS CESSANTES: ${dinheiro(p.valorDiaria)}.
TELEFONE DA LOCADORA PARA DEFEITOS, EMERGÊNCIAS E ACIDENTES: ${d.telefone}.`;
}

const CLAUSULAS_PLATAFORMA = `CLÁUSULAS DA PLATAFORMA PLOC (fixas; prevalecem sobre qualquer disposição em contrário deste contrato)

P1 – A PLOC é apenas uma plataforma de intermediação: aproxima LOCADORA e LOCATÁRIO e processa o pagamento em nome da LOCADORA. A PLOC não é parte deste contrato, nem proprietária, locadora, fabricante, fornecedora ou detentora do bem.

P2 – Este contrato é firmado exclusivamente entre LOCADORA e LOCATÁRIO. As condições da locação foram redigidas ou escolhidas pela LOCADORA, que responde por elas. A PLOC não responde pelo bem, seu estado, funcionamento, segurança, entrega, instalação ou uso, nem por danos, acidentes ou prejuízos causados às partes ou a terceiros, nem pelo cumprimento das obrigações de qualquer das partes.

P3 – A atuação da PLOC na cobrança de valores, no registro de fotos e na comunicação sobre avarias é apenas operacional, em nome da LOCADORA, e não a torna responsável solidária ou subsidiária.

P4 – Nenhuma cláusula deste contrato pode atribuir à PLOC obrigação ou responsabilidade; disposição nesse sentido considera-se não escrita.`;

function aceite(c) {
  const quando = c.aceitoEm
    ? `em ${dataHoraBrasilia(c.aceitoEm)} (horário de Brasília)`
    : "na data e hora registradas pela plataforma ao confirmar o pedido";
  return `ACEITE ELETRÔNICO. O LOCATÁRIO aceitou este contrato na plataforma PLOC ${quando}, com o celular ${c.locatario.telefone} confirmado por código SMS. A LOCADORA definiu as condições acima ao anunciar o produto na plataforma. As partes reconhecem a validade da assinatura eletrônica (art. 10, §2º, da MP 2.200-2/2001 e art. 784, §4º, do CPC), dispensadas testemunhas.`;
}

// Contrato completo de um item: Quadro Resumo + condições do fornecedor +
// Cláusulas da Plataforma + aceite. Dados que faltarem (prévia antes do
// cliente preencher) aparecem como "(preencha ...)".
export function montarContrato(dados) {
  const l = dados.locatario || {};
  const c = {
    ...dados,
    numero: dados.numero || FALTA("gerado ao confirmar o pedido"),
    locadora: {
      ...dados.locadora,
      telefone: dados.locadora?.telefone ? telefone(dados.locadora.telefone) : FALTA("telefone da LOCADORA"),
      endereco: dados.locadora?.endereco || FALTA("endereço da LOCADORA"),
    },
    locatario: {
      nome: l.nome || FALTA("preencha seu nome completo"),
      documento: l.documento || FALTA("preencha seu CPF ou CNPJ"),
      rg: l.rg,
      endereco: l.endereco || FALTA("preencha seu endereço"),
      telefone: l.telefone ? telefone(l.telefone) : FALTA("celular confirmado por SMS"),
      email: l.email,
    },
    enderecoEntrega: dados.enderecoEntrega || (dados.entrega ? FALTA("escolha o endereço de entrega") : null),
  };
  const condicoes = (dados.condicoes || "").trim();
  return [
    quadroResumo(c),
    `CONDIÇÕES DA LOCAÇÃO (definidas pela LOCADORA)\n\n${condicoes || "A LOCADORA não cadastrou condições adicionais; valem o Quadro Resumo, as Cláusulas da Plataforma e a lei (arts. 565 a 578 do Código Civil)."}`,
    CLAUSULAS_PLATAFORMA,
    aceite(c),
  ].join("\n\n");
}
