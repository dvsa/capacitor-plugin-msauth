export interface BaseOptions {
	clientId: string;
	tenant?: string;
	domainHint?: string;
	authorityType?: 'AAD' | 'B2C' | 'CIAM';
	authorityUrl?: string;
	knownAuthorities?: string[];
	keyHash?: string;
	brokerRedirectUriRegistered?: boolean;
}

export interface LoginOptions extends BaseOptions {
	/** MSAL always sends the scopes 'openid profile offline_access'.  Do not include any of these scopes in the scopes parameter. */
	scopes?: string[];
	prompt?: 'login' | 'none' | 'consent' | 'create' | 'select_account';
	/** Web only: redirect URI override used for interactive login (acquireTokenRedirect). */
	redirectUri?: string;
	/**
	 * Web only: redirect URI for silent renewal in a hidden iframe once the refresh token has expired.
	 * Must be a same-origin page that calls `broadcastResponseToMainFrame()` from
	 * `@azure/msal-browser/redirect-bridge`, and must be registered on the app registration.
	 * When omitted, silent renewal is not attempted and expired sessions use interactive login.
	 */
	silentRedirectUri?: string;
	/** Force refresh the access token, bypassing the cache. Defaults to false. */
	forceRefresh?: boolean;
}

export type LogoutOptions = BaseOptions;

export interface MsAuthPlugin {
	login(options: LoginOptions): Promise<{ accessToken: string; idToken: string; scopes: string[] }>;
	logout(options: LogoutOptions): Promise<void>;
	logoutAll(options: LogoutOptions): Promise<void>;
}
