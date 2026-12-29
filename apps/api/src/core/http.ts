import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Injectable, NestInterceptor, ExecutionContext, CallHandler, StreamableFile } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { map } from 'rxjs';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export class PaginatedResponse<T> {
  readonly data: T[];
  readonly meta: PaginationMeta;

  constructor(
    data: T[],
    page: number,
    limit: number,
    total: number
  ) {
    if (
      !Array.isArray(data) ||
      !Number.isSafeInteger(page) ||
      page < 1 ||
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 100 ||
      !Number.isSafeInteger(total) ||
      total < 0
    ) {
      throw new Error('Invalid pagination metadata');
    }

    this.data = data;

    this.meta = {
      page,
      limit,
      total,
      total_pages: Math.ceil(total / limit)
    };
  }
}

export function requestTracking(req: any, res: any, next: () => void) {
  req.requestId = randomUUID(); res.setHeader('X-Request-ID', req.requestId); next();
}
@Injectable()
export class ResponseEnvelope implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const req = context.switchToHttp().getRequest(); const res = context.switchToHttp().getResponse();
    return next.handle().pipe(map(data => res.statusCode === 204 ? undefined : data instanceof StreamableFile ? data : ({
      success: true,
      data: data instanceof PaginatedResponse
        ? data.data
        : data ?? null,
      meta: data instanceof PaginatedResponse
        ? data.meta
        : null,
      error: null,
      request_id: req.requestId
    })));
  }
}
@Catch()
export class ErrorEnvelope implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp(); const req = ctx.getRequest(); const res = ctx.getResponse();
    const status = error instanceof HttpException ? error.getStatus() : 500;
    const codes: Record<number,string> = {400:'INVALID_REQUEST',401:'AUTH_REQUIRED',403:'PERMISSION_DENIED',404:'NOT_FOUND',409:'CONFLICT',422:'VALIDATION_ERROR',429:'RATE_LIMIT_EXCEEDED',500:'INTERNAL_SERVER_ERROR',503:'SERVICE_UNAVAILABLE'};
    if (status >= 500) console.error(`Request ${req.requestId} failed (${status})`);
    res.status(status).json({success:false,data:null,meta:null,error:{code:codes[status] ?? 'HTTP_ERROR',message:status >= 500 ? 'Service request failed' : (error instanceof HttpException ? error.message : 'Request failed'),details:[]},request_id:req.requestId});
  }
}
