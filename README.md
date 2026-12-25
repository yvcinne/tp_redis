# API de gestion des produits

API REST développée avec **Node.js**, **Express**, **MongoDB** et **Redis**.

Ce projet permet d'importer des produits depuis DummyJSON dans MongoDB, de les récupérer avec une pagination et d'utiliser Redis pour mettre en cache les réponses.

## Technologies utilisées

- Node.js
- Express.js
- MongoDB
- Redis
- DummyJSON API
- Docker

## Installation

### 1. Cloner le dépôt

```bash
git clone https://github.com/yvcinne/tp_redis.git
cd tp_redis
```

### 2. Installer les dépendances

```bash
npm install
```

### 3. Démarrer MongoDB et Redis

Les deux services sont exécutés dans des conteneurs Docker.

```bash
docker start mongo redis
```

- MongoDB : port `27017`
- Redis : port `6379`

### 4. Démarrer le serveur

En mode développement :

```bash
npm run dev
```

En mode normal :

```bash
npm start
```

Le serveur est accessible à l'adresse : `http://localhost:3000`

## Endpoints disponibles

### 1. Importer les produits

**POST** `/seed/products`

Récupère tous les produits depuis DummyJSON et les insère dans MongoDB.

Les produits déjà présents dans la base de données ne sont pas insérés une deuxième fois.

Commande :

```bash
curl -X POST http://localhost:3000/seed/products
```

Exemple de résultat :

```json
{
  "message": "Importation terminée",
  "totalReceived": 194,
  "inserted": 0,
  "alreadyExisted": 194
}
```

### 2. Récupérer les produits

**GET** `/products`

Permet de récupérer les produits depuis MongoDB avec une pagination.

**Paramètres disponibles :**

| Paramètre | Description | Valeur par défaut |
|---|---|---|
| limit | Nombre de produits à récupérer | 10 |
| skip | Nombre de produits à ignorer | 0 |

Commande :

```bash
curl "http://localhost:3000/products?limit=5&skip=0"
```

Exemple de résultat (premier appel) :

```json
{
  "total": 194,
  "limit": 5,
  "skip": 0,
  "cache": "MISS",
  "duration": 21.88
}
```

Deuxième appel avec la même URL :

```json
{
  "total": 194,
  "limit": 5,
  "skip": 0,
  "cache": "HIT",
  "duration": 1.71
}
```

## Cache Redis

- `MISS` : les données proviennent de MongoDB et sont enregistrées dans Redis.
- `HIT` : les données proviennent du cache Redis.
- Chaque URL possède sa propre clé de cache.
- Le cache expire après 60 secondes.
- `duration` indique la durée de traitement de la requête en millisecondes.