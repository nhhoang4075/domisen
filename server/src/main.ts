// Điểm vào của server: đọc cấu hình, nối PostgreSQL và broker, lắp các phần lại với nhau.
// Chạy: cd server && bun run start (xem server/README.md).

import { MqttBroker } from "./adapters/mqtt.ts";
import { WebPushSender } from "./adapters/webpush.ts";
import { PostgresStore } from "./adapters/postgres.ts";
import { ConfigError, loadConfig } from "./config.ts";
import { Access } from "./core/access.ts";
import { consoleLogger as log, systemClock, systemTimers } from "./core/ports.ts";
import { createHttpServer, fixedRuleRoutes, modeRoutes, pushRoutes, userRuleRoutes } from "./http.ts";
import { pwaRoutes } from "./pwa.ts";
import { BoardWatch } from "./services/boardWatch.ts";
import { Domisen } from "./services/domisen.ts";
import { FixedRules } from "./services/fixedRules.ts";
import { HomeModes } from "./services/modes.ts";
import { PushNotifier } from "./services/pushNotifier.ts";
import { UserRules } from "./services/userRules.ts";
// Trang web (thư mục web/): Bun tự gói React, TypeScript và CSS khi phục vụ trang này.
import dashboard from "../../web/index.html";

/** Tắt server lâu hơn bấy nhiêu thì thoát luôn. */
const SHUTDOWN_TIMEOUT_MS = 5000;

/** Đọc chứng chỉ HTTPS (xem web/README.md, mục "Cài lên điện thoại"). Thiếu file thì dừng và nói rõ file nào. */
async function readTls(files: { certFile: string; keyFile: string }): Promise<{ cert: string; key: string }> {
  const read = async (path: string, name: string) => {
    const file = Bun.file(path);
    if (!(await file.exists())) throw new ConfigError(`Không thấy file ${name}: ${path}`);
    return file.text();
  };
  return { cert: await read(files.certFile, "TLS_CERT_FILE"), key: await read(files.keyFile, "TLS_KEY_FILE") };
}

async function main(): Promise<void> {
  const config = loadConfig(process.env);
  const tls = config.tls ? await readTls(config.tls) : undefined;

  const store = await PostgresStore.connect(config.databaseUrl).catch((e: unknown) => {
    throw new ConfigError(`Không nối được PostgreSQL (${String(e)}). Kiểm tra DATABASE_URL và PostgreSQL đã chạy chưa.`);
  });
  const applied = await store.migrate();
  if (applied.length > 0) log.info(`Đã tạo bảng: ${applied.join(", ")}`);

  const broker = MqttBroker.start(
    { url: config.mqttUrl, username: config.mqttUsername, password: config.mqttPassword },
    log,
  );
  const domisen = new Domisen({ broker, store, clock: systemClock, log });
  const modes = new HomeModes({ domisen, store, clock: systemClock, timers: systemTimers, log });
  await modes.load();
  const fixedRules = new FixedRules({
    domisen,
    store,
    log,
    allowed: (rule) => modes.allows(rule),
  });
  await fixedRules.load();
  const userRules = new UserRules({
    domisen,
    store,
    clock: systemClock,
    timers: systemTimers,
    log,
    setMode: (mode) => modes.setMode(mode, "rule"),
  });
  await userRules.load();
  domisen.use(modes);
  domisen.use(fixedRules);
  domisen.use(userRules);
  domisen.start();
  const boardWatch = new BoardWatch({ domisen, clock: systemClock, timers: systemTimers, log });
  boardWatch.start();

  const access = new Access(config.accessPin, systemClock);
  if (!access.required) log.warn("Chưa đặt ACCESS_PIN: ai vào được địa chỉ này cũng điều khiển được nhà (kể cả mở cửa).");
  // Thông báo đẩy: khóa VAPID sai thì ném lỗi ngay lúc khởi động, không âm thầm bỏ qua.
  let push: { notifier: PushNotifier; store: typeof store; publicKey: string } | undefined;
  if (config.vapid) {
    let sender: WebPushSender;
    try {
      sender = new WebPushSender(config.vapid);
    } catch (e) {
      throw new ConfigError(`Khóa VAPID không dùng được: ${e instanceof Error ? e.message : String(e)}`);
    }
    const notifier = new PushNotifier({ domisen, store, sender, log });
    notifier.start();
    push = { notifier, store, publicKey: config.vapid.publicKey };
  } else {
    log.info("Chưa đặt VAPID_*: không gửi được thông báo đẩy về điện thoại.");
  }
  const server = createHttpServer({
    access,
    domisen,
    store,
    broker,
    port: config.port,
    development: process.env.NODE_ENV !== "production",
    tls,
    routes: {
      "/": dashboard,
      ...pwaRoutes(),
      ...fixedRuleRoutes(fixedRules),
      ...modeRoutes(modes, store),
      ...userRuleRoutes(userRules),
      ...pushRoutes(push),
    },
  });
  log.info(`Server chạy ở ${server.url}`);

  let stopping = false;
  const stop = async () => {
    // Bấm Ctrl+C lần hai thì thoát ngay.
    if (stopping) process.exit(1);
    stopping = true;
    log.info("Đang tắt server...");
    // Phòng khi một bước tắt bị treo: server treo mà vẫn nối broker sẽ gửi lệnh trùng với server mới chạy.
    setTimeout(() => {
      log.error("Tắt server quá 5 giây, thoát luôn");
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS).unref();
    userRules.stop();
    boardWatch.stop();
    push?.notifier.stop();
    // true: đóng luôn các WebSocket đang mở (tab dashboard), nếu không stop() chờ mãi.
    await server.stop(true);
    await broker.close();
    await store.close();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main().catch((e: unknown) => {
  if (e instanceof ConfigError) {
    console.error(e.message);
  } else {
    console.error("Server dừng vì lỗi:", e);
  }
  process.exit(1);
});
