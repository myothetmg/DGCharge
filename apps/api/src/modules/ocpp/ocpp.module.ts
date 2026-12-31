import { Module } from '@nestjs/common';

import { OcppGateway } from './ocpp.gateway';
import { OcppDatabase } from './ocpp.database';
import { OcppAuth } from './ocpp.auth';
import { OcppLifecycle } from './ocpp.lifecycle';

@Module({
    providers: [
        OcppLifecycle,
        OcppDatabase,
        OcppAuth,
        OcppGateway
    ],
    exports: [
        OcppDatabase,
        OcppAuth,
        OcppGateway
    ]
})
export class OcppModule {}