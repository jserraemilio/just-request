import { VariableInput } from "./VariableInput";
import { Trash2 } from "lucide-react";
import { Checkbox } from "./checkbox";
import { pair, type Pair } from "../model";
export function Fields({
  rows,
  update,
}: {
  rows: Pair[];
  update: (p: Pair[]) => void;
}) {
  return (
    <div className="tablebox">
      <div className="line">
        <span />
        <span>Key</span>
        <span>Value</span>
        <span className="field-note">Description</span>
      </div>
      {[...rows, pair()].map((p, i) => {
        const edit = (patch: Partial<Pair>) => {
          let next = rows.slice();
          next[i] = { ...p, ...patch };
          update(next);
        };
        return (
          <div className={"line " + (!p.on ? "off" : "")} key={i}>
            <Checkbox
              aria-label={"Enable " + p.key}
              className="check"
              checked={i < rows.length && p.on}
              onCheckedChange={(v) => edit({ on: !!v })}
            />
            {(["key", "value", "note"] as const).map((k, j) => (
              <VariableInput
                enabled={j < 2}
                column={j < 2 ? j + 2 : undefined}
                className={k === "note" ? "field-note" : undefined}
                key={k}
                value={p[k] ?? ""}
                placeholder={["Add key", "Value", "Description"][j]}
                update={(text) =>
                  edit({
                    [k]: text,
                    ...(j < 2 ? { raw: undefined } : {}),
                  })
                }
              />
            ))}
            {i < rows.length && (
              <button
                title="Remove"
                onClick={() => update(rows.filter((_, n) => n !== i))}
              >
                <Trash2 />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
