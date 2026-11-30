import { prisma } from "../db";
import { endWorkspace } from "../services/end.service";
import { deleteOrphanGuests } from "../services/guest.service";

/** Workspaces ended per tick. Anything beyond waits for the next tick. */
const BATCH = 50;

export interface SweepResult {
    /** Workspaces this run deleted. A workspace another run got to first is not listed. */
    endedIds: string[];
    orphanGuests: number;
}

/**
 * Ends every workspace past its expiry, through the same endWorkspace() a manual end uses.
 * Safe to run on several processes at once: endWorkspace() locks each row, so only one
 * run deletes and broadcasts a given workspace and the rest skip it.
 */
export async function sweepExpiredWorkspaces(now = new Date()): Promise<SweepResult> {
    const due = await prisma.workspace.findMany({
        where: { expiresAt: { lte: now } },
        orderBy: { expiresAt: "asc" },
        take: BATCH,
        select: { id: true },
    });

    const endedIds: string[] = [];
    for (const { id } of due) {
        try {
            const ended = await endWorkspace(id, "expired");
            if (ended) endedIds.push(id);
        } catch (err) {
            // One bad workspace must not stop the rest. The next tick retries it.
            console.error(`sweep could not end workspace ${id}`, err);
        }
    }

    return { endedIds, orphanGuests: await deleteOrphanGuests() };
}

/** Runs the sweep on a timer. A tick that is still running makes the next one skip. */
export function startWorkspaceSweep(intervalMs: number): () => void {
    let running = false;

    const tick = async () => {
        if (running) return;
        running = true;
        try {
            const { endedIds, orphanGuests } = await sweepExpiredWorkspaces();
            if (endedIds.length > 0) console.log(`Sweep ended ${endedIds.length} expired workspaces`);
            if (orphanGuests > 0) console.log(`Sweep removed ${orphanGuests} orphaned guests`);
        } catch (err) {
            console.error("workspace sweep failed", err);
        } finally {
            running = false;
        }
    };

    const timer = setInterval(() => void tick(), intervalMs);
    // Do not keep the process alive just for the sweep.
    timer.unref();
    return () => clearInterval(timer);
}
