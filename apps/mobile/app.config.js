const fs = require('node:fs');

// Everything is in app.json. Only the Firebase file, which push messages on Android need, is added here, once it exists:
// save it as apps/mobile/google-services.json, or give its place in GOOGLE_SERVICES_JSON on the build server.
module.exports = ({ config }) => {
  const file = process.env.GOOGLE_SERVICES_JSON || './google-services.json';
  if (process.env.GOOGLE_SERVICES_JSON || fs.existsSync(`${__dirname}/google-services.json`)) config.android = { ...config.android, googleServicesFile: file };
  return config;
};
