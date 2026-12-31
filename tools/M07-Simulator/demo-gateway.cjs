'use strict';

require('reflect-metadata');
const { createServer } = require('node:http');
const { NestFactory } = require('@nestjs/core');
const { OcppModule } = require('/app/apps/api/dist/modules/ocpp/ocpp.module');
const { OcppGateway } = require('/app/apps/api/dist/modules/ocpp/ocpp.gateway');

async function main() {
  if (process.env.DGCHARGE_DB_MODE !== 'supabase'
      || process.env.OCPP_GATEWAY_ENABLED !== 'true'
      || process.env.OCPP_SIMULATOR_ENABLED !== 'true') {
    throw new Error('Demo gateway configuration missing');
  }
  const context = await NestFactory.createApplicationContext(OcppModule);
  const server = createServer((_request, response) => {
    response.writeHead(404);
    response.end();
  });
  context.get(OcppGateway).attach(server);
  server.listen(3302, '127.0.0.1', () => console.log('Demo OCPP gateway listening on loopback 3302'));
  let stopping = false;
  async function stop() {
    if (stopping) return;
    stopping = true;
    server.close();
    await context.close();
  }
  process.on('SIGINT', () => void stop());
  process.on('SIGTERM', () => void stop());
}

main().catch(() => {
  console.error('Demo gateway startup failed');
  process.exitCode = 1;
});
