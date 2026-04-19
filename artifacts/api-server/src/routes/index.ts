import { Router, type IRouter } from "express";
import healthRouter from "./health";
import usersRouter from "./users";
import coinsRouter from "./coins";
import callsRouter from "./calls";
import earningsRouter from "./earnings";
import messagesRouter from "./messages";

const router: IRouter = Router();

router.use(healthRouter);
router.use(usersRouter);
router.use(coinsRouter);
router.use(callsRouter);
router.use(earningsRouter);
router.use(messagesRouter);

export default router;
