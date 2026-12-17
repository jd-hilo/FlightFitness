/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: 'widget',
  name: 'WorkoutLiveActivity',
  displayName: 'Workout',
  deploymentTarget: '16.2',
  bundleIdentifier: '.workoutlive',
  entitlements: {
    'com.apple.security.application-groups': ['group.com.jdhilo.flightfitness'],
  },
  colors: {
    $accent: '#FFD700',
  },
};
