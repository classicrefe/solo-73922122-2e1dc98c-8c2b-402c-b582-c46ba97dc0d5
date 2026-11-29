import { describe, expect, it } from 'vitest';
import { keyOf } from './model';
import { applyStroke, lineCells, planStroke, strokeModeFor } from './stroke';

describe('划笔纯逻辑', () => {
  it('起笔格留白加墨，已有墨擦除', () => {
    expect(strokeModeFor(false)).toBe('add');
    expect(strokeModeFor(true)).toBe('erase');
  });

  it('两次采样之间按直线补齐经过的格（含两端）', () => {
    expect(lineCells({ r: 0, c: 0 }, { r: 0, c: 3 }).map((p) => p.c)).toEqual([0, 1, 2, 3]);
    expect(lineCells({ r: 2, c: 2 }, { r: 2, c: 2 })).toEqual([{ r: 2, c: 2 }]);
    // 斜线：行、列都单调，每一步两端差不超过 1
    const diag = lineCells({ r: 0, c: 0 }, { r: 3, c: 3 });
    expect(diag).toHaveLength(4);
    expect(diag.map((p) => p.r)).toEqual([0, 1, 2, 3]);
    expect(diag.map((p) => p.c)).toEqual([0, 1, 2, 3]);
    // 反向直线同样补齐
    expect(lineCells({ r: 0, c: 3 }, { r: 0, c: 0 }).map((p) => p.c)).toEqual([3, 2, 1, 0]);
  });

  it('加墨并入、擦除剔除，折返经过同一格只算一次', () => {
    const existing = [keyOf(0, 0)];
    // 折返：0,0 → 0,3 → 0,0，经过格仍是 0..3 各一次
    const touched = new Set(
      [...lineCells({ r: 0, c: 0 }, { r: 0, c: 3 }), ...lineCells({ r: 0, c: 3 }, { r: 0, c: 1 })].map((p) =>
        keyOf(p.r, p.c),
      ),
    );
    expect(applyStroke(existing, touched, 'add')).toEqual([keyOf(0, 0), keyOf(0, 1), keyOf(0, 2), keyOf(0, 3)]);
    expect(applyStroke([keyOf(0, 0), keyOf(0, 1), keyOf(0, 2)], touched, 'erase')).toEqual([]);
  });

  it('planStroke：起笔有墨则整笔擦除，留白则整笔加墨', () => {
    const startInk = planStroke([keyOf(1, 1)], { r: 1, c: 1 }, [keyOf(1, 1), keyOf(1, 2)]);
    expect(startInk.mode).toBe('erase');
    expect(startInk.cells).toEqual([]); // 1,1 和 1,2 都被擦掉
    const startBlank = planStroke([], { r: 0, c: 0 }, [keyOf(0, 0), keyOf(0, 1)]);
    expect(startBlank.mode).toBe('add');
    expect(startBlank.cells).toEqual([keyOf(0, 0), keyOf(0, 1)]);
  });
});
