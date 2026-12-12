import tailwind from "@tailwindcss/vite";
import { loadEnv } from "vite";
import { demoPlugin } from "./demo.mjs";
export default ({ mode, command, isPreview }) => ({
  plugins: [
    tailwind(),
    command === "serve" &&
      !isPreview &&
      mode === "development" &&
      loadEnv(mode, process.cwd()).VITE_DEMO !== "false" &&
      demoPlugin(),
  ],
  server: {
    host: "127.0.0.1",
    watch: { ignored: ["**/.stamp-demo/**"] },
    fs: {
      deny: ["**/.env*", "**/.git/**", "**/.stamp-demo/**", "**/*.{crt,pem}"],
    },
  },
});
