import "server-only";
import { createClient } from "@sanity/client";

// Server-only client. The write token must never reach the browser.
export const writer = createClient({
  projectId: process.env.SANITY_PROJECT_ID!,
  dataset: process.env.SANITY_DATASET || "production",
  apiVersion: "2024-10-01",
  token: process.env.SANITY_WRITE_TOKEN,
  useCdn: false,
});
export const reader = writer;
