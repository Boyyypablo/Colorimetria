import { spawnSync } from "node:child_process";

function run(cmd, args) {
  const r = spawnSync(cmd, args, {
    stdio: "inherit",
    env: process.env,
    shell: true,
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

run("npx", ["prisma", "generate"]);
run("npx", ["next", "build"]);
