/** What stays open to everyone before launch. Anything not listed here is closed. */
const PAGES = /^\/(login(\/verify)?|signup|forgot|reset|verify-email|support(\/[\w-]+)?|legal\/[a-z-]+|soon)$/;
/** Link images, uptime check, scheduled jobs and Stripe's own messages. Each does its own checks. */
const APIS = /^\/api\/(og\/[\w-]+(\.png)?|health|cron|stripe\/webhook)$/;
export const openBeforeLaunch = (path: string) => PAGES.test(path) || APIS.test(path) || path === "/robots.txt";
export const soonHides = (soon: boolean, role: string | null | undefined, path: string) => soon && role !== "founder" && !openBeforeLaunch(path);
