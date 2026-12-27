import { handleBodyVariable, paintBodyVariables } from "./bodyVariables";
import type { EditorOptions } from "./EditorSettings";
import "monaco-editor/esm/vs/editor/contrib/suggest/browser/suggestController";
import { VariablesContext } from "./VariableInput";
import { variableTarget } from "../variables";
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
    "editor.lineHighlightBackground": "#f6f7fa",
  },
});
export default function Editor({
  value,
  change,
  options,
  preview = false,
}: {
  value: string;
  change?: (v: string) => void;
  options: EditorOptions;
  preview?: boolean;
}) {
  const { light, wrap, fontSize, tabSize, useTabs, lineNumbers } = options;
  const el = useRef<HTMLDivElement>(null),
    ref = useRef<monaco.editor.IStandaloneCodeEditor | null>(null),
    cb = useRef(change);
  cb.current = change;
  const variables = useContext(VariablesContext);
  const layer = useRef<monaco.editor.IEditorDecorationsCollection | null>(null);
  const current = useRef(variables);
  current.current = variables;
  useEffect(() => {
    const e = (ref.current = monaco.editor.create(el.current!, {
      value,
      language: change ? "json" : "payload",
      ariaLabel: preview
        ? "Editor preview"
        : change
          ? "JSON request body"
          : "Response body",
      tabSize,
      detectIndentation: false,
      insertSpaces: !useTabs,
      autoClosingBrackets: "always",
      autoClosingQuotes: "always",
      autoIndent: "full",
      theme: light ? "paper" : "ink",
      automaticLayout: true,
      readOnly: !change,
      minimap: { enabled: false },
      fontSize,
      lineHeight: fontSize + 9,
      lineNumbersMinChars: 3,
      scrollBeyondLastLine: false,
      scrollbar: {
        verticalScrollbarSize: 14,
        horizontalScrollbarSize: 14,
        useShadows: false,
      },
      overviewRulerBorder: false,
      hideCursorInOverviewRuler: !!preview,
      padding: { top: 10 },
      find: { seedSearchStringFromSelection: "always" },
      folding: true,
      foldingStrategy: change ? "auto" : "indentation",
      showFoldingControls: "always",
      foldingHighlight: true,
      lineDecorationsWidth: 12,
      contextmenu: false,
    }));
    // Distinguish Ctrl+Space from automatic JSON suggestions, which Monaco
    // also reports as CompletionTriggerKind.Invoke.
    const host = el.current!;
    let explicit = false;
    function trackTrigger(event: KeyboardEvent) {
      handleBodyVariable(e, event);
      explicit = (event.ctrlKey || event.metaKey) && event.code === "Space";
    }
    if (change) host.addEventListener("keydown", trackTrigger, true);
    const provider = change
      ? monaco.languages.registerCompletionItemProvider("json", {
          triggerCharacters: ["{"],
          provideCompletionItems(model, pos) {
            if (model !== e.getModel()) return;
            const cursor = pos.column - 1;
            const match = variableTarget(
              model.getLineContent(pos.lineNumber),
              cursor,
              explicit ? { start: cursor, end: cursor } : undefined,
            );
            explicit = false;
            if (!match) return;
            return {
              suggestions: [...current.current].map(([name, v]) => ({
                label: name,
                detail: v.source,
                insertText: "{{" + name + "}}",
                filterText: "{{" + name,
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
      layer.current = e.createDecorationsCollection();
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
    if (!change && !preview) window.addEventListener("find-response", find);
    return () => {
      window.removeEventListener("find-response", find);
      host.removeEventListener("keydown", trackTrigger, true);
      provider?.dispose();
      e.dispose();
    };
  }, []);
  useEffect(() => {
    const e = ref.current!;
    if (e.getValue() !== value) e.setValue(value);
  }, [value]);
  useEffect(() => {
    const model = ref.current?.getModel();
    if (layer.current && model)
      paintBodyVariables(layer.current, value, variables, model);
  }, [value, variables]);
  useEffect(() => {
    monaco.editor.setTheme(light ? "paper" : "ink");
  }, [light]);
  useEffect(() => {
    ref.current?.updateOptions({
      wordWrap: wrap ? "on" : "off",
      fontSize,
      lineHeight: fontSize + 9,
      lineNumbers: lineNumbers ? "on" : "off",
    });
  }, [wrap, fontSize, lineNumbers]);
  useEffect(() => {
    ref.current
      ?.getModel()
      ?.updateOptions({ tabSize, indentSize: tabSize, insertSpaces: !useTabs });
  }, [tabSize, useTabs]);
  return (
    <div
      ref={el}
      style={
        { "--guide-opacity": options.guideOpacity / 100 } as React.CSSProperties
      }
      className={
        (change ? "body-editor " : "") + "h-full min-h-0 overflow-hidden"
      }
    />
  );
}
