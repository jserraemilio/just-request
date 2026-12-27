import { useEffect, useState, type ComponentProps } from "react";
import { toast } from "sonner";
import { Check, Copy, Eye, EyeOff } from "lucide-react";
import { useProject } from "../store";
import { credentialNames } from "../webSecrets";

// Requests can't be edited while the environments dialog is open. Scan once
// on entry, keeping this work off the request editor's typing path.
export function currentCredentials() {
  const { project, saved } = useProject.getState();
  return credentialNames(false, project, saved);
}

function CopyValue({ value }: { value: string }) {
  const [copies, setCopies] = useState(0);
  useEffect(() => {
    if (!copies) return;
    const timer = window.setTimeout(() => setCopies(0), 1500);
    return () => window.clearTimeout(timer);
  }, [copies]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopies((count) => count + 1);
    } catch {
      setCopies(0);
      toast.error("Could not copy variable value");
    }
  }

  return (
    <button
      type="button"
      className="value-copy"
      aria-label={copies ? "Copied" : "Copy value"}
      title="Copy value"
      data-copied={copies > 0 || undefined}
      onMouseDown={(e) => e.preventDefault()}
      onClick={copy}
    >
      {copies ? <Check /> : <Copy />}
    </button>
  );
}

export function VariableValue({
  secret,
  maskAll = false,
  ...input
}: ComponentProps<"input"> & { secret: boolean; maskAll?: boolean }) {
  const [visible, setVisible] = useState(false);
  const label = visible ? "Hide secret" : "Show secret";
  return (
    <div className="variable-value">
      <input
        {...input}
        type={maskAll || (secret && !visible) ? "password" : "text"}
      />
      {secret && !maskAll && (
        <button
          type="button"
          className="value-eye"
          aria-label={label}
          title={label}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      )}
      {typeof input.value === "string" && input.value !== "" && (
        <CopyValue value={input.value} />
      )}
    </div>
  );
}
