import {
  Controller, Injectable, Get, Post, Patch,
  Body, Param, Query, Req, UseGuards,
  ParseUUIDPipe, BadRequestException,
  ForbiddenException, NotFoundException,
  ConflictException
} from '@nestjs/common';

import { Database } from '../../core/database';

import {
  AuthenticationGuard,
  PermissionGuard,
  RequirePermissions
} from '../auth/guards';

const fields = `
  id,partner_code,partner_name,
  contact_person,phone,email,address,
  status,notes,created_at,updated_at
`;

function actor(r: any): string {
  if (r.identity?.account_type!=='application_user'||!r.identity.id)
    throw new ForbiddenException();

  return String(r.identity.id);
}

function text(v: unknown, max: number): string {
  if (
    typeof v !== 'string' ||
    !v.trim() ||
    v.trim().length > max
  ) {
    throw new BadRequestException('Invalid text field');
  }

  return v.trim();
}

function optional(
  v: unknown,
  max: number
): string | null {
  if (v === null || v === undefined) return null;

  if (typeof v === 'string' && !v.trim())
    return null;

  return text(v,max);
}

const editable: Record<string,number> = {
  partner_name: 200,
  contact_person: 150,
  phone: 30,
  email: 255,
  address: 2000,
  notes: 2000
};

function validateBody(b: any, allowed: string[]) {
  if (!b || typeof b !== 'object' || Array.isArray(b))
    throw new BadRequestException('Invalid request');

  const keys = Object.keys(b);

  if (!keys.length || keys.some(k => !allowed.includes(k)))
    throw new BadRequestException('Unsupported field');

  return keys;
}

function value(k: string, v: unknown) {
  const result = k === 'partner_name'
    ? text(v,editable[k])
    : optional(v,editable[k]);

  if (
    k === 'email' &&
    result &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)
  ) {
    throw new BadRequestException('Invalid email');
  }

  return result;
}

function pagination(q: any) {
  const page = Number(q.page ?? 1);
  const limit = Number(q.limit ?? 20);

  if (
    !Number.isInteger(page) ||
    page < 1 ||
    page > 1000000 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100
  ) {
    throw new BadRequestException('Invalid pagination');
  }

  return {page,limit,offset:(page-1)*limit};
}

@Injectable()
export class PartnersService {
  constructor(private readonly db: Database) {}

  async list(q: any) {
    const {page,limit,offset} = pagination(q);

    const search = typeof q.search === 'string'
      ? q.search.trim().slice(0,200)
      : '';

    const status = q.status ?? '';

    if (!['','active','inactive'].includes(status))
      throw new BadRequestException('Invalid status');

    const where = `
      concat_ws(
        ' ',partner_code,partner_name,
        contact_person,phone,email
      ) ILIKE '%' || $1 || '%'
      AND ($2::text='' OR status=$2)
    `;

    const count = await this.db.query(
      `SELECT count(*)::int AS total
       FROM station_partners WHERE ${where}`,
      [search,status]
    );

    const result = await this.db.query(
      `SELECT ${fields},
       (SELECT count(*)::int FROM stations s
        WHERE s.partner_id=station_partners.id
          AND s.deleted_at IS NULL) AS station_count
       FROM station_partners
       WHERE ${where}
       ORDER BY partner_name,id
       LIMIT $3 OFFSET $4`,
      [search,status,limit,offset]
    );

    const summary = await this.db.query(`
      SELECT count(*)::int AS total,
        count(*) FILTER (
          WHERE status='active'
        )::int AS active,
        count(*) FILTER (
          WHERE status='inactive'
        )::int AS inactive
      FROM station_partners
    `);

    const total = count.rows[0].total;

    return {
      items:result.rows,
      page,
      limit,
      total,
      total_pages:Math.ceil(total/limit),
      summary:summary.rows[0]
    };
  }

  async detail(id: string) {
    const result = await this.db.query(
      `SELECT ${fields}
       FROM station_partners
       WHERE id=$1`,
      [id]
    );

    if (!result.rowCount)
      throw new NotFoundException();

    return result.rows[0];
  }

  async create(user: string,b: any) {
    validateBody(b,[
      'partner_code',
      ...Object.keys(editable)
    ]);

    const code = text(b.partner_code,50).toUpperCase();

    if (!/^[A-Z0-9][A-Z0-9_-]*$/.test(code))
      throw new BadRequestException('Invalid partner code');

    try {
      return await this.db.transaction(async c => {
        const row = (await c.query(
          `INSERT INTO station_partners(
             partner_code,partner_name,
             contact_person,phone,email,
             address,notes,status,created_by
           )
           VALUES(
             $1,$2,$3,$4,$5,$6,$7,'inactive',$8
           )
           RETURNING ${fields}`,
          [
            code,
            value('partner_name',b.partner_name),
            value('contact_person',b.contact_person),
            value('phone',b.phone),
            value('email',b.email),
            value('address',b.address),
            value('notes',b.notes),
            user
          ]
        )).rows[0];

        await c.query(
          `INSERT INTO audit_logs(
             actor_user_id,action,entity_type,
             entity_id,new_values
           ) VALUES($1,$2,$3,$4,$5)`,
          [
            user,
            'partner.create',
            'station_partners',
            row.id,
            JSON.stringify(row)
          ]
        );

        return row;
      });
    } catch(e) {
      if ((e as any).code === '23505')
        throw new ConflictException('Duplicate partner code');

      throw e;
    }
  }

  async update(id: string,user: string,b: any) {
    const keys = validateBody(
      b,Object.keys(editable)
    );

    const vals = keys.map(k => value(k,b[k]));

    return this.db.transaction(async c => {
      const before = (await c.query(
        `SELECT ${fields}
         FROM station_partners
         WHERE id=$1 FOR UPDATE`,
        [id]
      )).rows[0];

      if (!before)
        throw new NotFoundException();

      const sets = keys.map(
        (k,i) => `${k}=$${i+2}`
      );

      const after = (await c.query(
        `UPDATE station_partners
         SET ${sets.join(',')},updated_at=now()
         WHERE id=$1
         RETURNING ${fields}`,
        [id,...vals]
      )).rows[0];

      await c.query(
        `INSERT INTO audit_logs(
           actor_user_id,action,entity_type,
           entity_id,old_values,new_values
         ) VALUES($1,$2,$3,$4,$5,$6)`,
        [
          user,
          'partner.update',
          'station_partners',
          id,
          JSON.stringify(before),
          JSON.stringify(after)
        ]
      );

      return after;
    });
  }

  async status(id: string,user: string,b: any) {
    validateBody(b,['status']);

    if (!['active','inactive'].includes(b.status))
      throw new BadRequestException('Invalid status');

    return this.db.transaction(async c => {
      const before = (await c.query(
        `SELECT ${fields}
         FROM station_partners
         WHERE id=$1 FOR UPDATE`,
        [id]
      )).rows[0];

      if (!before)
        throw new NotFoundException();

      if (before.status === b.status)
        return before;

      if (b.status === 'inactive') {
        const assigned = await c.query(
          `SELECT 1 FROM stations
           WHERE partner_id=$1
             AND deleted_at IS NULL
           LIMIT 1`,
          [id]
        );

        if (assigned.rowCount)
          throw new ConflictException(
            'Partner has assigned stations'
          );
      }

      const after = (await c.query(
        `UPDATE station_partners
         SET status=$2,updated_at=now()
         WHERE id=$1
         RETURNING ${fields}`,
        [id,b.status]
      )).rows[0];

      await c.query(
        `INSERT INTO audit_logs(
           actor_user_id,action,entity_type,
           entity_id,old_values,new_values
         ) VALUES($1,$2,$3,$4,$5,$6)`,
        [
          user,
          'partner.status',
          'station_partners',
          id,
          JSON.stringify(before),
          JSON.stringify(after)
        ]
      );

      return after;
    });
  }

  async stations(id: string,q: any) {
    await this.detail(id);

    const {page,limit,offset} = pagination(q);

    const count = await this.db.query(
      `SELECT count(*)::int AS total
       FROM stations
       WHERE partner_id=$1
         AND deleted_at IS NULL`,
      [id]
    );

    const rows = await this.db.query(
      `SELECT id,station_code,station_name,
         status,address_line,city,region
       FROM stations
       WHERE partner_id=$1
         AND deleted_at IS NULL
       ORDER BY station_name,id
       LIMIT $2 OFFSET $3`,
      [id,limit,offset]
    );

    const total = count.rows[0].total;

    return {
      items:rows.rows,
      page,
      limit,
      total,
      total_pages:Math.ceil(total/limit)
    };
  }
}

@Controller('partners')
@UseGuards(AuthenticationGuard,PermissionGuard)
export class PartnersController {
  constructor(private readonly s: PartnersService) {}

  @Get()
  @RequirePermissions('partner.view')
  list(@Req() r: any,@Query() q: any) {
    actor(r);
    return this.s.list(q);
  }

  @Get(':id/stations')
  @RequirePermissions('partner.view')
  stations(
    @Req() r: any,
    @Param('id',ParseUUIDPipe) id: string,
    @Query() q: any
  ) {
    actor(r);
    return this.s.stations(id,q);
  }

  @Get(':id')
  @RequirePermissions('partner.view')
  detail(
    @Req() r: any,
    @Param('id',ParseUUIDPipe) id: string
  ) {
    actor(r);
    return this.s.detail(id);
  }

  @Post()
  @RequirePermissions('partner.create')
  create(@Req() r: any,@Body() b: any) {
    return this.s.create(actor(r),b);
  }

  @Patch(':id/status')
  @RequirePermissions('partner.status')
  status(
    @Req() r: any,
    @Param('id',ParseUUIDPipe) id: string,
    @Body() b: any
  ) {
    return this.s.status(id,actor(r),b);
  }

  @Patch(':id')
  @RequirePermissions('partner.update')
  update(
    @Req() r: any,
    @Param('id',ParseUUIDPipe) id: string,
    @Body() b: any
  ) {
    return this.s.update(id,actor(r),b);
  }
}