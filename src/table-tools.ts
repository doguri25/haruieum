// ============================================================
// 표 도구 (3.3.0) — 표 테두리를 잡아 표 전체를 고르고 지우기
//  - 표의 바깥 테두리를 누르면 표 전체가 선택되고 도구가 뜸 → '표 삭제' 또는 Delete·Backspace
//  - 표 안에 커서가 있으면 같은 도구에 줄·칸 추가/삭제가 함께 나옴 (지금 칸 기준)
//  - 테두리를 '끌면' 원래대로 칸 너비 조절, '누르기만' 하면 표 선택
//  - 표시용 테두리(#sb-table-frame)와 도구(#table-action-toolbar)는 편집기 밖에 겹쳐 그림
//    (편집기 안의 DOM 을 건드리면 TipTap 이 내용이 바뀐 것으로 볼 수 있음)
// ============================================================
import { Extension, type Editor } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import type { EditorState } from "@tiptap/pm/state";
import { CellSelection, TableMap, isInTable } from "@tiptap/pm/tables";

/** 테두리로 볼 거리(px). 손가락은 두꺼우므로 넓게 */
const NEAR = { mouse: 9, touch: 24 };

/** 표 전체를 고른 선택. start 는 표 안쪽 첫 위치 */
const wholeTable = (state: EditorState, node: PMNode, start: number) => {
  const map = TableMap.get(node).map;
  return CellSelection.create(state.doc, start + map[0], start + map[map.length - 1]);
};

/** 표 바로 아래 줄 맨 앞에서 Backspace → 표 전체 선택 (한 번 더 누르면 삭제). 예전엔 커서만 표 안으로 들어갔음 */
export const TableBackspace = Extension.create({
  name: "tableBackspace",
  priority: 1000,
  addKeyboardShortcuts() {
    return {
      Backspace: ({ editor }) => {
        const { state, view } = editor;
        const { $from, empty } = state.selection;
        if (!empty || $from.depth !== 1 || $from.parentOffset !== 0) return false;
        const before = state.doc.resolve($from.before()).nodeBefore;
        if (before?.type.name !== "table") return false;
        view.dispatch(state.tr.setSelection(wholeTable(state, before, $from.before() - before.nodeSize + 1)));
        return true;
      },
    };
  },
});

export class TableTools {
  private frame = document.getElementById("sb-table-frame");
  private bar = document.getElementById("table-action-toolbar");
  private down: { x: number; y: number; table: HTMLTableElement | null } | null = null;

  constructor(private editor: Editor, private container: HTMLElement) {
    container.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && !e.buttons) this.hover(this.tableAt(e)); });
    container.addEventListener("pointerleave", () => this.hover(null));
    // 누를 때 편집기가 커서를 옮기기 전에 어느 표의 테두리인지 기억해 두고, 끌지 않고 떼었을 때만 선택
    container.addEventListener("pointerdown", (e) => { this.down = { x: e.clientX, y: e.clientY, table: this.tableAt(e) }; }, true);
    container.addEventListener("click", (e) => {
      const d = this.down; this.down = null;
      if (!d?.table || !d.table.isConnected || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return;
      this.selectWhole(d.table);
    });
    container.addEventListener("scroll", () => this.update());
    window.addEventListener("resize", () => this.update());
  }

  /** 이 위치가 어떤 표의 바깥 테두리 위인지 */
  private tableAt(e: PointerEvent): HTMLTableElement | null {
    const near = e.pointerType === "touch" ? NEAR.touch : NEAR.mouse;
    // 손가락은 표 안쪽으로는 덜 잡음 — 가장자리 칸에 글씨를 쓰려고 누른 것과 구별
    const inner = e.pointerType === "touch" ? 10 : 6;
    for (const t of Array.from(this.container.querySelectorAll<HTMLTableElement>(".ProseMirror table"))) {
      const r = t.getBoundingClientRect();
      const inOuter = e.clientX >= r.left - near && e.clientX <= r.right + near && e.clientY >= r.top - near && e.clientY <= r.bottom + near;
      const inInner = e.clientX > r.left + inner && e.clientX < r.right - inner && e.clientY > r.top + inner && e.clientY < r.bottom - inner;
      if (inOuter && !inInner) return t;
    }
    return null;
  }

  private hover(t: HTMLTableElement | null) {
    this.container.style.cursor = t ? "pointer" : "";
    if (this.isWhole()) return; // 이미 고른 표의 표시를 지우지 않음
    if (t) this.place(t, false); else this.frame?.classList.add("hidden");
  }

  private selectWhole(dom: HTMLTableElement) {
    const view = this.editor.view;
    const $pos = view.state.doc.resolve(view.posAtDOM(dom.rows[0].cells[0], 0));
    for (let d = $pos.depth; d > 0; d--) {
      const node = $pos.node(d);
      if (node.type.name !== "table") continue;
      view.dispatch(view.state.tr.setSelection(wholeTable(view.state, node, $pos.start(d))));
      view.focus();
      return;
    }
  }

  /** 지금 커서·선택이 들어 있는 표 */
  private current(): HTMLTableElement | null {
    const { state, view } = this.editor;
    if (!isInTable(state)) return null;
    const $a = state.selection instanceof CellSelection ? state.selection.$anchorCell : state.selection.$from;
    for (let d = $a.depth; d > 0; d--) {
      if ($a.node(d).type.name !== "table") continue;
      const dom = view.nodeDOM($a.before(d)) as HTMLElement | null;
      return dom?.tagName === "TABLE" ? (dom as HTMLTableElement) : dom?.querySelector("table") ?? null;
    }
    return null;
  }
  /** 표의 모든 칸이 선택돼 있는지 (한 칸짜리 표는 테두리로 고른 CellSelection 일 때) */
  private isWhole(): boolean {
    const sel = this.editor.state.selection;
    return sel instanceof CellSelection && sel.isRowSelection() && sel.isColSelection();
  }

  private place(t: HTMLTableElement, selected: boolean) {
    const f = this.frame, host = f?.offsetParent ?? document.getElementById("sb-board");
    if (!f || !host) return;
    const r = t.getBoundingClientRect(), p = host.getBoundingClientRect(), c = this.container.getBoundingClientRect();
    // 스크롤로 판 밖에 나간 부분은 그리지 않음
    const top = Math.max(r.top, c.top), bottom = Math.min(r.bottom, c.bottom), left = Math.max(r.left, c.left), right = Math.min(r.right, c.right);
    if (bottom - top < 8 || right - left < 8) { f.classList.add("hidden"); return; }
    Object.assign(f.style, { left: `${left - p.left}px`, top: `${top - p.top}px`, width: `${right - left}px`, height: `${bottom - top}px` });
    f.classList.toggle("is-selected", selected);
    f.classList.remove("hidden");
  }

  /** 선택이 바뀌거나 내용·스크롤이 움직일 때 */
  update() {
    const bar = this.bar; if (!bar) return;
    const t = this.editor.isFocused || this.isWhole() ? this.current() : null;
    if (!t) { bar.classList.add("hidden"); this.frame?.classList.add("hidden"); return; }
    const whole = this.isWhole();
    if (whole) this.place(t, true); else this.frame?.classList.add("hidden");
    bar.dataset.whole = String(whole);
    bar.classList.remove("hidden");
    const host = bar.offsetParent as HTMLElement | null; if (!host) return;
    const r = t.getBoundingClientRect(), p = host.getBoundingClientRect(), c = this.container.getBoundingClientRect();
    if (r.bottom < c.top + 8 || r.top > c.bottom - 8) { bar.classList.add("hidden"); return; }
    // 표 오른쪽 위 바깥 (앞 줄 글씨는 보통 왼쪽에 있어 덜 가림). 위에 자리가 없으면 표 아래
    let top = r.top - bar.offsetHeight - 6;
    if (top < c.top + 4) top = r.bottom + 6 + bar.offsetHeight < c.bottom ? r.bottom + 6 : c.top + 6;
    const left = Math.max(c.left + 4, Math.min(r.right, c.right) - bar.offsetWidth);
    bar.style.left = `${left - p.left}px`;
    bar.style.top = `${top - p.top}px`;
  }

  // ---------- 버튼 ----------
  /** 표 전체를 골랐으면 맨 끝에, 아니면 지금 칸 다음에 */
  addRow() { this.editor.chain().focus().addRowAfter().run(); this.later(); }
  addColumn() { this.editor.chain().focus().addColumnAfter().run(); this.later(); }
  removeRow() { this.editor.chain().focus().deleteRow().run(); this.later(); }
  removeColumn() { this.editor.chain().focus().deleteColumn().run(); this.later(); }
  removeTable() { this.editor.chain().focus().deleteTable().run(); this.later(); }
  close() {
    const { state } = this.editor;
    const at = state.selection instanceof CellSelection ? state.selection.$anchorCell.pos + 1 : state.selection.from;
    this.editor.commands.setTextSelection(at);
    this.editor.commands.blur();
    this.later();
  }
  private later() { window.setTimeout(() => this.update(), 0); }
}
