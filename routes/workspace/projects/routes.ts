import { Router } from "express";
import {
  createProject,
  getProject,
  getProjectsByWorkspace,
  updateProject,
  deleteProject,
} from "./projectHandlers";
import breakpointsRoutes from "./breakpoints/routes";
import globalComponentsRoutes from "./globalComponents/routes";
import stagesRoutes from "./stages/routes";
import pagesRoutes from "./pages/routes";
import componentsRoutes from "./components/routes";
import functionsRoutes from "./functions/routes";
import variablesRoutes from "./variables/routes";

const router = Router();

// Main Project routes
router.post("/", createProject);
router.get("/:id", getProject);
router.get("/all/:workspaceId", getProjectsByWorkspace);
router.put("/:id", updateProject);
router.delete("/:id", deleteProject);

// Breakpoints routes
router.use("/:projectId/breakpoints", breakpointsRoutes);

// Global Components routes
router.use("/:projectId/global-components", globalComponentsRoutes);

// Stages routes
router.use("/:projectId/stages", stagesRoutes);

// Pages routes (nested under stages)
router.use("/:projectId/stages/:stageId/pages", pagesRoutes);

// Components routes (nested under pages)
router.use("/:projectId/stages/:stageId/pages/:pageId/components", componentsRoutes);

// Functions routes (nested under pages)
router.use("/:projectId/stages/:stageId/pages/:pageId/functions", functionsRoutes);

// Variables routes (nested under pages)
router.use("/:projectId/stages/:stageId/pages/:pageId/variables", variablesRoutes);

export default router;
