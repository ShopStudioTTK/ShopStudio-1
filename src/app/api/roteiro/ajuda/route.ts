import { autorizar, chamarOpenRouter, erro } from "@/lib/api-auth";
import { FORMATOS_DA_ALUNA } from "@/content/formatos";
import { db } from "@/lib/db";
import { diaSP, LIMITE_AJUDA_DIA } from "@/lib/limite";

// Ajuda a preencher o gerador de roteiros: aponta o que está vago e sugere complementos. Não gasta crédito.
// Até LIMITE_AJUDA_DIA análises por aluna por dia (ajuda_dia), contadas antes da IA.
export const runtime = "nodejs";
export const maxDuration = 30;

const SISTEMA = `Você ajuda uma criadora afiliada de TikTok Shop no Brasil a preencher o pedido de um roteiro de vídeo. Ela escreve à vontade; você só complementa quando o que ela escreveu está vago ou ruim, para o roteiro sair específico.

Campos: produto (o que ela vende), publico (pra quem), beneficio (o que muda na vida de quem compra) e formato (${FORMATOS_DA_ALUNA.map((f) => f.id).join(", ")}).

Para cada campo de texto:
- "vago": true se o que ela escreveu é genérico demais para um roteiro específico (ex.: produto "legging", "kit", "produto da shein"; publico "mulheres"; beneficio "é bom", "muda tudo"). Vazio não é vago. Bem escrito e específico: false.
- "alerta": só se vago, 1 frase curta e simpática dizendo o que falta (ex.: "Tá meio vago: que tipo de legging?"). Senão "".
- "opcoes": 3 complementos curtos (até 8 palavras) que ACRESCENTAM ao que ela escreveu, sem repetir o que já está lá. Se o campo está vazio, são 3 sugestões completas a partir do produto. Se está bom, [].
- Cada opção: {"texto": "...", "caracteristica": true se afirma algo do produto que só vale se for verdade no item dela (material, tecido, não transparece, tamanho, efeito), senão false}.
- "recomendada": índice (0 a 2) da melhor opção, ou -1 se não houver opções.
- "porque": só com recomendada, 1 frase curta de por que ela é a melhor (no jeito de amiga, sem jargão).

Para o formato: "recomendado" (um dos formatos acima, exatamente) e "porque" (1 frase curta, ligada ao produto).

Nunca invente preço, marca, número nem promoção. Português do Brasil, falado. Responda só JSON:
{"produto": {"vago": false, "alerta": "", "opcoes": [], "recomendada": -1, "porque": ""},
 "publico": {...}, "beneficio": {...},
 "formato": {"recomendado": "...", "porque": "..."}}`;

export async function POST(req: Request) {
  const auth = await autorizar(req, "roteiro/ajuda", "Faça login para usar a ajuda.");
  if (auth instanceof Response) return auth;
  const body = await req.json().catch(() => null);
  const campo = (k: string) => String(body?.[k] ?? "").trim().slice(0, 200);
  const pedido = { produto: campo("produto"), publico: campo("publico"), beneficio: campo("beneficio"), formato: campo("formato") };
  if (pedido.produto.length < 2) return erro("Diga qual é o produto.", 400);

  // Reserva 1 análise do dia numa consulta só: sem linha de volta = limite do dia atingido.
  // ponytail: a análise que falha não é devolvida; devolver se as falhas ficarem comuns.
  let reservou: boolean;
  try {
    reservou = (await db()`
      insert into public.ajuda_dia (user_id, dia, usos) values (${auth.userId}, ${diaSP()}, 1)
      on conflict (user_id, dia) do update set usos = ajuda_dia.usos + 1
      where ajuda_dia.usos + 1 <= ${LIMITE_AJUDA_DIA}
      returning usos`).length > 0;
  } catch (e) {
    console.error("roteiro/ajuda: falha ao contar o uso", e);
    return erro("A ajuda não respondeu agora.", 500);
  }
  if (!reservou) return erro("A ajuda da IA acabou por hoje. Amanhã tem mais; o roteiro continua funcionando.", 429);

  const res = await chamarOpenRouter(auth.apiKey, {
    model: auth.model,
    messages: [
      { role: "system", content: SISTEMA },
      { role: "user", content: JSON.stringify(pedido) },
    ],
    stream: false,
    temperature: 0.5,
    max_tokens: 1500,
    reasoning: { enabled: false },
    usage: { include: true },
  }).catch(() => null);
  if (!res?.ok) return erro("A ajuda não respondeu agora.", 502);
  const payload = await res.json().catch(() => null);
  // Custo de cada análise no log (~US$ 0,0001); não entra em ai_perguntas nem nos créditos.
  const u = payload?.usage;
  console.info(`[ajuda] custo=${u?.cost} entrada=${u?.prompt_tokens} cache=${u?.prompt_tokens_details?.cached_tokens} saida=${u?.completion_tokens}`);
  const texto = String(payload?.choices?.[0]?.message?.content ?? "");
  try {
    return Response.json(JSON.parse(texto.slice(texto.indexOf("{"), texto.lastIndexOf("}") + 1)));
  } catch {
    return erro("A ajuda veio em formato inesperado.", 502);
  }
}
