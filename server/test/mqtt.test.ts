import { afterAll, beforeAll, expect, test } from "bun:test";
import { Aedes } from "aedes";
import { createServer, type Server } from "node:net";
import { connect } from "mqtt";
import type { AddressInfo } from "node:net";
import { MqttBroker } from "../src/adapters/mqtt.ts";
import { SilentLogger } from "../src/adapters/memory.ts";

let aedes: Aedes;
let tcp: Server;
let url: string;

beforeAll(async () => {
  aedes = await Aedes.createBroker({
    authenticate: (_client, username, password, done) => done(null, username === "domisen" && password?.toString() === "bi-mat"),
  });
  tcp = createServer(aedes.handle);
  await new Promise<void>((resolve) => tcp.listen(0, "127.0.0.1", resolve));
  url = `mqtt://127.0.0.1:${(tcp.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => aedes.close(() => resolve()));
  await new Promise<void>((resolve) => tcp.close(() => resolve()));
});

const waitFor = async (cond: () => boolean, ms = 3000) => {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error("hết thời gian chờ");
    await Bun.sleep(10);
  }
};

test("retained states are flagged, new messages are not; commands reach the board", async () => {
  const board = connect(url, { username: "domisen", password: "bi-mat" });
  await new Promise<void>((resolve) => board.on("connect", () => resolve()));
  await board.publishAsync("domisen/living/fan/state", '{"on":false,"level":100}', { retain: true });
  const boardGot: string[] = [];
  await board.subscribeAsync("domisen/living/fan/cmd");
  board.on("message", (_t, p) => boardGot.push(p.toString()));

  const server = MqttBroker.start({ url, username: "domisen", password: "bi-mat" }, new SilentLogger());
  const got: [string, string, boolean][] = [];
  server.onMessage((t, p, r) => got.push([t, p, r]));
  await waitFor(() => got.length >= 1);
  expect(got[0]).toEqual(["domisen/living/fan/state", '{"on":false,"level":100}', true]);
  expect(server.connected()).toBe(true);

  await board.publishAsync("domisen/living/fan/state", '{"on":true,"level":100}', { retain: true });
  await waitFor(() => got.some(([, p]) => p.includes('"on":true')));
  expect(got.find(([, p]) => p.includes('"on":true'))?.[2]).toBe(false);

  server.publish("domisen/living/fan/cmd", '{"on":true}', { retain: false });
  await waitFor(() => boardGot.length >= 1);
  expect(boardGot).toEqual(['{"on":true}']);

  await server.close();
  await board.endAsync();
});

test("reports a successful connection", async () => {
  const server = MqttBroker.start({ url, username: "domisen", password: "bi-mat" }, new SilentLogger());
  const changes: boolean[] = [];
  server.onConnectionChange((c) => changes.push(c));
  await waitFor(() => changes.includes(true));
  expect(server.connected()).toBe(true);
  await server.close();
});

test("a wrong password does not connect and reports the loss", async () => {
  const log = new SilentLogger();
  const server = MqttBroker.start({ url, username: "domisen", password: "sai" }, log);
  const changes: boolean[] = [];
  server.onConnectionChange((c) => changes.push(c));
  await Bun.sleep(300);
  expect(server.connected()).toBe(false);
  expect(changes).toContain(false);
  expect(changes).not.toContain(true);
  await server.close();
});

test("retained messages are not lost when the handler is registered after connecting", async () => {
  const board = connect(url, { username: "domisen", password: "bi-mat" });
  await new Promise<void>((resolve) => board.on("connect", () => resolve()));
  await board.publishAsync("domisen/bedroom/night-light/state", '{"on":true,"level":20}', { retain: true });

  const server = MqttBroker.start({ url, username: "domisen", password: "bi-mat" }, new SilentLogger());
  await waitFor(() => server.connected());
  await Bun.sleep(100);
  const got: string[] = [];
  server.onMessage((t) => got.push(t));
  await waitFor(() => got.includes("domisen/bedroom/night-light/state"), 1000);

  await server.close();
  await board.endAsync();
});
