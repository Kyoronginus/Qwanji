import type { Problem } from "./types";

export interface SessionQueueOptions {
    dueProblems: Problem[];
    newProblems: Problem[];
    maxTotal?: number;
    maxNew?: number;

}

export function buildSessionQueue({
    dueProblems,
    newProblems,
    maxTotal = 15,
    maxNew = 5,
}: SessionQueueOptions): Problem[] {
    const seen = new Set<string>();
    const queue: Problem[] = [];

    // prioritize due 
    for (const p of dueProblems) {
        if (queue.length >= maxTotal) break;
        if (seen.has(p.id)) continue;
        seen.add(p.id);
        queue.push(p);
    }

    // add new problems up to maxNew
    let addedNew = 0;
    for (const p of newProblems) {
        if (queue.length >= maxTotal || addedNew >= maxNew) break;
        if (seen.has(p.id)) continue;
        seen.add(p.id);
        queue.push(p);
        addedNew++;
    }

    return queue;
}