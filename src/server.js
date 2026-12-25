
import express from 'express';
import { MongoClient } from 'mongodb';
import { createClient } from 'redis';
import { performance } from 'node:perf_hooks';

const app = express();

const PORT = 3000;

// Connexions
const mongoClient = new MongoClient('mongodb://localhost:27017');

const redisClient = createClient({
    url: 'redis://localhost:6379'
});

redisClient.on('error', (err) => {
    console.error('Redis error:', err);
});

const db = mongoClient.db('products_db');
const productsCollection = db.collection('products');

app.use(express.json());

// 1. CACHE MIDDLEWARE


app.use('/products', async (req, res, next) => {

    if (req.method !== 'GET') {
        return next();
    }

    req.startTime = performance.now();

    // Chaque URL possède sa propre clé Redis
    req.cacheKey = `products:${req.originalUrl}`;

    try {
        const cachedData = await redisClient.get(req.cacheKey);

        // Cache HIT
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

        // Cache MISS
        next();

    } catch (error) {
        next(error);
    }
});


// 2. SEED PRODUCTS


app.post('/seed/products', async (req, res, next) => {

    try {

        // Récupérer tous les produits de DummyJSON
        const response = await fetch(
            'https://dummyjson.com/products?limit=0'
        );

        if (!response.ok) {
            throw new Error('Erreur lors de la récupération des produits');
        }

        const data = await response.json();

        // Préparer les opérations MongoDB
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

        if (operations.length > 0) {

            const result = await productsCollection.bulkWrite(
                operations,
                { ordered: false }
            );

            insertedCount = result.upsertedCount;
        }

        // Vider le cache si de nouveaux produits ont été ajoutés
        if (insertedCount > 0) {

            for await (const key of redisClient.scanIterator({
                MATCH: 'products:*',
                COUNT: 100
            })) {
                await redisClient.del(key);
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


// 3. GET PRODUCTS WITH PAGINATION


app.get('/products', async (req, res, next) => {

    try {

        // Valeurs par défaut
        const limit = req.query.limit === undefined
            ? 10
            : Number(req.query.limit);

        const skip = req.query.skip === undefined
            ? 0
            : Number(req.query.skip);

        // Vérification des paramètres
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
                error: 'limit et skip doivent être des entiers positifs ou nuls',
                cache: 'MISS',
                duration
            });
        }

        // Requête MongoDB
        const cursor = productsCollection
            .find({})
            .skip(skip);

        // limit = 0 signifie tous les produits
        if (limit > 0) {
            cursor.limit(limit);
        }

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

        // Enregistrer les données dans Redis pendant 60 secondes
        await redisClient.set(
            req.cacheKey,
            JSON.stringify(responseData),
            { EX: 60 }
        );

        const duration = Number(
            (performance.now() - req.startTime).toFixed(2)
        );

        // Cache MISS : données provenant de MongoDB
        res.json({
            ...responseData,
            cache: 'MISS',
            duration
        });

    } catch (error) {
        next(error);
    }
});


// 4. ERROR HANDLING


app.use((err, req, res, next) => {

    console.error(err);

    res.status(500).json({
        error: 'Internal Server Error'
    });
});


// 5. START SERVER


async function startServer() {

    try {

        // Connecter MongoDB
        await mongoClient.connect();

        console.log('MongoDB connecté');

        // Empêcher les doublons
        await productsCollection.createIndex(
            { id: 1 },
            { unique: true }
        );

        // Connecter Redis
        await redisClient.connect();

        console.log('Redis connecté');

        // Démarrer Express
        app.listen(PORT, () => {
            console.log(`Server running on http://localhost:${PORT}`);
        });

    } catch (error) {

        console.error('Server startup error:', error);

        process.exit(1);
    }
}

startServer();
