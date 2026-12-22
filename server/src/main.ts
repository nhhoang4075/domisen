import { MqttBroker } from "./adapters/mqtt.ts";
import { WebPushSender } from "./adapters/webpush.ts";
import { PostgresStore } from "./adapters/postgres.ts";
import { ConfigError, loadConfig } from "./config.ts";
import { Access, type PinRecord } from "./core/access.ts";
import { consoleLogger as log, systemClock, systemTimers } from "./core/ports.ts";
import { auditor, createHttpServer, PIN_SETTING, fixedRuleRoutes, modeRoutes, pushRoutes, userRuleRoutes } from "./http.ts";
import { pageRoutes, pwaRoutes } from "./pwa.ts";
import { BoardWatch } from "./services/boardWatch.ts";
import { Domisen } from "./services/domisen.ts";
import { FixedRules } from "./services/fixedRules.ts";
import { HomeModes } from "./services/modes.ts";
import { PushNotifier } from "./services/pushNotifier.ts";
import { Sessions } from "./services/sessions.ts";
import { loginPayload, pinChangedPayload } from "./core/push.ts";
import { UserRules } from "./services/userRules.ts";
import dashboard from "../../web/index.html";

const SHUTDOWN_TIMEOUT_MS = 5000;

async function readTls(files: { certFile: string; keyFile: string }): Promise<{ cert: string; key: string }> {
  const read = async (path: string, name: string) => {
    const file = Bun.file(path);
    if (!(await file.exists())) throw new ConfigError(`File ${name} not found: ${path}`);
    return file.text();
  };
  return { cert: await read(files.certFile, "TLS_CERT_FILE"), key: await read(files.keyFile, "TLS_KEY_FILE") };
}

async function main(): Promise<void> {
  const config = loadConfig(process.env);
  const tls = config.tls ? await readTls(config.tls) : undefined;

  const store = await PostgresStore.connect(config.databaseUrl).catch((e: unknown) => {
    throw new ConfigError(`Cannot connect to PostgreSQL (${String(e)}). Check DATABASE_URL and that PostgreSQL is running.`);
  });
  const applied = await store.migrate();
  if (applied.length > 0) log.info(`Applied migrations: ${applied.join(", ")}`);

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

  const sessions = new Sessions({ store, clock: systemClock, log });
  await sessions.load();
  const access = new Access(config.accessPin, systemClock);
  const savedPin = await store.getSetting<PinRecord>(PIN_SETTING);
  if (savedPin && !access.restore(savedPin)) log.info("ACCESS_PIN changed since the PIN was set in the app: using ACCESS_PIN.");
  if (!access.required) log.warn("ACCESS_PIN is not set: anyone who can reach this address controls the house, including the door.");
  let push: { notifier: PushNotifier; store: typeof store; publicKey: string } | undefined;
  if (config.vapid) {
    let sender: WebPushSender;
    try {
      sender = new WebPushSender(config.vapid);
    } catch (e) {
      throw new ConfigError(`Invalid VAPID keys: ${e instanceof Error ? e.message : String(e)}`);
    }
    const notifier = new PushNotifier({ domisen, store, sender, log });
    notifier.start();
    push = { notifier, store, publicKey: config.vapid.publicKey };
  } else {
    log.info("VAPID_* is not set: push notifications are off.");
  }
  const audit = auditor(domisen);
  const server = createHttpServer({
    access,
    sessions,
    onPinChanged: async (actor, recipients) => {
      await push?.notifier
        .broadcast(pinChangedPayload(actor.name, actor.ip, new Date()), recipients)
        .catch((e) => log.error("Could not send push notification", e));
    },
    onNewDevice: (session) => {
      push?.notifier
        .broadcast(loginPayload(session.name, session.ip, new Date()))
        .catch((e) => log.error("Could not send push notification", e));
    },
    domisen,
    store,
    broker,
    port: config.port,
    trustProxy: config.trustProxy,
    development: process.env.NODE_ENV !== "production",
    tls,
    routes: {
      ...pageRoutes(dashboard),
      ...pwaRoutes(),
      ...fixedRuleRoutes(fixedRules, audit),
      ...modeRoutes(modes, store, audit),
      ...userRuleRoutes(userRules, audit),
      ...pushRoutes(push),
    },
  });
  log.info(`Server running at ${server.url}`);

  let stopping = false;
  const stop = async () => {
    if (stopping) process.exit(1);
    stopping = true;
    log.info("Shutting down...");
    setTimeout(() => {
      log.error("Shutdown took over 5 seconds, exiting");
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS).unref();
    userRules.stop();
    boardWatch.stop();
    push?.notifier.stop();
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
    console.error("Server stopped on error:", e);
  }
  process.exit(1);
});
