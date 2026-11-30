import type { Request, Response } from "express";
import { findUsableInvite, GONE_BODY } from "../services/invite.service";

/**
 * What an invite link opens, for the join screen. Needs no account: anyone holding the
 * link may join, so showing them the workspace name gives away nothing new.
 */
export async function previewInvite(req: Request, res: Response) {
    try {
        const invite = await findUsableInvite(req.params.token);
        if (!invite) {
            res.status(404).json(GONE_BODY);
            return;
        }

        res.status(200).json({
            workspaceName: invite.workspace.name,
            channelName: null,
            expiresAt: invite.workspace.expiresAt,
        });
    } catch (e) {
        console.error(e);
        res.status(500).json({ message: "Could not read that invite. Please try again." });
    }
}
