import { Router } from "express";
import healthRouter from "./health.routes.js";
import serviceRouter from "./service.routes.js";
import counterRouter from "./counter.routes.js";
import tokenRouter from "./token.routes.js";
import queueRouter from "./queue.routes.js";

const apiRouter = Router();

apiRouter.use(healthRouter);
apiRouter.use("/services", serviceRouter);
apiRouter.use("/counters", counterRouter);
apiRouter.use("/tokens", tokenRouter);
apiRouter.use("/queue", queueRouter);

export default apiRouter;
