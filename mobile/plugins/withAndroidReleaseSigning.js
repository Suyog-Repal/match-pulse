/**
 * Release signing for builds made with `npx expo prebuild --platform android` and Gradle (used by the
 * GitHub release workflow; EAS signs its own builds and does not need this).
 *
 * - The release build is signed with the keystore named by these environment variables:
 *   ANDROID_KEYSTORE_PATH, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD.
 * - If any is missing, every release packaging task fails. It never falls back to the debug key.
 * - Debug signing for a release build happens only on request: `-PmatchpulseDevSigning=true`
 *   (the development build workflow, whose files are labelled as debug-signed).
 * - If the Expo template changes so the release signing line cannot be found, prebuild fails instead
 *   of leaving the template's debug signing in place.
 *
 * Optional: MATCHPULSE_VERSION_CODE and MATCHPULSE_VERSION_NAME set versionCode and versionName
 * (the release workflow derives them from the tag).
 */
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// matchpulse-release-signing';

const SIGNING_CONFIG = `
        release { ${MARKER}
            def keystorePath = System.getenv('ANDROID_KEYSTORE_PATH')
            if (keystorePath) {
                storeFile file(keystorePath)
                storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD')
                keyAlias System.getenv('ANDROID_KEY_ALIAS')
                keyPassword System.getenv('ANDROID_KEY_PASSWORD')
            }
        }`;

const RELEASE_SIGNING_LINE =
  "signingConfig findProperty('matchpulseDevSigning') == 'true' ? signingConfigs.debug : signingConfigs.release";

const GUARD = `
${MARKER}: a release build is signed with the private key or not built at all.
gradle.taskGraph.whenReady { graph ->
    def releasePackaging = graph.allTasks.any { task ->
        task.name.contains('Release') && ['assemble', 'bundle', 'package', 'sign'].any { task.name.startsWith(it) }
    }
    if (!releasePackaging || findProperty('matchpulseDevSigning') == 'true') return
    def required = ['ANDROID_KEYSTORE_PATH', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD']
    def missing = required.findAll { !System.getenv(it) }
    if (missing) {
        throw new GradleException("Release signing is not configured. Missing: \${missing.join(', ')}. " +
            "Set them, or pass -PmatchpulseDevSigning=true for a debug-signed development build.")
    }
    if (!file(System.getenv('ANDROID_KEYSTORE_PATH')).isFile()) {
        throw new GradleException('ANDROID_KEYSTORE_PATH does not point to a file.')
    }
}
`;

/** Pure transform of android/app/build.gradle; throws when the template no longer has the expected shape. */
function addReleaseSigning(contents) {
  if (contents.includes(MARKER)) return contents;

  const signingConfigs = /(\n {4}signingConfigs \{\n {8}debug \{[\s\S]*?\n {8}\})/;
  if (!signingConfigs.test(contents)) {
    throw new Error('withAndroidReleaseSigning: signingConfigs { debug { ... } } not found in app/build.gradle');
  }
  let out = contents.replace(signingConfigs, `$1${SIGNING_CONFIG}`);

  const releaseDebugSigning = /(\n {8}release \{[^}]*?)signingConfig signingConfigs\.debug/;
  if (!releaseDebugSigning.test(out)) {
    throw new Error(
      'withAndroidReleaseSigning: the release build type no longer uses signingConfigs.debug; update the plugin',
    );
  }
  out = out.replace(releaseDebugSigning, `$1${RELEASE_SIGNING_LINE}`);
  return out + GUARD;
}

function positiveInt(name) {
  const raw = process.env[name];
  if (!raw) return undefined;
  if (!/^[1-9][0-9]*$/.test(raw)) throw new Error(`${name} must be a positive integer, got "${raw}"`);
  return Number(raw);
}

const withAndroidReleaseSigning = (config) => {
  const versionCode = positiveInt('MATCHPULSE_VERSION_CODE');
  if (versionCode !== undefined) config.android = { ...config.android, versionCode };
  if (process.env.MATCHPULSE_VERSION_NAME) config.version = process.env.MATCHPULSE_VERSION_NAME;

  return withAppBuildGradle(config, (mod) => {
    if (mod.modResults.language !== 'groovy') {
      throw new Error('withAndroidReleaseSigning: expected a Groovy app/build.gradle');
    }
    mod.modResults.contents = addReleaseSigning(mod.modResults.contents);
    return mod;
  });
};

module.exports = withAndroidReleaseSigning;
module.exports.addReleaseSigning = addReleaseSigning;
