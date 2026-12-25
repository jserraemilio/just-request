import {
  createContext,
  useContext,
  useState,
  useRef,
  useId,
  type ComponentProps,
} from "react";
import { createPortal } from "react-dom";
import { Braces } from "lucide-react";
import { variableTarget, type Values } from "../variables";

export const VariablesContext = createContext<Values>(new Map());
type Props = Omit<ComponentProps<"input">, "onChange" | "value"> & {
  value: string;
  update: (text: string) => void;
  enabled?: boolean;
};

export function VariableInput({
  value,
  update,
  onKeyDown,
  enabled = true,
  ...props
}: Props) {
  const values = useContext(VariablesContext);
  const ref = useRef<HTMLInputElement>(null);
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
    if (!target) return;
    const before = value.slice(0, target.start) + "{{" + name + "}}";
    update(before + value.slice(target.end));
    move(-1);
    requestAnimationFrame(() =>
      ref.current?.setSelectionRange(before.length, before.length),
    );
  }
  return (
    <>
      <input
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
          setCursor(caret);
          if (manual) setManual({ ...manual, end: caret });
          highlight(0);
          update(e.target.value);
        }}
        onClick={(e) => {
          if (props.onClick) {
            move(-1);
            props.onClick(e);
          } else move(e.currentTarget.selectionStart ?? -1);
        }}
        onBlur={() => move(-1)}
        onKeyDown={(e) => {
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
