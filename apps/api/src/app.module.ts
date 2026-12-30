import { DriverHomeController } from './modules/driver-home/driver-home';
import { OcppMonitoringService, OcppMonitoringController } from './modules/ocpp/ocpp.monitoring';
import { AvailabilityService, AvailabilityController } from './modules/availability/availability';
import { OcppModule } from './modules/ocpp/ocpp.module';
import { SignedTariffService, SignedTariffsController } from './modules/tariffs/tariffs';
import { RevenueShareService, RevenueShareController } from './modules/revenue-share/revenue-share';
import { PartnersService, PartnersController } from './modules/partners/partners';
import { AuthDatabase } from './core/auth-database';
import {HoldService} from './modules/wallets/holds';
import {LedgerService,LedgerHistoryController} from './modules/wallets/ledger';
import {WalletController,FleetWalletController,WalletService} from './modules/wallets/wallet';
import { ImportHistoryController, ImportHistoryService } from './modules/imports/import-history';
import { ImportsController, ImportsService } from './modules/imports/imports';
import { VehicleService, VehiclesController } from './modules/fleets/vehicles';
import { DriverAuthService, DriverAuthController } from './modules/auth/driver-auth';
import { DriverService, DriversController } from './modules/fleets/drivers';
import { FleetService, FleetsController } from './modules/fleets/fleet';
import { InventoryService, StationsController, ChargersController, EvsesController, ConnectorsController } from './modules/inventory/inventory';
import { UsersService, UsersController, RolesController, PermissionsController } from './modules/users/users';
import { AuthenticationGuard, PermissionGuard, ScopeService, AccessCheckController } from './modules/auth/guards';
import { AuthController, BrowserAuthController, AuthService } from './modules/auth/auth';
import { Controller, Get, Module, ServiceUnavailableException } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { Database } from './core/database';
import { ErrorEnvelope, ResponseEnvelope } from './core/http';
@Controller('health')
export class HealthController {
  constructor(private readonly db: Database) {}
  @Get() check() { return { status: 'ok', service: 'dgcharge-api' }; }
  @Get('database') async database() {
    try { const result = await this.db.query('SELECT current_database() AS name, to_regclass(\'public.users\') IS NOT NULL AS schema_ready');
      if (!result.rows[0]?.schema_ready || result.rows[0]?.name !== (process.env.DB_NAME ?? 'dgcharge')) throw new Error('Schema unavailable');
      return { status: 'ok', schema_ready: true };
    } catch { throw new ServiceUnavailableException('Database unavailable'); }
  }
}
@Module({imports:[OcppModule],controllers:[DriverHomeController,OcppMonitoringController,AvailabilityController,RevenueShareController,PartnersController,LedgerHistoryController,WalletController,FleetWalletController,ImportHistoryController,ImportsController,VehiclesController,DriverAuthController,DriversController,FleetsController,StationsController,ChargersController,EvsesController,ConnectorsController,SignedTariffsController,HealthController,AuthController,BrowserAuthController,AccessCheckController,UsersController,RolesController,PermissionsController],providers:[OcppMonitoringService,AvailabilityService,SignedTariffService,RevenueShareService,PartnersService,HoldService,LedgerService,WalletService,ImportHistoryService,ImportsService,VehicleService,DriverAuthService,DriverService,FleetService,InventoryService,UsersService,Database,AuthDatabase,AuthService,AuthenticationGuard,PermissionGuard,ScopeService,{provide:APP_FILTER,useClass:ErrorEnvelope},{provide:APP_INTERCEPTOR,useClass:ResponseEnvelope}],exports:[HoldService,LedgerService,Database,AuthService,AuthenticationGuard,PermissionGuard,ScopeService]})
export class AppModule {}
