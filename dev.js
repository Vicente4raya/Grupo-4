const { MongoMemoryServer } = require('mongodb-memory-server');

let mongo;

async function shutdown() {
  if (mongo) await mongo.stop();
  process.exit(0);
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);

(async () => {
  mongo = await MongoMemoryServer.create({
    instance: { dbName: process.env.MONGO_DB_NAME || 'grupo4_dev' }
  });
  process.env.MONGODB_URI = mongo.getUri();
  console.log('MongoDB local de desarrollo iniciado.');
  require('./server');
})().catch(async error => {
  console.error('No se pudo iniciar MongoDB local de desarrollo:', error.message);
  if (mongo) await mongo.stop();
  process.exit(1);
});
