// @vitest-environment jsdom
// 划笔网页试走：拖动加墨 / 擦除 / 折返 / 网格外断开 / 单击切换 / 松手写回 / 取消不写回。
import { beforeEach, describe, expect, it, vi } from 'vitest';

function panel(title: string): HTMLElement {
  const p = [...document.querySelectorAll<HTMLElement>('section.panel')].find((x) =>
    x.querySelector('h2')?.textContent?.includes(title),
  );
  if (!p) throw new Error(`找不到面板：${title}`);
  return p;
}

function btn(root: ParentNode, text: string): HTMLButtonElement {
  const b = [...root.querySelectorAll<HTMLButtonElement>('button')].find((x) => x.textContent?.includes(text));
  if (!b) throw new Error(`找不到按钮：${text}`);
  return b;
}

function cells(p: HTMLElement): HTMLButtonElement[] {
  return [...p.querySelectorAll<HTMLButtonElement>('.grid .cell')];
}

function cellAt(r: number, c: number, cols = 5): HTMLButtonElement {
  return cells(panel('② 色版'))[r * cols + c];
}

/** 在指定元素上派发指针事件（jsdom 无 elementFromPoint，采样退回事件目标）。 */
function pev(type: string, target: Element, x: number, y: number, pointerId = 1): void {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
  Object.defineProperty(e, 'pointerId', { value: pointerId });
  target.dispatchEvent(e);
}

async function boot(): Promise<void> {
  document.body.innerHTML = '<div id="app"></div>';
  await import('./main');
}

/** 载入样稿，进入版1 落墨格编辑。 */
async function bootPlate1(): Promise<void> {
  await boot();
  btn(document, '载入样稿').click();
  btn(panel('② 色版'), '落墨格').click();
}

/** 版1 预计落墨格数（从色版列表标签读取）。 */
function plateCellCount(id: number): number {
  const item = [...panel('② 色版').querySelectorAll<HTMLElement>('.plateitem')].find((x) =>
    x.textContent?.includes(`版${id}`),
  )!;
  const m = item.textContent!.match(/(\d+)格/);
  return Number(m![1]);
}

const filled = (b: HTMLButtonElement): boolean => b.style.background !== 'rgb(255, 255, 255)' && b.style.background !== '#ffffff';

beforeEach(() => {
  vi.resetModules();
  document.body.innerHTML = '';
});

describe('落墨格划笔', () => {
  it('拖动一笔：起笔留白整笔加墨，经过的格都填上，松手才写回', async () => {
    await bootPlate1();
    expect(plateCellCount(1)).toBe(9); // 版1 预计 9 格
    // (0,3)、(0,4) 留白：起笔 (0,3) 留白 → 整笔加墨，经直线到 (0,4)
    pev('pointerdown', cellAt(0, 3), 0, 0);
    pev('pointermove', cellAt(0, 4), 40, 0);
    pev('pointerup', cellAt(0, 4), 40, 0);
    expect(plateCellCount(1)).toBe(11);
    // 松手后重绘，两格都已着版色
    expect(filled(cellAt(0, 3))).toBe(true);
    expect(filled(cellAt(0, 4))).toBe(true);
  });

  it('起笔已有墨：整笔擦除经过的格', async () => {
    await bootPlate1();
    // 起笔 (0,0) 有墨 → 擦除模式，划到 (0,2)
    pev('pointerdown', cellAt(0, 0), 0, 0);
    pev('pointermove', cellAt(0, 2), 80, 0);
    pev('pointerup', cellAt(0, 2), 80, 0);
    expect(plateCellCount(1)).toBe(6); // 9 - 3
    expect(filled(cellAt(0, 0))).toBe(false);
    expect(filled(cellAt(0, 2))).toBe(false);
    expect(filled(cellAt(0, 3))).toBe(false);
  });

  it('折返经过同一格也只改一次（加上的不会因折回而取消）', async () => {
    await bootPlate1();
    pev('pointerdown', cellAt(0, 3), 0, 0); // 留白起笔 → 加墨
    pev('pointermove', cellAt(0, 4), 40, 0);
    pev('pointermove', cellAt(0, 3), 0, 0); // 折返
    pev('pointerup', cellAt(0, 3), 0, 0);
    expect(plateCellCount(1)).toBe(11); // 加上了 (0,3)、(0,4)，折返不撤销
    expect(filled(cellAt(0, 3))).toBe(true);
    expect(filled(cellAt(0, 4))).toBe(true);
  });

  it('采到网格外即断开，重新入格后从该处续画（不在断开两端补直线）', async () => {
    await bootPlate1();
    pev('pointerdown', cellAt(0, 3), 0, 0); // 留白起笔加墨
    pev('pointermove', panel('② 色版'), 40, 80); // 落在网格外面 → 断开
    pev('pointermove', cellAt(2, 4), 150, 100); // 重新入格，仅从这里接着画
    pev('pointerup', cellAt(2, 4), 150, 100);
    expect(plateCellCount(1)).toBe(11); // 仅新增 (0,3) 和 (2,4)，断开处无补格
    expect(filled(cellAt(1, 4))).toBe(false); // 不应跨断开补过 (1,4)
    expect(filled(cellAt(2, 4))).toBe(true);
  });

  it('单击仍可切换一格：按下即松、未拖动', async () => {
    await bootPlate1();
    const before = plateCellCount(1);
    pev('pointerdown', cellAt(0, 3), 0, 0); // 留白 → 加上
    pev('pointerup', cellAt(0, 3), 0, 0);
    expect(plateCellCount(1)).toBe(before + 1);
    // 再单击同一格：有墨 → 擦掉
    pev('pointerdown', cellAt(0, 3), 0, 0);
    pev('pointerup', cellAt(0, 3), 0, 0);
    expect(plateCellCount(1)).toBe(before);
  });

  it('拖动时保留原网格与面板，只更新预览有变化的格', async () => {
    await bootPlate1();
    const grid = panel('② 色版').querySelector('.grid')!;
    const startCount = panel('② 色版').querySelectorAll('.plateitem').length;
    pev('pointerdown', cellAt(0, 3), 0, 0);
    pev('pointermove', cellAt(0, 4), 40, 0);
    // 拖动中：网格节点与面板结构未被替换
    expect(panel('② 色版').querySelector('.grid')).toBe(grid);
    expect(panel('② 色版').querySelectorAll('.plateitem').length).toBe(startCount);
    pev('pointerup', cellAt(0, 4), 40, 0);
    expect(plateCellCount(1)).toBe(11);
  });

  it('快速拖动只采到起止两端：照样按直线补齐中间格', async () => {
    await bootPlate1();
    // 起笔 (0,3) 留白 → 加墨；仅一次 pointermove 到 (2,3)，中间 (1,3) 由直线补齐
    pev('pointerdown', cellAt(0, 3), 0, 0);
    pev('pointermove', cellAt(2, 3), 0, 80); // 跨过 (1,3)
    pev('pointerup', cellAt(2, 3), 0, 80);
    expect(plateCellCount(1)).toBe(12); // 新增 (0,3)(1,3)(2,3) 三格
    expect(filled(cellAt(1, 3))).toBe(true);
    expect(filled(cellAt(2, 3))).toBe(true);
  });

  it('在网格外松手也能收笔', async () => {
    await bootPlate1();
    pev('pointerdown', cellAt(0, 3), 0, 0);
    pev('pointermove', cellAt(0, 4), 40, 0);
    pev('pointerup', panel('② 色版'), 400, 400); // 网格外松手
    expect(plateCellCount(1)).toBe(11);
  });

  it('Esc 取消：撤下预览，再松手也不写回', async () => {
    await bootPlate1();
    const before = plateCellCount(1);
    pev('pointerdown', cellAt(0, 3), 0, 0);
    pev('pointermove', cellAt(0, 4), 40, 0);
    // 拖动中预览已把 (0,3)(0,4) 显示为已着墨
    expect(filled(cellAt(0, 4))).toBe(true);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(plateCellCount(1)).toBe(before); // 未写回
    expect(filled(cellAt(0, 4))).toBe(false); // 预览已撤下
    pev('pointerup', cellAt(0, 4), 40, 0); // 再松手
    expect(plateCellCount(1)).toBe(before); // 仍不写回
  });

  it('浏览器中断拖动（pointercancel）取消，不写回', async () => {
    await bootPlate1();
    const before = plateCellCount(1);
    pev('pointerdown', cellAt(0, 3), 0, 0);
    pev('pointermove', cellAt(0, 4), 40, 0);
    pev('pointercancel', cellAt(0, 4), 40, 0);
    expect(plateCellCount(1)).toBe(before);
    pev('pointerup', cellAt(0, 4), 40, 0);
    expect(plateCellCount(1)).toBe(before);
  });

  it('换版取消当前一笔', async () => {
    await bootPlate1();
    pev('pointerdown', cellAt(0, 3), 0, 0);
    pev('pointermove', cellAt(0, 4), 40, 0);
    // 点另一块色版的「落墨格」= 换版
    const editBtns = [...panel('② 色版').querySelectorAll<HTMLButtonElement>('.plateitem button')].filter(
      (b) => b.textContent === '落墨格',
    );
    editBtns[1].click();
    expect(plateCellCount(1)).toBe(9); // 版1 未写回
    pev('pointerup', cellAt(0, 4), 40, 0);
  });

  it('开印取消当前一笔，且开印后登记的默认落墨格仍是已收笔的预计格', async () => {
    await bootPlate1();
    pev('pointerdown', cellAt(0, 3), 0, 0);
    pev('pointermove', cellAt(0, 4), 40, 0);
    btn(document, '开印').click(); // 开印应取消当前一笔
    expect(document.querySelector('.bar')!.textContent).toContain('已开印');
    // 开印后色版固定，拖动中的预览不会写入：版1 仍是 9 格
    expect(panel('② 色版').textContent).toContain('版1 · 红 · 9格');
    // 登记版1 默认落墨格：只带入已收笔的 9 格，(0,3)、(0,4) 不在其中
    const print = panel('③ 实印登记');
    const sel = print.querySelector('select')!;
    sel.value = '1';
    sel.dispatchEvent(new Event('change'));
    // change 后已重绘，需重新取面板
    const pgrid = cells(panel('③ 实印登记'));
    expect(filled(pgrid[3])).toBe(false);
    expect(filled(pgrid[4])).toBe(false);
    btn(panel('③ 实印登记'), '登记实印').click();
    // 实印后纸面才有墨
    expect(filled(cells(panel('④ 纸面与签样'))[0])).toBe(true);
  });
});
