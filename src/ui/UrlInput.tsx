import {
  useContext,
  useRef,
  useState,
  useEffect,
  useLayoutEffect,
  type MouseEvent,
} from "react";
import { Braces, X } from "lucide-react";
import {
  token,
  variableName,
  type Variable,
  type Bindings,
} from "../variables";
import { VariableInput, VariablesContext } from "./VariableInput";
import "./url-input.css";

type Props = {
  value: string;
  update: (url: string) => void;
  run: () => void;
  environment?: Bindings["environments"][number];
  saveVariable: (scope: string, variable: Variable) => void;
};
type Anchor = { name: string; left: number; top: number };

export function UrlInput({
  value,
  update,
  run,
  environment,
  saveVariable,
}: Props) {
  const values = useContext(VariablesContext);
  const root = useRef<HTMLDivElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [anchor, show] = useState<Anchor | null>(null);
  const entry = anchor && values.get(anchor.name);
  const matches = Array.from(value.matchAll(token));
  const endOf = (i: number) =>
    i < 0 ? 0 : matches[i].index + matches[i][0].length;
  const input = () => root.current?.querySelector("input");
  function dismiss() {
    clearTimeout(timer.current);
    show(null);
  }
  function keep() {
    clearTimeout(timer.current);
  }
  function leave() {
    keep();
    timer.current = window.setTimeout(() => {
      if (!root.current?.querySelector(".url-popover:focus-within")) show(null);
    }, 180);
  }
  function open(el: HTMLElement) {
    keep();
    const box = el.getBoundingClientRect();
    const bounds = mirror.current!.getBoundingClientRect();
    if (box.right <= bounds.left || box.left >= bounds.right) return;
    const name = el.dataset.variable!;
    const left = Math.max(
      8,
      Math.min(innerWidth - 308, Math.max(box.left, bounds.left) - 8),
    );
    if (anchor?.name !== name || anchor.left !== left)
      show({ name, left, top: bounds.bottom + 12 });
  }
  function point(e: MouseEvent<HTMLInputElement>) {
    if (
      !matches.length ||
      e.buttons ||
      root.current?.querySelector(".url-popover:focus-within")
    )
      return;
    const el = Array.from(mirror.current!.querySelectorAll("mark")).find(
      (node) => {
        const box = node.getBoundingClientRect();
        return box.left <= e.clientX && box.right >= e.clientX;
      },
    );
    if (el instanceof HTMLElement) open(el);
    else if (anchor) leave();
  }
  function sync() {
    const field = input();
    if (mirror.current && field) mirror.current.scrollLeft = field.scrollLeft;
  }
  useLayoutEffect(() => {
    dismiss();
    sync();
    const field = input();
    if (!field || field !== document.activeElement) return;
    const end = field.selectionStart;
    const el = mirror.current?.querySelector<HTMLElement>(
      '[data-end="' + end + '"][data-missing]',
    );
    if (el) open(el);
  }, [value, values]);
  useEffect(() => {
    if (!anchor) return;
    function outside(e: Event) {
      const popover = root.current?.querySelector(".url-popover");
      if (!popover?.contains(e.target as Node)) dismiss();
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (root.current?.querySelector(".url-popover:focus-within"))
          input()?.focus();
        dismiss();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", dismiss);
    return () => {
      keep();
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", dismiss);
    };
  }, [anchor]);

  return (
    <div ref={root} className="url-field" onMouseLeave={leave}>
      <div className="url-mirror" ref={mirror} aria-hidden="true">
        {matches.map((match, i) => {
          const name = match[1];
          return (
            <span key={match.index} className="url-segment">
              {value.slice(endOf(i - 1), match.index)}
              <mark
                data-end={endOf(i)}
                data-variable={name}
                data-missing={!values.has(name) || undefined}
              >
                {match[0]}
              </mark>
            </span>
          );
        })}
        {value.slice(endOf(matches.length - 1))}
      </div>
      <VariableInput
        value={value}
        update={update}
        placeholder="Enter request URL"
        onScroll={sync}
        onMouseMove={point}
        onClick={point}
        onKeyDown={(e) => {
          if (anchor && e.key === "Tab" && !e.shiftKey) {
            const field =
              root.current?.querySelector<HTMLInputElement>(
                ".url-popover input",
              );
            if (field) {
              e.preventDefault();
              field.focus();
              return;
            }
          }
          dismiss();
          if (e.key === "Enter") run();
        }}
      />
      {anchor && (
        <div
          className="action-menu url-popover"
          key={anchor.name}
          style={{ top: anchor.top, left: anchor.left }}
          onMouseEnter={keep}
          role="dialog"
          aria-label={anchor.name}
        >
          <VariableEditor
            initialValue={entry?.value}
            name={anchor.name}
            environment={environment}
            saveVariable={saveVariable}
            close={dismiss}
            submit={() => {
              dismiss();
              input()?.focus();
            }}
          />
        </div>
      )}
    </div>
  );
}

function VariableEditor({
  initialValue,
  name,
  environment,
  saveVariable,
  close,
  submit,
}: Pick<Props, "environment" | "saveVariable"> & {
  name: string;
  initialValue?: string;
  close: () => void;
  submit: () => void;
}) {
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
      if (changed) saveVariable(scope, { name, value });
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
        <button type="button" aria-label="Close variable" onClick={close}>
          <X />
        </button>
      </div>
      {valid ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <input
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
