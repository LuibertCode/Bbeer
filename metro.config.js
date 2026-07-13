const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Some packages (e.g. @supabase/storage-js) ship a package.json "exports"
// map that Metro fails to resolve correctly. Falling back to "main"/"module"
// resolution avoids "Unable to resolve" errors for those packages.
config.resolver.unstable_enablePackageExports = false;

module.exports = config;
