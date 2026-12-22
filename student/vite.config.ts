// 학생 화면만 따로 빌드 → dist-student (깃허브 Pages 에 올림):  npm run build:student
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
export default defineConfig({ root: fileURLToPath(new URL(".", import.meta.url)), base: "./", build: { outDir: "../dist-student", emptyOutDir: true } });
