const express = require('express');
const crypto = require('crypto');

const app = express();
const db = require('./persistence');

const getGreeting = require('./routes/getGreeting');
const getItems = require('./routes/getItems');
const addItem = require('./routes/addItem');
const updateItem = require('./routes/updateItem');
const deleteItem = require('./routes/deleteItem');

const {
    register,
    httpRequestsTotal,
    httpRequestDuration,
    todoOperationsTotal,
    httpErrorsTotal,
} = require('./metrics');


// Middleware de logs et de mesure des requêtes
app.use((req, res, next) => {
    const traceId = crypto.randomUUID();
    const start = process.hrtime.bigint();

    req.traceId = traceId;
    res.setHeader('X-Trace-Id', traceId);

    console.log(JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'info',
        message: 'request_received',
        trace_id: traceId,
        method: req.method,
        path: req.path,
    }));

    res.on('finish', () => {
        // Ne pas comptabiliser le endpoint de métriques lui-même
        if (req.path === '/metrics') return;

        const duration =
            Number(process.hrtime.bigint() - start) / 1e9;

        // On utilise le chemin Express, pas l'URL brute,
        // afin d'éviter une série différente pour chaque ID.
        const route = req.route
            ? req.baseUrl + req.route.path
            : 'unmatched';

        const labels = {
            method: req.method,
            route,
        };

        httpRequestsTotal.inc({
            ...labels,
            status_code: String(res.statusCode),
        });

        httpRequestDuration.observe(labels, duration);

        // Compter les opérations Todo
        const operations = {
            'POST /api/items': 'create',
            'PUT /api/items/:id': 'update',
            'DELETE /api/items/:id': 'delete',
        };

        const operation = operations[`${req.method} ${route}`];

        if (operation) {
            todoOperationsTotal.inc({
                operation,
                outcome: res.statusCode < 400 ? 'success' : 'error',
            });
        }

        console.log(JSON.stringify({
            timestamp: new Date().toISOString(),
            level: res.statusCode >= 500 ? 'error' : 'info',
            message: 'request_completed',
            trace_id: traceId,
            method: req.method,
            route,
            status_code: res.statusCode,
            duration_seconds: duration,
        }));
    });

    next();
});

app.use(express.json());

app.use(express.static(__dirname + '/static'));

// Routes de l'application
app.get('/api/greeting', getGreeting);
app.get('/api/items', getItems);
app.post('/api/items', addItem);
app.put('/api/items/:id', updateItem);
app.delete('/api/items/:id', deleteItem);

// Endpoint Prometheus
app.get('/metrics', async (req, res) => {
    res.set('Content-Type', register.contentType);
    res.end(await register.metrics());
});

// Gestion des erreurs Express
app.use((err, req, res, next) => {
    httpErrorsTotal.inc({
        type: err.name || 'UnknownError',
    });

    console.error(JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'error',
        message: 'request_error',
        trace_id: req.traceId || null,
        error_type: err.name || 'UnknownError',
        error_message: err.message,
    }));

    if (res.headersSent) {
        return next(err);
    }

    res.status(500).json({
        error: 'Internal Server Error',
        trace_id: req.traceId,
    });
});

db.init()
    .then(() => {
        app.listen(3000, () => {
            console.log(JSON.stringify({
                timestamp: new Date().toISOString(),
                level: 'info',
                message: 'server_started',
                trace_id: null,
                port: 3000,
            }));
        });
    })
    .catch((err) => {
        console.error(JSON.stringify({
            timestamp: new Date().toISOString(),
            level: 'error',
            message: 'database_initialization_failed',
            trace_id: null,
            error_message: err.message,
        }));
        process.exit(1);
    });

const gracefulShutdown = () => {
    db.teardown()
        .catch(() => {})
        .then(() => process.exit());
};

process.on('SIGINT', gracefulShutdown);
process.on('SIGTERM', gracefulShutdown);
process.on('SIGUSR2', gracefulShutdown);