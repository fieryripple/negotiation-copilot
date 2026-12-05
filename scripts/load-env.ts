import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * tsx 脚本不会自动读 .env（Next 会，Prisma CLI 会），所以自己读一遍
 * 只解析 KEY=VALUE，去掉引号，不覆盖已存在的环境变量。
 */
export function loadEnv(file = ".env") {
  const path = resolve(process.cwd(), file);
  if (!existsSync(path)) return;

  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match) continue;

    const key = match[1];
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}
