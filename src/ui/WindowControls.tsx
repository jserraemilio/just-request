import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useState } from "react";
import "./window.css";

export function WindowControls() {
  const [maximized, setMaximized] = useState(false);
  const win = getCurrentWindow();
  useEffect(() => {
    const current = getCurrentWindow();
    const sync = () => current.isMaximized().then(setMaximized);
    void sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  return (
    <div className="window-controls" data-tauri-drag-region="false">
      <button aria-label="Minimize" onClick={() => win.minimize()}>
        <svg viewBox="0 0 12 12">
          <path d="M1 6.5h10" />
        </svg>
      </button>
      <button
        aria-label={maximized ? "Restore down" : "Maximize"}
        onClick={() => win.toggleMaximize()}
      >
        <svg viewBox="0 0 12 12">
          {maximized ? (
            <path d="M3.5 3.5v-2h7v7h-2M1.5 3.5h7v7h-7z" />
          ) : (
            <rect x="1.5" y="1.5" width="9" height="9" />
          )}
        </svg>
      </button>
      <button aria-label="Close window" onClick={() => win.close()}>
        <svg viewBox="0 0 12 12">
          <path d="m1.5 1.5 9 9m0-9-9 9" />
        </svg>
      </button>
    </div>
  );
}
