import { ChevronsRight } from "lucide-react";
import type { ComponentProps } from "react";
import { set, useProject } from "../store";

import {
  Selector as ProjectPicker,
  changeVariant,
  type Switcher as OriginalSwitcher,
} from "./projects";
import "./headers.css";
export { initial, initialDialog, launch } from "./projects";

// Only the second round of prototypes loads these in-memory environments.
const { project } = useProject.getState();
const preview = {
  ...project,
  bindings: {
    variables: project.bindings?.variables ?? [],
    environments: ["Local", "Staging", "Production"].map((name, i) => ({
      id: name.toLowerCase(),
      name,
      variables: [
        {
          name: "baseUrl",
          value: [
            "http://localhost:3000",
            "https://staging.example.com",
            "https://api.example.com",
          ][i],
        },
      ],
    })),
  },
};
set({ project: preview, saved: preview });
export const initialEnvironment = "local";

export function Selector({
  variant,
  ...props
}: ComponentProps<typeof ProjectPicker>) {
  return (
    <>
      <ProjectPicker {...props} variant="b" />
      <div className="lab-brand" data-layout={variant}>
        <ChevronsRight
          className="app-logo"
          role="img"
          aria-label="Just Request"
        />
        {variant !== "d" && <span>Just Request</span>}
      </div>
    </>
  );
}

export { Tools } from "../ui/SidebarTools";
export function Switcher({
  variant,
  choose,
}: ComponentProps<typeof OriginalSwitcher>) {
  return (
    <div className="lab-switch" role="group" aria-label="Compare prototypes">
      <span>Prototype</span>
      {["d", "e", "f"].map((id, i) => (
        <button
          key={id}
          title={["Mark", "Signature", "Capsule"][i]}
          aria-pressed={variant === id}
          onClick={() => {
            choose(id);
            changeVariant(id);
          }}
        >
          {id.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
