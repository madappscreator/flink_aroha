import { Router, type IRouter } from "express";
import healthRouter from "./health";
import usersRouter from "./users";
import coinsRouter from "./coins";
import callsRouter from "./calls";
import earningsRouter from "./earnings";
import messagesRouter from "./messages";
import storageRouter from "./storage";
import rewardsRouter from "./rewards";
import giftsRouter from "./gifts";
import referralRouter from "./referral";
import randomCallRouter from "./random_call";
import kycRouter from "./kyc";
import adminRouter from "./admin";
import ratingsRouter from "./ratings";
import guestCallRouter from "./guest_call";

const router: IRouter = Router();

router.use(healthRouter);
router.use(usersRouter);
router.use(coinsRouter);
router.use(callsRouter);
router.use(earningsRouter);
router.use(messagesRouter);
router.use(storageRouter);
router.use(rewardsRouter);
router.use(giftsRouter);
router.use(referralRouter);
router.use(randomCallRouter);
router.use(kycRouter);
router.use(adminRouter);
router.use(ratingsRouter);
router.use(guestCallRouter);

export default router;
