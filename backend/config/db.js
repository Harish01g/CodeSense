
const { Pool } = require("pg");

function hostedConnectionOptions(connectionString) {
    const url = new URL(connectionString);
    url.searchParams.delete("sslmode");
    return { connectionString: url.toString(), ssl: { rejectUnauthorized: true } };
}

const pool = new Pool(process.env.DATABASE_URL
    ? hostedConnectionOptions(process.env.DATABASE_URL)
    : {
        user: process.env.DB_USER,
        host: process.env.DB_HOST,
        database: process.env.DB_NAME,
        password: process.env.DB_PASSWORD,
        port: process.env.DB_PORT
    });

module.exports = pool;
