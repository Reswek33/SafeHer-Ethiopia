// Test configuration. No real database is needed: the health check is injected.
process.env["NODE_ENV"] = "test";
process.env["DATABASE_URL"] = "postgresql://test:test@localhost:5433/test";
process.env["CORS_ORIGINS"] = "http://localhost:8081";
process.env["LOG_LEVEL"] = "silent";
process.env["RATE_LIMIT_MAX"] = "1000";
