"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AudioStatus } from "../hooks/useEngineAudio";
import { aerospaceEngines } from "../data/aerospace";
import type { AerospaceCategory, AerospaceEngine, AerospaceKind } from "../data/aerospace";
import { advanceAerospace, INITIAL_AEROSPACE_INPUT, INITIAL_AEROSPACE_STATE } from "../lib/aerospace";
import type { AerospaceInput, AerospaceState } from "../lib/aerospace";
import { offlineAssetUrl } from "../lib/offline-assets";
import styles from "./AerospaceConsole.module.css";

interface BenchAudio {
  context: AudioContext;
  gain: GainNode;
  ready: Promise<AudioWorkletNode>;
  node?: AudioWorkletNode;
}

function fadeAudio({ gain, context }: BenchAudio, value: number) {
  gain.gain.cancelScheduledValues(context.currentTime);
  gain.gain.setTargetAtTime(value, context.currentTime, 0.04);
}

function useBenchAudio(kind: AerospaceKind, propellerBlades?: number) {
  const [status, setStatus] = useState<AudioStatus>("muted");
  const [volume, setVolume] = useState(65);
  const graph = useRef<BenchAudio | null>(null);
  const requested = useRef(false);

  useEffect(() => {
    function pauseWhenHidden() {
      const audio = graph.current;
      if (!document.hidden || !audio || !requested.current) return;
      requested.current = false;
      fadeAudio(audio, 0);
      setStatus("paused");
    }
    document.addEventListener("visibilitychange", pauseWhenHidden);
    return () => {
      document.removeEventListener("visibilitychange", pauseWhenHidden);
      requested.current = false;
      const audio = graph.current;
      graph.current = null;
      if (!audio) return;
      audio.context.onstatechange = null;
      void audio.context.close().catch(() => {});
    };
  }, []);

  const send = useCallback((state: AerospaceState) => {
    const audio = graph.current;
    if (requested.current && audio?.node && audio.context.state === "running") audio.node.port.postMessage(state);
  }, []);

  function changeVolume(value: number) {
    setVolume(value);
    if (requested.current && graph.current?.node) fadeAudio(graph.current, value / 100);
  }

  async function toggle() {
    const previous = graph.current;
    if (requested.current) {
      requested.current = false;
      if (previous) fadeAudio(previous, 0);
      setStatus("muted");
      return;
    }
    requested.current = true;
    setStatus("starting");
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      if (!previous) {
        const AudioContextClass = window.AudioContext
          ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioContextClass) throw new Error("AudioContext unavailable");
        const context = new AudioContextClass({ latencyHint: "interactive" });
        if (!context.audioWorklet) {
          void context.close().catch(() => {});
          throw new Error("AudioWorklet unavailable");
        }
        const gain = context.createGain();
        gain.gain.value = 0;
        gain.connect(context.destination);
        const ready = context.audioWorklet.addModule(offlineAssetUrl("/aerospace-sound-processor.js")).then(() => {
          const node = new AudioWorkletNode(context, "aerospace-sound", {
            numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1], processorOptions: { kind, propellerBlades },
          });
          node.connect(gain);
          return node;
        });
        const created = { context, gain, ready } as BenchAudio;
        context.onstatechange = () => {
          if (graph.current !== created || !created.node || !requested.current || (context.state as string) === "running") return;
          requested.current = false;
          fadeAudio(created, 0);
          setStatus("paused");
        };
        graph.current = created;
      }
      const audio = graph.current!;
      const ready = Promise.all([audio.ready, audio.context.resume()]);
      const expired = new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error("Audio startup timed out")), 2500);
      });
      const [node] = await Promise.race([ready, expired]);
      if (audio !== graph.current || !requested.current) return;
      audio.node = node;
      node.onprocessorerror = () => {
        if (graph.current !== audio) return;
        requested.current = false;
        graph.current = null;
        void audio.context.close().catch(() => {});
        setStatus("unavailable");
      };
      fadeAudio(audio, volume / 100);
      setStatus("enabled");
    } catch {
      if (!requested.current) return;
      requested.current = false;
      const failed = graph.current;
      graph.current = null;
      if (failed) void failed.context.close().catch(() => {});
      setStatus("unavailable");
    } finally {
      clearTimeout(timeout);
    }
  }
  return { status, volume, changeVolume, toggle, send };
}

const audioLabel: Record<AudioStatus, string> = {
  muted: "啟用聲音", starting: "啟動聲音中", enabled: "靜音", paused: "恢復聲音", unavailable: "重試聲音",
};

function BenchStage({ engine, state }: { engine: AerospaceEngine; state: AerospaceState }) {
  const propeller = engine.kind === "piston" || engine.kind === "turboprop";
  const rocket = engine.kind === "rocket";
  const blades = propeller ? engine.propellerBlades : 8;

  return <figure className={styles.stage} aria-label={`${engine.name} 推進示意`}>
    <div className={styles.machine} data-kind={engine.kind} aria-hidden="true">
      <span className={styles.exhaust} style={{ opacity: state.outputLevel, transform: `scaleX(${.4 + state.outputLevel * .6})` }} />
      <div className={styles.housing}>
        <div className={styles.core} style={{ opacity: .34 + state.primary * .66 }} />
      </div>
      {!rocket && <div className={styles.rotor} style={{ transform: `rotate(${state.shaftAngle}rad)` }}>
        {Array.from({ length: blades }, (_, index) => <span className={styles.blade} key={index}
          style={{ transform: `rotate(${index * 360 / blades}deg)` }} />)}
      </div>}
      <span className={styles.mount} />
    </div>
    <figcaption>台架示意</figcaption>
  </figure>;
}

function Bench({ engine, visible }: { engine: AerospaceEngine; visible: boolean }) {
  const [controls, setControls] = useState(INITIAL_AEROSPACE_INPUT);
  const input = useRef(controls);
  const liveState = useRef(INITIAL_AEROSPACE_STATE);
  const [state, setState] = useState(INITIAL_AEROSPACE_STATE);
  const propeller = engine.kind === "piston" || engine.kind === "turboprop";
  const { status, volume, changeVolume, toggle, send } = useBenchAudio(engine.kind, propeller ? engine.propellerBlades : undefined);

  function change(next: Partial<AerospaceInput>) {
    input.current = { ...input.current, ...next };
    setControls(input.current);
  }

  useEffect(() => {
    let frame = 0;
    let previous: number | undefined;
    let carry = 0;
    let published = 0;
    function tick(now: number) {
      if (previous !== undefined) {
        const next = advanceAerospace(liveState.current, input.current, engine, (now - previous) / 1000, carry);
        carry = next.remainderSeconds;
        liveState.current = next.state;
        if (now - published >= 32) {
          published = now;
          send(next.state);
          setState(next.state);
        }
      }
      previous = now;
      frame = requestAnimationFrame(tick);
    }
    function visibilityChanged() {
      cancelAnimationFrame(frame);
      previous = undefined;
      carry = 0;
      if (!document.hidden) frame = requestAnimationFrame(tick);
    }
    visibilityChanged();
    document.addEventListener("visibilitychange", visibilityChanged);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", visibilityChanged);
    };
  }, [engine, send]);

  const rocket = engine.kind === "rocket";
  const outputLabel = propeller ? "軸功率" : "靜態推力";
  const outputUnit = propeller ? "kW" : "kN";
  const value = propeller ? state.powerKw : state.thrustKn;

  return <div className={styles.bench} hidden={!visible}>
    <section className={styles.display} aria-label="推進儀表">
      <BenchStage engine={engine} state={state} />
      <div className={styles.instruments}>
        <div className={styles.output}>
          <span>{outputLabel}</span>
          <strong><output aria-label={outputLabel}>{value.toFixed(1)}</output> <small>{outputUnit}</small></strong>
        </div>
        {propeller ? (
          <div className={styles.spools}>
            <div className={styles.metric}><span>螺旋槳轉速</span><output aria-label="螺旋槳轉速">{Math.round(state.shaftRpm)} RPM</output></div>
            {engine.kind === "turboprop" && <div className={styles.metric}><span>氣體產生器</span><output aria-label="氣體產生器">{Math.round(state.secondary * 100)}%</output></div>}
          </div>
        ) : rocket ? (
          <div className={styles.metric}><span>推力環境</span><output>{state.vacuum ? "真空 · 外部靜音" : "海平面"}</output></div>
        ) : (
          <div className={styles.spools}>
            <div className={styles.metric}><span>低壓軸 N1</span><output aria-label="N1">{(state.primary * 100).toFixed(0)}%</output></div>
            <div className={styles.metric}><span>高壓軸 N2</span><output aria-label="N2">{(state.secondary * 100).toFixed(0)}%</output></div>
          </div>
        )}
        <progress aria-label={`${outputLabel}比例`} className={styles.progress} max={1} value={state.outputLevel} />
      </div>
    </section>

    <section className={styles.controls} aria-label="推進控制">
      <div className={styles.actions}>
        <button type="button" className={`engine-toggle${controls.enabled ? " engine-running" : ""}`} onClick={() => change({ enabled: !controls.enabled })}>
          {controls.enabled ? "停止" : "啟動"}
        </button>
        <button type="button" className="audio-toggle" disabled={status === "starting"} onClick={() => void toggle()}>{audioLabel[status]}</button>
      </div>
      <label className={styles.command}>
        <span>{rocket ? "推力指令" : "油門指令"}</span><span>{Math.round(controls.command * 100)}%</span>
        <input type="range" min={0} max={100} className="volume-slider" aria-label={rocket ? "推力指令" : "油門指令"}
          value={Math.round(controls.command * 100)} onChange={(event) => change({ command: Number(event.currentTarget.value) / 100 })} />
      </label>
      {propeller && <div className={styles.profile} role="group" aria-label="螺旋槳負載">
        <button type="button" className="mode-button" aria-pressed={!controls.heavyPropLoad} onClick={() => change({ heavyPropLoad: false })}>參考負載</button>
        <button type="button" className="mode-button" aria-pressed={controls.heavyPropLoad} onClick={() => change({ heavyPropLoad: true })}>較重負載</button>
      </div>}
      {engine.kind === "rocket" && engine.seaLevelThrustKn !== null && <div className={styles.profile} role="group" aria-label="推力環境">
        <button type="button" className="mode-button" aria-pressed={!controls.vacuum} onClick={() => change({ vacuum: false })}>海平面</button>
        <button type="button" className="mode-button" aria-pressed={controls.vacuum} onClick={() => change({ vacuum: true })}>真空</button>
      </div>}
      <label className={styles.command}>
        <span>音量</span><span>{volume}%</span>
        <input type="range" min={0} max={100} className="volume-slider" aria-label="音量" value={volume} onChange={(event) => changeVolume(Number(event.currentTarget.value))} />
      </label>
    </section>
  </div>;
}

export function AerospaceConsole({ category }: { category: AerospaceCategory }) {
  const available = aerospaceEngines.filter((engine) => (category === "space") === (engine.kind === "rocket"));
  const [selection, setSelection] = useState<string>(available[0].id);
  const [view, setView] = useState<"bench" | "specs">("bench");
  const engine = available.find((option) => option.id === selection) ?? available[0];

  return <div className={styles.console}>
    <header className={styles.header}>
      <select aria-label="選擇引擎" value={engine.id} onChange={(event) => setSelection(event.currentTarget.value)}>
        {available.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
      </select>
      <div className={styles.views} role="group" aria-label="台架畫面">
        <button type="button" className="mode-button" aria-pressed={view === "bench"} onClick={() => setView("bench")}>操作</button>
        <button type="button" className="mode-button" aria-pressed={view === "specs"} onClick={() => setView("specs")}>規格</button>
      </div>
    </header>
    <Bench key={engine.id} engine={engine} visible={view === "bench"} />
    {view === "specs" && <section className={styles.specs} aria-label="引擎規格">
      <div><h2>{engine.name}</h2><p>{engine.detail}</p></div>
      <strong>{engine.reference}</strong>
      <p>定點台架採近似模型，聲音為物理合成示意。</p>
      <a href={engine.source} target="_blank" rel="noopener noreferrer">規格來源 ↗</a>
    </section>}
  </div>;
}
