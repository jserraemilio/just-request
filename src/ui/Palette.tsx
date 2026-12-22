import { Autocomplete } from "@base-ui/react/autocomplete";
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
  const options = [
    ...Object.entries(commands).map(([label, run]) => ({
      id: label,
      label,
      run: () => {
        close();
        run();
      },
    })),
    ...items.map((r) => ({
      id: r.id,
      label: [r.method, r.group, "/", r.name].join(" "),
      run: () => select(r),
    })),
  ];
  return (
    <Autocomplete.Root
      inline
      open
      autoHighlight="always"
      items={options}
      itemToStringValue={(item) => item.label}
    >
      <Autocomplete.Input
        className="command-input"
        autoFocus
        placeholder="Search commands and requests…"
      />
      <Autocomplete.Empty>No results</Autocomplete.Empty>
      <Autocomplete.List className="command-list">
        {(option) => (
          <Autocomplete.Item
            key={option.id}
            className="command-item"
            value={option}
            onClick={option.run}
          >
            {option.label}
          </Autocomplete.Item>
        )}
      </Autocomplete.List>
    </Autocomplete.Root>
  );
}
