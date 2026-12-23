import type { AppStateStatus } from "react-native";

import { isAppActive } from "@/utils/app-state";

import type {
  LocationPermission,
  LocationUpdate,
  LocationWatcher,
  RealLocationSource,
} from "./real-location-source";
import { getRetainedPosition, type LocationState } from "./real-location-state";

export class RealLocationController {
  private readonly enabled: boolean;
  private locationState: LocationState = { status: "checking" };
  private listener?: (state: LocationState) => void;
  private operation = 0;
  private permissionRequest?: number;
  private watcher?: LocationWatcher;
  private foreground: boolean;

  /** Keep permission checks and the location watcher tied to foreground use. */
  constructor(
    private readonly source: RealLocationSource,
    {
      enabled,
      initialAppState = "active",
    }: {
      readonly enabled: boolean;
      readonly initialAppState?: AppStateStatus | null;
    },
  ) {
    this.enabled = enabled;
    this.foreground =
      initialAppState === null ||
      initialAppState === "unknown" ||
      isAppActive(initialAppState);
  }

  /** Expose the latest observed state before a consumer subscribes. */
  get state(): LocationState {
    return this.locationState;
  }

  /** Start foreground observation for the consumer and return its teardown. */
  subscribe(listener: (state: LocationState) => void): () => void {
    this.listener = listener;
    listener(this.locationState);
    this.retry();
    /** Ignore a teardown from a consumer that has already been replaced. */
    const unsubscribe = (): void => {
      if (this.listener !== listener) return;
      this.listener = undefined;
      this.permissionRequest = undefined;
      this.cancelWatching();
    };
    return unsubscribe;
  }

  /** Resume observation after startup, a foreground transition, or an explicit retry. */
  retry = (): void => {
    if (!this.canBeginPermissionOperation()) return;
    const operation = this.cancelWatching();
    void this.checkPermission(operation, "check");
  };

  /** Let the current user action prompt for foreground location permission. */
  requestAccess = (): void => {
    if (!this.canBeginPermissionOperation()) return;
    const operation = this.cancelWatching();
    this.permissionRequest = operation;
    this.publish({ status: "requesting" });
    void this.checkPermission(operation, "request");
  };

  /** Keep duplicate prompts and background permission operations from starting. */
  private canBeginPermissionOperation(): boolean {
    return (
      this.enabled &&
      this.foreground &&
      this.listener !== undefined &&
      this.permissionRequest === undefined
    );
  }

  /** Give users a recovery path after the platform stops offering a permission prompt. */
  openSettings = (): void => {
    const operation = this.operation;
    /** Attribute a Settings launch failure only to its initiating foreground operation. */
    const reportSettingsFailure = (): void => this.reportFailure(operation);
    void this.source.openSettings().catch(reportSettingsFailure);
  };

  /** Suspend observation in the background without invalidating the consumer. */
  onAppStateChange(next: AppStateStatus): void {
    this.foreground = isAppActive(next);
    if (!this.foreground) {
      this.cancelWatching();
    } else if (this.permissionRequest === undefined) {
      this.retry();
    }
  }

  /** Start watching only when this permission operation still owns the foreground session. */
  private async checkPermission(
    operation: number,
    permissionAction: "check" | "request",
  ): Promise<void> {
    try {
      const permission = await (permissionAction === "request"
        ? this.source.requestPermission()
        : this.source.getPermission());
      if (!this.isCurrentOperation(operation)) return;
      if (!permission.granted) {
        this.publish(this.deniedState(permission, permissionAction));
        return;
      }
      await this.startWatching(operation);
    } catch {
      this.reportFailure(operation);
    } finally {
      if (this.permissionRequest === operation) {
        this.permissionRequest = undefined;
        if (this.foreground && !this.isCurrentOperation(operation))
          this.retry();
      }
    }
  }

  /** Keep the initial permission prompt distinct from a denial after requesting access. */
  private deniedState(
    permission: LocationPermission,
    permissionAction: "check" | "request",
  ): LocationState {
    return permissionAction === "check" && permission.undetermined
      ? { status: "permissionRequired" }
      : { status: "denied", canAskAgain: permission.canAskAgain };
  }

  /** Publish readiness before accepting positions from the current watcher. */
  private async startWatching(operation: number): Promise<void> {
    const servicesEnabled = await this.source.hasServicesEnabled();
    if (!this.isCurrentOperation(operation)) return;
    if (!servicesEnabled) {
      this.publish({ status: "servicesDisabled" });
      return;
    }
    const position = getRetainedPosition(this.locationState);
    this.publish(
      position === undefined
        ? { status: "locating" }
        : { status: "locating", position },
    );
    /** Ignore fixes from superseded watchers and preserve whether Android marked the fix as mocked. */
    const acceptLocation = (location: LocationUpdate): void => {
      if (this.isCurrentOperation(operation)) {
        this.publish({
          position: location.position,
          status: location.mocked ? "mocked" : "connected",
        });
      }
    };
    /** Route an active watcher failure to the location status shown to the user. */
    const reportWatchFailure = (): void => this.reportFailure(operation);
    const watcher = await this.source.watch(acceptLocation, reportWatchFailure);
    this.installWatcher(operation, watcher);
  }

  /** Dispose of watchers whose startup completed after the owning operation ended. */
  private installWatcher(operation: number, watcher: LocationWatcher): void {
    if (!this.isCurrentOperation(operation)) {
      watcher.remove();
      return;
    }
    this.removeWatcher();
    this.watcher = watcher;
  }

  /** Invalidate pending results before removing the active watcher. */
  private cancelWatching(): number {
    ++this.operation;
    this.removeWatcher();
    return this.operation;
  }

  /** Release the platform subscription while retaining the last location state. */
  private removeWatcher(): void {
    this.watcher?.remove();
    this.watcher = undefined;
  }

  /** Prevent stale asynchronous results from reaching the current consumer. */
  private isCurrentOperation(operation: number): boolean {
    return (
      this.foreground &&
      this.listener !== undefined &&
      this.operation === operation
    );
  }

  /** Report platform failures only while they belong to the current session. */
  private reportFailure(operation: number): void {
    if (this.isCurrentOperation(operation)) this.publish({ status: "error" });
  }

  /** Keep the observer and the controller snapshot consistent. */
  private publish(state: LocationState): void {
    this.locationState = state;
    this.listener?.(state);
  }
}
