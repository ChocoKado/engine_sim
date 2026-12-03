import type { Vehicle } from "../data/vehicles.ts";
import type { SimulationCommand, SimulationSettings } from "./simulation-session.ts";

export type SimulationWorkerRequest = {
  type: "start";
  vehicle: Vehicle;
  configurationKey: string;
  settings: SimulationSettings;
  pageTimeOrigin: number;
  visible: boolean;
} | {
  type: "command";
  command: SimulationCommand;
};
