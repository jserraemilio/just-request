import { type Ref } from "react";
import { missing, variableSpans, type Values } from "../variables";

// Leave the exact advance of the hidden characters in the mirror so the
// native input still owns hit testing, scrolling, selection and undo.
export function VariableMirror({
  value,
  values,
  mirror,
  column,
}: {
  value: string;
  values: Values;
  mirror: Ref<HTMLDivElement>;
  column?: number;
}) {
  const spans = variableSpans(value);
  if (column && !spans.length) return null;
  // Native inputs have one font for the whole line. Only allow narrow
  // braces when every brace belongs to a hidden delimiter.
  const compact =
    spans.length > 0 && value.match(/[{}]/g)?.length === spans.length * 4;
  return (
    <div
      data-compact-braces={compact || undefined}
      ref={mirror}
      className={column ? "field-mirror" : "url-mirror"}
      style={column ? { gridColumn: column } : undefined}
      aria-hidden="true"
    >
      {spans.map(({ start, end, name, label }, i) => (
        <span key={start}>
          {value.slice(spans[i - 1]?.end ?? 0, start)}
          <mark
            data-end={end}
            data-variable={name}
            data-missing={missing(values, name) || undefined}
          >
            <span className="template-delimiter">
              {value.slice(start, label)}
            </span>
            {name}
            <span className="template-delimiter">
              {value.slice(label + name.length, end)}
            </span>
          </mark>
        </span>
      ))}
      {value.slice(spans.at(-1)?.end ?? 0)}
    </div>
  );
}
