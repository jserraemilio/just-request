import { Suspense, useId } from "react";
import { Switch } from "@base-ui/react/switch";
import { Editor } from "./LazyEditor";

export const editorDefaults = {
  fontSize: 13,
  tabSize: 2,
  useTabs: false,
  guideOpacity: 25,
  lineNumbers: true,
  wrap: true,
};
export type EditorPrefs = typeof editorDefaults;
export type EditorOptions = EditorPrefs & { light: boolean };

export function indentation({ useTabs, tabSize }: EditorPrefs) {
  return useTabs ? "\t" : " ".repeat(tabSize);
}

export function ToggleSetting({
  label,
  checked,
  change,
}: {
  label: string;
  checked: boolean;
  change: (on: boolean) => void;
}) {
  return (
    <div className="setting-row">
      {label}
      <Switch.Root
        aria-label={label}
        className="toggle-switch"
        checked={checked}
        onCheckedChange={change}
      >
        <Switch.Thumb />
      </Switch.Root>
    </div>
  );
}

function RangeSetting({
  label,
  value,
  min,
  max,
  unit,
  change,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  change: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="editor-range">
      <label htmlFor={id}>{label}</label>
      <output htmlFor={id}>
        {value}
        {unit}
      </output>
      <input
        id={id}
        type="range"
        style={
          {
            "--fill": ((value - min) / (max - min)) * 100 + "%",
          } as React.CSSProperties
        }
        min={min}
        max={max}
        value={value}
        aria-valuetext={value + unit}
        onChange={(e) => change(e.currentTarget.valueAsNumber)}
      />
    </div>
  );
}

export function EditorSettings({
  options,
  patch,
}: {
  options: EditorOptions;
  patch: (changes: Partial<EditorPrefs>) => void;
}) {
  const sample = JSON.stringify(
    { user: { id: 42, name: "Alex" } },
    null,
    indentation(options),
  );
  return (
    <>
      <div
        className="editor-preview"
        style={{
          height: sample.split("\n").length * (options.fontSize + 9) + 22,
        }}
      >
        <Suspense>
          <Editor preview value={sample} options={options} />
        </Suspense>
      </div>
      <RangeSetting
        label="Font size"
        value={options.fontSize}
        unit="px"
        min={10}
        max={22}
        change={(fontSize) => patch({ fontSize })}
      />
      <h3>Indentation</h3>
      <div className="segments" role="group" aria-label="Indentation">
        {["Spaces", "Tabs"].map((name, i) => (
          <button
            key={name}
            aria-pressed={options.useTabs === !!i}
            onClick={() => patch({ useTabs: !!i })}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="setting-row">
        {options.useTabs ? "Tab width" : "Indent size"}
        <div className="segments" role="group" aria-label="Indent size">
          {[2, 4, 8].map((tabSize) => (
            <button
              key={tabSize}
              aria-pressed={options.tabSize === tabSize}
              onClick={() => patch({ tabSize })}
            >
              {tabSize}
            </button>
          ))}
        </div>
      </div>
      <RangeSetting
        label="Indent guide opacity"
        value={options.guideOpacity}
        unit="%"
        min={0}
        max={100}
        change={(guideOpacity) => patch({ guideOpacity })}
      />
      <ToggleSetting
        label="Line numbers"
        checked={options.lineNumbers}
        change={(lineNumbers) => patch({ lineNumbers })}
      />
      <ToggleSetting
        label="Wrap long lines"
        checked={options.wrap}
        change={(wrap) => patch({ wrap })}
      />
    </>
  );
}
