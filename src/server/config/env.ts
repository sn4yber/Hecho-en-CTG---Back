import "server-only";

export const serverEnv = {
  nodeEnv: process.env.NODE_ENV ?? "development",
};
