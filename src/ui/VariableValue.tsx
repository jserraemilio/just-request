import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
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

function updateClipping(input: HTMLInputElement) {
  const remaining = input.scrollWidth - input.clientWidth - input.scrollLeft;
  input.toggleAttribute("data-clip-left", input.scrollLeft > 1);
  input.toggleAttribute("data-clip-right", remaining > 1);
}

let fieldObserver: ResizeObserver | undefined;

export function VariableInput(props: ComponentProps<"input">) {
  const field = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const input = field.current!;
    fieldObserver ??= new ResizeObserver((entries) => {
      for (const entry of entries)
        updateClipping(entry.target as HTMLInputElement);
    });
    fieldObserver.observe(input);
    return () => fieldObserver?.unobserve(input);
  }, []);
  useLayoutEffect(() => {
    updateClipping(field.current!);
  }, [props.value, props.type]);

  return (
    <input
      {...props}
      ref={field}
      onScroll={(event) => updateClipping(event.currentTarget)}
    />
  );
}

export function VariableValue({
  secret,
  maskAll = false,
  value,
  trailingAction,
  renderMenu,
  ...input
}: ComponentProps<"input"> & {
  value: string;
  secret: boolean;
  maskAll?: boolean;
  trailingAction?: ReactNode;
  renderMenu?: (actions: {
    copy?: () => void;
    toggle?: () => void;
    visible: boolean;
  }) => ReactNode;
}) {
  const [copies, setCopies] = useState(0);
  useEffect(() => setCopies(0), [value]);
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

  const [visible, setVisible] = useState(false);
  const toggle = secret && !maskAll ? () => setVisible(!visible) : undefined;
  const masked = maskAll || (secret && !visible);
  const label = visible ? "Hide secret" : "Show secret";
  return (
    <div className="variable-value">
      <VariableInput
        {...input}
        value={value}
        type={masked ? "password" : "text"}
      />
      {toggle && (
        <button
          type="button"
          className="value-eye"
          aria-label={label}
          title={label}
          onMouseDown={(e) => e.preventDefault()}
          onClick={toggle}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      )}
      <button
        type="button"
        disabled={!value}
        className="value-copy"
        aria-label={copies ? "Copied" : "Copy value"}
        title="Copy value"
        data-copied={copies > 0 || undefined}
        onMouseDown={(e) => e.preventDefault()}
        onClick={copy}
      >
        {copies ? <Check /> : <Copy />}
      </button>
      {trailingAction}
      {renderMenu?.({ copy: value ? copy : undefined, toggle, visible })}
    </div>
  );
}
