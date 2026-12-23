const { withAndroidManifest } = require("expo/config-plugins");

/** @typedef {import("expo/config-plugins").AndroidConfig.Manifest.AndroidManifest} AndroidManifest */
/** @typedef {import("expo/config-plugins").ExportedConfigWithProps<AndroidManifest>} ManifestModConfig */

const MOCK_LOCATION_PERMISSION = "android.permission.ACCESS_MOCK_LOCATION";
const SERVICE_NAME = "expo.modules.arowmocklocation.MockLocationService";

/** Register the Android manifest changes required by controlled GPS simulation.
 * @param {import("expo/config-plugins").ExportedConfig} config
 * @returns {import("expo/config-plugins").ExportedConfig}
 */
module.exports = function withArowMockLocation(config) {
  return withAndroidManifest(config, configureMockLocationManifest);
};

/** Add GPS simulation capabilities to the manifest Expo is preparing.
 * @param {ManifestModConfig} config
 * @returns {ManifestModConfig}
 */
function configureMockLocationManifest(config) {
  const manifest = config.modResults.manifest;
  ensureMockLocationPermissions(manifest);
  ensureMockLocationService(manifest);
  return config;
}

/** Preserve existing permissions and scope the release lint annotation to mock location.
 * @param {AndroidManifest["manifest"]} manifest
 * @returns {void}
 */
function ensureMockLocationPermissions(manifest) {
  const permissions = manifest["uses-permission"] ?? [];
  for (const name of [
    MOCK_LOCATION_PERMISSION,
    "android.permission.FOREGROUND_SERVICE",
    "android.permission.FOREGROUND_SERVICE_LOCATION",
    "android.permission.POST_NOTIFICATIONS",
  ]) {
    /** Check the Android permission identity before adding a missing entry.
     * @param {(typeof permissions)[number]} permission
     * @returns {boolean}
     */
    function isExistingPermission(permission) {
      return permission.$["android:name"] === name;
    }
    if (!permissions.some(isExistingPermission)) {
      permissions.push({ $: { "android:name": name } });
    }
  }
  manifest["uses-permission"] = permissions;

  // Mock location is an intentional release capability for railway research.
  manifest.$ ??= {};
  manifest.$["xmlns:tools"] ??= "http://schemas.android.com/tools";
  for (const permission of permissions) {
    if (permission.$["android:name"] === MOCK_LOCATION_PERMISSION) {
      const ignoredIssues = (permission.$["tools:ignore"] ?? "")
        .split(",")
        .map(trimIssue)
        .filter(Boolean);
      if (!ignoredIssues.includes("MockLocation")) {
        ignoredIssues.push("MockLocation");
      }
      permission.$["tools:ignore"] = ignoredIssues.join(",");
    }
  }

  /** Normalize space around lint IDs so repeated prebuilds avoid duplicate annotations.
   * @param {string} issue
   * @returns {string}
   */
  function trimIssue(issue) {
    return issue.trim();
  }
}

/** Register the private location service while retaining existing manifest entries.
 * @param {AndroidManifest["manifest"]} manifest
 * @returns {void}
 */
function ensureMockLocationService(manifest) {
  const application = manifest.application?.[0];
  if (application === undefined) {
    throw new Error("Android application manifest is missing");
  }
  const services = application.service ?? [];
  const matchingServices = services.filter(isMockLocationService);
  if (matchingServices.length === 0) {
    const service = { $: { "android:name": SERVICE_NAME } };
    services.push(service);
    matchingServices.push(service);
  }
  for (const service of matchingServices) {
    service.$["android:exported"] = "false";
    service.$["android:foregroundServiceType"] = "location";
  }
  application.service = services;

  /** Match the service by its fully qualified Android name.
   * @param {(typeof services)[number]} service
   * @returns {boolean}
   */
  function isMockLocationService(service) {
    return service.$["android:name"] === SERVICE_NAME;
  }
}
