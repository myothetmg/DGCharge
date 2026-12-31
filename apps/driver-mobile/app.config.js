module.exports = ({ config }) => {
  if (!process.env.VERCEL) return config;

  return { ...config, web: { ...config.web, output: 'single' } };
};
