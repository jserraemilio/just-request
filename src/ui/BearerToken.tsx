import { isTauri } from "@tauri-apps/api/core";
import { Eye, EyeOff } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { VariableInput } from "./VariableInput";

export function BearerToken({
  value,
  update,
}: {
  value: string;
  update: (token: string) => void;
}) {
  const [visible, show] = useState(false);
  const id = useId();
  const mirror = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLDivElement>(null);
  function sync() {
    const input = field.current?.querySelector("input");
    if (input && mirror.current) mirror.current.scrollLeft = input.scrollLeft;
  }
  useLayoutEffect(sync, [visible, value]);
  useEffect(() => {
    if (!visible) return;
    const hide = () => show(false);
    window.addEventListener("blur", hide);
    return () => window.removeEventListener("blur", hide);
  }, [visible]);
  return (
    <div className="auth-field">
      <label htmlFor={id}>Bearer token</label>
      <div className="token-control">
        <div ref={field} className={visible ? "url-field" : "masked-token"}>
          <VariableInput
            id={id}
            type={visible ? "text" : "password"}
            mirror={visible ? mirror : undefined}
            onScroll={sync}
            placeholder="Enter token"
            value={value}
            update={update}
            autoCapitalize="none"
            autoCorrect="off"
          />
        </div>
        <button
          type="button"
          aria-label={visible ? "Hide token" : "Show token"}
          aria-controls={id}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => show(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </div>
      <small>
        {isTauri()
          ? "Encrypted locally in projects and recovery."
          : "Web demo · Tokens stay in memory and are cleared on reload."}
      </small>
    </div>
  );
}
