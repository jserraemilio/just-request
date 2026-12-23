import {
  ArrowLeft,
  Check,
  X,
  Keyboard,
  Palette,
  PanelsTopLeft,
  PanelLeft,
  PanelRight,
  RotateCcw,
  Monitor,
  Moon,
  Sun,
  Pipette,
} from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { Switch } from "@base-ui/react/switch";

export type Prefs = {
  light?: boolean;
  theme?: string;
  accent?: string;
  split?: boolean;
  hidden?: boolean;
  sidebarWidth?: number;
  sidebar?: "left" | "right";
  compact?: boolean;
  wrap?: boolean;
  studioSplit?: boolean;
  workbenchSplit?: boolean;
  studioWidth?: number;
  studioHeight?: number;
  workbenchWidth?: number;
  workbenchHeight?: number;
};
export function Preferences({
  initial,
  page,
  close,
  prefs,
  patch,
  accent,
  split,
  layout,
  reset,
}: {
  initial: string;
  page: boolean;
  close: () => void;
  prefs: Prefs;
  patch: (changes: Prefs) => void;
  accent: string;
  split: boolean;
  layout: (side: boolean) => void;
  reset: () => void;
}) {
  const [category, choose] = useState(initial);
  const focusTarget = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const active = document.activeElement;
    focusTarget.current?.focus({ preventScroll: true });
    return () => {
      if (active instanceof HTMLElement && active.isConnected)
        active.focus({ preventScroll: true });
    };
  }, []);
  const sections = [
    { name: "Appearance", icon: Palette },
    { name: "Layout", icon: PanelsTopLeft },
    { name: "Shortcuts", icon: Keyboard },
  ];
  const theme = prefs.theme ?? (prefs.light ? "Light" : "Dark");
  return (
    <div
      className={"preferences " + (page ? "settings-page" : "drawer")}
      role="region"
      aria-label="Settings"
    >
      <div className="settings-title">
        {page && (
          <button title="Back to request" onClick={close}>
            <ArrowLeft />
          </button>
        )}
        <h2>Settings</h2>
        <button title="Close settings" onClick={close}>
          <X />
        </button>
      </div>
      <div className="settings-content">
        <div className="categories">
          {sections.map(({ name, icon: Icon }) => (
            <button
              key={name}
              ref={name === initial ? focusTarget : undefined}
              onClick={() => choose(name)}
              aria-pressed={category === name}
            >
              <Icon />
              {name}
            </button>
          ))}
        </div>
        <div className="preferences-body">
          {category === "Appearance" ? (
            <>
              <h3>Theme</h3>
              <div className="themes">
                {[
                  { name: "Light", icon: Sun },
                  { name: "Dark", icon: Moon },
                  { name: "System", icon: Monitor },
                ].map(({ name, icon: Icon }) => (
                  <button
                    key={name}
                    aria-label={name}
                    aria-pressed={name === theme}
                    onClick={() => patch({ theme: name })}
                  >
                    <span className={"mini " + name}>
                      <i />
                      <i />
                      <i />
                      <i />
                    </span>
                    <span>
                      <Icon />
                      {name}
                    </span>
                  </button>
                ))}
              </div>
              <h3>Accent color</h3>
              <div className="colors">
                {Object.entries({
                  Violet: "#a18bff",
                  Blue: "#70a5ff",
                  Mint: "#55d9b2",
                  Lime: "#bada72",
                  Amber: "#ffb266",
                  Rose: "#fb88a9",
                }).map(([name, value]) => (
                  <button
                    key={name}
                    title={name}
                    onClick={() => patch({ accent: value })}
                    style={{ background: value }}
                    aria-pressed={accent === value}
                  >
                    {accent === value && <Check />}
                  </button>
                ))}
                <label title="Custom color">
                  <Pipette />
                  <input
                    type="color"
                    aria-label="Custom accent"
                    value={accent}
                    onChange={(e) => patch({ accent: e.target.value })}
                  />
                </label>
              </div>
              <h3>Density</h3>
              <div className="segments">
                {["Comfortable", "Compact"].map((x, i) => (
                  <button
                    key={x}
                    aria-pressed={!!prefs.compact === !!i}
                    onClick={() => patch({ compact: !!i })}
                  >
                    {x}
                  </button>
                ))}
              </div>
            </>
          ) : category === "Layout" ? (
            <>
              <h3>Request and response</h3>
              <div className="layouts">
                {["Stacked", "Side by side"].map((name, i) => (
                  <button
                    key={name}
                    aria-pressed={split === !!i}
                    onClick={() => layout(!!i)}
                  >
                    <span className={"mini layout-" + i}>
                      <i />
                      <i />
                    </span>
                    {name}
                  </button>
                ))}
              </div>
              <p>Side by side adapts to stacked in narrow windows.</p>
              <h3>Sidebar position</h3>
              <div
                className="segments"
                role="group"
                aria-label="Sidebar position"
              >
                {(["left", "right"] as const).map((position) => (
                  <button
                    key={position}
                    aria-pressed={(prefs.sidebar ?? "left") === position}
                    onClick={() => patch({ sidebar: position })}
                  >
                    {position === "left" ? <PanelLeft /> : <PanelRight />}
                    {position === "left" ? "Left" : "Right"}
                  </button>
                ))}
              </div>
              {(
                [
                  [
                    "Show sidebar",
                    !prefs.hidden,
                    () => patch({ hidden: !prefs.hidden }),
                  ],
                  [
                    "Wrap long lines",
                    prefs.wrap !== false,
                    () => patch({ wrap: prefs.wrap === false }),
                  ],
                ] as const
              ).map(([label, on, action]) => (
                <div key={label} className="setting-row">
                  {label}
                  <Switch.Root
                    aria-label={label}
                    className="toggle-switch"
                    checked={!!on}
                    onCheckedChange={action}
                  >
                    <Switch.Thumb />
                  </Switch.Root>
                </div>
              ))}
            </>
          ) : (
            <>
              {Object.entries({
                "Command palette": "K",
                "Send request": "Enter",
                "Find in response": "F",
                "Save request": "S",
                "Toggle sidebar": "B",
                "Previous request (desktop)": "Tab",
                Settings: ",",
              }).map(([label, key]) => (
                <div className="setting-row" key={label}>
                  {label}
                  <kbd>Ctrl</kbd>
                  <kbd>{key}</kbd>
                </div>
              ))}
            </>
          )}
          {category !== "Shortcuts" && (
            <button className="reset" onClick={reset}>
              <RotateCcw />
              Restore defaults
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
