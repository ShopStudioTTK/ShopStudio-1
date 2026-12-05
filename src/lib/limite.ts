// Usado no servidor (cobrança e bloqueio) e na tela (aviso).

// ponytail: Brasília fixo em UTC-3 (sem horário de verão desde 2019); trocar por Intl se isso mudar.
const OFFSET_MS = 3 * 60 * 60 * 1000;

export const inicioDoDiaSP = (agora: Date = new Date()): Date => {
  const local = new Date(agora.getTime() - OFFSET_MS);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() + OFFSET_MS);
};

/**
 * Créditos semanais, um saldo por tipo, que não acumula: cada pedido gasta 1, do tamanho que for
 * (pedido da dona, 2026-11-12; antes era um saldo só de 40, com meio crédito a mais nos grandes).
 * Cada semana e cada tipo são uma linha nova em `creditos_semana`.
 */
export type TipoDeCredito = "assistente" | "roteiro";
export type Limite = Record<TipoDeCredito, number>;

/**
 * Pedido da dona (2026-11-15): a partir de 16/11/2026 à 0h de Brasília (`VIRADA`), quem tem conta até
 * 30/11/2026 às 23h59 fica com o limite maior para sempre, e contas a partir de 1/12 ficam com o menor.
 * Antes da virada, todo mundo com o limite de antes. A data é a de criação da conta (que só nasce pela
 * compra), vinda do usuário do token conferido no Supabase.
 */
const LIMITE_ANTERIOR: Limite = { assistente: 15, roteiro: 7 };
const LIMITE_ANTIGAS: Limite = { assistente: 20, roteiro: 15 };
const LIMITE_NOVAS: Limite = { assistente: 15, roteiro: 10 };
const VIRADA = new Date("2026-11-16T03:00:00Z");
const CORTE = new Date("2026-12-01T03:00:00Z");

/** Sem data de criação (ou inválida): o limite menor. */
export const limiteSemanal = (contaCriadaEm: string | undefined, agora: Date = new Date()): Limite => {
  if (agora < VIRADA) return LIMITE_ANTERIOR;
  return new Date(contaCriadaEm ?? "") < CORTE ? LIMITE_ANTIGAS : LIMITE_NOVAS;
};
/** O aviso na tela só aparece quando restam isto ou menos. */
export const AVISO_COM_RESTANTES: Record<TipoDeCredito, number> = { assistente: 4, roteiro: 2 };

/** A semana (domingo em que começou, à 0h de Brasília) como `AAAA-MM-DD`. */
/** Análises da ajuda do gerador por aluna por dia (tabela ajuda_dia). */
export const LIMITE_AJUDA_DIA = 30;

/** A data de hoje em Brasília (AAAA-MM-DD). */
export const diaSP = (agora: Date = new Date()): string => new Date(agora.getTime() - OFFSET_MS).toISOString().slice(0, 10);

export const semanaSP = (agora: Date = new Date()): string => {
  const local = new Date(agora.getTime() - OFFSET_MS);
  local.setUTCDate(local.getUTCDate() - local.getUTCDay());
  return local.toISOString().slice(0, 10);
};

/** Um pedido precisa de pelo menos 1 crédito do tipo dele. */
export const semCreditos = (restantes: number) => restantes < 1;

export const msgSemCreditos = (tipo: TipoDeCredito, limite: number) =>
  tipo === "assistente"
    ? `Suas ${limite} perguntas da semana acabaram. Domingo tem mais.`
    : `Seus ${limite} roteiros da semana acabaram. Domingo tem mais.`;

const NOME: Record<TipoDeCredito, [string, string]> = { assistente: ["pergunta", "perguntas"], roteiro: ["roteiro", "roteiros"] };

export const mensagemDeCreditos = (tipo: TipoDeCredito, restantes: number, limite: number): string | null => {
  if (restantes > AVISO_COM_RESTANTES[tipo]) return null;
  if (semCreditos(restantes)) return msgSemCreditos(tipo, limite);
  const [um, varios] = NOME[tipo];
  return restantes === 1
    ? `Resta 1 ${um} nesta semana. Renova no domingo.`
    : `Restam ${restantes} ${varios} nesta semana. Renova no domingo.`;
};

/** Cartão perto do botão (pedido da dona, 2026-11-12): quanto a ação gasta e quanto ainda resta. */
export const usoPorAcao = (tipo: TipoDeCredito) => `Cada ${NOME[tipo][0]} usa 1 crédito.`;
export const saldoDeCreditos = (restantes: number) =>
  `Você ainda tem ${restantes} ${restantes === 1 ? "crédito" : "créditos"} nesta semana.`;
