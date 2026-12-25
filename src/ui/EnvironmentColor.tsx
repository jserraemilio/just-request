import { useState } from "react";
import { Minus } from "lucide-react";
import { HexColorPicker } from "react-colorful";

const presets = {
  Red: "#fa728c",
  Orange: "#ef9152",
  Yellow: "#eec552",
  Green: "#41cda0",
  Violet: "#ae8bf5",
  Blue: "#589fe9",
  Slate: "#8788a6",
};

export function environmentColor(env?: {
  name: string;
  color?: string | null;
}) {
  if (!env) return null;
  if (env.color !== undefined) return env.color;
  // Preserve the original indicators for projects saved before custom colors.
  switch (env.name.trim().toLowerCase()) {
    case "staging":
    case "stage":
      return "#eeac48";
    case "production":
    case "prod":
      return presets.Red;
    default:
      return presets.Green;
  }
}

export function EnvironmentColor({
  color,
  change,
  label = "Color",
}: {
  label?: string;
  color: string | null;
  change: (value: string | null) => void;
}) {
  const [expanded, expand] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const value = color ?? "#ffffff";
  const custom = !!color && !Object.values(presets).includes(color);
  function pick(next: string | null) {
    setDraft(null);
    change(next);
  }
  return (
    <section className="environment-color" aria-label="Environment color">
      <h4 className="truncate">{label}</h4>
      <div className="swatches">
        <button
          aria-label="No color"
          aria-pressed={!color}
          onClick={() => {
            expand(false);
            pick(null);
          }}
        >
          <Minus />
        </button>
        {Object.entries(presets).map(([name, hex]) => (
          <button
            key={name}
            aria-label={name}
            aria-pressed={color === hex}
            style={{ background: hex }}
            onClick={() => {
              expand(false);
              pick(hex);
            }}
          />
        ))}
        <button
          aria-label="Custom color"
          aria-expanded={expanded}
          aria-pressed={custom}
          className="rainbow"
          onClick={() => expand(!expanded)}
        >
          {custom && <i style={{ background: value }} />}
        </button>
      </div>
      {expanded && (
        <div className="custom-color">
          <HexColorPicker color={value} onChange={pick} />
          <label>
            <i style={{ background: value }} />
            <input
              aria-label="Hex color"
              spellCheck={false}
              value={draft ?? value}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                const text = e.target.value.trim();
                setDraft(text);
                if (/^#?[0-9a-f]{6}$/i.test(text))
                  change("#" + text.slice(-6).toLowerCase());
              }}
              onBlur={() => setDraft(null)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
            />
          </label>
        </div>
      )}
    </section>
  );
}
