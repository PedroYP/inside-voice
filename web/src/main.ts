import "./story/style.css";
import { Story } from "./story/story";

/** Keeps the app for use without a connection, and turns on isolation (threads) on hosts that can't send the headers. */
async function keep(): Promise<void> {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  const first = !navigator.serviceWorker.controller;
  await navigator.serviceWorker.register("./sw.js").catch(() => undefined);
  if (crossOriginIsolated || !first || sessionStorage.getItem("isolated")) return;
  await navigator.serviceWorker.ready;
  sessionStorage.setItem("isolated", "1");
  location.reload();
}
void keep();
void new Story(document.getElementById("app")!).home();
