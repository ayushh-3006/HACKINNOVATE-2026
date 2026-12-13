import { Router } from "express";
import healthRouter from "./health.routes.js";
import organizationRouter from "./organization.routes.js";
import serviceRouter from "./service.routes.js";
import counterRouter from "./counter.routes.js";
import tokenRouter from "./token.routes.js";
import queueRouter from "./queue.routes.js";
import dashboardRouter from "./dashboard.routes.js";
import staffRouter from "./staff.routes.js";

const apiRouter = Router();

apiRouter.use(healthRouter);
apiRouter.use("/organizations", organizationRouter);
apiRouter.use("/services", serviceRouter);
apiRouter.use("/counters", counterRouter);
apiRouter.use("/tokens", tokenRouter);
apiRouter.use("/queue", queueRouter);
apiRouter.use("/dashboard", dashboardRouter);
apiRouter.use("/staff", staffRouter);

export default apiRouter;
