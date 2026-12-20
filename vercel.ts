// Leave frequent cron jobs off on plans that do not support them.
export const config = {
  crons: process.env.BIA_WEB_PUSH === "1" ? [{ path: "/api/cron/practice", schedule: "* * * * *" }] : [],
  functions: {
    "src/app/api/queues/daily/route.ts": {
      experimentalTriggers: [{ type: "queue/v2beta", topic: "bia-daily-practice" }],
    },
    "src/app/api/queues/practice/route.ts": {
      experimentalTriggers: [{ type: "queue/v2beta", topic: "bia-preview-practice" }],
    },
  },
};
