import { useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useProject } from "../store";
import { credentialNames } from "../webSecrets";

// Requests can't be edited while the environments dialog is open. Scan once
// on entry, keeping this work off the request editor's typing path.
export function currentCredentials() {
  const { project, saved } = useProject.getState();
  return credentialNames(false, project, saved);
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
    </div>
  );
}
