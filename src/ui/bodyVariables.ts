import { Range, type editor } from "monaco-editor/esm/vs/editor/editor.api";
import { variableAt, missing, variableSpans, type Values } from "../variables";

export function paintBodyVariables(
  layer: editor.IEditorDecorationsCollection,
  text: string,
  values: Values,
  model: editor.ITextModel,
) {
  const decorations: editor.IModelDeltaDecoration[] = [];
  function decorate(a: number, b: number, inlineClassName: string) {
    decorations.push({
      range: Range.fromPositions(
        model.getPositionAt(a),
        model.getPositionAt(b),
      ),
      options: { inlineClassName, inlineClassNameAffectsLetterSpacing: true },
    });
  }
  for (const { start, label, name, end } of variableSpans(text)) {
    decorate(start, label, "body-delimiter");
    decorate(
      label,
      label + name.length,
      missing(values, name)
        ? "body-variable variable-chip missing"
        : "body-variable variable-chip",
    );
    decorate(label + name.length, end, "body-delimiter");
  }
  layer.set(decorations);
}

export function handleBodyVariable(
  e: editor.IStandaloneCodeEditor,
  event: KeyboardEvent,
) {
  const { key } = event;
  const arrow = key === "ArrowLeft" || key === "ArrowRight";
  if (
    (!arrow && key !== "Backspace" && key !== "Delete") ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey ||
    event.isComposing ||
    !e.hasTextFocus()
  )
    return;
  const model = e.getModel();
  const selections = e.getSelections();
  if (!model || selections?.length !== 1 || !selections[0].isEmpty()) return;
  const { lineNumber, column } = selections[0].getPosition();
  const backward = key === "ArrowLeft" || key === "Backspace";
  const span = variableAt(
    model.getLineContent(lineNumber),
    column - 1,
    backward,
  );
  if (!span) return;
  event.preventDefault();
  event.stopPropagation();
  if (arrow) {
    const pos = { lineNumber, column: 1 + (backward ? span.start : span.end) };
    e.setPosition(pos);
    e.revealPosition(pos);
  } else {
    e.pushUndoStop();
    e.executeEdits("remove-variable", [
      {
        range: new Range(lineNumber, span.start + 1, lineNumber, span.end + 1),
        text: "",
      },
    ]);
    e.pushUndoStop();
  }
}
