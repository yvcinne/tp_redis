
import express from 'express';
import { MongoClient } from 'mongodb';
import { createClient } from 'redis';
import { performance } from 'node:perf_hooks';

const app = express();

const PORT = process.env.PORT || 3000;
const MONGO_URI = 'mongodb://localhost:27017';
const REDIS_URL = 'redis://localhost:6379';

app.use(express.json());

// ======================================
// DATABASE CONNECTIONS
// ======================================

const mongoClient = new MongoClient(MONGO_URI);

const redisClient = createClient({
    url: REDIS_URL
});

redisClient.on('error', (error) => {
    console.error('Redis error:', error);
});

const db = mongoClient.db('products_db');
const productsCollection = db.collection('products');

// ======================================
// HOME ROUTE
// ======================================

app.get('/', (req, res) => {
    res.json({
        message: 'Products API is running!',
        endpoints: {
            seed: 'POST /seed/products',
            products: 'GET /products?limit=10&skip=0'
        }
    });
});

// ======================================
// CACHE MIDDLEWARE
// ======================================

app.use('/products', async (req, res, next) => {

    // Cache only GET requests
    if (req.method !== 'GET') {
        return next();
    }

    req.startTime = performance.now();

    // Create a unique key for each URL
    req.cacheKey = `products:${req.originalUrl}`;

    try {
        const cachedData = await redisClient.get(req.cacheKey);

        // CACHE HIT
        if (cachedData !== null) {

            const data = JSON.parse(cachedData);

            const duration = Number(
                (performance.now() - req.startTime).toFixed(2)
            );

            return res.json({
                ...data,
                cache: 'HIT',
                duration
            });
        }

        // CACHE MISS
        next();

    } catch (error) {
        next(error);
    }
});

// ======================================
// SEED PRODUCTS FROM DUMMYJSON
// ======================================

app.post('/seed/products', async (req, res, next) => {

    try {

        // Fetch all products from DummyJSON
        const response = await fetch(
            'https://dummyjson.com/products?limit=0'
        );

        if (!response.ok) {
            throw new Error('Failed to fetch products from DummyJSON');
        }

        const data = await response.json();

        // Prepare MongoDB operations
        const operations = data.products.map(product => ({
            updateOne: {
                filter: { id: product.id },
                update: {
                    $setOnInsert: product
                },
                upsert: true
            }
        }));

        let insertedCount = 0;

        // Insert products only if they don't already exist
        if (operations.length > 0) {

            const result = await productsCollection.bulkWrite(
                operations,
                { ordered: false }
            );

            insertedCount = result.upsertedCount;
        }

        // Invalidate Redis cache if new products were inserted
        if (insertedCount > 0) {

            for await (const keys of redisClient.scanIterator({
                MATCH: 'products:*',
                COUNT: 100
            })) {

                // scanIterator can return an empty array
                if (keys.length === 0) {
                    continue;
                }

                // Delete all keys in the current batch
                await redisClient.del(keys);
            }
        }

        res.json({
            message: 'Importation terminée',
            totalReceived: data.products.length,
            inserted: insertedCount,
            alreadyExisted: data.products.length - insertedCount
        });

    } catch (error) {
        next(error);
    }
});

// ======================================
// GET PRODUCTS WITH PAGINATION
// ======================================

app.get('/products', async (req, res, next) => {

    try {

        // Default values
        const limit = req.query.limit === undefined
            ? 10
            : Number(req.query.limit);

        const skip = req.query.skip === undefined
            ? 0
            : Number(req.query.skip);

        // Validate pagination parameters
        if (
            !Number.isSafeInteger(limit) ||
            !Number.isSafeInteger(skip) ||
            limit < 0 ||
            skip < 0
        ) {

            const duration = Number(
                (performance.now() - req.startTime).toFixed(2)
            );

            return res.status(400).json({
                error: 'limit and skip must be non-negative integers',
                cache: 'MISS',
                duration
            });
        }

        // Build MongoDB query
        const cursor = productsCollection
            .find({})
            .skip(skip);

        // limit = 0 means retrieve all products
        if (limit > 0) {
            cursor.limit(limit);
        }

        // Retrieve products and total count
        const [products, total] = await Promise.all([
            cursor.toArray(),
            productsCollection.countDocuments()
        ]);

        const responseData = {
            products,
            total,
            limit,
            skip
        };

        // Save response in Redis for 60 seconds
        await redisClient.set(
            req.cacheKey,
            JSON.stringify(responseData),
            { EX: 60 }
        );

        const duration = Number(
            (performance.now() - req.startTime).toFixed(2)
        );

        // CACHE MISS: data comes from MongoDB
        res.json({
            ...responseData,
            cache: 'MISS',
            duration
        });

    } catch (error) {
        next(error);
    }
});

// ======================================
// ERROR HANDLING
// ======================================

app.use((err, req, res, next) => {

    console.error('Application error:', err);

    res.status(500).json({
        error: 'Internal Server Error'
    });
});

// ======================================
// START SERVER
// ======================================

async function startServer() {

    try {

        // Connect MongoDB
        await mongoClient.connect();

        console.log('MongoDB connected');

        // Prevent duplicate products
        await productsCollection.createIndex(
            { id: 1 },
            { unique: true }
        );

        // Connect Redis
        await redisClient.connect();

        console.log('Redis connected');

        // Start Express server
        app.listen(PORT, () => {
            console.log(`Server running on http://localhost:${PORT}`);
        });

    } catch (error) {

        console.error('Server startup error:', error);

        process.exit(1);
    }
}

startServer();
