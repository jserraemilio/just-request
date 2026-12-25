import { createContext, useContext, useLayoutEffect, useRef } from "react";
import { toast } from "sonner";
import "./rename.css";

export type RenameTarget =
  | { kind: "project" | "request" | "tab"; id: string }
  | { kind: "folder"; id: string; createIn?: string | null };
export const RenameContext = createContext<{
  target: RenameTarget | null;
  finish: (value?: string) => void;
} | null>(null);

export function useRename(
  kind: RenameTarget["kind"],
  id: string,
  name: string,
) {
  const state = useContext(RenameContext);
  if (
    state?.target?.kind !== kind ||
    (kind !== "project" && state.target.id !== id)
  )
    return null;
  return (
    <InlineRename
      name={name}
      label={
        kind === "project"
          ? "Project"
          : kind === "folder"
            ? "Folder"
            : "Request"
      }
      finish={state.finish}
    />
  );
}

export function InlineRename({
  initialText,
  name,
  label,
  finish,
}: {
  initialText?: string;
  name: string;
  label: string;
  finish: (value?: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useLayoutEffect(() => {
    // Let the menu release its focus before selecting the text.
    const frame = requestAnimationFrame(() => {
      const input = ref.current;
      input?.scrollIntoView({ block: "nearest", inline: "nearest" });
      input?.focus({ preventScroll: true });
      input?.select();
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  function end(cancel = false, blur = false) {
    if (done.current) return;
    const value = ref.current?.value.trim();
    done.current = true;
    try {
      finish(cancel || !value || value === name ? undefined : value);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
      if (blur) finish();
      else {
        done.current = false;
        ref.current?.select();
      }
    }
  }
  return (
    <input
      ref={ref}
      aria-label={label + " name"}
      defaultValue={initialText ?? name}
      className="inline-rename"
      spellCheck={false}
      onBlur={() => end(false, true)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Escape" || e.key === "Enter") {
          e.preventDefault();
          end(e.key === "Escape");
        }
      }}
    />
  );
}
