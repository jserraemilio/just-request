import {
  createContext,
  useContext,
  useState,
  useRef,
  useLayoutEffect,
  type RefObject,
  useId,
  type ComponentProps,
} from "react";
import { createPortal } from "react-dom";
import { Braces } from "lucide-react";
import { VariableMirror } from "./VariableMirror";
import { variableAt, variableTarget, type Values } from "../variables";

export const VariablesContext = createContext<Values>(new Map());
type Props = Omit<ComponentProps<"input">, "onChange" | "value"> & {
  value: string;
  update: (text: string) => void;
  enabled?: boolean;
  column?: number;
  mirror?: RefObject<HTMLDivElement | null>;
};

export function VariableInput({
  value,
  update,
  onKeyDown,
  enabled = true,
  column,
  mirror,
  ...props
}: Props) {
  const values = useContext(VariablesContext);
  const ref = useRef<HTMLInputElement>(null);
  const cell = useRef<HTMLDivElement>(null);
  function syncCell() {
    if (cell.current && ref.current)
      cell.current.scrollLeft = ref.current.scrollLeft;
  }
  useLayoutEffect(syncCell, [value]);
  const [cursor, setCursor] = useState(-1);
  const [manual, setManual] = useState<{ start: number; end: number }>();
  function move(pos: number) {
    setCursor(pos);
    setManual(undefined);
  }
  const [index, highlight] = useState(0);
  const id = useId();
  const target =
    enabled && cursor >= 0 ? variableTarget(value, cursor, manual) : null;
  const options = target
    ? [...values].filter(([key]) => key.toLowerCase().includes(target.query))
    : [];
  const rect = options.length
    ? ref.current?.getBoundingClientRect()
    : undefined;
  const selected = options.length ? index % options.length : 0;
  function insert(name: string) {
    const field = ref.current;
    if (!target || !field) return;
    const token = "{{" + name + "}}";
    const { start, end } = target;
    field.focus({ preventScroll: true });
    // A changed selection ends the previous typing group in WebView2.
    // insertText goes through the browser's edit history and fires onChange.
    if (start === end && start > 0) field.setSelectionRange(start - 1, start);
    field.setSelectionRange(start, end);
    if (!document.execCommand?.("insertText", false, token)) {
      update(value.slice(0, start) + token + value.slice(end));
    }
    move(-1);
    const caret = start + token.length;
    field.setSelectionRange(start, caret);
    field.setSelectionRange(caret, caret);
  }
  return (
    <>
      {(mirror || column) && (
        <VariableMirror
          value={value}
          values={values}
          mirror={mirror ?? cell}
          column={column}
        />
      )}
      <input
        onScroll={syncCell}
        style={column ? { gridColumn: column, gridRow: 1 } : undefined}
        {...props}
        ref={ref}
        value={value}
        autoComplete="off"
        spellCheck={false}
        aria-autocomplete="list"
        aria-controls={options.length ? id : undefined}
        aria-activedescendant={options.length ? id + selected : undefined}
        onChange={(e) => {
          const caret = e.target.selectionStart ?? -1;
          const type = (e.nativeEvent as InputEvent).inputType;
          if (type === "historyUndo" || type === "historyRedo") move(-1);
          else {
            setCursor(caret);
            if (manual) setManual({ ...manual, end: caret });
          }
          highlight(0);
          update(e.target.value);
        }}
        onClick={(e) => {
          if (mirror || cell.current || props.onClick) {
            // A click on a rendered variable opens its editor, not completion.
            move(-1);
            props.onClick?.(e);
          } else move(e.currentTarget.selectionStart ?? -1);
        }}
        onBlur={() => move(-1)}
        onKeyDown={(e) => {
          const field = e.currentTarget;
          const backward = e.key === "Backspace" || e.key === "ArrowLeft";
          const arrow = e.key === "ArrowLeft" || e.key === "ArrowRight";
          if (
            enabled &&
            !e.nativeEvent.isComposing &&
            !e.shiftKey &&
            !e.ctrlKey &&
            !e.metaKey &&
            !e.altKey &&
            (arrow || e.key === "Backspace" || e.key === "Delete") &&
            field.selectionStart === field.selectionEnd
          ) {
            const span = variableAt(value, field.selectionStart ?? 0, backward);
            if (span) {
              move(-1);
              onKeyDown?.(e);
              if (arrow) {
                e.preventDefault();
                const pos = backward ? span.start : span.end;
                field.setSelectionRange(pos, pos);
              } else {
                // Native Backspace/Delete removes the selection as one undoable edit.
                field.setSelectionRange(span.start, span.end);
              }
              return;
            }
          }
          if (
            enabled &&
            (e.ctrlKey || e.metaKey) &&
            e.code === "Space" &&
            !e.nativeEvent.isComposing
          ) {
            e.preventDefault();
            onKeyDown?.(e);
            const start = e.currentTarget.selectionStart ?? value.length;
            setManual({ start, end: e.currentTarget.selectionEnd ?? start });
            setCursor(start);
            highlight(0);
            return;
          }
          if (options.length && !e.ctrlKey && !e.metaKey) {
            if (
              ["ArrowDown", "ArrowUp", "Enter", "Escape", "Tab"].includes(e.key)
            ) {
              e.preventDefault();
              if (e.key === "Escape") move(-1);
              else if (e.key === "Enter" || e.key === "Tab")
                insert(options[selected][0]);
              else {
                const next =
                  (selected +
                    (e.key === "ArrowDown" ? 1 : -1) +
                    options.length) %
                  options.length;
                highlight(next);
                document
                  .getElementById(id + next)
                  ?.scrollIntoView({ block: "nearest" });
              }
              return;
            }
            if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key))
              move(-1);
          }
          onKeyDown?.(e);
        }}
      />
      {rect &&
        options.length > 0 &&
        createPortal(
          <div
            id={id}
            role="listbox"
            aria-label="Variables"
            className="action-menu variable-options"
            style={{
              left: Math.max(8, Math.min(innerWidth - 300, rect.left)),
              ...(rect.bottom > innerHeight - 220
                ? { bottom: innerHeight - rect.top + 4 }
                : { top: rect.bottom + 4 }),
            }}
          >
            {options.map(([name, v], i) => (
              <div
                id={id + i}
                key={name}
                role="option"
                aria-selected={i === selected}
                onMouseMove={() => highlight(i)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  insert(name);
                }}
              >
                <Braces />
                <span className="truncate">{name}</span>
                <small className="truncate">{v.source}</small>
              </div>
            ))}
          </div>,
          document.getElementById("overlays")!,
        )}
    </>
  );
}
