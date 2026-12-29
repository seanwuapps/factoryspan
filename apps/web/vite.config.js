import { defineConfig } from "vite";
export default defineConfig({
  server: {
    host: "127.0.0.1",
    strictPort: true,
    fs: {
      allow: [".", "../../node_modules"],
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem,key}",
        "**/.git/**",
        "**/.cogs/**",
        "**/*.sqlite*",
      ],
    },
    proxy: {
      "/api": "http://127.0.0.1:3490",
      "/hooks": "http://127.0.0.1:3490",
    },
  },
});
