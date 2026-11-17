// Vercel must preserve raw bytes for Svix verification.
export const config={api:{bodyParser:false}};
export {handleNotificationWebhook as default} from '../src/server/notification-webhook.js';
