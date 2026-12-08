// Same as app.json, with one addition:
//  - the web build can be served from a sub-path (the server hosts it at /app): WEB_BASE_URL=/app (npm run build:web does this).
// Note: the production API URL guard was removed because EAS env vars are injected after app config is read.
module.exports = ({ config }) => {
  return {
    ...config,
    experiments: { ...(config.experiments ?? {}), ...(process.env.WEB_BASE_URL ? { baseUrl: process.env.WEB_BASE_URL } : {}) },
  };
};
