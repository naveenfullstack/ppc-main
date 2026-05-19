import { Router } from "express";
import { addBreakpoint, updateBreakpoint, deleteBreakpoint, getBreakpoints } from "./handler";

const router = Router({ mergeParams: true });

// GET /projects/:projectId/breakpoints - Get all breakpoints
router.get("/", getBreakpoints);

// POST /projects/:projectId/breakpoints - Add a breakpoint
router.post("/", addBreakpoint);

// PUT /projects/:projectId/breakpoints/:breakpointId - Update a breakpoint
router.put("/:breakpointId", updateBreakpoint);

// DELETE /projects/:projectId/breakpoints/:breakpointId - Delete a breakpoint
router.delete("/:breakpointId", deleteBreakpoint);

export default router;
