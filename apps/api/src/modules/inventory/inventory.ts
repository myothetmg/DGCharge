import { ConflictException as TariffLegacyConflictException } from '@nestjs/common';
import {
    createHmac as ocppCredentialHmac,
    randomUUID as ocppCredentialUUID,
    randomBytes as ocppCredentialRandom
} from 'node:crypto';

import {
    hash as ocppCredentialHash,
    argon2id as ocppCredentialArgon2id
} from 'argon2';

import {
    Header as OcppCredentialHeader,
    BadRequestException as OcppCredentialBadRequest,
    ForbiddenException as OcppCredentialForbidden,
    NotFoundException as OcppCredentialNotFound,
    ConflictException as OcppCredentialConflict,
    ServiceUnavailableException as OcppCredentialUnavailable
} from '@nestjs/common';

// DGCHARGE_LEGACY_WRITE_PROTECTION_V1
import {
    createHmac as editChargerHmac,
    randomUUID as editChargerRandomUUID
} from 'node:crypto';

import {
    BadRequestException as EditChargerBadRequest,
    ForbiddenException as EditChargerForbidden,
    NotFoundException as EditChargerNotFound,
    ConflictException as EditChargerConflict,
    ServiceUnavailableException as EditChargerUnavailable
} from '@nestjs/common';

import { Controller, Get, Post, Patch, Delete, Body, Query, Param, Req, UseGuards, Injectable, ForbiddenException, BadRequestException, NotFoundException, ConflictException, ParseUUIDPipe } from '@nestjs/common';
import { AuthenticationGuard, PermissionGuard, RequirePermissions } from '../auth/guards';
import { Database } from '../../core/database';
const staffActor=(r:any)=>{if(r.identity?.account_type!=='application_user'||!r.identity.id)throw new ForbiddenException();return String(r.identity.id);};
const str=(v:unknown,n:number)=>{if(typeof v!=='string'||!v.trim()||v.length>n)throw new BadRequestException('Invalid text field');return v.trim();};
const uuid=(v:unknown)=>{const x=str(v,36);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x))throw new BadRequestException('Invalid UUID');return x;};
const num=(v:unknown,min:number,max:number)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)throw new BadRequestException('Invalid number');return v;};
const integer=(v:unknown)=>{const n=num(v,1,2147483647);if(!Number.isInteger(n))throw new BadRequestException('Invalid integer');return n;};
const choice=(v:unknown,options:string[])=>{const x=str(v,50);if(!options.includes(x))throw new BadRequestException('Invalid option');return x;};
const configs={stations:{fields:'id,station_code,station_name,ownership_type,partner_id,status,description,address_line,city,region,postal_code,country_code,ST_Y(location::geometry) AS latitude,ST_X(location::geometry) AS longitude',search:'station_code,station_name',filter:'deleted_at IS NULL'},chargers:{fields:'id,station_id,charger_code,charger_name,ocpp_version,max_power_kw,vendor,model,serial_number,manual_status',search:'charger_code,charger_name',filter:'deleted_at IS NULL'},evses:{fields:'id,charger_id,evse_number,status',search:'evse_number',filter:'TRUE'},connectors:{fields:'id,charger_id,connector_number,connector_type,power_type,max_power_kw,ocpp_connector_id,(SELECT evse_id FROM evse_connector_mappings m WHERE m.connector_id=connectors.id) AS evse_id,(SELECT evse_connector_number FROM evse_connector_mappings m WHERE m.connector_id=connectors.id) AS evse_connector_number',search:'connector_type,connector_number',filter:'TRUE'},tariffs:{fields:'id,tariff_code,tariff_name,currency_code,price_per_kwh,status,description',search:'tariff_code,tariff_name',filter:'TRUE'}};
type Kind=keyof typeof configs;
@Injectable()
export class InventoryService {

    // DGCHARGE_OCPP_CREDENTIAL_API_V1

    async ocppCredentialOperation(
        r: any,
        id: string,
        operation: 'view' | 'classify' | 'generate' | 'rotate' | 'revoke',
        body?: any
    ) {
        const identity = r.identity;

        const uuidPattern =
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

        const actor = String(identity?.id ?? '').toLowerCase();
        const sid = String(identity?.sid ?? '').toLowerCase();
        const target = String(id ?? '').toLowerCase();

        if (
            identity?.account_type !== 'application_user' ||
            !uuidPattern.test(actor) ||
            !uuidPattern.test(sid)
        ) {
            throw new OcppCredentialForbidden();
        }

        if (!uuidPattern.test(target)) {
            throw new OcppCredentialBadRequest('Invalid charger ID');
        }

        const operationPermission = {
            view: 'ocpp.credential.view',
            classify: 'ocpp.identity.update',
            generate: 'ocpp.credential.generate',
            rotate: 'ocpp.credential.rotate',
            revoke: 'ocpp.credential.revoke'
        }[operation];

        const requiredPermissions = [
            'charger.view',
            'ocpp.identity.view',
            'ocpp.credential.view',
            operationPermission
        ];

        if (
            !Array.isArray(identity.permissions) ||
            !requiredPermissions.every(
                permission => identity.permissions.includes(permission)
            )
        ) {
            throw new OcppCredentialForbidden();
        }

        const payload: Record<string, unknown> = {
            operation
        };

        if (operation !== 'view') {
            if (
                !body ||
                typeof body !== 'object' ||
                Array.isArray(body)
            ) {
                throw new OcppCredentialBadRequest('Invalid request');
            }

            const fields = operation === 'classify'
                ? ['device_type', 'expected_revision', 'confirm']
                : ['expected_revision', 'confirm'];

            if (
                Object.keys(body).length !== fields.length ||
                !fields.every(
                    field => Object.prototype.hasOwnProperty.call(body, field)
                ) ||
                body.confirm !== true ||
                typeof body.expected_revision !== 'string' ||
                !/^[a-f0-9]{64}$/.test(body.expected_revision)
            ) {
                throw new OcppCredentialBadRequest(
                    'Valid revision and explicit confirmation required'
                );
            }

            payload.expected_revision = body.expected_revision;

            if (operation === 'classify') {
                if (!['physical', 'simulator'].includes(body.device_type)) {
                    throw new OcppCredentialBadRequest('Invalid device type');
                }

                payload.device_type = body.device_type;
            }
        }

        const keyHex = process.env.IAM_SIGNING_KEY_HEX ?? '';

        if (!/^[a-f0-9]{64}$/i.test(keyHex)) {
            throw new OcppCredentialUnavailable(
                'Credential service unavailable'
            );
        }

        const key = Buffer.from(keyHex, 'hex');
        let password: string | undefined;

        try {
            if (operation === 'generate' || operation === 'rotate') {
                password = ocppCredentialRandom(32).toString('base64url');

                payload.password_hash = await ocppCredentialHash(
                    password,
                    {
                        type: ocppCredentialArgon2id,
                        memoryCost: 65536,
                        timeCost: 3,
                        parallelism: 1,
                        hashLength: 32
                    }
                );
            }

            const result = await this.db.transaction(async client => {
                const payloadJson = JSON.stringify(payload);

                const canonical = await client.query(
                    `SELECT
                        floor(
                            extract(epoch FROM clock_timestamp())
                        )::bigint + 25 AS exp,
                        encode(
                            extensions.digest(
                                convert_to(($1::jsonb)::text, 'UTF8'),
                                'sha256'
                            ),
                            'hex'
                        ) AS payload_hash`,
                    [payloadJson]
                );

                const exp = String(canonical.rows[0]?.exp ?? '');
                const payloadHash = String(
                    canonical.rows[0]?.payload_hash ?? ''
                );

                if (
                    !/^[0-9]+$/.test(exp) ||
                    !/^[a-f0-9]{64}$/.test(payloadHash)
                ) {
                    throw new OcppCredentialUnavailable(
                        'Credential service unavailable'
                    );
                }

                const nonce = ocppCredentialUUID();

                const message = [
                    'inventory:ocpp.credential',
                    actor,
                    sid,
                    exp,
                    nonce,
                    target,
                    payloadHash
                ].join('|');

                const signature = ocppCredentialHmac('sha256', key)
                    .update(message, 'utf8')
                    .digest('hex');

                const response = await client.query(
                    `SELECT public.dg_ocpp_credential_signed(
                        $1::uuid,
                        $2::uuid,
                        $3::bigint,
                        $4::text,
                        $5::uuid,
                        $6::uuid,
                        $7::jsonb
                    ) AS result`,
                    [
                        actor,
                        sid,
                        exp,
                        signature,
                        nonce,
                        target,
                        payloadJson
                    ]
                );

                const data = response.rows[0]?.result;

                if (
                    !data ||
                    data.charger_id !== target ||
                    !uuidPattern.test(String(data.ocpp_charger_id ?? '')) ||
                    typeof data.identity !== 'string' ||
                    !['unclassified', 'physical', 'simulator']
                        .includes(data.device_type) ||
                    typeof data.active_credential !== 'boolean' ||
                    !Number.isSafeInteger(data.last_version) ||
                    data.last_version < 0 ||
                    typeof data.revision !== 'string' ||
                    !/^[a-f0-9]{64}$/.test(data.revision) ||
                    (
                        data.active_credential &&
                        (
                            !Number.isSafeInteger(data.active_version) ||
                            data.active_version !== data.last_version ||
                            data.active_version < 1
                        )
                    ) ||
                    (
                        !data.active_credential &&
                        data.active_version !== null
                    )
                ) {
                    throw new OcppCredentialUnavailable(
                        'Invalid credential service response'
                    );
                }

                if (
                    (
                        (operation === 'generate' || operation === 'rotate') &&
                        !data.active_credential
                    ) ||
                    (
                        operation === 'revoke' &&
                        data.active_credential
                    ) ||
                    (
                        operation === 'classify' &&
                        data.device_type !== payload.device_type
                    )
                ) {
                    throw new OcppCredentialUnavailable(
                        'Unexpected credential state'
                    );
                }

                // Explicit response allowlist.
                // Never forward arbitrary database fields.

                return {
                    charger_id: data.charger_id,
                    ocpp_charger_id: data.ocpp_charger_id,
                    identity: data.identity,
                    device_type: data.device_type,
                    manual_status: data.manual_status,
                    connection_status: data.connection_status,
                    active_credential: data.active_credential,
                    active_version: data.active_version,
                    last_version: data.last_version,
                    revision: data.revision
                };
            });

            if (password !== undefined) {
                return {
                    ...result,
                    username: result.identity,
                    password,
                    password_display_once: true
                };
            }

            return result;

        } catch (error: any) {
            if (
                error instanceof OcppCredentialBadRequest ||
                error instanceof OcppCredentialForbidden ||
                error instanceof OcppCredentialNotFound ||
                error instanceof OcppCredentialConflict ||
                error instanceof OcppCredentialUnavailable
            ) {
                throw error;
            }

            switch (error?.code) {
                case '42501':
                    throw new OcppCredentialForbidden();

                case '22023':
                case '22P02':
                    throw new OcppCredentialBadRequest(
                        'Invalid credential request'
                    );

                case 'P0002':
                    throw new OcppCredentialNotFound(
                        'Charger or OCPP identity not found'
                    );

                case '40001':
                case '55000':
                case '23505':
                case '23503':
                    throw new OcppCredentialConflict(
                        'Credential operation conflicts with current charger state'
                    );

                default:
                    throw new OcppCredentialUnavailable(
                        'Credential operation unavailable'
                    );
            }
        } finally {
            key.fill(0);
            delete payload.password_hash;
            password = undefined;
        }
    }

 constructor(private readonly db:Database){}
 async list(k:Kind,q:any){if(k==='stations')return this.listStations(q);if(k==='chargers')return this.listChargers(q);const c=configs[k],page=Number(q.page??1),limit=Number(q.limit??20);if(!Number.isInteger(page)||page<1||page>1000000||!Number.isInteger(limit)||limit<1||limit>100)throw new BadRequestException('Invalid pagination');const search=typeof q.search==='string'?q.search.slice(0,200):'';const w=c.filter+` AND concat_ws(' ',${c.search}) ILIKE '%'||$1||'%'`;const n=await this.db.query(`SELECT count(*)::int AS total FROM ${k} WHERE ${w}`,[search]);const r=await this.db.query(`SELECT ${c.fields} FROM ${k} WHERE ${w} ORDER BY id LIMIT $2 OFFSET $3`,[search,limit,(page-1)*limit]);return {items:r.rows,page,limit,total:n.rows[0].total,total_pages:Math.ceil(n.rows[0].total/limit)};}
 async chargerConfigurationSnapshot(client:any,id:string){
    const result=await client.query(`
        SELECT jsonb_build_object(
            'id',ch.id,
            'station_id',ch.station_id,
            'charger_code',ch.charger_code,
            'charger_name',ch.charger_name,
            'vendor',ch.vendor,
            'model',ch.model,
            'serial_number',ch.serial_number,
            'installed_at',ch.installed_at,
            'max_power_kw',ch.max_power_kw,
            'manual_status',ch.manual_status,
            'ocpp_version',ch.ocpp_version,
            'expected_updated_at',ch.updated_at,
            'ocpp_identity',(
                SELECT o.identity
                FROM public.ocpp_chargers o
                WHERE o.charger_id=ch.id
            ),
            'connection_status',(
                SELECT o.connection_status
                FROM public.ocpp_chargers o
                WHERE o.charger_id=ch.id
            ),
            'evses',(
                SELECT coalesce(
                    jsonb_agg(
                        jsonb_build_object(
                            'id',e.id,
                            'evse_number',e.evse_number,
                            'connectors',(
                                SELECT coalesce(
                                    jsonb_agg(
                                        jsonb_build_object(
                                            'id',c.id,
                                            'connector_number',
                                                c.connector_number,
                                            'evse_connector_number',
                                                m.evse_connector_number,
                                            'connector_type',
                                                c.connector_type,
                                            'power_type',
                                                c.power_type,
                                            'max_power_kw',
                                                c.max_power_kw,
                                            'ocpp_connector_id',
                                                c.ocpp_connector_id
                                        )
                                        ORDER BY c.connector_number
                                    ),
                                    '[]'::jsonb
                                )
                                FROM public.connectors c
                                JOIN public.evse_connector_mappings m
                                  ON m.connector_id=c.id
                                WHERE m.evse_id=e.id
                                  AND c.charger_id=ch.id
                            )
                        )
                        ORDER BY e.evse_number
                    ),
                    '[]'::jsonb
                )
                FROM public.evses e
                WHERE e.charger_id=ch.id
            )
        ) AS configuration
        FROM public.chargers ch
        WHERE ch.id=$1
          AND ch.deleted_at IS NULL
    `,[id]);

    if(!result.rows.length){
        throw new EditChargerNotFound('Charger not found');
    }

    const configuration=result.rows[0].configuration;

    const integrity=await client.query(`
        SELECT
            (
                SELECT count(*)
                FROM public.connectors
                WHERE charger_id=$1
            )=(
                SELECT count(*)
                FROM public.evse_connector_mappings
                WHERE charger_id=$1
            ) AS mapping_complete
    `,[id]);

    const revision=await client.query(`
        SELECT encode(
            pg_catalog.sha256(convert_to($1::jsonb::text,'UTF8')),
            'hex'
        ) AS hash
    `,[JSON.stringify(configuration)]);

    return {
        ...configuration,
        configuration_hash:revision.rows[0].hash,
        mapping_complete:integrity.rows[0].mapping_complete
    };
 }

 async editableChargerConfiguration(id:string){
    return this.db.transaction(async(client:any)=>{
        await client.query(
            'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY'
        );

        return this.chargerConfigurationSnapshot(client,id);
    });
 }

 // DGCHARGE_SIGNED_STATUS_API_V1

 // DGCHARGE_ACTIVITY_API_V1

 async chargerActivity(r:any,id:string,q:any){

    staffActor(r);

    const requiredPermissions=[
        'charger.view',
        'charger.audit.view',
        'evse.view',
        'connector.view'
    ];

    if(
        r.identity?.account_type!=='application_user' ||
        !Array.isArray(r.identity?.permissions) ||
        !requiredPermissions.every(
            p=>r.identity.permissions.includes(p)
        )
    ){
        throw new ForbiddenException();
    }

    id=uuid(id).toLowerCase();

    const allowedQuery=[
        'page','limit','type','from','to'
    ];

    if(
        !q ||
        typeof q!=='object' ||
        Array.isArray(q) ||
        Object.keys(q).some(
            k=>!allowedQuery.includes(k)
        )
    ){
        throw new BadRequestException(
            'Unsupported activity query'
        );
    }

    const positiveInteger=(
        value:unknown,
        fallback:number,
        max:number
    ):number=>{
        if(value===undefined)return fallback;

        if(
            typeof value!=='string' ||
            !/^[1-9]\d{0,6}$/.test(value)
        ){
            throw new BadRequestException(
                'Invalid pagination'
            );
        }

        const n=Number(value);

        if(
            !Number.isSafeInteger(n) ||
            n<1 ||
            n>max
        ){
            throw new BadRequestException(
                'Invalid pagination'
            );
        }

        return n;
    };

    const page=positiveInteger(q.page,1,1000000);
    const limit=positiveInteger(q.limit,20,100);

    const type=q.type===undefined?'all':q.type;

    if(
        typeof type!=='string' ||
        !['all','metadata','hardware','status'].includes(type)
    ){
        throw new BadRequestException(
            'Invalid activity type'
        );
    }

    const validDate=(value:unknown):string|null=>{
        if(value===undefined)return null;

        if(
            typeof value!=='string' ||
            !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
            value.slice(0,4)==='0000'
        ){
            throw new BadRequestException(
                'Date must use YYYY-MM-DD'
            );
        }

        const d=new Date(value+'T00:00:00.000Z');

        if(
            !Number.isFinite(d.getTime()) ||
            d.toISOString().slice(0,10)!==value
        ){
            throw new BadRequestException(
                'Invalid activity date'
            );
        }

        return value;
    };

    const from=validDate(q.from);
    const to=validDate(q.to);

    if(from&&to&&from>to){
        throw new BadRequestException(
            'Invalid activity date range'
        );
    }

    type ActivityValue=string|number|boolean|null;

    type ActivityChange={
        field:string;
        previous:ActivityValue;
        current:ActivityValue;
        entity_type?:string;
        entity_id?:string;
        operation?:'added'|'removed'|'modified';
    };

    const asObject=(
        value:unknown
    ):Record<string,unknown>=>{
        if(
            value===null ||
            typeof value!=='object' ||
            Array.isArray(value)
        ){
            throw new EditChargerUnavailable(
                'Activity history unavailable'
            );
        }

        return value as Record<string,unknown>;
    };

    const scalar=(
        value:unknown
    ):ActivityValue=>{
        if(value===null||value===undefined)return null;

        if(typeof value==='string'&&value.length<=2000){
            return value;
        }

        if(
            typeof value==='number' &&
            Number.isFinite(value)
        ){
            return value;
        }

        if(typeof value==='boolean'){
            return value;
        }

        throw new EditChargerUnavailable(
            'Activity history unavailable'
        );
    };

    const uuidPattern=
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    const metadataFields=[
        'charger_name',
        'vendor',
        'model',
        'serial_number',
        'installed_at',
        'max_power_kw'
    ];

    const hardwareSpecs=[
        {
            key:'evses',
            entity:'evse',
            identity:'id',
            fields:['evse_number']
        },
        {
            key:'connectors',
            entity:'connector',
            identity:'id',
            fields:[
                'connector_number',
                'connector_type',
                'power_type',
                'max_power_kw',
                'ocpp_connector_id'
            ]
        },
        {
            key:'mappings',
            entity:'mapping',
            identity:'connector_id',
            fields:[
                'evse_id',
                'evse_connector_number'
            ]
        }
    ];

    const compareHardware=(
        oldData:Record<string,unknown>,
        newData:Record<string,unknown>
    ):ActivityChange[]=>{

        const changes:ActivityChange[]=[];

        for(const spec of hardwareSpecs){

            const indexRows=(
                value:unknown
            ):Map<string,Record<string,unknown>>=>{

                if(!Array.isArray(value)){
                    throw new EditChargerUnavailable(
                        'Activity history unavailable'
                    );
                }

                const indexed=
                    new Map<string,Record<string,unknown>>();

                for(const item of value){

                    const row=asObject(item);
                    const rawKey=row[spec.identity];

                    if(
                        typeof rawKey!=='string' ||
                        !uuidPattern.test(rawKey)
                    ){
                        throw new EditChargerUnavailable(
                            'Activity history unavailable'
                        );
                    }

                    const key=rawKey.toLowerCase();

                    if(indexed.has(key)){
                        throw new EditChargerUnavailable(
                            'Activity history unavailable'
                        );
                    }

                    indexed.set(key,row);
                }

                return indexed;
            };

            const before=indexRows(oldData[spec.key]);
            const after=indexRows(newData[spec.key]);

            const ids=[
                ...new Set([
                    ...before.keys(),
                    ...after.keys()
                ])
            ].sort();

            for(const entityId of ids){

                const previous=before.get(entityId);
                const current=after.get(entityId);

                const operation:
                    'added'|'removed'|'modified'=
                    !previous?'added':
                    !current?'removed':'modified';

                if(operation!=='modified'){
                    changes.push({
                        field:'existence',
                        entity_type:spec.entity,
                        entity_id:entityId,
                        operation,
                        previous:previous?'present':null,
                        current:current?'present':null
                    });
                }

                for(const field of spec.fields){

                    const a=scalar(previous?.[field]);
                    const b=scalar(current?.[field]);

                    if(a!==b){
                        changes.push({
                            field,
                            entity_type:spec.entity,
                            entity_id:entityId,
                            operation,
                            previous:a,
                            current:b
                        });
                    }
                }
            }
        }

        return changes;
    };

    return this.db.transaction(async client=>{

        await client.query(
            'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY'
        );

        await client.query(
            "SET LOCAL TIME ZONE 'UTC'"
        );

        const exists=await client.query(`
            SELECT c.id
            FROM public.chargers c
            JOIN public.stations s
                ON s.id=c.station_id
            WHERE c.id=$1::uuid
            AND c.deleted_at IS NULL
            AND s.deleted_at IS NULL
        `,[id]);

        if(exists.rows.length!==1){
            throw new NotFoundException(
                'Charger not found'
            );
        }

        const baseWhere=`
            a.entity_type='chargers'
            AND a.entity_id=$1::uuid
            AND a.action IN (
                'chargers.metadata.update',
                'chargers.hardware.update',
                'chargers.status.update'
            )
            AND (
                $2::date IS NULL
                OR a.created_at >= (
                    $2::date::timestamp
                    AT TIME ZONE 'Asia/Yangon'
                )
            )
            AND (
                $3::date IS NULL
                OR a.created_at < (
                    ($3::date+1)::timestamp
                    AT TIME ZONE 'Asia/Yangon'
                )
            )
        `;

        const summaryResult=await client.query(`
            SELECT
                count(*) FILTER (
                    WHERE a.action='chargers.metadata.update'
                )::int AS metadata,
                count(*) FILTER (
                    WHERE a.action='chargers.hardware.update'
                )::int AS hardware,
                count(*) FILTER (
                    WHERE a.action='chargers.status.update'
                )::int AS status,
                count(*)::int AS total
            FROM public.audit_logs a
            WHERE ${baseWhere}
        `,[id,from,to]);

        const summary=summaryResult.rows[0];

        const total:number=
            type==='all'?summary.total:
            type==='metadata'?summary.metadata:
            type==='hardware'?summary.hardware:
            summary.status;

        const result=await client.query(`
            SELECT
                a.id,
                a.action,
                u.username AS actor_username,
                to_jsonb(a.created_at) #>> '{}'
                    AS created_at,
                a.old_values,
                a.new_values
            FROM public.audit_logs a
            LEFT JOIN public.users u
                ON u.id=a.actor_user_id
            WHERE ${baseWhere}
            AND (
                $4::text='all'
                OR a.action=(
                    'chargers.'||$4::text||'.update'
                )
            )
            ORDER BY
                a.created_at DESC NULLS LAST,
                a.id DESC
            LIMIT $5
            OFFSET $6
        `,[
            id,
            from,
            to,
            type,
            limit,
            (page-1)*limit
        ]);

        const items=result.rows.map(row=>{

            const activityType=
                row.action==='chargers.metadata.update'
                    ?'metadata':
                row.action==='chargers.hardware.update'
                    ?'hardware':
                    'status';

            const before=asObject(row.old_values);
            const after=asObject(row.new_values);

            let changes:ActivityChange[]=[];

            if(activityType==='hardware'){

                changes=compareHardware(before,after);

            }else{

                const fields=
                    activityType==='status'
                        ?['manual_status']
                        :metadataFields;

                for(const field of fields){

                    const previous=scalar(before[field]);
                    const current=scalar(after[field]);

                    if(previous!==current){
                        changes.push({
                            field,
                            previous,
                            current
                        });
                    }
                }
            }

            return {
                id:row.id,
                type:activityType,
                action:row.action,
                actor:{
                    username:scalar(row.actor_username)
                },
                created_at:row.created_at,
                changes
            };
        });

        return {
            items,
            pagination:{
                page,
                limit,
                total,
                total_pages:Math.ceil(total/limit)
            },
            summary
        };
    });
 }

 async chargerStatusSnapshot(id:string){
    const result=await this.db.query(`
        SELECT
            c.id,
            c.charger_code,
            c.manual_status,
            c.ocpp_version,
            to_jsonb(c.updated_at) #>> '{}' AS expected_updated_at,
            o.connection_status,
            o.registration_status,
            EXISTS (
                SELECT 1
                FROM public.charging_sessions s
                WHERE s.charger_id=c.id
                AND lower(s.session_status) IN (
                    'starting',
                    'preparing',
                    'charging',
                    'suspended',
                    'finishing'
                )
            ) AS has_active_session,
            EXISTS (
                SELECT 1
                FROM public.reservations r
                WHERE r.charger_id=c.id
                AND lower(r.reservation_status) IN (
                    'pending',
                    'confirmed',
                    'arrived',
                    'charging'
                )
            ) AS has_active_reservation
        FROM public.chargers c
        LEFT JOIN public.ocpp_chargers o
            ON o.charger_id=c.id
        WHERE c.id=$1
        AND c.deleted_at IS NULL
    `,[id]);

    if(result.rows.length!==1){
        throw new EditChargerNotFound('Charger not found');
    }

    return result.rows[0];
 }

 async setChargerStatusSigned(r:any,id:string,b:any){
    const actor=staffActor(r);
    const identity=r.identity;

    if(identity?.account_type!=='application_user'){
        throw new EditChargerForbidden(
            'Staff account required'
        );
    }

    const sid=String(identity?.sid??'');

    const uuidPattern=
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if(!uuidPattern.test(actor)||
       !uuidPattern.test(sid)||
       !uuidPattern.test(id)){
        throw new EditChargerForbidden(
            'Invalid account session'
        );
    }

    const permissions=new Set<string>(
        Array.isArray(identity.permissions)
            ? identity.permissions
            : []
    );

    if(!permissions.has('charger.view')||
       !permissions.has('charger.update')){
        throw new EditChargerForbidden(
            'Charger status permission denied'
        );
    }

    if(!b||
       typeof b!=='object'||
       Array.isArray(b)||
       Object.keys(b).sort().join(',')!==
           'confirm,expected_updated_at,manual_status'){
        throw new EditChargerBadRequest(
            'Invalid status request'
        );
    }

    if(b.confirm!==true){
        throw new EditChargerBadRequest(
            'Confirmation required'
        );
    }

    if(typeof b.manual_status!=='string'||
       !['enabled','disabled','maintenance']
           .includes(b.manual_status)){
        throw new EditChargerBadRequest(
            'Invalid manual status'
        );
    }

    if(typeof b.expected_updated_at!=='string'||
       b.expected_updated_at.length>64||
       !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/
           .test(b.expected_updated_at)){
        throw new EditChargerBadRequest(
            'Valid status revision required'
        );
    }

    const keyHex=process.env.IAM_SIGNING_KEY_HEX??'';

    if(!/^[a-fA-F0-9]{64}$/.test(keyHex)){
        throw new EditChargerUnavailable(
            'Status signing unavailable'
        );
    }

    const key=Buffer.from(keyHex,'hex');

    try{
        return await this.db.transaction(
            async(client:any)=>{

            const payload={
                manual_status:b.manual_status,
                expected_updated_at:b.expected_updated_at
            };

            const canonical=await client.query(`
                SELECT
                    encode(
                        pg_catalog.sha256(convert_to($1::jsonb::text,'UTF8')),
                        'hex'
                    ) AS hash,
                    floor(
                        extract(epoch FROM clock_timestamp())
                    )::bigint+25 AS expiry
            `,[JSON.stringify(payload)]);

            const hash=String(canonical.rows[0]?.hash??'');
            const exp=String(canonical.rows[0]?.expiry??'');

            if(!/^[a-f0-9]{64}$/.test(hash)||
               !/^\d+$/.test(exp)){
                throw new EditChargerUnavailable(
                    'Status signing unavailable'
                );
            }

            const nonce=editChargerRandomUUID();

            const message=[
                'inventory:charger.status',
                actor.toLowerCase(),
                sid.toLowerCase(),
                exp,
                nonce,
                id.toLowerCase(),
                hash
            ].join('|');

            const signature=editChargerHmac(
                'sha256',
                key
            ).update(message).digest('hex');

            const response=await client.query(`
                SELECT public.dg_charger_status_signed(
                    $1::uuid,
                    $2::uuid,
                    $3::bigint,
                    $4::text,
                    $5::uuid,
                    $6::uuid,
                    $7::jsonb
                ) AS result
            `,[
                actor,
                sid,
                exp,
                signature,
                nonce,
                id,
                JSON.stringify(payload)
            ]);

            const result=response.rows[0]?.result;

            if(!result||
               result.id!==id.toLowerCase()||
               result.charger?.manual_status!==b.manual_status||
               typeof result.updated_at!=='string'){
                throw new EditChargerUnavailable(
                    'Invalid status operation result'
                );
            }

            return {
                id:result.id,
                manual_status:result.charger.manual_status,
                expected_updated_at:result.updated_at,
                charger:result.charger
            };
        });

    }catch(e){

        const code=String((e as any)?.code??'');

        if(code==='42501'){
            throw new EditChargerForbidden(
                'Status authorization denied'
            );
        }

        if([
            '22023',
            '22P02',
            '22007',
            '22008',
            '23514'
        ].includes(code)){
            throw new EditChargerBadRequest(
                'Invalid status request'
            );
        }

        if(code==='P0002'){
            throw new EditChargerNotFound(
                'Charger not found'
            );
        }

        if(code==='40001'){
            throw new EditChargerConflict(
                'Charger changed. Refresh and try again.'
            );
        }

        if(code==='55000'){

            const reason=String((e as any)?.message??'');

            const allowedReasons=[
                'Invalid existing charger status',
                'Charger status unchanged',
                'Active charging session exists',
                'Active reservation exists',
                'Unsupported OCPP protocol',
                'OCPP identity or protocol invalid',
                'Hardware configuration incomplete',
                'EVSE without connectors',
                'Connector mapping incomplete',
                'Invalid connector configuration',
                'Invalid OCPP 1.6J connector IDs',
                'Invalid OCPP 2.0.1 mapping'
            ];

            throw new EditChargerConflict(
                allowedReasons.includes(reason)
                    ? reason
                    : 'Status transition blocked'
            );
        }

        if(['23503','23505'].includes(code)){
            throw new EditChargerConflict(
                'Status operation conflict'
            );
        }

        if(['55P03','57014','40P01'].includes(code)){
            throw new EditChargerUnavailable(
                'Charger busy. Try again.'
            );
        }

        throw e;

    }finally{
        key.fill(0);
    }
 }

 async editChargerConfiguration(r:any,id:string,b:any){
    const actor=staffActor(r);
    const identity=r.identity;

    if(identity?.account_type!=='application_user'){
        throw new EditChargerForbidden('Staff account required');
    }

    const sid=String(identity?.sid??'');

    const uuidPattern=
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if(!uuidPattern.test(actor)||!uuidPattern.test(sid)){
        throw new EditChargerForbidden('Invalid account session');
    }

    const object=(v:any)=>
        v!==null&&typeof v==='object'&&!Array.isArray(v);

    if(!object(b)){
        throw new EditChargerBadRequest('Invalid configuration');
    }

    if(Object.keys(b).some(k=>![
        'configuration_hash',
        'metadata',
        'evses'
    ].includes(k))){
        throw new EditChargerBadRequest('Unsupported configuration field');
    }

    if(typeof b.configuration_hash!=='string'||
       !/^[a-f0-9]{64}$/.test(b.configuration_hash)){
        throw new EditChargerBadRequest('Configuration revision required');
    }

    const hasMetadata=Object.prototype.hasOwnProperty.call(b,'metadata');
    const hasHardware=Object.prototype.hasOwnProperty.call(b,'evses');

    if(!hasMetadata&&!hasHardware){
        throw new EditChargerBadRequest('No configuration changes');
    }

    if(hasMetadata&&!object(b.metadata)){
        throw new EditChargerBadRequest('Invalid metadata');
    }

    if(hasHardware&&(
        !Array.isArray(b.evses)||
        b.evses.length<1||
        b.evses.length>64
    )){
        throw new EditChargerBadRequest('Invalid EVSE configuration');
    }

    if(Buffer.byteLength(JSON.stringify(b),'utf8')>131072){
        throw new EditChargerBadRequest('Configuration too large');
    }

    const keyHex=process.env.IAM_SIGNING_KEY_HEX??'';

    if(!/^[a-fA-F0-9]{64}$/.test(keyHex)){
        throw new EditChargerUnavailable('Configuration signing unavailable');
    }

    const key=Buffer.from(keyHex,'hex');

    try{
        return await this.db.transaction(async(client:any)=>{
            const locked=await client.query(`
                SELECT id
                FROM public.chargers
                WHERE id=$1
                  AND deleted_at IS NULL
                FOR UPDATE
            `,[id]);

            if(!locked.rows.length){
                throw new EditChargerNotFound('Charger not found');
            }

            const current=
                await this.chargerConfigurationSnapshot(client,id);

            if(current.configuration_hash!==b.configuration_hash){
                throw new EditChargerConflict(
                    'Configuration changed. Refresh and try again.'
                );
            }

            const permissions=new Set<string>(
                Array.isArray(identity.permissions)
                    ? identity.permissions
                    : []
            );

            if(!permissions.has('charger.update')){
                throw new EditChargerForbidden('Charger update denied');
            }

            if(hasHardware){
                if(!current.mapping_complete){
                    throw new EditChargerConflict(
                        'Existing hardware mapping is incomplete'
                    );
                }

                for(const p of ['evse.create','connector.create']){
                    if(!permissions.has(p)){
                        throw new EditChargerForbidden(
                            'Hardware permission denied'
                        );
                    }
                }

                const oldEvseIds=new Set<string>(
                    current.evses.map((e:any)=>String(e.id))
                );

                const oldConnectorIds=new Set<string>(
                    current.evses.flatMap((e:any)=>
                        e.connectors.map((c:any)=>String(c.id))
                    )
                );

                const nextEvseIds=new Set<string>();
                const nextConnectorIds=new Set<string>();

                let total=0;

                for(const e of b.evses){
                    if(!object(e)||!Array.isArray(e.connectors)||
                       e.connectors.length<1||e.connectors.length>32){
                        throw new EditChargerBadRequest(
                            'Invalid hardware configuration'
                        );
                    }

                    if(e.id!==null&&e.id!==undefined){
                        if(typeof e.id!=='string'||
                           !oldEvseIds.has(e.id)||
                           nextEvseIds.has(e.id)){
                            throw new EditChargerBadRequest(
                                'Invalid EVSE ID'
                            );
                        }

                        nextEvseIds.add(e.id);
                    }

                    for(const c of e.connectors){
                        total++;

                        if(total>128||!object(c)){
                            throw new EditChargerBadRequest(
                                'Invalid connector configuration'
                            );
                        }

                        if(c.id!==null&&c.id!==undefined){
                            if(typeof c.id!=='string'||
                               !oldConnectorIds.has(c.id)||
                               nextConnectorIds.has(c.id)){
                                throw new EditChargerBadRequest(
                                    'Invalid connector ID'
                                );
                            }

                            nextConnectorIds.add(c.id);
                        }
                    }
                }

                if([...oldEvseIds].some(x=>!nextEvseIds.has(x))&&
                   !permissions.has('evse.delete')){
                    throw new EditChargerForbidden('EVSE removal denied');
                }

                if([...oldConnectorIds].some(x=>!nextConnectorIds.has(x))&&
                   !permissions.has('connector.delete')){
                    throw new EditChargerForbidden(
                        'Connector removal denied'
                    );
                }
            }

            const allowedMetadata=[
                'charger_name',
                'vendor',
                'model',
                'serial_number',
                'installed_at',
                'max_power_kw'
            ];

            if(hasMetadata&&Object.keys(b.metadata).some(
                k=>!allowedMetadata.includes(k)
            )){
                throw new EditChargerBadRequest(
                    'Unsupported metadata field'
                );
            }

            const metadata:any={};

            for(const field of allowedMetadata){
                metadata[field]=hasMetadata&&
                    Object.prototype.hasOwnProperty.call(
                        b.metadata,field
                    )
                    ? b.metadata[field]
                    : current[field];
            }

            if(typeof metadata.max_power_kw!=='number'||
               !Number.isFinite(metadata.max_power_kw)||
               metadata.max_power_kw<=0||
               metadata.max_power_kw>9999999.999){
                throw new EditChargerBadRequest('Invalid charger power');
            }

            let revision=current.expected_updated_at;

            const executeSigned=async(
                kind:'metadata'|'hardware',
                payload:any
            )=>{
                const canonical=await client.query(`
                    SELECT encode(
                        pg_catalog.sha256(convert_to($1::jsonb::text,'UTF8')),
                        'hex'
                    ) AS hash
                `,[JSON.stringify(payload)]);

                const nonce=editChargerRandomUUID();
                const exp=Math.floor(Date.now()/1000)+25;

                const message=[
                    `inventory:charger.${kind}`,
                    actor.toLowerCase(),
                    sid.toLowerCase(),
                    exp,
                    nonce,
                    id.toLowerCase(),
                    canonical.rows[0].hash
                ].join('|');

                const sig=editChargerHmac('sha256',key)
                    .update(message,'utf8')
                    .digest('hex');

                const statement=kind==='metadata'
                    ? `SELECT public.dg_charger_metadata_signed(
                        $1::uuid,$2::uuid,$3::bigint,$4::text,
                        $5::uuid,$6::uuid,$7::jsonb
                       ) AS result`
                    : `SELECT public.dg_charger_hardware_signed(
                        $1::uuid,$2::uuid,$3::bigint,$4::text,
                        $5::uuid,$6::uuid,$7::jsonb
                       ) AS result`;

                const output=await client.query(statement,[
                    actor,
                    sid,
                    exp,
                    sig,
                    nonce,
                    id,
                    JSON.stringify(payload)
                ]);

                const result=output.rows[0]?.result;

                if(result?.id!==id.toLowerCase()||
                   typeof result.updated_at!=='string'){
                    throw new EditChargerConflict(
                        'Invalid configuration update result'
                    );
                }

                revision=result.updated_at;
            };

            const updateMetadata=async()=>{
                await executeSigned('metadata',{
                    ...metadata,
                    expected_updated_at:revision
                });
            };

            const updateHardware=async()=>{
                await executeSigned('hardware',{
                    expected_updated_at:revision,
                    evses:b.evses
                });
            };

            // Increase power before hardware update.
            // Reduce power after hardware update.

            if(hasMetadata&&hasHardware){
                if(metadata.max_power_kw>=Number(current.max_power_kw)){
                    await updateMetadata();
                    await updateHardware();
                }else{
                    await updateHardware();
                    await updateMetadata();
                }
            }else if(hasMetadata){
                await updateMetadata();
            }else{
                await updateHardware();
            }

            return this.chargerConfigurationSnapshot(client,id);
        });

    }catch(error:any){
        if(error?.getStatus){
            throw error;
        }

        switch(error?.code){
            case '42501':
                throw new EditChargerForbidden(
                    'Configuration authorization denied'
                );

            case '22023':
            case '22P02':
            case '22003':
            case '22007':
            case '22008':
            case '22001':
            case '23502':
            case '23514':
                throw new EditChargerBadRequest(
                    'Invalid configuration values'
                );

            case 'P0002':
                throw new EditChargerNotFound('Charger not found');

            case '23503':
            case '23505':
            case '55000':
            case '40001':
                throw new EditChargerConflict(
                    'Configuration conflict or protected hardware'
                );

            case '55P03':
            case '57014':
            case '40P01':
                throw new EditChargerUnavailable(
                    'Charger is busy. Try again.'
                );

            default:
                throw error;
        }
    }finally{
        key.fill(0);
    }
 }

 async configureCharger(actor:string,b:any){

  const validateKeys=(v:any,allowed:string[])=>{
   if(!v||typeof v!=='object'||Array.isArray(v))
    throw new BadRequestException('Invalid configuration');

   if(Object.keys(v).some(k=>!allowed.includes(k)))
    throw new BadRequestException('Unsupported configuration field');
  };

  validateKeys(b,[
   'station_id',
   'charger_code',
   'charger_name',
   'vendor',
   'model',
   'serial_number',
   'installed_at',
   'ocpp_version',
   'max_power_kw',
   'ocpp_identity',
   'evses'
  ]);

  const optionalText=(v:any,n:number)=>
   v==null||v===''?null:str(v,n);

  const powerValue=(v:any,max:number)=>{
   const n=num(v,0.001,max);

   if(Math.abs(n*1000-Math.round(n*1000))>0.00001)
    throw new BadRequestException(
     'Power supports up to three decimal places'
    );

   return n;
  };

  const station=uuid(b.station_id);
  const code=str(b.charger_code,100);
  const name=str(b.charger_name,150);

  const vendor=optionalText(b.vendor,150);
  const model=optionalText(b.model,150);
  const serial=optionalText(b.serial_number,150);

  const protocol=choice(
   b.ocpp_version,['1.6J','2.0.1']
  );

  const maxPower=powerValue(
   b.max_power_kw,9999999.999
  );

  const identity=str(b.ocpp_identity,150);

  if(!/^[A-Za-z0-9._-]+$/.test(identity))
   throw new BadRequestException('Invalid OCPP identity');

  let installed:string|null=null;

  if(b.installed_at!=null&&b.installed_at!==''){
   if(
    typeof b.installed_at!=='string'||
    !/^\d{4}-\d{2}-\d{2}$/.test(b.installed_at)||
    b.installed_at.startsWith('0000-')
   )throw new BadRequestException('Invalid installation date');

   const date=new Date(
    b.installed_at+'T00:00:00.000Z'
   );

   if(
    !Number.isFinite(date.getTime())||
    date.toISOString().slice(0,10)!==b.installed_at
   )throw new BadRequestException('Invalid installation date');

   installed=b.installed_at;
  }

  if(
   !Array.isArray(b.evses)||
   b.evses.length<1||
   b.evses.length>64
  )throw new BadRequestException(
   'Between 1 and 64 EVSEs required'
  );

  const evseNumbers=new Set<number>();
  const connectorNumbers=new Set<number>();
  const protocolIds=new Set<number>();

  let connectorCount=0;

  const evses=b.evses.map((e:any)=>{

   validateKeys(e,[
    'evse_number',
    'connectors'
   ]);

   const evseNumber=integer(e.evse_number);

   if(evseNumbers.has(evseNumber))
    throw new BadRequestException(
     'Duplicate EVSE number'
    );

   evseNumbers.add(evseNumber);

   if(
    !Array.isArray(e.connectors)||
    e.connectors.length<1||
    e.connectors.length>32
   )throw new BadRequestException(
    'Between 1 and 32 connectors per EVSE required'
   );

   const portNumbers=new Set<number>();

   const connectors=e.connectors.map((n:any)=>{

    validateKeys(n,[
     'connector_number',
     'connector_type',
     'power_type',
     'max_power_kw',
     'ocpp_connector_id',
     'evse_connector_number'
    ]);

    const connectorNumber=integer(n.connector_number);
    const port=integer(n.evse_connector_number);

    if(connectorNumbers.has(connectorNumber))
     throw new BadRequestException(
      'Duplicate connector number'
     );

    if(portNumbers.has(port))
     throw new BadRequestException(
      'Duplicate EVSE connector number'
     );

    connectorNumbers.add(connectorNumber);
    portNumbers.add(port);

    let protocolId:number|null=null;

    if(protocol==='1.6J'){
     protocolId=integer(n.ocpp_connector_id);

     if(protocolIds.has(protocolId))
      throw new BadRequestException(
       'Duplicate OCPP connector ID'
      );

     protocolIds.add(protocolId);
    }else if(n.ocpp_connector_id!=null){
     throw new BadRequestException(
      'OCPP 2.0.1 uses EVSE and connector numbers'
     );
    }

    connectorCount++;

    if(connectorCount>128)
     throw new BadRequestException(
      'Maximum 128 connectors per charger'
     );

    return {
     connector_number:connectorNumber,
     connector_type:str(n.connector_type,50),
     power_type:choice(n.power_type,['AC','DC']),
     max_power_kw:powerValue(n.max_power_kw,maxPower),
     ocpp_connector_id:protocolId,
     evse_connector_number:port
    };
   });

   return {
    evse_number:evseNumber,
    connectors
   };
  });

  try{
   return await this.db.transaction(async c=>{

    const stationRow=await c.query(`
     SELECT id
     FROM stations
     WHERE id=$1
      AND deleted_at IS NULL
     FOR SHARE
    `,[station]);

    if(!stationRow.rowCount)
     throw new BadRequestException('Station not found');

    const protocolRows=(await c.query(`
     SELECT id
     FROM ocpp_protocol_versions
     WHERE protocol_code=$1
      AND is_enabled=true
    `,[protocol])).rows;

    if(protocolRows.length!==1)
     throw new ConflictException('Protocol unavailable');

    const charger=(await c.query(`
     INSERT INTO chargers(
      station_id,
      charger_code,
      charger_name,
      vendor,
      model,
      serial_number,
      installed_at,
      ocpp_version,
      max_power_kw,
      manual_status
     )
     VALUES(
      $1,$2,$3,$4,$5,$6,$7,$8,$9,'disabled'
     )
     RETURNING *
    `,[
     station,code,name,vendor,model,serial,
     installed,protocol,maxPower
    ])).rows[0];

    const audit=async(
     entity:string,
     action:string,
     row:any
    )=>{
     await c.query(`
      INSERT INTO audit_logs(
       actor_user_id,
       action,
       entity_type,
       entity_id,
       new_values
      )
      VALUES($1,$2,$3,$4,$5)
     `,[
      actor,action,entity,row.id,
      JSON.stringify(row)
     ]);
    };

    await audit(
     'chargers','chargers.create',charger
    );

    const createdEvses:any[]=[];

    for(const e of evses){

     const evse=(await c.query(`
      INSERT INTO evses(
       charger_id,
       evse_number,
       status
      )
      VALUES($1,$2,'unknown')
      RETURNING *
     `,[
      charger.id,e.evse_number
     ])).rows[0];

     await audit(
      'evses','evses.create',evse
     );

     const createdConnectors:any[]=[];

     for(const n of e.connectors){

      const connector=(await c.query(`
       INSERT INTO connectors(
        charger_id,
        connector_number,
        connector_type,
        power_type,
        max_power_kw,
        ocpp_connector_id
       )
       VALUES($1,$2,$3,$4,$5,$6)
       RETURNING *
      `,[
       charger.id,
       n.connector_number,
       n.connector_type,
       n.power_type,
       n.max_power_kw,
       n.ocpp_connector_id
      ])).rows[0];

      const mapping=(await c.query(`
       INSERT INTO evse_connector_mappings(
        charger_id,
        evse_id,
        connector_id,
        evse_connector_number
       )
       VALUES($1,$2,$3,$4)
       RETURNING *
      `,[
       charger.id,
       evse.id,
       connector.id,
       n.evse_connector_number
      ])).rows[0];

      await audit(
       'connectors',
       'connectors.create',
       connector
      );

      await audit(
       'evse_connector_mappings',
       'evse_connector_mappings.create',
       mapping
      );

      createdConnectors.push({
       ...connector,
       evse_id:evse.id,
       evse_connector_number:
        mapping.evse_connector_number
      });
     }

     createdEvses.push({
      ...evse,
      connectors:createdConnectors
     });
    }

    const ocpp=(await c.query(`
     INSERT INTO ocpp_chargers(
      charger_id,
      identity,
      protocol_version_id,
      connection_status,
      registration_status
     )
     VALUES($1,$2,$3,'disconnected','pending')
     RETURNING *
    `,[
     charger.id,
     identity,
     protocolRows[0].id
    ])).rows[0];

    await audit(
     'ocpp_chargers',
     'ocpp_identity.create',
     ocpp
    );

    return {
     id:charger.id,
     charger,
     ocpp_identity:{
      ...ocpp,
      protocol_code:protocol
     },
     evses:createdEvses,
     summary:{
      evse_count:createdEvses.length,
      connector_count:connectorCount,
      mapped_connector_count:connectorCount,
      unmapped_connector_count:0
     }
    };
   });
  }catch(e){
   const errorCode=(e as any).code;

   if(errorCode==='23505')
    throw new ConflictException(
     'Duplicate charger code, serial number or OCPP identity'
    );

   if(['23503','23514','23502','22003','22001'].includes(errorCode))
    throw new BadRequestException(
     'Invalid hardware configuration'
    );

   if(['40P01','55P03','40001'].includes(errorCode))
    throw new ConflictException(
     'Configuration busy; retry later'
    );

   throw e;
  }
 }

 async listChargers(q:any){
  const page=Number(q.page??1);
  const limit=Number(q.limit??20);

  if(
   !Number.isInteger(page)||page<1||page>1000000||
   !Number.isInteger(limit)||limit<1||limit>100
  )throw new BadRequestException('Invalid pagination');

  const search=typeof q.search==='string'
   ?q.search.trim().slice(0,200):'';

  const status=q.status==null||q.status===''
   ?null:choice(q.status,['enabled','disabled','maintenance']);

  const station=q.station_id==null||q.station_id===''
   ?null:uuid(q.station_id);

  const protocol=q.ocpp_version==null||q.ocpp_version===''
   ?null:choice(q.ocpp_version,['1.6J','2.0.1']);

  const where=`
   c.deleted_at IS NULL
   AND s.deleted_at IS NULL
   AND concat_ws(' ',
    c.charger_code,
    c.charger_name,
    s.station_code,
    s.station_name,
    c.vendor,
    c.model,
    c.serial_number
   ) ILIKE '%'||$1||'%'
   AND ($2::text IS NULL OR c.manual_status=$2)
   AND ($3::uuid IS NULL OR c.station_id=$3)
   AND ($4::text IS NULL OR c.ocpp_version=$4)
  `;

  const args=[search,status,station,protocol];

  const total=await this.db.query(`
   SELECT count(*)::int AS total
   FROM chargers c
   JOIN stations s ON s.id=c.station_id
   WHERE ${where}
  `,args);

  const result=await this.db.query(`
   SELECT
    c.id,
    c.station_id,
    s.station_code,
    s.station_name,
    c.charger_code,
    c.charger_name,
    c.ocpp_version,
    c.max_power_kw,
    c.vendor,
    c.model,
    c.serial_number,
    c.installed_at,
    c.manual_status,
    c.created_at,
    c.updated_at,
    o.identity AS ocpp_identity,
    o.connection_status,
    o.registration_status,
    (
     SELECT count(*)::int
     FROM evses e
     WHERE e.charger_id=c.id
    ) AS evse_count,
    (
     SELECT count(*)::int
     FROM connectors n
     WHERE n.charger_id=c.id
    ) AS connector_count
   FROM chargers c
   JOIN stations s ON s.id=c.station_id
   LEFT JOIN ocpp_chargers o ON o.charger_id=c.id
   WHERE ${where}
   ORDER BY c.charger_code,c.id
   LIMIT $5 OFFSET $6
  `,[...args,limit,(page-1)*limit]);

  const summary=await this.db.query(`
   SELECT
    count(*)::int AS total,
    count(*) FILTER (
     WHERE c.manual_status='enabled'
    )::int AS enabled,
    count(*) FILTER (
     WHERE c.manual_status='disabled'
    )::int AS disabled,
    count(*) FILTER (
     WHERE c.manual_status='maintenance'
    )::int AS maintenance
   FROM chargers c
   JOIN stations s ON s.id=c.station_id
   WHERE c.deleted_at IS NULL
    AND s.deleted_at IS NULL
  `);

  const count=total.rows[0].total;

  return {
   items:result.rows,
   page,
   limit,
   total:count,
   total_pages:Math.ceil(count/limit),
   summary:summary.rows[0]
  };
 }

 async chargerHardware(id:string){
  return this.db.transaction(async c=>{
   await c.query(
    'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY'
   );

   const charger=(await c.query(`
    SELECT
     ch.id,
     ch.station_id,
     s.station_code,
     s.station_name,
     ch.charger_code,
     ch.charger_name,
     ch.ocpp_version,
     ch.max_power_kw,
     ch.vendor,
     ch.model,
     ch.serial_number,
     ch.installed_at,
     ch.manual_status,
     ch.created_at,
     ch.updated_at
    FROM chargers ch
    JOIN stations s ON s.id=ch.station_id
    WHERE ch.id=$1
     AND ch.deleted_at IS NULL
     AND s.deleted_at IS NULL
   `,[id])).rows[0];

   if(!charger)throw new NotFoundException();

   const evses=(await c.query(`
    SELECT
     id,
     charger_id,
     evse_number,
     status
    FROM evses
    WHERE charger_id=$1
    ORDER BY evse_number,id
   `,[id])).rows;

   const connectors=(await c.query(`
    SELECT
     n.id,
     n.charger_id,
     n.connector_number,
     n.connector_type,
     n.power_type,
     n.max_power_kw,
     n.ocpp_connector_id,
     m.evse_id,
     m.evse_connector_number
    FROM connectors n
    LEFT JOIN evse_connector_mappings m
     ON m.connector_id=n.id
     AND m.charger_id=n.charger_id
    WHERE n.charger_id=$1
    ORDER BY n.connector_number,n.id
   `,[id])).rows;

   const identity=(await c.query(`
    SELECT
     o.id,
     o.charger_id,
     o.identity,
     p.protocol_code,
     o.connection_status,
     o.registration_status,
     o.last_connected_at,
     o.last_disconnected_at
    FROM ocpp_chargers o
    JOIN ocpp_protocol_versions p
     ON p.id=o.protocol_version_id
    WHERE o.charger_id=$1
   `,[id])).rows[0]??null;

   const unmapped=connectors.filter(
    n=>n.evse_id==null
   );

   return {
    charger,
    ocpp_identity:identity,
    evses:evses.map(e=>({
     ...e,
     connectors:connectors.filter(
      n=>n.evse_id===e.id
     )
    })),
    unmapped_connectors:unmapped,
    summary:{
     evse_count:evses.length,
     connector_count:connectors.length,
     mapped_connector_count:
      connectors.length-unmapped.length,
     unmapped_connector_count:unmapped.length
    }
   };
  });
 }

 async listStations(q:any){
  const page=Number(q.page??1),limit=Number(q.limit??20);
  if(!Number.isInteger(page)||page<1||page>1000000||!Number.isInteger(limit)||limit<1||limit>100)throw new BadRequestException('Invalid pagination');
  const search=typeof q.search==='string'?q.search.slice(0,200):'';
  const status=q.status==null||q.status===''?'':choice(q.status,['active','inactive']);
  const owner=q.ownership_type==null||q.ownership_type===''?'':choice(q.ownership_type,['dg_owned','partner_owned']);
  const w="deleted_at IS NULL AND concat_ws(' ',station_code,station_name) ILIKE '%'||$1||'%' AND ($2::text='' OR status=$2) AND ($3::text='' OR ownership_type=$3)";
  const args=[search,status,owner];
  const n=await this.db.query(`SELECT count(*)::int AS total FROM stations WHERE ${w}`,args);
  const r=await this.db.query(`SELECT ${configs.stations.fields} FROM stations WHERE ${w} ORDER BY id LIMIT $4 OFFSET $5`,[...args,limit,(page-1)*limit]);
  const summary=await this.db.query("SELECT count(*)::int AS total,count(*) FILTER (WHERE status='active')::int AS active,count(*) FILTER (WHERE status='inactive')::int AS inactive,count(*) FILTER (WHERE ownership_type='partner_owned')::int AS partner_owned FROM stations WHERE deleted_at IS NULL");
  return {items:r.rows,page,limit,total:n.rows[0].total,total_pages:Math.ceil(n.rows[0].total/limit),summary:summary.rows[0]};
 }
 async detail(k:Kind,id:string){const c=configs[k];const r=await this.db.query(`SELECT ${c.fields} FROM ${k} WHERE id=$1 AND ${c.filter}`,[id]);if(!r.rowCount)throw new NotFoundException();return r.rows[0];}
 async create(k:Kind,actor:string,b:any){if(!b||typeof b!=='object')throw new BadRequestException();try{return await this.db.transaction(async c=>{let sql:string,args:unknown[];if(k==='stations'){const own=choice(b.ownership_type,['dg_owned','partner_owned']);const partner=own==='partner_owned'?uuid(b.partner_id):null;if(own==='dg_owned'&&b.partner_id!=null)throw new BadRequestException('Unexpected partner');if(partner&&!(await c.query("SELECT 1 FROM station_partners WHERE id=$1 AND status='active' FOR SHARE",[partner])).rowCount)throw new BadRequestException('Active partner required');sql="INSERT INTO stations(station_code,station_name,ownership_type,partner_id,status,location,created_by,updated_by,address_line,city,region,postal_code,country_code) VALUES($1,$2,$3,$4,'inactive',ST_SetSRID(ST_MakePoint($5,$6),4326)::geography,$7,$7,$8,$9,$10,$11,'MM') RETURNING id";args=[str(b.station_code,50),str(b.station_name,200),own,partner,num(b.longitude,-180,180),num(b.latitude,-90,90),actor,str(b.address_line,2000),str(b.city,100),str(b.region,100),b.postal_code==null?null:str(b.postal_code,30)];}else if(k==='chargers'){const parent=uuid(b.station_id);if(!(await c.query('SELECT 1 FROM stations WHERE id=$1 AND deleted_at IS NULL FOR SHARE',[parent])).rowCount)throw new BadRequestException('Station not found');sql="INSERT INTO chargers(station_id,charger_code,charger_name,ocpp_version,max_power_kw,manual_status) VALUES($1,$2,$3,$4,$5,'disabled') RETURNING id";args=[parent,str(b.charger_code,100),str(b.charger_name,150),choice(b.ocpp_version,['1.6J','2.0.1']),num(b.max_power_kw,0.001,9999999)];}else if(k==='evses'||k==='connectors'){const parent=uuid(b.charger_id);const ch=await c.query('SELECT ocpp_version,max_power_kw,manual_status FROM chargers WHERE id=$1 AND deleted_at IS NULL FOR UPDATE',[parent]);if(!ch.rowCount)throw new BadRequestException('Charger not found');
if(!['disabled','maintenance'].includes(ch.rows[0].manual_status))throw new ConflictException('Disable charger before configuration');
if(!['1.6J','2.0.1'].includes(ch.rows[0].ocpp_version))throw new BadRequestException('Unsupported OCPP protocol');
const busy=await c.query("SELECT 1 FROM charging_sessions WHERE charger_id=$1 AND lower(session_status) IN ('starting','preparing','charging','suspended','finishing') UNION ALL SELECT 1 FROM reservations WHERE charger_id=$1 AND lower(reservation_status) IN ('pending','confirmed','arrived','charging') LIMIT 1",[parent]);
if(busy.rowCount)throw new ConflictException('Charger has active sessions or reservations');if(k==='evses'){if(!['1.6J','2.0.1'].includes(ch.rows[0].ocpp_version))throw new BadRequestException('Unsupported OCPP protocol');sql="INSERT INTO evses(charger_id,evse_number,status) VALUES($1,$2,'unknown') RETURNING id";args=[parent,integer(b.evse_number)];}else{const power=num(b.max_power_kw,0.001,Number(ch.rows[0].max_power_kw));
if(ch.rows[0].ocpp_version==='1.6J'){
 const protocolId=integer(b.ocpp_connector_id);
 const duplicate=await c.query('SELECT 1 FROM connectors WHERE charger_id=$1 AND ocpp_connector_id=$2',[parent,protocolId]);
 if(duplicate.rowCount)throw new ConflictException('Duplicate OCPP connector ID');
}sql='INSERT INTO connectors(charger_id,connector_number,connector_type,power_type,max_power_kw,ocpp_connector_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING id';args=[parent,integer(b.connector_number),str(b.connector_type,50),choice(b.power_type,['AC','DC']),power,(ch.rows[0].ocpp_version==='2.0.1'?null:integer(b.ocpp_connector_id))];{const evse=uuid(b.evse_id);if(!(await c.query('SELECT 1 FROM evses WHERE id=$1 AND charger_id=$2 FOR SHARE',[evse,parent])).rowCount)throw new BadRequestException('EVSE must belong to charger');integer(b.evse_connector_number);}}}else{const price=str(b.price_per_kwh,15);if(!/^\d{1,10}(\.\d{1,4})?$/.test(price)||Number(price)<=0)throw new BadRequestException('Positive decimal string required');sql="INSERT INTO tariffs(tariff_code,tariff_name,currency_code,price_per_kwh,status,created_by) VALUES($1,$2,'MMK',$3,'inactive',$4) RETURNING id";args=[str(b.tariff_code,50),str(b.tariff_name,150),price,actor];}const r=await c.query(sql,args);const id=r.rows[0].id;if(k==='connectors'&&b.evse_id!=null)await c.query('INSERT INTO evse_connector_mappings(evse_id,connector_id,evse_connector_number) VALUES($1,$2,$3)',[uuid(b.evse_id),id,integer(b.evse_connector_number)]);await c.query('INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,new_values) VALUES($1,$2,$3,$4,$5)',[actor,k+'.create',k,id,JSON.stringify({id})]);return {id};});}catch(e){if((e as any).code==='23505')throw new ConflictException('Duplicate resource');throw e;}}
 async update(k:Kind,id:string,actor:string,b:any){
  if(!b||typeof b!=='object'||Array.isArray(b))throw new BadRequestException();
  const allowed:Record<Kind,Record<string,number>>={stations:{station_name:200,description:2000,address_line:2000,city:100,region:100,postal_code:30},chargers:{charger_name:150,vendor:150,model:150,serial_number:150},evses:{},connectors:{},tariffs:{tariff_name:150,description:2000}};
  const keys=Object.keys(b);if(!keys.length||keys.some(x=>!Object.prototype.hasOwnProperty.call(allowed[k],x)))throw new BadRequestException('Unsupported update field');
  try{return await this.db.transaction(async c=>{const before=await c.query(`SELECT ${configs[k].fields} FROM ${k} WHERE id=$1 AND ${configs[k].filter} FOR UPDATE`,[id]);if(!before.rowCount)throw new NotFoundException();const vals=keys.map(x=>k==='stations'&&x==='postal_code'&&b[x]===null?null:str(b[x],allowed[k][x]));await c.query(`UPDATE ${k} SET ${keys.map((x,i)=>x+'=$'+(i+2)).join(',')},updated_at=now() WHERE id=$1`,[id,...vals]);const after=await c.query(`SELECT ${configs[k].fields} FROM ${k} WHERE id=$1`,[id]);await c.query('INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,old_values,new_values) VALUES($1,$2,$3,$4,$5,$6)',[actor,k+'.update',k,id,JSON.stringify(before.rows[0]),JSON.stringify(after.rows[0])]);return after.rows[0];});}catch(e){if((e as any).code==='23505')throw new ConflictException('Duplicate resource');throw e;}
 }
 async lifecycle(k:'stations'|'tariffs',id:string,actor:string,b:any){
  const status=choice(b?.status,['active','inactive']);
  return this.db.transaction(async c=>{
   const before=await c.query(`SELECT ${configs[k].fields} FROM ${k} WHERE id=$1 AND ${configs[k].filter} FOR UPDATE`,[id]);
   if(!before.rowCount)throw new NotFoundException();
   if(k==='stations'&&status==='inactive'){
    const busy=await c.query("SELECT 1 FROM charging_sessions WHERE station_id=$1 AND lower(session_status) IN ('starting','preparing','charging','suspended','finishing') UNION ALL SELECT 1 FROM reservations WHERE station_id=$1 AND lower(reservation_status) IN ('pending','confirmed','arrived','charging') LIMIT 1",[id]);
    if(busy.rowCount)throw new ConflictException('Station has active sessions or reservations');
   }
   if(k==='tariffs'&&status==='inactive'){
    const assigned=await c.query('SELECT 1 FROM station_tariffs WHERE tariff_id=$1 AND (effective_to IS NULL OR effective_to>now()) UNION ALL SELECT 1 FROM connector_tariffs WHERE tariff_id=$1 AND (effective_to IS NULL OR effective_to>now()) LIMIT 1',[id]);
    if(assigned.rowCount)throw new ConflictException('Tariff has current or future assignments');
   }
   if(k==='tariffs'&&status==='active'&&Number(before.rows[0].price_per_kwh)<=0)throw new BadRequestException('Positive price required');
   await c.query(`UPDATE ${k} SET status=$2,updated_at=now()${k==='stations'?',updated_by=$3':''} WHERE id=$1`,k==='stations'?[id,status,actor]:[id,status]);
   const after=await c.query(`SELECT ${configs[k].fields} FROM ${k} WHERE id=$1`,[id]);
   await c.query('INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,old_values,new_values) VALUES($1,$2,$3,$4,$5,$6)',[actor,k+'.status',k,id,JSON.stringify(before.rows[0]),JSON.stringify(after.rows[0])]);
   return after.rows[0];
  });
 }
 async assignments(kind:'station'|'connector',id:string){
  const table=kind==='station'?'station_tariffs':'connector_tariffs';
  return (await this.db.query(`SELECT * FROM ${table} WHERE ${kind}_id=$1 ORDER BY effective_from DESC LIMIT 100`,[id])).rows;
 }
 async assign(kind:'station'|'connector',id:string,actor:string,b:any){
  const tariff=uuid(b?.tariff_id);
  const date=(v:unknown)=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(v)||!Number.isFinite(Date.parse(v)))throw new BadRequestException('UTC ISO timestamp required');const d=new Date(v);if(d.toISOString().slice(0,19)!==v.slice(0,19))throw new BadRequestException('Invalid date');return d.toISOString();};
  const from=date(b?.effective_from),to=b?.effective_to==null?null:date(b.effective_to);
  if(to&&to<=from)throw new BadRequestException('Invalid effective interval');
  const table=kind==='station'?'station_tariffs':'connector_tariffs',parent=kind==='station'?'stations':'connectors';
  return this.db.transaction(async c=>{
   const t=await c.query("SELECT id FROM tariffs WHERE id=$1 AND status='active' AND price_per_kwh>0 FOR UPDATE",[tariff]);if(!t.rowCount)throw new BadRequestException('Active tariff required');
   if(!(await c.query(`SELECT id FROM ${parent} WHERE id=$1 ${kind==='station'?'AND deleted_at IS NULL':''} FOR UPDATE`,[id])).rowCount)throw new NotFoundException();
   if(!(await c.query('SELECT $1::timestamptz >= now() AS valid',[from])).rows[0].valid)throw new BadRequestException('Effective start must be in the future');
   const overlap=await c.query(`SELECT 1 FROM ${table} WHERE ${kind}_id=$1 AND (effective_to IS NULL OR effective_to>$2::timestamptz) AND ($3::timestamptz IS NULL OR effective_from<$3::timestamptz) LIMIT 1`,[id,from,to]);if(overlap.rowCount)throw new ConflictException('Overlapping tariff assignment');
   const row=(await c.query(`INSERT INTO ${table}(${kind}_id,tariff_id,effective_from,effective_to,created_by) VALUES($1,$2,$3,$4,$5) RETURNING *`,[id,tariff,from,to,actor])).rows[0];
   await c.query('INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,new_values) VALUES($1,$2,$3,$4,$5)',[actor,table+'.create',table,row.id,JSON.stringify(row)]);return row;
  });
 }
 async stationDetails(id:string,kind:'photos'){
  await this.detail('stations',id);
  return (await this.db.query(`SELECT * FROM station_${kind} WHERE station_id=$1 ORDER BY created_at,id LIMIT 100`,[id])).rows;
 }
 async stationExtra(id:string,actor:string,kind:'photos',b:any){
  return this.db.transaction(async c=>{
   if(!(await c.query('SELECT id FROM stations WHERE id=$1 AND deleted_at IS NULL FOR UPDATE',[id])).rowCount)throw new NotFoundException();
   let row:any;
   {
    const url=str(b?.file_url,2000);let parsed:URL;try{parsed=new URL(url);}catch{throw new BadRequestException('HTTPS URL required');}if(parsed.protocol!=='https:'||parsed.username||parsed.password)throw new BadRequestException('HTTPS URL required');
    if(b?.is_primary!==undefined&&typeof b.is_primary!=='boolean')throw new BadRequestException('Boolean required');
    const primary=b?.is_primary===true;
    if(primary&&(await c.query('SELECT 1 FROM station_photos WHERE station_id=$1 AND is_primary=true',[id])).rowCount)throw new ConflictException('Primary photo already exists');
    row=(await c.query('INSERT INTO station_photos(station_id,file_url,caption,display_order,is_primary,uploaded_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING *',[id,url,b?.caption==null?null:str(b.caption,255),b?.display_order==null?1:integer(b.display_order),primary,actor])).rows[0];
   }
   await c.query('INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,new_values) VALUES($1,$2,$3,$4,$5)',[actor,'station_'+kind+'.create','station_'+kind,row.id,JSON.stringify(row)]);return row;
  });
 }
 async editExtra(id:string,item:string,actor:string,kind:'photos',b:any,remove=false){
  const table='station_'+kind;
  if(remove&&b?.confirm!==true)throw new BadRequestException('Confirmation required');
  const allowed=['file_url','caption','display_order','is_primary'];
  const keys=Object.keys(b??{});if(!remove&&(!keys.length||keys.some(k=>!allowed.includes(k))))throw new BadRequestException('Unsupported field');
  try{return await this.db.transaction(async c=>{
   if(!(await c.query('SELECT id FROM stations WHERE id=$1 AND deleted_at IS NULL FOR UPDATE',[id])).rowCount)throw new NotFoundException();
   const before=(await c.query(`SELECT * FROM ${table} WHERE id=$1 AND station_id=$2 FOR UPDATE`,[item,id])).rows[0];if(!before)throw new NotFoundException();
   const audit=async(old:any,next:any,action:string)=>{await c.query('INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,old_values,new_values) VALUES($1,$2,$3,$4,$5,$6)',[actor,table+'.'+action,table,old.id,JSON.stringify(old),next===null?null:JSON.stringify(next)]);};
   if(remove){await c.query(`DELETE FROM ${table} WHERE id=$1`,[item]);await audit(before,null,'delete');return {id:item,deleted:true};}
   const vals=keys.map(k=>{const v=b[k];if(k==='is_primary'){if(typeof v!=='boolean')throw new BadRequestException('Boolean required');return v;}if(k==='display_order')return integer(v);if((k==='caption'||k==='postal_code')&&v===null)return null;const x=str(v,k==='file_url'||k==='address_line'?2000:k==='caption'?255:k==='postal_code'?30:100);if(k==='file_url'){let u:URL;try{u=new URL(x);}catch{throw new BadRequestException('HTTPS URL required');}if(u.protocol!=='https:'||u.username||u.password)throw new BadRequestException('HTTPS URL required');}return x;});
   if(kind==='photos'&&b.is_primary===true){const old=(await c.query('SELECT * FROM station_photos WHERE station_id=$1 AND id<>$2 AND is_primary=true FOR UPDATE',[id,item])).rows;for(const x of old){const next=(await c.query('UPDATE station_photos SET is_primary=false WHERE id=$1 RETURNING *',[x.id])).rows[0];await audit(x,next,'update');}}
   const after=(await c.query(`UPDATE ${table} SET ${keys.map((k,i)=>k+'=$'+(i+2)).join(',')} WHERE id=$1 RETURNING *`,[item,...vals])).rows[0];await audit(before,after,'update');return after;
  });}catch(e){if(['23503','23505'].includes((e as any).code))throw new ConflictException('Resource dependency or duplicate');throw e;}
 }
 async cancelAssignment(kind:'station'|'connector',id:string,item:string,actor:string,b:any){
  if(b?.confirm!==true)throw new BadRequestException('Confirmation required');const table=kind==='station'?'station_tariffs':'connector_tariffs';const parent=kind==='station'?'stations':'connectors';
  try{return await this.db.transaction(async c=>{
   if(!(await c.query(`SELECT id FROM ${parent} WHERE id=$1 FOR UPDATE`,[id])).rowCount)throw new NotFoundException();
   const old=(await c.query(`SELECT *,effective_from>clock_timestamp() AS future FROM ${table} WHERE id=$1 AND ${kind}_id=$2 FOR UPDATE`,[item,id])).rows[0];if(!old)throw new NotFoundException();if(!old.future)throw new ConflictException('Only future assignments may be cancelled');delete old.future;
   await c.query(`DELETE FROM ${table} WHERE id=$1`,[item]);await c.query('INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,old_values) VALUES($1,$2,$3,$4,$5)',[actor,table+'.cancel',table,item,JSON.stringify(old)]);return {id:item,deleted:true};
  });}catch(e){if((e as any).code==='23503')throw new ConflictException('Assignment referenced');throw e;}
 }
 async location(id:string,actor:string,b:any){
  const lat=num(b?.latitude,-90,90),lon=num(b?.longitude,-180,180);
  return this.db.transaction(async c=>{
   const before=(await c.query(`SELECT ${configs.stations.fields} FROM stations WHERE id=$1 AND deleted_at IS NULL FOR UPDATE`,[id])).rows[0];if(!before)throw new NotFoundException();if(before.status!=='inactive')throw new ConflictException('Station must be inactive');
   await c.query('UPDATE stations SET location=ST_SetSRID(ST_MakePoint($2,$3),4326)::geography,updated_by=$4,updated_at=now() WHERE id=$1',[id,lon,lat,actor]);
   const after=(await c.query(`SELECT ${configs.stations.fields} FROM stations WHERE id=$1`,[id])).rows[0];
   await c.query('INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,old_values,new_values) VALUES($1,$2,$3,$4,$5,$6)',[actor,'stations.location','stations',id,JSON.stringify(before),JSON.stringify(after)]);return after;
  });
 }
 async hardware(kind:'chargers'|'connectors'|'evses',id:string,actor:string,b:any){
  if(String(kind)==='chargers')throw new EditChargerConflict('Use Signed Charger Status API');
  if(!b||typeof b!=='object'||Array.isArray(b))throw new BadRequestException();
  const key=kind==='chargers'?'manual_status':kind==='evses'?'evse_number':'max_power_kw';
  if(Object.keys(b).length!==1||!Object.prototype.hasOwnProperty.call(b,key))throw new BadRequestException('Unsupported hardware field');
  const value=kind==='chargers'?choice(b[key],['enabled','disabled','maintenance']):kind==='evses'?integer(b[key]):num(b[key],0.001,9999999);
  try{return await this.db.transaction(async c=>{
   const parent=kind==='chargers'?id:(await c.query(`SELECT charger_id FROM ${kind} WHERE id=$1`,[id])).rows[0]?.charger_id;
   if(!parent)throw new NotFoundException();
   const ch=(await c.query('SELECT * FROM chargers WHERE id=$1 AND deleted_at IS NULL FOR UPDATE',[parent])).rows[0];if(!ch)throw new NotFoundException();
   if(kind!=='chargers'&&ch.manual_status!=='disabled'&&ch.manual_status!=='maintenance')throw new ConflictException('Disable charger before configuration');
   const busy=await c.query("SELECT 1 FROM charging_sessions WHERE charger_id=$1 AND lower(session_status) IN ('starting','preparing','charging','suspended','finishing') UNION ALL SELECT 1 FROM reservations WHERE charger_id=$1 AND lower(reservation_status) IN ('pending','confirmed','arrived','charging') LIMIT 1",[parent]);if(busy.rowCount)throw new ConflictException('Charger has active sessions or reservations');
   if(kind==='connectors'&&Number(value)>Number(ch.max_power_kw))throw new BadRequestException('Connector exceeds charger power');
   if(kind==='evses'&&!['1.6J','2.0.1'].includes(ch.ocpp_version))throw new BadRequestException('Unsupported OCPP protocol');
   const before=(await c.query(`SELECT ${configs[kind].fields} FROM ${kind} WHERE id=$1 FOR UPDATE`,[id])).rows[0];if(!before)throw new NotFoundException();
   await c.query(`UPDATE ${kind} SET ${key}=$2,updated_at=now() WHERE id=$1`,[id,value]);
   const after=(await c.query(`SELECT ${configs[kind].fields} FROM ${kind} WHERE id=$1`,[id])).rows[0];
   await c.query('INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,old_values,new_values) VALUES($1,$2,$3,$4,$5,$6)',[actor,kind+'.hardware',kind,id,JSON.stringify(before),JSON.stringify(after)]);return after;
  });}catch(e){if((e as any).code==='23505')throw new ConflictException('Duplicate hardware configuration');throw e;}
 }
 async ocppIdentity(id:string){
  await this.detail('chargers',id);
  return (await this.db.query('SELECT o.*,p.protocol_code FROM ocpp_chargers o JOIN ocpp_protocol_versions p ON p.id=o.protocol_version_id WHERE o.charger_id=$1',[id])).rows[0]??null;
 }
 async registerIdentity(id:string,actor:string,b:any){
  if(!b||Object.keys(b).sort().join(',')!=='identity,protocol_code')throw new BadRequestException('Identity and protocol required');
  const identity=str(b.identity,150),protocol=choice(b.protocol_code,['1.6J','2.0.1']);
  if(!/^[A-Za-z0-9._-]+$/.test(identity))throw new BadRequestException('Invalid identity');
  try{return await this.db.transaction(async c=>{
   const ch=(await c.query('SELECT * FROM chargers WHERE id=$1 AND deleted_at IS NULL FOR UPDATE',[id])).rows[0];if(!ch)throw new NotFoundException();
   if(ch.ocpp_version!==protocol)throw new BadRequestException('Protocol mismatch');
   if(!['disabled','maintenance'].includes(ch.manual_status))throw new ConflictException('Disable charger first');
   if((await c.query("SELECT 1 FROM charging_sessions WHERE charger_id=$1 AND lower(session_status) IN ('starting','preparing','charging','suspended','finishing') UNION ALL SELECT 1 FROM reservations WHERE charger_id=$1 AND lower(reservation_status) IN ('pending','confirmed','arrived','charging') LIMIT 1",[id])).rowCount)throw new ConflictException('Charger busy');
   const p=(await c.query('SELECT id FROM ocpp_protocol_versions WHERE protocol_code=$1 AND is_enabled=true',[protocol])).rows;if(p.length!==1)throw new ConflictException('Protocol unavailable');
   const row=(await c.query("INSERT INTO ocpp_chargers(charger_id,identity,protocol_version_id,connection_status,registration_status) VALUES($1,$2,$3,'disconnected','pending') RETURNING *",[id,identity,p[0].id])).rows[0];
   await c.query('INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,new_values) VALUES($1,$2,$3,$4,$5)',[actor,'ocpp_identity.create','ocpp_chargers',row.id,JSON.stringify(row)]);return {...row,protocol_code:protocol};
  });}catch(e){if((e as any).code==='23505')throw new ConflictException('Identity or charger already registered');throw e;}
 }
 async hardDelete(k:Kind,id:string,actor:string,b:any){
  if(b?.confirm!==true||Object.keys(b).length!==1)throw new BadRequestException('Confirmation required');
  try{return await this.db.transaction(async c=>{
   // FK checks are enforced by PostgreSQL; migration rejects cascading inbound FKs.
   const old=(await c.query(`SELECT * FROM ${k} WHERE id=$1 AND ${configs[k].filter} FOR UPDATE`,[id])).rows[0];
   if(!old)throw new NotFoundException();
   if(k==='stations'||k==='tariffs'){if(old.status!=='inactive')throw new ConflictException('Inactive resource required');}
   else if(k==='chargers'){if(old.manual_status!=='disabled')throw new ConflictException('Disabled charger required');}
   else {const parent=(await c.query('SELECT manual_status FROM chargers WHERE id=$1 AND deleted_at IS NULL FOR UPDATE',[old.charger_id])).rows[0];if(parent?.manual_status!=='disabled')throw new ConflictException('Disabled charger required');}
   const result=await c.query(`DELETE FROM ${k} WHERE id=$1 RETURNING id`,[id]);if(result.rowCount!==1)throw new ConflictException('Delete not completed');
   await c.query('INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,old_values) VALUES($1,$2,$3,$4,$5)',[actor,k+'.delete',k,id,JSON.stringify(old)]);
   return {id,deleted:true};
  });}catch(e){if(['23503','40P01','55P03','40001'].includes((e as any).code))throw new ConflictException('Resource referenced or busy');throw e;}
 }
 async nearby(q:any){const lat=num(Number(q.latitude),-90,90),lon=num(Number(q.longitude),-180,180),radius=num(Number(q.radius_km??10),0.1,100);if(q.latitude==null||q.longitude==null||q.latitude===''||q.longitude==='')throw new BadRequestException('Coordinates required');const r=await this.db.query(`SELECT ${configs.stations.fields},ST_Distance(location,ST_SetSRID(ST_MakePoint($1,$2),4326)::geography) AS distance_m FROM stations WHERE deleted_at IS NULL AND status='active' AND ST_DWithin(location,ST_SetSRID(ST_MakePoint($1,$2),4326)::geography,$3) ORDER BY distance_m LIMIT 100`,[lon,lat,radius*1000]);return r.rows;}

}
@Controller('stations') @UseGuards(AuthenticationGuard,PermissionGuard)
export class StationsController {
 constructor(private readonly s:InventoryService){}
 @Delete(':id') @RequirePermissions('station.delete') remove(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){return this.s.hardDelete('stations',id,staffActor(r),b);}
 @Patch(':id/photos/:item') @RequirePermissions('station.update') patch_photos(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Param('item',ParseUUIDPipe) item:string,@Body() b:any){return this.s.editExtra(id,item,staffActor(r),'photos',b,false);}
 @Delete(':id/photos/:item') @RequirePermissions('station.update') delete_photos(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Param('item',ParseUUIDPipe) item:string,@Body() b:any){return this.s.editExtra(id,item,staffActor(r),'photos',b,true);}
 @Delete(':id/tariffs/:item') @RequirePermissions('tariff.update') cancel(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Param('item',ParseUUIDPipe) item:string,@Body() b:any){staffActor(r);throw new TariffLegacyConflictException('Use signed tariff assignment endpoint');}
 @Get(':id/photos') @RequirePermissions('station.view') photos(@Req() r:any,@Param('id',ParseUUIDPipe) id:string){staffActor(r);return this.s.stationDetails(id,'photos');}
 @Post(':id/photos') @RequirePermissions('station.update') add_photos(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){return this.s.stationExtra(id,staffActor(r),'photos',b);}
 @Patch(':id/location') @RequirePermissions('station.update') location(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){return this.s.location(id,staffActor(r),b);}
 @Get(':id/tariffs') @RequirePermissions('tariff.view') assignments(@Req() r:any,@Param('id',ParseUUIDPipe) id:string){staffActor(r);return this.s.assignments('station',id);}
 @Post(':id/tariffs') @RequirePermissions('tariff.update') assign(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){staffActor(r);throw new TariffLegacyConflictException('Use signed tariff assignment endpoint');}
 @Get() @RequirePermissions('station.view') list(@Req() r:any,@Query() q:any){staffActor(r);return this.s.list('stations',q);}
 @Patch(':id/status') @RequirePermissions('station.update') lifecycle(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){return this.s.lifecycle('stations',id,staffActor(r),b);}
 @Patch(':id') @RequirePermissions('station.update') update(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){return this.s.update('stations',id,staffActor(r),b);}
 @Get('nearby') @RequirePermissions('station.view') nearby(@Req() r:any,@Query() q:any){staffActor(r);return this.s.nearby(q);}
 @Get(':id') @RequirePermissions('station.view') detail(@Req() r:any,@Param('id',ParseUUIDPipe) id:string){staffActor(r);return this.s.detail('stations',id);}
 @Post() @RequirePermissions('station.create') create(@Req() r:any,@Body() b:any){return this.s.create('stations',staffActor(r),b);}
}
@Controller('chargers') @UseGuards(AuthenticationGuard,PermissionGuard)
export class ChargersController {

    @Get(':id/ocpp-credential')
    @OcppCredentialHeader('Cache-Control', 'no-store')
    @RequirePermissions(
        'charger.view',
        'ocpp.identity.view',
        'ocpp.credential.view'
    )
    getOcppCredential(
        @Req() r: any,
        @Param('id', ParseUUIDPipe) id: string
    ) {
        return this.s.ocppCredentialOperation(r, id, 'view');
    }

    @Patch(':id/ocpp-device-type')
    @OcppCredentialHeader('Cache-Control', 'no-store')
    @RequirePermissions(
        'charger.view',
        'ocpp.identity.view',
        'ocpp.credential.view',
        'ocpp.identity.update'
    )
    classifyOcppDevice(
        @Req() r: any,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() body: any
    ) {
        return this.s.ocppCredentialOperation(r, id, 'classify', body);
    }

    @Post(':id/ocpp-credential/generate')
    @OcppCredentialHeader('Cache-Control', 'no-store')
    @RequirePermissions(
        'charger.view',
        'ocpp.identity.view',
        'ocpp.credential.view',
        'ocpp.credential.generate'
    )
    generateOcppCredential(
        @Req() r: any,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() body: any
    ) {
        return this.s.ocppCredentialOperation(r, id, 'generate', body);
    }

    @Post(':id/ocpp-credential/rotate')
    @OcppCredentialHeader('Cache-Control', 'no-store')
    @RequirePermissions(
        'charger.view',
        'ocpp.identity.view',
        'ocpp.credential.view',
        'ocpp.credential.rotate'
    )
    rotateOcppCredential(
        @Req() r: any,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() body: any
    ) {
        return this.s.ocppCredentialOperation(r, id, 'rotate', body);
    }

    @Post(':id/ocpp-credential/revoke')
    @OcppCredentialHeader('Cache-Control', 'no-store')
    @RequirePermissions(
        'charger.view',
        'ocpp.identity.view',
        'ocpp.credential.view',
        'ocpp.credential.revoke'
    )
    revokeOcppCredential(
        @Req() r: any,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() body: any
    ) {
        return this.s.ocppCredentialOperation(r, id, 'revoke', body);
    }

 constructor(private readonly s:InventoryService){}

 @Get(':id/configure')
 @RequirePermissions('charger.view','evse.view','connector.view')
 editableConfiguration(
    @Req() r:any,
    @Param('id',ParseUUIDPipe) id:string
 ){
    staffActor(r);
    return this.s.editableChargerConfiguration(id);
 }

 @Patch(':id/configure')
 @RequirePermissions('charger.update')
 editConfiguration(
    @Req() r:any,
    @Param('id',ParseUUIDPipe) id:string,
    @Body() b:any
 ){
    staffActor(r);
    return this.s.editChargerConfiguration(r,id,b);
 }

 @Post('configure')
 @RequirePermissions(
  'charger.create',
  'charger.update',
  'evse.create',
  'connector.create'
 )
 configure(
  @Req() r:any,
  @Body() b:any
 ){
  return this.s.configureCharger(staffActor(r),b);
 }

 @Delete(':id') @RequirePermissions('charger.delete') remove(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){return this.s.hardDelete('chargers',id,staffActor(r),b);}
 @Get(':id/hardware')
 @RequirePermissions('charger.view','evse.view','connector.view')
 getHardware(
  @Req() r:any,
  @Param('id',ParseUUIDPipe) id:string
 ){
  staffActor(r);
  return this.s.chargerHardware(id);
 }

 @Get(':id/activity')
 @RequirePermissions(
    'charger.view',
    'charger.audit.view',
    'evse.view',
    'connector.view'
 )
 getActivity(
    @Req() r:any,
    @Param('id',ParseUUIDPipe) id:string,
    @Query() q:any
 ){
    return this.s.chargerActivity(r,id,q);
 }

 @Get(':id/status')
 @RequirePermissions('charger.view')
 getStatus(
  @Req() r:any,
  @Param('id',ParseUUIDPipe) id:string
 ){
  staffActor(r);
  return this.s.chargerStatusSnapshot(id);
 }

 @Patch(':id/status')
 @RequirePermissions('charger.view','charger.update')
 setStatus(
  @Req() r:any,
  @Param('id',ParseUUIDPipe) id:string,
  @Body() b:any
 ){
  return this.s.setChargerStatusSigned(r,id,b);
 }

 @Get(':id/ocpp-identity') @RequirePermissions('charger.view') identity(@Req() r:any,@Param('id',ParseUUIDPipe) id:string){staffActor(r);return this.s.ocppIdentity(id);}
 @Post(':id/ocpp-identity') @RequirePermissions('charger.update') register(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){return this.s.registerIdentity(id,staffActor(r),b);}
 @Patch(':id/hardware') @RequirePermissions('charger.update') hardware(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){staffActor(r);throw new EditChargerConflict('Use Signed Charger Status API');}
 @Get() @RequirePermissions('charger.view') list(@Req() r:any,@Query() q:any){staffActor(r);return this.s.list('chargers',q);}
 @Patch(':id') @RequirePermissions('charger.update') update(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){staffActor(r);throw new EditChargerConflict('Use Edit Charger Configuration API');}
 @Get(':id') @RequirePermissions('charger.view') detail(@Req() r:any,@Param('id',ParseUUIDPipe) id:string){staffActor(r);return this.s.detail('chargers',id);}
 @Post() @RequirePermissions('charger.create') create(@Req() r:any,@Body() b:any){return this.s.create('chargers',staffActor(r),b);}
}
@Controller('evses') @UseGuards(AuthenticationGuard,PermissionGuard)
export class EvsesController {
 constructor(private readonly s:InventoryService){}
 @Delete(':id') @RequirePermissions('evse.delete') remove(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){staffActor(r);throw new EditChargerConflict('Use Edit Charger Configuration API');}
 @Patch(':id/hardware') @RequirePermissions('evse.create') hardware(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){staffActor(r);throw new EditChargerConflict('Use Edit Charger Configuration API');}
 @Get() @RequirePermissions('evse.view') list(@Req() r:any,@Query() q:any){staffActor(r);return this.s.list('evses',q);}
 @Get(':id') @RequirePermissions('evse.view') detail(@Req() r:any,@Param('id',ParseUUIDPipe) id:string){staffActor(r);return this.s.detail('evses',id);}
 @Post() @RequirePermissions('evse.create') create(@Req() r:any,@Body() b:any){staffActor(r);throw new EditChargerConflict('Use Charger Configuration API');}
}
@Controller('connectors') @UseGuards(AuthenticationGuard,PermissionGuard)
export class ConnectorsController {
 constructor(private readonly s:InventoryService){}
 @Delete(':id') @RequirePermissions('connector.delete') remove(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){staffActor(r);throw new EditChargerConflict('Use Edit Charger Configuration API');}
 @Delete(':id/tariffs/:item') @RequirePermissions('tariff.update') cancel(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Param('item',ParseUUIDPipe) item:string,@Body() b:any){staffActor(r);throw new TariffLegacyConflictException('Use signed tariff assignment endpoint');}
 @Patch(':id/hardware') @RequirePermissions('connector.create') hardware(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){staffActor(r);throw new EditChargerConflict('Use Edit Charger Configuration API');}
 @Get(':id/tariffs') @RequirePermissions('tariff.view') assignments(@Req() r:any,@Param('id',ParseUUIDPipe) id:string){staffActor(r);return this.s.assignments('connector',id);}
 @Post(':id/tariffs') @RequirePermissions('tariff.update') assign(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){staffActor(r);throw new TariffLegacyConflictException('Use signed tariff assignment endpoint');}
 @Get() @RequirePermissions('connector.view') list(@Req() r:any,@Query() q:any){staffActor(r);return this.s.list('connectors',q);}
 @Get(':id') @RequirePermissions('connector.view') detail(@Req() r:any,@Param('id',ParseUUIDPipe) id:string){staffActor(r);return this.s.detail('connectors',id);}
 @Post() @RequirePermissions('connector.create') create(@Req() r:any,@Body() b:any){staffActor(r);throw new EditChargerConflict('Use Charger Configuration API');}
}
@Controller('tariffs') @UseGuards(AuthenticationGuard,PermissionGuard)
export class TariffsController {
 constructor(private readonly s:InventoryService){}
 @Delete(':id') @RequirePermissions('tariff.delete') remove(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){return this.s.hardDelete('tariffs',id,staffActor(r),b);}
 @Get() @RequirePermissions('tariff.view') list(@Req() r:any,@Query() q:any){staffActor(r);return this.s.list('tariffs',q);}
 @Patch(':id/status') @RequirePermissions('tariff.update') lifecycle(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){return this.s.lifecycle('tariffs',id,staffActor(r),b);}
 @Patch(':id') @RequirePermissions('tariff.update') update(@Req() r:any,@Param('id',ParseUUIDPipe) id:string,@Body() b:any){return this.s.update('tariffs',id,staffActor(r),b);}
 @Get(':id') @RequirePermissions('tariff.view') detail(@Req() r:any,@Param('id',ParseUUIDPipe) id:string){staffActor(r);return this.s.detail('tariffs',id);}
 @Post() @RequirePermissions('tariff.create') create(@Req() r:any,@Body() b:any){return this.s.create('tariffs',staffActor(r),b);}
}
