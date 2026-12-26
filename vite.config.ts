import { defineConfig, type Plugin } from "vite";

function localDevSyncPlugin(): Plugin {
  const mem: {
    bookings: unknown[];
    tracking: Record<string, unknown>;
    orders: unknown[];
  } = {
    bookings: [],
    tracking: {},
    orders: [],
  };

  return {
    name: "local-dev-sync",
    configureServer(server) {
      server.middlewares.use("/__local-sync", (req, res) => {
        res.setHeader("Content-Type", "application/json");
        if (req.method === "GET") {
          res.end(JSON.stringify(mem));
          return;
        }
        if (req.method === "POST") {
          let body = "";
          req.on("data", (chunk) => {
            body += chunk;
          });
          req.on("end", () => {
            try {
              const msg = JSON.parse(body || "{}") as Record<string, unknown>;
              if (msg.action === "submit_booking" && msg.booking) {
                const bk = msg.booking as { id?: string };
                mem.bookings = [
                  bk,
                  ...mem.bookings.filter((x) => (x as { id?: string }).id !== bk.id),
                ];
              }
              if (msg.action === "sync_bookings" && Array.isArray(msg.bookings)) {
                mem.bookings = msg.bookings;
              }
              if (msg.action === "sync_tracking" && msg.tracking) {
                const tr = msg.tracking as { kode?: string };
                if (tr.kode) mem.tracking[tr.kode] = tr;
              }
              if (msg.action === "sync_orders" && Array.isArray(msg.orders)) {
                mem.orders = msg.orders;
              }
              res.end(JSON.stringify({ ok: true }));
            } catch {
              res.statusCode = 400;
              res.end(JSON.stringify({ ok: false }));
            }
          });
          return;
        }
        res.statusCode = 405;
        res.end(JSON.stringify({ ok: false }));
      });
    },
  };
}

export default defineConfig({
  plugins: [localDevSyncPlugin()],
  server: {
    allowedHosts: true,
  },
  preview: {
    allowedHosts: true,
  },
});
