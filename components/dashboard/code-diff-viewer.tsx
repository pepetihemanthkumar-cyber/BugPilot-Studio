"use client";

interface CodeDiffViewerProps {
  filePath: string;
  beforeCode: string | null;
  afterCode: string;
}

interface DiffLine {
  type: "remove" | "add";
  lineNumber: number;
  content: string;
}

function buildDiffLines(
  beforeCode: string | null,
  afterCode: string,
): DiffLine[] {
  const lines: DiffLine[] = [];

  if (beforeCode && beforeCode.trim().length > 0) {
    const removedLines = beforeCode.split("\n");
    removedLines.forEach((content, idx) => {
      lines.push({ type: "remove", lineNumber: idx + 1, content });
    });
  }

  const addedLines = afterCode.split("\n");
  addedLines.forEach((content, idx) => {
    lines.push({ type: "add", lineNumber: idx + 1, content });
  });

  return lines;
}

export function CodeDiffViewer({
  filePath,
  beforeCode,
  afterCode,
}: CodeDiffViewerProps) {
  const diffLines = buildDiffLines(beforeCode, afterCode);

  return (
    <div className="border border-[var(--border-subtle)] bg-[#080808]">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5">
        <span className="truncate font-mono text-[11px] text-white/80">
          {filePath}
        </span>
        <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/45">
          Unified Diff
        </span>
      </div>

      <div className="overflow-x-auto font-mono text-xs leading-relaxed">
        {diffLines.map((line, idx) => (
          <div
            key={`${line.type}-${line.lineNumber}-${idx}`}
            className={`flex items-start px-3 py-0.5 ${
              line.type === "add"
                ? "border-l-2 border-l-white bg-white/[0.04] text-white"
                : "border-l border-l-white/15 bg-white/[0.01] text-white/45"
            }`}
          >
            <span className="w-8 shrink-0 select-none text-right text-[10px] text-white/30">
              {line.lineNumber}
            </span>
            <span className="w-6 shrink-0 select-none text-center">
              {line.type === "add" ? "+" : "-"}
            </span>
            <pre className="whitespace-pre">{line.content || " "}</pre>
          </div>
        ))}
      </div>
    </div>
  );
}
