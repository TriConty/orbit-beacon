
module.exports = {
  port: Number(process.env.PORT || 3000),

  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || 'beacon_admin',
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'beacon',
  },

  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  jwtSecret: process.env.JWT_SECRET,
};
