import { FIXED_STEP_SECONDS } from "../lib/simulation.ts";
import { SimulationSession } from "../lib/simulation-session.ts";
import type { SimulationUpdate } from "../lib/simulation-session.ts";
import type { SimulationWorkerRequest } from "../lib/simulation-worker-protocol.ts";

const port = self as unknown as {
  onmessage: (event: MessageEvent<SimulationWorkerRequest>) => void;
  postMessage: (update: SimulationUpdate) => void;
};

let session: SimulationSession;
let originOffsetMs = 0;
let timer: ReturnType<typeof setInterval> | undefined;

function nowInPage(): number {
  return performance.now() + originOffsetMs;
}

function publish(timestamp: number) {
  port.postMessage(session.readUpdate(timestamp));
}

function setClockRunning(visible: boolean) {
  clearInterval(timer);
  if (!visible) return;
  timer = setInterval(() => {
    const timestamp = nowInPage();
    session.advance(timestamp);
    publish(timestamp);
  }, 2 * FIXED_STEP_SECONDS * 1000);
}

port.onmessage = ({ data }) => {
  if (data.type === "start") {
    originOffsetMs = performance.timeOrigin - data.pageTimeOrigin;
    session = new SimulationSession(data.vehicle, data.configurationKey, data.settings);
    const timestamp = nowInPage();
    session.dispatch({ type: "visibility", visible: data.visible }, timestamp);
    setClockRunning(data.visible);
    publish(timestamp);
    return;
  }
  const timestamp = nowInPage();
  session.dispatch(data.command, timestamp);
  if (data.command.type === "visibility") setClockRunning(data.command.visible);
  if (data.command.type !== "pedal") publish(timestamp);
};
