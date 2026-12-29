import { ForbiddenException, Injectable, BadRequestException, ConflictException, NotFoundException, Controller, Get, Param, Query, Req, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { Database } from '../../core/database';
import type { PoolClient } from 'pg';
export interface LedgerRequest { wallet_id:string; direction:'credit'|'debit'; amount:string; reference_type:'topup'|'charging'|'refund'|'adjustment'|'reversal'; reference_id:string; idempotency_key:string; actor_id:string; }
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function ledgerArgs(r:LedgerRequest):string[]{
 if(!r||![r.wallet_id,r.reference_id,r.actor_id].every(x=>typeof x==='string'&&uuid.test(x))||!['credit','debit'].includes(r.direction)||typeof r.amount!=='string'||!/^[1-9][0-9]{0,18}$/.test(r.amount)||BigInt(r.amount)>9223372036854775807n||!['topup','charging','refund','adjustment','reversal'].includes(r.reference_type)||typeof r.idempotency_key!=='string'||!/^[A-Za-z0-9:_-]{16,100}$/.test(r.idempotency_key))throw new BadRequestException('Invalid ledger request');
 return [r.wallet_id,r.direction,r.amount,r.reference_type,r.reference_id,r.idempotency_key,r.actor_id];
}
@Injectable() export class LedgerService {
 constructor(private readonly db:Database){}
 async post(request:LedgerRequest,client?:PoolClient):Promise<any>{ledgerArgs(request);throw new ForbiddenException('Direct ledger posting disabled; use authorized settlement');}
}

import { AuthenticationGuard, PermissionGuard, RequirePermissions } from '../auth/guards';
import { staff } from './wallet';
import { PaginatedResponse } from '../../core/http';

export function ledgerPagination(
  page: unknown = '1',
  limit: unknown = '20'
): { page: number; limit: number; offset: number } {

  if (
    typeof page !== 'string' ||
    typeof limit !== 'string' ||
    !/^[1-9][0-9]{0,5}$/.test(page) ||
    !/^[1-9][0-9]{0,2}$/.test(limit) ||
    Number(limit) > 100
  ) {
    throw new BadRequestException('Invalid pagination');
  }

  const p = Number(page);
  const l = Number(limit);

  return {
    page: p,
    limit: l,
    offset: (p - 1) * l
  };
}

@Controller('wallets/:id/transactions')
@UseGuards(AuthenticationGuard, PermissionGuard)
export class LedgerHistoryController {

  constructor(private readonly db: Database) {}

  @Get()
  @RequirePermissions('wallet.view')
  async list(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('page') page: unknown = '1',
    @Query('limit') limit: unknown = '20'
  ) {

    staff(req.identity);

    const pagination = ledgerPagination(page, limit);

    return this.db.transaction(async c => {

      await c.query(
        'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY'
      );

      const wallet = await c.query(
        'SELECT id FROM public.wallets WHERE id=$1',
        [id]
      );

      if (!wallet.rowCount) {
        throw new NotFoundException();
      }

      const count = await c.query(
        `SELECT count(*)::text AS total
         FROM public.wallet_transactions AS wt
         WHERE wallet_id=$1`,
        [id]
      );

      const total = Number(count.rows[0].total);

      if (!Number.isSafeInteger(total) || total < 0) {
        throw new Error('Ledger history count exceeds safe range');
      }

      const result = await c.query(
        `SELECT
            id,
            wt.posting_sequence::text AS posting_sequence,
            direction,
            amount::text,
            balance_before::text,
            balance_after::text,
            reference_type,
            reference_id,
            created_at
         FROM public.wallet_transactions AS wt
         WHERE wallet_id=$1
         ORDER BY wt.posting_sequence DESC, wt.id DESC
         LIMIT $2 OFFSET $3`,
        [
          id,
          pagination.limit,
          pagination.offset
        ]
      );

      const rows = result.rows.map(row => ({
        ...row,
        created_at: row.created_at === null
          ? null
          : new Date(row.created_at).toISOString()
      }));

      return new PaginatedResponse(
        rows,
        pagination.page,
        pagination.limit,
        total
      );

    });
  }
}
