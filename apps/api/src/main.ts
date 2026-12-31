import { OcppGateway } from './modules/ocpp/ocpp.gateway';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { requestTracking } from './core/http';
import { AppModule } from './app.module';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
async function bootstrap() {
  const env = resolve(__dirname, '../../../.env');
  if (!process.env.VERCEL && existsSync(env)) process.loadEnvFile(env);
  const port = Number(process.env.PORT ?? '3000');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
  const app = await NestFactory.create(AppModule);
  app.use(requestTracking);
  const origins = (process.env.CORS_ORIGINS ?? '').split(',').map(x => x.trim()).filter(Boolean);
  if (origins.includes('*')) throw new Error('Wildcard CORS is not allowed');
  if (origins.length) app.enableCors({ origin: origins, credentials: true, exposedHeaders: ['X-Request-ID'] });
  // Serve only the built admin UI; never expose source or project files.
  const ui = resolve(__dirname, '../../admin/dist');
  const express = app.getHttpAdapter().getInstance();
  if (!process.env.VERCEL && existsSync(resolve(ui, 'index.html'))) {
    const staticFiles = require('express').static(resolve(ui, 'assets'), {index:false, dotfiles:'deny', redirect:false});
    express.use('/assets', staticFiles);
    express.get(['/', '/login', '/admin', '/admin/login', '/admin/dashboard', /^\/admin\/[^.]*$/], (_req:any,res:any) => {
      res.setHeader('Cache-Control','no-store');
      res.sendFile(resolve(ui,'index.html'));
    });
  }
  app.setGlobalPrefix('api/v1');
  app.enableShutdownHooks();
  if (!process.env.VERCEL && process.env.OCPP_GATEWAY_ENABLED === 'true') {
    app.get(OcppGateway).attach(app.getHttpServer());
  }
  await app.listen(port, process.env.HOST ?? (process.env.VERCEL ? '0.0.0.0' : '127.0.0.1'));
}
bootstrap().catch(error => { console.error(error); process.exitCode = 1; });
