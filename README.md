# API de gestion des produits

API REST développée avec **Node.js**, **Express**, **MongoDB** et **Redis**.

Ce projet permet d'importer des produits depuis DummyJSON dans une base de données MongoDB, de les récupérer avec une pagination et d'utiliser Redis pour mettre en cache les réponses.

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

Le serveur est accessible à l'adresse :

`http://localhost:3000`

## Endpoints disponibles

### 1. Importer les produits

**POST** `/seed/products`

Récupère tous les produits depuis l'API DummyJSON et les insère dans MongoDB.

Les produits déjà présents dans la base de données ne sont pas insérés une deuxième fois.

Exemple :

```bash
curl -X POST http://localhost:3000/seed/products
```

### 2. Récupérer les produits

**GET** `/products`

Permet de récupérer les produits depuis MongoDB avec une pagination.

**Paramètres disponibles :**

| Paramètre | Description | Valeur par défaut |
|---|---|---|
| limit | Nombre de produits à récupérer | 10 |
| skip | Nombre de produits à ignorer | 0 |

Exemple :

```bash
curl "http://localhost:3000/products?limit=10&skip=0"
``