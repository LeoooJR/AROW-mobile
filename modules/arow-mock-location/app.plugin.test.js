/** @jest-environment node */

const withArowMockLocation = require("./app.plugin");

/** @typedef {import("expo/config-plugins").AndroidConfig.Manifest.AndroidManifest["manifest"]} ManifestRoot */

const SERVICE_NAME = "expo.modules.arowmocklocation.MockLocationService";
const MOCK_LOCATION_PERMISSION = "android.permission.ACCESS_MOCK_LOCATION";
const REQUIRED_ATTRIBUTES = Object.freeze({
  "android:exported": "false",
  "android:foregroundServiceType": "location",
  "android:name": SERVICE_NAME,
});

/** Exercise the manifest transformation through Expo's configured Android mod.
 * @param {ManifestRoot} manifest
 * @returns {Promise<ManifestRoot>}
 */
async function applyManifestMod(manifest) {
  const config = withArowMockLocation({ name: "test", slug: "test" });
  const result = await config.mods.android.manifest({
    ...config,
    modResults: { manifest },
    modRequest: {
      projectRoot: process.cwd(),
      platformProjectRoot: `${process.cwd()}/android`,
      platform: "android",
      modName: "manifest",
      introspect: true,
    },
  });
  return result.modResults.manifest;
}

describe(
  "mock-location service manifest",
  registerMockLocationServiceManifestTests,
);

/** Check the Expo plugin supplies the private simulation service and its Android permissions. */
function registerMockLocationServiceManifestTests() {
  test(
    "allows the intentional release mock-location permission without suppressing other checks",
    allowsIntentionalReleaseMockLocationPermissionWithoutSuppressingOtherChecks,
  );

  /** Allows the intentional release mock-location permission without suppressing other checks. */
  async function allowsIntentionalReleaseMockLocationPermissionWithoutSuppressingOtherChecks() {
    const manifest = await applyManifestMod({ application: [{}] });
    expect(manifest.$["xmlns:tools"]).toBe("http://schemas.android.com/tools");
    const permissions = manifest["uses-permission"];
    const mockPermission = permissions.find(isMockLocationPermission);
    expect(mockPermission?.$["tools:ignore"]).toBe("MockLocation");
    for (const permission of permissions) {
      if (!isMockLocationPermission(permission)) {
        expect(permission.$["tools:ignore"]).toBeUndefined();
      }
    }
  }

  test.each(["OtherIssue", "OtherIssue, MockLocation"])(
    "preserves existing lint annotations and permission attributes: %s",
    /** Existing permission attributes must survive another Expo prebuild.
     * @param {string} ignoredIssues
     * @returns {Promise<void>}
     */
    async function preservesIndependentLintAnnotations(ignoredIssues) {
      const permission = {
        $: {
          "android:name": MOCK_LOCATION_PERMISSION,
          "tools:ignore": ignoredIssues,
          "android:maxSdkVersion": "36",
        },
      };
      const manifest = await applyManifestMod({
        $: { "xmlns:custom": "urn:custom" },
        application: [{}],
        "uses-permission": [permission],
      });
      const firstResult = structuredClone(manifest);
      await applyManifestMod(manifest);
      expect(manifest).toEqual(firstResult);
      expect(manifest.$["xmlns:custom"]).toBe("urn:custom");
      expect(permission.$).toEqual({
        "android:name": MOCK_LOCATION_PERMISSION,
        "tools:ignore": "OtherIssue,MockLocation",
        "android:maxSdkVersion": "36",
      });
    },
  );

  test(
    "creates a private location service when absent",
    createsPrivateLocationServiceWhenAbsent,
  );

  /** Creates a private location service when absent. */
  async function createsPrivateLocationServiceWhenAbsent() {
    const manifest = await applyManifestMod({ application: [{}] });
    expect(manifest.application[0].service).toEqual([
      { $: REQUIRED_ATTRIBUTES },
    ]);
  }

  test.each([
    { "android:exported": "true", "android:foregroundServiceType": "dataSync" },
    {},
    {
      "android:exported": "false",
      "android:foregroundServiceType": "location",
    },
  ])(
    "enforces attributes on an existing service: %j",
    /** Upgrading an existing manifest must make the simulation service private without duplicating it.
     * @param {Record<string, string>} attributes
     * @returns {Promise<void>}
     */
    async function enforcesExistingServiceAttributes(attributes) {
      const service = { $: { "android:name": SERVICE_NAME, ...attributes } };
      const manifest = await applyManifestMod({
        application: [{ service: [service] }],
      });
      expect(manifest.application[0].service).toHaveLength(1);
      expect(service.$).toEqual(REQUIRED_ATTRIBUTES);
    },
  );

  test(
    "preserves unrelated attributes, children, services, and permissions",
    preservesUnrelatedAttributesChildrenServicesAndPermissions,
  );

  /** Preserves unrelated attributes, children, services, and permissions. */
  async function preservesUnrelatedAttributesChildrenServicesAndPermissions() {
    const children = {
      "meta-data": [{ $: { "android:name": "test", "android:value": "kept" } }],
    };
    const service = {
      $: {
        "android:name": SERVICE_NAME,
        "android:exported": "true",
        "android:enabled": "true",
      },
      ...children,
    };
    const unrelated = {
      $: { "android:name": "other.Service", "android:exported": "true" },
    };
    const permission = { $: { "android:name": "android.permission.INTERNET" } };
    const manifest = await applyManifestMod({
      application: [{ service: [unrelated, service] }],
      "uses-permission": [permission],
    });
    expect(manifest.application[0].service).toEqual([
      unrelated,
      { $: { ...REQUIRED_ATTRIBUTES, "android:enabled": "true" }, ...children },
    ]);
    expect(manifest.application[0].service[0]).toBe(unrelated);
    expect(manifest["uses-permission"][0]).toBe(permission);
  }

  test(
    "enforces every matching entry without deleting duplicates",
    enforcesEveryMatchingEntryWithoutDeletingDuplicates,
  );

  /** Enforces every matching entry without deleting duplicates. */
  async function enforcesEveryMatchingEntryWithoutDeletingDuplicates() {
    const services = [
      { $: { "android:name": SERVICE_NAME, "android:exported": "true" } },
      {
        $: {
          "android:name": SERVICE_NAME,
          "android:foregroundServiceType": "dataSync",
        },
      },
    ];
    const manifest = await applyManifestMod({
      application: [{ service: services }],
    });
    expect(manifest.application[0].service).toBe(services);
    expect(services).toEqual([
      { $: REQUIRED_ATTRIBUTES },
      { $: REQUIRED_ATTRIBUTES },
    ]);
  }

  test(
    "repeated execution does not duplicate services or permissions",
    repeatedExecutionDoesNotDuplicateServicesOrPermissions,
  );

  /** Repeated execution does not duplicate services or permissions. */
  async function repeatedExecutionDoesNotDuplicateServicesOrPermissions() {
    const manifest = await applyManifestMod({
      application: [{}],
      "uses-permission": [
        { $: { "android:name": "android.permission.FOREGROUND_SERVICE" } },
      ],
    });
    const firstResult = structuredClone(manifest);
    await applyManifestMod(manifest);
    expect(manifest).toEqual(firstResult);
    expect(manifest.application[0].service).toHaveLength(1);
    expect(manifest["uses-permission"].map(getPermissionName)).toEqual([
      "android.permission.FOREGROUND_SERVICE",
      "android.permission.ACCESS_MOCK_LOCATION",
      "android.permission.FOREGROUND_SERVICE_LOCATION",
      "android.permission.POST_NOTIFICATIONS",
    ]);
  }

  test.each([{}, { application: [] }])(
    "retains the missing-application error: %j",
    /** Reject manifests whose missing application cannot host the service.
     * @param {ManifestRoot} manifest
     * @returns {Promise<void>}
     */
    async function rejectsMissingAndroidApplication(manifest) {
      await expect(applyManifestMod(manifest)).rejects.toThrow(
        "Android application manifest is missing",
      );
    },
  );
}

/** Read the Android identity used to compare permissions after the manifest mod.
 * @param {NonNullable<ManifestRoot["uses-permission"]>[number]} permission
 * @returns {string}
 */
function getPermissionName(permission) {
  return permission.$["android:name"];
}

/** Identify the sole research permission that should receive the MockLocation annotation.
 * @param {NonNullable<ManifestRoot["uses-permission"]>[number]} permission
 * @returns {boolean}
 */
function isMockLocationPermission(permission) {
  return getPermissionName(permission) === MOCK_LOCATION_PERMISSION;
}
