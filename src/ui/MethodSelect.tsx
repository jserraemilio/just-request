import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectItem,
  SelectContent,
} from "./select";
const methods = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];
export function MethodSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (method: string) => void;
}) {
  return (
    <Select
      value={value}
      onValueChange={(method) => {
        if (method) onChange(method);
      }}
      modal={false}
    >
      <SelectTrigger
        showChevron={false}
        aria-label="HTTP method"
        className="method-trigger"
      >
        <SelectValue className={value} />
      </SelectTrigger>
      <SelectContent
        align="start"
        alignItemWithTrigger={false}
        sideOffset={10}
        className="method-menu"
      >
        {methods.map((method) => (
          <SelectItem key={method} value={method}>
            <span className={method}>{method}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
