import "monaco-editor/esm/vs/editor/contrib/suggest/browser/suggestController";
import { VariablesContext } from "./VariableInput";
import { completion } from "../variables";
import { useContext, useEffect, useRef } from "react";
import * as monaco from "monaco-editor/esm/vs/editor/editor.api";
import "monaco-editor/esm/vs/editor/contrib/find/browser/findController";
import "monaco-editor/esm/vs/editor/contrib/clipboard/browser/clipboard";
import "monaco-editor/esm/vs/base/browser/ui/codicons/codicon/codicon.css";
import "monaco-editor/esm/vs/editor/contrib/folding/browser/folding";
import Worker from "monaco-editor/esm/vs/editor/editor.worker?worker";
import "monaco-editor/esm/vs/language/json/monaco.contribution";
import "monaco-editor/esm/vs/editor/contrib/format/browser/formatActions";
import JsonWorker from "monaco-editor/esm/vs/language/json/json.worker?worker";
self.MonacoEnvironment = {
  getWorker: (_, language) =>
    language === "json" ? new JsonWorker() : new Worker(),
};
// Make pairs available even on the first keystroke while JSON services load.
monaco.languages.setLanguageConfiguration("json", {
  brackets: [
    ["{", "}"],
    ["[", "]"],
  ],
  autoClosingPairs: [
    { open: "{", close: "}", notIn: ["string"] },
    { open: "[", close: "]", notIn: ["string"] },
    { open: '"', close: '"', notIn: ["string"] },
  ],
});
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
    { token: "string.key.json", foreground: "94BCFF" },
    { token: "str", foreground: "9DD9AD" },
    { token: "string.value.json", foreground: "9DD9AD" },
    { token: "bool", foreground: "CF9AFF" },
    { token: "keyword.json", foreground: "CF9AFF" },
    { token: "num", foreground: "F6B67E" },
    { token: "number.json", foreground: "F6B67E" },
  ],
  colors: {
    "editor.background": "#111317",
    "scrollbarSlider.background": "#a2a4b066",
    "scrollbarSlider.hoverBackground": "#a2a4b099",
    "scrollbarSlider.activeBackground": "#a2a4b0c2",
    "editorLineNumber.foreground": "#626975",
    "editor.lineHighlightBackground": "#ffffff05",
  },
});
monaco.editor.defineTheme("paper", {
  base: "vs",
  inherit: true,
  rules: [
    { token: "field", foreground: "2555A3" },
    { token: "string.key.json", foreground: "2555A3" },
    { token: "str", foreground: "137147" },
    { token: "string.value.json", foreground: "137147" },
    { token: "bool", foreground: "7A34B7" },
    { token: "keyword.json", foreground: "7A34B7" },
    { token: "num", foreground: "B24A11" },
    { token: "number.json", foreground: "B24A11" },
  ],
  colors: {
    "editorLineNumber.foreground": "#8991A1",
    "editor.background": "#ffffff",
    "scrollbarSlider.background": "#63667866",
    "scrollbarSlider.hoverBackground": "#63667899",
    "scrollbarSlider.activeBackground": "#636678c2",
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
  const variables = useContext(VariablesContext);
  const current = useRef(variables);
  current.current = variables;
  useEffect(() => {
    const e = (ref.current = monaco.editor.create(el.current!, {
      value,
      language: change ? "json" : "payload",
      ariaLabel: change ? "JSON request body" : "Response body",
      tabSize: 2,
      detectIndentation: false,
      insertSpaces: true,
      autoClosingBrackets: "always",
      autoClosingQuotes: "always",
      autoIndent: "full",
      theme: light ? "paper" : "ink",
      automaticLayout: true,
      readOnly: !change,
      minimap: { enabled: false },
      fontSize: 13,
      lineHeight: 22,
      lineNumbersMinChars: 3,
      scrollBeyondLastLine: false,
      scrollbar: {
        verticalScrollbarSize: 14,
        horizontalScrollbarSize: 14,
        useShadows: false,
      },
      overviewRulerBorder: false,
      padding: { top: 10 },
      find: { seedSearchStringFromSelection: "always" },
      folding: true,
      foldingStrategy: change ? "auto" : "indentation",
      showFoldingControls: "always",
      foldingHighlight: true,
      lineDecorationsWidth: 12,
      contextmenu: false,
    }));
    const provider = change
      ? monaco.languages.registerCompletionItemProvider("json", {
          triggerCharacters: ["{"],
          provideCompletionItems(model, pos) {
            if (model !== e.getModel()) return;
            const match = completion(
              model.getLineContent(pos.lineNumber),
              pos.column - 1,
            );
            if (!match) return;
            return {
              suggestions: [...current.current].map(([name, v]) => ({
                label: name,
                detail: v.source,
                insertText: name + "}}",
                kind: monaco.languages.CompletionItemKind.Variable,
                range: new monaco.Range(
                  pos.lineNumber,
                  match.start + 1,
                  pos.lineNumber,
                  match.end + 1,
                ),
              })),
            };
          },
        })
      : undefined;
    if (change) {
      e.onDidChangeModelContent(({ changes }) => {
        // Monaco skips pairs if Enter and the next quote land in one frame.
        // Warm only the preceding line, using the optional Monaco 0.52 hook.
        const first = changes[0];
        if (changes.length === 1 && first.text.includes("\n")) {
          const line = first.range.startLineNumber;
          const model = e.getModel() as
            | (monaco.editor.ITextModel & {
                tokenization?: {
                  isCheapToTokenize?: (line: number) => boolean;
                  forceTokenization?: (line: number) => void;
                };
              })
            | null;
          const tokens = model?.tokenization;
          if (tokens?.isCheapToTokenize?.(line))
            tokens.forceTokenization?.(line);
        }
        cb.current?.(e.getValue());
      });
    }
    function find() {
      e.focus();
      e.trigger("keyboard", "actions.find", null);
    }
    if (!change) window.addEventListener("find-response", find);
    return () => {
      window.removeEventListener("find-response", find);
      provider?.dispose();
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
  return (
    <div
      ref={el}
      className={
        (change ? "body-editor " : "") + "h-full min-h-0 overflow-hidden"
      }
    />
  );
}
