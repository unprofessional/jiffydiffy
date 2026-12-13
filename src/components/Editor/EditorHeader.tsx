export function EditorHeader({
  label,
  lineCount,
  isEmpty,
  inputId,
}: {
  label: string;
  lineCount: number;
  isEmpty: boolean;
  inputId: string;
}) {
  return (
    <div className="editor-header">
      <label className="editor-label" htmlFor={inputId}>
        {label}
      </label>
      <span className="editor-meta">
        {isEmpty ? "Empty" : lineCount === 1 ? "1 line" : `${lineCount} lines`}
      </span>
    </div>
  );
}
