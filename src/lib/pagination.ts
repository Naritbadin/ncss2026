export function pageParam(value?: string) {
  const page = Number(value ?? 1);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

export function pageCount(total: number, pageSize = 25) {
  const safeTotal = Number.isFinite(total) && total > 0 ? Math.floor(total) : 0;
  const safePageSize = Number.isInteger(pageSize) && pageSize > 0 ? pageSize : 25;
  return Math.max(1, Math.ceil(safeTotal / safePageSize));
}

export function clampPage(page: number, total: number, pageSize = 25) {
  const requested = Number.isInteger(page) && page > 0 ? page : 1;
  return Math.min(requested, pageCount(total, pageSize));
}

export function pageOffset(page: number, pageSize = 25) {
  return (Math.max(1, page) - 1) * pageSize;
}
