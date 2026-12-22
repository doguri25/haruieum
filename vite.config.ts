import { defineConfig } from "vite";
// @ts-expect-error type error without @types/node package
import process from "node:process";
import { readdirSync, readFileSync } from "node:fs";
const host = process.env.TAURI_DEV_HOST;
const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

// 3.13.0: lucide 아이콘 1,600여 개를 모두 담던 것을, 소스에 따옴표로 적힌 이름만 담게 함 → import { icons } from "virtual:used-icons"
// 소스의 낱말과 겹치는 이름은 모두 담으므로 빠지지 않음 (이름을 이어 붙여 만들지 말 것). 검사: tests/check.cjs 의 icons
function usedIcons() {
  const id = "virtual:used-icons", dir = new URL("./src/", import.meta.url);
  return {
    name: "used-icons",
    resolveId: (x: string) => (x === id ? "\0" + id : undefined),
    async load(x: string) {
      if (x !== "\0" + id) return;
      const { icons } = await import("lucide");
      const text = [readFileSync(new URL("./index.html", import.meta.url), "utf8"), ...readdirSync(dir).filter((f) => /\.(ts|js)$/.test(f)).map((f) => readFileSync(new URL(f, dir), "utf8"))].join("\n");
      const words = new Set([...text.matchAll(/["'`]([a-z][a-z0-9-]*)["'`]/g)].map((m) => m[1].replace(/(^|-)([a-z0-9])/g, (_, _d, c) => c.toUpperCase())));
      const names = Object.keys(icons).filter((n) => words.has(n) || n === "SquarePlay");
      return `import { ${names.join(", ")} } from "lucide";\nexport const icons = { ${names.join(", ")} };`;
    },
  };
}

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [usedIcons()],
  // 앱 버전을 코드에서 __APP_VERSION__ 으로 쓸 수 있게 함 (package.json 기준)
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
}));
