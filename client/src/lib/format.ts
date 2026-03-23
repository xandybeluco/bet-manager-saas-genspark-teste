export const brl = (value: number) =>
  new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number.isFinite(value) ? value : 0);

export const pct = (value: number, digits = 2) =>
  `${(Number.isFinite(value) ? value : 0).toFixed(digits)}%`;
