import type { Problem } from "../core/types";

interface ProblemViewProps {
    problem: Problem;
    revealed: boolean;
}

export function ProblemView({ problem, revealed }: ProblemViewProps) {
    return (
        <section
            style={{
                background: "var(--color-surface)",
                border: "1px solid var(--color-border)",
                borderRadius: "var(--radius-md)",
                padding: "16px 20px",
                maxWidth: "680px",
                width: "100%",
                textAlign: "center",
                fontSize: "20px",
                lineHeight: 1.7,
            }}
        >
            <span>{problem.sentenceBefore}</span>
            <strong
                style={{
                    margin: "0 4px",
                    padding: "2px 8px",
                    borderRadius: "6px",
                    background: revealed ? "#dcfce7" : "#dbeafe",
                    color: revealed ? "#166534" : "#1d4ed8",
                }}
            >
                {revealed ? problem.sentenceTarget : ` [${problem.reading}]`}
            </strong>
            <span>{problem.sentenceAfter}</span>
        </section>
    )
}