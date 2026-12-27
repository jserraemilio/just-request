import { useLayoutEffect, useRef } from "react";
import { VariableInput } from "./VariableInput";
import "./url-input.css";

type Props = {
  value: string;
  update: (url: string) => void;
  run: () => void;
};

export function UrlInput({ value, update, run }: Props) {
  const mirror = useRef<HTMLDivElement>(null);
  function sync() {
    const field = mirror.current?.nextElementSibling;
    if (mirror.current && field) mirror.current.scrollLeft = field.scrollLeft;
  }
  useLayoutEffect(sync, [value]);
  return (
    <div className="url-field">
      <VariableInput
        mirror={mirror}
        value={value}
        update={update}
        placeholder="Enter request URL"
        onScroll={sync}
        onKeyDown={(e) => {
          if (e.key === "Enter") run();
        }}
      />
    </div>
  );
}
