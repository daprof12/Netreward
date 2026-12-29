// A browser has no push messages from the phone app.
export type PushState = 'ok' | 'denied' | 'unavailable';
export const registerPush = async (): Promise<PushState> => 'unavailable';
export const forgetPush = async () => {};
