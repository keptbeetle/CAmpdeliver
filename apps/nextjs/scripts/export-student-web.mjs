import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Expo is a workspace build dependency so Vercel also builds UI-only commits.
// A relative API path keeps branch previews and the production alias isolated.
const project = fileURLToPath(new URL("../../expo/", import.meta.url));
const output = fileURLToPath(
  new URL("../public/student-app/", import.meta.url),
);
const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } = process.env;
if (!NEXT_PUBLIC_SUPABASE_URL || !NEXT_PUBLIC_SUPABASE_ANON_KEY) {
  throw new Error("Missing public Supabase configuration for student web");
}
execFileSync(
  process.execPath,
  [
    join(project, "node_modules/expo/bin/cli"),
    "export",
    "--platform",
    "web",
    "--output-dir",
    output,
    "--max-workers",
    "2",
  ],
  {
    cwd: project,
    stdio: "inherit",
    env: {
      ...process.env,
      NODE_ENV: "production",
      EXPO_NO_DOTENV: "1",
      EXPO_PUBLIC_API_URL: "/",
      EXPO_PUBLIC_SUPABASE_URL: NEXT_PUBLIC_SUPABASE_URL,
      EXPO_PUBLIC_SUPABASE_ANON_KEY: NEXT_PUBLIC_SUPABASE_ANON_KEY,
    },
  },
);
const html = readFileSync(join(output, "index.html"), "utf8");
const bundle = html.match(/src="(\/_expo\/static\/js\/web\/[^"]+\.js)"/)?.[1];
if (
  !bundle ||
  !readFileSync(join(output, bundle), "utf8").includes(
    "campdeliver.bao.tour.v1.",
  )
) {
  throw new Error("Student web entry or Bao guide missing from export");
}
