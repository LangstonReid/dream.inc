import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { handleNotificationWebhook } from "@workspace/dream-backend";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());
// Svix signs the exact bytes. This route must precede the JSON parser.
app.post(
  "/api/notification-webhook",
  express.raw({ type: "application/json", limit: "250kb" }),
  (req, res) => {
    void handleNotificationWebhook(req, res);
  },
);
app.use(express.json({limit:'250kb'}));
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

export default app;
