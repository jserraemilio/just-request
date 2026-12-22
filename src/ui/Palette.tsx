import { Command } from "cmdk";
import type { Req } from "../model";
export function Palette({
  commands,
  items,
  select,
  close,
}: {
  commands: Record<string, () => void>;
  items: Req[];
  select: (r: Req) => void;
  close: () => void;
}) {
  return (
    <Command>
      <Command.Input autoFocus placeholder="Search commands and requests…" />
      <Command.List>
        <Command.Empty>No results</Command.Empty>
        {Object.entries(commands).map(([k, fn]) => (
          <Command.Item
            key={k}
            onSelect={() => {
              close();
              fn();
            }}
          >
            {k}
          </Command.Item>
        ))}
        {items.map((x) => (
          <Command.Item
            key={x.id}
            value={x.group + " " + x.method + " " + x.name + " " + x.id}
            onSelect={() => select(x)}
          >
            {x.group} / {x.name}
          </Command.Item>
        ))}
      </Command.List>
    </Command>
  );
}
