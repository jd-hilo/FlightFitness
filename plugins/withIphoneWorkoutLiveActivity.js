const { withMod } = require('expo/config-plugins');

const WIDGET_BUNDLE_ID = 'com.jdhilo.flightfitness.workoutlive';

/**
 * The workout Live Activity target is created on the xcodeProjectBeta2 mod.
 * This plugin has to be listed before @bacons/apple-targets so it runs after
 * that target exists, then limits it to iPhone. The app itself is iPhone-only.
 */
function withIphoneWorkoutLiveActivity(config) {
  return withMod(config, {
    platform: 'ios',
    mod: 'xcodeProjectBeta2',
    action(config) {
      const targets = config.modResults?.rootObject?.props?.targets ?? [];
      for (const target of targets) {
        if (typeof target.getDefaultBuildSetting !== 'function') continue;
        const bundleId = String(
          target.getDefaultBuildSetting('PRODUCT_BUNDLE_IDENTIFIER') ?? ''
        ).replace(/"/g, '');
        if (bundleId !== WIDGET_BUNDLE_ID) continue;
        target.setBuildSetting('TARGETED_DEVICE_FAMILY', '1');
      }
      return config;
    },
  });
}

module.exports = withIphoneWorkoutLiveActivity;
