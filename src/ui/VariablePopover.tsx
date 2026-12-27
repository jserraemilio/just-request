import { VariableValue, currentCredentials } from "./VariableValue";
import {
  useContext,
  useEffect,
  useRef,
  useState,
  useLayoutEffect,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { Braces } from "lucide-react";
import { variableName, type Variable, type Bindings } from "../variables";
import { VariablesContext } from "./VariableInput";
import { overlays } from "./overlays";

export type VariableEditing = {
  goToVariable: (name: string) => void;
  environment?: Bindings["environments"][number];
  saveVariable: (scope: string, variable: Variable) => void;
};
type Props = VariableEditing & {
  panel: RefObject<HTMLElement | null>;
  url: string;
};
type Anchor = {
  chip: HTMLElement;
  name: string;
  origin: HTMLElement;
  left: number;
  top: number;
  above: boolean;
};

// Field chips sit behind transparent native inputs. Monaco renders the
// decoration in the line itself, including when a line is virtualized.
function hit(event: MouseEvent) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.matches(".body-variable")) return target;
  if (!(target instanceof HTMLInputElement) || target.type === "password")
    return;
  const mirror = target.previousElementSibling;
  if (!mirror?.matches(".url-mirror,.field-mirror")) return;
  return Array.from(mirror.querySelectorAll("mark")).find((el) => {
    const box = el.getBoundingClientRect();
    return (
      event.clientX >= box.left &&
      event.clientX < box.right &&
      event.clientY >= box.top &&
      event.clientY <= box.bottom
    );
  });
}

export function VariablePopover({
  panel,
  goToVariable,
  url,
  environment,
  saveVariable,
}: Props) {
  const values = useContext(VariablesContext);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const current = useRef<Anchor | null>(null);
  const popup = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  function keep() {
    clearTimeout(timer.current);
    timer.current = undefined;
  }
  function dismiss() {
    keep();
    current.current = null;
    setAnchor(null);
  }
  function leave() {
    if (!current.current || timer.current !== undefined) return;
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      if (!popup.current?.matches(":focus-within,:hover")) dismiss();
    }, 180);
  }
  function open(chip: HTMLElement) {
    const origin =
      chip.closest(".body-editor")?.querySelector("textarea") ??
      chip.closest(".url-mirror,.field-mirror")?.nextElementSibling;
    if (!(origin instanceof HTMLElement)) return;
    const name = chip.dataset.variable ?? chip.textContent ?? "";
    keep();
    if (current.current?.chip === chip && current.current.name === name) return;
    const rect = chip.getBoundingClientRect();
    const bounds =
      origin instanceof HTMLInputElement
        ? origin.getBoundingClientRect()
        : rect;
    if (rect.right <= bounds.left || rect.left >= bounds.right) return;
    const left = Math.max(
      8,
      Math.min(innerWidth - 308, Math.max(rect.left, bounds.left) - 8),
    );
    // Anchor close to the label in dense grids so the pointer never needs
    // to cross a variable in the following row to reach the editor.
    const edge = chip.closest(".address") ? bounds : rect;
    const above = edge.bottom + 126 > innerHeight && edge.top > innerHeight / 2;
    const next = {
      chip,
      name,
      origin,
      left,
      above,
      top: above ? edge.top - 6 : edge.bottom + 6,
    };
    current.current = next;
    setAnchor(next);
  }
  function finish() {
    const origin = current.current?.origin;
    dismiss();
    origin?.focus({ preventScroll: true });
  }
  useEffect(() => {
    const root = panel.current!;
    let pointer: MouseEvent | undefined;
    let linked: HTMLElement | undefined;
    let pressed: HTMLElement | undefined;
    function link(chip?: HTMLElement) {
      if (chip === linked) return;
      linked?.removeAttribute("data-definition");
      linked = chip;
      linked?.setAttribute("data-definition", "");
    }
    function resetPointer() {
      pointer = undefined;
      pressed = undefined;
      link();
      leave();
    }
    function modifier(e: KeyboardEvent) {
      if (e.key !== "Control" && e.key !== "Meta") return;
      if (e.ctrlKey || e.metaKey) {
        // Preserve clipboard and selection shortcuts inside the value editor.
        if (!pointer || popup.current?.matches(":focus-within,:hover")) return;
        if (current.current) dismiss();
        link(hit(pointer));
      } else link();
    }
    function navigate(e: MouseEvent) {
      // Capture the modifier on press, even if it is released before mouseup.
      // Still require a click on the same chip so dragging away cancels it.
      const start = pressed;
      pressed = undefined;
      if (e.button !== 0) return;
      const modified = e.ctrlKey || e.metaKey;
      if (!modified && !(e.type === "click" && start)) return;
      const chip = hit(e);
      if (e.type === "click" && start && chip !== start) return;
      const name = chip?.dataset.variable ?? chip?.textContent;
      if (!name || !variableName.test(name)) return;
      // Keep native inputs and Monaco from moving the caret before the click.
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.type === "pointerdown") {
        pressed = chip;
        return;
      }
      resetPointer();
      dismiss();
      goToVariable(name);
    }
    function point(e: MouseEvent) {
      pointer = e;
      if (popup.current?.matches(":focus-within")) return;
      if (e.ctrlKey || e.metaKey) {
        if (current.current) dismiss();
        link(hit(e));
        return;
      }
      link();
      if (e.buttons) return;
      const chip = hit(e);
      if (chip) open(chip);
      else leave();
    }
    function key(e: KeyboardEvent) {
      if (!current.current) return;
      if (
        e.key === "Tab" &&
        !e.shiftKey &&
        e.target === current.current.origin
      ) {
        const field = popup.current?.querySelector("input");
        if (field) {
          e.preventDefault();
          e.stopPropagation();
          field.focus();
          return;
        }
      }
      dismiss();
    }
    window.addEventListener("keydown", modifier, true);
    window.addEventListener("keyup", modifier, true);
    window.addEventListener("blur", resetPointer);
    root.addEventListener("pointercancel", resetPointer);
    root.addEventListener("pointerdown", navigate, true);
    root.addEventListener("click", navigate, true);
    root.addEventListener("mousemove", point, true);
    root.addEventListener("click", point, true);
    root.addEventListener("mouseleave", resetPointer);
    root.addEventListener("keydown", key, true);
    return () => {
      keep();
      link();
      window.removeEventListener("keydown", modifier, true);
      window.removeEventListener("keyup", modifier, true);
      window.removeEventListener("blur", resetPointer);
      root.removeEventListener("pointercancel", resetPointer);
      root.removeEventListener("pointerdown", navigate, true);
      root.removeEventListener("click", navigate, true);
      root.removeEventListener("mousemove", point, true);
      root.removeEventListener("click", point, true);
      root.removeEventListener("mouseleave", resetPointer);
      root.removeEventListener("keydown", key, true);
    };
  }, [panel, goToVariable]);
  // Keep the URL shortcut for defining a just-completed missing variable.
  useLayoutEffect(() => {
    const mirror = panel.current?.querySelector(".address .url-mirror");
    const field = mirror?.nextElementSibling;
    if (
      !(field instanceof HTMLInputElement) ||
      field !== document.activeElement
    )
      return;
    const chip = mirror?.querySelector<HTMLElement>(
      '[data-end="' + field.selectionStart + '"][data-missing]',
    );
    if (chip) open(chip);
  }, [panel, url]);
  useLayoutEffect(() => {
    if (!anchor) return;
    function outside(e: Event) {
      if (e.target instanceof Node && popup.current?.contains(e.target)) return;
      dismiss();
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (popup.current?.matches(":focus-within")) finish();
        else dismiss();
      }
    }
    const { origin } = anchor;
    function scroll(e: Event) {
      if (e.target instanceof Node && e.target.contains(origin)) dismiss();
    }
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside, true);

    document.addEventListener("scroll", scroll, true);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", dismiss);
    window.addEventListener("blur", dismiss);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
      document.removeEventListener("scroll", scroll, true);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("blur", dismiss);
    };
  }, [anchor]);
  if (!anchor || !overlays.current) return null;
  const entry = values.get(anchor.name);
  return createPortal(
    <div
      ref={popup}
      className="action-menu url-popover"
      key={JSON.stringify([environment?.id, anchor.name])}
      style={{
        top: anchor.top,
        left: anchor.left,
        transform: anchor.above ? "translateY(-100%)" : undefined,
      }}
      onMouseEnter={keep}
      onMouseLeave={leave}
      role="dialog"
      aria-label={anchor.name}
    >
      <VariableEditor
        initialValue={entry?.value}
        secret={
          entry?.secret ?? (!entry && !!anchor.origin.closest(".token-control"))
        }
        name={anchor.name}
        environment={environment}
        saveVariable={saveVariable}
        submit={finish}
      />
    </div>,
    overlays.current,
  );
}
function VariableEditor({
  secret,
  initialValue,
  name,
  environment,
  saveVariable,
  submit,
}: Pick<Props, "environment" | "saveVariable"> & {
  name: string;
  initialValue?: string;
  secret?: boolean;
  submit: () => void;
}) {
  const [credential] = useState(() => currentCredentials().has(name));
  const valid = variableName.test(name);
  const editing = initialValue !== undefined;
  const local = environment?.variables.some((v) => v.name === name);
  const initialScope = editing && !local ? "" : (environment?.id ?? "");
  const [scope, select] = useState(initialScope);
  const [value, setValue] = useState(initialValue ?? "");
  const changed =
    !!value.trim() && (value !== initialValue || scope !== initialScope);
  // All dismissal paths, including tab switches, unmount this keyed form.
  // Read the latest committed edit once, never on a change of focus within it.
  const draft = useRef({ scope, value, saveVariable, changed });
  useLayoutEffect(() => {
    draft.current = { scope, value, saveVariable, changed };
  });
  useLayoutEffect(
    () => () => {
      const { scope, value, saveVariable, changed } = draft.current;
      if (changed)
        saveVariable(scope, {
          name,
          value,
          ...(secret ? { secret: true } : {}),
        });
    },
    [name],
  );
  return (
    <>
      <div className="url-popover-title">
        <Braces />
        <b className="truncate" title={name}>
          {name || "Missing name"}
        </b>
        {valid && (
          <div className="url-scopes">
            {local ? (
              <small className="truncate" title={environment?.name}>
                {environment?.name}
              </small>
            ) : (
              <button
                type="button"
                disabled={!environment}
                aria-pressed={!scope}
                onClick={() => select("")}
              >
                Project
              </button>
            )}
            {environment && !local && (
              <button
                type="button"
                title={environment.name}
                aria-pressed={!!scope}
                onClick={() => select(environment.id)}
              >
                <span className="truncate">{environment.name}</span>
              </button>
            )}
          </div>
        )}
      </div>
      {valid ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <VariableValue
            key={scope}
            secret={!!secret || credential}
            aria-label="Variable value"
            placeholder="Enter value"
            value={value}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setValue(e.target.value)}
          />
        </form>
      ) : (
        <p>
          Use letters, numbers, dots, underscores or hyphens. Start with a
          letter or underscore.
        </p>
      )}
    </>
  );
}
