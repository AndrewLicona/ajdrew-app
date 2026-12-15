import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { Request, Response } from 'express';
import { isObservable, lastValueFrom } from 'rxjs';
import { createOAuthState, verifyOAuthState } from '../auth/session-cookie';

const STATE_COOKIE = 'ajdrew_google_state';

@Injectable()
export class GoogleOAuthGuard extends AuthGuard('google') {
  async canActivate(context: ExecutionContext) {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    if (!request.path.endsWith('/callback')) return this.authenticate(context);

    const response = http.getResponse<Response>();
    if (verifyOAuthState(request, response, STATE_COOKIE) && !request.query.error) {
      try {
        return await this.authenticate(context);
      } catch {
        // Return OAuth failures to the login screen.
      }
    }
    const frontend = process.env.FRONTEND_URL || 'https://ajdrew.site';
    response.redirect(`${frontend}/login?error=google_failed`);
    return false;
  }

  private async authenticate(context: ExecutionContext): Promise<boolean> {
    const result = super.canActivate(context);
    return isObservable(result) ? lastValueFrom(result) : result;
  }

  getAuthenticateOptions(context: ExecutionContext) {
    const http = context.switchToHttp();
    if (http.getRequest<Request>().path.endsWith('/callback')) return {};
    return { state: createOAuthState(http.getResponse<Response>(), STATE_COOKIE) };
  }
}
