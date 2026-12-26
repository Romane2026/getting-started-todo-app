const client = require('prom-client');

const register = new client.Registry();

// Métriques générales de Node.js (mémoire, CPU, etc.)
client.collectDefaultMetrics({ register });

// 1. Nombre de requêtes HTTP
const httpRequestsTotal = new client.Counter({
    name: 'http_requests_total',
    help: 'Total number of HTTP requests',
    labelNames: ['method', 'route', 'status_code'],
    registers: [register],
});

// 2. Durée des requêtes HTTP
const httpRequestDuration = new client.Histogram({
    name: 'http_request_duration_seconds',
    help: 'Duration of HTTP requests in seconds',
    labelNames: ['method', 'route'],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [register],
});

// 3. Opérations sur les tâches
const todoOperationsTotal = new client.Counter({
    name: 'todo_operations_total',
    help: 'Total number of todo operations',
    labelNames: ['operation', 'outcome'],
    registers: [register],
});

// 4. Erreurs HTTP
const httpErrorsTotal = new client.Counter({
    name: 'http_errors_total',
    help: 'Total number of HTTP errors',
    labelNames: ['type'],
    registers: [register],
});

module.exports = {
    register,
    httpRequestsTotal,
    httpRequestDuration,
    todoOperationsTotal,
    httpErrorsTotal,
};
