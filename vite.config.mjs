import tailwind from "@tailwindcss/vite";
export default {
  plugins: [tailwind()],
  server: {
    host: "127.0.0.1",
    watch: { ignored: ["**/.stamp-demo/**"] },
    fs: {
      deny: ["**/.env*", "**/.git/**", "**/.stamp-demo/**", "**/*.{crt,pem}"],
    },
  },
};
