import { useEffect, useRef, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Check, Copy, Loader2, Plus, RefreshCw, Sparkles, Tag, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { supabase } from "@/integrations/supabase/client";
import { CartaoDaExpert } from "@/components/fichas-da-expert";
import { Confirmacao } from "@/components/confirmacao";
import { duracaoDoFormato, FORMATO_MUSICA, FORMATOS_DA_ALUNA, FORMATO_PADRAO, SUGESTOES_DE_PRODUTO, type Formato } from "@/content/formatos";
import { CartaoDeCredito } from "@/components/cartao-de-credito";
import { CREDITOS_KEY, useCreditos } from "@/hooks/use-creditos";
import { useAuth } from "@/hooks/use-auth";
import { useGuardaDeSaida } from "@/hooks/use-guarda-de-saida";
import { api } from "@/lib/api-cliente";
import { esperarPedido, esquecer, lembrado, lembrar } from "@/lib/pedido";
import { sair } from "@/lib/saida";
import { cn } from "@/lib/utils";
import type { FichasDoRoteiro } from "@/lib/fichas-tipos";
import type { FraseDeMusica } from "@/lib/frases-musica";

/** undefined some no JSON: o campo não chega ao servidor. */
const semFichas = (r: ScriptResult | null): ScriptResult | null => r && { ...r, fichas: undefined };

export type ScriptResult = {
  ganchos?: string[];
  problemas?: string[];
  solucoes?: string[];
  ctas?: string[];
  roteiro?: { gancho?: string; problema?: string; solucao?: string; cta?: string };
  hashtags?: string[];
  formatoSugerido?: string;
  gatilho?: string;
  /** Só no rascunho da ficha da admin. */
  tipo?: string;
  explicacao?: Partial<Record<"gancho" | "problema" | "solucao" | "cta", { porque?: string; entonacao?: string }>>;
  /** Música viral (sem fala): só frases de tela + cena, sem roteiro falado. */
  frases?: FraseDeMusica[];
  /** Cartões das fichas da Ana: só na resposta do gerador, nunca no roteiro salvo. */
  fichas?: FichasDoRoteiro;
};

export type RoteiroSalvo = {
  id: string;
  produto: string;
  formato: string | null;
  conteudo: ScriptResult;
  created_at: string;
};

/** A mesma consulta da biblioteca, usada também no Studio (início). */
export const useRoteirosSalvos = () => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["saved-scripts", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => (await api<{ roteiros: RoteiroSalvo[] }>("/api/roteiros-salvos")).roteiros,
  });
};

const fields: { key: "ganchos" | "problemas" | "solucoes" | "ctas"; label: string; sub: string; tom: string }[] = [
  { key: "ganchos", label: "Ganchos", sub: "pra parar a rolagem", tom: "bg-rose-soft text-rose" },
  { key: "problemas", label: "Problemas", sub: "a dor que ela sente", tom: "bg-lilac-soft text-lilac" },
  { key: "solucoes", label: "Soluções", sub: "o que o produto resolve", tom: "bg-mint text-foreground/70" },
  { key: "ctas", label: "CTAs", sub: "pra ela clicar no carrinho", tom: "bg-butter text-foreground/70" },
];

const etapas = [
  { key: "gancho", label: "Gancho" },
  { key: "problema", label: "Problema" },
  { key: "solucao", label: "Solução" },
  { key: "cta", label: "CTA" },
] as const;

const copiar = async (texto: string, ok = "Copiado.") => {
  try {
    await navigator.clipboard.writeText(texto);
    toast.success(ok);
  } catch {
    toast.error("Não consegui copiar.");
  }
};

/** Uma frase do 5×5: toque para copiar. */
const Frase = ({ texto, numero }: { texto: string; numero: number }) => {
  const [copiado, setCopiado] = useState(false);
  return (
    <li>
      <button
        type="button"
        onClick={async () => {
          await copiar(texto);
          setCopiado(true);
          setTimeout(() => setCopiado(false), 1400);
        }}
        className="group flex w-full items-start gap-3 rounded-2xl px-2.5 py-2 text-left transition-colors hover:bg-secondary"
      >
        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-secondary text-[10.5px] font-bold text-foreground/55">
          {numero}
        </span>
        <span className="flex-1 text-[14px] leading-snug text-foreground/85">{texto}</span>
        <span className="mt-0.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100">
          {copiado ? <Check className="h-3.5 w-3.5 text-rose" /> : <Copy className="h-3.5 w-3.5" />}
        </span>
      </button>
    </li>
  );
};

/** Música viral: as frases de tela, cada uma com o tipo e a cena sugerida, para copiar. */
export const PreviaDasFrases = ({ titulo, frases }: { titulo: string; frases: FraseDeMusica[] }) => {
  const [copiada, setCopiada] = useState<number | null>(null);
  const copiar = async (texto: string, i: number | null) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiada(i);
      toast.success(i === null ? "Frases copiadas." : "Frase copiada.");
      setTimeout(() => setCopiada(null), 1500);
    } catch {
      toast.error("Não consegui copiar. Selecione e copie na mão.");
    }
  };
  return (
    <div className="space-y-4">
      <div className="hero-surface relative overflow-hidden rounded-[30px] p-6 text-cream shadow-editorial sm:p-8">
        <div className="grain absolute inset-0 opacity-20" aria-hidden="true" />
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em]">
              <Sparkles className="h-3 w-3" /> Música viral · sem fala
            </p>
            <h2 className="mt-3 font-display text-[28px] font-semibold leading-[1.05] tracking-tight sm:text-[34px]">{titulo}</h2>
            <p className="mt-2 max-w-md text-[13.5px] leading-relaxed text-cream/80">
              Escolha uma frase, grave a cena, coloque um som em alta e escreva a frase na tela.
            </p>
          </div>
          <Button
            variant="cream"
            size="sm"
            onClick={() => copiar(frases.map((f) => `${f.frase}\nCena: ${f.cena}`).join("\n\n"), null)}
          >
            <Copy className="h-3.5 w-3.5" /> Copiar todas
          </Button>
        </div>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {frases.map((f, i) => (
          <li key={`${i}-${f.frase}`} className="rounded-[24px] border border-border bg-card p-5 shadow-soft">
            <div className="flex items-start justify-between gap-3">
              {f.tipo ? (
                <span className="rounded-full bg-rose-soft px-2.5 py-0.5 text-[11px] font-semibold text-rose">{f.tipo}</span>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => copiar(f.frase, i)}
                className="text-muted-foreground transition-colors hover:text-foreground"
                aria-label={`Copiar a frase "${f.frase}"`}
              >
                {copiada === i ? <Check className="h-4 w-4 text-rose" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
            <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Frase na tela</p>
            <p className="mt-1 font-display text-[19px] font-semibold leading-snug">{f.frase}</p>
            <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Cena sugerida</p>
            <p className="mt-1 text-[13.5px] leading-snug text-foreground/80">🎬 {f.cena}</p>
          </li>
        ))}
      </ul>
    </div>
  );
};

/** Roteiro pronto + 5×5, como a aluna vê. Também é a prévia do rascunho da ficha (treinamento). */
/** `formato` dá a duração: a Música viral é curta e sem fala; os outros, de 30 a 60 s. */
export const PreviaDoRoteiro = ({ titulo, result, formato }: { titulo: string; result: ScriptResult; formato: string }) => (
  <>
    {result.roteiro ? (
      <div className="hero-surface relative overflow-hidden rounded-[30px] p-6 text-cream shadow-editorial sm:p-8">
        <div className="grain absolute inset-0 opacity-20" aria-hidden="true" />
        <div
          className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full opacity-60 blur-[70px]"
          style={{ background: "radial-gradient(circle, hsl(var(--gold) / 0.7), transparent 70%)" }}
          aria-hidden="true"
        />
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em]">
              <Sparkles className="h-3 w-3" /> Roteiro pronto · {duracaoDoFormato(formato).total}
            </p>
            <h2 className="mt-3 font-display text-[28px] font-semibold leading-[1.05] tracking-tight sm:text-[34px]">
              {titulo}
            </h2>
          </div>
          <Button
            variant="cream"
            size="sm"
            onClick={() =>
              copiar(
                [
                  `Gancho: ${result.roteiro?.gancho ?? ""}`,
                  `Problema: ${result.roteiro?.problema ?? ""}`,
                  `Solução: ${result.roteiro?.solucao ?? ""}`,
                  `CTA: ${result.roteiro?.cta ?? ""}`,
                  result.hashtags?.length ? `Hashtags: ${result.hashtags.join(" ")}` : "",
                ]
                  .filter(Boolean)
                  .join("\n"),
                "Roteiro copiado.",
              )
            }
          >
            <Copy className="h-3.5 w-3.5" />
            Copiar roteiro
          </Button>
        </div>

        <ol className="relative mt-6 space-y-3">
          {etapas.map((etapa, i) => (
            <li key={etapa.key} className="flex gap-4 rounded-2xl bg-white/10 p-4 backdrop-blur-sm">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cream font-display text-sm font-bold text-rose">
                {i + 1}
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-cream/65">
                  {etapa.label} · {duracaoDoFormato(formato).etapas[etapa.key]}
                </p>
                <p className="mt-1 text-[15px] leading-relaxed text-cream">{result.roteiro?.[etapa.key]}</p>
              </div>
            </li>
          ))}
        </ol>

        {result.hashtags?.length ? (
          <div className="relative mt-5 flex flex-wrap gap-1.5">
            {result.hashtags.map((tag) => (
              <span key={tag} className="rounded-full bg-white/15 px-2.5 py-1 text-[12px] font-medium">
                {tag}
              </span>
            ))}
          </div>
        ) : null}
        {result.formatoSugerido ? (
          <p className="relative mt-4 text-[13px] leading-relaxed text-cream/75">🎬 {result.formatoSugerido}</p>
        ) : null}
      </div>
    ) : null}

    <div>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="eyebrow">Exercício 5×5</p>
          <p className="mt-1.5 font-display text-xl font-semibold tracking-tight">
            Mais opções pra misturar e testar
          </p>
        </div>
        <p className="text-[12px] text-muted-foreground">Toque numa frase para copiar</p>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {fields.map((field) => {
          const items = result[field.key] ?? [];
          return (
            <div key={field.key} className="rounded-[24px] border border-border bg-card p-4 shadow-soft">
              <div className="flex items-center justify-between px-2.5 pb-2 pt-1">
                <span className={cn("rounded-full px-3 py-1 text-[12px] font-bold", field.tom)}>
                  5 {field.label}
                  <span className="ml-1.5 font-medium opacity-75">{field.sub}</span>
                </span>
                <button
                  type="button"
                  onClick={() => copiar(items.join("\n"))}
                  className="text-muted-foreground transition-colors hover:text-foreground"
                  aria-label={`Copiar os 5 ${field.label}`}
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
              <ol>
                {items.map((item, index) => (
                  <Frase key={`${field.key}-${index}`} texto={item} numero={index + 1} />
                ))}
              </ol>
            </div>
          );
        })}
      </div>
    </div>
  </>
);

// ---- Ajuda da IA para preencher o pedido (POST /api/roteiro/ajuda) ----
type OpcaoDaAjuda = { texto: string; caracteristica?: boolean };
type AnaliseDoCampo = { vago?: boolean; alerta?: string; opcoes?: OpcaoDaAjuda[]; recomendada?: number; porque?: string };
type CamposDaAjuda = { produto: string; publico: string; beneficio: string };
type Ajuda = {
  /** O texto que a IA analisou: se o campo mudou, a dica dele some na hora. */
  para: CamposDaAjuda;
  produto?: AnaliseDoCampo;
  publico?: AnaliseDoCampo;
  beneficio?: AnaliseDoCampo;
  formato?: { recomendado?: string; porque?: string };
};

/** O que a aluna escreveu, só depois de ela parar de digitar por 0,8 s. */
function useParado<T>(valor: T, ms = 800): T {
  const [parado, setParado] = useState(valor);
  const chave = JSON.stringify(valor);
  useEffect(() => {
    const t = setTimeout(() => setParado(JSON.parse(chave) as T), ms);
    return () => clearTimeout(t);
  }, [chave, ms]);
  return parado;
}

/** Alerta + opções que completam o que ela escreveu; a recomendada pisca, com o porquê. */
const DicaDoCampo = ({ analise, onEscolher }: { analise?: AnaliseDoCampo; onEscolher: (texto: string) => void }) => {
  const opcoes = analise?.opcoes ?? [];
  if (!analise || (!analise.vago && !opcoes.length)) return null;
  const rec = analise.recomendada ?? -1;
  return (
    <div className="mt-2 space-y-1.5">
      {analise.vago && analise.alerta ? (
        <p className="flex items-start gap-1.5 text-[12.5px] font-medium leading-snug text-rose">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {analise.alerta}
        </p>
      ) : null}
      {opcoes.length ? (
        <div className="flex flex-wrap gap-1.5">
          {opcoes.map((o, i) => (
            <button
              key={`${o.texto}-${i}`}
              type="button"
              onClick={() => onEscolher(o.texto)}
              title={o.caracteristica ? "Só escolha se for verdade no seu produto" : undefined}
              className={cn(
                "chip px-3 py-1 text-left text-[12px] text-foreground",
                // com o aviso, o texto fica em cima e o aviso embaixo (não divide a opção em duas colunas)
                o.caracteristica && "flex-col items-start gap-0 rounded-2xl",
                i === rec && "halo border-rose bg-rose-soft/60",
              )}
            >
              <span>
                {i === rec ? "✨ " : "+ "}
                {o.texto}
              </span>
              {o.caracteristica ? <span className="text-[10.5px] text-foreground/60">só se for verdade no seu</span> : null}
            </button>
          ))}
        </div>
      ) : null}
      {rec >= 0 && analise.porque ? (
        <p className="text-[12px] leading-snug text-foreground/80">
          <span className="font-semibold text-foreground">Por quê:</span> {analise.porque}
        </p>
      ) : null}
    </div>
  );
};

/** Junta a opção ao que ela já escreveu, sem apagar; se a opção já contém o texto dela, troca. */
const juntar = (atual: string, extra: string, sep: string) => {
  const a = atual.trim();
  if (!a || extra.toLowerCase().includes(a.toLowerCase())) return extra;
  return `${a}${sep}${extra}`;
};

/** Pedido guardado para o F5: o id e o que ela preencheu (o formulário volta igual). */
type PedidoDeRoteiro = { id: string; produto: string; publico: string; beneficio: string; preco: string; formato: string };

type Props = {
  inicial?: { produto?: string; publico?: string; formato?: Formato };
  /** Veio do Studio com o produto já escrito: gera assim que abre. */
  gerarAoAbrir?: boolean;
  onGerou?: () => void;
};

export const ScriptGenerator = ({ inicial, gerarAoAbrir = false, onGerou }: Props) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  // Roteiro pedido antes do F5 (sendo escrito ou já pronto e não salvo): volta para a tela.
  const [pendente] = useState(() => lembrado<PedidoDeRoteiro>("roteiro", user?.id));
  const [produto, setProduto] = useState(pendente?.produto ?? inicial?.produto ?? "");
  const [publico, setPublico] = useState(pendente?.publico ?? inicial?.publico ?? "");
  const [beneficio, setBeneficio] = useState(pendente?.beneficio ?? "");
  // Opcional: só com ele o roteiro fala de preço.
  const [preco, setPreco] = useState(pendente?.preco ?? "");
  const [formato, setFormato] = useState<string>(pendente?.formato ?? inicial?.formato ?? FORMATO_PADRAO);
  // Música viral (sem fala): só o produto importa; a saída são frases de tela + cena.
  const ehMusica = formato === FORMATO_MUSICA;
  const [result, setResult] = useState<ScriptResult | null>(null);
  const [savedProduto, setSavedProduto] = useState("");
  // O roteiro na tela já está na biblioteca (salvo agora ou aberto de lá)?
  const [salvo, setSalvo] = useState(false);
  const [apagando, setApagando] = useState<RoteiroSalvo | null>(null);
  const resultadoRef = useRef<HTMLDivElement>(null);
  const jaGerou = useRef(false);
  const retomou = useRef(false);
  // Pedido cujo roteiro a tela espera. Abrir outro da biblioteca no meio (depois de confirmar)
  // o abandona: o que chegar depois não toma o lugar do aberto.
  const [esperado, setEsperado] = useState<string | null>(pendente?.id ?? null);

  const savedQuery = useRoteirosSalvos();
  const creditos = useCreditos("roteiro");

  const generate = useMutation({
    mutationFn: async () => {
      const { data: sessao } = await supabase.auth.getSession();
      const token = sessao.session?.access_token;
      if (!token) throw new Error("Faça login para gerar roteiros.");
      // Com o id no sessionStorage, o F5 retoma: o servidor termina sozinho e guarda o roteiro.
      const pedido: PedidoDeRoteiro = { id: crypto.randomUUID(), produto, publico, beneficio, preco, formato };
      if (user?.id) lembrar("roteiro", user.id, pedido);
      setEsperado(pedido.id);
      const res = await fetch("/api/roteiro", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ produto, publico, beneficio, formato, preco, pedido: pedido.id }),
      });
      const json = await res.json().catch(() => ({}));
      // Só esquece quando o servidor respondeu. Conexão cortada (o próprio F5 corta o fetch) não:
      // o servidor segue com o pedido, e o F5 o retoma.
      if (!res.ok) {
        esquecer("roteiro");
        throw new Error(json.error?.message ?? "Não consegui gerar o roteiro.");
      }
      return { id: pedido.id, roteiro: json as ScriptResult };
    },
    onSuccess: ({ id, roteiro }) => id === esperado && mostrar(roteiro),
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: [CREDITOS_KEY] }),
  });

  // Depois do F5: espera o roteiro que o servidor terminou (ou ainda termina) sem ela na página.
  const retomar = useMutation({
    mutationFn: (id: string) => esperarPedido<ScriptResult>(id),
    onSuccess: (data, id) => id === esperado && mostrar(data),
    onError: (error: Error, id) => {
      if (id !== esperado) return;
      esquecer("roteiro");
      toast.error(error.message);
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: [CREDITOS_KEY] }),
  });
  const escrevendo = (generate.isPending || retomar.isPending) && esperado !== null;

  function mostrar(data: ScriptResult) {
    setResult(data);
    setSalvo(false);
    setSavedProduto(produto);
    requestAnimationFrame(() => resultadoRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  useEffect(() => {
    if (!pendente || retomou.current) return;
    retomou.current = true;
    retomar.mutate(pendente.id);
  }, [pendente, retomar]);
  // Saiu pelo app (link, voltar, aba): o pedido vai embora. O F5 não desmonta, então ele fica.
  useEffect(() => () => esquecer("roteiro"), []);

  useEffect(() => {
    if (!gerarAoAbrir || pendente || jaGerou.current || !user?.id || produto.trim().length < 2) return;
    jaGerou.current = true;
    generate.mutate();
    onGerou?.();
  }, [gerarAoAbrir, pendente, user?.id, produto, generate, onGerou]);

  const save = useMutation({
    mutationFn: async () => {
      if (!user?.id || !result) throw new Error("Gere um roteiro antes de salvar.");
      await api("/api/roteiros-salvos", {
        method: "POST",
        // Os cartões dependem das fichas do momento: não vão para o roteiro salvo.
        body: { produto: savedProduto || produto, formato, conteudo: semFichas(result) },
      });
    },
    onSuccess: () => {
      esquecer("roteiro");
      setSalvo(true);
      toast.success("Roteiro salvo na sua biblioteca.");
      void queryClient.invalidateQueries({ queryKey: ["saved-scripts", user?.id] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api(`/api/roteiros-salvos?id=${encodeURIComponent(id)}`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["saved-scripts", user?.id] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  // Roteiro sendo escrito, ou gerado e ainda fora da biblioteca: sair da tela pergunta antes.
  const guarda = useGuardaDeSaida(escrevendo || (Boolean(result) && !salvo));

  const podeGerar = produto.trim().length >= 2 && !escrevendo && !creditos.esgotado;

  // A análise roda quando ela para de digitar; o mesmo pedido não chama de novo (cache).
  // O formato não entra: trocar de formato não chama a IA de novo.
  const campos: CamposDaAjuda = { produto: produto.trim(), publico: publico.trim(), beneficio: beneficio.trim() };
  const paraAjuda = useParado(campos);
  const ajudaQuery = useQuery({
    queryKey: ["ajuda-roteiro", paraAjuda],
    queryFn: async (): Promise<Ajuda> => ({ ...(await api<Omit<Ajuda, "para">>("/api/roteiro/ajuda", { method: "POST", body: paraAjuda })), para: paraAjuda }),
    enabled: paraAjuda.produto.length >= 2 && !ehMusica,
    staleTime: Infinity,
    retry: false,
    // Enquanto ela digita, continua mostrando a última análise.
    placeholderData: keepPreviousData,
  });
  const ajuda = ajudaQuery.data;
  // Escolheu uma opção ou mexeu no campo: a dica velha dele some na hora, sem esperar a IA.
  const dica = (c: keyof CamposDaAjuda) => (ajuda && ajuda.para[c] === campos[c] ? ajuda[c] : undefined);
  const camposVagos = ehMusica ? [] : (["produto", "publico", "beneficio"] as const).filter((c) => dica(c)?.vago);
  const [confirmarVago, setConfirmarVago] = useState(false);
  const formatoRecomendado = ehMusica ? undefined : ajuda?.formato?.recomendado;

  return (
    <div className="space-y-8">
      <section className="ring-gradient rounded-[30px] bg-card p-5 shadow-editorial sm:p-7">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!podeGerar) return;
            if (camposVagos.length) setConfirmarVago(true);
            else generate.mutate();
          }}
          // Enter num campo de uma linha não cria o roteiro: só o botão cria.
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.target as HTMLElement).tagName === "INPUT") event.preventDefault();
          }}
        >
          <Label htmlFor="produto" className="flex items-center gap-2 text-[13px] font-semibold text-foreground">
            <span className="bg-gradient-pop flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-primary-foreground">1</span>
            Qual produto você vai vender?
            {ajudaQuery.isFetching ? (
              <span className="ml-1 flex items-center gap-1 text-[11.5px] font-normal text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin" /> analisando…
              </span>
            ) : null}
          </Label>
          <Input
            id="produto"
            value={produto}
            onChange={(event) => setProduto(event.target.value)}
            placeholder="Ex.: escova alisadora de cabelo"
            autoComplete="off"
            className="mt-2.5 h-14 rounded-2xl border-border bg-secondary/50 px-4 text-[16px] font-medium focus-visible:bg-card md:text-[16px]"
          />
          {ehMusica ? null : <DicaDoCampo analise={dica("produto")} onEscolher={(t) => setProduto((p) => juntar(p, t, " "))} />}
          {!ehMusica && ajudaQuery.isError ? <p className="mt-2 text-[12px] text-foreground/70">{ajudaQuery.error.message}</p> : null}
          {!produto ? (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {SUGESTOES_DE_PRODUTO.map((s) => (
                <button key={s} type="button" onClick={() => setProduto(s)} className="chip px-3 py-1 text-[12px]">
                  {s}
                </button>
              ))}
            </div>
          ) : null}

          {ehMusica ? null : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <Label htmlFor="publico" className="flex items-center gap-2 text-[13px] font-semibold text-foreground">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-secondary text-[10px] font-bold text-foreground/60">2</span>
                Pra quem?
              </Label>
              <Input
                id="publico"
                value={publico}
                onChange={(event) => setPublico(event.target.value)}
                placeholder="Ex.: loiras com cabelo quebradiço"
                className="mt-2.5 h-11 rounded-2xl bg-secondary/50 focus-visible:bg-card"
              />
              <DicaDoCampo analise={dica("publico")} onEscolher={(t) => setPublico((p) => juntar(p, t, ", "))} />
            </div>
            <div>
              <Label htmlFor="beneficio" className="flex items-center gap-2 text-[13px] font-semibold text-foreground">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-secondary text-[10px] font-bold text-foreground/60">3</span>
                O que muda na vida dela? <span className="font-normal text-muted-foreground">(opcional)</span>
              </Label>
              <Textarea
                id="beneficio"
                value={beneficio}
                onChange={(event) => setBeneficio(event.target.value)}
                placeholder="Ex.: parou de quebrar os fios"
                rows={1}
                className="mt-2.5 min-h-11 rounded-2xl bg-secondary/50 text-[14px] focus-visible:bg-card"
              />
              <DicaDoCampo analise={dica("beneficio")} onEscolher={(t) => setBeneficio((p) => juntar(p, t, ", "))} />
            </div>
            <div>
              <Label htmlFor="preco" className="flex items-center gap-2 text-[13px] font-semibold text-foreground">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-secondary text-[10px] font-bold text-foreground/60">
                  <Tag className="h-2.5 w-2.5" />
                </span>
                Preço <span className="font-normal text-muted-foreground">(opcional)</span>
              </Label>
              <Input
                id="preco"
                value={preco}
                maxLength={40}
                onChange={(event) => setPreco(event.target.value)}
                placeholder="Ex.: R$ 59,90"
                className="mt-2.5 h-11 rounded-2xl bg-secondary/50 focus-visible:bg-card"
              />
              <p className="mt-1.5 text-[11.5px] text-muted-foreground">Só com o preço o roteiro fala de valor.</p>
            </div>
          </div>
          )}

          <p className="mt-6 flex items-center gap-2 text-[13px] font-semibold text-foreground">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-secondary text-[10px] font-bold text-foreground/60">{ehMusica ? 2 : 4}</span>
            Escolha o formato
          </p>
          <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {FORMATOS_DA_ALUNA.map((option) => {
              const ativo = formato === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setFormato(option.id)}
                  aria-pressed={ativo}
                  title={option.dica}
                  className={cn(
                    "flex flex-col items-start gap-1 rounded-2xl border p-3 text-left transition-all",
                    ativo
                      ? "border-rose bg-rose-soft/70 shadow-soft"
                      : "border-border bg-card hover:-translate-y-0.5 hover:border-rose/40",
                    formatoRecomendado === option.id && !ativo && "halo border-rose",
                  )}
                >
                  <span className="text-lg leading-none" aria-hidden="true">
                    {option.emoji}
                  </span>
                  <span className="text-[12.5px] font-semibold leading-tight text-foreground">
                    {option.id}
                    {formatoRecomendado === option.id ? " ✨" : ""}
                  </span>
                </button>
              );
            })}
          </div>

          {formatoRecomendado && ajuda?.formato?.porque ? (
            <p className="mt-2.5 text-[12.5px] leading-snug text-foreground/80">
              <span className="font-semibold text-foreground">✨ {formatoRecomendado}:</span> {ajuda.formato.porque}
            </p>
          ) : null}

          {ehMusica ? (
            <p className="mt-3 text-[12.5px] leading-relaxed text-muted-foreground">
              Sem fala: você recebe 5 frases para a tela, cada uma de um tipo, com a cena para gravar.
            </p>
          ) : null}

          <Button type="submit" variant="pop" size="lg" className="mt-7 w-full sm:w-auto" disabled={!podeGerar}>
            {escrevendo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
            {escrevendo ? (ehMusica ? "Criando suas frases…" : "Escrevendo seu roteiro…") : ehMusica ? "Criar minhas frases" : "Criar meu roteiro"}
          </Button>
          <CartaoDeCredito tipo="roteiro" className="mt-3 sm:max-w-md" />
        </form>
        <Confirmacao
          aberta={confirmarVago}
          titulo="Seu pedido está meio vago"
          descricao="Com mais detalhe, o roteiro sai mais certeiro. Quer completar antes? Criar agora usa 1 crédito."
          onFechar={() => setConfirmarVago(false)}
        >
          <Button type="button" variant="pop" onClick={() => setConfirmarVago(false)}>
            Completar
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setConfirmarVago(false);
              generate.mutate();
            }}
          >
            Criar assim mesmo
          </Button>
        </Confirmacao>
      </section>

      {escrevendo && !result ? (
        <div className="space-y-4" aria-live="polite">
          <div className="hero-surface h-56 animate-pulse rounded-[28px] opacity-80" />
          <div className="grid gap-4 sm:grid-cols-2">
            {fields.map((f) => (
              <div key={f.key} className="h-44 animate-pulse rounded-[24px] border border-border bg-card" />
            ))}
          </div>
          <p className="text-center text-[13px] text-muted-foreground">{ehMusica ? "Pensando nas frases e nas cenas…" : "Montando gancho, problema, solução e CTA…"}</p>
        </div>
      ) : null}

      {result ? (
        <section ref={resultadoRef} className="scroll-mt-24 space-y-5">
          {result.frases?.length ? (
            <PreviaDasFrases titulo={savedProduto || produto} frases={result.frases} />
          ) : (
            <>
          <PreviaDoRoteiro titulo={savedProduto || produto} result={result} formato={formato} />

          <CartaoDaExpert
            titulo="A Ana já fez roteiro de produtos parecidos"
            subtitulo="Roteiros dela para o mesmo produto ou um bem parecido. Veja como ela pensou."
            fichas={result.fichas?.parecidas ?? []}
            formato={formato}
            gatilho={result.gatilho ?? ""}
          />
          <CartaoDaExpert
            titulo="A Ana já fez alguns roteiros desse jeito"
            subtitulo="Nem sempre é o mesmo produto: estes aparecem pela intenção do vídeo, porque usam o mesmo formato e o mesmo gatilho do seu roteiro. Veja como ela estruturou."
            fichas={result.fichas?.mesmoJeito ?? []}
            formato={formato}
            gatilho={result.gatilho ?? ""}
          />
            </>
          )}

          <div className="glass sticky bottom-24 z-20 flex flex-wrap items-center gap-2 rounded-[22px] border border-border p-2.5 shadow-editorial lg:bottom-4">
            <Input
              value={savedProduto}
              onChange={(event) => setSavedProduto(event.target.value)}
              placeholder="Nome para salvar"
              aria-label="Nome para salvar"
              className="h-10 min-w-0 flex-1 rounded-full bg-card sm:max-w-[260px]"
            />
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              {save.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              Salvar
            </Button>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" onClick={() => generate.mutate()} disabled={escrevendo || creditos.esgotado}>
                  {escrevendo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  Outra versão
                </Button>
              </TooltipTrigger>
              <TooltipContent className="max-w-[240px] text-[12.5px] leading-snug">
                Gera um roteiro novo e usa mais 1 crédito{creditos.limite != null && ` (1 dos seus ${creditos.limite} roteiros da semana)`}.
              </TooltipContent>
            </Tooltip>
          </div>
        </section>
      ) : null}

      <section id="biblioteca" className="scroll-mt-24">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Biblioteca</p>
            <p className="mt-1.5 font-display text-xl font-semibold tracking-tight">Seus roteiros salvos</p>
          </div>
          {savedQuery.data?.length ? (
            <span className="text-[12px] text-muted-foreground">{savedQuery.data.length} salvos</span>
          ) : null}
        </div>
        {savedQuery.data?.length ? (
          <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {savedQuery.data.map((script) => (
              <li key={script.id} className="group relative rounded-[22px] border border-border bg-card p-4 transition-all hover:-translate-y-0.5 hover:border-rose/40 hover:shadow-soft">
                <button
                  type="button"
                  onClick={() =>
                    // abrir outro roteiro tira da tela o que não foi salvo
                    sair(() => {
                      esquecer("roteiro");
                      setEsperado(null);
                      setResult(script.conteudo);
                      setSalvo(true);
                      setSavedProduto(script.produto);
                      if (script.formato) setFormato(script.formato);
                      requestAnimationFrame(() => resultadoRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
                    })
                  }
                  className="block w-full pr-7 text-left"
                >
                  <span className="rounded-full bg-rose-soft px-2.5 py-0.5 text-[11px] font-semibold text-rose">
                    {script.formato ?? "Roteiro"}
                  </span>
                  <p className="mt-2.5 truncate font-display text-[17px] font-semibold leading-snug">{script.produto}</p>
                  {script.conteudo?.roteiro?.gancho || script.conteudo?.frases?.[0]?.frase ? (
                    <p className="mt-1 line-clamp-2 text-[12.5px] leading-snug text-muted-foreground">
                      “{script.conteudo.roteiro?.gancho || script.conteudo.frases?.[0]?.frase}”
                    </p>
                  ) : null}
                  <p className="mt-2 text-[11.5px] text-muted-foreground/80">
                    {new Date(script.created_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setApagando(script)}
                  className="absolute right-3 top-3 text-muted-foreground opacity-60 transition-all hover:text-destructive group-hover:opacity-100"
                  aria-label={`Excluir ${script.produto}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 rounded-[22px] border border-dashed border-border bg-card/50 px-4 py-8 text-center text-[13px] text-muted-foreground">
            Seus roteiros salvos aparecem aqui. Gere o primeiro e toque em “Salvar”.
          </p>
        )}
      </section>

      {escrevendo ? (
        <Confirmacao
          aberta={guarda.aberta}
          titulo="Seu roteiro ainda está sendo escrito"
          descricao="Se você sair agora, ele se perde, e o crédito do roteiro já foi usado."
          onFechar={guarda.ficar}
        >
          <Button onClick={guarda.ficar}>Continuar aqui</Button>
          <Button variant="outline" onClick={() => void guarda.sair()}>
            Sair mesmo assim
          </Button>
        </Confirmacao>
      ) : (
        <Confirmacao
          aberta={guarda.aberta}
          titulo="Salvar o roteiro antes de sair?"
          descricao="Ele ainda não está na sua biblioteca. Se você sair sem salvar, ele se perde."
          onFechar={guarda.ficar}
        >
          <Button onClick={() => void guarda.sair(() => save.mutateAsync())} disabled={save.isPending}>
            {save.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Salvar e sair
          </Button>
          <Button variant="outline" onClick={() => void guarda.sair()} disabled={save.isPending}>
            Sair sem salvar
          </Button>
          <Button variant="ghost" onClick={guarda.ficar}>
            Continuar aqui
          </Button>
        </Confirmacao>
      )}

      <Confirmacao
        aberta={apagando !== null}
        titulo="Apagar este roteiro?"
        descricao={`“${apagando?.produto ?? ""}” sai da sua biblioteca, e não dá para desfazer.`}
        onFechar={() => setApagando(null)}
      >
        <Button
          variant="destructive"
          onClick={() => {
            if (apagando) remove.mutate(apagando.id);
            setApagando(null);
          }}
        >
          <Trash2 className="h-3.5 w-3.5" />
          Apagar
        </Button>
        <Button variant="ghost" onClick={() => setApagando(null)}>
          Cancelar
        </Button>
      </Confirmacao>
    </div>
  );
};
