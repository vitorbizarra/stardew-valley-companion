/**
 * Proves that an installed app can update itself: serves a release from this
 * computer, opens an older build that looks for it, and presses Update.
 *
 *   node tools/try-update.ts <old exe> <setup.exe> <version> [--notice-only]
 *
 * It installs the app for the current user, so it is meant for the release
 * workflow. `--notice-only` stops before that.
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";

const [oldExe, setup, version, flag] = process.argv.slice(2);
if (!oldExe || !setup || !version) throw new Error("usage: try-update.ts <old exe> <setup.exe> <version> [--notice-only]");
const UPDATE_PORT = 8123; // Also in the config the old build is made with.
const DEBUG_PORT = 9417;
const installed = join(process.env.LOCALAPPDATA!, "Stardew Valley Companion", "stardew-companion.exe");
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function until<T>(what: string, seconds: number, probe: () => Promise<T | undefined | false>): Promise<T> {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(500)) {
    const value = await probe().catch(() => undefined);
    if (value) return value;
  }
  throw new Error(`Timed out: ${what}`);
}

const server = createServer((request, response) => {
  if (request.url === "/latest.json") {
    const release = { url: `http://127.0.0.1:${UPDATE_PORT}/setup.exe`, signature: readFileSync(`${setup}.sig`, "utf8") };
    response.end(JSON.stringify({ version, notes: "Test notes", platforms: { "windows-x86_64": release } }));
  } else {
    response.end(readFileSync(setup));
  }
}).listen(UPDATE_PORT, "127.0.0.1");

const app = spawn(oldExe, [], {
  env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${DEBUG_PORT}` },
  stdio: "inherit",
});
let closed = false;
app.on("exit", () => { closed = true; });

try {
  const page = await until("the app's window", 60, async () => {
    const pages = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)).json() as { url: string; webSocketDebuggerUrl: string }[];
    return pages.find((p) => p.url.startsWith("http://tauri.localhost"));
  });
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve) => { socket.onopen = resolve; });
  let id = 0;
  const evaluate = (expression: string) => new Promise<unknown>((resolve) => {
    const own = ++id;
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data)) as { id: number; result?: { result?: { value?: unknown } } };
      if (message.id === own) resolve(message.result?.result?.value);
    });
    socket.send(JSON.stringify({ id: own, method: "Runtime.evaluate", params: { expression } }));
  });

  await until("the update notice", 30, async () => evaluate(`document.body.innerText.includes("Version ${version} is available")`));
  console.log("The old version offers the update");
  if (flag !== "--notice-only") {
    if (existsSync(installed)) throw new Error("The app is already installed, which would prove nothing");
    await evaluate(`[...document.querySelectorAll("button")].find((b) => b.innerText.trim() === "Update").click()`);
    await until("the old version closing", 60, async () => {
      const error = closed ? "" : await evaluate(`document.querySelector("[role=alert]")?.innerText ?? ""`);
      if (error) console.log(`The app says: ${String(error)}`);
      return closed;
    });
    await until("the new version being installed", 60, async () => existsSync(installed) && statSync(installed).size > 0);
    console.log("The new version is installed");
  }
} finally {
  if (!closed) app.kill();
  server.close();
  server.closeAllConnections();
}
process.exit();
