import { NativeModule, requireNativeModule } from "expo";

import type {
  NativeReadiness,
  NativeSnapshot,
  NativeStartResult,
  NativeStopResult,
} from "./native-contracts";
import {
  decodeNotificationVisibility,
  decodeReadiness,
  decodeSnapshot,
  decodeStartResult,
  decodeStopResult,
} from "./decode-native-result";

declare class ArowMockLocationModule extends NativeModule {
  canShowSimulationNotification(): Promise<unknown>;
  checkReadiness(): Promise<unknown>;
  getSnapshot(): Promise<unknown>;
  start(latitude: number, longitude: number): Promise<unknown>;
  stop(): Promise<unknown>;
}

const nativeModule =
  requireNativeModule<ArowMockLocationModule>("ArowMockLocation");
export default {
  /** Require confirmed Android visibility before relying on a notification's Stop action. */
  async canShowSimulationNotification(): Promise<boolean> {
    return decodeNotificationVisibility(
      await nativeModule.canShowSimulationNotification(),
    );
  },
  /** Reject malformed readiness before the app uses it to authorize a simulation. */
  async checkReadiness(): Promise<NativeReadiness> {
    return decodeReadiness(await nativeModule.checkReadiness());
  },
  /** Reconcile only an Android state that conforms to the bridge contract. */
  async getSnapshot(): Promise<NativeSnapshot> {
    return decodeSnapshot(await nativeModule.getSnapshot());
  },
  /** Validate the applied or rejected result from a requested location. */
  async start(latitude: number, longitude: number): Promise<NativeStartResult> {
    return decodeStartResult(await nativeModule.start(latitude, longitude));
  },
  /** Validate cleanup before the app reports that Android released the simulation. */
  async stop(): Promise<NativeStopResult> {
    return decodeStopResult(await nativeModule.stop());
  },
};
