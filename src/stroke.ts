// 落墨格「划笔」的纯逻辑：起笔判定、直线补格、整笔写入。
// 不依赖 DOM，便于单元测试。
import { keyOf, sortCells, type CellKey } from './model';

export type StrokeMode = 'add' | 'erase';

export interface GridPoint {
  r: number;
  c: number;
}

/** 起笔格留白则整笔加墨，已有墨则整笔擦除。 */
export function strokeModeFor(startHasInk: boolean): StrokeMode {
  return startHasInk ? 'erase' : 'add';
}

/**
 * 两次指针采样之间按直线补齐经过的格（Bresenham，含两个端点）。
 * 采样在网格外时调用方应断开续画，不要跨过外面连直线。
 */
export function lineCells(from: GridPoint, to: GridPoint): GridPoint[] {
  const out: GridPoint[] = [];
  let x = from.c;
  let y = from.r;
  const x1 = to.c;
  const y1 = to.r;
  const dx = Math.abs(x1 - x);
  const dy = -Math.abs(y1 - y);
  const sx = x < x1 ? 1 : -1;
  const sy = y < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    out.push({ r: y, c: x });
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
  return out;
}

/**
 * 整笔作用于色版：touched 为笔画经过的格（同一格只算一次）。
 * add = 并进预计落墨格；erase = 从预计落墨格移除。
 */
export function applyStroke(existing: Iterable<CellKey>, touched: Iterable<CellKey>, mode: StrokeMode): CellKey[] {
  const set = new Set(existing);
  if (mode === 'add') {
    for (const k of touched) set.add(k);
  } else {
    for (const k of touched) set.delete(k);
  }
  return sortCells(set);
}

/** 起始格 + 经过格 → 收笔后的预计落墨格。 */
export function planStroke(existing: Iterable<CellKey>, start: GridPoint, touched: Iterable<CellKey>): {
  mode: StrokeMode;
  startKey: CellKey;
  cells: CellKey[];
} {
  const initial = new Set(existing);
  const startKey = keyOf(start.r, start.c);
  const mode = strokeModeFor(initial.has(startKey));
  return { mode, startKey, cells: applyStroke(initial, touched, mode) };
}
