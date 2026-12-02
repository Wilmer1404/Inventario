const { withProjectBuildGradle } = require('expo/config-plugins');

const MARKER = '// [withBluetoothClassicBuildConfig]';

const BUILD_CONFIG_SNIPPET = `${MARKER}
subprojects { subproject ->
  subproject.plugins.withId("com.android.library") {
    if (subproject.name == "react-native-bluetooth-classic") {
      subproject.android {
        buildFeatures {
          buildConfig = true
        }
      }
    }
  }
}
`;

function withBluetoothClassicBuildConfig(config) {
  return withProjectBuildGradle(config, (modConfig) => {
    if (modConfig.modResults.language && modConfig.modResults.language !== 'groovy') {
      return modConfig;
    }

    const contents = modConfig.modResults.contents || '';
    if (contents.includes(MARKER)) {
      return modConfig;
    }

    const separator = contents.length > 0 && !contents.endsWith('\n') ? '\n\n' : '\n';
    modConfig.modResults.contents = `${contents}${separator}${BUILD_CONFIG_SNIPPET}`;
    return modConfig;
  });
}

module.exports = withBluetoothClassicBuildConfig;
