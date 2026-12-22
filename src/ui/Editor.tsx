import { useEffect, useRef } from "react";
import * as monaco from "monaco-editor/esm/vs/editor/editor.api";
import "monaco-editor/esm/vs/editor/contrib/find/browser/findController";
import "monaco-editor/esm/vs/editor/contrib/clipboard/browser/clipboard";
import "monaco-editor/esm/vs/base/browser/ui/codicons/codicon/codicon.css";
import "monaco-editor/esm/vs/editor/contrib/folding/browser/folding";
import Worker from "monaco-editor/esm/vs/editor/editor.worker?worker";
self.MonacoEnvironment = { getWorker: () => new Worker() };
monaco.languages.register({ id: "payload" });
monaco.languages.setMonarchTokensProvider("payload", {
  tokenizer: {
    root: [
      [/"([^"\\]|\\.)*"(?=\s*:)/, "field"],
      [/"([^"\\]|\\.)*"/, "str"],
      [/true|false|null/, "bool"],
      [/-?\d+(\.\d+)?/, "num"],
    ],
  },
});
monaco.editor.defineTheme("ink", {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "field", foreground: "94BCFF" },
    { token: "str", foreground: "9DD9AD" },
    { token: "bool", foreground: "CF9AFF" },
    { token: "num", foreground: "F6B67E" },
  ],
  colors: {
    "editor.background": "#111317",
    "editorLineNumber.foreground": "#626975",
    "editor.lineHighlightBackground": "#ffffff05",
  },
});
monaco.editor.defineTheme("paper", {
  base: "vs",
  inherit: true,
  rules: [
    { token: "field", foreground: "2555A3" },
    { token: "str", foreground: "137147" },
    { token: "bool", foreground: "7A34B7" },
    { token: "num", foreground: "B24A11" },
  ],
  colors: {
    "editorLineNumber.foreground": "#8991A1",
    "editor.background": "#ffffff",
    "editor.lineHighlightBackground": "#f6f7fa",
  },
});
export default function Editor({
  value,
  change,
  light,
  wrap,
}: {
  value: string;
  change?: (v: string) => void;
  light: boolean;
  wrap: boolean;
}) {
  const el = useRef<HTMLDivElement>(null),
    ref = useRef<monaco.editor.IStandaloneCodeEditor | null>(null),
    cb = useRef(change);
  cb.current = change;
  useEffect(() => {
    const e = (ref.current = monaco.editor.create(el.current!, {
      value,
      language: "payload",
      theme: light ? "paper" : "ink",
      automaticLayout: true,
      readOnly: !change,
      minimap: { enabled: false },
      fontSize: 13,
      lineHeight: 22,
      lineNumbersMinChars: 3,
      scrollBeyondLastLine: false,
      padding: { top: 10 },
      find: { seedSearchStringFromSelection: "always" },
      folding: true,
      foldingStrategy: "indentation",
      showFoldingControls: "always",
      foldingHighlight: true,
      lineDecorationsWidth: 12,
      contextmenu: false,
    }));
    e.onDidChangeModelContent(() => cb.current?.(e.getValue()));
    function find() {
      e.focus();
      e.trigger("keyboard", "actions.find", null);
    }
    if (!change) window.addEventListener("find-response", find);
    return () => {
      window.removeEventListener("find-response", find);
      e.dispose();
    };
  }, []);
  useEffect(() => {
    const e = ref.current!;
    if (e.getValue() !== value) e.setValue(value);
  }, [value]);
  useEffect(() => {
    monaco.editor.setTheme(light ? "paper" : "ink");
    ref.current?.updateOptions({ wordWrap: wrap ? "on" : "off" });
  }, [light, wrap]);
  return <div ref={el} className="h-full min-h-0 overflow-hidden" />;
}
