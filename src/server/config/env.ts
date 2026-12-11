import "server-only";

export const serverEnv = {
  nodeEnv: process.env.NODE_ENV ?? "development",
};

export function getRequiredEnv(name: string): string {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}
