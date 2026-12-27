const CIVIL_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

/**
 * Valida uma string de data civil no formato YYYY-MM-DD (rejeita datas inválidas como 2026-02-31).
 */
export function isValidCivilDate(value: string): boolean {
  const match = CIVIL_DATE_REGEX.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * Converte uma string YYYY-MM-DD em um Date à meia-noite UTC para armazenamento e ordenação consistentes no MongoDB.
 */
export function parseCivilDate(value: string): Date {
  if (!isValidCivilDate(value)) {
    throw new Error(`Data civil inválida: ${value}`);
  }
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day));
}

/**
 * Formata um Date civil armazenado em UTC de volta para YYYY-MM-DD.
 */
export function formatUtcCivilDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Retorna a data civil local (YYYY-MM-DD) para "now", evitando distorções por virada de dia em UTC.
 */
export function getTodayCivilDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Soma uma quantidade de dias corridos a uma string YYYY-MM-DD e retorna YYYY-MM-DD.
 */
export function addCivilDays(civilDate: string, days: number): string {
  const base = parseCivilDate(civilDate);
  const shifted = new Date(base.getTime() + days * MS_PER_DAY);
  return formatUtcCivilDate(shifted);
}

/**
 * Retorna a diferença exata em dias inteiros (targetCivilDate - fromCivilDate).
 * Positivo indica data futura, 0 indica mesmo dia e negativo indica data já vencida.
 */
export function diffCivilDays(fromCivilDate: string, targetCivilDate: string): number {
  const fromUtc = parseCivilDate(fromCivilDate).getTime();
  const targetUtc = parseCivilDate(targetCivilDate).getTime();
  return Math.round((targetUtc - fromUtc) / MS_PER_DAY);
}
