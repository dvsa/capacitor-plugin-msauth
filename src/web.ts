// biome-ignore-all lint/suspicious/noConsole: Logging is helpful here
import {
	BrowserCacheLocation,
	CacheLookupPolicy,
	type Configuration,
	createStandardPublicClientApplication,
	type IPublicClientApplication,
} from '@azure/msal-browser';
import { WebPlugin } from '@capacitor/core';

import type { BaseOptions, MsAuthPlugin } from './definitions';

type WebBaseOptions = BaseOptions;

interface WebLoginOptions extends WebBaseOptions {
	scopes: string[];
	forceRefresh?: boolean;
	redirectUri?: string;
	silentRedirectUri?: string;
}

type WebLogoutOptions = WebBaseOptions;

interface AuthResult {
	accessToken: string;
	idToken: string;
	scopes: string[];
}

export class MsAuth extends WebPlugin implements MsAuthPlugin {
	async login(options: WebLoginOptions): Promise<AuthResult> {
		const context = await this.createContext(options);

		try {
			const redirectResult = await context.handleRedirectPromise();

			if (redirectResult?.accessToken && redirectResult.idToken) {
				return {
					accessToken: redirectResult.accessToken,
					idToken: redirectResult.idToken,
					scopes: options.scopes,
				};
			}

			return await this.acquireTokenSilently(
				context,
				options.scopes,
				options.forceRefresh,
				options.silentRedirectUri
			).catch(() => this.acquireTokenInteractively(context, options.scopes, options.redirectUri, options.domainHint));
		} catch (error) {
			console.error('MSAL: Error occurred while logging in', error);

			throw error;
		}
	}

	async logout(options: WebLogoutOptions): Promise<void> {
		const context = await this.createContext(options);
		const account = context.getAllAccounts()[0];

		// Ensure local token cache is cleared even if there is no signed-in account.
		await context.clearCache();

		if (!account) {
			return;
		}

		await context.logoutRedirect({
			account,
			postLogoutRedirectUri: this.getCurrentUrl(),
		});
	}

	logoutAll(options: WebLogoutOptions): Promise<void> {
		return this.logout(options);
	}

	private createContext(options: WebBaseOptions): Promise<IPublicClientApplication> {
		const config: Configuration = {
			auth: {
				clientId: options.clientId,
				authority: options.authorityUrl ?? `https://login.microsoftonline.com/${options.tenant ?? 'common'}`,
				knownAuthorities: options.knownAuthorities,
				redirectUri: this.getCurrentUrl(),
			},
			cache: {
				cacheLocation: BrowserCacheLocation.LocalStorage,
			},
		};

		// MSAL v3+ must be initialised before use; this returns an initialised instance.
		return createStandardPublicClientApplication(config);
	}

	private getCurrentUrl(): string {
		return window.location.href.split(/[?#]/)[0];
	}

	private async acquireTokenInteractively(
		context: IPublicClientApplication,
		scopes: string[],
		redirectUri?: string,
		domainHint?: string
	): Promise<AuthResult> {
		await context.acquireTokenRedirect({
			scopes,
			prompt: 'select_account',
			redirectUri: redirectUri ?? this.getCurrentUrl(),
			domainHint,
		});

		// Redirect-based auth navigates away; this call will complete after the app returns and `handleRedirectPromise()` is processed.
		return new Promise<AuthResult>(() => undefined);
	}

	/**
	 * Acquire tokens without user interaction.
	 *
	 * Without `silentRedirectUri`, only the cached access token and refresh token are used.
	 * With `silentRedirectUri`, MSAL may also renew in a hidden iframe using the Entra session, which
	 * keeps users signed in past the fixed 24-hour SPA refresh token lifetime. Since MSAL v5 the iframe
	 * response is relayed by a redirect bridge page, so the URI must point to a same-origin page that
	 * calls `broadcastResponseToMainFrame()` and must be registered on the app registration.
	 */
	private async acquireTokenSilently(
		context: IPublicClientApplication,
		scopes: string[],
		forceRefresh?: boolean,
		silentRedirectUri?: string
	): Promise<AuthResult> {
		const { accessToken, idToken } = await context.acquireTokenSilent({
			scopes,
			account: context.getAllAccounts()[0],
			cacheLookupPolicy: this.getCacheLookupPolicy(forceRefresh, !!silentRedirectUri),
			redirectUri: silentRedirectUri,
		});

		return { accessToken, idToken, scopes };
	}

	/**
	 * Select the silent token sources MSAL may use.
	 * Hidden-iframe renewal is only allowed when a redirect bridge page has been configured; otherwise
	 * a refresh token failure fails fast and login() falls back to the redirect flow.
	 */
	private getCacheLookupPolicy(forceRefresh: boolean | undefined, allowIframeRenewal: boolean): CacheLookupPolicy {
		if (allowIframeRenewal) {
			return forceRefresh ? CacheLookupPolicy.RefreshTokenAndNetwork : CacheLookupPolicy.Default;
		}

		return forceRefresh ? CacheLookupPolicy.RefreshToken : CacheLookupPolicy.AccessTokenAndRefreshToken;
	}
}
